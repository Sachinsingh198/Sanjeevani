import asyncio
import base64
import io
import wave
from copy import copy
from time import monotonic
from fastapi import Form
from starlette.concurrency import run_in_threadpool
from typing import Optional
from fastapi import APIRouter, HTTPException, UploadFile, File, Request, Depends
from fastapi.responses import StreamingResponse
from app.config import settings
from app.core.auth import get_optional_current_user
from app.schemas.voice_schemas import (
    TTSRequest, TTSResponse, STTResponse,
    VoiceProviderConfigRequest, VoiceProviderConfigResponse,
    AppSettingsRequest, AppSettingsResponse
)
from app.core.bhashini_engine import BhashiniVoiceEngine
from app.core.tts_engine import (
    IndicTTSEngine, get_shared_tts_engine,
    load_persisted_app_settings
)
from app.core.limiter import limiter
from app.core.logger import logger
from app.core.bhashini_client import bhashini_client
from app.core.sarvam_stt import (
    sarvam_stt_client,
    SarvamNotConfiguredError,
    SarvamSTTRequestError,
)

router = APIRouter(prefix="/voice", tags=["Voice / TTS / STT"])

# Reuses the same markdown-stripping cleaner already used for speech
# synthesis payloads (strips **bold**, *italic*, # headers before speaking).
_voice_engine = BhashiniVoiceEngine()
_indic_tts_engine = get_shared_tts_engine()


async def _synthesize_fallback(clean_text: str, req: TTSRequest) -> TTSResponse:
    try:
        # Isolate per-request provider reporting from simultaneous requests.
        engine = copy(_indic_tts_engine)
        audio_bytes, content_type = await asyncio.wait_for(engine.synthesize(
            text=clean_text,
            language=req.language,
            gender=req.gender,
            provider=req.provider,
            model=req.model,
            speaker=req.speaker,
            speed=req.speed,
        ), timeout=15)
        fmt = "wav" if "wav" in content_type else "mp3"
        provider = getattr(
            engine,
            "last_provider",
            req.provider or _indic_tts_engine.get_primary_provider(),
        )
        return TTSResponse(
            audio_base64=base64.b64encode(audio_bytes).decode("utf-8"),
            format=fmt,
            language=req.language,
            provider=provider,
        )
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Speech synthesis and fallback both failed.",
        )


@router.get("/provider", response_model=VoiceProviderConfigResponse)
async def get_voice_provider():
    """
    Returns the currently active primary voice provider,
    its automatic first fallback, model/speaker selections, and backend readiness.
    """
    return _indic_tts_engine.get_provider_status()


@router.post("/provider", response_model=VoiceProviderConfigResponse)
async def set_voice_provider(req: VoiceProviderConfigRequest):
    """Validate client overrides without reconfiguring other sessions."""
    config = _indic_tts_engine.get_provider_status().copy()
    overrides = req.model_dump(exclude_none=True, exclude={"clear_cache"})
    provider = overrides.get("provider", config["primary"])
    if provider not in ("sarvam", "bhashini"):
        raise HTTPException(400, "Unknown speech provider.")
    config.update(overrides)
    config.update(primary=provider, provider=provider,
                  fallback="sarvam" if provider == "bhashini" else "bhashini")
    return config


@router.get("/settings", response_model=AppSettingsResponse)
async def get_app_settings(user: Optional[dict] = Depends(get_optional_current_user)):
    """
    Returns persisted application settings scoped to the authenticated user (stored in
    user.settings_json), falling back cleanly to disk/default settings for guests.
    """
    import json
    data = await run_in_threadpool(load_persisted_app_settings)
    if user and user.get("settings_json"):
        try:
            user_cfg = json.loads(user["settings_json"])
            if isinstance(user_cfg, dict):
                for key in ("tts_speed", "dialect_assistance", "health_alerts", "language_preference"):
                    if key in user_cfg and user_cfg[key] is not None:
                        data[key] = user_cfg[key]
        except Exception:
            pass
    current_speed = getattr(_indic_tts_engine, "tts_speed", 1.0)
    return AppSettingsResponse(
        tts_speed=float(data.get("tts_speed", current_speed)),
        dialect_assistance=bool(data.get("dialect_assistance", True)),
        health_alerts=bool(data.get("health_alerts", True)),
        language_preference=str(data.get("language_preference", "hi")),
    )


