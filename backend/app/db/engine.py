import os
from sqlalchemy import create_engine, event
from app.config import settings
from app.core.logger import logger


def normalize_db_url(url: str) -> str:
    """Normalizes database URLs (e.g., converts postgres:// to postgresql:// for Heroku/Render)."""
    if not url:
        return ""
    clean = url.strip()
    if clean.startswith("postgres://"):
        clean = "postgresql://" + clean[len("postgres://"):]
    return clean


def get_sqlite_engine(custom_path: str = "sanjeevani_local.db"):
    """Creates a local SQLite engine with WAL mode and high-concurrency busy timeout for zero-network resilience."""
    backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    resolved_path = os.path.normpath(os.path.join(backend_dir, custom_path))
    sqlite_url = f"sqlite:///{resolved_path}"

    engine = create_engine(
        sqlite_url,
        connect_args={"check_same_thread": False, "timeout": 30.0},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA synchronous=NORMAL")
        cursor.execute("PRAGMA busy_timeout=30000")
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    logger.info(f"[DB] Initialized local resilient SQLite engine at: {resolved_path}")
    return engine


def get_engine(db_url: str = None):
    """Use the configured database for every connection, including retries."""
    raw_url = db_url if db_url is not None else settings.DATABASE_URL
    url = normalize_db_url(raw_url)

    if not url or url.startswith("sqlite"):
        raw_path = url.replace("sqlite:///", "") if url else "sanjeevani_local.db"
        return get_sqlite_engine(raw_path if raw_path else "sanjeevani_local.db")

    if url.startswith("postgresql"):
        # Let SQLAlchemy reconnect to the same database after a transient outage.
        return create_engine(
            url,
            pool_size=10,
            max_overflow=20,
            pool_pre_ping=True,
            pool_recycle=300,
            connect_args={"connect_timeout": 3},
            future=True,
        )

    # Generic fallback
    engine = create_engine(url, future=True)
    logger.info(f"[DB] Initialized SQLAlchemy engine with dialect: {engine.dialect.name}")
    return engine


engine = get_engine()

