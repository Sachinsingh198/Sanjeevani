"""
Sanjeevani Medical Vision & Clinical Knowledge MCP Server (Model Context Protocol).

Exposes structured clinical tools over:
  1. In-process async calls (`call_mcp_tool`) used directly by MedicalVisionService
  2. FastAPI Streamable/JSON-RPC HTTP endpoint (`POST /mcp`, `GET /mcp/tools`)
  3. Standard MCP stdio transport (`python -m app.mcp.medical_vision_mcp`) for IDE/agent clients

Tools:
  - lookup_medicine_rxnav: Resolve Indian brands/salts via NLM RxNav API
  - lookup_openfda_drug_label: Retrieve FDA indications, dosage cautions & warnings
  - check_ayurvedic_herb_drug_interactions: Evaluate herb-drug & patient comorbidity cautions
  - triage_skin_and_body_part: Map visual dermatological/body-part cues to PHC triage & differentials
  - classify_medical_image: End-to-end multimodal image classifier + MCP grounding
"""
import asyncio
import base64
import json
import re
import sys
from typing import Any, Dict, List, Optional
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.core.logger import logger

MCP_PROTOCOL_VERSION = "2024-11-05"
SERVER_INFO = {"name": "sanjeevani-medical-vision-mcp", "version": "1.0.0"}

# Common Indian pharmaceutical brand / shorthand -> generic salt mapping for accurate API resolution
INDIAN_BRAND_TO_GENERIC: Dict[str, Dict[str, Any]] = {
    "dolo": {"generic": "acetaminophen", "display": "Paracetamol (Acetaminophen)", "class": "Analgesic / Antipyretic"},
    "calpol": {"generic": "acetaminophen", "display": "Paracetamol (Acetaminophen)", "class": "Analgesic / Antipyretic"},
    "crocin": {"generic": "acetaminophen", "display": "Paracetamol (Acetaminophen)", "class": "Analgesic / Antipyretic"},
    "paracetamol": {"generic": "acetaminophen", "display": "Paracetamol (Acetaminophen)", "class": "Analgesic / Antipyretic"},
    "combiflam": {"generic": "ibuprofen", "display": "Ibuprofen + Paracetamol", "class": "NSAID Analgesic Combination"},
    "brufen": {"generic": "ibuprofen", "display": "Ibuprofen", "class": "NSAID Anti-inflammatory"},
    "voveran": {"generic": "diclofenac", "display": "Diclofenac", "class": "NSAID Pain Reliever"},
    "zerodol": {"generic": "aceclofenac", "display": "Aceclofenac", "class": "NSAID Anti-inflammatory"},
    "azithral": {"generic": "azithromycin", "display": "Azithromycin", "class": "Macrolide Antibiotic"},
    "azee": {"generic": "azithromycin", "display": "Azithromycin", "class": "Macrolide Antibiotic"},
    "augmentin": {"generic": "amoxicillin", "display": "Amoxicillin + Clavulanic Acid", "class": "Penicillin Antibiotic"},
    "mox": {"generic": "amoxicillin", "display": "Amoxicillin", "class": "Penicillin Antibiotic"},
    "moxikind": {"generic": "amoxicillin", "display": "Amoxicillin + Clavulanic Acid", "class": "Penicillin Antibiotic"},
    "pan-d": {"generic": "pantoprazole", "display": "Pantoprazole + Domperidone", "class": "Proton Pump Inhibitor (Acidity/GERD)"},
    "pan 40": {"generic": "pantoprazole", "display": "Pantoprazole", "class": "Proton Pump Inhibitor (PPI)"},
    "pantocid": {"generic": "pantoprazole", "display": "Pantoprazole", "class": "Proton Pump Inhibitor (PPI)"},
    "omez": {"generic": "omeprazole", "display": "Omeprazole", "class": "Proton Pump Inhibitor (PPI)"},
    "rantac": {"generic": "ranitidine", "display": "Ranitidine / Famotidine (H2 Blocker)", "class": "Acid Reducer"},
    "cetzine": {"generic": "cetirizine", "display": "Cetirizine", "class": "Antihistamine (Allergy)"},
    "okacet": {"generic": "cetirizine", "display": "Cetirizine", "class": "Antihistamine (Allergy)"},
    "montair": {"generic": "montelukast", "display": "Montelukast + Levocetirizine", "class": "Anti-allergic / Leukotriene Antagonist"},
    "allegra": {"generic": "fexofenadine", "display": "Fexofenadine", "class": "Non-sedating Antihistamine"},
    "sinarest": {"generic": "acetaminophen", "display": "Paracetamol + Phenylephrine + Chlorpheniramine", "class": "Decongestant / Cold Combination"},
    "metrogyl": {"generic": "metronidazole", "display": "Metronidazole", "class": "Nitroimidazole Antimicrobial"},
    "norflox": {"generic": "norfloxacin", "display": "Norfloxacin + Tinidazole", "class": "Fluoroquinolone Antimicrobial"},
    "ciplox": {"generic": "ciprofloxacin", "display": "Ciprofloxacin", "class": "Fluoroquinolone Antibiotic"},
    "glycomet": {"generic": "metformin", "display": "Metformin", "class": "Biguanide Antidiabetic"},
    "telma": {"generic": "telmisartan", "display": "Telmisartan", "class": "ARB Antihypertensive"},
    "amlopress": {"generic": "amlodipine", "display": "Amlodipine", "class": "Calcium Channel Blocker (BP)"},
    "ecosprin": {"generic": "aspirin", "display": "Aspirin (Acetylsalicylic Acid)", "class": "Antiplatelet / NSAID"},
    "candid": {"generic": "clotrimazole", "display": "Clotrimazole", "class": "Topical Antifungal"},
    "fourderm": {"generic": "clobetasol", "display": "Steroid + Antifungal + Antibacterial Cream", "class": "Combination Topical Steroid (Caution on Ringworm)"},
    "panderm": {"generic": "clobetasol", "display": "Steroid + Antifungal + Antibacterial Cream", "class": "Combination Topical Steroid (Caution on Ringworm)"},
    "betnovate": {"generic": "betamethasone", "display": "Betamethasone", "class": "Topical Corticosteroid"},
    "shelcal": {"generic": "calcium", "display": "Calcium + Vitamin D3", "class": "Mineral Supplement"},
    "becosules": {"generic": "vitamin b", "display": "Vitamin B-Complex + Vitamin C", "class": "Multivitamin Supplement"},
    "ors": {"generic": "sodium chloride", "display": "Oral Rehydration Salts (WHO ORS)", "class": "Electrolyte Rehydration"},
}

