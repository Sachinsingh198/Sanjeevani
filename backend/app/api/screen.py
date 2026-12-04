from typing import Optional, Dict, Any
from fastapi import APIRouter, UploadFile, File, HTTPException, Request, Depends, Query
import numpy as np
import cv2
from sqlalchemy import select, desc
from app.cv.screening import DiagnosticScreeningEngine
from app.schemas.vision_schemas import VisionScreenResponse
from app.core.limiter import limiter
from app.core.auth import get_current_user, get_optional_current_user
from app.db import get_db_connection, screening_logs_table, rows_to_dicts

router = APIRouter(prefix="/screen", tags=["Edge Diagnostics"])
engine = DiagnosticScreeningEngine()

def _decode_image_file(contents: bytes) -> np.ndarray:
    """Decodes uploaded raw image bytes into an OpenCV BGR numpy array."""
    nparr = np.frombuffer(contents, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Invalid or unsupported image format. Please upload JPG, PNG, or WEBP.")
    return img

def _log_screening_result(request: Request, res: dict, user: Optional[Dict[str, Any]] = None):
    try:
        from app.models import log_vision_screening
        user_id = (user.get("id") if user else None) or getattr(request.state, "user_id", None)
        abdm_id = res.get("abdm_fhir_report", {}).get("id", "")
        calc_idx = str(res.get("calculated_index", res.get("erythema_index", res.get("icterus_index", ""))))
        log_vision_screening(
            screening_type=res.get("screening_type", ""),
            risk_level=res.get("risk_level", ""),
            user_id=user_id,
            biomarker=res.get("biomarker", ""),
            calculated_index=calc_idx,
            estimated_metric=str(res.get("estimated_metric", "")),
            confidence_score=str(res.get("confidence_score", "")),
            roi_localization_method=res.get("roi_localization_method", ""),
            abdm_report_id=abdm_id
        )
    except Exception:
        pass

@router.get("/history")
async def get_my_screening_history(user: Dict[str, Any] = Depends(get_current_user)):
    """Returns persisted vision screening logs for the signed-in user from server DB."""
    with get_db_connection() as conn:
        stmt = (
            select(screening_logs_table)
            .where(screening_logs_table.c.user_id == user["id"])
            .order_by(desc(screening_logs_table.c.id))
            .limit(30)
        )
        rows = conn.execute(stmt).fetchall()
        items = rows_to_dicts(rows)
        for item in items:
            if hasattr(item.get("created_at"), "isoformat"):
                item["created_at"] = item["created_at"].isoformat()
        return {"screenings": items}

@router.post("/anemia", response_model=VisionScreenResponse)
@limiter.limit("30/minute")
async def screen_anemia(
    request: Request,
    file: UploadFile = File(...),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Evaluates conjunctival pallor via the CIELAB Erythema Index (EI = a* / L*).
    Estimates Hemoglobin (Hb g/dL) and generates annotated ROI overlay.
    """
    contents = await file.read()
    img = _decode_image_file(contents)

    res = engine.screen_anemia(img)
    if "error" in res:
        raise HTTPException(status_code=422, detail=res["error"])

    _log_screening_result(request, res, user)
    return VisionScreenResponse(**res)

@router.post("/jaundice", response_model=VisionScreenResponse)
@limiter.limit("30/minute")
async def screen_jaundice(
    request: Request,
    file: UploadFile = File(...),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Evaluates scleral icterus in HSV color space & CIELAB b* yellow chromatic shift.
    Estimates Total Serum Bilirubin (mg/dL) and generates annotated ROI overlay.
    """
    contents = await file.read()
    img = _decode_image_file(contents)

    res = engine.screen_jaundice(img)
    if "error" in res:
        raise HTTPException(status_code=422, detail=res["error"])

    _log_screening_result(request, res, user)
    return VisionScreenResponse(**res)

@router.post("/oral", response_model=VisionScreenResponse)
@limiter.limit("30/minute")
async def screen_oral(
    request: Request,
    file: UploadFile = File(...),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Screens oral cavity photos for mucosal hyperkeratosis (Leukoplakia / White Patches)
    and erythroplakia, vital for rural tobacco/gutkha screening.
    """
    contents = await file.read()
    img = _decode_image_file(contents)

    res = engine.screen_oral(img)
    if "error" in res:
        raise HTTPException(status_code=422, detail=res["error"])

    _log_screening_result(request, res, user)
    return VisionScreenResponse(**res)

@router.post("/skin", response_model=VisionScreenResponse)
@limiter.limit("30/minute")
async def screen_skin(
    request: Request,
    file: UploadFile = File(...),
    language_hint: str = Query("hi"),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Screens dermatological photos using OpenCV cutaneous biomarkers paired with
    multimodal Vision LLM + Medical Vision MCP classification when available.
    """
    contents = await file.read()
    img = _decode_image_file(contents)

    res = engine.screen_skin(img)
    if "error" in res:
        raise HTTPException(status_code=422, detail=res["error"])

    try:
        from app.core.vision_service import MedicalVisionService

        vision_res = await MedicalVisionService.analyze_medical_image(
            image_bytes=contents,
            scan_type="symptom_skin",
            language_hint=language_hint,
            conversation_id="screen_skin",
        )
        if vision_res and vision_res.classification_label:
            res["visual_classification"] = vision_res.classification_label
            res["differential_possibilities"] = vision_res.differential_possibilities or []
            res["visual_observations"] = vision_res.visual_observations or []
            res["vision_provider"] = vision_res.vision_provider
            res["mcp_tools_used"] = vision_res.mcp_tools_used or []
            if vision_res.vision_provider and "fallback" not in vision_res.vision_provider:
                res["clinical_recommendation"] = (
                    f"{vision_res.classification_label}: {vision_res.plain_language_summary}"
                )
                if vision_res.ayurvedic_interaction_note:
                    res["ayurvedic_recommendation"] = vision_res.ayurvedic_interaction_note
    except Exception:
        pass

    _log_screening_result(request, res, user)
    return VisionScreenResponse(**res)