@router.post("/settings", response_model=AppSettingsResponse)
async def set_app_settings(
    req: AppSettingsRequest,
    user: Optional[dict] = Depends(get_optional_current_user),
):
    """
    Persists settings to the authenticated user's account without mutating global
    defaults for other sessions. Guests receive resolved overrides for local storage.
    """
    import json
    updates = req.model_dump(exclude_none=True)
    defaults = await get_app_settings(user)
    resolved = defaults.model_copy(update=updates)

    if user and user.get("id") and updates:
        def _persist_user_settings():
            from app.db import get_db_connection, users_table
            from sqlalchemy import select, update
            with get_db_connection() as conn:
                row = conn.execute(
                    select(users_table.c.settings_json).where(users_table.c.id == user["id"])
                ).fetchone()
                existing = {}
                if row and row[0]:
                    try:
                        parsed = json.loads(row[0])
                        if isinstance(parsed, dict):
                            existing = parsed
                    except Exception:
                        existing = {}
                existing.update(updates)
                conn.execute(
                    update(users_table)
                    .where(users_table.c.id == user["id"])
                    .values(settings_json=json.dumps(existing, ensure_ascii=False))
                )
        try:
            await run_in_threadpool(_persist_user_settings)
        except Exception as err:
            logger.warning(f"[Voice Settings] Failed to persist user settings: {type(err).__name__}")
    return resolved


@router.post("/tts", response_model=TTSResponse)
@limiter.limit("60/minute")
async def synthesize_speech(request: Request, req: TTSRequest):
    """
    Converts text to natural speech using active Primary Voice Provider (Bhashini / Sarvam)
    with automatic mutual fallback and Neural Indic (Edge TTS) offline fallback.
    """
    clean = _voice_engine.format_tts_payload(req.text, target_lang=req.language)["clean_text"]
    return await _synthesize_fallback(clean, req)


async def _create_tts_stream_response(
    clean_text: str,
    language: str,
    gender: str,
    provider: Optional[str] = None,
    model: Optional[str] = None,
    speaker: Optional[str] = None,
    speed: Optional[float] = None,
) -> StreamingResponse:
    if not clean_text:
        clean_text = "Namaste."

    stream_kwargs = {}
    if provider:
        stream_kwargs["provider"] = provider
    if model:
        stream_kwargs["model"] = model
    if speaker:
        stream_kwargs["speaker"] = speaker
    if speed is not None:
        stream_kwargs["speed"] = speed

    source = copy(_indic_tts_engine).synthesize_stream(
        text=clean_text, language=language, gender=gender, **stream_kwargs
    )
    deadline = monotonic() + 18
    try:
        first = await asyncio.wait_for(anext(source), 14)
    except Exception as err:
        raise HTTPException(503, "Speech playback is temporarily unavailable.") from err

    async def chunks():
        try:
            yield first
            while True:
                yield await asyncio.wait_for(anext(source), max(0, deadline - monotonic()))
        except StopAsyncIteration:
            return
        finally:
            await source.aclose()

    mime = "audio/wav" if first.startswith(b"RIFF") else "audio/mpeg"
    return StreamingResponse(chunks(), media_type=mime, headers={"Cache-Control": "no-store"})


