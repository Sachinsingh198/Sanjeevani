from unittest.mock import patch

import pytest
from sqlalchemy import create_engine, inspect, text

from app.db import session
from app.db.engine import get_engine
from app.db.schema import create_all_tables


def test_primary_failure_never_redirects_writes(tmp_path, monkeypatch):
    primary = create_engine(f"sqlite:///{tmp_path / 'primary.db'}")
    monkeypatch.setattr(session, "engine", primary)
    with session.get_db_connection() as conn:
        conn.execute(text("CREATE TABLE probe (value INTEGER)"))
    with patch.object(primary, "connect", side_effect=ConnectionError), \
            patch("app.db.engine.get_sqlite_engine") as fallback:
        with pytest.raises(session.DatabaseUnavailable):
            with session.get_db_connection():
                pytest.fail("A write was allowed on an alternate database")
        fallback.assert_not_called()
    with session.get_db_connection() as conn:
        conn.execute(text("INSERT INTO probe VALUES (1)"))
    with session.get_db_connection() as conn:
        assert conn.scalar(text("SELECT COUNT(*) FROM probe")) == 1
    primary.dispose()


def test_postgres_engine_does_not_switch_on_boot():
    with patch("app.db.engine.create_engine") as factory, patch("app.db.engine.get_sqlite_engine") as local:
        factory.return_value.connect.side_effect = ConnectionError
        assert get_engine("postgresql://offline.invalid/db") is factory.return_value
        local.assert_not_called()


def test_upgrade_keeps_preexisting_consultations():
    db = create_engine("sqlite://")
    with db.begin() as conn:
        conn.execute(text("CREATE TABLE consultations (id INTEGER PRIMARY KEY, tier VARCHAR(50))"))
        conn.execute(text("INSERT INTO consultations VALUES (1, 'Red')"))
        conn.execute(text("CREATE TABLE conversation_index (conversation_id VARCHAR(255) PRIMARY KEY)"))
        conn.execute(text("INSERT INTO conversation_index VALUES ('old')"))
    create_all_tables(db)
    create_all_tables(db)
    assert any(i["unique"] and i["column_names"] == ["offline_key"]
               for i in inspect(db).get_indexes("consultations"))
    with db.connect() as conn:
        assert conn.execute(text("SELECT member_id FROM conversation_index")).one() == (None,)
        assert conn.execute(text("SELECT tier, offline_key FROM consultations")).one() == ("Red", None)