def _normalize_mcp_lang(language_hint: Optional[str]) -> str:
    raw = str(language_hint or "en").strip().lower()
    if raw in ("hi", "hindi", "devanagari"):
        return "hi"
    if raw in ("hinglish", "hi-en", "roman"):
        return "hinglish"
    if raw in ("garhwali", "garh", "pahadi"):
        return "garhwali"
    return "en"


def _pick_lang(
    lang: str,
    *,
    en: str,
    hi: str,
    hinglish: Optional[str] = None,
    garhwali: Optional[str] = None,
) -> str:
    code = _normalize_mcp_lang(lang)
    if code == "hi":
        return hi
    if code == "hinglish":
        return hinglish or hi
    if code == "garhwali":
        return garhwali or hi
    return en


MCP_TOOL_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "name": "lookup_medicine_rxnav",
        "description": "Resolve medicine strip/prescription brand or active salt names to generic ingredients and RxCUI using NIH RxNav.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "drug_name": {"type": "string", "description": "Medicine brand or generic salt string extracted from image"}
            },
            "required": ["drug_name"],
        },
    },
    {
        "name": "lookup_openfda_drug_label",
        "description": "Fetch verified indications, dosage warnings, and contraindications from openFDA Drug Label API.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "drug_name": {"type": "string", "description": "Generic or brand drug name"}
            },
            "required": ["drug_name"],
        },
    },
    {
        "name": "check_ayurvedic_herb_drug_interactions",
        "description": "Check herb-drug interactions, spacing requirements with Ayurvedic kadhas, and patient comorbidity cautions.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "drug_names": {"type": "array", "items": {"type": "string"}},
                "known_conditions": {"type": "array", "items": {"type": "string"}},
                "pregnancy": {"type": "boolean"},
                "language_hint": {"type": "string", "enum": ["en", "hi", "hinglish", "garhwali"], "default": "en"},
            },
            "required": ["drug_names"],
        },
    },
    {
        "name": "triage_skin_and_body_part",
        "description": "Map visible skin or body-part findings + CV erythema telemetry to PHC triage tier, differentials, first-aid, and Ayurvedic topical care.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "visual_condition": {"type": "string"},
                "body_part": {"type": "string"},
                "erythema_index": {"type": "number"},
                "lesion_pct": {"type": "number"},
                "red_flag_indicators": {"type": "array", "items": {"type": "string"}},
                "language_hint": {"type": "string", "enum": ["en", "hi", "hinglish", "garhwali"], "default": "en"},
            },
            "required": ["visual_condition"],
        },
    },
    {
        "name": "classify_medical_image",
        "description": "Classify an uploaded image of skin, body part, injury, or medicinal strip/prescription into structured clinical findings.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "image_base64": {"type": "string", "description": "Base64 encoded JPEG/PNG image"},
                "scan_type": {"type": "string", "enum": ["auto", "prescription_medicine", "symptom_skin", "body_part_injury"]},
                "user_question": {"type": "string"},
                "language": {"type": "string", "default": "en"},
            },
            "required": ["image_base64"],
        },
    },
]


def _normalize_indian_drug_query(raw_name: str) -> Dict[str, Any]:
    cleaned = re.sub(r"[^a-zA-Z0-9\s\-]", " ", str(raw_name or "")).strip().lower()
    for token_key, info in INDIAN_BRAND_TO_GENERIC.items():
        if re.search(rf"\b{re.escape(token_key)}\b", cleaned):
            return {
                "matched_brand_key": token_key,
                "query_term": info["generic"],
                "display_name": info["display"],
                "therapeutic_class": info["class"],
            }
    # Strip dosage numbers like 500mg, IP, tab, cap
    stripped = re.sub(r"\b(\d+\s*(mg|mcg|ml|gm|g|iu)|ip|bp|usp|tablet|tablets|tab|capsule|cap|syrup|gel|cream|ointment)\b", "", cleaned).strip()
    words = [w for w in stripped.split() if len(w) >= 3]
    query_term = " ".join(words[:2]) if words else cleaned
    return {
        "matched_brand_key": None,
        "query_term": query_term or raw_name.strip(),
        "display_name": raw_name.strip(),
        "therapeutic_class": None,
    }


async def tool_lookup_medicine_rxnav(drug_name: str) -> Dict[str, Any]:
    norm = _normalize_indian_drug_query(drug_name)
    query = (norm["query_term"] or "").strip()
    result: Dict[str, Any] = {
        "input": drug_name,
        "normalized_generic": norm["display_name"],
        "therapeutic_class": norm["therapeutic_class"],
        "rxcui": None,
        "rxnorm_names": [],
        "source": "NLM RxNav" if query else "Indian Formularies Map",
    }
    if not query or len(query) < 3:
        return result

    try:
        async with httpx.AsyncClient(timeout=4.5) as client:
            resp = await client.get(
                f"https://rxnav.nlm.nih.gov/REST/approximateTerm.json?term={quote(query)}&maxEntries=3"
            )
            if resp.status_code == 200:
                candidates = (resp.json().get("approximateGroup") or {}).get("candidate") or []
                rxcuis = []
                names = []
                for c in candidates[:3]:
                    if c.get("rxcui") and c["rxcui"] not in rxcuis:
                        rxcuis.append(c["rxcui"])
                    if c.get("name") and c["name"] not in names:
                        names.append(c["name"])
                if rxcuis:
                    result["rxcui"] = rxcuis[0]
                    result["rxnorm_names"] = names
    except Exception as exc:
        logger.debug(f"[MCP RxNav] Lookup note for '{query}': {exc}")

    return result


async def tool_lookup_openfda_drug_label(drug_name: str) -> Dict[str, Any]:
    norm = _normalize_indian_drug_query(drug_name)
    query = re.sub(r"[^a-zA-Z0-9\s]", "", norm["query_term"] or "").strip()
    if not query or len(query) < 3:
        return {"found": False, "query": drug_name}

    search_expr = f'openfda.generic_name:"{query}"+openfda.brand_name:"{query}"'
    try:
        async with httpx.AsyncClient(timeout=4.5) as client:
            resp = await client.get(
                f"https://api.fda.gov/drug/label.json?search={quote(search_expr)}&limit=1"
            )
            if resp.status_code == 200:
                results = resp.json().get("results") or []
                if results:
                    row = results[0]
                    openfda = row.get("openfda") or {}
                    def _snip(field_name: str, limit: int = 280) -> Optional[str]:
                        val = row.get(field_name)
                        if isinstance(val, list) and val:
                            txt = re.sub(r"\s+", " ", str(val[0])).strip()
                            return txt[:limit] + ("..." if len(txt) > limit else "")
                        return None

                    return {
                        "found": True,
                        "generic_names": openfda.get("generic_name", [])[:3],
                        "brand_names": openfda.get("brand_name", [])[:3],
                        "pharm_class": openfda.get("pharm_class_epc", [])[:2],
                        "indications": _snip("indications_and_usage", 260),
                        "warnings": _snip("warnings", 260) or _snip("warnings_and_cautions", 260),
                        "dosage_note": _snip("dosage_and_administration", 240),
                        "source": "openFDA Drug Label",
                    }
    except Exception as exc:
        logger.debug(f"[MCP openFDA] Lookup note for '{query}': {exc}")

    return {"found": False, "query": query, "normalized": norm["display_name"]}