@router.post("/tts/stream")
@limiter.limit("60/minute")
async def synthesize_speech_stream(request: Request, req: TTSRequest):
    """
    Streams synthesized audio chunks directly from active provider for low-latency playback.
    """
    clean = _voice_engine.format_tts_payload(req.text, target_lang=req.language)["clean_text"]
    return await _create_tts_stream_response(
        clean,
        req.language,
        req.gender,
        provider=req.provider,
        model=req.model,
        speaker=req.speaker,
        speed=req.speed,
    )


MAX_RECORDING_BYTES = 6 * 1024 * 1024
MAX_SECONDS = 60


def _normalize_audio(data: bytes) -> bytes:
    """Bound decoded duration, including WebM recordings without duration metadata."""
    import av
    output = io.BytesIO()
    try:
        with av.open(io.BytesIO(data), options={"protocol_whitelist": "pipe"}) as source, wave.open(output, "wb") as dest:
            if not source.streams.audio or source.streams.video:
                raise HTTPException(415, "An audio recording is required.")
            dest.setparams((1, 2, 16000, 0, "NONE", "NONE"))
            converter = av.AudioResampler(format="s16", layout="mono", rate=16000)
            duration = 0.0
            for frame in source.decode(audio=0):
                duration += frame.samples / frame.sample_rate
                if duration > MAX_SECONDS:
                    raise HTTPException(413, "Record up to 60 seconds at a time.")
                for part in converter.resample(frame):
                    dest.writeframesraw(bytes(part.planes[0])[:part.samples * 2])
            if not duration:
                raise HTTPException(422, "No audio frames found.")
            for part in converter.resample(None):
                dest.writeframesraw(bytes(part.planes[0])[:part.samples * 2])
    except (av.error.FFmpegError, ValueError, EOFError, OSError) as err:
        raise HTTPException(422, "Unreadable recording. Please record again.") from err
    return output.getvalue()


@router.post("/stt", response_model=STTResponse)
@limiter.limit("30/minute")
async def transcribe_speech(
    request: Request,
    file: UploadFile = File(...),
    language: str = Form("auto"),
    provider: Optional[str] = Form(None),
):
    data = await file.read(MAX_RECORDING_BYTES + 1)
    if len(data) > MAX_RECORDING_BYTES:
        raise HTTPException(413, "Recording exceeds 6 MiB.")
    if not data:
        raise HTTPException(422, "Empty recording.")
    audio = await run_in_threadpool(_normalize_audio, data)
    primary = provider or _indic_tts_engine.get_primary_provider()
    order = ("sarvam", "bhashini") if primary == "sarvam" else ("bhashini", "sarvam")
    language = language.lower()
    hint = "en-IN" if language.startswith("en") else "hi-IN"
    deadline = monotonic() + 18
    configured = False
    empty = False
    for name in order:
        client = sarvam_stt_client if name == "sarvam" else bhashini_client
        if not client.is_configured:
            continue
        configured = True
        try:
            if name == "sarvam":
                call = client.transcribe_audio(
                    audio_bytes=audio, content_type="audio/wav", model="saaras:v3",
                    mode="codemix", language_code=None if language == "auto" else hint,
                )
            else:
                call = client.transcribe(audio_bytes=audio, content_type="audio/wav", language=hint[:2])
            result = await asyncio.wait_for(call, max(0, min(10, deadline - monotonic())))
            transcript = (result.get("transcript") or "").strip()
            if not transcript:
                empty = True
                continue
            return STTResponse(transcript=transcript, language_code=result.get("language_code") or hint,
                               confidence=result.get("confidence"), provider=name)
        except Exception as err:
            logger.warning(f"Transcription provider {name} failed ({type(err).__name__})")
    if empty:
        return STTResponse(status="no_speech", transcript="", language_code=hint, provider="empty")
    if not configured:
        raise HTTPException(503, "Speech recognition is not configured.")
    raise HTTPException(503, "Speech recognition is temporarily unavailable.")


@router.get("/tts/health")
async def tts_health():
    """Lets the frontend (or health checks) verify TTS provider readiness."""
    return _indic_tts_engine.get_provider_status()