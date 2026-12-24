"""Aggregate recorded consultation messages and field visits, never simulated patients."""
from collections import Counter, defaultdict
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta, timezone
from sqlalchemy import select
from app.db import (
    get_db_connection, users_table, consultations_table, patient_encounters_table,
    outbreak_actions_table,
)
from app.core.logger import logger

# Official Himalayan Sector & Village Registry with Geographic Coordinates & Health Infrastructure
CHAMOLI_SECTOR_REGISTRY = {
    "Gopeshwar Central": {
        "lat": 30.4079,
        "lng": 79.3176,
        "district": "Chamoli",
        "block": "Dasholi",
        "phc": "District Hospital Gopeshwar",
        "population": 24500,
        "asha_count": 14,
        "terrain": "District HQ / Urban Basin",
    },
    "Mandal Valley": {
        "lat": 30.4578,
        "lng": 79.2778,
        "district": "Chamoli",
        "block": "Dasholi",
        "phc": "PHC Mandal (Alaknanda Basin)",
        "population": 8600,
        "asha_count": 6,
        "terrain": "River Valley / Spring Water Sourced",
    },
    "Joshimath Sector": {
        "lat": 30.5564,
        "lng": 79.5639,
        "district": "Chamoli",
        "block": "Joshimath",
        "phc": "Community Health Center (CHC) Joshimath",
        "population": 17800,
        "asha_count": 11,
        "terrain": "High Altitude Cold Slopes (6,150 ft)",
    },
    "Pipalkoti Basin": {
        "lat": 30.4312,
        "lng": 79.4315,
        "district": "Chamoli",
        "block": "Dasholi",
        "phc": "PHC Pipalkoti",
        "population": 9200,
        "asha_count": 7,
        "terrain": "Valley Transit Corridor",
    },
    "Karnaprayag Confluence": {
        "lat": 30.2588,
        "lng": 79.2173,
        "district": "Chamoli",
        "block": "Karnaprayag",
        "phc": "Sub-District Hospital Karnaprayag",
        "population": 15200,
        "asha_count": 9,
        "terrain": "Alaknanda-Pindar River Confluence",
    },
    "Tharali Sector": {
        "lat": 30.0617,
        "lng": 79.4975,
        "district": "Chamoli",
        "block": "Tharali",
        "phc": "CHC Tharali",
        "population": 11400,
        "asha_count": 8,
        "terrain": "Pindar Basin / Terraced Foothills",
    },
    "Pokhari Ridge": {
        "lat": 30.3541,
        "lng": 79.1983,
        "district": "Chamoli",
        "block": "Pokhari",
        "phc": "PHC Pokhari",
        "population": 7900,
        "asha_count": 5,
        "terrain": "High Ridge / Remote Mountain Hamlet",
    },
    "Ghat (Nandprayag)": {
        "lat": 30.3308,
        "lng": 79.3242,
        "district": "Chamoli",
        "block": "Ghat",
        "phc": "PHC Ghat",
        "population": 6400,
        "asha_count": 5,
        "terrain": "Nandakini River Basin",
    },
    "Dewal Tribal Belt": {
        "lat": 30.1083,
        "lng": 79.6258,
        "district": "Chamoli",
        "block": "Dewal",
        "phc": "PHC Dewal",
        "population": 5800,
        "asha_count": 4,
        "terrain": "Alpine Border / High Mountain Villages",
    },
    "Badrinath Corridor": {
        "lat": 30.7433,
        "lng": 79.4938,
        "district": "Chamoli",
        "block": "Joshimath",
        "phc": "Pilgrimage Emergency Health Post",
        "population": 4100,
        "asha_count": 3,
        "terrain": "Extreme Altitude (10,279 ft) Pilgrimage Route",
    },
    "Helang Alpine Pass": {
        "lat": 30.5056,
        "lng": 79.5089,
        "district": "Chamoli",
        "block": "Joshimath",
        "phc": "Helang ASHA Sub-Center",
        "population": 3200,
        "asha_count": 3,
        "terrain": "Steep Gorge / Landslide Prone",
    },
    "Dasholi Sector": {
        "lat": 30.4120,
        "lng": 79.3450,
        "district": "Chamoli",
        "block": "Dasholi",
        "phc": "Dasholi Health Sub-Center",
        "population": 7100,
        "asha_count": 5,
        "terrain": "Agricultural Terraces",
    },
}

