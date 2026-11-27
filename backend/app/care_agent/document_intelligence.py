"""
Medical Document Intelligence Engine for Sanjeevani AI Care.

Real Pipeline:
1. File validation (PDF, JPG, JPEG, PNG; magic-byte check; max 10 MB)
2. Page rendering & native text extraction (pypdf + pypdfium2)
3. Offline local OCR extraction via RapidOCR (rapidocr_onnxruntime) with line-level confidence scores
4. Exclusive OpenRouter interpretation & structured extraction (no fallback to Groq/Gemini/Sarvam)
5. Source provenance & hallucination cross-verification against extracted text
6. Uncertainty detection, simple-language explanation, user review/confirmation & non-medical task proposals
"""
import base64
import io
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
from PIL import Image

from app.care_agent.llm import interpret_medical_document_with_openrouter
from app.care_agent.openrouter_service import OpenRouterService
from app.care_agent.storage import CareAgentStorage

MAX_DOC_BYTES = 10 * 1024 * 1024  # 10 MB per document
ALLOWED_DOC_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}

_OCR_ENGINE = None


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get_ocr_engine():
    global _OCR_ENGINE
    if _OCR_ENGINE is None:
        from rapidocr_onnxruntime import RapidOCR
        _OCR_ENGINE = RapidOCR()
    return _OCR_ENGINE


def _run_rapidocr_on_rgb(img_rgb: np.ndarray) -> Dict[str, Any]:
    """Runs offline RapidOCR on an RGB numpy array and returns text lines + confidence telemetry."""
    try:
        ocr = _get_ocr_engine()
        img_bgr = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)
        res, _ = ocr(img_bgr)
        if not res:
            return {"text": "", "lines": [], "avg_confidence": 0.0, "low_confidence_lines": []}

        lines = []
        low_lines = []
        confs = []
        for entry in res:
            if not entry or len(entry) < 3:
                continue
            txt = str(entry[1] or "").strip()
            conf = float(entry[2] or 0.0)
            if txt:
                confs.append(conf)
                item = {"text": txt, "confidence": round(conf, 3)}
                lines.append(item)
                if conf < 0.78:
                    low_lines.append(item)

        avg_conf = round(sum(confs) / len(confs), 3) if confs else 0.0
        return {
            "text": "\n".join(x["text"] for x in lines),
            "lines": lines,
            "avg_confidence": avg_conf,
            "low_confidence_lines": low_lines,
        }
    except Exception as exc:
        return {
            "text": "",
            "lines": [],
            "avg_confidence": 0.0,
            "low_confidence_lines": [],
            "ocr_error": f"{type(exc).__name__}: {exc}",
        }


def _pil_to_data_url(pil_img: Image.Image, max_width: int = 1100, fmt: str = "JPEG") -> str:
    img = pil_img.convert("RGB")
    if img.width > max_width:
        ratio = max_width / float(img.width)
        img = img.resize((max_width, max(1, int(img.height * ratio))), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    if fmt == "PNG":
        img.save(buf, format="PNG")
        mime = "image/png"
    else:
        img.save(buf, format="JPEG", quality=82)
        mime = "image/jpeg"
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def validate_uploaded_file(filename: str, content: bytes) -> Dict[str, Any]:
    clean_name = os.path.basename(filename or "upload").strip() or "document"
    ext = os.path.splitext(clean_name)[1].lower()
    if ext not in ALLOWED_DOC_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext or 'unknown'}'. Upload only PDF, JPG, JPEG, or PNG medical documents."
        )
    if not content or len(content) == 0:
        raise ValueError(f"Uploaded file '{clean_name}' is empty (0 bytes).")
    if len(content) > MAX_DOC_BYTES:
        raise ValueError(
            f"Uploaded file '{clean_name}' exceeds the 10 MB limit ({round(len(content) / (1024 * 1024), 2)} MB)."
        )

    # Magic bytes verification prevents renamed malicious payloads
    if ext == ".pdf":
        if not content[:1024].lstrip().startswith(b"%PDF-"):
            raise ValueError(f"File '{clean_name}' has a .pdf extension but invalid PDF header bytes.")
        return {"filename": clean_name, "file_type": "pdf", "file_size": len(content)}

    if ext in (".jpg", ".jpeg"):
        if not content.startswith(b"\xff\xd8"):
            raise ValueError(f"File '{clean_name}' is not a valid JPEG image.")
        return {"filename": clean_name, "file_type": "jpeg", "file_size": len(content)}

    if ext == ".png":
        if not content.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError(f"File '{clean_name}' is not a valid PNG image.")
        return {"filename": clean_name, "file_type": "png", "file_size": len(content)}

    return {"filename": clean_name, "file_type": ext.lstrip("."), "file_size": len(content)}


