from math import floor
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

def _suggest_selection(targets, width, height, x, y, edge):
    """Offer the nearest fitting square for review without measuring it."""
    shortest = min(width, height)
    options = []
    for tx, ty, tw, th in targets:
        side = min(edge, tw, th)
        if side < 12 or side < floor(shortest * 0.01 + 0.5):
            continue
        left = max(tx, min(tx + tw - side, x + (edge - side) // 2))
        top = max(ty, min(ty + th - side, y + (edge - side) // 2))
        distance = (2 * (left - x) + side - edge)**2 + (2 * (top - y) + side - edge)**2
        options.append((distance, {
            "x": (left + side / 2) * 100 / width,
            "y": (top + side / 2) * 100 / height,
            "size": max(1, side * 100 / shortest),
        }))
    return min(options, key=lambda item: item[0])[1] if options else None


def measure_photo(img: np.ndarray, modality: str, center_x: float = 0.5, center_y: float = 0.5,
                  sample_size: Optional[float] = None) -> dict:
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

    if sample_size is not None:
        # Match the square drawn on the original, uncropped photo. Never silently
        # substitute a different eye, the entire face, or a clipped rectangle.
        # Round half pixels upward, as Math.round does in the preview.
        edge = floor(min(width, height) * sample_size + 0.5)
        x = floor(width * center_x - edge / 2 + 0.5)
        y = floor(height * center_y - edge / 2 + 0.5)
        if x < 0 or y < 0 or x + edge > width or y + edge > height:
            raise HTTPException(422, "Keep the whole selection inside the photo.")
        targets = [region]
        if modality in ("anemia", "jaundice"):
            targets = [eyes.get(key) for key in ("left_eye", "right_eye", "primary_eye") if eyes.get(key)]
        if modality != "skin":
            if not any(x >= tx and y >= ty and x + edge <= tx + tw and y + edge <= ty + th
                       for tx, ty, tw, th in targets):
                suggestion = _suggest_selection(targets, width, height, x, y, edge)
                if not suggestion:
                    raise HTTPException(422, "Detected area too small. Move closer and retake the photo.")
                raise HTTPException(422, {
                    "message": "Selection outside detected area. Reposition or shrink the square.",
                    "suggestion": suggestion,
                })
        region = x, y, edge, edge
        method = "selected" if modality == "skin" else "verified_selection"

    x, y, w, h = region
    roi = img[y:y+h, x:x+w]
    if min(roi.shape[:2]) < 12:
        raise HTTPException(422, "Target area too small. Move closer and retake the photo.")
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    if np.mean((gray >= 250) | (gray <= 5)) > 0.1:
        raise HTTPException(422, "Too much glare or shadow in the selection. Use even daylight.")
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
        "sample_pixels": {"x": x, "y": y, "width": w, "height": h},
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
    center_x: float = Query(0.5, ge=0, le=1),
    center_y: float = Query(0.5, ge=0, le=1),
    sample_size: Optional[float] = Query(None, ge=0.01, le=0.5),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    if modality not in {"anemia", "jaundice", "oral", "skin"}:
        raise HTTPException(404, "Unknown screening category.")
    if sample_size is None and not (0.15 <= center_x <= 0.85 and 0.15 <= center_y <= 0.85):
        raise HTTPException(422, "Keep the selection inside the photo.")
    result = measure_photo(_decode_image_file(await file.read()), modality, center_x, center_y, sample_size)
    _log_screening_result(request, result, user)
    return VisionScreenResponse(**result)
