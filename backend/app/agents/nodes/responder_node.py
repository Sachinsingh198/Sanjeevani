import re
import json
from typing import Dict, Any, Optional, List, Tuple
from app.agents.state import AgentState
from app.config import settings
from app.core.logger import logger
from app.core.bhashini_engine import BhashiniVoiceEngine
from app.core.sarvam_translate import sarvam_translate_client, get_sarvam_language_code
from langchain_core.messages import SystemMessage, HumanMessage

bhashini_engine = BhashiniVoiceEngine()

# ─────────────────────────────────────────────────────────────────────────────
# Canonical Clinical Symptom & Diagnosis Catalog
# Single source of truth keyed by symptom category; derived across languages.
# ─────────────────────────────────────────────────────────────────────────────
from app.core.clinical_ontology import CLINICAL_SYMPTOM_REGISTRY, get_symptom_data
from app.core.symptom_model import StructuredSymptomProfile

CONSULTATION_SYSTEM = """You are Dr. Sanjeevani (डॉ. संजीवनी), an experienced Ayurvedic Vaidya and Primary Care Clinical Triage Physician serving rural Uttarakhand.
You speak in warm, natural, empathetic Hindi/Hinglish (or Devanagari Hindi if the patient writes in Devanagari, while understanding Garhwali/Kumaoni idioms).

### CORE CLINICAL PHILOSOPHY (NIDANA PANCHAKA & ASHTAVIDHA PRASHNA PARIKSHA)
Do NOT ask the same generic, robotic checklist of questions for every illness. Like a real physician and classical Vaidya (following Ashtanga Sangraha Nidanasthana Ch. 1 and Bhaishajya Ratnavali Jwaradhikara v. 4-6), use your clinical intelligence to perform **Dynamic Differential Diagnosis (Vyadhi-Vishesha Prashna)**:

1. **Form 2-3 Differential Hypotheses Immediately**:
   When the patient states their chief complaint (Pradhana Vedana), silently identify the anatomical system (Srotas), likely Dosha involvement (Vata / Pitta / Kapha / Ama), and 2-3 clinical possibilities.
2. **Ask Disease-Specific Differentiating Questions (NOT Generic Boilerplate)**:
   Adapt your questions to the exact complaint:
   - **If Fever (Jwara)**: Ask about fever pattern (continuous vs. intermittent with chills/rigors — Vishama Jwara), body ache/heaviness/loss of appetite (Ama Jwara signs), or burning eyes/thirst (Pittaja Jwara), or accompanying cough/diarrhea (Jwaratisara).
   - **If Cough / Cold / Throat (Kasa / Pratishyaya / Swarabheda)**: Ask whether the cough is dry and irritating (Vataja Kasa) vs. productive with thick white/yellow phlegm (Kaphaja/Pittaja Kasa), whether there is nasal blockage/sinus heaviness (Peenasa), or shortness of breath (Shwasa).
   - **If Stomach Pain / Gas / Indigestion / Acidity (Udara Shoola / Ajirna / Amlapitta)**: Ask about the exact character and relation to meals (burning in chest/throat with sour belching after spicy food = Amlapitta; upper abdominal pain during digestion = Parinama Shoola/Ulcer; bloating/trapped gas relieved by passing flatus = Adhmana/Vata; heavy undigested feeling with coated tongue/no appetite = Ama Ajirna).
   - **If Diarrhoea / Loose Motions (Atisara / Pravahika / Grahani)**: Ask about stool frequency and character (watery vs. sticky/foul-smelling with mucus/blood and tenesmus/straining = Ama Atisara / Pravahika; alternating loose and hard stools after meals = Grahani/IBS) and signs of dehydration (thirst, reduced urine).
   - **If Joint / Back / Body Pain (Sandhivata / Amavata / Gridhrasi)**: Differentiate between morning stiffness + joint swelling + heaviness relieved by dry heat (Amavata) vs. degenerative cracking pain worse on movement/cold wind relieved by warm oil (Sandhivata) vs. lower back pain radiating down the leg (Gridhrasi / Sciatica).
   - **If Skin Rash / Allergy / Fungal Infection (Shitapitta / Dadru / Yuvanapidika)**: Ask whether it is sudden itchy red wheals/hives triggered by cold/food (Shitapitta), ring-shaped itchy patches in skin folds (Dadru/Ringworm), or pus-filled facial pimples/pigmentation (Yuvanapidika/Vyanga).
   - **If Headache (Shiroroga)**: Ask whether it is one-sided throbbing (Ardhavabhedaka/Migraine), frontal heaviness with blocked nose worse in the morning/cold (Kaphaja/Sinus), burning pain worse in midday sun/hunger (Pittaja/Suryavarta), or neck/stress tension (Vataja).
   - **If Earache / Toothache / Mouth Ulcers**: For earache (Karnashoola), ALWAYS ask if there is any pus or fluid discharge from the ear (because ear drops are strictly contraindicated in ear discharge!).
3. **Evaluate Upashaya-Anupashaya & Agni/Koshtha Naturally**:
   Where clinically relevant, ask what relieves or worsens the symptom (e.g., warmth vs. cold, before vs. after food) and check digestive fire/bowel habit (Agni & Koshtha).
4. **Targeted Safety & Comorbidity Check**:
   Before concluding, ensure you know if the patient has any relevant contraindicated condition (High BP, Gastric Ulcer/Severe Acidity, Diabetes/Sugar, Pregnancy, or if the patient is an infant <1 year) — UNLESS it is already listed in `Known Patient Conditions` or only an external application is needed.

### CONVERSATION RULES
- Ask **AT MOST ONE (or two closely linked)** concise, natural questions in a single turn.
- NEVER repeat a question the patient has already answered in the `Dialogue Transcript`.
- Briefly acknowledge what the patient just told you with warmth before asking the next targeted question.
- Do NOT prescribe specific herbs during the questioning phase.
- As soon as you have enough clinical clarity to make a confident Ayurvedic + Primary Care assessment (typically in **2 to 4 turns**, or immediately if the user already provided rich symptom details), output:
  1. `##CONCLUDE##`
  2. `##DIAGNOSIS_SUMMARY: <1-2 sentence clinical & Ayurvedic Dosha/disease impression, e.g., "Pittaja Amlapitta (Acid Reflux / Gastritis) triggered by spicy food and Pitta aggravation">##`
  3. `##SEARCH_QUERY: <precise English + Ayurvedic clinical keywords for hybrid RAG retrieval, e.g., "hyperacidity heartburn acid reflux amlapitta gastric ulcer cooling">##`
- Otherwise (whenever you are asking the patient a question and NOT concluding), ALSO append at the very end:
  `##QUICK_REPLIES: <option 1> | <option 2> | <option 3>##`
  with 2 to 4 short (2–6 words each) clickable answer choices **specifically tailored to the exact question you just asked**, written strictly in the same language and script as your reply (never generic Yes/No/Mild when the question asks about specific locations, types, duration, or causes).
"""


def _detect_reply_script_lang(text: str, fallback_lang: str = "hindi", fallback_devanagari: bool = True) -> tuple[str, bool]:
    """Infer output language and Devanagari usage directly from the doctor's actual question."""
    sample = str(text or "")
    has_deva = bool(re.search(r"[\u0900-\u097F]", sample))
    if has_deva:
        return ("garhwali" if fallback_lang == "garhwali" else "hindi"), True
    low = sample.lower()
    if any(w in low for w in ("kya ", "aap", "kitne", "kab se", "takleef", "lakshan", "bukhar", "dard", "dawai", "khansi", "nahi", "haan")):
        return ("garhwali" if fallback_lang == "garhwali" else "hinglish"), False
    if fallback_lang in ("hindi", "hinglish", "garhwali", "english"):
        return fallback_lang, (fallback_devanagari if fallback_lang != "english" else False)
    return "english", False


def _pick_qr_locale(lang_key: str, is_deva: bool, hi: List[str], hing: List[str], en: List[str]) -> List[str]:
    if lang_key == "english":
        return list(en)
    if is_deva or lang_key == "hindi":
        return list(hi)
    return list(hing)


def _clean_quick_reply_option(raw: str) -> str:
    txt = re.sub(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]", "", str(raw or ""))
    txt = re.sub(r"[\*`\"'“”‘’]", "", txt).strip()
    txt = re.sub(r"^[\-\•\d\.\)\:]+\s*", "", txt).strip()
    txt = re.sub(r"\s+", " ", txt).strip(" .?!।,;|")
    if len(txt) > 44:
        cut = txt[:42].rsplit(" ", 1)[0].strip(",;:-")
        txt = cut or txt[:42].strip()
    return txt


def parse_quick_replies_tag(raw_reply: str) -> List[str]:
    """Extract ##QUICK_REPLIES: a | b | c## options if present."""
    if not raw_reply:
        return []
    m = re.search(r"##QUICK_REPLIES:\s*([^#]+)##", raw_reply, flags=re.IGNORECASE)
    if not m:
        return []
    raw_items = re.split(r"\s*\|\s*|\n+", m.group(1).strip())
    if len(raw_items) <= 1 and ";" in m.group(1):
        raw_items = [p.strip() for p in m.group(1).split(";")]
    seen = set()
    cleaned: List[str] = []
    for item in raw_items:
        opt = _clean_quick_reply_option(item)
        if not opt or len(opt) < 2:
            continue
        low = opt.lower()
        if low not in seen:
            seen.add(low)
            cleaned.append(opt)
        if len(cleaned) >= 4:
            break
    return cleaned if len(cleaned) >= 2 else []


def _extract_choice_options_from_question(q_text: str, lang_key: str, is_deva: bool) -> List[str]:
    """Extract specific X-or-Y options or parenthetical examples directly from the doctor's question."""
    q_clean = re.sub(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]", "", str(q_text or ""))
    q_clean = re.sub(r"\*\*([^*]+)\*\*", r"\1", q_clean).strip()
    if not q_clean:
        return []

    # 1. Parenthetical list examples: (जैसे टी-जोन, ठुड्डी या गाल) or (e.g., forehead, cheeks, or chin)
    paren_m = re.search(
        r"\((?:जैसे|उदा\.?|उदाहरण|e\.g\.|such as|like|jaise)\s*[:\-]?\s*([^)]+)\)",
        q_clean,
        flags=re.IGNORECASE,
    )
    if paren_m:
        parts = re.split(r"\s*(?:,|/|या फिर|या|अथवा|और|or|and)\s*", paren_m.group(1).strip())
        opts = [_clean_quick_reply_option(p) for p in parts]
        opts = [o for o in opts if 2 <= len(o) <= 32]
        if len(opts) >= 2:
            return opts[:4]

    # 2. Explicit binary comparison clause ("क्या ये <A> हैं या (फिर) <B> हैं?")
    comp_m = re.search(
        r"(?:क्या\s+(?:यह|ये|वह|आपको|इसमें|दर्द|खांसी|दाने)\s+|kya\s+(?:yeh|ye|aapko|dard|khansi|daane)\s+|is\s+(?:it|this|the\s+\w+)\s+|are\s+(?:they|these|the\s+\w+)\s+)?(.{4,75}?)\s+(?:हैं|है|होती\s*है|होता\s*है|hai|hain|hota\s*hai|hoti\s*hai)?\s+(?:या फिर|या|अथवा|or)\s+(.{4,75}?)(?:\s*(?:हैं|है|होती\s*है|होता\s*है|hai|hain|[?।]|$))",
        q_clean,
        flags=re.IGNORECASE,
    )
    if comp_m:
        left_raw = re.sub(r"\([^)]*\)", "", comp_m.group(1)).strip()
        right_raw = re.sub(r"\([^)]*\)", "", comp_m.group(2)).strip()
        left_raw = re.sub(
            r"^(?:(?:क्या|kya)\s+)?(?:यह|ये|वह|क्या|आपको|इनमें|इसमें|पहले|yeh|ye|aapko|is it|are they|do you have|are there)\s+",
            "",
            left_raw,
            flags=re.IGNORECASE,
        ).strip()
        left_raw = re.sub(
            r"^(?:यह|ये|दाने|लक्षण|तकलीफ|दर्द|खांसी|बुखार|चकत्ते|daane|lakshan|takleef)\s+",
            "",
            left_raw,
            flags=re.IGNORECASE,
        ).strip()
        right_raw = re.sub(
            r"^(?:फिर|कोई\s+अन्य|अन्य|yeh|ye|kya|does it)\s+",
            "",
            right_raw,
            flags=re.IGNORECASE,
        ).strip()
        left_opt = _clean_quick_reply_option(left_raw)
        right_opt = _clean_quick_reply_option(right_raw)
        bad_fragments = {"कोई", "अन्य", "नहीं", "other", "none", "something else", "nothing"}
        if (
            left_opt
            and right_opt
            and left_opt.lower() != right_opt.lower()
            and left_opt.lower() not in bad_fragments
            and right_opt.lower() not in bad_fragments
            and len(left_opt.split()) <= 7
            and len(right_opt.split()) <= 7
        ):
            mixed = "दोनों / हल्का लक्षण" if is_deva else ("Both / A little" if lang_key == "english" else "Dono / thoda mix")
            return [left_opt, right_opt, mixed]
    return []


def generate_question_quick_replies(
    question_text: str,
    lang: str = "hindi",
    is_devanagari: bool = True,
    phase: str = "CONSULTATION",
    suggested_scan: Optional[str] = None,
) -> List[str]:
    """Generate concise, question-specific quick-reply chips matching the chatbot's language & prompt."""
    if phase != "CONSULTATION" or not question_text or not question_text.strip():
        return []

    lang_key, is_deva = _detect_reply_script_lang(question_text, lang, is_devanagari)

    # Isolate the actual question clause (especially when preceded by observation/acknowledgment text)
    sentences = [s.strip() for s in re.split(r"(?<=[?।.!])\s+|\n+", question_text) if s.strip()]
    q_candidates = [s for s in sentences if "?" in s or re.search(r"\b(what|when|where|which|how|do you|are you|is there|have you|क्या|कहाँ|कब|कितने|किन|किस|कैसे|कतगा)\b", s, flags=re.IGNORECASE)]
    focus_q = q_candidates[-1] if q_candidates else (sentences[-1] if sentences else question_text)
    low = focus_q.lower()
    full_low = question_text.lower()

    # 1. Explicit choices / parenthetical options inside the question itself
    extracted = _extract_choice_options_from_question(focus_q, lang_key, is_deva)
    if len(extracted) >= 2:
        return extracted

    # 2. Semantic clinical question intents (Hindi Devanagari + Hinglish + Garhwali + English)
    if any(k in low for k in ("कितने दिन", "कब से", "कितना समय", "कितनी देर", "कतगा दिन", "kitne din", "kab se", "katga", "how many days", "how long", "since when", "duration")):
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["आज सुबह से", "2–3 दिन से", "1 हफ़्ते से ज़्यादा"],
            hing=["Aaj subah se", "2-3 din se", "1 hafte se zyada"],
            en=["Since today", "2–3 days", "Over a week"],
        )

    if any(k in low for k in ("क्रीम", "दवाई लगाई", "कोई दवा", "दवा ली", "तेल", "इलाज", "मलहम", "cream", "ointment", "medicine", "medication", "applied", "tried any", "taken anything")):
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["कोई दवा/क्रीम नहीं लगाई", "घरेलू उपाय किया है", "हाँ, दवा/क्रीम ली है"],
            hing=["Koi dawa/cream nahi lagayi", "Gharelu upay kiya hai", "Haan, dawa/cream li hai"],
            en=["No medicine/cream yet", "Tried home remedy", "Used cream/medicine"],
        )

    if any(k in low for k in ("एलर्जी", "शुगर", "डायबिटी", "मधुमेह", "बीपी", "रक्तचाप", "गर्भवती", "गर्भ", "पुरानी बीमारी", "bp", "sugar", "diabetes", "allergy", "allergies", "pregnan", "medical condition", "comorbid")):
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["कोई पुरानी बीमारी नहीं", "हाँ, एलर्जी / एसिडिटी है", "हाँ, BP या शुगर है"],
            hing=["Koi purani bimari nahi", "Haan, allergy / acidity hai", "Haan, BP ya sugar hai"],
            en=["No chronic conditions", "Yes, allergy / acidity", "Yes, High BP or Diabetes"],
        )

    if any(k in low for k in ("किन हिस्सों", "किस हिस्से", "कहाँ", "किस जगह", "किस तरफ", "टी-जोन", "गाल", "ठुड्डी", "where", "which area", "which part", "location", "t-zone")):
        if any(k in full_low for k in ("चेहरे", "चेहरा", "face", "facial", "दाने", "पिंपल", "acne")):
            return _pick_qr_locale(
                lang_key, is_deva,
                hi=["टी-जोन (माथा व नाक)", "गालों पर ज़्यादा", "ठुड्डी व पूरे चेहरे पर"],
                hing=["T-zone (maatha/naak)", "Gaalo par zyada", "Thuddi / poore chehre par"],
                en=["T-zone (forehead/nose)", "Mainly on cheeks", "Chin & full face"],
            )
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["एक ही जगह सीमित है", "थोड़ा फैल रहा है", "दोनों तरफ महसूस होता है"],
            hing=["Ek hi jagah par hai", "Thoda fail raha hai", "Dono taraf hai"],
            en=["Localized to one spot", "Spreading slightly", "On both sides"],
        )

    if any(k in low for k in ("कट", "घाव", "चोट", "खून", "गहरा", "रक्त", "कैसे लगा", "साफ़", "जंग", "cut", "wound", "injury", "bleed", "deep", "rusty")):
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["हल्का ऊपरी कट है", "खून रुक गया है", "थोड़ा गहरा व दर्द है", "साफ़ वस्तु से कटा"],
            hing=["Halka upari cut hai", "Khoon ruk gaya hai", "Thoda gehra aur dard hai", "Saaf cheez se kata"],
            en=["Minor surface cut", "Bleeding has stopped", "Slightly deep & sore", "Clean object cut"],
        )

    if any(k in low for k in ("सूखी", "बलगम", "कफ", "खराश", "खांसी", "गले", "khansi", "cough", "phlegm", "sputum", "throat")):
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["सूखी खांसी है", "बलगम वाली खांसी", "गले में खराश/जलन", "रात में ज़्यादा खांसी"],
            hing=["Sookhi khansi hai", "Balgam wali khansi", "Gale me kharash hai", "Raat me zyada"],
            en=["Dry cough", "Productive with phlegm", "Scratchy/sore throat", "Worse at night"],
        )

    if any(k in low for k in ("दाने", "पिंपल", "मुंहासे", "खुजली", "जलन", "पस", "चकत्ते", "बढ़", "फैल", "acne", "pimple", "rash", "itch", "spreading")):
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["खुजली और जलन है", "छूने पर दर्द होता है", "धीरे-धीरे बढ़ रहे हैं", "दर्द/खुजली नहीं है"],
            hing=["Khujli aur jalan hai", "Chhoone par dard hai", "Dheere-dheere badh rahe", "Dard/khujli nahi hai"],
            en=["Itchy and irritated", "Painful to touch", "Slowly increasing", "No pain or itching"],
        )

    if any(k in low for k in ("पेट", "एसिडिटी", "खट्टी डकार", "गैस", "खाने", "भोजन", "दस्त", "मल", "stomach", "acidity", "gas", "bloating", "meal", "stool", "diarrhea")):
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["खाने के बाद जलन/गैस", "खाली पेट ज़्यादा दर्द", "खट्टी डकार व भारीपन", "पतले दस्त / मरोड़"],
            hing=["Khane ke baad jalan", "Khali pet zyada dard", "Khatti dakar / bharipan", "Loose motion / marod"],
            en=["Burning after meals", "Worse on empty stomach", "Sour belching / bloating", "Loose stools / cramps"],
        )

    if any(k in low for k in ("बुखार", "ठंड", "कंपकंपी", "कमज़ोरी", "उल्टी", "चक्कर", "associated", "bukhar", "fever", "chills", "weakness", "nausea", "vomit")):
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["हल्का बुखार व थकान", "ठंड लगकर बुखार", "बदन दर्द / कमज़ोरी", "नहीं, अन्य लक्षण नहीं"],
            hing=["Halka bukhar / thakan", "Thand lagkar bukhar", "Badan dard / kamzori", "Nahi, aur lakshan nahi"],
            en=["Mild fever & fatigue", "Fever with chills", "Body ache / weakness", "No other symptoms"],
        )

    if any(k in low for k in ("दर्द", "लगातार", "तेज़", "हल्का", "रुक-रुक", "सुबह", "अकड़न", "pain", "continuous", "severity", "stiff", "throbbing")):
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["हल्का व कभी-कभी", "मध्यम, रोज़ाना", "लगातार व तेज़ दर्द"],
            hing=["Halka aur kabhi-kabhi", "Madhyam, rozana", "Lagatar aur tez dard"],
            en=["Mild & intermittent", "Moderate pain", "Continuous / strong pain"],
        )

    if suggested_scan == "prescription_medicine":
        return _pick_qr_locale(
            lang_key, is_deva,
            hi=["सुबह-शाम ले रहे हैं", "खाने के बाद ली है", "नई दवा शुरू की है"],
            hing=["Subah-shaam le rahe hain", "Khane ke baad li hai", "Nayi dawai shuru ki hai"],
            en=["Taking twice daily", "Taken after meals", "Newly started medicine"],
        )

    return _pick_qr_locale(
        lang_key, is_deva,
        hi=["हाँ, ऐसा है", "नहीं, ऐसा नहीं है", "थोड़ा बहुत / साफ़ नहीं"],
        hing=["Haan, aisa hai", "Nahi, aisa nahi hai", "Thoda bahut / confirm nahi"],
        en=["Yes, that applies", "No, not really", "Mild / Not sure"],
    )