def extract_pages_and_ocr(file_type: str, content: bytes) -> List[Dict[str, Any]]:
    """
    Processes either an image (JPG/PNG) or PDF page-by-page.
    Returns list of page dictionaries with preview thumbnails + text + OCR metrics.
    """
    pages: List[Dict[str, Any]] = []

    if file_type in ("jpg", "jpeg", "png"):
        try:
            pil_img = Image.open(io.BytesIO(content)).convert("RGB")
        except Exception as exc:
            raise ValueError(f"Corrupt or unreadable image file: {exc}")

        img_np = np.array(pil_img)
        ocr_out = _run_rapidocr_on_rgb(img_np)
        preview_url = _pil_to_data_url(pil_img, max_width=1200)
        thumb_url = _pil_to_data_url(pil_img, max_width=240)
        pages.append({
            "page_number": 1,
            "extraction_method": "rapidocr_image",
            "extracted_text": ocr_out["text"],
            "char_count": len(ocr_out["text"]),
            "ocr_avg_confidence": ocr_out["avg_confidence"],
            "low_confidence_lines": ocr_out["low_confidence_lines"][:12],
            "ocr_error": ocr_out.get("ocr_error"),
            "preview_data_url": preview_url,
            "thumbnail_data_url": thumb_url,
            "width": pil_img.width,
            "height": pil_img.height,
        })
        return pages

    # PDF extraction via pypdf (text) + pypdfium2 (raster previews & scanned-page OCR fallback)
    import pypdf
    import pypdfium2 as pdfium

    try:
        reader = pypdf.PdfReader(io.BytesIO(content))
        pdf_doc = pdfium.PdfDocument(content)
    except Exception as exc:
        raise ValueError(f"Corrupt or unreadable PDF file: {exc}")

    num_pages = min(len(reader.pages), len(pdf_doc), 8)  # Bound max rendered pages per upload safely
    if num_pages == 0:
        raise ValueError("Uploaded PDF contains zero readable pages.")

    for idx in range(num_pages):
        native_text = (reader.pages[idx].extract_text() or "").strip()
        page_obj = pdf_doc[idx]
        bitmap = page_obj.render(scale=1.6)
        pil_page = bitmap.to_pil().convert("RGB")
        preview_url = _pil_to_data_url(pil_page, max_width=1100)
        thumb_url = _pil_to_data_url(pil_page, max_width=220)

        method = "native_pdf_text"
        extracted_text = native_text
        ocr_avg_conf = 1.0 if len(native_text) >= 40 else 0.0
        low_lines: List[Dict[str, Any]] = []
        ocr_err = None

        # Run OCR fallback when PDF page contains sparse/no selectable text (scanned PDF)
        if len(native_text) < 40:
            ocr_out = _run_rapidocr_on_rgb(np.array(pil_page))
            ocr_err = ocr_out.get("ocr_error")
            if ocr_out["text"]:
                extracted_text = (native_text + "\n" + ocr_out["text"]).strip() if native_text else ocr_out["text"]
                method = "ocr_scanned_pdf"
                ocr_avg_conf = ocr_out["avg_confidence"]
                low_lines = ocr_out["low_confidence_lines"][:12]

        pages.append({
            "page_number": idx + 1,
            "extraction_method": method,
            "extracted_text": extracted_text,
            "char_count": len(extracted_text),
            "ocr_avg_confidence": ocr_avg_conf,
            "low_confidence_lines": low_lines,
            "ocr_error": ocr_err,
            "preview_data_url": preview_url,
            "thumbnail_data_url": thumb_url,
            "width": pil_page.width,
            "height": pil_page.height,
        })

    return pages


