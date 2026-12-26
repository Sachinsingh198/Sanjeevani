"""Check the most recent encrypted snapshot without connecting to the live database."""
import argparse
import os
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from time import time

from cryptography.fernet import Fernet
from scripts.care_backup import marker, verify


def check(directory: Path, key: bytes):
    files = [path for path in directory.glob("sj-*.enc") if path.is_file() and not path.is_symlink()]
    if not files:
        raise RuntimeError("No snapshots available")
    latest = max(files, key=lambda path: path.stat().st_mtime)
    if not 0 <= time() - latest.stat().st_mtime <= 36 * 3600:
        raise RuntimeError("Latest snapshot is stale or has a future timestamp")
    archive = Fernet(key).decrypt(latest.read_bytes())
    verify(archive)
    if archive[:1] == b"S":
        # Restore into a private scratch directory. Never touch the source file.
        with TemporaryDirectory(prefix="care-restore-") as tmp:
            target = Path(tmp) / "recovered.db"
            target.write_bytes(archive[1:])
            db = sqlite3.connect(target.as_uri() + "?mode=ro", uri=True)
            try:
                if db.execute("PRAGMA integrity_check").fetchone() != ("ok",):
                    raise RuntimeError("Restored database failed integrity check")
                for table in ("users", "care_items"):
                    db.execute("SELECT 1 FROM " + table + " LIMIT 1").fetchone()
            finally:
                db.close()
        marker("sqlite_drill")
        return "SQLite restore exercise passed"
    # pg_restore has read the complete dump, but has not loaded a Postgres cluster.
    marker("postgres_verified")
    return "PostgreSQL dump verified. Separate isolated restore exercise required."


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    print(check(parser.parse_args().directory, os.environ["CARE_BACKUP_KEY"].encode()))