# Categorical Disease Classifications (Aligned with IDSP / National Health Mission)
DISEASE_TAXONOMY = {
    "ARI_PNEUMONIA": {
        "code": "ARI_PNEUMONIA",
        "name_en": "Acute Respiratory Infection & Pneumonia",
        "name_hi": "तीव्र श्वसन संक्रमण व निमोनिया",
        "icon": "Lungs",
        "color": "#3B82F6",  # Blue
        "keywords": ["cough", "cold", "pneumonia", "respiratory", "phlegm", "khansi", "saans", "balgam", "chest sound", "wheezing", "asthma"],
    },
    "ADD_GASTROENTERITIS": {
        "code": "ADD_GASTROENTERITIS",
        "name_en": "Acute Diarrheal Disease & Gastroenteritis",
        "name_hi": "दस्त, हैजा एवं दूषित जल संक्रमण",
        "icon": "Activity",
        "color": "#F59E0B",  # Amber/Orange
        "keywords": ["diarrhea", "loose motion", "vomiting", "dast", "ulti", "gastro", "dehydration", "cholera", "stomach pain", "pet dard", "cramps"],
    },
    "SEASONAL_VIRAL_DENGUE": {
        "code": "SEASONAL_VIRAL_DENGUE",
        "name_en": "Seasonal Viral Fever & Vector-Borne (Dengue/Malaria)",
        "name_hi": "मौसमी बुखार व डेंगू / मलेरिया",
        "icon": "Thermometer",
        "color": "#EF4444",  # Red
        "keywords": ["fever", "bukhar", "high fever", "dengue", "malaria", "shivering", "platelet", "joint pain", "jism dard", "rash with fever", "chikungunya"],
    },
    "TYPHOID_WATERBORNE": {
        "code": "TYPHOID_WATERBORNE",
        "name_en": "Typhoid & Enteric Fevers",
        "name_hi": "मियादी बुखार व टाइफाइड",
        "icon": "AlertTriangle",
        "color": "#8B5CF6",  # Purple
        "keywords": ["typhoid", "miyadi", "step-ladder fever", "contaminated spring", "jaundice", "peeliya", "enteric"],
    },
    "HYPERTENSION_CARDIAC_AMS": {
        "code": "HYPERTENSION_CARDIAC_AMS",
        "name_en": "High-Altitude Cardiac & Mountain Sickness (AMS)",
        "name_hi": "उच्च रक्तचाप व पहाड़ी अस्वस्थता",
        "icon": "HeartPulse",
        "color": "#EC4899",  # Pink
        "keywords": ["chest pain", "high bp", "blood pressure", "hypoxia", "altitude", "chhati me dard", "palpitation", "chakkar", "shortness of breath", "mountain sickness"],
    },
    "SKIN_FUNGAL_INFECTIONS": {
        "code": "SKIN_FUNGAL_INFECTIONS",
        "name_en": "Dermatological & Water-Contact Fungal Infections",
        "name_hi": "त्वचा संक्रमण व खाज-खुजली",
        "icon": "ShieldAlert",
        "color": "#10B981",  # Emerald
        "keywords": ["skin", "rash", "itching", "khujli", "fungal", "scabies", "daad", "eczema", "ringworm", "boils"],
    },
    "MATERNAL_NEONATAL": {
        "code": "MATERNAL_NEONATAL",
        "name_en": "Maternal & Antenatal Health",
        "name_hi": "मातृ व शिशु स्वास्थ्य",
        "icon": "Baby",
        "color": "#06B6D4",  # Cyan
        "keywords": ["pregnancy", "garbh", "antenatal", "maternal", "bleeding in pregnancy", "labor", "prashav"],
    },
}


DISEASE_TAXONOMY["OTHER"] = {
    "code": "OTHER", "name_en": "Other or unspecified", "name_hi": "अन्य",
    "color": "#64748b", "keywords": [],
}


def _classify_disease(text: str) -> str:
    """A text label for grouping reports. Unmatched reports remain uncategorized."""
    folded = (text or "").casefold()
    for code, info in DISEASE_TAXONOMY.items():
        if any(keyword.casefold() in folded for keyword in info["keywords"]):
            return code
    return "OTHER"


def _reports(since, until):
    visits = patient_encounters_table
    messages = consultations_table
    with get_db_connection() as conn:
        for row in conn.execute(select(visits.c.village, visits.c.tier, visits.c.symptom,
                                       visits.c.synced_at).where(
                visits.c.synced_at >= since, visits.c.synced_at < until)):
            yield (*row, "field")
        query = select(users_table.c.village, messages.c.tier, messages.c.raw_user_message,
                       messages.c.created_at).select_from(messages.outerjoin(
            users_table, users_table.c.id == messages.c.user_id)).where(
            messages.c.created_at >= since, messages.c.created_at < until)
        for row in conn.execute(query):
            yield (*row, "chat")