def _cross_verify_fields_against_source(
    extracted_fields: List[Dict[str, Any]],
    pages: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Deterministic provenance check: validates each extracted field's label/value tokens
    against raw extracted page text and marks potential uncertainty if ungrounded.
    """
    page_text_map = {
        p["page_number"]: (p.get("extracted_text") or "").lower()
        for p in pages
    }
    all_text = "\n".join(page_text_map.values())

    verified_count = 0
    flagged_count = 0
    enriched_fields: List[Dict[str, Any]] = []

    for f in extracted_fields or []:
        item = dict(f)
        pnum = int(item.get("source_page") or 1)
        if pnum not in page_text_map:
            pnum = 1
        item["source_page"] = pnum

        target_text = page_text_map.get(pnum, all_text)
        value_tokens = [tok for tok in re.findall(r"[a-zA-Z0-9.]+", str(item.get("value") or "").lower()) if len(tok) >= 2]
        label_tokens = [tok for tok in re.findall(r"[a-zA-Z0-9]+", str(item.get("label") or "").lower()) if len(tok) >= 3]

        val_matched = any(tok in target_text or tok in all_text for tok in value_tokens) if value_tokens else False
        lbl_matched = any(tok in target_text or tok in all_text for tok in label_tokens) if label_tokens else False

        item["verified_in_source_text"] = bool(val_matched or lbl_matched)
        conf = float(item.get("confidence", 0.75))
        if not item["verified_in_source_text"] and all_text.strip():
            item["uncertainty_flag"] = True
            prev_reason = str(item.get("uncertainty_reason") or "").strip()
            item["uncertainty_reason"] = (
                f"{prev_reason}; value could not be directly matched verbatim in extracted page text — please verify on page {pnum}."
                if prev_reason
                else f"Extracted text could not be matched verbatim in OCR output on page {pnum}; please double-check original image."
            )
            conf = min(conf, 0.55)
        item["confidence"] = round(conf, 2)

        if item.get("verified_in_source_text"):
            verified_count += 1
        if item.get("uncertainty_flag"):
            flagged_count += 1
        enriched_fields.append(item)

    return {
        "fields": enriched_fields,
        "verification": {
            "total_fields": len(enriched_fields),
            "verified_in_source_count": verified_count,
            "flagged_uncertainty_count": flagged_count,
        },
    }


def _make_stage_entry(stage: str, status: str, detail: str) -> Dict[str, Any]:
    return {
        "stage": stage,
        "status": status,
        "detail": detail,
        "timestamp": _utc_now(),
    }


def process_and_analyze_document(
    storage: CareAgentStorage,
    session_id: str,
    filename: str,
    content: bytes,
    user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Runs the full verified Medical Document Intelligence pipeline and records truthful stage metrics.
    """
    doc_id = f"doc_{uuid.uuid4().hex[:10]}"
    stages: List[Dict[str, Any]] = [
        _make_stage_entry("document_uploaded", "completed", f"Received '{filename}' ({len(content)} bytes).")
    ]

    # 1. File validation
    try:
        meta = validate_uploaded_file(filename, content)
        stages.append(
            _make_stage_entry("validating_file", "completed", f"Validated {meta['file_type'].upper()} headers and size ({meta['file_size']} bytes).")
        )
    except ValueError as val_err:
        stages.append(_make_stage_entry("validating_file", "failed", str(val_err)))
        raise val_err

    # 2. Save initial document record honestly
    storage.save_document({
        "doc_id": doc_id,
        "session_id": session_id,
        "user_id": user_id,
        "filename": meta["filename"],
        "file_type": meta["file_type"],
        "file_size": meta["file_size"],
        "page_count": 1,
        "pages": [],
        "pipeline_status": "processing_document",
        "pipeline_stages": stages,
        "document_type": "uncertain",
        "classification_confidence": 0.0,
    })

    # 3. Document page rendering & deterministic OCR / PDF text extraction
    try:
        pages = extract_pages_and_ocr(meta["file_type"], content)
        total_chars = sum(p.get("char_count", 0) for p in pages)
        stages.append(
            _make_stage_entry(
                "processing_document",
                "completed",
                f"Prepared {len(pages)} document page preview(s) and thumbnails.",
            )
        )
        stages.append(
            _make_stage_entry(
                "extracting_text",
                "completed" if total_chars > 0 else "warning",
                f"Extracted {total_chars} character(s) across {len(pages)} page(s) via {', '.join({p['extraction_method'] for p in pages})}.",
            )
        )
    except Exception as ext_err:
        stages.append(_make_stage_entry("processing_document", "failed", str(ext_err)))
        storage.update_document(doc_id, {
            "pipeline_status": "failed",
            "pipeline_stages": stages,
            "error": str(ext_err),
        })
        raise ValueError(str(ext_err))

    # Collect OCR low-confidence alerts right away
    ocr_uncertainties: List[str] = []
    for p in pages:
        for low in p.get("low_confidence_lines") or []:
            ocr_uncertainties.append(
                f"Page {p['page_number']}: Low OCR confidence ({low['confidence']}) on text '{low['text'][:60]}'"
            )
        if p.get("char_count", 0) == 0:
            ocr_uncertainties.append(
                f"Page {p['page_number']}: Very little or no readable text detected locally (image may be blurry or handwritten)."
            )

    # 4. Exclusive OpenRouter AI classification & structured extraction
    openrouter = OpenRouterService(storage)
    or_status = openrouter.get_public_status()
    if not or_status["configured"]:
        stages.append(
            _make_stage_entry(
                "classifying_document",
                "blocked",
                "OpenRouter API key not configured in Sanjeevani AI Care — document pages & local OCR saved; configure OpenRouter to run AI structuring.",
            )
        )
        updated = storage.update_document(doc_id, {
            "pages": pages,
            "pipeline_status": "awaiting_openrouter_config",
            "pipeline_stages": stages,
            "uncertainties": ocr_uncertainties,
            "error": "OpenRouter API key required for AI document classification and structured extraction.",
        })
        storage.append_activity_log(
            session_id=session_id,
            stage="document_intelligence",
            tool_name="ocr_extractor",
            status="requires_attention",
            summary=f"Extracted local OCR/PDF text for '{meta['filename']}', paused before AI structuring (OpenRouter key missing).",
        )
        return updated

    # Attach rendered page images ONLY if model supports vision cleanly
    image_urls = [p["preview_data_url"] for p in pages[:2] if p.get("preview_data_url")]
    llm_res = interpret_medical_document_with_openrouter(
        raw_pages=pages,
        image_data_urls=image_urls,
        filename=meta["filename"],
        storage=storage,
    )

    if not llm_res.get("ok") or not isinstance(llm_res.get("parsed_json"), dict):
        err_detail = str(llm_res.get("error") or "OpenRouter document interpretation failed.")
        stages.append(_make_stage_entry("classifying_document", "failed", err_detail))
        updated = storage.update_document(doc_id, {
            "pages": pages,
            "pipeline_status": "openrouter_error",
            "pipeline_stages": stages,
            "uncertainties": ocr_uncertainties,
            "error": err_detail,
        })
        storage.append_activity_log(
            session_id=session_id,
            stage="document_intelligence",
            tool_name="openrouter_document_interpreter",
            status="failed",
            summary=err_detail,
        )
        return updated

    parsed = llm_res["parsed_json"]
    doc_type = str(parsed.get("document_type") or "uncertain").strip()
    valid_types = {
        "laboratory_report",
        "prescription",
        "discharge_summary",
        "doctors_note",
        "imaging_report",
        "general_health_document",
        "uncertain",
    }
    if doc_type not in valid_types:
        doc_type = "uncertain"
    class_conf = float(parsed.get("classification_confidence") or 0.65)
    if class_conf < 0.55:
        doc_type = "uncertain"

    cap_warns = llm_res.get("capability_warnings") or []
    stages.append(
        _make_stage_entry(
            "classifying_document",
            "completed",
            f"Classified as '{doc_type}' ({round(class_conf * 100)}%) via OpenRouter model '{llm_res.get('model')}'.",
        )
    )

    raw_fields = parsed.get("extracted_fields") or []
    verified_bundle = _cross_verify_fields_against_source(raw_fields, pages)
    enriched_fields = verified_bundle["fields"]
    source_verification = verified_bundle["verification"]
    source_verification["model_used"] = llm_res.get("model")
    source_verification["capability_warnings"] = cap_warns

    stages.append(
        _make_stage_entry(
            "extracting_structured_info",
            "completed",
            f"Extracted {len(enriched_fields)} structured field(s) with page provenance.",
        )
    )

    combined_uncertainties = list(ocr_uncertainties)
    for u in parsed.get("uncertainties") or []:
        s = str(u).strip()
        if s and s not in combined_uncertainties:
            combined_uncertainties.append(s)
    for w in cap_warns:
        if w not in combined_uncertainties:
            combined_uncertainties.append(w)

    stages.append(
        _make_stage_entry(
            "reviewing_uncertainties",
            "warning" if combined_uncertainties else "completed",
            f"Flagged {len(combined_uncertainties)} uncertainty / verification note(s) for user confirmation.",
        )
    )

    summary_obj = parsed.get("summary") or {}
    summary_payload = {
        "facts_verified": [str(x) for x in (summary_obj.get("facts_verified") or [])][:8],
        "simple_explanation": str(summary_obj.get("simple_explanation") or ""),
        "questions_for_doctor": [str(q) for q in (summary_obj.get("questions_for_doctor") or [])][:6],
        "safety_notice": str(
            summary_obj.get("safety_notice")
            or "This plain-language summary describes uploaded document text only and is NOT a clinical diagnosis or prescription."
        ),
        "classification_reason": str(parsed.get("classification_reason") or ""),
    }
    stages.append(
        _make_stage_entry("preparing_summary", "completed", "Prepared separated Source Facts vs. Plain-Language Explanation & Doctor Questions.")
    )

    # Filter proposed tasks through deterministic safety bounds
    raw_tasks = parsed.get("proposed_tasks") or []
    safe_proposed_tasks = []
    for t in raw_tasks[:5]:
        title = str(t.get("title") or "").strip()[:180]
        if not title:
            continue
        if any(bad in title.lower() for bad in ("prescribe", "change dose", "stop taking", "antibiotic")):
            continue
        safe_proposed_tasks.append({
            "title": title,
            "description": str(t.get("description") or "Review verified document information safely.")[:350],
            "tool_name": t.get("tool_name") if t.get("tool_name") in {"checklist_generation", "reminder_preparation", "task_creation", "summary_generation"} else "checklist_generation",
            "priority": t.get("priority") if t.get("priority") in {"low", "medium", "high"} else "medium",
        })

    if not safe_proposed_tasks:
        safe_proposed_tasks = [
            {
                "title": f"Build Doctor-Visit Question List from {meta['filename']}",
                "description": "Compile verified extracted findings and questions into a printable clinician checklist.",
                "tool_name": "checklist_generation",
                "priority": "medium",
            },
            {
                "title": f"Prepare Follow-Up Review Reminder for {meta['filename']}",
                "description": "Save a pending in-app review reminder before your upcoming clinic visit.",
                "tool_name": "reminder_preparation",
                "priority": "medium",
            },
        ]

    stages.append(
        _make_stage_entry("proposing_actions", "completed", f"Proposed {len(safe_proposed_tasks)} non-medical follow-up task(s) awaiting user review & confirmation.")
    )

    updated = storage.update_document(doc_id, {
        "pages": pages,
        "pipeline_status": "ready_for_review",
        "pipeline_stages": stages,
        "document_type": doc_type,
        "classification_confidence": round(class_conf, 2),
        "extracted_fields": enriched_fields,
        "uncertainties": combined_uncertainties,
        "source_verification": source_verification,
        "summary": summary_payload,
        "proposed_tasks": safe_proposed_tasks,
        "error": None,
    })

    storage.append_activity_log(
        session_id=session_id,
        stage="document_intelligence",
        tool_name="openrouter_document_interpreter",
        status="completed",
        summary=f"Analyzed '{meta['filename']}' ({doc_type}) with {len(enriched_fields)} extracted fields via OpenRouter.",
    )
    return updated


def create_synthetic_demo_document(
    storage: CareAgentStorage,
    session_id: str,
    scenario: str = "lab_report",
    user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Generates an explicitly labelled synthetic Demo A medical document image + full traced pipeline
    for live presentations when no user file or OpenRouter key is configured.
    """
    doc_id = f"doc_demo_{uuid.uuid4().hex[:8]}"

    if scenario == "prescription":
        filename = "DEMO_A_Sample_Prescription.png"
        doc_type = "prescription"
        sample_lines = [
            "SYNTHETIC DEMO PRESCRIPTION (NOT REAL)",
            "Clinic: Demo Community Health Center",
            "1. Tab Metformin 500 mg - 1 tab after dinner x 30 days",
            "2. Tab Paracetamol 500 mg - SOS if fever >100F",
            "3. Drink clean warm water & rest",
            "Follow-up: Review in OPD after 2 weeks",
        ]
        extracted_fields = [
            {
                "field_group": "medication",
                "label": "Metformin 500 mg (As Written)",
                "value": "1 tablet",
                "unit": "",
                "reference_range": "",
                "frequency": "Once daily after dinner",
                "duration": "30 days",
                "instructions": "As written on sample sheet (Sanjeevani never alters doses)",
                "source_page": 1,
                "source_excerpt": "Tab Metformin 500 mg - 1 tab after dinner x 30 days",
                "confidence": 0.94,
                "uncertainty_flag": False,
                "uncertainty_reason": "",
                "verified_in_source_text": True,
            },
            {
                "field_group": "medication",
                "label": "Paracetamol 500 mg (As Written)",
                "value": "SOS if fever >100F",
                "unit": "",
                "reference_range": "",
                "frequency": "SOS (Unclear max daily frequency on scan)",
                "duration": "Not documented in original",
                "instructions": "Confirm exact max daily tablets & duration with clinician/pharmacist",
                "source_page": 1,
                "source_excerpt": "Tab Paracetamol 500 mg - SOS if fever >100F",
                "confidence": 0.68,
                "uncertainty_flag": True,
                "uncertainty_reason": "Duration and maximum daily limit not written verbatim on sample image.",
                "verified_in_source_text": True,
            },
        ]
        uncertainties = [
            "DEMO SIMULATION NOTICE: Synthetic presentation prescription — not real patient medical data.",
            "Page 1: Paracetamol duration and maximum daily limit were omitted on the handwritten note; confirm with pharmacist/doctor.",
        ]
        summary = {
            "facts_verified": [
                "Sample lists Tab Metformin 500 mg (once daily after dinner for 30 days) on Page 1.",
                "Sample lists Tab Paracetamol 500 mg SOS if fever >100F with missing duration on Page 1.",
            ],
            "simple_explanation": "This demonstration prescription lists two medicines and suggests an OPD follow-up in 2 weeks. Confirm exact Paracetamol limits with your doctor or pharmacist.",
            "questions_for_doctor": [
                "What is the safe maximum daily limit and duration for the SOS fever medicine?",
                "Should I repeat fasting blood tests before the 2-week follow-up visit?",
            ],
            "safety_notice": "SYNTHETIC DEMO OUTPUT: Summarizes synthetic text only. Never alters or prescribes medications.",
            "classification_reason": "Synthetic demo prescription with written tablet schedule.",
        }
    else:
        filename = "DEMO_A_Sample_Lab_Report.png"
        doc_type = "laboratory_report"
        sample_lines = [
            "SYNTHETIC DEMO LAB REPORT (NOT REAL)",
            "Complete Blood Count & Glycemic Screen",
            "Hemoglobin (Hb): 10.6 g/dL   [Ref: 12.0 - 15.5 g/dL]",
            "HbA1c: 6.1 %                  [Ref: 4.0 - 5.6 %]",
            "Fasting Glucose: 108 mg/dL    [Ref: 70 - 99 mg/dL]",
            "Platelet Count: 210,000 /uL   [Unfaded scan blur on unit]",
        ]
        extracted_fields = [
            {
                "field_group": "lab_result",
                "label": "Hemoglobin (Hb)",
                "value": "10.6",
                "unit": "g/dL",
                "reference_range": "12.0 - 15.5 g/dL",
                "source_page": 1,
                "source_excerpt": "Hemoglobin (Hb): 10.6 g/dL [Ref: 12.0 - 15.5 g/dL]",
                "confidence": 0.96,
                "uncertainty_flag": False,
                "uncertainty_reason": "",
                "verified_in_source_text": True,
            },
            {
                "field_group": "lab_result",
                "label": "HbA1c",
                "value": "6.1",
                "unit": "%",
                "reference_range": "4.0 - 5.6 %",
                "source_page": 1,
                "source_excerpt": "HbA1c: 6.1 % [Ref: 4.0 - 5.6 %]",
                "confidence": 0.93,
                "uncertainty_flag": False,
                "uncertainty_reason": "",
                "verified_in_source_text": True,
            },
            {
                "field_group": "lab_result",
                "label": "Platelet Count",
                "value": "210,000",
                "unit": "/uL (partially blurred)",
                "reference_range": "Not documented in original",
                "source_page": 1,
                "source_excerpt": "Platelet Count: 210,000 /uL",
                "confidence": 0.64,
                "uncertainty_flag": True,
                "uncertainty_reason": "Reference range missing from sample printout and unit slightly blurred; confirm printed lab sheet.",
                "verified_in_source_text": True,
            },
        ]
        uncertainties = [
            "DEMO SIMULATION NOTICE: Synthetic presentation lab report — not real patient medical data.",
            "Page 1: Platelet Count reference range is omitted in original sample; confirm printed lab bounds.",
        ]
        summary = {
            "facts_verified": [
                "Hemoglobin documented as 10.6 g/dL (printed range 12.0 - 15.5 g/dL) on Page 1.",
                "HbA1c documented as 6.1 % (printed range 4.0 - 5.6 %) on Page 1.",
                "Platelet Count documented as 210,000 without reference range on Page 1.",
            ],
            "simple_explanation": "On this sample report, Hemoglobin appears slightly below the printed lab range and HbA1c/Fasting Glucose sit slightly above the printed normal range. Share this report with a clinician to understand what it means for you.",
            "questions_for_doctor": [
                "Should I repeat Hemoglobin or check iron/B12 levels at my next visit?",
                "What diet and physical activity follow-up do you advise for HbA1c 6.1%?",
            ],
            "safety_notice": "SYNTHETIC DEMO OUTPUT: Plain-language overview only — does NOT diagnose anemia or diabetes.",
            "classification_reason": "Synthetic demo laboratory biomarker report.",
        }

    # Generate clean visual image preview for the synthetic sample so Left Panel zoom/page viewer looks sharp
    canvas = np.full((520, 760, 3), 248, dtype=np.uint8)
    cv2.rectangle(canvas, (18, 18), (742, 502), (18, 59, 50), 2)
    cv2.rectangle(canvas, (18, 18), (742, 72), (18, 59, 50), -1)
    cv2.putText(canvas, "SANJEEVANI AI CARE - SYNTHETIC DEMO DOCUMENT", (36, 52), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (255, 255, 255), 2)
    y = 125
    for line in sample_lines:
        cv2.putText(canvas, line, (40, y), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (30, 41, 59), 2)
        y += 55
    pil_img = Image.fromarray(canvas)
    preview_url = _pil_to_data_url(pil_img, max_width=1000)
    thumb_url = _pil_to_data_url(pil_img, max_width=240)

    pages = [{
        "page_number": 1,
        "extraction_method": "demo_synthetic_sample",
        "extracted_text": "\n".join(sample_lines),
        "char_count": sum(len(x) for x in sample_lines),
        "ocr_avg_confidence": 0.96,
        "low_confidence_lines": [],
        "preview_data_url": preview_url,
        "thumbnail_data_url": thumb_url,
        "width": 760,
        "height": 520,
    }]

    stages = [
        _make_stage_entry("document_uploaded", "completed", f"Loaded synthetic Demo A sample '{filename}'."),
        _make_stage_entry("validating_file", "completed", "Demo sample validated (synthetic non-PHI payload)."),
        _make_stage_entry("processing_document", "completed", "Rendered sample document page preview."),
        _make_stage_entry("extracting_text", "completed", "Loaded synthetic page text tokens."),
        _make_stage_entry("classifying_document", "completed", f"Demo classified as '{doc_type}'."),
        _make_stage_entry("extracting_structured_info", "completed", f"Populated {len(extracted_fields)} structured demo fields with Page 1 provenance."),
        _make_stage_entry("reviewing_uncertainties", "warning", f"Flagged {len(uncertainties)} demo confirmation items."),
        _make_stage_entry("preparing_summary", "completed", "Prepared separated Demo Facts vs. Simple Explanation."),
        _make_stage_entry("proposing_actions", "completed", "Proposed 2 non-medical preparation tasks for approval."),
    ]

    proposed_tasks = [
        {
            "title": f"Generate Clinician Question Checklist from {filename}",
            "description": "Organize extracted sample observations and confirmation questions into an approval-ready checklist.",
            "tool_name": "checklist_generation",
            "priority": "high",
        },
        {
            "title": "Prepare Pre-Visit Review Reminder",
            "description": "Schedule a pending in-app reminder to carry printed reports and questions to your appointment.",
            "tool_name": "reminder_preparation",
            "priority": "medium",
        },
    ]

    doc = storage.save_document({
        "doc_id": doc_id,
        "session_id": session_id,
        "user_id": user_id,
        "filename": filename,
        "file_type": "png",
        "file_size": 14200,
        "page_count": 1,
        "pages": pages,
        "pipeline_status": "ready_for_review",
        "pipeline_stages": stages,
        "document_type": doc_type,
        "classification_confidence": 0.95,
        "extracted_fields": extracted_fields,
        "uncertainties": uncertainties,
        "source_verification": {
            "total_fields": len(extracted_fields),
            "verified_in_source_count": len(extracted_fields),
            "flagged_uncertainty_count": sum(1 for x in extracted_fields if x.get("uncertainty_flag")),
            "simulated_demo": True,
        },
        "summary": summary,
        "proposed_tasks": proposed_tasks,
        "is_demo": True,
    })

    storage.append_activity_log(
        session_id=session_id,
        stage="document_intelligence",
        tool_name="demo_document_simulator",
        status="completed",
        summary=f"Loaded synthetic Demo A '{filename}' for review & confirmation.",
        detail={"simulated": True},
    )
    return doc
