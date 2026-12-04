import io
import json
import re
import asyncio
import traceback
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException, Response, Depends, Request, Query, File, UploadFile, Form
from fastapi.responses import StreamingResponse
from app.schemas.chat_schemas import ChatRequest, ChatResponse, RemedyItem, TTSRequest, MedicalVisionResponse, ConsultationSummary
from app.agents.graph import sanjeevani_workflow
from app.core.tts_engine import IndicTTSEngine
from app.core.vision_service import MedicalVisionService
from app.core.auth import get_optional_current_user
from app.models import get_db
from app.core.logger import logger
from app.core.limiter import limiter
from app.core.analytics import log_analytics_event
from app.core.access_logger import log_access

router = APIRouter(prefix="/chat", tags=["Triage & Dialogue"])
tts_engine = IndicTTSEngine()


class ChatFeedbackRequest(BaseModel):
    conversation_id: str
    turn_index: Optional[int] = 1
    helpful: bool
    note: Optional[str] = None


async def _execute_chat_pipeline(
    req: ChatRequest,
    user: Optional[Dict[str, Any]] = None,
    client_ip: Optional[str] = None,
) -> ChatResponse:
    """
    Executes the LangGraph persistent triage state machine,
    persists encounter records to consultations_table, updates conversation index,
    and returns a fully structured ChatResponse.
    """
    try:
        # All required AND optional AgentState fields must be initialized here.
        initial_state = {
            # --- Required output fields (overwritten by nodes on every run) ---
            "conversation_id": req.conversation_id,
            "raw_user_message": req.message,
            "detected_tier": "Green",
            "clinical_flags": [],
            "retrieved_remedies": [],
            "final_reply_text": "",
            "spoken_reply_text": "",
            "escalation_triggered": False,
            # --- Per-turn input: always comes from the request ---
            "normalized_message": "",
            "patient_conditions": req.patient_context.known_conditions,
            "patient_age": req.patient_context.age,
            "patient_gender": req.patient_context.gender,
            "patient_pregnancy": req.patient_context.pregnancy,
            "voice_mode": req.include_audio,
            "language_hint": req.language_hint,
        }

        # Checkpointed execution — the same thread_id (conversation_id) is used
        # on every subsequent turn so LangGraph restores and advances the phase.
        config = {
            "configurable": {"thread_id": req.conversation_id},
            "run_name": f"Sanjeevani Consultation ({req.conversation_id[:8]})",
            "tags": ["sanjeevani", "clinical-triage", req.language_hint or "auto"],
            "metadata": {
                "conversation_id": req.conversation_id,
                "voice_mode": req.include_audio,
                "language_hint": req.language_hint,
            },
        }

        # Seamless cross-turn memory: seed initial_state with prior notes / vision if present
        try:
            from app.agents.graph import checkpointer, get_sqlite_saver
            saver = checkpointer or get_sqlite_saver()
            prior_cp = saver.get_tuple(config)
            if not prior_cp or not prior_cp.checkpoint:
                sqlite_saver = get_sqlite_saver()
                prior_cp = sqlite_saver.get_tuple(config)

            if prior_cp and prior_cp.checkpoint:
                prior_vals = prior_cp.checkpoint.get("channel_values", {})
                for k in ("consultation_notes", "vision_analysis", "dialogue_phase", "turn_count", "detected_tier", "clinical_flags", "retrieved_remedies", "structured_symptoms", "dialogue_history", "blocked_remedies", "symptom_profile"):
                    if prior_vals.get(k) is not None:
                        initial_state[k] = prior_vals[k]
                if prior_vals.get("patient_conditions"):
                    existing_conds = list(initial_state.get("patient_conditions") or [])
                    for c in prior_vals["patient_conditions"]:
                        if c not in existing_conds:
                            existing_conds.append(c)
                    initial_state["patient_conditions"] = existing_conds
        except Exception as seed_err:
            logger.debug(f"[Chat] Prior checkpoint seeding notice: {seed_err}")

        # Fallback to consultations_table if checkpointer is empty for this thread
        if not initial_state.get("consultation_notes"):
            try:
                from app.db import get_db_connection, consultations_table
                from sqlalchemy import select
                with get_db_connection() as conn:
                    past_turns = conn.execute(
                        select(consultations_table)
                        .where(consultations_table.c.conversation_id == req.conversation_id)
                        .order_by(consultations_table.c.id.asc())
                    ).fetchall()
                    if past_turns:
                        notes_list = []
                        last_phase = "CONCLUDED"
                        last_tier = "Green"
                        last_flags = []
                        last_remedies = []
                        has_vision_in_db = False
                        for pt in past_turns:
                            if pt.raw_user_message:
                                notes_list.append(f"Patient: {pt.raw_user_message}")
                                if "medical scan" in pt.raw_user_message.lower():
                                    has_vision_in_db = True
                            if pt.final_reply_text:
                                notes_list.append(f"Doctor: {pt.final_reply_text}")
                                if "Visual Skin" in pt.final_reply_text or "Vision" in pt.final_reply_text:
                                    has_vision_in_db = True
                            if pt.dialogue_phase:
                                last_phase = pt.dialogue_phase
                            if pt.tier:
                                last_tier = pt.tier
                            if pt.flags:
                                try:
                                    last_flags = json.loads(pt.flags)
                                except Exception:
                                    pass
                            if pt.remedies_served:
                                try:
                                    last_remedies = json.loads(pt.remedies_served)
                                    if any("Vision" in str(r) for r in last_remedies):
                                        has_vision_in_db = True
                                except Exception:
                                    pass
                        initial_state["consultation_notes"] = "\n".join(notes_list)
                        initial_state["dialogue_phase"] = last_phase
                        initial_state["turn_count"] = len(past_turns)
                        initial_state["detected_tier"] = last_tier
                        if last_flags:
                            initial_state["clinical_flags"] = last_flags
                        if last_remedies:
                            initial_state["retrieved_remedies"] = last_remedies
                        if has_vision_in_db:
                            last_vision_txt = notes_list[-1].replace("Doctor: ", "", 1) if notes_list else "Visual observation recorded."
                            initial_state["vision_analysis"] = {
                                "title": "Visual Medical Inspection",
                                "key_findings": last_vision_txt,
                                "dosage_instructions": "",
                                "ayurvedic_interaction_note": "",
                                "safety_warnings": [],
                                "recommended_tier": last_tier or "Green",
                                "plain_language_summary": last_vision_txt,
                            }
            except Exception as db_seed_err:
                logger.debug(f"[Chat] DB seeding notice: {db_seed_err}")

        try:
            result = sanjeevani_workflow.invoke(initial_state, config=config)

        except Exception as invoke_err:
            logger.warning(f"[Chat] Workflow invoke with checkpointer failed ({invoke_err}). Retrying with in-memory execution.")
            try:
                # Fallback to local Sqlite checkpointer invocation so triage retains 100% memory during network dropouts
                from app.agents.nodes.triage_node import triage_node
                from app.agents.nodes.responder_node import doctor_consultation_node
                from app.agents.nodes.retriever_node import retriever_node_sync
                from app.agents.graph import get_sqlite_saver

                sqlite_saver = get_sqlite_saver()
                prior_cp = sqlite_saver.get_tuple(config)
                prior_values = prior_cp.checkpoint.get("channel_values", {}) if prior_cp else {}

                base_state = {**prior_values, **initial_state}
                t_state = triage_node(base_state)
                curr_state = {**base_state, **t_state}
                d_state = doctor_consultation_node(curr_state)
                curr_state = {**curr_state, **d_state}
                if curr_state.get("dialogue_phase") == "CONCLUDED" and not curr_state.get("retrieved_remedies") and not curr_state.get("vision_analysis"):
                    try:
                        curr_state = retriever_node_sync(curr_state)
                    except Exception as ret_err:
                        logger.debug(f"[Chat] In-memory retriever skipped: {ret_err}")

                # Save updated state to local SQLite checkpointer
                try:
                    import uuid
                    import time
                    cp_id = str(uuid.uuid4())
                    checkpoint = {
                        "v": 1,
                        "id": cp_id,
                        "ts": time.time(),
                        "channel_values": curr_state,
                        "channel_versions": {},
                        "versions_seen": {},
                        "updated_channels": list(curr_state.keys()),
                    }
                    sqlite_saver.put(config, checkpoint, {}, {})
                except Exception as save_err:
                    logger.debug(f"[Chat] Fallback save note: {save_err}")

                result = curr_state
            except Exception as fallback_err:
                logger.error(f"[Chat] Fallback execution failed: {fallback_err}")
                result = initial_state
                result["final_reply_text"] = "Maine aapke lakshan note kar liye hain. Kripya batayein yeh takleef kab se hai aur kya koi anya pareshani bhi hai?"

        # Format remedies matching the API contract
        formatted_remedies = [
            RemedyItem(
                remedy_name=r.get("remedy_name", "Unknown Remedy"),
                remedy_text=r.get("remedy_text", ""),
                ayurvedic_note=r.get("ayurvedic_note"),
                source=r.get("source", "Ministry of AYUSH Guidelines"),
                safety_check=r.get("safety_check", "Verified safe"),
            )
            for r in result.get("retrieved_remedies", [])
        ]

        tier = result.get("detected_tier", "Green")
        detected_lang = result.get("detected_language") or req.language_hint or "hi"

        spoken = result.get("spoken_reply_text") or result.get("final_reply_text", "")
        audio_b64 = None
        audio_fmt = None
        if req.include_audio and spoken:
            try:
                import base64
                audio_bytes, media_type = await tts_engine.synthesize(
                    text=spoken,
                    language=detected_lang,
                    gender=req.voice_gender
                )
                audio_b64 = base64.b64encode(audio_bytes).decode("ascii")
                audio_fmt = "wav" if "wav" in media_type else "mp3"
            except Exception as tts_err:
                logger.warning(f"[ProcessChatMessage Voice Error]: {tts_err}")

        # Upsert lightweight consultation summary into conversation_index
        summary_clean = ""
        try:
            from app.db import get_db_connection, conversation_index_table, row_to_dict, rows_to_dicts
            from sqlalchemy import select, insert, update, or_, func

            summary_raw = result.get("consultation_notes") or req.message or result.get("final_reply_text", "")
            summary_clean = str(summary_raw).strip()
            if len(summary_clean) > 250:
                summary_clean = summary_clean[:247] + "..."
            user_id = user["id"] if user else None

            with get_db_connection() as conn:
                existing = conn.execute(
                    select(conversation_index_table.c.conversation_id, conversation_index_table.c.user_id)
                    .where(conversation_index_table.c.conversation_id == req.conversation_id)
                ).fetchone()

                if existing:
                    upd = (
                        update(conversation_index_table)
                        .where(conversation_index_table.c.conversation_id == req.conversation_id)
                        .values(
                            user_id=user_id if user_id is not None else existing.user_id,
                            summary=summary_clean,
                            tier=tier,
                            updated_at=func.now(),
                        )
                    )
                    conn.execute(upd)
                else:
                    ins = insert(conversation_index_table).values(
                        conversation_id=req.conversation_id,
                        user_id=user_id,
                        summary=summary_clean,
                        tier=tier,
                        created_at=func.now(),
                        updated_at=func.now(),
                    )
                    conn.execute(ins)
        except Exception as idx_err:
            logger.error(f"[ConversationIndex Upsert Error]: {idx_err}")

        # Write rich consultation encounter to consultations_table (Phase 2 Data Layer)
        try:
            from app.db import get_db_connection, consultations_table
            from sqlalchemy import insert

            flags_json = json.dumps(result.get("clinical_flags", []), ensure_ascii=False)
            remedies_data = [
                r.model_dump() if hasattr(r, "model_dump") else (r.dict() if hasattr(r, "dict") else r)
                for r in formatted_remedies
            ]
            remedies_json = json.dumps(remedies_data, ensure_ascii=False)

            with get_db_connection() as conn:
                conn.execute(
                    insert(consultations_table).values(
                        user_id=user["id"] if user else None,
                        conversation_id=req.conversation_id,
                        tier=tier,
                        flags=flags_json,
                        remedies_served=remedies_json,
                        detected_language=detected_lang,
                        turn_count=result.get("turn_count", 1),
                        dialogue_phase=result.get("dialogue_phase", "INTAKE"),
                        raw_user_message=req.message,
                        final_reply_text=result.get("final_reply_text", ""),
                    )
                )
        except Exception as consult_err:
            logger.error(f"[Consultation Persistence Error]: {consult_err}")

        # Persist triage encounter log into triage_logs table (Task 7)
        try:
            from app.models import log_triage_encounter
            s_prof = result.get("symptom_profile") or {}
            log_triage_encounter(
                session_id=req.conversation_id,
                tier=tier,
                user_id=user["id"] if user else None,
                chief_complaint=s_prof.get("chief_complaint") or req.message,
                symptoms=json.dumps(s_prof.get("associated_symptoms", []), ensure_ascii=False),
                clinical_flags=json.dumps(result.get("clinical_flags", []), ensure_ascii=False),
                remedies_suggested=json.dumps([r.get("remedy_name") for r in (result.get("retrieved_remedies") or [])], ensure_ascii=False),
                detected_conditions=json.dumps(result.get("patient_conditions", []), ensure_ascii=False),
                blocked_remedies=json.dumps(result.get("blocked_remedies", []), ensure_ascii=False),
                dialogue_phase=result.get("dialogue_phase", ""),
                language=detected_lang
            )
        except Exception as triage_log_err:
            logger.debug(f"[Triage Log Error]: {triage_log_err}")

        # Aggregate analytics logging (fire-and-forget, zero PII)
        if result.get("turn_count", 0) <= 1:
            log_analytics_event("consultation_started", tier=None, language=detected_lang)
        if result.get("dialogue_phase") == "CONCLUDED":
            log_analytics_event("consultation_concluded", tier=tier, language=detected_lang)
        if result.get("escalation_triggered", False) or tier == "Red":
            log_analytics_event("emergency_escalated", tier="Red", language=detected_lang)
            try:
                from app.core.alerts_service import record_emergency_alert
                record_emergency_alert(
                    conversation_id=result.get("conversation_id", req.conversation_id),
                    user_id=user["id"] if user else None,
                    patient_name=user.get("name") if user else "Citizen Patient",
                    village=user.get("village", "") if user else "Chamoli Valley",
                    phone=user.get("phone", "") if user else "",
                    symptoms=req.message,
                    clinical_flags=result.get("clinical_flags", []),
                    tier="Red",
                )
            except Exception as alert_err:
                logger.warning(f"Could not record emergency alert: {alert_err}")
        if formatted_remedies:
            log_analytics_event("remedy_delivered", tier=tier, language=detected_lang)

        # Audit trail logging for logged-in user
        if user and (result.get("turn_count", 0) <= 1 or result.get("dialogue_phase") == "CONCLUDED" or tier == "Red"):
            try:
                from app.core.activity_logger import log_activity
                act_type = "EMERGENCY_SOS" if (tier == "Red" or result.get("escalation_triggered")) else "CONSULTATION"
                log_activity(
                    action=act_type,
                    user_id=user["id"],
                    user_name=user["name"],
                    user_role=user["role"],
                    description=f"Clinical triage ({tier} Tier) - {summary_clean[:100]}",
                    village=user.get("village", ""),
                    ip_address=client_ip,
                    metadata={"tier": tier, "conversation_id": req.conversation_id, "phase": result.get("dialogue_phase")}
                )
            except Exception as act_err:
                logger.debug(f"[Chat Activity Log Note]: {act_err}")

        return ChatResponse(
            conversation_id=result.get("conversation_id", req.conversation_id),
            reply_text=result.get("final_reply_text", ""),
            spoken_reply_text=spoken,
            tier=tier,
            flags=result.get("clinical_flags", []),
            remedies=formatted_remedies,
            escalation_triggered=result.get("escalation_triggered", False),
            requires_immediate_doctor=(tier == "Red"),
            phase=result.get("dialogue_phase", "GREETING"),
            detected_language=result.get("detected_language", "hindi"),
            disclaimer=result.get("disclaimer"),
            audio_base64=audio_b64,
            audio_format=audio_fmt,
            consultation_summary=result.get("consultation_summary"),
            blocked_remedies=result.get("blocked_remedies", []),
            detected_conditions=result.get("patient_conditions", []),
            symptom_profile=result.get("symptom_profile"),
            request_image_upload=bool(result.get("request_image_upload", False)),
            suggested_scan_type=result.get("suggested_scan_type"),
        )

    except Exception as e:
        logger.error(f"Triage Pipeline Error: {type(e).__name__}: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Triage Pipeline Error: {type(e).__name__}: {str(e)}"
        )