def get_surveillance_heatmap(disease_filter: Optional[str] = None, timeframe_days: int = 30,
                             tier_filter: Optional[str] = None, end=None) -> Dict[str, Any]:
    days = max(1, min(timeframe_days, 365))
    now = end or datetime.now(timezone.utc)
    since = now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=days - 1)
    timeline = {(since + timedelta(days=i)).date().isoformat(): Counter() for i in range(days)}
    areas = defaultdict(Counter)
    groups = Counter()
    totals = Counter()
    labels = {}
    disease = (disease_filter or "ALL").upper()
    tier = (tier_filter or "all").lower()
    # Preserve known coordinates for the map without assigning unknown villages to a city.
    registry = {key.casefold(): value for key, value in CHAMOLI_SECTOR_REGISTRY.items()}
    for village, level, symptom, at, source in _reports(since, now):
        code = _classify_disease(symptom)
        level = (level or "unknown").lower()
        if level not in ("green", "red", "yellow"):
            level = "unknown"
        if disease not in ("ALL", code) or tier not in ("all", level):
            continue
        name = (village or "").strip() or "Unassigned"
        key = name.casefold()
        labels.setdefault(key, name)
        for counts in (areas[key], timeline[at.date().isoformat()], totals):
            counts.update(["total_cases", level, source, code])
        groups[code] += 1

    sectors = []
    for key in sorted(set(areas) | set(registry)):
        counts = areas[key]
        reg = registry.get(key, {})
        dominant = max(groups, key=lambda code: counts[code]) if counts else None
        sectors.append({
            "name": labels.get(key, key.title()), "lat": reg.get("lat"), "lng": reg.get("lng"),
            "block": reg.get("block"), "phc": reg.get("phc"),
            "active_cases": counts["total_cases"], "total_cases": counts["total_cases"],
            "field": counts["field"], "chat": counts["chat"],
            "intensity": counts["total_cases"] / max(1, totals["total_cases"]),
            "status": "REVIEW" if counts["red"] else "RECORDED" if counts else "NO_DATA",
            "dominant_disease": dominant,
            "dominant_disease_name": DISEASE_TAXONOMY.get(dominant, {}).get("name_en"),
            "disease_breakdown": {k: counts[k] for k in groups if counts[k]},
            "tier_counts": {k: counts[k] for k in ("red", "yellow", "green", "unknown")},
        })
    sectors.sort(key=lambda s: (s["tier_counts"]["red"], s["total_cases"]), reverse=True)
    return {
        "source": "recorded", "district": "Chamoli", "state": "Uttarakhand",
        "timeframe_days": days, "selected_disease": disease,
        "total_district_cases": totals["total_cases"], "total_red_cases": totals["red"],
        "field": totals["field"], "chat": totals["chat"], "sectors": sectors,
        "taxonomy": list(DISEASE_TAXONOMY.values()), "generated_at": now.isoformat(),
        "daily_timeline": [{"date": date, **{k: c[k] for k in
                            ("total_cases", "red", "green", "yellow", "field", "chat")}}
                           for date, c in timeline.items()],
        "disease_distribution": [{"code": k, "name": DISEASE_TAXONOMY[k]["name_en"],
                                  "count": n, "percentage": round(100*n/totals["total_cases"], 1)}
                                 for k, n in groups.most_common()],
    }


def get_outbreak_alerts(timeframe_days: int = 30) -> List[Dict[str, Any]]:
    """Return signals for manual review without inferring an outbreak."""
    return [{"village": row["name"], "red_reports": row["tier_counts"]["red"],
             "recommended_action": "Review recorded red reports. No outbreak is inferred."}
            for row in get_surveillance_heatmap(timeframe_days=timeframe_days)["sectors"]
            if row["tier_counts"]["red"]]


def get_surveillance_trends(timeframe_days: int = 30) -> Dict[str, Any]:
    result = get_surveillance_heatmap(timeframe_days=timeframe_days)
    return {**result, "total_encounters": result["total_district_cases"], "demographics": {}}


def dispatch_rapid_response_team(
    village: str,
    disease: str,
    notes: str,
    admin_name: str = "Admin",
) -> Dict[str, Any]:
    """Publish a request to the ASHA inbox. Delivery and acceptance depend on workers signing in."""
    with get_db_connection() as conn:
        ins = (
            outbreak_actions_table.insert().values(
                action_type="FIELD_REQUEST",
                village=village,
                disease=disease,
                notes=notes,
                initiated_by=admin_name,
                created_at=datetime.now(timezone.utc),
            )
        )
        res = conn.execute(ins)
        act_id = res.inserted_primary_key[0] if res.inserted_primary_key else None
        logger.info(f"[Surveillance] Field request recorded to {village} by {admin_name}")
        return {
            "success": True,
            "action_id": act_id,
            "village": village,
            "disease": disease,
            "status": "REQUESTED",
            "message": f"Field request posted for {village}.",
            "requested_at": datetime.now(timezone.utc).isoformat(),
        }
