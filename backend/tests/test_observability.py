"""
Tests for Phase 1 Observability Foundation:
- Real health check probes (Qdrant, Database, LLM provider resolution, degraded flag)
- Structured logging configuration
- Sentry PII sanitization
"""
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.logger import logger, setup_logger, JsonFormatter
import logging


def test_health_check_endpoint():
    """GET /health must return 200 with probed fields."""
    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        data = res.json()
        assert "database" in data
        assert data["database"] == "ok"
        assert data["dependencies"]["staff_storage"]["status"] == "ok"
        assert "qdrant" in data
        assert data["qdrant"] in ("ok", "unreachable")
        assert "llm_provider" in data
        assert data["llm_provider"] in ("groq", "gemini", "sarvam", "none")
        assert "degraded" in data
        assert isinstance(data["degraded"], bool)
        assert "status" in data
        assert data["status"] in ("healthy", "degraded", "unhealthy")
        assert "app_env" in data
        assert "default_language" in data


def test_logger_functionality():
    """Structured logger must function cleanly without errors."""
    test_log = setup_logger("test_observability")
    assert test_log is not None
    # Must log without raising exceptions
    test_log.info("Test info message")
    test_log.warning("Test warning message")
    test_log.error("Test error message")


def test_json_formatter():
    """JsonFormatter should serialize LogRecord to JSON."""
    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="test",
        level=logging.INFO,
        pathname="test.py",
        lineno=10,
        msg="Structured JSON log test",
        args=(),
        exc_info=None,
    )
    formatted = formatter.format(record)
    assert "Structured JSON log test" in formatted
    assert '"level": "INFO"' in formatted
    assert '"logger": "test"' in formatted


def test_health_check_low_memory_mode_reports_ok(monkeypatch):
    """In LOW_MEMORY_MODE=true, OkapiBM25 remedy retrieval is intentional and /health must not mark vector_store unreachable."""
    from app.core.hybrid_rag import HybridRemedyStore, get_shared_remedy_store

    monkeypatch.setenv("LOW_MEMORY_MODE", "true")
    # Isolate the vector-store check from CI's intentionally empty provider configuration.
    from app.config import settings
    monkeypatch.setattr(settings, "GROQ_API_KEY", "test-provider")
    low_mem_store = HybridRemedyStore()
    assert low_mem_store.low_memory_mode is True
    assert low_mem_store.client is None
    assert len(low_mem_store.remedies) > 0

    prev_store = getattr(app.state, "remedy_store", None)
    app.state.remedy_store = low_mem_store
    try:
        with TestClient(app) as client:
            app.state.remedy_store = low_mem_store
            res = client.get("/health")
            assert res.status_code == 200
            data = res.json()
            assert data["qdrant"] == "ok"
            assert data["dependencies"]["vector_store"]["status"] == "ok"
            assert data["dependencies"]["vector_store"]["mode"] == "hybrid_rag"
            assert data["dependencies"]["vector_store"]["engine"] == "bm25_low_memory"
            assert data["dependencies"]["vector_store"]["remedies_indexed"] > 0
            assert data["degraded"] is False
            assert data["status"] == "healthy"
    finally:
        app.state.remedy_store = prev_store if prev_store is not None else get_shared_remedy_store()


def test_health_check_unintended_client_missing_stays_degraded():
    """If non-low-memory store loses client/embeddings unexpectedly, /health still flags unreachable/degraded."""
    from types import SimpleNamespace
    from app.core.hybrid_rag import get_shared_remedy_store

    broken_store = SimpleNamespace(
        client=None,
        low_memory_mode=False,
        storage_mode="bm25_fallback",
        remedies=[{"condition_name": "cough"}],
        collection_name="sanjeevani_remedies",
    )
    prev_store = getattr(app.state, "remedy_store", None)
    app.state.remedy_store = broken_store
    try:
        client = TestClient(app)
        res = client.get("/health")
        assert res.status_code == 200
        data = res.json()
        assert data["qdrant"] == "unreachable"
        assert data["degraded"] is True
        assert data["status"] == "degraded"
    finally:
        app.state.remedy_store = prev_store if prev_store is not None else get_shared_remedy_store()