def tool_check_ayurvedic_herb_drug_interactions(
    drug_names: List[str],
    known_conditions: Optional[List[str]] = None,
    pregnancy: Optional[bool] = None,
    language_hint: str = "en",
) -> Dict[str, Any]:
    lang = _normalize_mcp_lang(language_hint)
    joined = " ".join(str(d or "").lower() for d in (drug_names or []))
    conds = " ".join(str(c or "").lower() for c in (known_conditions or []))

    advisories: List[str] = []
    warnings: List[str] = []

    if any(k in joined for k in ("ibuprofen", "diclofenac", "aceclofenac", "combiflam", "naproxen", "aspirin", "nsaid")):
        advisories.append(_pick_lang(
            lang,
            en="NSAIDs: Avoid empty stomach and limit concentrated Ginger/Garlic/Turmeric supplements to prevent acidity or bleeding risk; keep 2 hours separation from Ayurvedic kadhas.",
            hi="दर्द निवारक (NSAID): खाली पेट न लें और अदरक/लहसुन/हल्दी के गाढ़े अर्क एक साथ लेने से एसिडिटी का जोखिम बढ़ता है; आयुर्वेदिक काढ़े से 2 घंटे का अंतर रखें।",
            hinglish="Painkiller (NSAID): Khali pet na lein aur adrak/lahsun/haldi ke heavy kadhe saath lene se acidity badh sakti hai; Ayurvedic kadhe se 2 ghante ka gap rakhein.",
            garhwali="पीड़ा की दवाई (NSAID): खाली पेट नि खाण और अदरक/लहसुन/हल्दी का गाढ़ा काढ़ा से 2 घंटा अलग रखण।",
        ))
        if any(k in conds for k in ("ulcer", "gastritis", "kidney", "renal", "asthma")):
            warnings.append(_pick_lang(
                lang,
                en="Patient condition alert: NSAID painkillers require doctor review if history of stomach ulcer, kidney disease, or asthma.",
                hi="स्वास्थ्य सावधानी: पेट के अल्सर, किडनी की समस्या या दमा (अस्थमा) होने पर दर्द निवारक दवा डॉक्टर की सलाह के बिना न लें।",
                hinglish="Health Alert: Pet ke ulcer, kidney ya asthma hone par painkiller doctor se pooch kar hi lein.",
                garhwali="सावधानी: पेट मा अल्सर, किडनी या दमा हो त डॉक्टर से पूछी ही दवाई ल्येण।",
            ))
        if pregnancy:
            warnings.append(_pick_lang(
                lang,
                en="Pregnancy alert: Avoid NSAID painkillers during pregnancy unless specifically prescribed by a doctor.",
                hi="गर्भावस्था सावधानी: गर्भावस्था में बिना स्त्री रोग विशेषज्ञ की सलाह के दर्द निवारक दवा न लें।",
                hinglish="Pregnancy Alert: Pregnancy me bina doctor ki salah ke painkiller na lein.",
                garhwali="गर्भावस्था सावधानी: गर्भवती ब्वे-बौडी बिना डॉक्टर की सलाह से दर्द की गोली नि खायी।",
            ))

    if any(k in joined for k in ("metformin", "glycomet", "glimepiride", "gliclazide", "insulin", "diabetes")):
        advisories.append(_pick_lang(
            lang,
            en="Antidiabetic + Herbs: Bitter gourd (Karela), Methi, or Gudmar taken close to diabetes tablets can lower blood sugar excessively—monitor glucose and space doses.",
            hi="शुगर की दवा + जड़ी-बूटी: मधुमेह की गोली के साथ करेला, मेथी या गुड़मार लेने से शुगर बहुत कम हो सकती है—समय में अंतर रखें और शुगर जांचते रहें।",
            hinglish="Sugar ki dawai + Herbs: Diabetes ki goli ke sath karela, methi ya gudmar lene se sugar zyada low ho sakti hai—dose me gap rakhein.",
            garhwali="शुगर की दवाई + जड़ी-बूटी: शुगर की गोली दगड़ी करेला-मेथी साथ नि खाण, समय को अंतर रखण।",
        ))

    if any(k in joined for k in ("telmisartan", "amlodipine", "losartan", "atenolol", "telma")) or re.search(r"\bbp\b", joined):
        advisories.append(_pick_lang(
            lang,
            en="BP Medicine + Herbs: Avoid excessive Mulethi (Licorice) with blood-pressure medicines as it can counteract BP control; maintain a 2-hour gap from herbal formulations.",
            hi="बीपी की दवा + जड़ी-बूटी: ब्लड प्रेशर की दवा के साथ अधिक मुलेठी न लें क्योंकि यह बीपी नियंत्रण को प्रभावित कर सकती है; काढ़े से 2 घंटे का अंतर रखें।",
            hinglish="BP Dawai + Herbs: BP ki goli ke sath zyada mulethi na lein; Ayurvedic kadhe se 2 ghante ka gap rakhein.",
            garhwali="बीपी की दवाई: ब्लड प्रेशर की गोली दगड़ी ज्यादा मुलेठी नि खाण और काढ़ा से 2 घंटा अलग रखण।",
        ))

    if any(k in joined for k in ("amoxicillin", "azithromycin", "ciprofloxacin", "norfloxacin", "metronidazole", "augmentin", "antibiotic")):
        advisories.append(_pick_lang(
            lang,
            en="Antibiotic Timing: Complete the full prescribed antibiotic course. Take with plain water and separate from Iron/Calcium supplements (e.g. Punarnava Mandur) or thick kadhas by 2 hours.",
            hi="एंटीबायोटिक समय: डॉक्टर द्वारा बताया पूरा कोर्स समय पर लें। सादे पानी से लें और आयरन/कैल्शियम या गाढ़े काढ़े से 2 घंटे का अंतर रखें।",
            hinglish="Antibiotic Timing: Doctor ka poora course complete karein. Saade paani se lein aur iron/calcium ya kadhe se 2 ghante alag rakhein.",
            garhwali="एंटीबायोटिक: पूरा कोर्स टाइम से खाण और काढ़ा या आयरन गोली से 2 घंटा अलग रखण।",
        ))
        if pregnancy and any(k in joined for k in ("ciprofloxacin", "norfloxacin", "metronidazole")):
            warnings.append(_pick_lang(
                lang,
                en="Pregnancy alert: Certain antimicrobials require strict obstetric doctor confirmation before use.",
                hi="गर्भावस्था सावधानी: गर्भावस्था में कुछ एंटीबायोटिक दवाएं बिना डॉक्टर की पक्की सलाह के न लें।",
                hinglish="Pregnancy Alert: Pregnancy me yeh antibiotic doctor ki salah ke bina na lein.",
                garhwali="गर्भावस्था सावधानी: इनी दवा गर्भावस्था मा डॉक्टर से पूछी ही ल्येण।",
            ))

    if any(k in joined for k in ("paracetamol", "acetaminophen", "dolo", "calpol", "crocin")):
        advisories.append(_pick_lang(
            lang,
            en="Paracetamol: Do not exceed 4,000 mg/day (typically max 3-4 doses for adults) and avoid combining multiple cold/pain strips containing hidden Paracetamol. Safe with mild lukewarm Tulsi tea spaced 1 hour apart.",
            hi="पैरासिटामोल: वयस्कों में दिनभर में 3–4 खुराक से अधिक न लें और जुकाम/दर्द की दूसरी गोलियों के साथ दोहराव से बचें। गुनगुनी तुलसी चाय से 1 घंटे का अंतर रखें।",
            hinglish="Paracetamol: Din me maximum dose cross na karein aur ek sath doosri cold/pain tablet milakar double dose na lein. Tulsi chai se 1 ghante ka gap rakhein.",
            garhwali="पैरासिटामोल: दिन मा ज्यादा खुराक नि खाण और तुलसी चाय से 1 घंटा को अंतर रखण।",
        ))
        if any(k in conds for k in ("liver", "hepatitis", "jaundice")):
            warnings.append(_pick_lang(
                lang,
                en="Liver caution: Consult a physician before taking Paracetamol if there is liver disease or jaundice.",
                hi="लिवर सावधानी: पीलिया या लिवर की समस्या होने पर पैरासिटामोल लेने से पहले डॉक्टर से सलाह लें।",
                hinglish="Liver Alert: Piliya (jaundice) ya liver problem me Paracetamol doctor se pooch kar lein.",
                garhwali="लिवर सावधानी: पीलिया या लिवर की तकलीफ मा डॉक्टर से पूछी ही दवाई ल्येण।",
            ))

    if any(k in joined for k in ("clobetasol", "betamethasone", "fourderm", "panderm", "steroid", "betnovate")):
        warnings.append(_pick_lang(
            lang,
            en="Topical Steroid Warning: Do NOT apply steroid-combination creams (e.g. Fourderm/Betnovate) onto circular fungal ringworm (Dadru) rashes—it temporarily hides redness while spreading the fungus deeper.",
            hi="स्टेरॉयड क्रीम चेतावनी: दाद या गोल फंगल चकत्तों पर स्टेरॉयड मिश्रित क्रीम (जैसे फोरडर्म/बेटनोवेट) न लगाएं—यह ऊपर से लालिमा दबाकर अंदर संक्रमण फैला सकती है।",
            hinglish="Steroid Cream Warning: Daad ya gol fungal rash par steroid cream (jaise Fourderm/Betnovate) bilkul na lagayein—isse fungal infection andar badh sakta hai.",
            garhwali="स्टेरॉयड क्रीम चेतावनी: दाद मा बेटनोवेट/फोरडर्म क्रीम नि लगाण, ये से दाद भितर से बढ़ी सकदु।",
        ))

    if not advisories:
        advisories.append(_pick_lang(
            lang,
            en="Maintain at least a 1–2 hour interval between modern allopathic medicines and concentrated Ayurvedic kadhas/churnas to avoid altered absorption.",
            hi="एलोपैथिक दवा और गाढ़े आयुर्वेदिक काढ़े या चूर्ण के बीच कम से कम 1–2 घंटे का अंतर रखें ताकि दवा का असर सही रहे।",
            hinglish="Allopathic dawai aur Ayurvedic kadhe ya churna ke beech kam se kam 1-2 ghante ka gap rakhein.",
            garhwali="अंग्रेजी दवाई और आयुर्वेदिक काढ़ा का बीच कम से कम 1-2 घंटा को अंतर रखण।",
        ))

    return {
        "herb_drug_advisory": " ".join(advisories),
        "safety_warnings": warnings,
        "checked_drugs": drug_names[:6],
    }


