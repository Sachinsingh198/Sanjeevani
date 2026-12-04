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
) -> Dict[str, Any]:
    joined = " ".join(str(d or "").lower() for d in (drug_names or []))
    conds = " ".join(str(c or "").lower() for c in (known_conditions or []))

    advisories: List[str] = []
    warnings: List[str] = []

    if any(k in joined for k in ("ibuprofen", "diclofenac", "aceclofenac", "combiflam", "naproxen", "aspirin", "nsaid")):
        advisories.append("NSAIDs: Avoid empty stomach and limit concentrated Ginger/Garlic/Turmeric supplements to prevent acidity or bleeding risk; keep 2 hours separation from Ayurvedic kadhas.")
        if any(k in conds for k in ("ulcer", "gastritis", "kidney", "renal", "asthma")):
            warnings.append("Patient condition alert: NSAID painkillers require doctor review if history of stomach ulcer, kidney disease, or asthma.")
        if pregnancy:
            warnings.append("Pregnancy alert: Avoid NSAID painkillers during pregnancy unless specifically prescribed by a doctor.")

    if any(k in joined for k in ("metformin", "glycomet", "glimepiride", "gliclazide", "insulin", "diabetes")):
        advisories.append("Antidiabetic + Herbs: Bitter gourd (Karela), Methi, or Gudmar taken close to diabetes tablets can lower blood sugar excessively—monitor glucose and space doses.")

    if any(k in joined for k in ("telmisartan", "amlodipine", "losartan", "atenolol", "telma")) or re.search(r"\bbp\b", joined):
        advisories.append("BP Medicine + Herbs: Avoid excessive Mulethi (Licorice) with blood-pressure medicines as it can counteract BP control; maintain a 2-hour gap from herbal formulations.")

    if any(k in joined for k in ("amoxicillin", "azithromycin", "ciprofloxacin", "norfloxacin", "metronidazole", "augmentin", "antibiotic")):
        advisories.append("Antibiotic Timing: Complete the full prescribed antibiotic course. Take with plain water and separate from Iron/Calcium supplements (e.g. Punarnava Mandur) or thick kadhas by 2 hours.")
        if pregnancy and any(k in joined for k in ("ciprofloxacin", "norfloxacin", "metronidazole")):
            warnings.append("Pregnancy alert: Certain antimicrobials require strict obstetric doctor confirmation before use.")

    if any(k in joined for k in ("paracetamol", "acetaminophen", "dolo", "calpol", "crocin")):
        advisories.append("Paracetamol: Do not exceed 4,000 mg/day (typically max 3-4 doses for adults) and avoid combining multiple cold/pain strips containing hidden Paracetamol. Safe with mild lukewarm Tulsi tea spaced 1 hour apart.")
        if any(k in conds for k in ("liver", "hepatitis", "jaundice")):
            warnings.append("Liver caution: Consult a physician before taking Paracetamol if there is liver disease or jaundice.")

    if any(k in joined for k in ("clobetasol", "betamethasone", "fourderm", "panderm", "steroid", "betnovate")):
        warnings.append("Topical Steroid Warning: Do NOT apply steroid-combination creams (e.g. Fourderm/Betnovate) onto circular fungal ringworm (Dadru) rashes—it temporarily hides redness while spreading the fungus deeper.")

    if not advisories:
        advisories.append("Maintain at least a 1–2 hour interval between modern allopathic medicines and concentrated Ayurvedic kadhas/churnas to avoid altered absorption.")

    return {
        "herb_drug_advisory": " ".join(advisories),
        "safety_warnings": warnings,
        "checked_drugs": drug_names[:6],
    }


