import sqlite3
import pytest
from cryptography.fernet import Fernet
from scripts.care_backup import run, verify


@pytest.mark.parametrize("mode", ["delete", "wal"])
def test_encrypted_recovery(tmp_path, monkeypatch, mode):
    status = tmp_path / "status"
    monkeypatch.setenv("CARE_BACKUP_STATUS_DIR", str(status))
    path = tmp_path / "example.db"
    conn = sqlite3.connect(path)
    assert conn.execute("pragma journal_mode=" + mode).fetchone()[0] == mode
    conn.execute("create table example (value text)")
    conn.execute("insert into example values('example visit')")
    conn.commit()
    key = Fernet.generate_key()
    archive = run(tmp_path/"snapshots", "sqlite:///"+str(path), key)
    assert (status / "snapshot.ok").is_file()
    assert conn.execute("pragma journal_mode").fetchone()[0] == mode
    conn.close()
    assert b"example visit" not in archive.read_bytes()
    data = Fernet(key).decrypt(archive.read_bytes())
    verify(data)
    recovered = sqlite3.connect(":memory:")
    recovered.deserialize(data[1:])
    assert recovered.execute("select value from example").fetchone()[0] == "example visit"
    recovered.close()


def test_restore_drill_is_isolated_and_detects_stale_archives(tmp_path, monkeypatch):
    import os
    from scripts.recovery_check import check
    path = tmp_path / "live.db"
    db = sqlite3.connect(path)
    db.executescript("CREATE TABLE users(id INTEGER); CREATE TABLE care_items(id TEXT);")
    db.close()
    original = path.read_bytes()
    key = Fernet.generate_key()
    monkeypatch.setenv("CARE_BACKUP_STATUS_DIR", str(tmp_path / "markers"))
    archive = run(tmp_path, "sqlite:///"+str(path), key)
    assert "passed" in check(tmp_path, key)
    assert path.read_bytes() == original
    assert (tmp_path / "markers" / "sqlite_drill.ok").exists()
    os.utime(archive, (1, 1))
    with pytest.raises(RuntimeError, match="stale"):
        check(tmp_path, key)
