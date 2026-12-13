import pytest
import asyncio
from app.core.bhashini_engine import BhashiniVoiceEngine
from app.core.tts_engine import IndicTTSEngine

@pytest.fixture
def engine():
    return BhashiniVoiceEngine(lexicon_path="DATA/garhwali_lexicon.json")

def test_garhwali_throat_translation(engine):
    """'Gale ma bhyo' must be translated to 'gale me dard aur kharash'."""
    raw_input = "Mujhe subah se gale ma bhyo lagyun hai."
    normalized = engine.normalize_dialect(raw_input)
    assert "gale me dard aur kharash" in normalized.lower()

def test_garhwali_headache_translation(engine):
    """'Mund peed' must translate to 'sar dard'."""
    raw_input = "Do din se mund peed ho raha hai."
    normalized = engine.normalize_dialect(raw_input)
    assert "sar dard" in normalized.lower()

def test_tts_payload_cleaner(engine):
    """Markdown asterisks and bold tags must be stripped before speech synthesis."""
    markdown_text = "Aapke liye **Tulsi-Mulethi** ka *kwath* labhkari hai."
    payload = engine.format_tts_payload(markdown_text)
    assert "**" not in payload["clean_text"]
    assert "*" not in payload["clean_text"]
    assert "Tulsi-Mulethi" in payload["clean_text"]

def test_auto_detect_garhwali_roman(engine):
    """Detects Garhwali language in Roman script."""
    text1 = "Miku mund ma bhyo ho rahyu chha"
    assert engine.detect_language(text1) == "garhwali"

    text2 = "Dainu bhula, kani chha?"
    assert engine.detect_language(text2) == "garhwali"

def test_auto_detect_garhwali_devanagari(engine):
    """Detects Garhwali language in Devanagari script."""
    text1 = "दैणु भूला, कनि छा?"
    assert engine.detect_language(text1) == "garhwali"

    text2 = "मि कु मुंड पीड होंदू छ"
    assert engine.detect_language(text2) == "garhwali"

def test_auto_detect_english(engine):
    """Detects English language."""
    text = "Hello doctor, I have a cough and cold since yesterday"
    assert engine.detect_language(text) == "english"

def test_auto_detect_hindi(engine):
    """Detects standard Hindi / Hinglish."""
    text = "Namaste doctor, mujhe do din se sar dard hai"
    assert engine.detect_language(text) == "hindi"

@pytest.mark.asyncio
async def test_indic_tts_synthesis():
    """Synthesizes speech using the Indic TTS engine and verifies MP3 stream."""
    tts = IndicTTSEngine()
    from unittest.mock import AsyncMock, patch
    from tests.test_sarvam_integrations import recording
    with patch.object(tts, "_synthesize_sarvam", new=AsyncMock(return_value=None)), \
         patch.object(tts, "_synthesize_bhashini", new=AsyncMock(return_value=None)), \
         patch.object(tts, "_synthesize_neural_indic", new=AsyncMock(return_value=recording().getvalue())):
        audio_bytes, media_type = await tts.synthesize("Namaste! Main Sanjeevani hoon.", language="hi")
    assert media_type in ("audio/mpeg", "audio/wav")
    assert len(audio_bytes) > 500  # Valid audio data

def test_expanded_garhwali_detection(engine):
    """Verifies that various spoken Garhwali phrases in both scripts are correctly identified."""
    assert engine.detect_language("meru mund dukh ro chha") == "garhwali"
    assert engine.detect_language("दाज्यू म्यारु पेट मा घणी पीर हो रयी छ") == "garhwali"
    assert engine.detect_language("रात बटि तेज बुखार और कपकपी लगणी छ") == "garhwali"
    assert engine.detect_language("miku pait ma marod uthni chha") == "garhwali"
    assert engine.detect_language("twari takleef kaba bati chha?") == "garhwali"

def test_curated_garhwali_context(engine):
    """Verifies that symptom-specific authentic Garhwali dialogues are retrieved."""
    ctx_roman = engine.get_curated_garhwali_context("mund pid", is_devanagari=False)
    assert "mund" in ctx_roman.lower()
    assert "ma" in ctx_roman.lower()

    ctx_dev = engine.get_curated_garhwali_context("पैट मा पीर", is_devanagari=True)
    assert "पैट" in ctx_dev or "पीर" in ctx_dev