def tool_triage_skin_and_body_part(
    visual_condition: str,
    body_part: str = "skin",
    erythema_index: Optional[float] = None,
    lesion_pct: Optional[float] = None,
    red_flag_indicators: Optional[List[str]] = None,
) -> Dict[str, Any]:
    text = f"{visual_condition} {body_part} {' '.join(red_flag_indicators or [])}".lower()
    tier = "Green"
    differentials: List[str] = []
    ayurvedic_care = "Keep the area clean, dry, and breathable; pure neem-water wash or aloe vera/virgin coconut oil can soothe mild skin irritation."

    if any(k in text for k in ("anaphylaxis", "lip swelling", "face swelling", "severe burn", "deep cut", "bleeding", "fracture", "deformity")):
        tier = "Red"
        if "burn" in text:
            differentials = ["Severe Thermal/Chemical Burn — seek urgent emergency care after initial clean water cooling"]
            ayurvedic_care = "Cool under clean running water only if intact; do not apply butter, toothpaste, or herbs to severe open burns."
        elif "fracture" in text or "deformity" in text:
            differentials = ["Suspected Bone Fracture / Joint Dislocation (immobilize immediately)"]
            ayurvedic_care = "Immobilize limb cleanly and transport to hospital/PHC for X-ray; do not massage a deformed joint."
        else:
            differentials = ["Acute Angioedema / Anaphylaxis Risk or Deep Wound — call 108 / PHC urgently"]
    elif "burn" in text:
        tier = "Amber"
        differentials = ["Superficial / Partial-Thickness Burn — cool under running tap water for 15–20 min; do not apply toothpaste or ice"]
        ayurvedic_care = "After cooling thoroughly with clean water, sterile medical dressing is primary; mild pure Kumari (Aloe vera) pulp only for superficial unbroken redness."
    elif any(k in text for k in ("sprain", "contusion", "swollen ankle", "swollen joint", "ankle", "wrist", "twist", "trauma", "bruise")):
        tier = "Amber"
        differentials = ["Soft-Tissue Sprain / Contusion", "Possible Hairline Fracture (needs X-ray if unable to bear weight)"]
        ayurvedic_care = "RICE protocol first (Rest, Ice wrapped in cloth, Compression, Elevation); gentle Mahanarayana oil only if no open wound or suspected fracture."
    elif any(k in text for k in ("blister large", "pus", "cellulitis", "abscess", "necrosis", "vesicle cluster", "shingles", "herpes zoster")):
        tier = "Amber"
        differentials = ["Acute Cellulitis / Secondary Bacterial Infection", "Herpes Zoster (if painful dermatomal blisters)"]
    elif any(k in text for k in ("ringworm", "tinea", "annular", "circular", "dadru", "fungal")):
        tier = "Amber" if (erythema_index and erythema_index > 0.24) else "Green"
        differentials = ["Tinea Corporis / Ringworm (Dadru)", "Nummular Eczema", "Pityriasis Rosea"]
        ayurvedic_care = "Wash gently with Lukewarm Neem-leaf decoction and pat completely dry; keep clothes/towels separate and dry. Avoid topical steroid creams."
    elif any(k in text for k in ("eczema", "dermatitis", "dry", "scaly", "vicharchika", "allergic", "contact")):
        tier = "Amber" if (erythema_index and erythema_index > 0.25) else "Green"
        differentials = ["Contact / Allergic Dermatitis", "Eczema (Vicharchika)", "Dry Xerotic Inflammation"]
        ayurvedic_care = "Apply pure cold-pressed coconut oil (Narikela Taila) or Shatadhauta Ghrita to lock in moisture; avoid harsh detergents."
    elif any(k in text for k in ("hive", "urticaria", "wheal", "shitapitta", "bite", "mosquito", "insect")):
        tier = "Green"
        differentials = ["Urticaria / Hives (Shitapitta)", "Insect / Arthropod Bite Reaction", "Acute Allergic Wheal"]
        ayurvedic_care = "Apply cool compress or plain Aloe vera / sandalwood paste; watch carefully for any lip/eyelid swelling or breathing difficulty."
    elif any(k in text for k in ("acne", "pimple", "pustule", "comedone", "yuvanapidika")):
        tier = "Green"
        differentials = ["Acne Vulgaris (Yuvanapidika)", "Folliculitis"]
        ayurvedic_care = "Gentle cleansing twice daily without squeezing; diluted Multani mitti with rose water or Neem face wash."
    elif any(k in text for k in ("eye", "conjunctiv", "sclera", "icterus", "yellow", "pallor")):
        tier = "Amber"
        differentials = ["Conjunctivitis / Ocular Irritation", "Scleral Icterus (needs Serum Bilirubin check if yellow)", "Conjunctival Pallor (needs CBC/Hb check)"]
        ayurvedic_care = "Do not rub eyes; wash with clean sterile water and consult PHC/eye specialist before putting any drops."
    else:
        if erythema_index is not None and erythema_index > 0.26:
            tier = "Amber"
        differentials = ["Localized Cutaneous Inflammation / Dermatitis", "Mild Friction or Heat Rash (Miliaria)"]

    return {
        "recommended_tier": tier,
        "differential_possibilities": differentials,
        "ayurvedic_care_note": ayurvedic_care,
        "metrics_considered": {"erythema_index": erythema_index, "lesion_pct": lesion_pct},
    }


async def call_mcp_tool(tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
    """Unified dispatcher for in-process, HTTP /mcp, and stdio MCP calls."""
    args = arguments or {}
    if tool_name == "lookup_medicine_rxnav":
        return await tool_lookup_medicine_rxnav(str(args.get("drug_name", "")))
    if tool_name == "lookup_openfda_drug_label":
        return await tool_lookup_openfda_drug_label(str(args.get("drug_name", "")))
    if tool_name == "check_ayurvedic_herb_drug_interactions":
        return tool_check_ayurvedic_herb_drug_interactions(
            drug_names=list(args.get("drug_names") or []),
            known_conditions=list(args.get("known_conditions") or []),
            pregnancy=args.get("pregnancy"),
        )
    if tool_name == "triage_skin_and_body_part":
        return tool_triage_skin_and_body_part(
            visual_condition=str(args.get("visual_condition", "")),
            body_part=str(args.get("body_part", "skin")),
            erythema_index=args.get("erythema_index"),
            lesion_pct=args.get("lesion_pct"),
            red_flag_indicators=list(args.get("red_flag_indicators") or []),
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
