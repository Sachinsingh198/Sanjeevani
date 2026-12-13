import asyncio
import uuid
from unittest.mock import AsyncMock, Mock, patch

import pytest
from fastapi.testclient import TestClient

from app.api import voice, chat
from app.main import app
from app.models import create_tables
from app.schemas.chat_schemas import ChatRequest
from tests.test_sarvam_integrations import recording

client = TestClient(app)


def test_empty_primary_reaches_secondary():
    primary = Mock(is_configured=True, transcribe_audio=AsyncMock(return_value={"transcript": " "}))
    secondary = Mock(is_configured=True, transcribe=AsyncMock(return_value={"transcript": "test"}))
    with patch.object(voice, "sarvam_stt_client", primary), patch.object(voice, "bhashini_client", secondary):
        res = client.post("/voice/stt", data={"provider": "sarvam", "language": "en-IN"},
                          files={"file": ("input.wav", recording(), "audio/wav")})
    assert res.json()["transcript"] == "test"
    assert secondary.transcribe.await_args.kwargs["language"] == "en"


def test_invalid_and_long_recordings():
    for payload, status in [(b"broken", 422), (recording(61), 413), (b"x" * (6 * 1024**2 + 1), 413)]:
        res = client.post("/voice/stt", files={"file": ("test.wav", payload, "audio/wav")})
        assert res.status_code == status


def test_personal_settings_do_not_mutate_defaults():
    before = client.get("/voice/provider").json()
    chosen = before["fallback"]
    result = client.post("/voice/provider", json={"provider": chosen, "tts_speed": 1.4})
    assert result.json()["primary"] == chosen
    assert client.get("/voice/provider").json() == before


def test_real_graph_events_and_duplicate_suppression():
    create_tables()
    body = {"message_id": str(uuid.uuid4()), "conversation_id": str(uuid.uuid4()),
            "message": "fixture", "include_audio": True}
    def graph(state, **kwargs):
        state.update(detected_tier="Red", clinical_flags=["fixture"], final_reply_text="Ready",
                     dialogue_phase="EMERGENCY", escalation_triggered=True)
        yield "updates", {"triage_node": state}
        yield "values", state
    with patch.object(chat.sanjeevani_workflow, "stream", side_effect=graph) as workflow, \
            patch.object(chat.tts_engine, "synthesize", new_callable=AsyncMock) as audio, \
            patch("app.core.alerts_service.record_emergency_alert"):
        first = client.post("/chat/message/stream", json=body)
        assert first.status_code == 200
        assert first.text.index('"emergency"') < first.text.index('"token"') < first.text.index('"complete"')
        assert first.text.count('"emergency"') == 1
        assert client.post("/chat/message", json=body).status_code == 409
        workflow.assert_called_once()
        audio.assert_not_awaited()


@pytest.mark.asyncio
async def test_chat_worker_does_not_block_loop():
    import threading
    done = threading.Event()
    def worker(*args):
        assert done.wait(2)
        return object()
    with patch.object(chat, "_run_consultation", side_effect=worker):
        request = ChatRequest(conversation_id="test", message="test")
        task = asyncio.create_task(chat._execute_chat_pipeline(request))
        await asyncio.sleep(.05)
        done.set()
        await task



@pytest.mark.asyncio
async def test_no_fake_speech_when_every_provider_fails():
    from app.core.tts_engine import IndicTTSEngine
    engine = IndicTTSEngine()
    with patch.object(engine, "_synthesize_sarvam", new=AsyncMock(return_value=None)), \
         patch.object(engine, "_synthesize_bhashini", new=AsyncMock(return_value=None)), \
         patch.object(engine, "_synthesize_neural_indic", new=AsyncMock(return_value=None)):
        with pytest.raises(RuntimeError, match="No speech provider"):
            await engine.synthesize("Test unavailability")
        assert not len(engine.memory_cache)