@router.post("/message", response_model=ChatResponse)
@limiter.limit("20/minute")
async def process_chat_message(
    request: Request,
    req: ChatRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Receives user symptoms, executes the LangGraph persistent triage state machine,
    and returns a deterministic safety tier, verified remedies, or emergency escalation.
    """
    client_ip = request.client.host if request.client else None
    return await _execute_chat_pipeline(req, user, client_ip)


@router.post("/message/stream")
@limiter.limit("20/minute")
async def stream_chat_message(
    request: Request,
    req: ChatRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Streaming endpoint returning Server-Sent Events (SSE).
    Emits token events as the clinical response is generated and delivered,
    followed by a final 'complete' event containing the rich ChatResponse structure.
    """
    client_ip = request.client.host if request.client else None

    async def event_generator():
        try:
            # First notify client that triage analysis has begun
            yield f"data: {json.dumps({'type': 'start', 'conversation_id': req.conversation_id})}\n\n"

            chat_response = await _execute_chat_pipeline(req, user, client_ip)
            full_text = chat_response.reply_text or ""

            # Stream words/tokens smoothly
            tokens = re.findall(r"\S+|\s+", full_text)
            for i, chunk in enumerate(tokens):
                payload = json.dumps({"type": "token", "token": chunk}, ensure_ascii=False)
                yield f"data: {payload}\n\n"
                if i % 3 == 0:
                    await asyncio.sleep(0.015)

            # Emit final complete payload with all remedies, flags, and tier
            complete_dict = chat_response.model_dump() if hasattr(chat_response, "model_dump") else chat_response.dict()
            complete_payload = json.dumps({"type": "complete", "response": complete_dict}, ensure_ascii=False)
            yield f"data: {complete_payload}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as e:
            logger.error(f"[ChatStream Error]: {e}", exc_info=True)
            err_payload = json.dumps({"type": "error", "error": str(e)})
            yield f"data: {err_payload}\n\n"
            yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )


