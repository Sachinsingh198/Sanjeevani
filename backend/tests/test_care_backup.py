import sqlite3
from cryptography.fernet import Fernet
from scripts.care_backup import run, verify


def test_encrypted_recovery(tmp_path):
    path = tmp_path / "example.db"
    conn = sqlite3.connect(path)
    conn.execute("create table example (value text)")
    conn.execute("insert into example values('example visit')")
    conn.commit()
    key = Fernet.generate_key()
    archive = run(tmp_path/"snapshots", "sqlite:///"+str(path), key)
    conn.close()
    assert b"example visit" not in archive.read_bytes()
    data = Fernet(key).decrypt(archive.read_bytes())
    verify(data)
    recovered = sqlite3.connect(":memory:")
    recovered.deserialize(data[1:])
    assert recovered.execute("select value from example").fetchone()[0] == "example visit"
    recovered.close()