def _is_minor_or_superficial_cut_text(text: str) -> bool:
    minor_cues = (
        "small cut", "minor cut", "superficial cut", "superficial laceration", "shallow cut",
        "tiny cut", "paper cut", "finger cut", "minor wound", "small wound", "minor abrasion",
        "abrasion", "scrape", "scratch", "mild bleeding", "slight bleeding", "minimal bleeding",
        "little blood", "localized blood", "small amount of blood", "light bleeding",
        "minor bleeding", "controlled bleeding", "oozing", "small laceration",
        "छोटा कट", "छोटी कट", "मामूली कट", "हल्का कट", "सतही कट", "खरोंच", "हल्का खून", "थोड़ा खून",
        "chhota cut", "chota cut", "halka cut", "thoda khoon", "ungli kat",
    )
    return any(k in text for k in minor_cues)


def _has_severe_hemorrhage_or_red_cue(text: str) -> bool:
    severe_cues = (
        "anaphylaxis", "lip swelling", "face swelling", "throat swelling",
        "severe burn", "third degree", "fracture", "deformity",
        "arterial", "spurting", "pulsatile", "gushing",
        "heavy bleeding", "profuse bleeding", "uncontrolled bleeding", "severe bleeding",
        "continuous heavy bleeding", "won't stop bleeding", "exposed bone", "exposed tendon",
        "tendon visible", "deep gaping", "gaping wound", "amputation",
        "तेज खून", "बहुत ज्यादा खून", "खून रुक नहीं", "हड्डी दिख", "गंभीर जलन", "सांस फूल",
    )
    if any(k in text for k in severe_cues):
        return True
    if any(k in text for k in ("deep cut", "deep laceration", "deep wound", "गहरा कट", "गहरा घाव")):
        if not _is_minor_or_superficial_cut_text(text):
            return True
    return False