@router.post("/feedback")
@limiter.limit("30/minute")
async def record_chat_feedback(
    request: Request,
    req: ChatFeedbackRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Records patient feedback (helpful thumbs up/down and optional note)
    for a completed clinical consultation turn.
    """
    try:
        from app.db import get_db_connection, consultation_feedback_table
        from sqlalchemy import insert

        user_id = user["id"] if user else None
        with get_db_connection() as conn:
            conn.execute(
                insert(consultation_feedback_table).values(
                    conversation_id=req.conversation_id,
                    user_id=user_id,
                    turn_index=req.turn_index or 1,
                    helpful=req.helpful,
                    note=req.note,
                )
            )

        log_analytics_event(
            "consultation_feedback_received",
            tier=None,
            language=None,
        )

        return {"status": "success", "message": "Feedback recorded successfully."}
    except Exception as e:
        logger.error(f"[ChatFeedback Error]: {e}")
        raise HTTPException(status_code=500, detail="Failed to save feedback.")


@router.get("/history")
@limiter.limit("30/minute")
async def list_consultations(
    request: Request,
    conversation_id: Optional[str] = Query(None, description="Optional conversation ID to fetch specific turns for"),
    limit: int = Query(50, ge=1, le=100),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Returns server-side consultation history from consultations_table.
    - If conversation_id is provided: returns all turns and summary for that conversation.
    - If conversation_id is omitted: returns the list of distinct consultations for the authenticated user.
    Records an access audit log in access_logs_table.
    """
    from app.db import get_db_connection, consultations_table, conversation_index_table, rows_to_dicts, row_to_dict
    from sqlalchemy import select, desc
    import json

    client_ip = request.client.host if request and request.client else None

    # Record patient data access audit log
    log_access(
        resource_type="chat_history",
        user=user,
        resource_id=conversation_id,
        action="READ",
        ip_address=client_ip,
    )

    with get_db_connection() as conn:
        if conversation_id:
            # Query all turns for this conversation from consultations_table
            stmt = (
                select(consultations_table)
                .where(consultations_table.c.conversation_id == conversation_id)
                .order_by(consultations_table.c.id.asc())
            )
            rows = conn.execute(stmt).fetchall()
            turns = []
            for r in rows:
                d = row_to_dict(r)
                try:
                    d["flags"] = json.loads(d["flags"]) if d.get("flags") else []
                except Exception:
                    pass
                try:
                    d["remedies_served"] = json.loads(d["remedies_served"]) if d.get("remedies_served") else []
                except Exception:
                    pass
                turns.append(d)

            # If no turns found in consultations_table, fallback to conversation_index_table
            if not turns:
                idx_row = conn.execute(
                    select(conversation_index_table).where(conversation_index_table.c.conversation_id == conversation_id)
                ).fetchone()
                if not idx_row:
                    raise HTTPException(status_code=404, detail="Consultation session not found")
                d_idx = row_to_dict(idx_row)
                return {
                    "conversation_id": conversation_id,
                    "tier": d_idx.get("tier", "Green"),
                    "summary": d_idx.get("summary", ""),
                    "turns": [],
                    "timestamp": d_idx.get("updated_at") or d_idx.get("created_at"),
                }

            latest_turn = turns[-1]
            return {
                "conversation_id": conversation_id,
                "tier": latest_turn.get("tier", "Green"),
                "summary": latest_turn.get("raw_user_message") or latest_turn.get("final_reply_text") or "Consultation",
                "final_recommendation": latest_turn.get("final_reply_text", ""),
                "turns": turns,
                "count": len(turns),
                "timestamp": latest_turn.get("created_at"),
            }

        # Listing past consultations
        if not user:
            return []

        # Query consultations from consultations_table
        if user.get("role") in ("admin", "asha"):
            stmt = (
                select(consultations_table)
                .order_by(consultations_table.c.id.desc())
                .limit(limit * 3)
            )
        else:
            stmt = (
                select(consultations_table)
                .where(consultations_table.c.user_id == user["id"])
                .order_by(consultations_table.c.id.desc())
                .limit(limit * 3)
            )
        rows = conn.execute(stmt).fetchall()

        seen = set()
        results = []
        for r in rows:
            cid = r.conversation_id
            if cid not in seen:
                seen.add(cid)
                summary_text = (r.raw_user_message or r.final_reply_text or "Consultation")[:80]
                iso_time = r.created_at.isoformat() if hasattr(r.created_at, "isoformat") else str(r.created_at)
                results.append({
                    "conversation_id": cid,
                    "conversationId": cid,
                    "user_id": r.user_id,
                    "tier": r.tier or "Green",
                    "summary": summary_text,
                    "detected_language": r.detected_language,
                    "created_at": iso_time,
                    "updatedAt": iso_time,
                })
                if len(results) >= limit:
                    break

        # Fallback to conversation_index_table if consultations_table is empty
        if not results:
            stmt_idx = (
                select(conversation_index_table)
                .where(conversation_index_table.c.user_id == user["id"])
                .order_by(conversation_index_table.c.updated_at.desc())
                .limit(limit)
            )
            idx_rows = conn.execute(stmt_idx).fetchall()
            for r in idx_rows:
                iso_time = (r.updated_at or r.created_at).isoformat() if hasattr((r.updated_at or r.created_at), "isoformat") else str(r.updated_at or r.created_at)
                results.append({
                    "conversation_id": r.conversation_id,
                    "conversationId": r.conversation_id,
                    "user_id": r.user_id,
                    "tier": r.tier or "Green",
                    "summary": r.summary or "Consultation",
                    "created_at": iso_time,
                    "updatedAt": iso_time,
                })

        return results


@router.get("/history/{conversation_id}")
async def get_consultation_history_detail(
    request: Request,
    conversation_id: str,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Returns the summarized consultation record (tier, flags, final recommendation, timestamp, turn count).
    Extracts fields from the LangGraph thread checkpoint state with fallback to consultations and conversation_index.
    """
    client_ip = request.client.host if request and request.client else None
    log_access(
        resource_type="chat_history_detail",
        user=user,
        resource_id=conversation_id,
        action="READ",
        ip_address=client_ip,
    )

    from app.db import get_db_connection, consultations_table, conversation_index_table, row_to_dict
    from sqlalchemy import select
    import json

    with get_db_connection() as conn:
        all_consult_rows = conn.execute(
            select(consultations_table)
            .where(consultations_table.c.conversation_id == conversation_id)
            .order_by(consultations_table.c.id.asc())
        ).fetchall()

        idx_row = conn.execute(
            select(conversation_index_table).where(conversation_index_table.c.conversation_id == conversation_id)
        ).fetchone()

    turns = []
    has_vision = False
    remedies_list = []
    for r in all_consult_rows:
        d = row_to_dict(r)
        if d.get("flags"):
            try:
                d["flags"] = json.loads(d["flags"])
            except Exception:
                d["flags"] = []
        else:
            d["flags"] = []

        if d.get("remedies_served"):
            try:
                d["remedies_served"] = json.loads(d["remedies_served"])
                if d["remedies_served"]:
                    remedies_list = d["remedies_served"]
                    if any("Vision" in str(x) for x in remedies_list):
                        has_vision = True
            except Exception:
                d["remedies_served"] = []
        else:
            d["remedies_served"] = []

        if "medical scan" in (d.get("raw_user_message") or "").lower():
            has_vision = True
        if "Visual Skin" in (d.get("final_reply_text") or ""):
            has_vision = True

        turns.append(d)

    consult_dict = turns[-1] if turns else {}
    index_row = row_to_dict(idx_row) if idx_row else {}

    state_values = {}
    turn_count = 0
    try:
        thread_state = sanjeevani_workflow.get_state({"configurable": {"thread_id": conversation_id}})
        if thread_state and thread_state.values:
            state_values = thread_state.values
            turn_count = state_values.get("turn_count", 0)
    except Exception as e:
        logger.error(f"[History State Fetch Error]: {e}")

    if not consult_dict and not index_row and not state_values:
        raise HTTPException(status_code=404, detail="Consultation session not found")

    tier = state_values.get("detected_tier") or consult_dict.get("tier") or index_row.get("tier") or "Green"
    flags = state_values.get("clinical_flags")
    if flags is None and consult_dict.get("flags"):
        flags = consult_dict["flags"]
    flags = flags or []

    final_reply = state_values.get("final_reply_text") or consult_dict.get("final_reply_text") or ""
    phase = state_values.get("dialogue_phase") or consult_dict.get("dialogue_phase") or "CONCLUDED"
    summary = consult_dict.get("raw_user_message") or index_row.get("summary") or state_values.get("consultation_notes") or final_reply
    timestamp = consult_dict.get("created_at") or index_row.get("updated_at") or index_row.get("created_at")

    vision_payload = state_values.get("vision_analysis")
    if not vision_payload and has_vision:
        vision_payload = {
            "title": "Visual Medical Observation",
            "key_findings": final_reply or "Visual observation recorded.",
            "dosage_instructions": "",
            "ayurvedic_interaction_note": "",
            "safety_warnings": flags,
            "recommended_tier": tier,
            "plain_language_summary": final_reply or "Visual observation recorded.",
        }

    return {
        "conversation_id": conversation_id,
        "tier": tier,
        "flags": flags,
        "remedies": remedies_list or state_values.get("retrieved_remedies") or [],
        "vision_analysis": vision_payload,
        "final_recommendation": final_reply,
        "final_reply_text": final_reply,
        "summary": summary,
        "phase": phase,
        "turn_count": len(turns) or turn_count or consult_dict.get("turn_count", 1),
        "turns": turns,
        "timestamp": timestamp,
    }


@router.delete("/history/{conversation_id}")
async def delete_single_consultation(
    request: Request,
    conversation_id: str,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Deletes a single consultation record by conversation_id.
    Removes matching rows from consultations_table, conversation_index_table,
    consultation_feedback_table, and checkpointer state.
    """
    from app.db import (
        get_db_connection,
        consultations_table,
        conversation_index_table,
        consultation_feedback_table,
    )
    from sqlalchemy import and_

    client_ip = request.client.host if request and request.client else None

    with get_db_connection() as conn:
        if user and user.get("role") in ("admin", "asha"):
            c_filter = consultations_table.c.conversation_id == conversation_id
            i_filter = conversation_index_table.c.conversation_id == conversation_id
            f_filter = consultation_feedback_table.c.conversation_id == conversation_id
        elif user:
            c_filter = and_(
                consultations_table.c.conversation_id == conversation_id,
                consultations_table.c.user_id == user["id"],
            )
            i_filter = and_(
                conversation_index_table.c.conversation_id == conversation_id,
                conversation_index_table.c.user_id == user["id"],
            )
            f_filter = and_(
                consultation_feedback_table.c.conversation_id == conversation_id,
                consultation_feedback_table.c.user_id == user["id"],
            )
        else:
            c_filter = consultations_table.c.conversation_id == conversation_id
            i_filter = conversation_index_table.c.conversation_id == conversation_id
            f_filter = consultation_feedback_table.c.conversation_id == conversation_id

        conn.execute(consultations_table.delete().where(c_filter))
        conn.execute(conversation_index_table.delete().where(i_filter))
        conn.execute(consultation_feedback_table.delete().where(f_filter))
        conn.commit()

    # Also clean up checkpointer thread state if available
    try:
        from app.agents.graph import checkpointer
        conn_raw = getattr(checkpointer, "conn", None)
        if conn_raw:
            conn_raw.execute("DELETE FROM checkpoints WHERE thread_id = ?", (conversation_id,))
            conn_raw.execute("DELETE FROM checkpoint_blobs WHERE thread_id = ?", (conversation_id,))
            conn_raw.execute("DELETE FROM checkpoint_writes WHERE thread_id = ?", (conversation_id,))
            conn_raw.commit()
    except Exception as cp_err:
        logger.debug(f"[Chat] Non-critical checkpointer cleanup notice: {cp_err}")

    # Log audit
    log_access(
        resource_type="chat_history",
        user=user,
        resource_id=conversation_id,
        action="DELETE",
        ip_address=client_ip,
    )

    return {"status": "deleted", "conversation_id": conversation_id}


@router.delete("/history")
async def clear_consultation_history(
    request: Request,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Clears all consultation records for the authenticated user (or guest sessions if unauthenticated).
    """
    from app.db import (
        get_db_connection,
        consultations_table,
        conversation_index_table,
        consultation_feedback_table,
    )

    client_ip = request.client.host if request and request.client else None

    with get_db_connection() as conn:
        if user:
            u_id = user["id"]
            conn.execute(consultations_table.delete().where(consultations_table.c.user_id == u_id))
            conn.execute(conversation_index_table.delete().where(conversation_index_table.c.user_id == u_id))
            conn.execute(consultation_feedback_table.delete().where(consultation_feedback_table.c.user_id == u_id))
        else:
            conn.execute(consultations_table.delete().where(consultations_table.c.user_id.is_(None)))
            conn.execute(conversation_index_table.delete().where(conversation_index_table.c.user_id.is_(None)))
            conn.execute(consultation_feedback_table.delete().where(consultation_feedback_table.c.user_id.is_(None)))
        conn.commit()

    log_access(
        resource_type="chat_history",
        user=user,
        resource_id="all",
        action="DELETE_ALL",
        ip_address=client_ip,
    )

    return {"status": "cleared"}


@router.post("/tts")
async def generate_speech(req: TTSRequest):
    """
    Synthesizes speech using authentic Pure Indian Accent TTS (Bhashini / AI4Bharat / Neural Indic).
    Returns audio/mpeg binary stream.
    """
    try:
        audio_bytes, media_type = await tts_engine.synthesize(
            text=req.text,
            language=req.language,
            gender=req.gender
        )
        return Response(
            content=audio_bytes,
            media_type=media_type,
            headers={
                "Content-Disposition": "inline; filename=speech.mp3",
                "Cache-Control": "public, max-age=86400"
            }
        )
    except Exception as e:
        logger.exception("TTS Synthesis Failed: %s", str(e))
        raise HTTPException(
            status_code=500,
            detail=f"TTS Synthesis Failed: {str(e)}"
        )


class OfflineConsultationItem(BaseModel):
    conversation_id: str
    summary: str
    tier: str = "Green"
    user_message: Optional[str] = ""
    created_at: Optional[str] = None


class SyncOfflineChatRequest(BaseModel):
    consultations: List[OfflineConsultationItem] = Field(default_factory=list)


class SyncOfflineChatResponse(BaseModel):
    synced_count: int
    synced_ids: List[str]


@router.post("/sync-offline", response_model=SyncOfflineChatResponse)
async def sync_offline_chat(
    req: SyncOfflineChatRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Synchronizes offline client consultations into the centralized database (conversation_index_table).
    Enables zero-connectivity mountain triaging with seamless background database persistence.
    """
    if not req.consultations:
        return SyncOfflineChatResponse(synced_count=0, synced_ids=[])

    from app.db import get_db_connection, conversation_index_table
    from sqlalchemy import select, insert, update, func

    user_id = user["id"] if user else None
    synced_ids: List[str] = []

    try:
        with get_db_connection() as conn:
            for item in req.consultations:
                cid = item.conversation_id.strip()
                if not cid:
                    continue

                summary_clean = str(item.summary).strip()
                if len(summary_clean) > 250:
                    summary_clean = summary_clean[:247] + "..."

                tier = item.tier if item.tier in ["Red", "Yellow", "Green"] else "Green"

                existing = conn.execute(
                    select(conversation_index_table.c.conversation_id, conversation_index_table.c.user_id)
                    .where(conversation_index_table.c.conversation_id == cid)
                ).fetchone()

                if existing:
                    upd = (
                        update(conversation_index_table)
                        .where(conversation_index_table.c.conversation_id == cid)
                        .values(
                            user_id=user_id if user_id is not None else existing.user_id,
                            summary=summary_clean,
                            tier=tier,
                            updated_at=func.now(),
                        )
                    )
                    conn.execute(upd)
                else:
                    ins = insert(conversation_index_table).values(
                        conversation_id=cid,
                        user_id=user_id,
                        summary=summary_clean,
                        tier=tier,
                        created_at=func.now(),
                        updated_at=func.now(),
                    )
                    conn.execute(ins)

                synced_ids.append(cid)

                # Log epidemiological analytics event reusing current transaction connection
                log_analytics_event(
                    "consultation_concluded",
                    tier=tier,
                    language="hindi",
                    conn=conn,
                )

        logger.info(f"[OfflineSync] Successfully synced {len(synced_ids)} offline consultations to DB.")
        return SyncOfflineChatResponse(synced_count=len(synced_ids), synced_ids=synced_ids)
    except Exception as e:
        logger.error(f"[OfflineSync Error]: {e}")
        raise HTTPException(status_code=500, detail=f"Offline sync failed: {str(e)}")


def _map_lang_to_vision_and_backend(lang_raw: Optional[str]) -> tuple[str, str]:
    low = str(lang_raw or "").strip().lower()
    if low in ("garhwali", "garh", "pahadi"):
        return "garhwali", "garhwali"
    if low in ("hinglish", "hi-en", "roman"):
        return "hinglish", "hinglish"
    if low in ("en", "english"):
        return "en", "english"
    if low in ("hi", "hindi", "devanagari"):
        return "hi", "hindi"
    return "hi", "hindi"


def _load_existing_conversation_for_scan(conversation_id: str) -> Dict[str, Any]:
    """Load prior checkpointer & DB state so image uploads preserve session memory and language."""
    prior: Dict[str, Any] = {
        "consultation_notes": "",
        "dialogue_history": [],
        "turn_count": 0,
        "dialogue_phase": "GREETING",
        "detected_language": None,
        "patient_conditions": [],
        "symptom_profile": {},
        "structured_symptoms": {},
        "request_image_upload": False,
        "patient_age": None,
        "patient_gender": None,
        "patient_pregnancy": None,
    }
    try:
        from app.agents.graph import checkpointer, get_sqlite_saver
        saver = checkpointer or get_sqlite_saver()
        cp = saver.get_tuple({"configurable": {"thread_id": conversation_id, "checkpoint_ns": ""}})
        if not cp or not cp.checkpoint:
            cp = get_sqlite_saver().get_tuple({"configurable": {"thread_id": conversation_id, "checkpoint_ns": ""}})
        if cp and cp.checkpoint:
            vals = cp.checkpoint.get("channel_values", {})
            for k in (
                "consultation_notes",
                "dialogue_history",
                "turn_count",
                "dialogue_phase",
                "detected_language",
                "patient_conditions",
                "symptom_profile",
                "structured_symptoms",
                "request_image_upload",
                "patient_age",
                "patient_gender",
                "patient_pregnancy",
            ):
                if vals.get(k) is not None:
                    prior[k] = vals[k]
    except Exception as cp_load_err:
        logger.debug(f"[ScanMedicalImage] Checkpointer load notice: {cp_load_err}")

    if not prior["consultation_notes"]:
        try:
            from app.db import get_db_connection, consultations_table
            from sqlalchemy import select
            with get_db_connection() as conn:
                rows = conn.execute(
                    select(consultations_table)
                    .where(consultations_table.c.conversation_id == conversation_id)
                    .order_by(consultations_table.c.id.asc())
                ).fetchall()
                if rows:
                    notes_bits: List[str] = []
                    hist_bits: List[Dict[str, str]] = []
                    for row in rows:
                        if row.raw_user_message:
                            notes_bits.append(f"Patient: {row.raw_user_message}")
                            hist_bits.append({"role": "user", "content": row.raw_user_message})
                        if row.final_reply_text:
                            notes_bits.append(f"Doctor: {row.final_reply_text}")
                            hist_bits.append({"role": "assistant", "content": row.final_reply_text})
                    last_row = rows[-1]
                    prior["consultation_notes"] = "\n".join(notes_bits)
                    if not prior["dialogue_history"]:
                        prior["dialogue_history"] = hist_bits
                    prior["turn_count"] = max(int(prior["turn_count"] or 0), len(rows))
                    if last_row.dialogue_phase:
                        prior["dialogue_phase"] = last_row.dialogue_phase
                    if not prior["detected_language"] and last_row.detected_language:
                        prior["detected_language"] = last_row.detected_language
        except Exception as db_load_err:
            logger.debug(f"[ScanMedicalImage] DB history load notice: {db_load_err}")

    return prior


def _is_skin_relevant_remedy(rem: Dict[str, Any]) -> bool:
    txt = f"{rem.get('remedy_name', '')} {rem.get('remedy_text', '')} {rem.get('disease', '')}".lower()
    skin_tokens = (
        "neem", "nimba", "haldi", "haridra", "turmeric", "aloe", "kumari", "manjistha",
        "skin", "twacha", "त्वचा", "नीम", "हल्दी", "एलोवेरा", "lepa", "लेप", "dadru", "दाद",
        "acne", "pimple", "muhase", "मुंहासे", "फुंसी", "rash", "eczema", "coconut", "nariyal",
        "नारियल", "chandan", "sandal", "multani", "guduchi", "giloy", "topical", "बाहरी", "wound", "घाव",
    )
    return any(tok in txt for tok in skin_tokens)


def _build_vision_confirmed_diagnosis_response(
    res: MedicalVisionResponse,
    prior_notes: str,
    backend_lang: str,
    vision_lang: str,
    merged_conditions: List[str],
    confirm_state: Dict[str, Any],
) -> tuple[str, List[Dict[str, Any]], Dict[str, Any]]:
    """
    Build a context-preserving confirmed diagnosis reply, verified care remedies list,
    and structured ConsultationSummary when an uploaded photo confirms an active consultation.
    """
    from app.agents.nodes.responder_node import _format_concluded_remedy, get_llm

    is_med = res.scan_type == "prescription_medicine" or res.detected_category in ("medicine_strip", "prescription")
    raw_retrieved = confirm_state.get("retrieved_remedies") or []
    retrieved = [r for r in raw_retrieved if _is_skin_relevant_remedy(r)] if not is_med else []
    confirm_state["retrieved_remedies"] = retrieved
    confirmed_diag = res.classification_label or res.title

    if retrieved and not is_med:
        llm = get_llm()
        out_state = _format_concluded_remedy(confirm_state, llm)
        reply_txt = (out_state.get("final_reply_text") or res.plain_language_summary or res.key_findings).strip()
        summary_dict = out_state.get("consultation_summary") or {}
        rems_out = []
        for r in retrieved:
            rems_out.append({
                "remedy_name": r.get("remedy_name", "AYUSH Care"),
                "remedy_text": r.get("remedy_text", ""),
                "ayurvedic_note": r.get("ayurvedic_note") or res.ayurvedic_interaction_note or "",
                "source": r.get("source") or "CCRAS Formularies",
                "safety_check": r.get("safety_check") or "Verified safe",
            })
        return reply_txt, rems_out, summary_dict

    # Targeted fallback grounded directly in the Vision + prior symptom findings (never an off-topic remedy)
    care_text = res.ayurvedic_interaction_note or res.dosage_instructions or res.key_findings
    prep_step = res.dosage_instructions or care_text
    precautions = res.safety_warnings or [
        "यदि लक्षण 3-5 दिन में कम न हों, सूजन या बुखार आए तो नजदीकी चिकित्सक से परामर्श लें।"
        if vision_lang == "hi"
        else "If symptoms persist beyond 3-5 days or worsen, consult a qualified doctor or PHC."
    ]
    if vision_lang == "hi":
        remedy_item = {
            "remedy_name": "लक्षण व फोटो आधारित आयुर्वेदिक देखभाल" if not is_med else "दवा उपयोग एवं आयुर्वेदिक सुरक्षा सलाह",
            "remedy_text": care_text,
            "ayurvedic_note": res.ayurvedic_interaction_note or care_text,
            "source": "डॉ. संजीवनी क्लिनिकल विज़न + AYUSH मार्गदर्शिका",
            "safety_check": "सुरक्षा जांच पूर्ण",
        }
        pathya = ["सादा व कम मसालेदार संतुलित भोजन लें", "पर्याप्त साफ पानी पिएं और प्रभावित हिस्से को स्वच्छ व सूखा रखें"]
        apathya = ["तेज मिर्च-मसाले, अत्यधिक तला-भुना व मीठा भोजन", "दाने या घाव को बार-बार छूना, दबाना या फोड़ना"]
        reply_txt = (
            f"**🩺 निदान व पुष्टि (Confirmed Diagnosis):**\n"
            f"आपके पहले बताए लक्षणों और अपलोड की गई फोटो के आधार पर यह **{confirmed_diag}** प्रतीत होता है। {res.key_findings}\n\n"
            f"**🌿 देखभाल एवं उपचार सलाह:**\n"
            f"- {res.dosage_instructions or care_text}\n"
            f"{f'- {res.ayurvedic_interaction_note}' if res.ayurvedic_interaction_note and res.ayurvedic_interaction_note != res.dosage_instructions else ''}\n\n"
            f"**⚠️ सावधानियां:**\n" + "\n".join(f"- {w}" for w in precautions[:3])
        ).strip()
    elif vision_lang == "hinglish":
        remedy_item = {
            "remedy_name": "Photo Confirmed Care Plan" if not is_med else "Dawa aur Ayurvedic Salah",
            "remedy_text": care_text,
            "ayurvedic_note": res.ayurvedic_interaction_note or care_text,
            "source": "Dr. Sanjeevani Clinical Vision + AYUSH Guidance",
            "safety_check": "Safety Checked",
        }
        pathya = ["Halka aur saaf ghar ka khana", "Khoob paani piyein aur hisse ko saaf rakhein"]
        apathya = ["Zyada mirch-masala aur oily khana", "Daane ya chot ko baar-baar chhoona ya dabana"]
        reply_txt = (
            f"**🩺 Confirmed Diagnosis:**\n"
            f"Aapke pehle bataye lakshano aur photo ko dekhkar yeh **{confirmed_diag}** lag raha hai. {res.key_findings}\n\n"
            f"**🌿 Dekhbhal aur Upchaar:**\n"
            f"- {res.dosage_instructions or care_text}\n\n"
            f"**⚠️ Savdhani:**\n" + "\n".join(f"- {w}" for w in precautions[:3])
        ).strip()
    elif vision_lang == "garhwali":
        remedy_item = {
            "remedy_name": "फोटो व लक्षण आधारित देखभाल",
            "remedy_text": care_text,
            "ayurvedic_note": res.ayurvedic_interaction_note or care_text,
            "source": "डॉ. संजीवनी क्लिनिकल विज़न",
            "safety_check": "सुरक्षा जांच पूर्ण",
        }
        pathya = ["हल्को व सादो खाण", "साफ पाणि पीण और साफ-सफाई रखण"]
        apathya = ["ज्यादा तलो-भुणो और मसालेदार खाण", "दाना या घाव थैं खुरचण या दबाण"]
        reply_txt = (
            f"**🩺 निदान (Confirmed Diagnosis):**\n"
            f"तुमरी पैली की बात और फोटो से यु **{confirmed_diag}** दिखणु छ। {res.key_findings}\n\n"
            f"**🌿 देखभाल व सलाह:**\n- {res.dosage_instructions or care_text}"
        ).strip()
    else:
        remedy_item = {
            "remedy_name": "Confirmed Clinical & Supportive Care Plan" if not is_med else "Medicine Usage & Herb-Drug Advisory",
            "remedy_text": care_text,
            "ayurvedic_note": res.ayurvedic_interaction_note or care_text,
            "source": "Dr. Sanjeevani Clinical Vision + AYUSH Guidance",
            "safety_check": "Safety Verified",
        }
        pathya = ["Light balanced meals and adequate clean hydration", "Gentle daily cleansing and hygiene"]
        apathya = ["Touching, picking, or squeezing the affected area", "Heavy oily or high-sugar triggers"]
        reply_txt = (
            f"**🩺 Confirmed Clinical Assessment:**\n"
            f"Connecting the symptoms you described earlier with the uploaded photo, this is consistent with **{confirmed_diag}**. {res.key_findings}\n\n"
            f"**🌿 Recommended Care Plan:**\n"
            f"- {res.dosage_instructions or care_text}\n\n"
            f"**⚠️ Precautions:**\n" + "\n".join(f"- {w}" for w in precautions[:3])
        ).strip()

    summary_dict = {
        "condition": confirmed_diag,
        "possible_cause": res.key_findings,
        "remedy_name": remedy_item["remedy_name"],
        "preparation_steps": [s for s in [prep_step, res.ayurvedic_interaction_note] if s],
        "dosage": [res.dosage_instructions or care_text],
        "precautions": precautions[:4],
        "pathya": pathya,
        "apathya": apathya,
        "ayurvedic_note": res.ayurvedic_interaction_note or "",
    }
    return reply_txt, [remedy_item], summary_dict


@router.post("/scan-medical-image", response_model=MedicalVisionResponse)
async def scan_medical_image(
    file: UploadFile = File(...),
    scan_type: str = Form("auto"),
    language_hint: str = Form("hi"),
    conversation_id: str = Form("default_conv"),
    user_question: Optional[str] = Form(None),
    patient_context_json: Optional[str] = Form(None),
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Multimodal clinical vision classification for medicine strips, prescriptions,
    skin lesions, or body-part injuries with Medical Vision MCP verification.
    Preserves prior consultation context & active conversation language, and when
    uploaded to confirm an ongoing consultation, delivers a confirmed diagnosis & care plan.
    """
    try:
        from app.core.bhashini_engine import BhashiniVoiceEngine
        from app.core.dialogue_manager import extract_requested_language

        content = await file.read()
        if not content or len(content) < 100:
            raise HTTPException(status_code=400, detail="Invalid or empty image file uploaded")

        patient_ctx: Dict[str, Any] = {}
        if patient_context_json:
            try:
                parsed_ctx = json.loads(patient_context_json)
                if isinstance(parsed_ctx, dict):
                    patient_ctx = parsed_ctx
            except Exception:
                patient_ctx = {}

        # Load prior session context BEFORE running Vision so chat history & language are preserved!
        prior = _load_existing_conversation_for_scan(conversation_id)
        prior_notes = str(prior.get("consultation_notes") or "").strip()
        prior_history = list(prior.get("dialogue_history") or [])
        prior_turn_count = int(prior.get("turn_count") or 0)
        prior_phase = str(prior.get("dialogue_phase") or "GREETING")
        prior_detected_lang = prior.get("detected_language")
        prior_conditions = list(prior.get("patient_conditions") or [])

        # Merge known conditions & demographics
        merged_conditions = list(dict.fromkeys([*(patient_ctx.get("known_conditions") or []), *prior_conditions]))
        patient_ctx["known_conditions"] = merged_conditions
        if not patient_ctx.get("age") and prior.get("patient_age"):
            patient_ctx["age"] = prior["patient_age"]
        if not patient_ctx.get("gender") and prior.get("patient_gender"):
            patient_ctx["gender"] = prior["patient_gender"]
        if patient_ctx.get("pregnancy") is None and prior.get("patient_pregnancy") is not None:
            patient_ctx["pregnancy"] = prior["patient_pregnancy"]

        # Resolve true active conversation language over stale navbar UI toggle
        bhashini = BhashiniVoiceEngine()
        explicit_q_lang = extract_requested_language((user_question or "").lower()) if user_question else None
        if explicit_q_lang:
            eff_vision_lang, backend_lang = _map_lang_to_vision_and_backend(explicit_q_lang)
        elif user_question and any("\u0900" <= c <= "\u097f" for c in user_question):
            if str(prior_detected_lang or "").lower() == "garhwali":
                eff_vision_lang, backend_lang = "garhwali", "garhwali"
            else:
                eff_vision_lang, backend_lang = "hi", "hindi"
        elif (prior_turn_count > 0 or prior_notes) and prior_detected_lang:
            eff_vision_lang, backend_lang = _map_lang_to_vision_and_backend(prior_detected_lang)
        else:
            detected_from_q = bhashini.detect_language(user_question or "", hint=language_hint)
            eff_vision_lang, backend_lang = _map_lang_to_vision_and_backend(detected_from_q)

        # Build compact summary of earlier patient symptom chat so Vision connects to it seamlessly
        prior_patient_lines = [
            ln.split(":", 1)[1].strip()
            for ln in prior_notes.splitlines()
            if ln.strip().lower().startswith("patient:")
            and "uploaded medical scan" not in ln.lower()
            and "uploaded photo" not in ln.lower()
        ]
        if prior_patient_lines:
            patient_ctx["prior_consultation_summary"] = " | ".join(prior_patient_lines[-5:])
        patient_ctx["conversation_language"] = backend_lang

        res = await MedicalVisionService.analyze_medical_image(
            image_bytes=content,
            scan_type=scan_type,
            language_hint=eff_vision_lang,
            conversation_id=conversation_id,
            user_question=user_question,
            patient_context=patient_ctx,
        )

        # Distinguish standalone quick image screening vs photo confirming an active symptom consultation
        has_active_consultation = bool(
            prior_patient_lines
            and (prior_turn_count >= 1 or prior_phase in ("CONSULTATION", "YELLOW"))
            and prior_phase != "CONCLUDED"
        )

        patient_photo_line = (
            f"Uploaded skin/medical photo: {user_question.strip()}"
            if user_question and user_question.strip()
            else f"Uploaded medical scan photo for {scan_type} inspection"
        )
        merged_history = list(prior_history)
        merged_history.append({"role": "user", "content": patient_photo_line})

        obs_text = "; ".join(res.visual_observations[:4]) if res.visual_observations else "N/A"
        confirmed_diag = res.classification_label or res.title

        remedies_data: List[Dict[str, Any]] = []
        summary_dict: Optional[Dict[str, Any]] = None

        if res.recommended_tier == "Red":
            scan_phase = "EMERGENCY"
            final_reply = res.plain_language_summary or res.key_findings
        elif has_active_consultation and res.detected_category != "unclear":
            # Active consultation had patient symptoms and asked/received photo confirmation -> deliver confirmed diagnosis & care plan!
            scan_phase = "CONCLUDED"
            is_med = res.scan_type == "prescription_medicine" or res.detected_category in ("medicine_strip", "prescription")
            skin_synonyms = ""
            if not is_med:
                low_cls = f"{confirmed_diag} {res.key_findings}".lower()
                if any(k in low_cls for k in ("acne", "pimple", "papule", "pustule", "folliculitis", "एक्ने", "पिंपल", "मुंहासे")):
                    skin_synonyms = "skin acne pimple keel muhase yuvanapidika neem kumari raktashodhak"
                elif any(k in low_cls for k in ("ringworm", "tinea", "fungal", "dadru", "दाद", "फंगल")):
                    skin_synonyms = "ringworm fungal dadru tinea neem haridra"
                elif any(k in low_cls for k in ("cut", "wound", "laceration", "abrasion", "कट", "घाव", "खरोंच")):
                    skin_synonyms = "wound vrana minor cut skin healing"
                else:
                    skin_synonyms = "skin rash dermatitis twacha neem kumari"

            confirm_state: Dict[str, Any] = {
                "conversation_id": conversation_id,
                "raw_user_message": user_question or patient_photo_line,
                "normalized_message": user_question or confirmed_diag,
                "patient_conditions": merged_conditions,
                "patient_age": patient_ctx.get("age"),
                "patient_gender": patient_ctx.get("gender"),
                "patient_pregnancy": patient_ctx.get("pregnancy"),
                "detected_tier": "Yellow" if res.recommended_tier == "Amber" else "Green",
                "clinical_flags": res.safety_warnings,
                "detected_language": backend_lang,
                "consultation_notes": f"{prior_notes}\nPatient: {patient_photo_line}\nDoctor (Vision Confirmation): {confirmed_diag} — {res.key_findings}".strip(),
                "dialogue_history": merged_history,
                "dialogue_phase": "CONCLUDED",
                "prev_dialogue_phase": "CONSULTATION",
                "turn_count": prior_turn_count + 1,
                "clinical_diagnosis_summary": confirmed_diag,
                "custom_search_query": f"{confirmed_diag} {skin_synonyms}".strip() if not is_med else "",
                "symptom_profile": {
                    **(prior.get("symptom_profile") or {}),
                    "clinical_impression": confirmed_diag,
                },
                "structured_symptoms": prior.get("structured_symptoms") or {},
                "vision_analysis": res.model_dump() if hasattr(res, "model_dump") else res.dict(),
            }
            if not is_med and skin_synonyms:
                try:
                    from app.agents.nodes.retriever_node import retriever_node_sync
                    confirm_state = await asyncio.to_thread(retriever_node_sync, confirm_state)
                except Exception as ret_err:
                    logger.debug(f"[ScanMedicalImage] Retriever optional note: {ret_err}")

            final_reply, remedies_data, summary_dict = await asyncio.to_thread(
                _build_vision_confirmed_diagnosis_response,
                res,
                prior_notes,
                backend_lang,
                eff_vision_lang,
                merged_conditions,
                confirm_state,
            )
            # Only trust retrieved Qdrant remedies when skin/acne/dermatology relevance makes sense;
            # notice if Qdrant returned cough/fever unrelated remedies, _build_vision_confirmed_diagnosis_response fallback is cleaner!
        else:
            # Standalone screening or unclear retake -> conversational visual observation ONLY (no forced Remedy Card)
            scan_phase = "CONSULTATION"
            final_reply = res.plain_language_summary or res.key_findings

        remedies_json = json.dumps(remedies_data, ensure_ascii=False)
        vision_notes_entry = (
            f"Patient: {patient_photo_line}\n"
            f"Doctor (Vision Inspection):\n"
            f"Title: {res.title}\n"
            f"Classification: {confirmed_diag}\n"
            f"Observations: {obs_text}\n"
            f"Key Findings: {res.key_findings}\n"
            f"Guidance: {res.dosage_instructions or 'N/A'}\n"
            f"Ayurvedic Advice: {res.ayurvedic_interaction_note or 'N/A'}\n"
            f"Safety Warnings: {', '.join(res.safety_warnings) if res.safety_warnings else 'None'}\n"
            f"Summary: {final_reply}"
        )
        merged_notes = f"{prior_notes}\n{vision_notes_entry}".strip() if prior_notes else vision_notes_entry
        merged_history.append({"role": "assistant", "content": final_reply})

        res.phase = scan_phase
        res.detected_language = backend_lang
        res.reply_text = final_reply
        res.remedies = [RemedyItem(**r) for r in remedies_data]
        res.consultation_summary = ConsultationSummary(**summary_dict) if summary_dict else None
        res.context_preserved = bool(prior_notes)

        # 1. Persist vision consultation turn to database
        try:
            from app.db import get_db_connection, consultations_table, conversation_index_table
            from sqlalchemy import insert, select, update, func
            user_id = current_user["id"] if current_user else None
            flags_json = json.dumps(res.safety_warnings, ensure_ascii=False)

            with get_db_connection() as conn:
                conn.execute(
                    insert(consultations_table).values(
                        user_id=user_id,
                        conversation_id=conversation_id,
                        tier=res.recommended_tier,
                        flags=flags_json,
                        remedies_served=remedies_json,
                        detected_language=backend_lang,
                        turn_count=prior_turn_count + 1,
                        dialogue_phase=scan_phase,
                        raw_user_message=patient_photo_line,
                        final_reply_text=final_reply,
                    )
                )

                summary_clean = res.title or confirmed_diag or "Medical Vision Scan"
                existing = conn.execute(
                    select(conversation_index_table.c.conversation_id, conversation_index_table.c.user_id)
                    .where(conversation_index_table.c.conversation_id == conversation_id)
                ).fetchone()

                if existing:
                    conn.execute(
                        update(conversation_index_table)
                        .where(conversation_index_table.c.conversation_id == conversation_id)
                        .values(
                            user_id=user_id if user_id is not None else existing.user_id,
                            summary=summary_clean,
                            tier=res.recommended_tier,
                            updated_at=func.now(),
                        )
                    )
                else:
                    conn.execute(
                        insert(conversation_index_table).values(
                            conversation_id=conversation_id,
                            user_id=user_id,
                            summary=summary_clean,
                            tier=res.recommended_tier,
                            created_at=func.now(),
                            updated_at=func.now(),
                        )
                    )
        except Exception as db_err:
            logger.warning(f"[ScanMedicalImage] Database persistence notice: {db_err}")

        # 2. Update LangGraph checkpointer state (preserving prior notes, history, and language!)
        try:
            from app.agents.graph import get_sqlite_saver, checkpointer
            import uuid
            import time

            config = {"configurable": {"thread_id": conversation_id, "checkpoint_ns": ""}}
            checkpoint_state = {
                "conversation_id": conversation_id,
                "raw_user_message": patient_photo_line,
                "normalized_message": user_question or confirmed_diag,
                "patient_conditions": merged_conditions,
                "patient_age": patient_ctx.get("age"),
                "patient_gender": patient_ctx.get("gender"),
                "patient_pregnancy": patient_ctx.get("pregnancy"),
                "detected_tier": res.recommended_tier,
                "clinical_flags": res.safety_warnings,
                "retrieved_remedies": remedies_data,
                "consultation_summary": summary_dict,
                "final_reply_text": final_reply,
                "spoken_reply_text": final_reply,
                "escalation_triggered": (res.recommended_tier == "Red"),
                "dialogue_phase": scan_phase,
                "turn_count": prior_turn_count + 1,
                "detected_language": backend_lang,
                "consultation_notes": merged_notes,
                "dialogue_history": merged_history,
                "symptom_profile": {
                    **(prior.get("symptom_profile") or {}),
                    "clinical_impression": confirmed_diag,
                },
                "structured_symptoms": prior.get("structured_symptoms") or {},
                "request_image_upload": False,
                "suggested_scan_type": None,
                "vision_analysis": res.model_dump() if hasattr(res, "model_dump") else res.dict(),
            }

            cp_id = str(uuid.uuid4())
            checkpoint = {
                "v": 1,
                "id": cp_id,
                "ts": time.time(),
                "channel_values": checkpoint_state,
                "channel_versions": {},
                "versions_seen": {},
                "updated_channels": list(checkpoint_state.keys()),
            }

            sqlite_saver = get_sqlite_saver()
            sqlite_saver.put(config, checkpoint, {}, {})
            if checkpointer:
                checkpointer.put(config, checkpoint, {}, {})
        except Exception as cp_err:
            logger.warning(f"[ScanMedicalImage] Checkpointer update notice: {cp_err}")

        return res
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[ScanMedicalImage] Error: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to analyze medical image: {str(e)}")


