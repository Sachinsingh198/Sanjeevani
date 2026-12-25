"""Encrypted snapshots for SQLite pilots and PostgreSQL installations.

Run from a private scheduled worker. Keep the Fernet key outside the archive.
Recovery tests never write to the live database.
"""
import argparse
import os
from datetime import datetime, timezone
from pathlib import Path
import sqlite3
import subprocess
import tempfile

from cryptography.fernet import Fernet
from sqlalchemy.engine import make_url


def postgres_env(url):
    env = os.environ.copy()
    for name, value in dict(PGHOST=url.host, PGPORT=url.port, PGUSER=url.username,
                            PGPASSWORD=url.password, PGDATABASE=url.database,
                            PGSSLMODE=url.query.get("sslmode", "require")).items():
        if value is not None:
            env[name] = str(value)
    return env


def snapshot(url):
    db = make_url(url)
    if db.get_backend_name() == "postgresql":
        return b"P" + subprocess.run(["pg_dump", "--format=custom", "--no-owner", "--no-acl"],
                                      env=postgres_env(db), check=True, stdout=subprocess.PIPE).stdout
    if db.get_backend_name() != "sqlite" or not db.database or not Path(db.database).is_file():
        raise ValueError("Expected an existing SQLite database or PostgreSQL URL")
    source = sqlite3.connect(Path(db.database).resolve().as_uri()+"?mode=ro", uri=True)
    target = sqlite3.connect(":memory:")
    try:
        source.backup(target)
        image = target.serialize()
        # The backup already includes committed WAL pages. A standalone image
        # needs rollback format for SQLite's in-memory deserialize operation.
        # https://www.sqlite.org/c3ref/deserialize.html
        if image[18:20] == b"\x02\x02":
            image = image[:18] + b"\x01\x01" + image[20:]
        return b"S" + image
    finally:
        target.close()
        source.close()


def verify(archive):
    if archive[:1] == b"P":
        subprocess.run(["pg_restore", "--exit-on-error", "--file", os.devnull],
                       input=archive[1:], check=True)
    elif archive[:1] == b"S":
        target = sqlite3.connect(":memory:")
        try:
            target.deserialize(archive[1:])
            if target.execute("pragma integrity_check").fetchone() != ("ok",):
                raise RuntimeError("Integrity check failed")
        finally:
            target.close()
    else:
        raise ValueError("Unknown archive type")


def marker(kind):
    directory = os.getenv("CARE_BACKUP_STATUS_DIR")
    if directory:
        Path(directory).mkdir(mode=0o700, parents=True, exist_ok=True)
        (Path(directory) / (kind + ".ok")).touch()


def run(directory, url, key):
    cipher = Fernet(key)
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    target = directory / ("sj-" + stamp + ".enc")
    with tempfile.NamedTemporaryFile(dir=directory, delete=False) as file:
        temp = Path(file.name)
        file.write(cipher.encrypt(snapshot(url)))
    try:
        verify(cipher.decrypt(temp.read_bytes()))
        temp.replace(target)
        marker("snapshot")
    finally:
        temp.unlink(missing_ok=True)
    return target


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("directory", type=Path)
    cli.add_argument("--verify", type=Path)
    cli.add_argument("--restore-to", type=Path)
    args = cli.parse_args()
    key = os.environ["CARE_BACKUP_KEY"].encode()
    if args.verify:
        raw = Fernet(key).decrypt(args.verify.read_bytes())
        verify(raw)
        if args.restore_to:
            fd = os.open(args.restore_to, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            with os.fdopen(fd, "wb") as output:
                output.write(raw[1:])
            marker("restore")
        print("Archive verified")
    elif args.restore_to:
        cli.error("Specify --verify with --restore-to")
    else:
        print(run(args.directory, os.environ["DATABASE_URL"], key))