def tool_triage_skin_and_body_part(
    visual_condition: str,
    body_part: str = "skin",
    erythema_index: Optional[float] = None,
    lesion_pct: Optional[float] = None,
    red_flag_indicators: Optional[List[str]] = None,
    language_hint: str = "en",
) -> Dict[str, Any]:
    lang = _normalize_mcp_lang(language_hint)
    # Ignore conditional/precautionary "if..." or negated safety notes so mild injuries aren't auto-escalated to Red
    filtered_flags = [
        str(f).strip()
        for f in (red_flag_indicators or [])
        if str(f).strip()
        and not any(c in str(f).lower() for c in ("if ", "unless ", "in case ", "should ", "यदि", "अगर", "agar", "jab "))
        and not any(neg in str(f).lower() for neg in ("no active", "no heavy", "no spurting", "no severe", "not deep", "without ", "नहीं", "nahi"))
    ]
    primary_text = f"{visual_condition} {body_part}".lower()
    text = f"{primary_text} {' '.join(filtered_flags)}".lower()

    tier = "Green"
    differentials: List[str] = []
    ayurvedic_care = _pick_lang(
        lang,
        en="Keep the area clean, dry, and breathable; pure neem-water wash or aloe vera and pure coconut oil can soothe mild skin irritation.",
        hi="प्रभावित हिस्से को साफ, सूखा और हवादार रखें; हल्की जलन शांत करने के लिए साफ नीम के पानी से धोना, एलोवेरा या शुद्ध नारियल तेल मददगार हो सकता है।",
        hinglish="Area ko saaf, dry aur khula rakhein; halki jalan shant karne ke liye neem ka paani, aloe vera ya shuddh nariyal tel laga sakte hain.",
        garhwali="जगा थैं साफ और सूखो रखण; नीम को पाणि या एलोवेरा और शुद्ध नारियल तेल से आराम मिलदु।",
    )

    has_cut_cue = bool(
        re.search(r"\b(?:cut|cuts|laceration|wound|abrasion|scrape|scratch|incision|kat)\b", text)
    ) or any(k in text for k in ("कट", "घाव", "खरोंच"))
    is_minor_cut = _is_minor_or_superficial_cut_text(text)

    if _has_severe_hemorrhage_or_red_cue(text):
        tier = "Red"
        if "burn" in text or "जलन" in text:
            differentials = [
                _pick_lang(
                    lang,
                    en="Severe Thermal/Chemical Burn — seek urgent emergency care after initial clean water cooling",
                    hi="गंभीर जलन (Burn) — साफ पानी से ठंडा करने के तुरंत बाद आपातकालीन चिकित्सा सहायता लें",
                    hinglish="Gambhir burn — saaf thande paani se thanda karke turant emergency hospital jayein",
                    garhwali="गंभीर जलन — साफ पाणि से ठंडो करी झटपट अस्पताल जाणा।",
                )
            ]
            ayurvedic_care = _pick_lang(
                lang,
                en="Cool under clean running water only if intact; do not apply butter, toothpaste, or herbs to severe open burns.",
                hi="केवल साफ बहते पानी से ठंडा करें; गंभीर जले हिस्से पर मक्खन, टूथपेस्ट या कोई लेप न लगाएं।",
                hinglish="Sirf saaf behte paani se thanda karein; gambhir burn par butter, toothpaste ya koi lep na lagayein.",
                garhwali="सिर्फ साफ पाणि से ठंडो करन; जल्या भाग मा मक्खन या टूथपेस्ट बिलकुल नि लगाण।",
            )
        elif "fracture" in text or "deformity" in text or "हड्डी" in text:
            differentials = [
                _pick_lang(
                    lang,
                    en="Suspected Bone Fracture / Joint Dislocation (immobilize immediately)",
                    hi="संभावित हड्डी फ्रैक्चर या जोड़ खिसकना — तुरंत हिलना-डुलना बंद कर अस्पताल जाएं",
                    hinglish="Haddi fracture ya joint khisakne ki aashanka — hisse ko sthir rakhkar turant hospital jayein",
                    garhwali="हड्डी टूटण या जोड़ खिसकण को शक — हिलाण नि और झटपट एक्स-रे करौण।",
                )
            ]
            ayurvedic_care = _pick_lang(
                lang,
                en="Immobilize limb cleanly and transport to hospital/PHC for X-ray; do not massage a deformed joint.",
                hi="अंग को सहारा देकर स्थिर रखें और एक्स-रे के लिए अस्पताल ले जाएं; सूजे या टेढ़े जोड़ की मालिश न करें।",
                hinglish="Hisse ko sahara dekar sthir rakhein aur X-ray ke liye PHC/hospital jayein; malish bilkul na karein.",
                garhwali="हाथ-खुटु थैं सहारा दी स्थिर रखण और अस्पताल ले जाणा; मालिश नि करन।",
            )
        elif has_cut_cue:
            differentials = [
                _pick_lang(
                    lang,
                    en="Deep Laceration / Heavy Active Bleeding — apply firm sterile pressure and seek urgent 108/PHC care",
                    hi="गहरा कट या तेज रक्तस्राव — साफ कपड़े से सीधा दबाव डालकर तुरंत नजदीकी स्वास्थ्य केंद्र या 108 सहायता लें",
                    hinglish="Gehra cut ya tez khoon behna — saaf kapde se seedha dabav dekar turant 108 ya PHC madad lein",
                    garhwali="गहरो कट और तेज खून — साफ कपड़ा से दबाई झटपट 108 या अस्पताल जाणा।",
                )
            ]
            ayurvedic_care = _pick_lang(
                lang,
                en="Do not pack dry powders into a heavily bleeding deep wound; hold firm direct pressure with clean sterile gauze and get urgent stitching assessment.",
                hi="गहरे या तेज बहते घाव में कोई सूखा चूर्ण या हल्दी न भरें; साफ पट्टी से लगातार दबाव बनाकर तुरंत डॉक्टर को दिखाएं।",
                hinglish="Gehre ya tez khoon wale ghav me koi powder ya haldi na bharein; saaf kapde se pressure dekar turant doctor ko dikhayein.",
                garhwali="गहरा घाव मा चूर्ण या हल्दी नि भरन; साफ पट्टी से दबाई झटपट डॉक्टर दिखौण।",
            )
        else:
            differentials = [
                _pick_lang(
                    lang,
                    en="Acute Angioedema / Anaphylaxis Risk or Severe Injury — call 108 / PHC urgently",
                    hi="तीव्र एलर्जिक सूजन या गंभीर स्थिति — तुरंत 108 या नजदीकी स्वास्थ्य केंद्र से संपर्क करें",
                    hinglish="Tez allergic sujan ya gambhir sthiti — turant 108 ya PHC se sampark karein",
                    garhwali="तीव्र सूजन या गंभीर चोट — झटपट 108 या नजदीकी अस्पताल जाणा।",
                )
            ]
    elif has_cut_cue:
        infection_or_closure_cues = (
            "pus", "purulent", "cellulitis", "abscess", "red streak", "warmth",
            "rusted", "rust", "soil", "dirty", "animal bite", "needs stitches",
            "gaping", "deep ", "मवाद", "सूजन", "टांके", "जंग", "गंदा",
        )
        needs_clinic = any(k in text for k in infection_or_closure_cues) or (
            erythema_index is not None and erythema_index > 0.42 and not is_minor_cut
        )
        if needs_clinic:
            tier = "Amber"
            differentials = [
                _pick_lang(
                    lang,
                    en="Skin Cut / Laceration Requiring Clinic Check (Dressing / Tetanus Check)",
                    hi="त्वचा पर कट / घाव (पट्टी व टिटनेस जांच हेतु क्लिनिक परामर्श उपयोगी)",
                    hinglish="Skin cut / ghav (saaf dressing aur tetanus check ke liye clinic dikhana uchit hai)",
                    garhwali="हाथ-पैर मा कट / घाव — पट्टी और टिटनेस सूई खातिर डॉक्टर दिखौण।",
                )
            ]
        else:
            tier = "Green"
            differentials = [
                _pick_lang(
                    lang,
                    en="Minor Superficial Cut / Abrasion (Localized Mild Bleeding)",
                    hi="मामूली सतही कट / खरोंच (हल्का स्थानीय रक्तस्राव)",
                    hinglish="Chhota satahi cut ya kharonch (halka sthaniya khoon)",
                    garhwali="छोटु सतही कट / खरोंच (हल्को खून)",
                ),
                _pick_lang(
                    lang,
                    en="Clean First-Aid Managed Minor Skin Break",
                    hi="सामान्य प्राथमिक देखभाल से ठीक होने योग्य छोटा कट",
                    hinglish="Ghar par saaf-safai aur patti se theek hone wala chhota cut",
                    garhwali="घर मा साफ-सफाई और पट्टी से ठीक हुण वालो छोटु कट",
                ),
            ]
        ayurvedic_care = _pick_lang(
            lang,
            en="Wash gently under clean cool running water with mild soap, press gently with clean gauze/cloth for 3-5 minutes until oozing stops, and cover with a clean bandage. Do not pack raw powders inside an open cut.",
            hi="साफ ठंडे पानी और हल्के साबुन से धीरे से धोएं, साफ कपड़े या रुई से 3-5 मिनट हल्का दबाव देकर खून रोकें और साफ पट्टी बांधें। खुले कट के अंदर कच्ची हल्दी या चूर्ण न भरें; घाव भरने पर आसपास नीम पानी या शुद्ध नारियल तेल लगा सकते हैं।",
            hinglish="Saaf thande paani aur halke sabun se dho lein, saaf kapde/gauze se 3-5 minute halka dabav dekar khoon rokein aur patti lagayein. Khule cut ke andar kachchi haldi/powder na bharein.",
            garhwali="साफ ठंडा पाणि से धोई साफ कपड़ा से 3-5 मिनट हल्को दबाई खून रोकण और पट्टी लगौण। खुला घाव भितर हल्दी या चूर्ण नि भरन।",
        )
    elif "burn" in text or "जलन" in text or "जला" in text:
        tier = "Amber"
        differentials = [
            _pick_lang(
                lang,
                en="Superficial / Partial-Thickness Burn — cool under running tap water for 15–20 min; do not apply toothpaste or ice",
                hi="सतही जलन (Burn) — 15–20 मिनट साफ बहते पानी से ठंडा करें; टूथपेस्ट या बर्फ न लगाएं",
                hinglish="Halka burn — 15-20 minute saaf paani se thanda karein; toothpaste ya barf na lagayein",
                garhwali="हल्की जलन — 15-20 मिनट साफ पाणि से ठंडो करन; टूथपेस्ट नि लगाण।",
            )
        ]
        ayurvedic_care = _pick_lang(
            lang,
            en="After cooling thoroughly with clean water, sterile medical dressing is primary; mild pure Kumari (Aloe vera) pulp only for superficial unbroken redness.",
            hi="साफ पानी से ठंडा करने के बाद साफ पट्टी रखें; बिना फफोले वाली हल्की लालिमा पर केवल शुद्ध एलोवेरा जेल लगा सकते हैं।",
            hinglish="Saaf paani se thanda karne ke baad saaf patti rakhein; bina phaphole wali lalima par shuddh aloe vera laga sakte hain.",
            garhwali="साफ पाणि से ठंडो करी बिना फफोला की लालिमा मा एलोवेरा लगा सकदा।",
        )
    elif any(k in text for k in ("sprain", "contusion", "swollen ankle", "swollen joint", "ankle", "wrist", "twist", "trauma", "bruise", "मोच", "नील", "सूजन")):
        tier = "Amber"
        differentials = [
            _pick_lang(
                lang,
                en="Soft-Tissue Sprain / Contusion",
                hi="मांसपेशी में मोच / अंदरूनी नील (Bruise / Sprain)",
                hinglish="Moch ya andarooni neel (Soft-tissue sprain / contusion)",
                garhwali="मोच या भितरी नील",
            ),
            _pick_lang(
                lang,
                en="Possible Hairline Fracture (needs X-ray if unable to bear weight)",
                hi="हड्डी में हल्की दरार की संभावना (यदि वजन या दबाव सहन न हो तो एक्स-रे कराएं)",
                hinglish="Agar dard tez ho ya chalna mushkil ho to X-ray karayein",
                garhwali="अगर जोर नि दे सकदा त एक्स-रे करौण जरूरी",
            ),
        ]
        ayurvedic_care = _pick_lang(
            lang,
            en="RICE protocol first (Rest, Ice wrapped in cloth, Compression, Elevation); gentle Mahanarayana oil only if no open wound or suspected fracture.",
            hi="पहले आराम, कपड़े में लिपटी बर्फ की सिकाई और हिस्से को ऊंचा रखें; यदि कोई खुला घाव या फ्रैक्चर न हो तो हल्का गुनगुना तेल आराम दे सकता है।",
            hinglish="Pehle aaram, kapde me barf ki sikai aur hisse ko uncha rakhein; khula ghav na ho to halka tel laga sakte hain.",
            garhwali="पैली आराम और कपड़ा मा बर्फ से सिकाई करन; खुलो घाव नि हो त हल्को तेल लगौण।",
        )
    elif any(k in text for k in ("blister large", "pus", "cellulitis", "abscess", "necrosis", "vesicle cluster", "shingles", "herpes zoster", "फफोला", "मवाद")):
        tier = "Amber"
        differentials = [
            _pick_lang(
                lang,
                en="Acute Cellulitis / Secondary Bacterial Infection",
                hi="त्वचा में संक्रमण या मवादयुक्त फुंसी (Bacterial Skin Infection)",
                hinglish="Skin infection ya mawad wali phode-phunsi",
                garhwali="खाल मा इन्फेक्शन या मवाद",
            ),
            _pick_lang(
                lang,
                en="Herpes Zoster (if painful dermatomal blisters)",
                hi="दादनुमा दर्दनाक छाले (Herpes Zoster की जांच हेतु डॉक्टर को दिखाएं)",
                hinglish="Dard wale chhale (Doctor ko dikhakar confirm karayein)",
                garhwali="दर्द वाला छाला — डॉक्टर दिखौण",
            ),
        ]
    elif any(k in text for k in ("ringworm", "tinea", "annular", "circular", "dadru", "fungal", "दाद", "फंगल")):
        tier = "Amber" if (erythema_index and erythema_index > 0.24) else "Green"
        differentials = [
            _pick_lang(
                lang,
                en="Tinea Corporis / Ringworm (Dadru)",
                hi="दाद / फंगल संक्रमण (टिनिया / दद्रु)",
                hinglish="Daad / Fungal infection (Ringworm / Dadru)",
                garhwali="दाद / फंगल इन्फेक्शन",
            ),
            _pick_lang(
                lang,
                en="Nummular Eczema",
                hi="गोल चकत्तेदार एक्जिमा (Nummular Eczema)",
                hinglish="Gol chakattedar eczema",
                garhwali="गोल चकत्तों वालो एक्जिमा",
            ),
        ]
        ayurvedic_care = _pick_lang(
            lang,
            en="Wash gently with lukewarm Neem-leaf decoction and pat completely dry; keep clothes/towels separate and dry. Avoid topical steroid creams.",
            hi="गुनगुने नीम के पानी से धोकर पूरी तरह सुखाएं; तौलिया और कपड़े अलग व सूखे रखें। बिना डॉक्टर के स्टेरॉयड क्रीम न लगाएं।",
            hinglish="Gungune neem ke paani se dhokar achhe se sukhayein; towel aur kapde alag rakhein. Steroid cream bilkul na lagayein.",
            garhwali="निवाया नीम पाणि से धोई सुखाण; तौलिया-कपड़ा अलग रखण और स्टेरॉयड क्रीम नि लगाण।",
        )
    elif any(k in text for k in ("eczema", "dermatitis", "dry", "scaly", "vicharchika", "allergic", "contact", "खुजली", "एलर्जी", "रूखा")):
        tier = "Amber" if (erythema_index and erythema_index > 0.25) else "Green"
        differentials = [
            _pick_lang(
                lang,
                en="Contact / Allergic Dermatitis",
                hi="एलर्जी या संपर्क जनित त्वचा शोथ (Allergic Dermatitis)",
                hinglish="Allergic ya contact skin rash",
                garhwali="एलर्जी से खाल मा खुजली या लालिमा",
            ),
            _pick_lang(
                lang,
                en="Eczema (Vicharchika)",
                hi="एक्जिमा / सूखी खुजली (विचर्चिका)",
                hinglish="Eczema / sookhi khujli",
                garhwali="एक्जिमा / सूखी खुजली",
            ),
        ]
        ayurvedic_care = _pick_lang(
            lang,
            en="Apply pure cold-pressed coconut oil (Narikela Taila) or Shatadhauta Ghrita to lock in moisture; avoid harsh detergents.",
            hi="नमी बनाए रखने के लिए शुद्ध नारियल तेल या शतधौत घृत लगाएं; तेज केमिकल वाले साबुन से बचें।",
            hinglish="Skin me nami rakhne ke liye shuddh nariyal tel lagayein; tez detergent/sabun se bachein.",
            garhwali="शुद्ध नारियल तेल लगाण और तेज साबुन से बचण।",
        )
    elif any(k in text for k in ("hive", "urticaria", "wheal", "shitapitta", "bite", "mosquito", "insect", "पित्ती", "कीड़े")):
        tier = "Green"
        differentials = [
            _pick_lang(
                lang,
                en="Urticaria / Hives (Shitapitta)",
                hi="शीतपित्त / पित्ती उछलना (Urticaria)",
                hinglish="Pitti uchhalna / Hives (Shitapitta)",
                garhwali="पित्ती उछलण / दाना",
            ),
            _pick_lang(
                lang,
                en="Insect / Arthropod Bite Reaction",
                hi="कीट या मच्छर के काटने की प्रतिक्रिया",
                hinglish="Keede ya machhar ke katne ka nishan",
                garhwali="कीड़ा काटण को निशान",
            ),
        ]
        ayurvedic_care = _pick_lang(
            lang,
            en="Apply cool compress or plain Aloe vera / sandalwood paste; watch carefully for any lip/eyelid swelling or breathing difficulty.",
            hi="ठंडी सिकाई करें या सादा एलोवेरा/चंदन लेप लगाएं; यदि होंठ या पलक सूजे या सांस में दिक्कत हो तो तुरंत डॉक्टर को दिखाएं।",
            hinglish="Thandi sikai karein ya sada aloe vera lagayein; hoth/aankh me sujan ya saans ki dikkat par turant doctor dikhayein.",
            garhwali="ठंडो कपड़ा या एलोवेरा लगौण; होठ सूजण पर झटपट डॉक्टर दिखौण।",
        )
    elif any(k in text for k in ("acne", "pimple", "pustule", "comedone", "yuvanapidika", "मुंहासे", "फुंसी")):
        tier = "Green"
        differentials = [
            _pick_lang(
                lang,
                en="Acne Vulgaris (Yuvanapidika)",
                hi="मुंहासे / युवापिडिका (Acne)",
                hinglish="Muhase / Pimples (Acne)",
                garhwali="मुहांसा / दाना",
            ),
            _pick_lang(
                lang,
                en="Folliculitis",
                hi="रोमछिद्रों में हल्की सूजन (Folliculitis)",
                hinglish="Baal ki jadon me halki phunsi",
                garhwali="खाल का दाना",
            ),
        ]
        ayurvedic_care = _pick_lang(
            lang,
            en="Gentle cleansing twice daily without squeezing; diluted Multani mitti with rose water or Neem face wash.",
            hi="दाने फोड़े बिना दिन में दो बार हल्के फेस-वॉश से साफ करें; गुलाब जल के साथ मुल्तानी मिट्टी उपयोगी हो सकती है।",
            hinglish="Pimple dabaye bina din me 2 baar saaf paani/neem wash se dhoyein.",
            garhwali="दाना दबाया बिना साफ पाणि से मुंह धोण।",
        )
    elif any(k in text for k in ("eye", "conjunctiv", "sclera", "icterus", "yellow", "pallor", "आंख", "पीलिया")):
        tier = "Amber"
        differentials = [
            _pick_lang(
                lang,
                en="Conjunctivitis / Ocular Irritation",
                hi="आंख में लालिमा / जलन (Conjunctivitis)",
                hinglish="Aankh aana ya lalima / jalan",
                garhwali="आँख मा लालिमा या जलन",
            ),
            _pick_lang(
                lang,
                en="Scleral Icterus or Pallor (check Bilirubin / CBC at PHC if persistent)",
                hi="पीलिया या खून की कमी का संकेत (आवश्यकता होने पर नजदीकी केंद्र में जांच कराएं)",
                hinglish="Piliya ya khoon ki kami ki jaanch (zarurat par lab check karayein)",
                garhwali="पीलिया या खून की कमी को शक हो त जांच करौण",
            ),
        ]
        ayurvedic_care = _pick_lang(
            lang,
            en="Do not rub eyes; wash with clean sterile water and consult PHC/eye specialist before putting any drops.",
            hi="आंखों को न रगड़ें; साफ उबले-ठंडे पानी से धोएं और बिना डॉक्टर के कोई आई-ड्रॉप न डालें।",
            hinglish="Aankhon ko na maslein; saaf paani se dhoyein aur doctor ki salah ke bina koi drop na dalein.",
            garhwali="आँख नि मसलन; साफ पाणि से धोई डॉक्टर से पूछी ही दवाई डालन।",
        )
    else:
        if erythema_index is not None and erythema_index > 0.28:
            tier = "Amber"
        differentials = [
            _pick_lang(
                lang,
                en="Localized Cutaneous Inflammation / Dermatitis",
                hi="स्थानीय त्वचा जलन या हल्की सूजन",
                hinglish="Sthaniya skin lalima ya jalan",
                garhwali="खाल मा हल्की लालिमा या जलन",
            ),
            _pick_lang(
                lang,
                en="Mild Friction or Heat Rash (Miliaria)",
                hi="घर्षण या घमौरी जनित हल्का रैश",
                hinglish="Halka ghamori ya ragad se bana rash",
                garhwali="घमौरी या रगड़ से हल्को रैश",
            ),
        ]

    return {
        "recommended_tier": tier,
        "differential_possibilities": differentials,
        "ayurvedic_care_note": ayurvedic_care,
        "metrics_considered": {"erythema_index": erythema_index, "lesion_pct": lesion_pct},
    }