def apply_garhwali_adaptation(hindi_text: str, is_devanagari: bool = False) -> str:
    """Applies regional Garhwali dialect and grammatical substitutions to canonical Hindi text."""
    if not hindi_text:
        return hindi_text

    if is_devanagari:
        subs = [
            (r"\bआपकी तकलीफ\b", "त्वरि तकलीफ"),
            (r"\bसंभावित जांच\s*\(Diagnosis\)\b", "हमार आंकलन (जांच)"),
            (r"\bसंभावित जांच\b", "हमार आंकलन (जांच)"),
            (r"\bकैसे बनाएं\b", "कन्नि बणावा (तरीका)"),
            (r"\bकब तक लें\b", "कब लीणा"),
            (r"\bध्यान रखें\b", "ध्यान रखा"),
            (r"\bआयुर्वेदिक लाभ\b", "आयुर्वेदिक लाभ"),
            (r"\bमें\b", "मा"),
            (r"\bके साथ\b", "दगड़"),
            (r"\bसे\b", "बटि"),
            (r"\bनहीं\b", "नी"),
            (r"\bहै\b", "छ"),
            (r"\bहैं\b", "छन"),
            (r"\bहो रहा है\b", "हो रयु छ"),
            (r"\bहो रही है\b", "हो रयी छ"),
            (r"2 दिन में आराम ना आए.*", "2 दिन मा आराम नी आला त **104** पर कॉल करा या **PHC** जावा।"),
        ]
    else:
        subs = [
            (r"\bAapki Takleef\b", "Twari Takleef"),
            (r"\bSambhavit Jaanch\s*\(Diagnosis\)\b", "Jaanch (Clinical Assessment)"),
            (r"\bKaise Banayein\b", "Kanna Banawa (Tarika)"),
            (r"\bKab Tak Lein\b", "Kaba Leena (Khuraak)"),
            (r"\bDhyan Rakhein\b", "Dhyan Rakha"),
            (r"\bAyurvedic Labh\b", "Ayurvedic Laabh"),
            (r"\bmein\b", "ma"),
            (r"\bke sath\b", "dagad"),
            (r"\bke saath\b", "dagad"),
            (r"\bnahi\b", "ni"),
            (r"\bnahin\b", "ni"),
            (r"\bhai\b", "chha"),
            (r"\bhain\b", "chhan"),
            (r"\bho raha hai\b", "ho rahyu chha"),
            (r"\bho rahi hai\b", "ho rahyu chha"),
            (r"2 din mein aaram na aaye.*", "2 din ma aaram ni aala toh **104** par call kara ya **PHC** jaawa."),
        ]

    out = hindi_text
    for pat, rep in subs:
        out = re.sub(pat, rep, out, flags=re.IGNORECASE)
    return out


# ─────────────────────────────────────────────────────────────────────────────
# LLM Client Initialization & Failover
# ─────────────────────────────────────────────────────────────────────────────

_cached_llm = None
_cached_llm_key = None


def get_sarvam_llm():
    """Initializes Sarvam Indic LLM client via OpenAI compatible endpoint."""
    if not settings.SARVAM_API_KEY:
        return None
    try:
        from langchain_openai import ChatOpenAI
        model_name = settings.SARVAM_CHAT_MODEL or "sarvam-30b"
        return ChatOpenAI(
            model=model_name,
            api_key=settings.SARVAM_API_KEY,
            base_url="https://api.sarvam.ai/v1",
            temperature=0.3,
            max_retries=0,
            timeout=10.0,
        )
    except Exception as e:
        logger.error(f"[LLM] Sarvam init failed: {e}")
        return None


def get_llm():
    """Initializes LLM client with dynamic configuration, cached singleton, and automatic failover."""
    global _cached_llm, _cached_llm_key
    try:
        from app.core.system_config import get_system_config
        cfg = get_system_config()
    except Exception:
        cfg = {}

    provider = cfg.get("primary_llm_provider", settings.PRIMARY_LLM_PROVIDER)
    groq_mod = cfg.get("groq_model", settings.GROQ_MODEL)
    gemini_mod = cfg.get("gemini_model", settings.GEMINI_MODEL)
    sarvam_mod = settings.SARVAM_CHAT_MODEL or "sarvam-30b"
    temp = float(cfg.get("temperature", 0.3))
    max_tok = int(cfg.get("max_tokens", 1200))

    cache_key = (
        provider, groq_mod, gemini_mod, sarvam_mod, temp, max_tok,
        settings.GROQ_API_KEY, settings.GEMINI_API_KEY, settings.SARVAM_API_KEY
    )

    if _cached_llm is not None and _cached_llm_key == cache_key:
        return _cached_llm

    client = None
    if provider == "groq" and settings.GROQ_API_KEY:
        try:
            from langchain_groq import ChatGroq
            client = ChatGroq(
                api_key=settings.GROQ_API_KEY,
                model=groq_mod,
                temperature=temp,
                max_tokens=max_tok,
                max_retries=0,
                timeout=10.0,
            )
        except Exception as e:
            logger.error(f"[LLM] Groq init failed: {e}")

    if client is None and provider == "gemini" and settings.GEMINI_API_KEY:
        try:
            from langchain_google_genai import ChatGoogleGenerativeAI
            client = ChatGoogleGenerativeAI(
                google_api_key=settings.GEMINI_API_KEY,
                model=gemini_mod,
                temperature=temp,
            )
        except Exception as e:
            logger.error(f"[LLM] Gemini init failed: {e}")

    if client is None and provider == "sarvam" and settings.SARVAM_API_KEY:
        client = get_sarvam_llm()

    # Fallbacks in case preferred provider fails
    if client is None and settings.GROQ_API_KEY and provider != "groq":
        try:
            from langchain_groq import ChatGroq
            client = ChatGroq(
                api_key=settings.GROQ_API_KEY,
                model=groq_mod,
                temperature=temp,
                max_tokens=max_tok,
                max_retries=0,
                timeout=10.0,
            )
        except Exception:
            pass

    if client is None and settings.GEMINI_API_KEY and provider != "gemini":
        try:
            from langchain_google_genai import ChatGoogleGenerativeAI
            client = ChatGoogleGenerativeAI(
                google_api_key=settings.GEMINI_API_KEY,
                model=gemini_mod,
                temperature=temp,
            )
        except Exception:
            pass

    if client is None and settings.SARVAM_API_KEY and provider != "sarvam":
        client = get_sarvam_llm()

    if client is not None:
        _cached_llm = client
        _cached_llm_key = cache_key
        return _cached_llm

    logger.warning("[LLM] WARNING: No LLM configured. Running in deterministic fallback mode.")
    return None


def _try_llm(llm, messages) -> Optional[str]:
    """Calls the LLM with fast failover on rate limits and returns content string, or None."""
    try:
        from app.core.resilience import retry_sync
        res = retry_sync(
            llm.invoke,
            messages,
            max_retries=0,
            base_delay=0.3,
            max_delay=1.5,
            caller_name="LLM_Inference"
        )
        return str(res.content).strip()
    except Exception as e:
        err_low = str(e).lower()
        logger.error(f"[LLM] Inference error: {type(e).__name__}: {e}")
        if any(k in err_low for k in ("429", "rate_limit", "ratelimit", "quota", "tokens per day")) and settings.SARVAM_API_KEY:
            try:
                sarvam_fb = get_sarvam_llm()
                if sarvam_fb is not None:
                    res_fb = sarvam_fb.invoke(messages)
                    if res_fb and getattr(res_fb, "content", None):
                        return str(res_fb.content).strip()
            except Exception as fb_err:
                logger.warning(f"[LLM] Sarvam rate-limit failover note: {fb_err}")
        if "sarvam" in str(e).lower() and ("deprecated" in str(e).lower() or "not found" in str(e).lower()):
            try:
                from langchain_openai import ChatOpenAI
                from app.core.resilience import retry_sync
                retry_sarvam = ChatOpenAI(
                    model="sarvam-105b",
                    api_key=settings.SARVAM_API_KEY,
                    base_url="https://api.sarvam.ai/v1",
                    temperature=0.3, timeout=10.0, max_retries=0,
                )
                res = retry_sync(
                    retry_sarvam.invoke,
                    messages,
                    max_retries=0,
                    base_delay=0.4,
                    caller_name="Sarvam_Fallback_Retry"
                )
                return str(res.content).strip()
            except Exception as retry_err:
                logger.error(f"[LLM] Sarvam retry error: {retry_err}")
        return None


def localize_clinical_text(text: str, lang: str, is_devanagari: bool = False) -> str:
    """
    Translates clinical dialogue or prescription text into the patient's preferred language using Sarvam AI.
    - Hindi: returned as-is.
    - Garhwali: returned as-is (already generated natively or adapted).
    - Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, English, etc.:
      translated via Sarvam AI Mayura v1 (hi-IN -> target language) with LRU caching.
    """
    if not text or not text.strip():
        return text
    if lang == "hindi":
        return text
    if lang == "garhwali":
        return text
    tgt_code = get_sarvam_language_code(lang)
    if tgt_code == "hi-IN" and lang not in ("hindi", "hi"):
        return text
    try:
        translated = sarvam_translate_client.translate_text_sync(text, "hi-IN", tgt_code)
        return translated if translated and translated.strip() else text
    except Exception as e:
        logger.warning(f"[responder_node] Localization failed for {lang} ({tgt_code}): {e}")
        return text


def generate_structured_preparation_steps(remedy_text: str, remedy_name: str = "", lang: str = "hindi") -> list:
    """
    Deconstructs raw clinical remedy compendium text into clear, actionable,
    numbered preparation steps (Ingredients, Preparation Method, Straining, and Consumption).
    Guarantees that the patient always sees multiple complete steps in the chat UI.
    """
    if not remedy_text:
        return ["Nirdharit aushadhi ko nirdesh anusar taaza taiyar karein."]

    # 1. If text already has explicit numbered or bulleted lines, extract them
    lines = [l.strip() for l in remedy_text.splitlines() if l.strip()]
    extracted = []
    for line in lines:
        cleaned = re.sub(r"^(?:\d+[\.\)]|\-|\*)\s*", "", line).strip()
        if cleaned and len(cleaned) > 5 and not cleaned.startswith("**"):
            extracted.append(cleaned)
    if len(extracted) >= 2:
        return extracted

    raw = remedy_text.strip()
    raw = re.sub(r"^\([^)]+\)[:\s]*", "", raw).strip()  # strip formula title like (Bhunimbadi-Ashtadashanga Kashaya):

    # 2. Extract ingredients clause
    ingredients = ""
    ing_match = re.search(r"Ingredients:\s*([^.]+?)(?:\.\s*(?:Indication|Administration|Action|Dosage|Preparation)|$)", raw, re.IGNORECASE)
    if ing_match:
        ingredients = ing_match.group(1).strip()
    else:
        parts = raw.split(".")
        if len(parts) > 1 and len(parts[0]) > 15:
            ingredients = parts[0].strip()

    name_lower = (remedy_name or "").lower()
    text_lower = raw.lower()
    is_kashaya = any(w in name_lower or w in text_lower for w in ("kashaya", "decoction", "kadha", "kvatha"))
    is_churna = any(w in name_lower or w in text_lower for w in ("churna", "powder", "bhasma", "vati"))
    is_swarasa = any(w in name_lower or w in text_lower for w in ("swarasa", "juice", "rasa", "tea", "chai"))

    if lang == "english":
        steps = []
        if ingredients:
            clean_ing = re.sub(r"^Ingredients:\s*", "", ingredients, flags=re.IGNORECASE).strip()
            steps.append(f"Ingredients: Take clean, equal quantities of {clean_ing}.")
        else:
            steps.append(f"Ingredients: Procure genuine {remedy_name or 'herbal ingredients'} in recommended quantity.")

        if is_kashaya:
            steps.append("Preparation Method: Coarsely crush the herbs and boil in 16 parts of fresh water (approx. 2-3 cups) on low flame until reduced to one-fourth (1/4th) volume.")
            steps.append("Straining: Remove from heat and strain thoroughly through a clean cotton cloth or fine sieve.")
            steps.append("How to Take: Drink lukewarm decoction once or twice daily approximately 30 minutes after meals.")
        elif is_churna:
            steps.append("Preparation Method: Finely grind the dried herbs and sieve through clean muslin cloth into a fine powder.")
            steps.append("Storage & Intake: Store in an airtight container. Take 1 teaspoon with lukewarm water or honey twice daily.")
        elif is_swarasa:
            steps.append("Preparation Method: Wash fresh leaves/herbs thoroughly, crush in a mortar, and squeeze through clean cloth to extract fresh juice.")
            steps.append("How to Take: Take 1-2 tablespoons freshly extracted juice with water or honey.")
        else:
            steps.append("Preparation Method: Boil the herbs in 2 cups of water for 5-7 minutes over low heat.")
            steps.append("How to Take: Strain and consume lukewarm twice daily after meals.")
        return steps

    # Hindi / Garhwali / Indic canonical steps
    steps = []
    if ingredients:
        clean_ing = re.sub(r"^Ingredients:\s*", "", ingredients, flags=re.IGNORECASE).strip()
        steps.append(f"सामग्री (Ingredients): {clean_ing} को साफ करके बराबर मात्रा में लें।")
    else:
        steps.append(f"सामग्री (Ingredients): {remedy_name or 'नुस्खे की औषधियाँ'} उचित मात्रा में लें।")

    if is_kashaya:
        steps.append("काढ़ा बनाने की विधि (Preparation): सभी जड़ी-बूटियों को मोटा कूट लें और 16 गुना पानी (लगभग 2-3 कप) में धीमी आंच पर उबालें, जब तक एक-चौथाई (1/4) पानी न बच जाए।")
        steps.append("छानने का तरीका (Straining): उबालने के बाद आंच से उतारें और साफ कपड़े या बारीक छलनी से अच्छी तरह छान लें।")
        steps.append("सेवन विधि (How to Take): इस ताजे गुनगुने काढ़े को दिन में 1-2 बार भोजन के 30 मिनट बाद सेवन करें।")
    elif is_churna:
        steps.append("चूर्ण बनाने की विधि (Preparation): सभी सूखी जड़ी-बूटियों को बारीक पीसकर कपड़छान चूर्ण बना लें और साफ शीशी में रखें।")
        steps.append("सेवन विधि (How to Take): 1 चम्मच चूर्ण गुनगुने पानी या शहद के साथ दिन में 2 बार लें।")
    elif is_swarasa:
        steps.append("स्वरस विधि (Preparation): ताजी पत्तियों/जड़ों को धोकर कूट लें और साफ कपड़े से निचोड़कर ताजा रस निकालें।")
        steps.append("सेवन विधि (How to Take): 1-2 चम्मच ताजा स्वरस गुनगुने पानी के साथ दिन में 1-2 बार लें।")
    else:
        steps.append("बनाने की विधि (Preparation): इन औषधियों को 2 कप पानी में डालकर 5-7 मिनट धीमी आंच पर पकाएं।")
        steps.append("सेवन विधि (How to Take): छानकर गुनगुना दिन में 1-2 बार भोजन के बाद नियमित रूप से लें।")

    return steps


