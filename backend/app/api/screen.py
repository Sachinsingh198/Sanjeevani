from typing import Optional, Dict, Any
from fastapi import APIRouter, UploadFile, File, HTTPException, Request, Depends, Query
import numpy as np
import cv2
from uuid import uuid4
from app.cv.face_landmarks import locate_eye_regions, locate_mouth_region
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
    if not contents:
        raise HTTPException(status_code=400, detail="Select a photo first.")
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

def measure_photo(img: np.ndarray, modality: str, center_x: float = 0.5, center_y: float = 0.5) -> dict:
    """Describe the selected photo region without inferring a disease or lab value."""
    height, width = img.shape[:2]
    if min(width, height) < 120:
        raise HTTPException(422, "Photo too small. Retake a larger, well-lit photo.")
    region = (0, 0, width, height)
    method = "selected"
    if modality in ("anemia", "jaundice"):
        eyes = locate_eye_regions(img)
        if not eyes:
            raise HTTPException(422, "Eye area not located. Include the eyes and surrounding face in daylight.")
        region = eyes["primary_eye"]
        method = "detected"
    elif modality == "oral":
        region = locate_mouth_region(img)
        if not region:
            raise HTTPException(422, "Mouth not located. Include the open mouth and surrounding face.")
        method = "detected"

    else:
        # Same 30% rectangle as the image preview.
        w, h = round(width * 0.30), round(height * 0.30)
        region = (max(0, round(width * center_x - w / 2)), max(0, round(height * center_y - h / 2)), w, h)

    x, y, w, h = region
    roi = img[y:y+h, x:x+w]
    if min(roi.shape[:2]) < 12:
        raise HTTPException(422, "Target area too small. Move closer and retake the photo.")
    quality, guidance = engine._assess_image_quality(roi)
    if quality < 0.95:
        raise HTTPException(422, guidance)

    if modality == "jaundice":
        hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
        mask = cv2.inRange(hsv, (15, 30, 40), (38, 255, 255))
        value = round(100 * cv2.countNonZero(mask) / mask.size, 2)
        metric = "Yellow pixels in eye region (%)"
    else:
        lab = cv2.cvtColor(roi.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
        value = round(float(lab[:, :, 1].mean()), 3)
        metric = "Mean red–green color coordinate (CIELAB a*)"

    cv2.rectangle(img, (x, y), (x+w-1, y+h-1), (74, 176, 90), 2)
    instruction = "Show the photo to a clinician if you have a health concern."
    return {
        "screening_type": modality.upper(), "calculated_index": value, "biomarker": metric,
        "risk_level": "NOT_ASSESSED", "clinical_recommendation": instruction,
        "roi_localization_method": method, "quality_assessment": guidance,
        "annotated_image_base64": engine._encode_annotated_image(img),
        "abdm_fhir_report": {
            "resourceType": "Observation", "id": str(uuid4()), "status": "final",
            "code": {"text": metric}, "valueQuantity": {"value": value},
            "note": [{"text": f"Photo color observation only. Region: {method}. Disease risk was not assessed."}],
        },
    }


@router.post("/{modality}", response_model=VisionScreenResponse)
@limiter.limit("30/minute")
async def screen_photo(
    request: Request, modality: str, file: UploadFile = File(...),
    center_x: float = Query(0.5, ge=0.15, le=0.85),
    center_y: float = Query(0.5, ge=0.15, le=0.85),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    if modality not in {"anemia", "jaundice", "oral", "skin"}:
        raise HTTPException(404, "Unknown screening category.")
    result = measure_photo(_decode_image_file(await file.read()), modality, center_x, center_y)
    _log_screening_result(request, result, user)
    return VisionScreenResponse(**result)