async def call_mcp_tool(tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
    """Unified dispatcher for in-process, HTTP /mcp, and stdio MCP calls."""
    args = arguments or {}
    lang_hint = str(args.get("language_hint") or args.get("language") or "en")
    if tool_name == "lookup_medicine_rxnav":
        return await tool_lookup_medicine_rxnav(str(args.get("drug_name", "")))
    if tool_name == "lookup_openfda_drug_label":
        return await tool_lookup_openfda_drug_label(str(args.get("drug_name", "")))
    if tool_name == "check_ayurvedic_herb_drug_interactions":
        return tool_check_ayurvedic_herb_drug_interactions(
            drug_names=list(args.get("drug_names") or []),
            known_conditions=list(args.get("known_conditions") or []),
            pregnancy=args.get("pregnancy"),
            language_hint=lang_hint,
        )
    if tool_name == "triage_skin_and_body_part":
        return tool_triage_skin_and_body_part(
            visual_condition=str(args.get("visual_condition", "")),
            body_part=str(args.get("body_part", "skin")),
            erythema_index=args.get("erythema_index"),
            lesion_pct=args.get("lesion_pct"),
            red_flag_indicators=list(args.get("red_flag_indicators") or []),
            language_hint=lang_hint,
        )
    if tool_name == "classify_medical_image":
        from app.core.vision_service import MedicalVisionService

        raw_b64 = str(args.get("image_base64", ""))
        if "," in raw_b64 and raw_b64.startswith("data:"):
            raw_b64 = raw_b64.split(",", 1)[1]
        img_bytes = base64.b64decode(raw_b64)
        res = await MedicalVisionService.analyze_medical_image(
            image_bytes=img_bytes,
            scan_type=str(args.get("scan_type", "auto")),
            language_hint=str(args.get("language", "en")),
            user_question=args.get("user_question"),
        )
        return res.model_dump() if hasattr(res, "model_dump") else res.dict()

    raise KeyError(f"Unknown MCP tool: {tool_name}")


async def handle_mcp_jsonrpc(payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    req_id = payload.get("id")
    method = payload.get("method", "")
    params = payload.get("params") or {}

    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": SERVER_INFO,
            },
        }
    if method in ("notifications/initialized", "notifications/cancelled"):
        return None
    if method == "ping":
        return {"jsonrpc": "2.0", "id": req_id, "result": {}}
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": MCP_TOOL_DEFINITIONS}}
    if method == "tools/call":
        name = params.get("name", "")
        arguments = params.get("arguments") or {}
        try:
            data = await call_mcp_tool(name, arguments)
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}],
                    "structuredContent": data,
                    "isError": False,
                },
            }
        except KeyError as exc:
            return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32602, "message": str(exc)}}
        except Exception as exc:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": f"Tool execution error: {exc}"}],
                    "isError": True,
                },
            }

    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Method not found: {method}"}}


mcp_router = APIRouter(prefix="/mcp", tags=["Medical Vision MCP Server"])


@mcp_router.get("/tools")
async def list_mcp_tools_http():
    """HTTP discovery endpoint listing all Sanjeevani Medical Vision MCP tools."""
    return {"server": SERVER_INFO, "protocol_version": MCP_PROTOCOL_VERSION, "tools": MCP_TOOL_DEFINITIONS}


@mcp_router.post("")
async def mcp_jsonrpc_endpoint(request: Request):
    """MCP JSON-RPC 2.0 Streamable HTTP endpoint for tool listing and invocation."""
    try:
        body = await request.json()
    except Exception:
        return JSONResponse(
            status_code=400,
            content={"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Invalid JSON payload"}},
        )
    response = await handle_mcp_jsonrpc(body)
    if response is None:
        return JSONResponse(status_code=202, content={"ok": True})
    return JSONResponse(status_code=200, content=response)


async def _stdio_loop():
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            resp = await handle_mcp_jsonrpc(req)
        except Exception as exc:
            resp = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": str(exc)}}
        if resp is not None:
            sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    asyncio.run(_stdio_loop())