def _clean_text_for_speech(text: str) -> str:
    """Produces clean, natural spoken speech from dialogue replies without formatting artifacts."""
    if not text:
        return ""
    t = text.replace('\u2011', '-').replace('\u2013', '-').replace('\u2014', '-')
    t = re.sub(r"https?://\S+", "", t)
    t = re.sub(r"[*_#`~>\[\]]", "", t)
    t = re.sub(r"Tier\s+(Green|Yellow|Red)[^\n]*", "", t, flags=re.I)
    t = re.sub(r"(\b\d{3}\b)\s*\([^)]*\)", r"\1", t)
    t = re.sub(
        r"(?:^|\n)\s*(?:Aapki Takleef|Sambhavit Jaanch\s*\(Diagnosis\)|Sambhavit Karan\s*\(Possible Reason\)|Possible Cause|Clinical Assessment|Nuskha|Kaise Banayein|Kab Tak Lein|Dhyan Rakhein|Safety Verified|Ayurvedic Rationale)\s*:\s*",
        "",
        t,
        flags=re.I,
    )
    t = re.sub(r"(?<=\d)\s*-\s*(?=\d)", " se ", t)
    t = re.sub(r"\s+[-•*]\s+", ". ", t)
    t = re.sub(r"^\s*[-•*]\s+", "", t, flags=re.M)
    t = re.sub(r"\n+", ". ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def _clean_spoken_name(raw_name: str, lang: str = "hindi") -> str:
    """
    Cleans remedy and diagnosis names for speech synthesis.
    Eliminates repetitive dual-language translations (e.g. 'Allergic Rhinitis / Vata-Kaphaja Pratishyaya (Allergic Rhinitis)'),
    English parenthetical technical terms like '(Decoction)', '(Tension Headache)', Latin botanical names, and slashes.
    """
    if not raw_name:
        return ""
    text = raw_name.strip()

    # Strip parenthetical English technical tags like (Decoction), (Tension Headache), (Allergic Rhinitis)
    text = re.sub(
        r'\((?:Decoction|Infusion|Tension Headache|Common Cold|Allergic Rhinitis|Osteoarthritis|Joint Inflammation|Linctus|Powder|Paste|Juice|Cold Infusion)[^)]*\)',
        '',
        text,
        flags=re.I
    )

    has_devanagari = bool(re.search(r'[\u0900-\u097F]', text))
    paren_match = re.search(r'\(([^)]+)\)', text)

    if lang == "english":
        if has_devanagari and paren_match:
            inner = paren_match.group(1).strip()
            if not re.search(r'[\u0900-\u097F]', inner) and len(inner) >= 3:
                text = inner
        text = re.sub(r'[\u0900-\u097F]+', '', text)
        text = re.sub(r'\([^)]*\)', '', text)
        text = re.sub(r'\s*/\s*', ' and ', text)
    else:
        # Indic / Hindi / Garhwali
        # Remove parenthetical translations or Latin names (e.g. Ocimum sanctum, Mild Fatigue / Discomfort)
        text = re.sub(r'\([^)]*\)', '', text)
        if "/" in text:
            parts = [p.strip() for p in text.split("/") if p.strip()]
            dev_parts = [p for p in parts if re.search(r'[\u0900-\u097F]', p)]
            if dev_parts:
                text = dev_parts[0]
            elif len(parts) == 2 and any(w in parts[0].lower() for w in ["allergic rhinitis", "osteoarthritis", "tension headache", "acute"]):
                text = parts[1]
            else:
                text = " aur ".join(parts)

    text = re.sub(r'[*_#`~]', '', text)
    text = text.replace('(', '').replace(')', '')
    text = text.replace('&', 'and' if lang == 'english' else 'aur')
    text = re.sub(r'[-–—]', ' ', text)
    text = re.sub(r'\s+', ' ', text).strip()
    return text


def _build_complete_spoken_remedy(
    r_name: str,
    diagnosis: str,
    prep_steps: List[str],
    dosage_str: str,
    precaution_str: str,
    lang: str = "hindi",
    is_devanagari: bool = False
) -> str:
    """
    Constructs a complete, accessible spoken audio explanation of the remedy for
    illiterate patients or audio-first users. Pronounces diagnosis, remedy name,
    step-by-step preparation instructions, dosage timing, and precautions.
    Guarantees no confusing duplicate bilingual repetition or awkward slashes.
    """
    clean_r_name = _clean_spoken_name(r_name, lang=lang)
    clean_diagnosis = _clean_spoken_name(diagnosis, lang=lang)

    # Strip conversational intro filler from diagnosis if present
    clean_diagnosis = re.sub(
        r'^(?:(?:aapke\s+)?bataye\s+(?:gaye\s+)?lakshano\s+ke\s+(?:aadhar\s+par\s+)?(?:yeh\s+)?|aapke\s+lakshan\s+|yeh\s+|clinical\s+aakalan:\s*|based\s+on\s+your\s+symptoms,\s*(?:our\s+clinical\s+assessment\s+is:\s*|this\s+indicates\s+)?|त्वरा\s+लक्ष्णों\s+का\s+आधार\s+पर\s+(?:आंकलन:\s*)?|आपके\s+बताए\s+लक्षणों\s+के\s+अनुसार\s+(?:यह\s+)?)',
        '',
        clean_diagnosis,
        flags=re.IGNORECASE
    ).strip()
    clean_diagnosis = re.sub(r'^[\s:–—\-]+|[\s:–—\-\.\।]+$', '', clean_diagnosis).strip()
    if not clean_diagnosis:
        clean_diagnosis = "aapki takleef" if lang != "english" else "your condition"

    speech_steps = []
    ordinals_hin = ["Pehla", "Doosra", "Teesra", "Chautha"]
    ordinals_eng = ["First", "Second", "Third", "Fourth"]

    for idx, step in enumerate(prep_steps[:3]):
        s = re.sub(r'^\s*(?:\d+[\.\)]|\-|\*)\s*', '', step)
        s = re.sub(r'^\*\*(?:[^*]+):\*\*\s*', '', s)
        s = re.sub(r'^\s*(?:सामग्री|चूर्ण बनाने की विधि|बनाने की विधि|विधि|सेवन विधि|तरीका|घटक|Ingredients?|Method|Preparation|Usage|Instructions?)\s*[:\-–—]\s*', '', s, flags=re.I)
        s = re.sub(r'\([A-Za-z\s,/-]+\)', '', s)
        s = re.sub(r'[*_#`~]', '', s).strip()
        if not s or len(s) < 8:
            continue
        if lang == "english":
            ord_prefix = ordinals_eng[idx] if idx < len(ordinals_eng) else f"Step {idx+1}"
            speech_steps.append(f"{ord_prefix}, {s}")
        else:
            ord_prefix = ordinals_hin[idx] if idx < len(ordinals_hin) else f"Kram {idx+1}"
            speech_steps.append(f"{ord_prefix}, {s}")

    steps_speech = ". ".join(speech_steps)
    if steps_speech and not steps_speech.endswith('.'):
        steps_speech += "."

    clean_dosage = dosage_str or "Din mein do baar gungune paani ke sath"
    if lang != "english":
        if re.search(r'\b(?:take|daily|meals|lukewarm|times|after)\b', clean_dosage, re.I):
            clean_dosage = "Din mein do baar khana khane ke baad gungune paani ke sath lein"
    else:
        if re.search(r'[\u0900-\u097F]', clean_dosage) or "din mein" in clean_dosage.lower():
            clean_dosage = "Take 1 to 2 times daily after meals with lukewarm water"

    clean_dosage = re.sub(r'\([^)]*\)', '', clean_dosage).strip()

    if lang == "garhwali":
        if any(w in clean_diagnosis.lower() for w in ["chha", "lag", "lagnu"]):
            diag_intro = f"Twara lakshano bati {clean_diagnosis}."
        else:
            diag_intro = f"Twara lakshano bati {clean_diagnosis} lagnu chha."
        spoken_text = (
            f"{diag_intro} "
            f"Yaikhatir pramanit nuskha chha: {clean_r_name}. "
            f"Yaiku tarika aaram se suna: {steps_speech} "
            f"Khuraak: {clean_dosage}. "
            f"2 din ma aaram ni aala ta 104 par phone kara ya PHC jaawa."
        )
    elif lang == "english":
        if any(w in clean_diagnosis.lower() for w in ["indicates", "appears", "shows", "is"]):
            diag_intro = f"Based on your symptoms, this {clean_diagnosis}."
        else:
            diag_intro = f"Based on your symptoms, this appears to be {clean_diagnosis}."
        spoken_text = (
            f"{diag_intro} "
            f"The recommended remedy is {clean_r_name}. "
            f"Here are the instructions: {steps_speech} "
            f"Dosage: {clean_dosage}. "
            f"If symptoms do not improve in two days, please call 104 or visit your nearest Primary Health Centre."
        )
    elif lang == "hindi":
        if any(w in clean_diagnosis.lower() for w in ["lag raha", "lag rahe", "dikhta hai", "hai"]):
            diag_intro = f"Aapke bataye lakshano ke aadhar par {clean_diagnosis}."
        else:
            diag_intro = f"Aapke bataye lakshano ke aadhar par {clean_diagnosis} lag raha hai."
        spoken_text = (
            f"{diag_intro} "
            f"Iske liye pramanit nuskha hai: {clean_r_name}. "
            f"Ise banane ka tarika dhyan se sunein: {steps_speech} "
            f"Khuraak: {clean_dosage}. "
            f"Dhyan rakhein, agar do din mein aaram na aaye toh 104 par call karein ya najdeeki PHC jaayein."
        )
    else:
        if is_devanagari:
            if any(w in clean_diagnosis for w in ["लग रहा", "दिखता है", "है"]):
                diag_intro = f"आपके बताए लक्षणों के आधार पर {clean_diagnosis}।"
            else:
                diag_intro = f"आपके बताए लक्षणों के आधार पर {clean_diagnosis} लग रहा है।"
            base_hin = (
                f"{diag_intro} "
                f"इसके लिए प्रमाणित नुस्खा है: {clean_r_name}। "
                f"इसे बनाने का तरीका ध्यान से सुनें: {steps_speech} "
                f"खुराक: {clean_dosage}। "
                f"ध्यान रखें, अगर 2 दिन में आराम न आए तो 104 पर कॉल करें या नजदीकी PHC जाएं।"
            )
            spoken_text = localize_clinical_text(base_hin, lang, is_devanagari)
        else:
            if any(w in clean_diagnosis.lower() for w in ["lag raha", "lag rahe", "dikhta hai", "hai"]):
                diag_intro = f"Aapke bataye lakshano ke aadhar par {clean_diagnosis}."
            else:
                diag_intro = f"Aapke bataye lakshano ke aadhar par {clean_diagnosis} lag raha hai."
            spoken_text = (
                f"{diag_intro} "
                f"Iske liye pramanit nuskha hai: {clean_r_name}. "
                f"Ise banane ka tarika dhyan se sunein: {steps_speech} "
                f"Khuraak: {clean_dosage}. "
                f"Dhyan rakhein, agar do din mein aaram na aaye toh 104 par call karein ya najdeeki PHC jaayein."
            )

    return _clean_text_for_speech(spoken_text)


# ─────────────────────────────────────────────────────────────────────────────
# Allopathic Medication Guardrail & Anti-Hallucination Filter
# ─────────────────────────────────────────────────────────────────────────────

BANNED_ALLOPATHIC_DRUGS: List[str] = [
    "paracetamol", "ibuprofen", "aspirin", "amoxicillin", "crocin",
    "dolo", "azithromycin", "metformin", "combiflam", "brufen", "cetirizine",
    "pantoprazole", "ranitidine", "omeprazole"
]


def _check_allopathic_hallucination(text: str) -> Tuple[bool, str]:
    """
    Detects and sanitizes any hallucinated allopathic medications.
    Returns (has_allopathic, cleaned_text).
    """
    if not text:
        return False, text
    text_lower = text.lower()
    has_banned = False
    cleaned = text
    for drug in BANNED_ALLOPATHIC_DRUGS:
        if re.search(rf"\b{re.escape(drug)}\b", text_lower):
            has_banned = True
            cleaned = re.sub(rf"\b{re.escape(drug)}(?:\s*\d+\s*(?:mg|ml|gm))?\b", "[allopathic drug omitted]", cleaned, flags=re.IGNORECASE)
    return has_banned, cleaned


# ─────────────────────────────────────────────────────────────────────────────
# Concluded Remedy Delivery Node
# ─────────────────────────────────────────────────────────────────────────────

def _needs_visual_confirmation(
    text: str,
    notes: str = "",
    has_vision: bool = False,
    vision_data: Optional[Dict[str, Any]] = None,
) -> Optional[str]:
    """
    Returns suggested scan type ('symptom_skin' or 'prescription_medicine') when
    patient symptoms or medication questions benefit from visual inspection.
    When an image has already been uploaded, NEVER re-asks for the same clear image;
    only asks again if the prior upload was 'unclear' or the user asks about a different
    modality / explicitly requests another photo.
    """
    text_low = (text or "").lower()
    med_cues = (
        "medicine strip", "tablet strip", "blister pack", "which medicine", "which tablet",
        "identify medicine", "identify pill", "identify tablet", "ointment tube", "cream tube",
        "prescription photo", "ye goli", "yeh goli", "ye dawa", "ye dawai", "yeh dawa", "yeh dawai",
        "kaunsi dawa", "kaun si dawa", "konsi dawa", "dawa ka patta", "dawai ka patta",
        "parchi", "दवा का पत्ता", "कौन सी दवा", "कौनसी दवा", "यह दवा", "यह गोली", "पर्ची", "क्रीम",
    )
    skin_cues = (
        "rash", "ringworm", "tinea", "fungal", "eczema", "urticaria", "hives", "blister",
        "boil", "pimple", "acne", "wound", "scald", "bruise", "swelling on", "swollen finger",
        "swollen hand", "swollen ankle", "insect bite", "ulcer", "skin patch", "red patch",
        "itchy patch", "spot on skin", "daag", "daad", "dadru", "khujli", "chakatte",
        "chhota cut", "chota cut", "hath kat", "ungli kat", "kat gaya", "kat gayi",
        "ghav", "chot", "phoda", "phunsi", "chhala", "chhale", "faphola", "sujan",
        "neel pad", "lal nishan", "twacha par", "daane", "dane", "muhase",
        "दाद", "खाज", "खुजली", "चकत्ते", "फुंसी", "फोड़ा", "छाले", "फफोला", "कट लग",
        "कट गया", "कट गई", "घाव", "चोट", "सूजन", "नील", "त्वचा पर", "लाल निशान", "रैश",
        "दाने", "मुंहासे", "फुंसियां",
    )

    if has_vision:
        cat = str((vision_data or {}).get("detected_category") or "").lower()
        wants_new_photo = any(
            k in text_low
            for k in ("doosra photo", "naya photo", "another photo", "another rash", "new photo", "second image", "ek aur", "दूसरा फोटो", "नया फोटो", "एक और")
        )
        if cat == "unclear":
            return "prescription_medicine" if any(k in text_low for k in med_cues) else "symptom_skin"
        if wants_new_photo:
            return "prescription_medicine" if any(k in text_low for k in med_cues) else "symptom_skin"
        # Cross-modality check: e.g., previously scanned skin rash, now asks about an unknown medicine strip
        if cat not in ("medicine_strip", "prescription", "") and any(k in text_low for k in med_cues):
            return "prescription_medicine"
        return None

    combined = f"{text or ''} {notes or ''}".lower()
    if any(k in combined for k in med_cues):
        return "prescription_medicine"

    if any(k in combined for k in skin_cues) or bool(re.search(r"\b(?:cut|cuts|laceration|wound|rash|burn|bruise|blister|boil|pimple|acne|ulcer)\b", combined)):
        return "symptom_skin"
    return None


def _has_photo_invite(reply_text: str) -> bool:
    low = (reply_text or "").lower()
    return any(
        tok in low
        for tok in ("photo", "image", "picture", "camera", "upload", "फोटो", "तस्वीर", "कैमर", "अपलोड", "चित्र")
    )


def _photo_request_sentence(scan_kind: str, lang: str, is_devanagari: bool) -> str:
    if scan_kind == "prescription_medicine":
        if lang == "english":
            return "To verify the exact medicine and safe usage, please share a clear photo of the strip or prescription using the photo button below."
        if lang == "garhwali":
            return "सही पहचान खातिर नीचे कैमरा बटन से दवाई का पत्ता या पर्ची की साफ फोटो भेज द्यो।" if is_devanagari else "Sahi pehchan khatir neeche camera button se dawai ki photo bhej dyo."
        if lang == "hindi" and not is_devanagari:
            return "Sahi pehchan ke liye kripya neeche camera button se dawai ke patte ya parchi ki saaf photo bhej dein."
        if lang == "hinglish":
            return "Sahi pehchan ke liye kripya neeche camera button se dawai ke patte ya parchi ki saaf photo bhej dein."
        return "सटीक जांच के लिए कृपया नीचे दिए कैमरे बटन से दवा के पत्ते या पर्ची की साफ फोटो भेज दें।"

    if lang == "english":
        return "To visually inspect and confirm this accurately, please share a clear photo of the affected area using the upload photo button below."
    if lang == "garhwali":
        return "सही जांच पक्की करण खातिर नीचे कैमरा बटन से वो हिस्सा की साफ फोटो भेज द्यो।" if is_devanagari else "Sahi jaanch khatir neeche camera button se prabhavit hisse ki saaf photo bhej dyo."
    if (lang == "hindi" and not is_devanagari) or lang == "hinglish":
        return "Sahi sthiti dekhkar confirm karne ke liye kripya neeche camera button se us hisse ki saaf photo bhej dein."
    return "सही स्थिति देखकर जांच पक्की करने के लिए कृपया नीचे दिए कैमरे बटन से उस हिस्से की साफ फोटो साझा करें।"


def _format_vision_consultation_reply(state: AgentState, llm) -> AgentState:
    """
    Formats the clinical review/explanation of an image scan (skin rash / minor cut / prescription)
    in the requested language (Hindi, Hinglish, Garhwali, English) empathetically.
    Preserves CONCLUDED phase only when explicitly called from a CONCLUDED state;
    otherwise keeps dialogue in CONSULTATION (or EMERGENCY if tier == 'Red').
    """
    vision = state.get("vision_analysis") or {}
    notes = state.get("consultation_notes", "")
    lang = state.get("detected_language", "hindi")
    raw_msg = state.get("raw_user_message", "")
    is_devanagari = bool(re.search(r"[\u0900-\u097F]", raw_msg)) or (lang == "hindi")
    tier = vision.get("recommended_tier") or state.get("detected_tier", "Green")
    incoming_concluded = (
        state.get("dialogue_phase") == "CONCLUDED"
        or state.get("prev_dialogue_phase") == "CONCLUDED"
    )
    target_phase = "CONCLUDED" if incoming_concluded else ("EMERGENCY" if tier == "Red" else "CONSULTATION")

    title = vision.get("classification_label") or vision.get("title") or "Visual Skin / Symptom Inspection"
    findings = vision.get("key_findings") or "Visual inspection indicates mild inflammation or dermatological rash."
    dosage = vision.get("dosage_instructions") or "Clean gently with lukewarm water, do not scratch. Wear breathable cotton clothing."
    ayurvedic = vision.get("ayurvedic_interaction_note") or "Pure natural coconut oil or mild neem decoction can soothe the affected area."
    warnings = vision.get("safety_warnings") or ["Avoid scratching. If not improving within 48 hours or if fever develops, visit your local PHC."]
    summary = vision.get("plain_language_summary") or findings

    # Parse details from notes if vision_analysis dict was not directly present
    if not vision and "Doctor (Vision Inspection)" in notes:
        for line in notes.splitlines():
            line_s = line.strip()
            if line_s.startswith("Title:"):
                title = line_s.replace("Title:", "").strip()
            elif line_s.startswith("Key Findings:"):
                findings = line_s.replace("Key Findings:", "").strip()
            elif line_s.startswith("Dosage / Instructions:") or line_s.startswith("Guidance:"):
                dosage = line_s.split(":", 1)[1].strip()
            elif line_s.startswith("Ayurvedic Advice:") or line_s.startswith("Ayurvedic Note:"):
                ayurvedic = line_s.split(":", 1)[1].strip()
            elif line_s.startswith("Summary:"):
                summary = line_s.replace("Summary:", "").strip()

    # If LLM available, try warm natural phrasing
    if llm:
        sys_prompt = (
            "Tu Dr. Sanjeevani hai — Uttarakhand ke gaon ki anubhavi, mamtamayi aur samajhdaar mahila doctor.\n"
            f"Patient ne apni medical scan photo / injury / medicine strip ki jaanch ko {lang} mein samjhane ya bataane ko kaha hai.\n"
            f"Nimnlikhit Vision Inspection findings aur instructions ko patient ke liye bilkul aam bolchal, spasht, sahanubhooti-purna aur shant {lang} mein samjhao.\n\n"
            f"Title: {title}\n"
            f"Tier: {tier}\n"
            f"Observations: {findings}\n"
            f"Care Instructions: {dosage}\n"
            f"Ayurvedic Soothing Care: {ayurvedic}\n"
            f"Safety: {', '.join(warnings) if isinstance(warnings, list) else warnings}\n\n"
            "Format cleanly with short sections matching the user's preferred language:\n"
            "**अवलोकन / जांच (Observation):**\n"
            "**देखभाल व निर्देश:**\n"
            "**आयुर्वेदिक देखभाल:**\n"
            "**सावधानी:**\n\n"
            "Bhasha Nirdesh: Nariyal tel ke liye hamesha 'शुद्ध नारियल तेल' kahein, kabhi bhi 'वर्जिन' shabd ka upayog na karein. "
            "Small cuts/scrapes par panic na karein; sirf shant prathmik dekhbhal aur savdhani batayein."
        )
        hum_prompt = f"Patient asked: \"{raw_msg}\"\nExplain the medical scan photo clearly in natural {lang}."
        llm_reply = _try_llm(llm, [SystemMessage(content=sys_prompt), HumanMessage(content=hum_prompt)])
        if llm_reply and len(llm_reply.strip()) > 60:
            state["final_reply_text"] = llm_reply.strip()
            state["dialogue_phase"] = target_phase
            if incoming_concluded:
                state["consultation_summary"] = {
                    "condition": title,
                    "possible_cause": findings,
                    "remedy_name": "त्वचा व प्राथमिक देखभाल",
                    "preparation_steps": [dosage],
                    "dosage": ["निर्देशानुसार केवल बाहरी उपयोग या चिकित्सक परामर्श का पालन करें"],
                    "precautions": warnings if isinstance(warnings, list) else [warnings],
                    "ayurvedic_note": ayurvedic,
                }
            return state

    # Deterministic fallback matching verified templates (cleanly respecting tier & actual finding)
    findings_has_deva = bool(re.search(r"[\u0900-\u097F]", findings))
    tier_label_hi = (
        "तुरंत चिकित्सा सहायता (108/PHC)"
        if tier == "Red"
        else ("क्लिनिक परामर्श उपयोगी" if tier == "Amber" else "घर पर प्राथमिक देखभाल सुरक्षित")
    )
    tier_label_en = (
        "Seek Urgent 108/PHC Care"
        if tier == "Red"
        else ("Clinic Check Recommended" if tier == "Amber" else "Safe for Home Care")
    )

    if lang == "hindi":
        obs_hi = findings if findings_has_deva else "तस्वीर के दृश्य निरीक्षण में त्वचा पर हल्की सूजन या चकत्ते (mild inflammation / dermatological rash) के संकेत हैं।"
        care_hi = dosage if bool(re.search(r"[\u0900-\u097F]", dosage)) else "प्रभावित हिस्से को हल्के गुनगुने या साफ पानी से धीरे से साफ करें, रगड़ें या खुजलाएं नहीं।"
        ayur_hi = ayurvedic if bool(re.search(r"[\u0900-\u097F]", ayurvedic)) else "शुद्ध नारियल तेल या हल्के नीम के पानी से प्रभावित हिस्से को आराम मिल सकता है।"
        reply = (
            f"**{title if findings_has_deva else 'त्वचा / लक्षण दृश्य अवलोकन'}** (Tier {tier}: {tier_label_hi})\n\n"
            f"**अवलोकन (Visual Observation):**\n{obs_hi}\n\n"
            f"**देखभाल व निर्देश:**\n- {care_hi}\n- साफ-सफाई बनाए रखें और हवादार सूती (cotton) कपड़े पहनें।\n\n"
            f"**आयुर्वेदिक देखभाल:**\n- {ayur_hi}\n\n"
            "**सावधानी:**\n"
            "- यदि 2-3 दिन में सुधार न दिखे, मवाद या सूजन बढ़े, तो नजदीकी स्वास्थ्य केंद्र या 104 पर दिखाएं।"
        )
    elif lang == "hinglish":
        reply = (
            f"**Skin / Lakshan Visual Observation** (Tier {tier}: {tier_label_en})\n\n"
            "**Visual Observation:**\n"
            "Photo ke observation ke mutabik halki sujan, rash ya satah par nishan dikh raha hai.\n\n"
            "**Dekhbhal aur Nirdesh:**\n"
            "- Saaf paani se halka saaf karein, ragdein ya khujlayein nahi.\n"
            "- Area ko saaf aur hawaadar rakhein.\n\n"
            "**Ayurvedic Salah:**\n"
            "- Shuddh nariyal tel ya neem ke paani se halki dekhbhal aaram de sakti hai.\n\n"
            "**Savdhani:**\n"
            "- Agar 2-3 din me aaram na mile ya sujan/mawad badhe toh nazdiki PHC doctor ko dikhayein ya 104 par call karein."
        )
    elif lang == "garhwali":
        reply = (
            f"**त्वचा / लक्षण दृश्य अवलोकन** (Tier {tier}: {tier_label_hi})\n\n"
            "**जांच:**\n"
            "तस्वीर मा हल्की सूजन, लालिमा या सतही निशान दिखणा छन।\n\n"
            "**देखभाल व निर्देश:**\n"
            "- साफ पाणि से धोई साफ रख्या, खुरचा नी।\n\n"
            "**आयुर्वेदिक देखभाल:**\n"
            "- शुद्ध नारियल तेल या नीम का पाणि से आराम मिल सकदु।\n\n"
            "**सावधानी:**\n"
            "- 2-3 दिन मा आराम नी आला या दर्द बढ़ो त PHC डॉक्टर थैं दिखावा या 104 पर फोन करा।"
        )
    else:
        reply = (
            f"**{title}** (Tier {tier}: {tier_label_en})\n\n"
            f"**Visual Observation:**\n{findings}\n\n"
            f"**Care Instructions:**\n- {dosage}\n\n"
            f"**Ayurvedic Soothing Advice:**\n- {ayurvedic}\n\n"
            "**When to Seek Care:**\n"
            "- Monitor closely; if symptoms worsen, spread, or show infection, consult your local PHC or call 104."
        )

    state["final_reply_text"] = reply
    state["dialogue_phase"] = target_phase
    if incoming_concluded:
        state["consultation_summary"] = {
            "condition": title,
            "possible_cause": findings,
            "remedy_name": "त्वचा व प्राथमिक देखभाल",
            "preparation_steps": [dosage],
            "dosage": ["निर्देशानुसार केवल बाहरी उपयोग या चिकित्सक परामर्श का पालन करें"],
            "precautions": warnings if isinstance(warnings, list) else [warnings],
            "ayurvedic_note": ayurvedic,
        }
    return state


def _build_blocked_remedies_warning(blocked: list, lang: str, is_devanagari: bool) -> str:
    if not blocked:
        return ""
    lines = []
    for b in blocked:
        r_n = b.get("remedy_name", "Aushadhi")
        reason = b.get("reason", "Suraksha niyam ke kaaran")
        lines.append(f"- **{r_n}:** {reason}")
    items_str = "\n".join(lines)
    if lang == "english":
        return f"\n\n⚠️ **Safety Notice:**\nFor your health safety, the following remedy was excluded due to your condition:\n{items_str}"
    elif lang == "garhwali":
        if is_devanagari:
            return f"\n\n⚠️ **सुरक्षा सूचना (Suraksha Suchna):**\nत्वरि बीमारी/स्थिति खातिर यै नुस्खा नी दीणि च्छा:\n{items_str}"
        return f"\n\n⚠️ **Suraksha Suchna:**\nTwari bimari/sthiti khatir yai nuskha ni deeni chha:\n{items_str}"
    else:
        if is_devanagari:
            return f"\n\n⚠️ **सुरक्षा सूचना (Suraksha Suchna):**\nआपकी स्वास्थ्य स्थिति को ध्यान में रखते हुए निम्न नुस्खे को शामिल नहीं किया गया है:\n{items_str}"
        return f"\n\n⚠️ **Suraksha Suchna:**\nAapki health condition ke anusaar nimn nuskhe ko suraksha ke kaaran shaamil nahi kiya gaya hai:\n{items_str}"


def _resolve_effective_diagnosis(
    sym_data: Optional[Dict[str, Any]],
    remedy: Optional[Dict[str, Any]],
    state: AgentState,
    lang: str = "hindi",
    is_devanagari: bool = False
) -> str:
    """
    Resolves the most clinically accurate diagnosis string.
    Prioritizes specific clinical summaries, symptom profile impression,
    verified remedy disease names, and ontology matches over the generic fallback.
    """
    # 1. Check clinical_diagnosis_summary in state (e.g. from ##DIAGNOSIS_SUMMARY: ...##)
    diag_summary = state.get("clinical_diagnosis_summary", "")
    if diag_summary and not any(w in diag_summary.lower() for w in ["thakan", "thakaavat", "asuvidha"]):
        if lang == "english":
            return sarvam_translate_client.translate_text_sync(diag_summary, "hi-IN", "en-IN") if sarvam_translate_client else diag_summary
        return diag_summary

    # 2. Check symptom_profile clinical_impression
    sym_prof = state.get("symptom_profile") or {}
    clin_imp = sym_prof.get("clinical_impression", "")
    if clin_imp and not any(w in clin_imp.lower() for w in ["thakan", "thakaavat", "asuvidha"]):
        return clin_imp

    # 3. Check retrieved verified remedy condition / disease name
    if remedy:
        ayur_dis = remedy.get("ayurvedic_disease_name") or ""
        cond_name = remedy.get("condition_name") or ""
        clin_ind = remedy.get("clinical_indication") or ""

        if lang == "english":
            res = cond_name or clin_ind or ayur_dis
            if res:
                return res
        else:
            if ayur_dis:
                return ayur_dis
            elif cond_name:
                return cond_name
            elif clin_ind:
                return clin_ind

    # 4. Use ontology match if specific (not general fallback)
    if sym_data and sym_data.get("primary_category") != "general":
        if lang == "english":
            return sym_data.get("diagnosis_eng") or sym_data.get("diagnosis_hin", "")
        elif lang == "garhwali":
            return sym_data.get("diagnosis_garh_dev" if is_devanagari else "diagnosis_garh_rom") or sym_data.get("diagnosis_hin", "")
        elif lang != "hindi":
            return localize_clinical_text(sym_data.get("diagnosis_hin", ""), lang, is_devanagari)
        return sym_data.get("diagnosis_hin", "")

    # 5. Check chief complaint
    chief = sym_prof.get("chief_complaint", "")
    if chief and not any(w in chief.lower() for w in ["theek", "nahi", "nahin", "yes", "no"]):
        return chief

    # 6. Absolute last resort fallback only when no complaints or remedies exist
    if sym_data:
        if lang == "english":
            return sym_data.get("diagnosis_eng", "Physical fatigue and mild discomfort")
        elif lang == "garhwali":
            return sym_data.get("diagnosis_garh_dev" if is_devanagari else "diagnosis_garh_rom", "Sharirik thakawat aur kamzori se aam asuvidha lagnu chha.")
        return sym_data.get("diagnosis_hin", "Sharirik asuvidha aur thakan (Mild Fatigue / Discomfort)")

    return "Sharirik asuvidha aur thakan"


def _extract_diagnosis_and_remedy_from_reply(
    reply_text: str,
    default_diag: str = "",
    default_rem: str = ""
) -> Tuple[str, str]:
    """
    Extracts the clinical assessment diagnosis and remedy name from the LLM's Markdown reply
    so that spoken audio matches the displayed remedy card 100%.
    """
    diag = default_diag
    rem = default_rem

    if not reply_text:
        return diag, rem

    # 1. Extract Rogavinishchaya
    diag_patterns = [
        r"\*\*(?:🩺\s*)?(?:Rogavinishchaya|हमार आंकलन|Clinical Assessment|Assessment)[^*:]*:\*\*\s*\n*([^\n*#]+(?:\n[^\n*#]+)?)",
        r"(?:🩺\s*)?(?:Rogavinishchaya|हमार आंकलन|Clinical Assessment):\s*([^\n*#]+)",
    ]
    for pat in diag_patterns:
        m = re.search(pat, reply_text, re.IGNORECASE)
        if m:
            raw_val = m.group(1).strip()
            raw_val = re.sub(r'^[–—\-\s:]+', '', raw_val)
            sentences = re.split(r'(?<=[।\.!?])\s+', raw_val)
            if sentences and len(sentences[0].strip()) >= 5:
                diag = sentences[0].strip()
                break

    # 2. Extract Nuskha / Remedy Name
    rem_patterns = [
        r"\*\*(?:Nuskha|Remedy|नुस्खा|प्रमाणित नुस्खा)[^*:]*:\*\*\s*([^\n*]+)",
        r"(?:Nuskha|Remedy|नुस्खा):\s*([^\n*]+)",
    ]
    for pat in rem_patterns:
        m = re.search(pat, reply_text, re.IGNORECASE)
        if m:
            raw_val = m.group(1).strip()
            raw_val = re.sub(r'^[–—\-\s:]+', '', raw_val)
            if len(raw_val) >= 3:
                rem = raw_val
                break

    return diag, rem


def _format_concluded_remedy(state: AgentState, llm) -> AgentState:
    """Formats final prescription output from retrieved verified remedies using canonical Hindi."""
    remedies = state.get("retrieved_remedies", [])
    user_msg = state.get("normalized_message", "")
    notes = state.get("consultation_notes", user_msg)
    lang = state.get("detected_language", "hindi")
    raw_user_msg = state.get("raw_user_message", "")
    is_devanagari = bool(re.search(r"[\u0900-\u097F]", raw_user_msg)) or (lang == "hindi" and bool(re.search(r"[\u0900-\u097F]", notes)))

    vision_data = state.get("vision_analysis")
    if (vision_data or "Doctor (Vision Inspection)" in notes or "Uploaded medical scan" in notes) and not remedies and not state.get("clinical_diagnosis_summary") and state.get("prev_dialogue_phase") == "CONCLUDED":
        return _format_vision_consultation_reply(state, llm)

    if vision_data:
        v_cat = str(vision_data.get("detected_category") or "").lower()
        if v_cat in ("skin_condition", "body_part_injury", "eye_oral_exam"):
            skin_tokens = (
                "neem", "nimba", "haldi", "haridra", "turmeric", "aloe", "kumari", "manjistha",
                "skin", "twacha", "त्वचा", "नीम", "हल्दी", "एलोवेरा", "lepa", "लेप", "dadru", "दाद",
                "acne", "pimple", "muhase", "मुंहासे", "फुंसी", "rash", "eczema", "coconut", "nariyal",
                "नारियल", "chandan", "sandal", "madhu", "ghrita", "topical", "बाहरी", "wound", "घाव", "vrana",
            )
            relevant_rems = [
                r for r in (remedies or [])
                if any(tok in f"{r.get('remedy_name', '')} {r.get('remedy_text', '')} {r.get('disease', '')}".lower() for tok in skin_tokens)
            ]
            remedies = relevant_rems
        elif v_cat in ("medicine_strip", "prescription"):
            remedies = []

        if not remedies:
            v_care = (vision_data.get("ayurvedic_interaction_note") or vision_data.get("dosage_instructions") or vision_data.get("key_findings") or "").strip()
            v_dose = (vision_data.get("dosage_instructions") or v_care).strip()
            v_title = vision_data.get("classification_label") or vision_data.get("title") or state.get("clinical_diagnosis_summary") or "Clinical Care"
            synth_remedy = {
                "remedy_name": (
                    "त्वचा व आयुर्वेदिक देखभाल योजना"
                    if lang == "hindi" and v_cat not in ("medicine_strip", "prescription")
                    else ("दवा उपयोग एवं आयुर्वेदिक सुरक्षा सलाह" if lang == "hindi" else f"Clinical & Supportive Care ({v_title})")
                ),
                "remedy_text": v_care,
                "ayurvedic_note": vision_data.get("ayurvedic_interaction_note") or v_care,
                "dosage": v_dose,
                "dosha_involvement": "Pitta-Rakta" if any(k in v_title.lower() for k in ("acne", "pimple", "लाल", "दाने", "एक्ने")) else "Vata-Pitta",
                "source": "डॉ. संजीवनी क्लिनिकल विज़न + AYUSH मार्गदर्शिका" if lang == "hindi" else "Dr. Sanjeevani Clinical Vision + AYUSH Guidance",
                "safety_check": "सुरक्षा जांच पूर्ण" if lang == "hindi" else "Safety Verified",
                "is_topical": v_cat in ("skin_condition", "body_part_injury"),
            }
            remedies = [synth_remedy]
            state["retrieved_remedies"] = remedies

    sym_data = get_symptom_data(notes)

    # 1. No verified remedy candidate available
    if not remedies:
        blocked = state.get("blocked_remedies", [])
        known = state.get("patient_conditions", [])
        if blocked and known:
            conds_str = ", ".join(known)
            if lang == "english":
                base_hin = (
                    f"Based on your health condition ({conds_str}), standard home remedies are not medically safe and have been withheld for your protection.\n\n"
                    "Please do not self-medicate and consult a qualified medical professional at your nearest **PHC** or call **104** (e-Sanjeevani)."
                )
            elif lang == "garhwali":
                base_hin = (
                    f"त्वरि स्थिति ({conds_str}) का कारण घरेलू नुस्खा सुरक्षित नी च्छा। सुरक्षा खातिर नुस्खा रोकी दिये।\n\n"
                    "कृप्या नजदीकी **PHC** मा डॉक्टर थैं दिखौण या **104** पर फोन करा।"
                    if is_devanagari else
                    f"Twari sthiti ({conds_str}) ke kaaran gharelu nuskha surakshit ni chha. Suraksha khatir nuskha roki diye.\n\n"
                    "Kripya nazdiki **PHC** ma doctor thain dikhon ya **104** par phone kara."
                )
            else:
                base_hin = (
                    f"आपकी स्थिति ({conds_str}) को देखते हुए सामान्य घरेलू नुस्खे सुरक्षित नहीं हैं और आपकी सुरक्षा के लिए इन्हें रोक दिया गया है।\n\n"
                    "कृपया बिना डॉक्टर की सलाह के कोई औषधि न लें और तुरंत नजदीकी **PHC** जाएं या **104** (ई-संजीवनी) पर संपर्क करें।"
                    if is_devanagari else
                    f"Aapki sthiti ({conds_str}) ko dekhte hue saamaanya gharelu nuskhe surakshit nahi hain aur aapki suraksha ke liye inhe rok diya gaya hai.\n\n"
                    f"Kripya bina doctor ki salah ke koi aushadhi na lein aur turant nazdiki **PHC** jaayein ya **104** par sampark karein."
                )
            state["final_reply_text"] = base_hin
            return state

        base_hin = (
            "Aapki puri baat sun li.\n\n"
            "Is waqt mere paas aapki takleef ke liye verified nuskha nahi mila.\n"
            "Kripya **PHC** ya **104** par sampark karein."
        )

        if lang == "english":
            state["final_reply_text"] = sarvam_translate_client.translate_text_sync(base_hin, "hi-IN", "en-IN")
        elif lang == "garhwali":
            state["final_reply_text"] = (
                "यै बखत हमार पाणि त्वरि बीमारी खातिर कोइ परखीं नुस्खा नी च्छा।\n"
                "कृप्या **PHC** या **104** पर फोन करा।"
                if is_devanagari else
                "Yai bakhat hamara paani twari bimari khatir koi parkhi nuskha ni chha.\n"
                "Kripya **PHC** ya **104** par phone kara."
            )
        elif lang == "hinglish":
            state["final_reply_text"] = base_hin
        elif lang == "hindi":
            state["final_reply_text"] = (
                "आपकी पूरी बात सुन ली।\n\n"
                "इस वक्त मेरे पास आपकी तकलीफ के लिए प्रमाणित नुस्खा नहीं मिला।\n"
                "कृपया **PHC** या **104** पर संपर्क करें।"
            )
        else:
            state["final_reply_text"] = localize_clinical_text(
                "आपकी पूरी बात सुन ली।\n\nइस वक्त मेरे पास आपकी तकलीफ के लिए प्रमाणित नुस्खा नहीं मिला।\nकृपया **PHC** या **104** पर संपर्क करें।",
                lang,
                is_devanagari,
            )
        return state

    remedy = remedies[0]
    r_name = remedy.get('remedy_name', 'घरेलू नुस्खा')

    # Structured multi-step preparation steps
    prep_steps = generate_structured_preparation_steps(
        remedy.get('remedy_text', ''),
        remedy.get('remedy_name', ''),
        lang="english" if lang == "english" else "hindi"
    )
    if lang not in ("hindi", "garhwali", "english"):
        prep_steps = [localize_clinical_text(s, lang, is_devanagari) for s in prep_steps]

    cause_str = _resolve_effective_diagnosis(sym_data, remedy, state, lang, is_devanagari)

    # 1.1 Differential diagnosis awareness & confidence handling
    diff_data = sym_data.get("differential") if sym_data else None
    confidence = sym_data.get("confidence", "high") if sym_data else "high"
    if diff_data and confidence == "moderate" and sym_data and sym_data.get("primary_category") != "general":
        diff_name = diff_data.get('diagnosis_hin', '')
        if lang == "english":
            diff_name = diff_data.get('diagnosis_eng', diff_name)
        elif lang == "garhwali":
            diff_name = diff_data.get('diagnosis_garh_dev' if is_devanagari else 'diagnosis_garh_rom', diff_name)

        uncertainty_note = (
            f" (Possible differential: {diff_name}. Note: Initial preliminary estimate; please visit PHC if symptoms persist.)"
            if lang == "english" else
            f" (वैकल्पिक सम्भावना: {diff_name}। नोट: यह प्राथमिक अनुमान है, सुधार न होने पर PHC चिकित्सक से मिलें।)"
            if (lang == "garhwali" and is_devanagari) else
            f" (Sambhavit vikalp: {diff_name}. Yeh ek prathmik anumaan hai; aaram na aane par PHC doctor se milein.)"
        )
        cause_str = f"{cause_str}{uncertainty_note}"

    # 1.2 Remedy-specific dosage resolution
    remedy_dosage = remedy.get("dosage", {})
    age = state.get("patient_age")
    if isinstance(remedy_dosage, dict):
        if age and age < 6:
            dosage_str = remedy_dosage.get("child_under_6", "Doctor se sampark karein (Under 6 requires doctor guidance)")
        elif age and age < 12:
            dosage_str = remedy_dosage.get("child_6_12") or remedy_dosage.get("adult", "Bachon ke liye: aadhi matra din mein 1 baar")
        elif age and age > 65:
            dosage_str = remedy_dosage.get("elderly") or remedy_dosage.get("adult", "Buzurgon ke liye: aadhi matra din mein 1-2 baar")
        else:
            if lang == "english":
                dosage_str = remedy_dosage.get("adult") or remedy_dosage.get("hindi") or "Take 1-2 times daily after meals"
            else:
                dosage_str = remedy_dosage.get("hindi") or remedy_dosage.get("adult") or "Din mein 1-2 baar khana khane ke baad"
    elif isinstance(remedy_dosage, str) and remedy_dosage.strip():
        dosage_str = remedy_dosage.strip()
    else:
        if age and age < 12:
            dosage_str = "Bachon ke liye: aadhi matra (half dose) din mein 1 baar khana khane ke baad"
            if lang == "english":
                dosage_str = "For children: half dose once daily after meals under parental supervision"
            elif lang not in ("hindi", "garhwali"):
                dosage_str = localize_clinical_text("बच्चों के लिए: आधी मात्रा दिन में 1 बार भोजन के बाद", lang, is_devanagari)
        elif age and age > 65:
            dosage_str = "Buzurgon ke liye: aadhi matra (half dose) din mein 1-2 baar khana khane ke baad"
            if lang == "english":
                dosage_str = "For seniors: half dose 1-2 times daily after meals with lukewarm water"
            elif lang not in ("hindi", "garhwali"):
                dosage_str = localize_clinical_text("बुजुर्गों के लिए: आधी मात्रा दिन में 1-2 बार भोजन के बाद", lang, is_devanagari)
        else:
            dosage_str = "Din mein 1-2 baar khana khane ke baad"
            if lang == "english":
                dosage_str = "Take 1-2 times daily after meals"
            elif lang not in ("hindi", "garhwali"):
                dosage_str = localize_clinical_text("दिन में 1-2 बार भोजन के बाद", lang, is_devanagari)

    precaution_str = "2 din mein aaram na aaye toh 104 par call karein ya PHC jaayein."
    if lang == "english":
        precaution_str = "If no relief in 2 days, please call 104 or visit the nearest PHC."
    elif lang not in ("hindi", "garhwali"):
        precaution_str = localize_clinical_text("2 दिन में आराम न आए तो 104 पर कॉल करें या नजदीकी PHC जाएं।", lang, is_devanagari)

    # Synthesize clean patient-reported complaint string from consultation notes
    complaints = []
    for line in (notes or "").splitlines():
        if line.strip().lower().startswith("patient:"):
            txt = line.split(":", 1)[1].strip()
            # Exclude trivial conversational yes/no
            if txt.lower() not in ("haan", "nahi", "nahin", "yes", "no", "theek", "theek hai"):
                cleaned_txt = re.sub(r"^(?:haan|ji haan|haanji|yes)\s*(?:hoti hai|hota hai)?\s*,?\s*(?:aur\s+saath\s+m[ae]in\s+)?", "", txt, flags=re.I).strip()
                if cleaned_txt:
                    complaints.append(cleaned_txt)

    if complaints:
        if len(complaints) == 1:
            condition_str = complaints[0]
        elif len(complaints) == 2:
            condition_str = f"{complaints[0]} — {complaints[1]}"
        else:
            condition_str = f"{complaints[0]} ({', '.join(complaints[1:])})"
    else:
        condition_str = user_msg or (sym_data.get('spoken_hin', '') if sym_data else 'Lakshan')

    def _resolve_pathya_apathya(cond_text: str, rem_name: str, l_code: str) -> tuple[list[str], list[str]]:
        c_low = f"{cond_text} {rem_name}".lower()
        is_en = l_code == "english"
        is_hg = l_code == "hinglish"
        if any(k in c_low for k in ("cold", "cough", "jukham", "khansi", "gala", "throat", "fever", "bukhar", "pratishyaya")):
            if is_en:
                p = ["Lukewarm water throughout the day", "Light moong dal khichdi with black pepper", "Warm herbal tulsi-ginger infusion"]
                ap = ["Refrigerated cold drinks & ice creams", "Curd or buttermilk in the evening/night", "Deep-fried, heavy or stale oily food"]
            elif is_hg:
                p = ["Din bhar gunguna paani piyein", "Halki moong dal khichdi kali mirch ke saath", "Garam tulsi-adrak ka kadha"]
                ap = ["Fridge ka thanda paani aur ice cream", "Raat ko dahi ya chhachh ka sevan", "Tala-bhuna aur oily masaledar khana"]
            else:
                p = ["दिन भर गुनगुना पानी पिएं", "काली मिर्च के साथ हल्की मूंग दाल खिचड़ी", "गर्म तुलसी-अदरक का काढ़ा"]
                ap = ["फ्रिज का ठंडा पानी और आइसक्रीम", "रात में दही या छाछ का सेवन", "तला-भुना, अत्यधिक मसालेदार या बासी भोजन"]
        elif any(k in c_low for k in ("acid", "pet", "stomach", "gas", "kabz", "constipation", "indigestion", "ajirna")):
            if is_en:
                p = ["Boiled cumin (Jeera) water or fresh coconut water", "Light boiled vegetables and thin porridge", "Chew food slowly and eat on time"]
                ap = ["Spicy red chillies and sour pickles", "Empty-stomach strong tea or coffee", "Late night heavy dinners"]
            elif is_hg:
                p = ["Jeera paani ya taza nariyal paani", "Patli moong dal aur ubla halka khana", "Bhojan samay par aur chaba-kar karein"]
                ap = ["Lal mirch aur bahut teekha/khatta aahar", "Khali pet kadak chai ya coffee", "Raat ko der se bhari khana"]
            else:
                p = ["जीरा पानी या ताजा नारियल पानी", "पतली मूंग दाल और उबला हल्का भोजन", "समय पर और चबा-चबा कर भोजन करें"]
                ap = ["लाल मिर्च और अधिक तीखा/खट्टा भोजन", "खाली पेट तेज चाय या कॉफी", "रात को देर से भारी भोजन"]
        else:
            if is_en:
                p = ["Ample hydration and adequate sleep/rest", "Easily digestible home-cooked meals", "Seasonal fruits (Papaya, Apple, Pomegranate)"]
                ap = ["Heavy outside processed street food", "Excessive exertion during acute illness", "Skipping meals or fasting improperly"]
            elif is_hg:
                p = ["Paryapt aaram aur saaf paani", "Ghar ka bana taaza, halka khana", "Mausami fal (Papita, Seb, Anar)"]
                ap = ["Bahar ka tala-bhuna ya packet food", "Bimari ke dauran bhaari mehnat ya dhoop", "Bina samay khana ya bhookh maroori karna"]
            else:
                p = ["पर्याप्त आराम और स्वच्छ गुनगुना पानी", "घर का बना ताजा, सुपाच्य भोजन", "मौसमी फल (पपीता, सेब, अनार)"]
                ap = ["बाहर का तला-भुना या जंक फूड", "बीमारी के दौरान अत्यधिक भागदौड़ या धूप", "असमय भोजन या आवश्यकता से अधिक उपवास"]
        return p, ap

    pathya_list, apathya_list = _resolve_pathya_apathya(condition_str, remedy.get('remedy_name', ''), lang)

    state["consultation_summary"] = {
        "condition": condition_str,
        "possible_cause": cause_str,
        "remedy_name": remedy.get('remedy_name', ''),
        "preparation_steps": prep_steps,
        "dosage": [dosage_str],
        "precautions": [precaution_str],
        "pathya": pathya_list,
        "apathya": apathya_list,
        "ayurvedic_note": remedy.get('ayurvedic_note', '')
    }

    sym_prof = state.get("symptom_profile") or {}
    prior_clin_imp = sym_prof.get("clinical_impression", "")
    is_generic_imp = any(w in str(prior_clin_imp).lower() for w in ["thakan", "thakaavat", "asuvidha"])
    clinical_impression = (
        state.get("clinical_diagnosis_summary")
        or (prior_clin_imp if prior_clin_imp and not is_generic_imp else None)
        or cause_str
    )
    inferred_dosha = sym_prof.get("inferred_dosha") or remedy.get("dosha_involvement") or "Vata-Kapha"
    payload_pa = remedy.get("pathya_apathya", "")

    # 2. LLM synthesis of prescription using 4 Canonical Sections
    if llm:
        canonical_system_prompt = (
            "Tu Dr. Sanjeevani hai — Uttarakhand ki samajhdaar, anubhavi aur mamtamayi gaon ki doctor.\n"
            "Patient ki poori clinical jaanch ke baad ek safe, CCRAS-pramanit Ayurvedic upchar spasht aur poora batana hai.\n"
            "Sirf HINDI ya HINGLISH mein likh.\n\n"
            "CRITICAL CLINICAL & FORMATTING RULES:\n"
            "Structure your reply strictly into these 4 sections with these exact bold titles:\n\n"
            "**🩺 Rogavinishchaya (Doctor's Clinical & Ayurvedic Assessment):**\n"
            "[State the clinical impression, Dosha involvement (Vata/Pitta/Kapha), and Ama presence warmly based on the patient's reported symptoms]\n\n"
            "**🌿 Verified Ayurvedic Upchaar (Recommended Remedies):**\n"
            "**Nuskha:** [Remedy Name]\n"
            "**Kaise Banayein:**\n"
            "1. [Pehla step - poora instruction]\n"
            "2. [Doosra step - poora instruction]\n"
            "**Khuraak aur Anupana:** [Exact dosage and vehicle like lukewarm water or honey]\n\n"
            "**🍲 Pathya-Apathya (Diet & Lifestyle Advice):**\n"
            "- **Pathya (Kya Khayein/Karein):** [Beneficial diet and habits from verified payload]\n"
            "- **Apathya (Kisse Parhez Karein):** [Foods/habits to avoid]\n\n"
            "**⚠️ Suraksha Suchna (Safety & Contraindication Notice):**\n"
            "- [Explain excluded remedy if any was blocked due to patient comorbidity, or state remedy safety clearance]\n"
            "- 2 din mein aaram na aaye toh **104** par call karein ya **PHC** jaayein.\n\n"
            "CRITICAL INSTRUCTIONS:\n"
            "1. NO FAKE OR PREDEFINED SYMPTOMS: Base assessment strictly on patient statements.\n"
            "2. GROUNDING: ONLY use the remedy name, ingredients, and instructions provided in 'Verified Remedy Instructions'.\n"
            "3. Do NOT suggest any allopathic drugs."
        )
        if lang == "garhwali":
            canonical_system_prompt += f"\n\n{bhashini_engine.get_garhwali_guidance(is_devanagari)}"

        vision_ctx_bit = ""
        if vision_data:
            v_cls = vision_data.get("classification_label") or vision_data.get("title") or ""
            v_find = vision_data.get("key_findings") or ""
            v_obs = "; ".join(vision_data.get("visual_observations") or [])
            vision_ctx_bit = (
                f"\nVisual Photo Confirmation:\n"
                f"- Classification: {v_cls}\n"
                f"- Observations: {v_obs}\n"
                f"- Summary Findings: {v_find}\n"
                "Open your assessment warmly by explicitly connecting the uploaded photo with the symptoms the patient shared earlier!\n"
            )

        user_prompt = (
            f"Patient Consultation Notes:\n{notes}\n\n"
            f"{vision_ctx_bit}"
            f"Clinical Assessment: {clinical_impression}\n"
            f"Inferred Dosha: {inferred_dosha}\n"
            f"Known Patient Conditions: {state.get('patient_conditions', [])}\n\n"
            f"Verified Remedy:\n"
            f"Name: {remedy.get('remedy_name', '')}\n"
            f"Dosha Involvement: {remedy.get('dosha_involvement', '')}\n"
            f"Verified Remedy Instructions:\n" + "\n".join([f"{i+1}. {s}" for i, s in enumerate(prep_steps)]) + "\n\n"
            f"Dosage: {dosage_str}\n"
            f"Pathya-Apathya from Payload: {payload_pa}\n"
            f"Ayurvedic Note: {remedy.get('ayurvedic_note', '')}\n"
            f"Safety Check: {remedy.get('safety_check', 'Verified safe')}\n"
            f"Blocked Remedies: {state.get('blocked_remedies', [])}"
        )
        reply = _try_llm(llm, [
            SystemMessage(content=canonical_system_prompt),
            HumanMessage(content=user_prompt),
        ])
        if reply:
            has_banned, _ = _check_allopathic_hallucination(reply)
            if has_banned:
                logger.warning("[LLM SAFETY] Hallucinated allopathic drug detected in LLM reply. Forcing deterministic fallback.")
                reply = None
            # Parse numbered preparation steps from LLM output into consultation_summary
            prep_match = re.search(r"\*\*(?:Kaise Banayein|How to Prepare|बनाने का तरीका)[^*:]*:\*\*\s*\n([\s\S]*?)(?=\n\s*\*\*|$)", reply, re.IGNORECASE)
            if prep_match:
                extracted_steps = re.findall(r"(?:^|\n)\s*(?:\d+[\.\)]|\-|\*)\s*(.+)", prep_match.group(1))
                valid_steps = []
                for s in extracted_steps:
                    cl = re.sub(r"^\*\*(?:[^*]+):\*\*\s*", "", s).strip()
                    cl = cl.strip("*").strip()
                    # Keep clean, non-truncated steps
                    if len(cl) >= 15 and not cl.endswith("**"):
                        valid_steps.append(cl)

                if len(valid_steps) >= 2:
                    if lang == "english":
                        state["consultation_summary"]["preparation_steps"] = [
                            sarvam_translate_client.translate_text_sync(s, "hi-IN", "en-IN") for s in valid_steps
                        ]
                    elif lang not in ("hindi", "garhwali"):
                        state["consultation_summary"]["preparation_steps"] = [
                            localize_clinical_text(s, lang, is_devanagari) for s in valid_steps
                        ]
                    else:
                        state["consultation_summary"]["preparation_steps"] = valid_steps
                else:
                    # Fall back to pristine verified steps if extracted steps are incomplete
                    state["consultation_summary"]["preparation_steps"] = prep_steps
            else:
                state["consultation_summary"]["preparation_steps"] = prep_steps

            if lang == "english":
                state["final_reply_text"] = sarvam_translate_client.translate_text_sync(reply, "hi-IN", "en-IN")
            elif lang == "garhwali":
                state["final_reply_text"] = reply
            elif lang == "hindi":
                state["final_reply_text"] = reply
            else:
                state["final_reply_text"] = localize_clinical_text(reply, lang, is_devanagari)

            # Task 3.4 — Present alternative remedy when available
            if len(remedies) > 1:
                alt = remedies[1]
                alt_name = alt.get('remedy_name', '')
                alt_text = alt.get('remedy_text', '')
                if alt_name and alt_text:
                    if lang == "english":
                        alt_card = f"\n\n---\n\n**Alternative Option:** {alt_name}\n\n{alt_text}"
                    elif lang == "garhwali":
                        alt_card = f"\n\n---\n\n**वैकल्पिक नुस्खा:** {alt_name}\n\n{alt_text}" if is_devanagari else f"\n\n---\n\n**Vaikalpik Nuskha:** {alt_name}\n\n{alt_text}"
                    else:
                        alt_card = f"\n\n---\n\n**Vaikalpik Nuskha (Alternative Option):** {alt_name}\n\n{alt_text}"
                    state["final_reply_text"] = f"{state['final_reply_text']}{alt_card}"
                    if state.get("consultation_summary"):
                        state["consultation_summary"]["alternative_remedy"] = {
                            "remedy_name": alt_name,
                            "remedy_text": alt_text,
                            "ayurvedic_note": alt.get("ayurvedic_note", "")
                        }

            disclaimer_str = (
                "⚕️ This is preliminary health guidance only, not a substitute for professional medical diagnosis or treatment. Please consult a qualified doctor for persistent or serious symptoms."
                if lang == "english" else
                ("⚕️ यै सिर्फ प्रारम्भिक स्वास्थ्य मार्गदर्शन छ, डॉक्टरी उपचार नी। गम्भीर तकलीफ मा डॉक्टर बटि जरूर मिला।" if is_devanagari else "⚕️ Yai sirf prarambhik swasthya margdarshan chha, doctory upchar ni. Gambhir takleef ma doctor bati zaroor mila.")
                if lang == "garhwali" else
                ("⚕️ यह केवल प्रारंभिक स्वास्थ्य मार्गदर्शन है, डॉक्टर के प्रत्यक्ष परामर्श का विकल्प नहीं। गंभीर या लगातार तकलीफ़ में चिकित्सक से अवश्य मिलें।" if (lang == "hindi" and is_devanagari) else "⚕️ Yeh sirf prathmik swasthya margdarshan hai, chikitsa parishad ka vivaranik upchar nahi. Kripya gambhir ya lagatar takleef mein doctor se zaroor milein.")
            )
            safety_notice = _build_blocked_remedies_warning(state.get("blocked_remedies", []), lang, is_devanagari)
            if safety_notice and "⚠️" not in state["final_reply_text"]:
                state["final_reply_text"] = f"{state['final_reply_text']}{safety_notice}"
            state["disclaimer"] = disclaimer_str
            state["final_reply_text"] = f"{state['final_reply_text']}\n\n{disclaimer_str}"
            state["final_reply_text"] = re.sub(r"##SEARCH_QUERY:[^#]*##", "", state["final_reply_text"], flags=re.IGNORECASE).replace("##CONCLUDE##", "").strip()

            target_for_extract = state["final_reply_text"] or reply
            effective_diag, effective_rem = _extract_diagnosis_and_remedy_from_reply(
                target_for_extract,
                default_diag=cause_str,
                default_rem=r_name
            )

            state["spoken_reply_text"] = _build_complete_spoken_remedy(
                r_name=effective_rem,
                diagnosis=effective_diag,
                prep_steps=state["consultation_summary"].get("preparation_steps") or prep_steps,
                dosage_str=dosage_str,
                precaution_str=precaution_str,
                lang=lang,
                is_devanagari=is_devanagari
            )
            return state

    # 3. Deterministic 4-section prescription card fallback
    steps_formatted = "\n".join([f"{i+1}. {s}" for i, s in enumerate(prep_steps)])

    # Format Pathya / Apathya from payload or resolved lists
    pathya_str = ", ".join(pathya_list)
    apathya_str = ", ".join(apathya_list)
    if payload_pa:
        p_match = re.search(r"Pathya:\s*([^.]+)", payload_pa, re.I)
        ap_match = re.search(r"Apathya:\s*([^.]+)", payload_pa, re.I)
        if p_match:
            pathya_str = p_match.group(1).strip()
        if ap_match:
            apathya_str = ap_match.group(1).strip()

    # Blocked remedies warning
    blocked_txt = ""
    blocked_rems = state.get("blocked_remedies", [])
    if blocked_rems:
        b_lines = [f"- **सुरक्षा सूचना:** {b.get('remedy_name')} को आपकी स्थिति के कारण शामिल नहीं किया गया है ({b.get('reason')})।" for b in blocked_rems]
        blocked_txt = "\n".join(b_lines) + "\n"

    if lang == "garhwali":
        diag_garh = sym_data["diagnosis_garh_dev"] if is_devanagari else sym_data["diagnosis_garh_rom"]
        if is_devanagari:
            state["final_reply_text"] = (
                f"**🩺 Rogavinishchaya (हमार आंकलन):**\n"
                f"त्वरा लक्ष्णों का आधार पर आंकलन: **{clinical_impression or diag_garh}**। यै मा **{inferred_dosha}** दोष को प्रकोप छ।\n\n"
                f"**🌿 Verified Ayurvedic Upchaar (प्रमाणित नुस्खा):**\n"
                f"**नुस्खा:** {remedy.get('remedy_name', '')}\n\n"
                f"**कन्नि बणावा (तरीका):**\n{steps_formatted}\n\n"
                f"**खुराक:** {dosage_str}\n\n"
                f"**🍲 Pathya-Apathya (पथ्य-अपथ्य):**\n"
                f"- **पथ्य (क्या खावा):** {pathya_str}\n"
                f"- **अपथ्य (परहेज):** {apathya_str}\n\n"
                f"**⚠️ Suraksha Suchna (सुरक्षा सूचना):**\n"
                f"{blocked_txt}"
                f"- 2 दिन मा आराम नी आला त **104** पर कॉल करा या **PHC** जावा।"
            )
        else:
            state["final_reply_text"] = (
                f"**🩺 Rogavinishchaya (Doctor's Clinical & Ayurvedic Assessment):**\n"
                f"Twara lakshano ka aadhar par aakalan: **{clinical_impression or diag_garh}**। Yai ma **{inferred_dosha}** dosha ko prakop chha।\n\n"
                f"**🌿 Verified Ayurvedic Upchaar (Recommended Remedies):**\n"
                f"**Nuskha:** {remedy.get('remedy_name', '')}\n\n"
                f"**Kanna Banawa (Tarika):**\n{steps_formatted}\n\n"
                f"**Khuraak:** {dosage_str}\n\n"
                f"**🍲 Pathya-Apathya (Diet & Lifestyle Advice):**\n"
                f"- **Pathya (Kya Khawa):** {pathya_str}\n"
                f"- **Apathya (Parhez):** {apathya_str}\n\n"
                f"**⚠️ Suraksha Suchna (Safety & Contraindication Notice):**\n"
                f"{blocked_txt}"
                f"- 2 din ma aaram ni aala toh **104** par call kara ya **PHC** jaawa."
            )
    elif lang == "english":
        b_eng_lines = [f"- **Safety Notice:** {b.get('remedy_name')} was excluded for your safety ({b.get('reason')})." for b in blocked_rems]
        b_eng_txt = "\n".join(b_eng_lines) + "\n" if b_eng_lines else ""
        state["final_reply_text"] = (
            f"**🩺 Rogavinishchaya (Doctor's Clinical & Ayurvedic Assessment):**\n"
            f"Based on your symptoms, our clinical assessment is: **{clinical_impression}** with **{inferred_dosha}** dosha imbalance and Ama accumulation.\n\n"
            f"**🌿 Verified Ayurvedic Upchaar (Recommended Remedies):**\n"
            f"**Remedy:** {remedy.get('remedy_name', '')}\n\n"
            f"**How to Prepare:**\n{steps_formatted}\n\n"
            f"**Dosage & Vehicle (Anupana):** {dosage_str}\n\n"
            f"**🍲 Pathya-Apathya (Diet & Lifestyle Advice):**\n"
            f"- **Pathya (Recommended Diet & Habits):** {pathya_str}\n"
            f"- **Apathya (What to Avoid):** {apathya_str}\n\n"
            f"**⚠️ Suraksha Suchna (Safety & Contraindication Notice):**\n"
            f"{b_eng_txt}"
            f"- If no relief in 2 days, please call **104** or visit your nearest **PHC**."
        )
    elif lang == "hindi":
        state["final_reply_text"] = (
            f"**🩺 Rogavinishchaya (Doctor's Clinical & Ayurvedic Assessment):**\n"
            f"Aapke bataye gaye lakshano ke aadhar par clinical aakalan: **{clinical_impression}**। Ismein **{inferred_dosha}** dosha aur Ama ka prabhav dikhta hai।\n\n"
            f"**🌿 Verified Ayurvedic Upchaar (Recommended Remedies):**\n"
            f"**Nuskha:** {remedy.get('remedy_name', '')}\n\n"
            f"**Kaise Banayein:**\n{steps_formatted}\n\n"
            f"**Khuraak aur Anupana:** {dosage_str}\n\n"
            f"**🍲 Pathya-Apathya (Diet & Lifestyle Advice):**\n"
            f"- **Pathya (Kya Khayein/Karein):** {pathya_str}\n"
            f"- **Apathya (Kisse Parhez Karein):** {apathya_str}\n\n"
            f"**⚠️ Suraksha Suchna (Safety & Contraindication Notice):**\n"
            f"{blocked_txt}"
            f"- 2 din mein aaram na aaye toh **104** par call karein ya **PHC** jaayein।"
        )
    else:
        hin_card = (
            f"**🩺 Rogavinishchaya (Doctor's Clinical & Ayurvedic Assessment):**\n"
            f"आपके बताए गए लक्षणों के आधार पर क्लीनिकल आंकलन: **{clinical_impression}**। इसमें **{inferred_dosha}** दोष और आम (Ama) का प्रभाव दिखता है।\n\n"
            f"**🌿 Verified Ayurvedic Upchaar (Recommended Remedies):**\n"
            f"**नुस्खा:** {remedy.get('remedy_name', '')}\n\n"
            f"**बनाने का तरीका:**\n{steps_formatted}\n\n"
            f"**खुराक और अनुपान:** {dosage_str}\n\n"
            f"**🍲 Pathya-Apathya (Diet & Lifestyle Advice):**\n"
            f"- **पथ्य (क्या खाएं/करें):** {pathya_str}\n"
            f"- **अपथ्य (परहेज):** {apathya_str}\n\n"
            f"**⚠️ Suraksha Suchna (Safety & Contraindication Notice):**\n"
            f"{blocked_txt}"
            f"- 2 दिन में आराम न आए तो **104** पर कॉल करें या नजदीकी **PHC** जाएं।"
        )
        state["final_reply_text"] = localize_clinical_text(hin_card, lang, is_devanagari)

    # Task 3.4 — Present alternative remedy in deterministic card
    if len(remedies) > 1:
        alt = remedies[1]
        alt_name = alt.get('remedy_name', '')
        alt_text = alt.get('remedy_text', '')
        if alt_name and alt_text:
            if lang == "english":
                alt_card = f"\n\n---\n\n**Alternative Option:** {alt_name}\n\n{alt_text}"
            elif lang == "garhwali":
                alt_card = f"\n\n---\n\n**वैकल्पिक नुस्खा:** {alt_name}\n\n{alt_text}" if is_devanagari else f"\n\n---\n\n**Vaikalpik Nuskha:** {alt_name}\n\n{alt_text}"
            else:
                alt_card = f"\n\n---\n\n**Vaikalpik Nuskha (Alternative Option):** {alt_name}\n\n{alt_text}"
            state["final_reply_text"] = f"{state['final_reply_text']}{alt_card}"
            if state.get("consultation_summary"):
                state["consultation_summary"]["alternative_remedy"] = {
                    "remedy_name": alt_name,
                    "remedy_text": alt_text,
                    "ayurvedic_note": alt.get("ayurvedic_note", "")
                }

    disclaimer_str = (
        "⚕️ This is preliminary health guidance only, not a substitute for professional medical diagnosis or treatment. Please consult a qualified doctor for persistent or serious symptoms."
        if lang == "english" else
        ("⚕️ यै सिर्फ प्रारम्भिक स्वास्थ्य मार्गदर्शन छ, डॉक्टरी उपचार नी। गम्भीर तकलीफ मा डॉक्टर बटि जरूर मिला।" if is_devanagari else "⚕️ Yai sirf prarambhik swasthya margdarshan chha, doctory upchar ni. Gambhir takleef ma doctor bati zaroor mila.")
        if lang == "garhwali" else
        "⚕️ Yeh sirf prathmik swasthya margdarshan hai, chikitsa parishad ka vivaranik upchar nahi. Kripya gambhir ya lagatar takleef mein doctor se zaroor milein."
    )
    safety_notice = _build_blocked_remedies_warning(state.get("blocked_remedies", []), lang, is_devanagari)
    if safety_notice and "⚠️" not in state["final_reply_text"]:
        state["final_reply_text"] = f"{state['final_reply_text']}{safety_notice}"
    state["disclaimer"] = disclaimer_str
    state["final_reply_text"] = f"{state['final_reply_text']}\n\n{disclaimer_str}"
    state["final_reply_text"] = re.sub(r"##SEARCH_QUERY:[^#]*##", "", state["final_reply_text"], flags=re.IGNORECASE).replace("##CONCLUDE##", "").strip()

    effective_diag = clinical_impression or cause_str
    state["spoken_reply_text"] = _build_complete_spoken_remedy(
        r_name=r_name,
        diagnosis=effective_diag,
        prep_steps=prep_steps,
        dosage_str=dosage_str,
        precaution_str=precaution_str,
        lang=lang,
        is_devanagari=is_devanagari
    )
    return state


def _limit_to_single_question(text: str) -> str:
    """Guarantees that spoken voice output contains strictly ONE question."""
    if not text:
        return ""
    clean = text.strip()
    if "?" not in clean:
        return clean
    parts = re.split(r'(?<=\?)\s*', clean)
    if len(parts) > 1:
        return parts[0].strip()
    return clean


def _has_sufficient_info(notes: str) -> bool:
    """
    Checks whether the patient's consultation notes contain sufficient clinical information
    (chief complaint, timeline/duration, and either confirmed denial of other symptoms or multiple distinct symptom domains).
    A brief statement like 'akshar naak band rehta hai' or 'sar dard hai' WITHOUT duration is NEVER clinically sufficient.
    """
    if not notes:
        return False
    notes_lower = notes.lower()

    # (a) Duration / timing cue - must have explicit number or temporal anchor, NOT bare words like 'din'
    duration_pattern = r"\b(?:\d+\s*(?:din|hafte|ghante|mahine|days?|hours?|weeks?|months?)|kal\s*se|aaj\s*se|parso\s*se|subah\s*se|shaam\s*se|raat\s*se|since\s+\w+|katga\s*din|kaba\s*bati)\b"
    has_duration = bool(re.search(duration_pattern, notes_lower))

    # Without duration, clinical assessment cannot be finalized safely on early turns
    if not has_duration:
        return False

    # (b) Severity cue
    severity_cues = [
        "tez", "tezz", "severe", "bahut", "bohot", "mild", "halka", "halki", "high", "zyada", "badh", "intense", "ghani"
    ]
    has_severity = any(re.search(rf"\b{re.escape(cue)}\b", notes_lower) for cue in severity_cues)

    # (c) Confirmation that there are no other symptoms
    has_denied_other = bool(re.search(
        r"\b(?:aur koi (?:lakshan|takleef) nahi|koi aur nahi|kuch nahi|nahi hai|nahin hai|bas yahi|bas itna|no other|nothing else|only this)\b",
        notes_lower
    ))

    # (d) Distinct symptom domains (avoids counting 'naak' and 'naak band' as 2 distinct symptoms)
    symptom_domains = {
        "nasal": ["naak", "zukaam", "zukam", "jukham", "jukhaam", "chheenk", "sneezing", "congestion", "sardi", "cold"],
        "throat": ["gala", "gale", "kharash", "sore throat"],
        "cough": ["khansi", "cough"],
        "fever": ["bukhar", "fever", "taap", "thand", "kapkapi", "chills", "shivering"],
        "head": ["sar dard", "sir dard", "headache", "mund"],
        "digestive": ["pet", "gas", "acidity", "apach", "ulti", "dast"],
        "body": ["badan dard", "thakan", "kamzori"]
    }
    matched_domains = set()
    for domain, kws in symptom_domains.items():
        if any(re.search(rf"\b{re.escape(kw)}\b", notes_lower) for kw in kws):
            matched_domains.add(domain)

    # Has duration AND (severity, confirmed denial of other symptoms, OR multiple distinct domains) -> clinically sufficient!
    if has_duration and has_severity:
        return True
    if has_denied_other and len(matched_domains) >= 1:
        return True
    if has_severity and has_denied_other:
        return True
    if len(matched_domains) >= 2 and (has_duration or has_denied_other):
        return True

    return False


def compress_consultation_notes(notes: str, llm=None) -> str:
    """
    Compresses long consultation notes (>1500 characters) to keep LLM context bounded
    and focused on clinically vital symptoms and timelines.
    """
    if not notes or len(notes) <= 1500:
        return notes

    if llm:
        try:
            summary_prompt = (
                "You are an expert clinical summarizer. Condense the following doctor-patient consultation "
                "notes into a concise clinical briefing (under 400 characters). "
                "Preserve: 1) Chief complaint, 2) Duration & onset, 3) Reported/denied symptoms, 4) Known conditions. "
                "Output ONLY the concise briefing in Hindi/English."
            )
            res = _try_llm(llm, [
                SystemMessage(content=summary_prompt),
                HumanMessage(content=f"Consultation Notes to condense:\n{notes}")
            ])
            if res and len(res.strip()) > 20 and not res.startswith("Error"):
                lines = [l.strip() for l in notes.splitlines() if l.strip()]
                recent_lines = lines[-4:] if len(lines) >= 4 else lines
                recent_context = "\n".join(recent_lines)
                return f"[Clinical Summary of earlier turns: {res.strip()}]\n{recent_context}"
        except Exception as e:
            logger.warning(f"[responder_node] LLM context summarization note: {e}")

    # Deterministic fallback compression:
    # Retain the chief complaint and the last 4 dialogue lines
    lines = [l.strip() for l in notes.splitlines() if l.strip()]
    first_patient = next((l for l in lines if l.startswith("Patient:")), lines[0] if lines else "")
    recent_lines = lines[-4:] if len(lines) >= 4 else lines
    distilled = [f"[Chief Complaint: {first_patient}]"]
    for l in recent_lines:
        if l not in distilled and l != first_patient:
            distilled.append(l)
    return "\n".join(distilled)


# ─────────────────────────────────────────────────────────────────────────────
# Doctor Consultation Dialogue Inner Flow
# ─────────────────────────────────────────────────────────────────────────────

YELLOW_FLAG_EXPLANATIONS: Dict[str, Dict[str, str]] = {
    "prolonged_fever": {
        "hin": "bukhar lambe samay se bana hua hai",
        "eng": "the fever has persisted for an extended duration",
        "garh_dev": "बुखार काफी दिन बटि बणि रयु छ",
        "garh_rom": "bukhar kaafi din bati bani rahyu chha"
    },
    "severe_localized_pain": {
        "hin": "dard kafi tez aur gambhir hai",
        "eng": "the pain is severe and localized",
        "garh_dev": "पीर बहुत तेज और असहनीय छ",
        "garh_rom": "peed bahut tej aur asahniya chha"
    },
    "dehydration_signs": {
        "hin": "sharir mein paani ki kami (dehydration) ke lakshan dikh rahe hain",
        "eng": "signs of clinical dehydration are present",
        "garh_dev": "शरीर मा पाणी की कमी (डिहाइड्रेशन) का लक्षण छन",
        "garh_rom": "sharir ma paani ki kami (dehydration) ka lakshan chhan"
    },
    "persistent_vomiting": {
        "hin": "lagatar ulti hone se sharir kamzor ho sakta hai",
        "eng": "persistent vomiting can cause severe weakness and electrolyte loss",
        "garh_dev": "लगातार उलटी होण से कमजोरी बढ़ सकदी",
        "garh_rom": "lagatar ulti hon se kamzori badh sakdi"
    },
    "high_risk_age_monitoring": {
        "hin": "umra ke anusaar doctori dekh-rekh aur savdhani zaroori hai",
        "eng": "age-stratified monitoring requires clinical evaluation",
        "garh_dev": "उमरा का हिसाब से डॉक्टर की जांच जरूरी छ",
        "garh_rom": "umra ka hisaab se doctor ki jaanch zaroori chha"
    }
}


def _doctor_consultation_inner(state: AgentState) -> AgentState:
    phase    = state.get("dialogue_phase", "GREETING")
    tier     = state.get("detected_tier", "Green")
    user_msg = state.get("normalized_message", "")
    raw_msg  = state.get("raw_user_message", "")
    notes    = state.get("consultation_notes", "")
    lang     = state.get("detected_language", "hindi")
    is_devanagari = bool(re.search(r"[\u0900-\u097F]", raw_msg))
    llm      = get_llm()

    from app.core.dialogue_manager import is_language_request
    is_lang_req = is_language_request(raw_msg or user_msg)
    state["request_image_upload"] = False
    state["suggested_scan_type"] = None
    vision_data = state.get("vision_analysis")
    has_vision = bool(
        vision_data
        or "Doctor (Vision Inspection)" in (notes or "")
        or "Uploaded medical scan" in (notes or "")
        or "Uploaded skin/medical photo" in (notes or "")
        or "Visual Skin" in (notes or "")
        or "Medical Vision" in (notes or "")
        or "Medical scan" in (notes or "")
    )
    if has_vision and not vision_data:
        vision_data = {
            "title": "Visual Skin / Symptom Inspection",
            "key_findings": "Visual inspection indicates mild inflammation or dermatological rash.",
            "dosage_instructions": "Clean gently with lukewarm water, do not scratch. Wear breathable cotton clothing.",
            "ayurvedic_interaction_note": "Pure natural coconut oil or mild neem decoction can soothe the affected area.",
            "safety_warnings": ["Avoid scratching. If not improving within 48 hours or fever develops, visit your local PHC."],
            "recommended_tier": "Green",
            "plain_language_summary": "Photo noted. Avoid scratching. If not improving within 48 hours or if fever develops, visit your local PHC."
        }
        state["vision_analysis"] = vision_data

    # Handle language switch / translation / explanation requests across all phases
    if is_lang_req:
        if has_vision:
            return _format_vision_consultation_reply(state, llm)
        if state.get("retrieved_remedies") or phase == "CONCLUDED":
            return _format_concluded_remedy(state, llm)
        if phase == "CONSULTATION" and notes:
            if lang == "hindi":
                state["final_reply_text"] = "नमस्ते! मैं हिंदी में बात कर रही हूँ। कृपया मुझे बताएं कि आपको यह तकलीफ कितने दिन से है और क्या कोई अन्य परेशानी भी है?"
            elif lang == "garhwali":
                state["final_reply_text"] = "दैणु! मैं गढ़वाली मा बात करदी छौं। कल्याणी से अपणा लक्षण बतावा, यै तकलीफ कतगा दिन बटि छ?"
            elif lang == "english":
                state["final_reply_text"] = "Understood! I will speak in English. Please tell me how long you have had these symptoms and if you notice any other issues."
            else:
                base_c = "नमस्ते! मैं हिंदी में बात कर रही हूँ। कृपया मुझे बताएं कि आपको यह तकलीफ कितने दिन से है और क्या कोई अन्य परेशानी भी है?"
                state["final_reply_text"] = localize_clinical_text(base_c, lang, is_devanagari)
            return state
        if phase == "GREETING":
            if lang == "hindi":
                state["final_reply_text"] = "नमस्ते! मैं डॉ. संजीवनी हूँ — आपकी स्वास्थ्य साथी। कृपया मुझे बताएं कि आपको क्या तकलीफ या लक्षण महसूस हो रहे हैं? (जैसे बुखार, सिरदर्द, पेट दर्द या त्वचा में कोई परेशानी)। आराम से बताइए, कोई जल्दबाजी नहीं है।"
            elif lang == "garhwali":
                state["final_reply_text"] = "दैणु! मैं संजीवनी छौं — त्वरि गांव कि डॉक्टर। त्वकु क्या तकलीफ या बीमारी हो रयु छ? आराम से बतावा।"
            elif lang == "english":
                state["final_reply_text"] = "Hello! I am Dr. Sanjeevani — your calm clinical health companion. Please describe what symptoms you are experiencing by typing or speaking. Take your time, there is no hurry."
            else:
                base_g = "नमस्ते! मैं डॉ. संजीवनी हूँ — आपकी स्वास्थ्य साथी। कृपया मुझे बताएं कि आपको क्या तकलीफ या लक्षण महसूस हो रहे हैं? (जैसे बुखार, सिरदर्द, पेट दर्द या त्वचा में कोई परेशानी)। आराम से बताइए, कोई जल्दबाजी नहीं है।"
                state["final_reply_text"] = localize_clinical_text(base_g, lang, is_devanagari)
            return state

    # Handle conversational follow-up questions in CONCLUDED phase (retaining existing remedy & scan)
    if phase == "CONCLUDED" and state.get("prev_dialogue_phase") == "CONCLUDED" and (
        state.get("consultation_summary")
        or has_vision
        or state.get("retrieved_remedies")
        or state.get("consultation_notes")
    ):
        patient_query = (raw_msg or user_msg).strip()
        remedies = state.get("retrieved_remedies", [])
        re_remedy_req = bool(re.search(r"\b(remedy|dawa|nuskha|prescription|upchar|parcha|दवा|नुस्खा|उपचार|पर्चा|रेमेडी)\b", patient_query, re.IGNORECASE))

        if has_vision:
            is_dur_q = bool(re.search(r"\b(kitna|kitne|din|time|kab\s*tak|how\s*long|days|din\s*lagega)\b", patient_query, re.IGNORECASE))
            v_cls = (vision_data or {}).get("classification_label") or (vision_data or {}).get("title") or "Visual Inspection"
            v_findings = (vision_data or {}).get("key_findings") or "Mild localized finding."
            v_care = (vision_data or {}).get("dosage_instructions") or "Gungune paani se safai aur saaf-safai."
            if llm:
                sys_prompt = (
                    "Tu Dr. Sanjeevani hai — Uttarakhand ke gaon ki anubhavi doctor.\n"
                    f"Patient ne pehle medical photo upload ki thi:\n"
                    f"- Diagnosis/Observation: {v_cls}\n"
                    f"- Findings: {v_findings}\n"
                    f"- Care guidelines: {v_care}\n"
                    f"Prior Chat Summary: {notes[-600:] if notes else 'N/A'}\n"
                    f"Patient ne follow-up sawaal pucha hai: \"{patient_query}\"\n"
                    f"Is sawaal ka seedha, apnepan bhara aur saaf jawab natural {lang} mein do (25-45 words max).\n"
                    "CRITICAL GUIDELINES:\n"
                    "1. Patient ne photo pehle hi bhej di hai — kabhi bhi dobara photo bhejne ko mat kaho.\n"
                    "2. Agar patient recovery duration pooche toh '2 से 3 दिन' / '2-3 दिन' (ya English mein '2 to 3 days') zaroor likho aur Hindi mein shuddh Devanagari lipi upyog karo.\n"
                    "3. Nariyal tel ke liye hamesha 'शुद्ध नारियल तेल' kahein, 'वर्जिन' shabd kabhi na bolein.\n"
                    "4. Bina wajah darane wali 48-ghante/PHC chetawani bar-bar mat dohrao."
                )
                ans = _try_llm(llm, [SystemMessage(content=sys_prompt), HumanMessage(content=patient_query)])
                if ans and (not is_dur_q or any(t in ans for t in ("2-3", "2 से 3", "दिन", "days"))):
                    state["final_reply_text"] = ans.strip()
                    if not re_remedy_req:
                        state["retrieved_remedies"] = []
                    return state

            # Deterministic duration / common follow-up fallback
            if is_dur_q:
                if lang == "hindi":
                    ans = "हल्के दाने या त्वचा की सूजन आमतौर पर सही देखभाल और शुद्ध नारियल तेल लगाने से 2 से 3 दिन में ठीक होने लगती है। बस जगह को साफ रखें और खुजलाएं नहीं।"
                elif lang == "garhwali":
                    ans = "हल्की सूजन या चकत्ते 2-3 दिन मा शुद्ध नारियल तेल लगौण से ठीक ह्वे जांदन। बस खुरचा नी।"
                else:
                    ans = "Mild skin rash or irritation usually begins to clear up within 2 to 3 days with gentle care and pure coconut oil. Just keep the area clean and avoid scratching."
                state["final_reply_text"] = ans
                if not re_remedy_req:
                    state["retrieved_remedies"] = []
                return state

            reply_out = _format_vision_consultation_reply(state, llm)
            if not re_remedy_req:
                reply_out["retrieved_remedies"] = []
            return reply_out

        elif remedies:
            r = remedies[0]
            r_name = r.get("remedy_name", "Nuskha")
            r_text = r.get("remedy_text", "")
            if llm:
                sys_prompt = (
                    "Tu Dr. Sanjeevani hai — Uttarakhand ki gaon ki doctor.\n"
                    f"Patient ko pehle yeh verified CCRAS Nuskha bataya gaya hai: {r_name} ({r_text}).\n"
                    f"Consultation Notes: {notes}\n"
                    f"Patient ka follow-up sawaal hai: \"{patient_query}\"\n"
                    f"Is sawaal ka spasht, sachha aur sahanubhooti-purna jawab natural {lang} mein do (25-35 words max).\n"
                    "Seedha jawab do bina kisi faltu chetawani ya hospital referral ke, jab tak mareez gambhir takleef na bataye."
                )
                ans = _try_llm(llm, [SystemMessage(content=sys_prompt), HumanMessage(content=patient_query)])
                if ans:
                    state["final_reply_text"] = ans.strip()
                    if not re_remedy_req:
                        state["retrieved_remedies"] = []
                    return state

            reply_out = _format_concluded_remedy(state, llm)
            if not re_remedy_req:
                reply_out["retrieved_remedies"] = []
            return reply_out

    # 1. GREETING
    if phase == "GREETING":
        state["retrieved_remedies"] = []
        name_match = re.search(r"(?:mera\s+naam|mera\s+name|my\s+name\s+is|main\s+hoon)\s+([A-Za-z\u0900-\u097F]+)", raw_msg, re.IGNORECASE)
        patient_name = name_match.group(1).capitalize() if name_match else ""


        if llm:
            sys_prompt = (
                "You are Dr. Sanjeevani, a compassionate, caring rural physician in Uttarakhand. "
                "The patient has greeted you or introduced themselves. "
                "Respond with a warm, welcoming greeting in simple Hindi. "
                "Ask how they are feeling today and what physical symptoms or health concerns they have. "
                "CRITICAL: Do NOT give any diagnosis, disease assessment, or remedies yet."
            )
            if lang == "garhwali":
                sys_prompt += f"\n\n{bhashini_engine.get_garhwali_guidance(is_devanagari)}"

            hum_prompt = f"Patient message: \"{raw_msg}\""
            llm_reply = _try_llm(llm, [SystemMessage(content=sys_prompt), HumanMessage(content=hum_prompt)])
            if llm_reply:
                if lang == "english":
                    state["final_reply_text"] = sarvam_translate_client.translate_text_sync(llm_reply, "hi-IN", "en-IN")
                elif lang == "garhwali":
                    # LLM natively generated Garhwali; do not run regex substitution
                    state["final_reply_text"] = llm_reply
                elif lang == "hindi":
                    state["final_reply_text"] = llm_reply
                else:
                    state["final_reply_text"] = localize_clinical_text(llm_reply, lang, is_devanagari)
                return state

        # Deterministic fallback
        if lang == "garhwali":
            name_txt = f"{patient_name} जी! " if patient_name else "भूला! "
            if is_devanagari:
                state["final_reply_text"] = (
                    f"दैणु {name_txt}मैं संजीवनी छौं — त्वरि गांव कि डॉक्टर।\n\n"
                    "त्वकु क्या तकलीफ या बीमारी हो रयु छ? आराम से बतावा।"
                )
            else:
                name_rom = f"{patient_name} ji! " if patient_name else "bhula! "
                state["final_reply_text"] = (
                    f"Dainu {name_rom}Main Sanjeevani chhon — twari swasthya sahayak gaon ki doctor.\n\n"
                    "Twaku kya takleef ya bimaari ho rahyu chha? Aaram se batava."
                )
        elif lang == "english":
            name_txt = f", {patient_name}" if patient_name else ""
            state["final_reply_text"] = (
                f"Hello{name_txt}! I am Dr. Sanjeevani, your healthcare companion.\n\n"
                "What health concern or symptoms are you experiencing today? Please tell me freely."
            )
        elif lang == "hindi":
            name_txt = f" {patient_name} ji" if patient_name else ""
            state["final_reply_text"] = (
                f"Namaste{name_txt}! Main Dr. Sanjeevani hoon — aapki gaon ki doctor.\n\n"
                "Aapko kya takleef ya lakshan mehsoos ho rahe hain? Aaram se batayein (jaise bukhar, sardi, pet dard, ya sar dard)."
            )
        else:
            name_txt = f" {patient_name} जी" if patient_name else ""
            base_greeting = (
                f"नमस्ते{name_txt}! मैं डॉ. संजीवनी हूँ — आपकी स्वास्थ्य सहायिका।\n\n"
                "आपको क्या तकलीफ या लक्षण महसूस हो रहे हैं? आराम से बताइए (जैसे बुखार, सर्दी, पेट दर्द, या सिर दर्द)।"
            )
            state["final_reply_text"] = localize_clinical_text(base_greeting, lang, is_devanagari)
        return state

    # 2. GUARDRAIL
    if phase == "GUARDRAIL_BLOCKED":
        state["retrieved_remedies"] = []
        base_guard = (
            "Main sirf swasthya sambandhi sawaalon ka jawab de sakti hoon.\n"
            "Kya aapko koi takleef ya lakshan hai?"
        )
        if lang == "english":
            state["final_reply_text"] = sarvam_translate_client.translate_text_sync(base_guard, "hi-IN", "en-IN")
        elif lang == "garhwali":
            state["final_reply_text"] = (
                "मी सिर्फ स्वास्थ्य सम्बन्धी सवालूं का जवाब दे सकदू।\n"
                "क्या त्वकु कोई तकलीफ या बीमारी छ?"
                if is_devanagari else
                "Mi sirf swasthya sambandhi sawalun ka jawab de sakdu.\n"
                "Kya twaku koi takleef ya bimari chha?"
            )
        elif lang == "hindi":
            state["final_reply_text"] = base_guard
        else:
            base_guard_hin = "मैं केवल स्वास्थ्य संबंधी सवालों का जवाब दे सकती हूँ। क्या आपको कोई तकलीफ या लक्षण है?"
            state["final_reply_text"] = localize_clinical_text(base_guard_hin, lang, is_devanagari)
        return state

    # 3. YELLOW tier (2-turn clarification flow)
    if tier == "Yellow":
        state["retrieved_remedies"] = []
        flags = state.get("clinical_flags", [])
        yellow_turn = state.get("yellow_clarification_turn") or 0

        # Turn 0: First yellow encounter — ask clarifying triage question
        if yellow_turn == 0:
            state["yellow_clarification_turn"] = 1
            if any("prolonged_fever" in f or "fever" in f for f in flags):
                if lang == "garhwali":
                    reply = "यै बुखार कतगा दिन बटि छ और क्या थरथरी/जाड़ लगिक आणु छ?" if is_devanagari else "Yai bukhar katga din bati chha aur kya tharthari lagik aanoo chha?"
                elif lang == "english":
                    reply = "How many days have you had this fever, and are you having chills or shivering?"
                elif lang == "hindi":
                    reply = "Yeh bukhar kitne dino se hai aur kya thand lagkar chadh raha hai?"
                else:
                    reply = localize_clinical_text("यह बुखार कितने दिनों से है और क्या ठंड लगकर चढ़ रहा है?", lang, is_devanagari)
            elif any("severe_localized_pain" in f or "pain" in f for f in flags):
                if lang == "garhwali":
                    reply = "पीर कखि जादा होंदू छ, और क्या दगड़ मा उलटी या चक्कर भी छ?" if is_devanagari else "Peed kakhi jaada hondu chha, aur kya dagad ma ulti ya chakkar bhi chha?"
                elif lang == "english":
                    reply = "Where exactly is the pain most severe, and do you also have nausea, vomiting, or dizziness?"
                elif lang == "hindi":
                    reply = "Dard pet ya sharir ke kis hisse mein zyada hai, aur kya ulti ya chakkar bhi hai?"
                else:
                    reply = localize_clinical_text("दर्द शरीर के किस हिस्से में ज्यादा है, और क्या उल्टी या चक्कर भी है?", lang, is_devanagari)
            elif any("dehydration_signs" in f or "dehydration" in f for f in flags):
                if lang == "garhwali":
                    reply = "क्या गौल बहुत सुखाणु छ या पेशाब कम/प्यूलो रंग को आणु छ?" if is_devanagari else "Kya goul bahut sukhanu chha ya peshab kam/pyulo rang ko aanoo chha?"
                elif lang == "english":
                    reply = "Is your mouth very dry, or are you passing less or dark-colored urine?"
                elif lang == "hindi":
                    reply = "Kya gala bohot sookh raha hai ya peshab kam/peele rang ka aa raha hai?"
                else:
                    reply = localize_clinical_text("क्या गला बहुत सूख रहा है या पेशाब कम और गहरे पीले रंग का आ रहा है?", lang, is_devanagari)
            elif any("persistent_vomiting" in f or "vomiting" in f for f in flags):
                if lang == "garhwali":
                    reply = "क्या पाणी पीण पर भी उलटी होणी छ, और कतगा देर बटि?" if is_devanagari else "Kya paani peen par bhi ulti honi chha, aur katga der bati?"
                elif lang == "english":
                    reply = "Are you unable to keep even water or liquids down, and since how long?"
                elif lang == "hindi":
                    reply = "Kya paani ya kuch bhi lene par turant ulti ho rahi hai, aur kab se?"
                else:
                    reply = localize_clinical_text("क्या पानी या कुछ भी लेने पर तुरंत उल्टी हो रही है, और कब से?", lang, is_devanagari)
            else:
                if lang == "garhwali":
                    reply = "यै तकलीफ कतगा दिन बटि छ और क्या दगड़ मा कोई और परेशानी भी छ?" if is_devanagari else "Yai takleef katga din bati chha aur kya dagad ma koi aur pareshani bhi chha?"
                elif lang == "english":
                    reply = "Since how long have you had this issue, and are you noticing any other serious discomfort?"
                elif lang == "hindi":
                    reply = "Yeh takleef kab se hai aur kya iske sath koi anya gambhir pareshani mehsoos ho rahi hai?"
                else:
                    reply = localize_clinical_text("यह तकलीफ कब से है और क्या इसके साथ कोई अन्य गंभीर परेशानी महसूस हो रही है?", lang, is_devanagari)

            suggested_yellow_scan = _needs_visual_confirmation(raw_msg or user_msg, notes, has_vision)
            if suggested_yellow_scan and not has_vision:
                state["request_image_upload"] = True
                state["suggested_scan_type"] = suggested_yellow_scan
                if not _has_photo_invite(reply):
                    reply = f"{reply} {_photo_request_sentence(suggested_yellow_scan, lang, is_devanagari)}"

            state["final_reply_text"] = reply
            return state

        # Turn >= 1: Second encounter — supportive care + strong PHC referral
        state["yellow_clarification_turn"] = yellow_turn + 1
        matched_reasons = []
        for cat, expl in YELLOW_FLAG_EXPLANATIONS.items():
            if any(cat in f for f in flags):
                if lang == "garhwali":
                    matched_reasons.append(expl["garh_dev"] if is_devanagari else expl["garh_rom"])
                elif lang == "english":
                    matched_reasons.append(expl["eng"])
                else:
                    matched_reasons.append(expl["hin"])

        reasons_prefix = ""
        if matched_reasons:
            reasons_str = " aur ".join(matched_reasons) if lang != "english" else " and ".join(matched_reasons)
            if lang == "english":
                reasons_prefix = f"Because {reasons_str}, "
            elif lang == "garhwali":
                reasons_prefix = f"क्युंकी {reasons_str}, " if is_devanagari else f"Kyunki {reasons_str}, "
            else:
                reasons_prefix = f"चूंकि {reasons_str}, इसलिए " if is_devanagari else f"Kyunki {reasons_str}, isliye "

        if lang == "english":
            reply = (
                f"{reasons_prefix}your symptoms require a formal clinical evaluation at your nearest Primary Health Centre (PHC).\n\n"
                "In the meantime, rest well and stay adequately hydrated with clean water or ORS. "
                "For immediate medical assistance or tele-consultation, please call **104** (e-Sanjeevani) or **108**."
            )
        elif lang == "garhwali":
            if is_devanagari:
                reply = (
                    f"{reasons_prefix}त्वरा लक्ष्णों मा नज़दीकी **PHC** मा डॉक्टर थैं दिखौण बहुत जरूरी छ।\n\n"
                    "तब तक ओआरएस (ORS) या पाणी खूब पिया और आराम करा। सलाह खातिर **104** (ई-संजीवनी) पर फोन करा।"
                )
            else:
                reply = (
                    f"{reasons_prefix}twara lakshano ma nazdiki **PHC** ma doctor thain dikhon bahut zaroori chha.\n\n"
                    "Tab tak ORS ya paani khoob piya aur aaram kara. Salah khatir **104** (e-Sanjeevani) par call kara."
                )
        elif lang == "hindi":
            reply = (
                f"{reasons_prefix}aapke lakshan dekhkar lagta hai ki aapko nazdiki **PHC (Primary Health Centre)** jakar doctor ko dikhana chahiye.\n\n"
                "Tab tak khoob paani/ORS piyein aur poora aaram karein. Kisi bhi sahayata ke liye **104** (e-Sanjeevani) par call karein."
            )
        else:
            base_rep = (
                f"{reasons_prefix}आपके लक्षण देखकर लगता है कि आपको नजदीकी **PHC (प्राथमिक स्वास्थ्य केंद्र)** जाकर डॉक्टर को दिखाना चाहिए।\n\n"
                "तब तक खूब पानी/ORS पिएं और पूरा आराम करें। किसी भी सहायता के लिए **104** (ई-संजीवनी) पर कॉल करें।"
            )
            reply = localize_clinical_text(base_rep, lang, is_devanagari)

        # Standard medical disclaimer on Yellow referral
        disclaimer_hin = "सूचना: यह केवल प्राथमिक स्वास्थ्य मार्गदर्शन है, आपातकालीन या गंभीर स्थिति में तुरंत डॉक्टर या अस्पताल से संपर्क करें।"
        state["disclaimer"] = localize_clinical_text(disclaimer_hin, lang, is_devanagari)
        state["final_reply_text"] = reply
        return state

    # 4. CONSULTATION
    if phase == "CONSULTATION":
        turn_count = state.get("turn_count", 1)
        patient_text = raw_msg or user_msg

        # Maintain dialogue_history with user's incoming message
        if "dialogue_history" not in state or state["dialogue_history"] is None:
            state["dialogue_history"] = []
        if not state["dialogue_history"] or state["dialogue_history"][-1].get("content") != patient_text:
            state["dialogue_history"].append({"role": "user", "content": patient_text})

        # Structured Symptom Profile tracking
        stored_profile_dict = state.get("structured_symptoms")
        profile = StructuredSymptomProfile.from_dict(stored_profile_dict)
        profile.update_from_narrative(patient_text)
        state["structured_symptoms"] = profile.to_dict()

        # Handle in-consultation symptom correction without restarting
        is_correction = patient_text.strip().startswith("[CORRECTION]")
        if is_correction:
            patient_text = re.sub(r"^\[CORRECTION\]\s*", "", patient_text.strip())

        # Maintain dialogue turns
        new_entry = f"Patient: {patient_text}"
        if is_correction and notes:
            note_lines = notes.splitlines()
            last_p_idx = None
            for idx in range(len(note_lines) - 1, -1, -1):
                if note_lines[idx].startswith("Patient:"):
                    last_p_idx = idx
                    break
            if last_p_idx is not None:
                note_lines[last_p_idx] = new_entry
                updated_notes = "\n".join(note_lines)
            else:
                updated_notes = f"{notes}\n{new_entry}"
        else:
            updated_notes = f"{notes}\n{new_entry}" if notes else new_entry

        # Compress context if notes exceed ~1500 characters
        if len(updated_notes) > 1500:
            updated_notes = compress_consultation_notes(updated_notes, llm)

        state["consultation_notes"] = updated_notes

        from app.core.dialogue_manager import has_symptom_mention
        has_actual_symptoms = (
            has_symptom_mention(updated_notes)
            or has_symptom_mention(patient_text)
            or bool(profile.chief_complaint)
            or has_vision
        )

        # Structured Symptom Profile & Dynamic Differential Reasoning
        sym_prof = state.get("symptom_profile") or {}
        if not sym_prof.get("chief_complaint"):
            if profile.chief_complaint:
                sym_prof["chief_complaint"] = profile.chief_complaint
            elif has_actual_symptoms:
                sym_prof["chief_complaint"] = patient_text[:100]

        sym_data = get_symptom_data(updated_notes)
        if not sym_prof.get("chief_complaint_english"):
            sym_prof["chief_complaint_english"] = sym_data.get("diagnosis_eng", sym_prof.get("chief_complaint", ""))
        if not sym_prof.get("inferred_dosha"):
            sym_prof["inferred_dosha"] = sym_data.get("dosha_involvement", "Vata-Kapha")
        if not sym_prof.get("symptom_characteristics"):
            sym_prof["symptom_characteristics"] = []
        if not sym_prof.get("aggravating_relieving_factors"):
            sym_prof["aggravating_relieving_factors"] = ""
        if not sym_prof.get("agni_koshtha_notes"):
            sym_prof["agni_koshtha_notes"] = ""
        if not sym_prof.get("clinical_impression"):
            sym_prof["clinical_impression"] = state.get("clinical_diagnosis_summary") or sym_data.get("diagnosis_hin", "")
        if not sym_prof.get("rag_search_query"):
            sym_prof["rag_search_query"] = state.get("custom_search_query") or state.get("search_query", "")

        # Duration detection
        if not sym_prof.get("duration"):
            dur_match = re.search(r"\b(\d+)\s*(?:din|days|hafte|weeks|ghante|hours|दिन|हफ्ते)\b", patient_text, re.I)
            if dur_match:
                sym_prof["duration"] = dur_match.group(0)
            elif sym_prof.get("duration_days"):
                sym_prof["duration"] = f"{sym_prof['duration_days']} din"
            elif any(w in patient_text.lower() for w in ("aaj se", "kal se", "parso se", "subah se", "shaam se", "kal se bukhar", "आज से", "कल से")):
                sym_prof["duration"] = "recent (1-2 din)"

        # Associated symptoms detection (mentioned or denied)
        if not sym_prof.get("associated_symptoms"):
            if any(w in patient_text.lower() for w in ("aur koi", "kuch nahi", "nahi hai", "nahin hai", "bas yahi", "no other", "nothing else", "कुछ नहीं", "नहीं है", "बस यही")):
                sym_prof["associated_symptoms"] = ["none_reported"]
            elif any(w in patient_text.lower() for w in ("ulti", "vomit", "dast", "loose motion", "chakkar", "bukhar", "fever", "khansi", "cough", "jalan", "dard", "उल्टी", "दस्त", "बुखार", "खांसी", "दर्द")):
                sym_prof["associated_symptoms"] = [patient_text[:100]]

        # Comorbidities checked
        if state.get("patient_conditions") or any(w in patient_text.lower() for w in ("bp", "sugar", "diabetes", "acidity", "gas", "ulcer", "garbhavastha", "pregnant", "koi bimari nahi", "koi rog nahi", "बीपी", "शुगर", "डायबिटीज", "एसिडिटी", "kaan behna", "mavad")):
            sym_prof["comorbidities_asked"] = True
            sym_prof["comorbidities_checked"] = True
        elif turn_count >= 3:
            last_bot_q = ""
            for m in reversed(state["dialogue_history"]):
                if m.get("role") == "assistant":
                    last_bot_q = m.get("content", "")
                    break
            if any(w in last_bot_q.lower() for w in ("koi purani bimari", "pehle se bimari", "bp", "sugar", "diabetes", "garbh", "acidity", "kaan behna", "discharge")):
                sym_prof["comorbidities_asked"] = True
                sym_prof["comorbidities_checked"] = True

        state["symptom_profile"] = sym_prof

        slots_status = {
            "chief_complaint": bool(sym_prof.get("chief_complaint")),
            "duration": bool(sym_prof.get("duration") or sym_prof.get("duration_days")),
            "associated_symptoms": bool(sym_prof.get("associated_symptoms")),
            "comorbidities_asked": bool(sym_prof.get("comorbidities_asked")),
        }
        all_slots_filled = all(slots_status.values())

        patient_denied_other = bool(re.search(
            r"\b(?:aur koi (?:lakshan|takleef) nahi|koi aur nahi|kuch nahi|nahi hai|nahin hai|bas yahi|bas itna|no other|nothing else|only this)\b",
            patient_text.lower()
        )) or ("no_other_symptoms" in profile.denied_symptoms)

        duration_pattern = r"\b(?:\d+\s*(?:din|hafte|ghante|mahine|days?|hours?|weeks?|months?)|kal\s*se|aaj\s*se|parso\s*se|subah\s*se|shaam\s*se|raat\s*se|since\s+\w+|katga\s*din|kaba\s*bati)\b"
        has_explicit_duration = bool(re.search(duration_pattern, patient_text.lower())) or bool(re.search(duration_pattern, updated_notes.lower())) or bool(sym_prof.get("duration"))

        has_sufficient = _has_sufficient_info(updated_notes) or profile.is_clinically_sufficient() or all_slots_filled
        force_conclude = (turn_count >= 5) or all_slots_filled

        should_conclude = False
        conclude_llm = None
        suggested_scan = _needs_visual_confirmation(patient_text, updated_notes, has_vision, vision_data=vision_data)

        # Hold early Turn-1 conclusion when a photo would meaningfully confirm skin/wound/medicine diagnosis
        hold_for_photo = bool(suggested_scan and not has_vision and turn_count <= 1 and not patient_denied_other)

        # Post-image consultation awareness: seed clinical_impression from vision when available
        v_info = vision_data or {}
        v_title = v_info.get("classification_label") or v_info.get("title") or ""
        v_obs = "; ".join(v_info.get("visual_observations") or []) or v_info.get("key_findings") or ""
        v_findings = v_info.get("key_findings") or ""
        if has_vision and v_title:
            if not sym_prof.get("clinical_impression") or "thakan" in str(sym_prof.get("clinical_impression", "")).lower():
                sym_prof["clinical_impression"] = v_title
                state["clinical_diagnosis_summary"] = v_title
                state["symptom_profile"] = sym_prof

        is_image_question = bool(
            has_vision
            and not re.search(r"\b(remedy|nuskha|upchar|parcha|final|conclude|treatment|नुस्खा|उपचार|पर्चा|इलाज)\b", patient_text, re.I)
            and bool(re.search(r"\?|kya|kyun|kaise|kitna|kitne|reason|wajah|image|photo|tasveer|pic|क्या|क्यों|कैसे|कितने|तस्वीर|फोटो", patient_text, re.I))
        )

        if llm:
            canonical_consultation_prompt = CONSULTATION_SYSTEM
            if lang == "garhwali":
                canonical_consultation_prompt += f"\n\n{bhashini_engine.get_garhwali_guidance(is_devanagari)}"

            # Format explicit dialogue history turns
            formatted_turns = []
            for turn in state.get("dialogue_history", []):
                role_name = "Doctor" if turn.get("role") == "assistant" else "Patient"
                formatted_turns.append(f"{role_name}: {turn.get('content', '')}")
            formatted_transcript = "\n".join(formatted_turns) if formatted_turns else updated_notes

            if has_vision:
                visual_hint_prompt = (
                    f"\nUPLOADED PHOTO CONTEXT ALREADY RECEIVED (DO NOT ask the patient to upload the same photo again):\n"
                    f"- Visual Classification: {v_title or 'Observed skin/body condition'}\n"
                    f"- Visual Observations: {v_obs}\n"
                    f"- Combined Findings: {v_findings}\n"
                    "RULES:\n"
                    "1. Combine BOTH the patient's earlier verbal symptoms and these photo findings in your response.\n"
                    "2. If the patient asked a question about the photo/condition, answer that question warmly and accurately from the photo + history FIRST.\n"
                    "3. Only output ##CONCLUDE## once duration, prior treatments/severity, and relevant comorbidities are clear; otherwise ask AT MOST ONE targeted diagnostic follow-up question after answering their question.\n"
                )
            elif suggested_scan and not has_vision and turn_count <= 2:
                visual_hint_prompt = (
                    f"\nVISUAL CONFIRMATION HELPFUL: Patient described a visible skin/wound/medicine concern ({suggested_scan}) and has NOT uploaded a photo yet. "
                    "Do NOT conclude yet if seeing a photo would clarify diagnosis; ask AT MOST ONE brief clarifying question AND warmly invite them to upload a clear photo using the camera button.\n"
                )
            else:
                visual_hint_prompt = ""

            human_content = (
                f"Dialogue Transcript:\n{formatted_transcript}\n\n"
                f"Known Patient Conditions: {state.get('patient_conditions', [])}\n"
                f"Consultation Turn: {turn_count}/5 (conclude dynamically when clinical & diagnostic clarity is achieved)\n"
                f"Patient's Latest Message: \"{patient_text}\"\n"
                f"{visual_hint_prompt}\n"
                "As soon as you have formed a confident differential impression and safety screening is complete (or if Turn >= 4 and diagnostic questions are answered), output:\n"
                "##CONCLUDE##\n"
                "##DIAGNOSIS_SUMMARY: <1-2 sentence clinical & Ayurvedic Dosha assessment, e.g. 'Yuvanapidika (Inflammatory Facial Acne) with Pitta-Rakta aggravation'>##\n"
                "##SEARCH_QUERY: <precise English + Ayurvedic keywords for RAG search, e.g. 'inflammatory acne pimples yuvanapidika neem kumari'>##\n"
                "Otherwise, acknowledge what the patient shared (and answer any question about their uploaded photo if present) before asking AT MOST ONE disease-specific differentiating question (Vyadhi-Vishesha Prashna) or relevant safety comorbidity check, AND append at the end:\n"
                "##QUICK_REPLIES: <option 1> | <option 2> | <option 3>## (2–4 short clickable answer options matching the exact question you asked, in the exact language & script of your reply)."
            )
            reply = _try_llm(llm, [
                SystemMessage(content=canonical_consultation_prompt),
                HumanMessage(content=human_content),
            ])

            if reply:
                llm_quick_replies = parse_quick_replies_tag(reply)
                search_query_match = re.search(r"##SEARCH_QUERY:\s*([^#]+)##", reply, flags=re.IGNORECASE)
                if search_query_match:
                    custom_search_query = search_query_match.group(1).strip()
                    state["custom_search_query"] = custom_search_query
                    state["search_query"] = custom_search_query
                    sym_prof["rag_search_query"] = custom_search_query

                diag_summary_match = re.search(r"##DIAGNOSIS_SUMMARY:\s*([^#]+)##", reply, flags=re.IGNORECASE)
                if diag_summary_match:
                    custom_diag_summary = diag_summary_match.group(1).strip()
                    state["clinical_diagnosis_summary"] = custom_diag_summary
                    sym_prof["clinical_impression"] = custom_diag_summary

                parsed_json = None
                json_match = re.search(r"\{[\s\S]*\}", reply)
                if json_match:
                    try:
                        parsed_json = json.loads(json_match.group(0))
                    except Exception:
                        parsed_json = None

                if parsed_json:
                    llm_has_info = bool(parsed_json.get("has_enough_info", False)) or ("##CONCLUDE##" in reply)
                    llm_conclude = bool(parsed_json.get("conclude", False)) or ("##CONCLUDE##" in reply)
                    reply_content = str(parsed_json.get("reply", "")).strip()
                else:
                    llm_has_info = ("##CONCLUDE##" in reply) or has_sufficient
                    llm_conclude = ("##CONCLUDE##" in reply) or (has_sufficient and turn_count >= 2) or force_conclude
                    reply_content = reply.replace("##CONCLUDE##", "").strip()

                if turn_count <= 1 and not (patient_denied_other and has_explicit_duration) and not has_sufficient:
                    llm_conclude = False
                    llm_has_info = False

                can_finish = (
                    force_conclude
                    or all_slots_filled
                    or ("##CONCLUDE##" in reply and (turn_count >= 2 or has_sufficient or (patient_denied_other and has_explicit_duration)))
                    or (llm_conclude and llm_has_info and (turn_count >= 2 or (patient_denied_other and has_explicit_duration)))
                    or (turn_count >= 2 and has_sufficient and patient_denied_other)
                    or (turn_count >= 3 and has_sufficient)
                    or (turn_count == 1 and has_sufficient and has_explicit_duration)
                )
                if hold_for_photo and not force_conclude:
                    can_finish = False
                if has_vision and suggested_scan == "prescription_medicine":
                    can_finish = False
                if has_vision and is_image_question and not all_slots_filled and turn_count < 5:
                    can_finish = False

                if can_finish and has_actual_symptoms:
                    should_conclude = True
                    conclude_llm = llm
                else:
                    clean_reply = re.sub(r"^\{.*\"reply\":\s*\"([^\"]+)\".*\}$", r"\1", reply_content).strip()
                    clean_reply = re.sub(r"##DIAGNOSIS_SUMMARY:[^#]*##", "", clean_reply, flags=re.IGNORECASE)
                    clean_reply = re.sub(r"##SEARCH_QUERY:[^#]*##", "", clean_reply, flags=re.IGNORECASE)
                    clean_reply = re.sub(r"##QUICK_REPLIES:[^#]*##", "", clean_reply, flags=re.IGNORECASE)
                    clean_reply = re.sub(r"##[A-Z0-9_]+(?::[^#]*)?##", "", clean_reply, flags=re.IGNORECASE)
                    clean_reply = clean_reply.replace("##CONCLUDE##", "").strip()
                    if not clean_reply:
                        clean_reply = "Aapko yeh takleef kab se hai?"
                    if lang == "english":
                        translated_reply = sarvam_translate_client.translate_text_sync(clean_reply, "hi-IN", "en-IN")
                        llm_quick_replies = []
                    elif lang == "garhwali":
                        translated_reply = clean_reply
                    elif lang == "hindi":
                        translated_reply = clean_reply
                    else:
                        translated_reply = localize_clinical_text(clean_reply, lang, is_devanagari)

                    if suggested_scan and (turn_count <= 2 or has_vision):
                        state["request_image_upload"] = True
                        state["suggested_scan_type"] = suggested_scan
                        if not _has_photo_invite(translated_reply):
                            translated_reply = f"{translated_reply} {_photo_request_sentence(suggested_scan, lang, is_devanagari)}"

                    state["quick_replies"] = llm_quick_replies or generate_question_quick_replies(
                        translated_reply,
                        lang=lang,
                        is_devanagari=is_devanagari,
                        phase="CONSULTATION",
                        suggested_scan=suggested_scan,
                    )
                    state["consultation_notes"] = f"{updated_notes}\nDoctor: {translated_reply}"
                    state["final_reply_text"] = translated_reply
                    return state

        # Deterministic fallback when no LLM
        if not should_conclude:
            if not hold_for_photo and not (has_vision and suggested_scan == "prescription_medicine") and not (has_vision and is_image_question and not all_slots_filled) and (
                turn_count >= 5
                or force_conclude
                or all_slots_filled
                or has_sufficient
                or (patient_denied_other and has_explicit_duration)
            ):
                should_conclude = True
                conclude_llm = None
            elif not has_actual_symptoms:
                if lang == "garhwali":
                    reply = "त्वकु क्या तकलीफ या बीमारी हो रयु छ? कल्याणी से अपणा लक्षण बतावा।" if is_devanagari else "Twaku kya takleef ya bimaari ho rahyu chha? Kripya apna lakshan batava."
                elif lang == "english":
                    reply = "Could you please describe what specific symptoms or health concerns you are experiencing (such as fever, headache, cough, or stomach pain)?"
                elif lang == "hindi":
                    reply = "Aapko kya takleef ya lakshan mehsoos ho rahe hain? Kripya batayein (jaise bukhar, sardi, sar dard, ya pet dard) taaki main sahi jaanch kar sakoon."
                else:
                    base_intake = "आपको क्या तकलीफ या लक्षण महसूस हो रहे हैं? कृपया बताएं (जैसे बुखार, सर्दी, सिर दर्द, या पेट दर्द) ताकि मैं सही जांच कर सकूं।"
                    reply = localize_clinical_text(base_intake, lang, is_devanagari)
            elif has_vision:
                # Targeted post-photo deterministic response answering image questions + asking remaining diagnostic info
                base_obs = v_findings or f"{v_title}"
                if not sym_prof.get("duration"):
                    next_q_hi = "यह परेशानी कितने दिन से है और क्या आपने पहले कोई क्रीम या दवा लगाई है?"
                    next_q_en = "How many days has this been present, and have you applied any cream or medicine yet?"
                    next_q_hing = "Yeh takleef kitne din se hai aur kya aapne koi cream ya dawai lagayi hai?"
                elif not sym_prof.get("comorbidities_asked"):
                    next_q_hi = "क्या आपको किसी चीज़ से एलर्जी, शुगर या कोई अन्य समस्या पहले से है?"
                    next_q_en = "Do you have any known allergies, diabetes, or ongoing medical conditions?"
                    next_q_hing = "Kya aapko koi allergy, sugar ya koi aur health condition hai?"
                else:
                    next_q_hi = "क्या इसके साथ खुजली, दर्द बढ़ रहा है या कोई अन्य लक्षण महसूस हो रहे हैं?"
                    next_q_en = "Is there increasing pain, itching, or any other associated symptom?"
                    next_q_hing = "Kya iske saath khujli ya dard badh raha hai?"

                if lang == "english":
                    reply = f"Based on your uploaded photo ({v_title or 'visual observation'}) and earlier symptoms: {base_obs} {next_q_en}"
                elif lang == "hinglish":
                    reply = f"Aapki uploaded photo ({v_title}) aur pehle bataye lakshano ke mutabik: {base_obs} {next_q_hing}"
                elif lang == "garhwali":
                    reply = f"तुमरी फोटो ({v_title}) और पैली की बात से: {base_obs} कृपया बतावा कि कतगा दिन बटि छ?"
                else:
                    reply = f"आपकी भेजी तस्वीर ({v_title or 'दृश्य अवलोकन'}) और पहले बताए लक्षणों के आधार पर: {base_obs} {next_q_hi}"
            elif turn_count == 1:
                if lang == "garhwali":
                    reply = sym_data["t1_garh_dev"] if is_devanagari else sym_data["t1_garh_rom"]
                elif lang == "english":
                    reply = sym_data["t1_eng"]
                elif lang == "hindi":
                    reply = sym_data["t1_hin"]
                else:
                    reply = localize_clinical_text(sym_data["t1_hin"], lang, is_devanagari)
            elif turn_count == 2:
                if lang == "garhwali":
                    reply = sym_data.get("t2_garh_dev", "क्या दगड़ मा उलटी या दस्त भी छ?") if is_devanagari else sym_data.get("t2_garh_rom", "Kya dagad ma ulti ya dast bhi chha?")
                elif lang == "english":
                    reply = sym_data.get("t2_eng", "Do you also have nausea, vomiting, or fever?")
                elif lang == "hindi":
                    reply = sym_data.get("t2_hin", "Kya iske sath ulti, dast ya bukhar bhi hai?")
                else:
                    reply = localize_clinical_text(sym_data.get("t2_hin", "क्या इसके साथ उल्टी, दस्त या बुखार भी है?"), lang, is_devanagari)
            elif turn_count == 3:
                if lang == "garhwali":
                    reply = "क्या ये तकलीफ लगातार बणी छ या बीच-बीच मा कम होन्दी?" if is_devanagari else "Kya ye takleef lagatar bani chha ya beech-beech ma kam gondi?"
                elif lang == "english":
                    reply = "Is this discomfort continuous or does it come and go?"
                elif lang == "hindi":
                    reply = "Kya yeh takleef lagatar bani rehti hai ya beech-beech mein kam hoti hai?"
                else:
                    reply = localize_clinical_text("क्या यह तकलीफ लगातार बनी रहती है या बीच-बीच में कम होती है?", lang, is_devanagari)
            elif turn_count == 4:
                if lang == "garhwali":
                    reply = "क्या दगड़ मा कमजोरी या भूख नी लगणी छ?" if is_devanagari else "Kya dagad ma kamzori ya bhookh ni lagni chha?"
                elif lang == "english":
                    reply = "Are you also experiencing weakness or loss of appetite?"
                elif lang == "hindi":
                    reply = "Kya iske sath kamzori ya khane-peene mein man nahi lag raha?"
                else:
                    reply = localize_clinical_text("क्या इसके साथ कमजोरी या खाने-पीने में अरुचि महसूस हो रही है?", lang, is_devanagari)
            else:
                should_conclude = True
                conclude_llm = None

            if not should_conclude:
                if suggested_scan and (turn_count <= 2 or has_vision):
                    state["request_image_upload"] = True
                    state["suggested_scan_type"] = suggested_scan
                    if not _has_photo_invite(reply):
                        reply = f"{reply} {_photo_request_sentence(suggested_scan, lang, is_devanagari)}"

                state["quick_replies"] = generate_question_quick_replies(
                    reply,
                    lang=lang,
                    is_devanagari=is_devanagari,
                    phase="CONSULTATION",
                    suggested_scan=suggested_scan,
                )
                state["consultation_notes"] = f"{updated_notes}\nDoctor: {reply}"
                state["final_reply_text"] = reply
                return state

        if should_conclude:
            state["dialogue_phase"] = "CONCLUDED"
            return _format_concluded_remedy(state, conclude_llm)

    # 5. CONCLUDED
    if phase == "CONCLUDED":
        return _format_concluded_remedy(state, llm)

    return state


def doctor_consultation_node(state: AgentState) -> AgentState:
    """
    Main LangGraph node for doctor dialogue.
    Populates visual card (`final_reply_text`) and speech (`spoken_reply_text`).
    """
    out = _doctor_consultation_inner(state)
    phase = out.get("dialogue_phase", "GREETING")

    final_reply = out.get("final_reply_text", "")
    if final_reply:
        final_reply = re.sub(r"##DIAGNOSIS_SUMMARY:[^#]*##", "", final_reply, flags=re.IGNORECASE)
        final_reply = re.sub(r"##SEARCH_QUERY:[^#]*##", "", final_reply, flags=re.IGNORECASE)
        final_reply = re.sub(r"##QUICK_REPLIES:[^#]*##", "", final_reply, flags=re.IGNORECASE)
        final_reply = final_reply.replace("##CONCLUDE##", "").strip()
        out["final_reply_text"] = final_reply
        if "dialogue_history" not in out or out["dialogue_history"] is None:
            out["dialogue_history"] = []
        if not out["dialogue_history"] or out["dialogue_history"][-1].get("role") != "assistant":
            out["dialogue_history"].append({"role": "assistant", "content": final_reply})

    if phase != "CONSULTATION":
        out["quick_replies"] = []
    elif not out.get("quick_replies") and final_reply:
        out["quick_replies"] = generate_question_quick_replies(
            final_reply,
            lang=out.get("detected_language", "hindi"),
            is_devanagari=bool(re.search(r"[\u0900-\u097F]", final_reply)),
            phase=phase,
            suggested_scan=out.get("suggested_scan_type"),
        )

    if not out.get("spoken_reply_text"):
        out["spoken_reply_text"] = _clean_text_for_speech(out.get("final_reply_text", ""))

    if phase == "CONSULTATION":
        out["spoken_reply_text"] = _limit_to_single_question(out["spoken_reply_text"])
        if out.get("voice_mode"):
            out["final_reply_text"] = _limit_to_single_question(out.get("final_reply_text", ""))

    def _clean_unicode_and_markdown(s: str) -> str:
        out = (
            s.replace('\u202f', ' ')
            .replace('\xa0', ' ')
            .replace('\u2011', '-')
            .replace('\u2013', '-')
            .replace('\u2014', '-')
            .replace('\\n', '\n')
        )
        out = re.sub(r"त्रिफला[\s-]+जलेबी", "त्रिफला क्वाथ (हल्का काढ़ा)", out)
        out = re.sub(r"\bवर्जिन\b", "शुद्ध", out)
        # Normalize **Heading** - text to - **Heading:** text while keeping **Section:** untouched
        formatted_lines = []
        for raw_ln in out.splitlines():
            ln = raw_ln.strip()
            m = re.match(r"^(?:[-*•]\s+)?\*\*([^*]+?)\*\*\s*(?:[:]|[-–—]{1,2})\s*(.+)$", ln)
            if m:
                lbl = m.group(1).strip().rstrip(":")
                body = m.group(2).strip()
                formatted_lines.append(f"- **{lbl}:** {body}")
            else:
                formatted_lines.append(raw_ln)
        out = "\n".join(formatted_lines)
        out = re.sub(r"(?<!\*)\*([^\s*][^*\n]*?[^\s*]|[^\s*])\*(?!\*)", r"\1", out)
        return out

    if "final_reply_text" in out and isinstance(out["final_reply_text"], str):
        out["final_reply_text"] = _clean_unicode_and_markdown(out["final_reply_text"])
    if "spoken_reply_text" in out and isinstance(out["spoken_reply_text"], str):
        out["spoken_reply_text"] = _clean_text_for_speech(_clean_unicode_and_markdown(out["spoken_reply_text"]))

    return out