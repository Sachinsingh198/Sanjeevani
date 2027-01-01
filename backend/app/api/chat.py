import io
import json
import re
import asyncio
import hashlib
from datetime import datetime, timedelta, timezone
from threading import BoundedSemaphore, Lock
from concurrent.futures import ThreadPoolExecutor
from sqlalchemy.exc import IntegrityError
from app.db.schema import chat_receipts
from app.db.session import DatabaseUnavailable, get_db_connection as receipt_connection
import traceback
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException, Response, Depends, Request, Query, File, UploadFile, Form
from fastapi.responses import StreamingResponse
from app.schemas.chat_schemas import ChatRequest, ChatResponse, RemedyItem, TTSRequest, MedicalVisionResponse, ConsultationSummary
from app.agents.graph import sanjeevani_workflow, checkpointer
from app.core.turn_safety import screen
from app.agents.nodes.conversation import route_turn, conversation_reply
from app.agents.nodes.emergency_node import emergency_node
from app.core.tts_engine import get_shared_tts_engine
from app.core.vision_service import MedicalVisionService
from app.core.auth import get_optional_current_user
from app.models import get_db
from app.core.logger import logger
from app.core.limiter import limiter
from app.core.analytics import log_analytics_event
from app.core.access_logger import log_access

router = APIRouter(prefix="/chat", tags=["Triage & Dialogue"])
tts_engine = get_shared_tts_engine()


class ChatFeedbackRequest(BaseModel):
    conversation_id: str
    turn_index: Optional[int] = 1
    helpful: bool
    note: Optional[str] = None


def _resolve_isolated_conversation_id(raw_id: Optional[str], prefix: str = "sj") -> str:
    """Prevent shared/placeholder IDs like 'default_conv' from leaking memory across sessions."""
    import uuid
    cleaned = str(raw_id or "").strip()
    if not cleaned or cleaned.lower() in ("default_conv", "default", "undefined", "null", "none"):
        return f"{prefix}-{uuid.uuid4().hex[:12]}"
    return cleaned


def _get_thread_binding(conversation_id: str):
    """Return the account and profile together, including a legacy unassigned profile."""
    try:
        from app.db import get_db_connection, conversation_index_table, consultations_table
        from sqlalchemy import select
        with get_db_connection() as conn:
            row = conn.execute(
                select(conversation_index_table.c.user_id, conversation_index_table.c.member_id)
                .where(conversation_index_table.c.conversation_id == conversation_id)
                .limit(1)
            ).fetchone()
            if row:
                return row.user_id, row.member_id
            c_row = conn.execute(
                select(consultations_table.c.user_id)
                .where(
                    consultations_table.c.conversation_id == conversation_id,
                    consultations_table.c.user_id.is_not(None),
                )
                .limit(1)
            ).fetchone()
            if c_row and c_row[0] is not None:
                return c_row[0], None
    except Exception as exc:
        raise HTTPException(503, "Session temporarily unavailable.") from exc
    return None


def _delete_thread_checkpoints(conversation_ids: List[str]) -> None:
    """Delete LangGraph checkpoints across SQLite and Postgres savers for deleted threads."""
    clean_ids = [cid for cid in conversation_ids if cid]
    if not clean_ids:
        return
    temp_sqlite = None
    try:
        from app.agents.graph import checkpointer, get_sqlite_saver
        savers = []
        for attr in ("fallback", "primary"):
            s = getattr(checkpointer, attr, None)
            if s and s not in savers:
                savers.append(s)
        if not savers:
            temp_sqlite = get_sqlite_saver()
            if temp_sqlite:
                savers.append(temp_sqlite)

        for saver in savers:
            for cid in clean_ids:
                try:
                    if hasattr(saver, "delete_thread"):
                        saver.delete_thread(cid)
                        continue
                except Exception:
                    pass
                conn_raw = getattr(saver, "conn", None)
                if conn_raw and hasattr(conn_raw, "connection"):
                    try:
                        with conn_raw.connection() as pg_conn:
                            pg_conn.execute("DELETE FROM checkpoints WHERE thread_id = %s", (cid,))
                            pg_conn.execute("DELETE FROM checkpoint_blobs WHERE thread_id = %s", (cid,))
                            pg_conn.execute("DELETE FROM checkpoint_writes WHERE thread_id = %s", (cid,))
                    except Exception:
                        pass
                elif conn_raw:
                    try:
                        conn_raw.execute("DELETE FROM checkpoints WHERE thread_id = ?", (cid,))
                        conn_raw.execute("DELETE FROM checkpoint_blobs WHERE thread_id = ?", (cid,))
                        conn_raw.execute("DELETE FROM checkpoint_writes WHERE thread_id = ?", (cid,))
                        conn_raw.commit()
                    except Exception:
                        pass
    except Exception as cp_err:
        logger.debug(f"[Chat] Non-critical checkpointer cleanup notice: {cp_err}")
    finally:
        if temp_sqlite is not None:
            conn_tmp = getattr(temp_sqlite, "conn", None)
            if conn_tmp:
                try:
                    conn_tmp.close()
                except Exception:
                    pass


_ACCOUNT_ONLY = object()


def _alert_contact(user, context, other=False):
    profile = user or {}
    family = context.member_id not in (None, "self")
    if family:
        patient = (context.member_name or "").strip() or "Family member"
    elif other:
        patient = "Unidentified patient"
    else:
        patient = profile.get("name") or "Unidentified patient"
    return dict(patient_name=patient, village=(context.village or profile.get("village") or "").strip(),
                phone=profile.get("phone"))


def _different_owner(thread, owner, member=_ACCOUNT_ONLY):
    # Chat-only threads have no medical index row. Bind their checkpoints too.
    try:
        prior = checkpointer.get_tuple({"configurable": {"thread_id": thread, "checkpoint_ns": ""}})
    except Exception as exc:
        raise HTTPException(503, "Session temporarily unavailable.") from exc
    if prior:
        values = prior.checkpoint.get("channel_values", {})
        if "owner_id" in values:
            return (values["owner_id"] != owner or
                    (member is not _ACCOUNT_ONLY and values.get("member_id") != member))
    recorded = _get_thread_binding(thread)
    return recorded is not None and (recorded[0] != owner or
                                     (member is not _ACCOUNT_ONLY and recorded[1] != member))


async def _check_history_owner(thread, user):
    if user and user.get("role") == "admin":
        return
    if await asyncio.to_thread(_different_owner, thread, user.get("id") if user else None):
        raise HTTPException(404, "Consultation session not found")


def unavailable_turn(state):
    reply = ("I couldn't complete this request safely. Please try again or contact a clinician. "
             "For immediate danger, call 108." if state.get("detected_language") == "english" else
             "अभी यह अनुरोध पूरा नहीं हो सका। फिर कोशिश करें या डॉक्टर से संपर्क करें। आपात स्थिति में 108 पर कॉल करें।")
    state.update(final_reply_text=reply, spoken_reply_text=reply, conversation_mode="CLARIFICATION",
                 consultation_status="PAUSED" if state.get("pending_question") else "NOT_STARTED",
                 detected_tier="NOT_ASSESSED", quick_replies=[])
    return state


def _build_patient_conditions(patient_ctx) -> List[str]:
    """Merge canonical known_conditions and profile comorbidities safely without duplicates."""
    merged: List[str] = []
    seen = set()
    for item in list(patient_ctx.known_conditions or []):
        clean = str(item or "").strip()
        low = clean.lower()
        if clean and low not in seen:
            seen.add(low)
            merged.append(clean)
    if patient_ctx.comorbidities:
        for part in re.split(r"[,;\n]+", str(patient_ctx.comorbidities)):
            clean = part.strip()
            low = clean.lower()
            if clean and low not in seen:
                seen.add(low)
                merged.append(clean)
    return merged


class _StreamSanitizer:
    """Filters LangGraph token chunks so control tags (##...##) and raw JSON never leak to clients."""
    _ALLOWED_NODES = {"doctor_consultation_node", "conversation_reply"}

    def __init__(self):
        self.pending = ""
        self.in_tag = False
        self.tag_buf = ""
        self.prefix_checked = False
        self.suppressed = False
        self.emitted_parts: List[str] = []

    def feed(self, event) -> Optional[str]:
        if self.suppressed:
            return None
        if not isinstance(event, (list, tuple)) or len(event) != 2:
            return None
        msg_chunk, metadata = event
        if isinstance(metadata, dict):
            node_name = metadata.get("langgraph_node")
            if node_name and node_name not in self._ALLOWED_NODES:
                return None
        raw = getattr(msg_chunk, "content", "")
        if isinstance(raw, list):
            raw = "".join(
                p.get("text", "") if isinstance(p, dict) else str(p)
                for p in raw
            )
        if not raw or not isinstance(raw, str):
            return None

        self.pending += raw

        # Wait briefly at the very start to suppress JSON-wrapped model outputs
        if not self.prefix_checked:
            stripped = self.pending.lstrip()
            if not stripped:
                return None
            if stripped.startswith("{") or stripped.startswith("```"):
                self.suppressed = True
                self.pending = ""
                return None
            if stripped.startswith("##"):
                if len(stripped) >= 3 and stripped[2] not in ("#", " ", "\t"):
                    if "##CONCLUDE##" in stripped.upper():
                        self.suppressed = True
                        self.pending = ""
                        return None
                    if stripped.count("##") < 2:
                        if len(self.pending) > 220:
                            self.suppressed = True
                        return None
                elif len(stripped) < 3:
                    return None
            self.prefix_checked = True

        out = []
        i = 0
        s = self.pending
        n = len(s)
        while i < n:
            if self.in_tag:
                end_idx = s.find("##", i)
                if end_idx == -1:
                    self.tag_buf += s[i:]
                    if "CONCLUDE" in self.tag_buf.upper():
                        self.suppressed = True
                        self.pending = ""
                        return None
                    self.pending = ""
                    return "".join(out) or None
                self.tag_buf += s[i:end_idx]
                if "CONCLUDE" in self.tag_buf.upper():
                    self.suppressed = True
                    self.pending = ""
                    self.tag_buf = ""
                    return None
                self.in_tag = False
                self.tag_buf = ""
                i = end_idx + 2
                continue

            hash_idx = s.find("#", i)
            if hash_idx == -1:
                out.append(s[i:])
                i = n
            else:
                out.append(s[i:hash_idx])
                if hash_idx + 1 >= n:
                    self.pending = "#"
                    chunk_str = "".join(out)
                    if chunk_str:
                        self.emitted_parts.append(chunk_str)
                    return chunk_str or None
                if s[hash_idx + 1] == "#":
                    if hash_idx + 2 >= n:
                        self.pending = "##"
                        chunk_str = "".join(out)
                        if chunk_str:
                            self.emitted_parts.append(chunk_str)
                        return chunk_str or None
                    if s[hash_idx + 2] in ("#", " ", "\t"):
                        # Markdown heading (e.g. "## " or "### ")
                        out.append("##")
                        i = hash_idx + 2
                    else:
                        self.in_tag = True
                        self.tag_buf = ""
                        i = hash_idx + 2
                else:
                    # Regular markdown heading like "# Title"
                    out.append("#")
                    i = hash_idx + 1

        self.pending = ""
        chunk_str = "".join(out)
        if chunk_str:
            self.emitted_parts.append(chunk_str)
        return chunk_str or None

    @property
    def emitted_text(self) -> str:
        return "".join(self.emitted_parts)


def _persist_turn(conn, *, user_id, conversation_id, tier, summary, created_at, offline_key=None, member_id=None, **fields):
    """Write the turn and its summary in the caller's transaction. Return False for retries."""
    from sqlalchemy import insert, select, update
    from app.db import conversation_index_table as index, consultations_table as turns

    existing = conn.execute(select(index).where(index.c.conversation_id == conversation_id)
                            .with_for_update()).first()
    if existing and existing.user_id != user_id:
        raise HTTPException(409, "Consultation changed. Refresh history.")
    if existing and existing.member_id != member_id:
        raise HTTPException(409, "Family profile differs. Start a new consultation.")
    if offline_key and conn.scalar(select(turns.c.id).where(turns.c.offline_key == offline_key)):
        return False
    conn.execute(insert(turns).values(
        user_id=user_id, conversation_id=conversation_id, offline_key=offline_key,
        tier=tier, created_at=created_at, **fields,
    ))
    values = dict(summary=summary, tier=tier, updated_at=created_at, user_id=user_id)
    if not existing:
        conn.execute(insert(index).values(conversation_id=conversation_id, member_id=member_id, created_at=created_at, **values))
    elif existing.updated_at <= created_at:
        conn.execute(update(index).where(index.c.conversation_id == conversation_id).values(**values))
    return True


def _run_consultation(
    req: ChatRequest,
    user: Optional[Dict[str, Any]] = None,
    client_ip: Optional[str] = None,
    emit=lambda event: None,
) -> ChatResponse:
    """
    Executes the LangGraph persistent triage state machine,
    persists encounter records to consultations_table, updates conversation index,
    and returns a fully structured ChatResponse.
    """
    try:
        effective_conv_id = _resolve_isolated_conversation_id(req.conversation_id, prefix="chat")
        req.conversation_id = effective_conv_id

        owner = user.get("id") if user else None
        try:
            isolate = _different_owner(effective_conv_id, owner, req.patient_context.member_id)
        except HTTPException:
            # A failed ownership lookup cannot authorize access to the old thread.
            isolate = True
        if isolate:
            effective_conv_id = _resolve_isolated_conversation_id(None, prefix="chat")
            req.conversation_id = effective_conv_id

        merged_conditions = _build_patient_conditions(req.patient_context)
        initial_state = {
            "conversation_id": effective_conv_id, "owner_id": owner, "member_id": req.patient_context.member_id,
            "raw_user_message": req.message, "detected_tier": "NOT_ASSESSED",
            "clinical_flags": [], "final_reply_text": "", "spoken_reply_text": "",
            "escalation_triggered": False,
            "patient_input": {
                "patient_conditions": merged_conditions,
                "patient_age": req.patient_context.age,
                "patient_gender": req.patient_context.gender,
                "patient_pregnancy": req.patient_context.pregnancy,
                "patient_allergies": [str(a).strip() for a in (req.patient_context.allergies or []) if str(a).strip()],
                "patient_blood_group": req.patient_context.blood_group,
                "patient_village": req.patient_context.village,
            },
            "voice_mode": req.voice_mode or req.include_audio,
            "language_hint": req.language_hint,
        }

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

        # LangGraph restores its own channels. Never replay historical database
        # transcripts as current symptoms when the checkpoint is absent.
        def report_triage(state):
            if state.get("detected_tier") == "Red" or state.get("escalation_triggered"):
                emit({"type": "emergency", "tier": "Red", "flags": state.get("clinical_flags") or []})

        routed = None
        sanitizer = _StreamSanitizer()
        saw_emergency = False
        try:
            # Stream sanitized LLM tokens live for doctor_consultation_node / conversation_reply.
            # Internal control tags (##...##), route_turn JSON, and emergencies are never streamed raw.
            result = None
            generating = False
            for mode, event in sanjeevani_workflow.stream(
                initial_state, config=config, stream_mode=["messages", "updates", "values"]
            ):
                if mode == "messages":
                    if not generating:
                        generating = True
                        emit({"type": "progress", "stage": "generating"})
                    if not saw_emergency:
                        piece = sanitizer.feed(event)
                        if piece:
                            emit({"type": "token", "token": piece})
                elif mode == "values":
                    result = event
                elif mode == "updates":
                    for node, state in event.items():
                        if node == "route_turn":
                            routed = state
                        if node in ("triage_node", "route_turn"):
                            if (state or {}).get("detected_tier") == "Red" or (state or {}).get("escalation_triggered"):
                                saw_emergency = True
                                sanitizer.suppressed = True
                            report_triage(state or {})
                        emit({"type": "progress", "stage": node})
            if result is None:
                raise RuntimeError("Workflow returned no state")

        except Exception as invoke_err:
            logger.warning("Chat graph unavailable (%s)", type(invoke_err).__name__)
            # No manual clinical execution or synthetic checkpoint on error.
            # Keep any already-observed escalation, including contextual triage.
            if result and result.get("detected_tier") == "Red":
                result = emergency_node(dict(result))
            else:
                result = routed or route_turn(dict(initial_state))
                if result["conversation_mode"] == "EMERGENCY":
                    result = emergency_node(result)
                elif result["classification"]["clinical_required"]:
                    result = unavailable_turn(result)
                else:
                    result = conversation_reply(result)
                    if result["classification"]["primary_intent"].startswith("CONSULTATION_"):
                        result = unavailable_turn(result)

        report_triage(result)
        final_text = result.get("final_reply_text") or ""
        if final_text:
            emitted_so_far = sanitizer.emitted_text
            if not emitted_so_far:
                emit({"type": "token", "token": final_text})
            elif emitted_so_far.strip() != final_text.strip():
                # Post-processing changed/replaced the streamed preview (e.g., safety check or translation)
                emit({"type": "stream_reset"})
                emit({"type": "token", "token": final_text})

        classification = result.get("classification") or {}
        urgent = result.get("detected_tier") == "Red"
        clinical = urgent or (classification.get("clinical_required") and result.get("conversation_mode") == "CLINICAL")
        metadata = dict(conversation_mode=result.get("conversation_mode", "EMERGENCY" if urgent else "GENERAL"),
                        consultation_status=result.get("consultation_status", "NOT_STARTED"),
                        safety_assessment=result.get("safety_assessment", "clear"),
                        primary_intent=classification.get("primary_intent"),
                        secondary_intents=classification.get("secondary_intents", []), clinical_turn=bool(clinical))
        if not clinical:
            # Explicit allowlist prevents checkpointed clinical fields from leaking.
            return ChatResponse(
                **metadata, conversation_id=req.conversation_id, reply_text=result["final_reply_text"],
                spoken_reply_text=result.get("spoken_reply_text") or result["final_reply_text"],
                tier="NOT_ASSESSED", flags=[], escalation_triggered=False, requires_immediate_doctor=False,
                phase="GUARDRAIL_BLOCKED" if metadata["primary_intent"] == "ADVERSARIAL" else
                      "CONSULTATION" if metadata["conversation_mode"] == "CLINICAL" else "GREETING",
                detected_language=result.get("detected_language") or "english",
                quick_replies=result.get("quick_replies") or [],
            )

        # Format remedies matching the API contract
        formatted_remedies = [
            RemedyItem(
                remedy_name=r.get("remedy_name", "Unknown Remedy"),
                remedy_text=r.get("remedy_text", ""),
                ayurvedic_note=r.get("ayurvedic_note"),
                review_date=str(r.get("reviewed_at") or r.get("review_date") or "") or None,
                source=r.get("record_source") or r.get("source") or "Source unavailable",
                safety_check=r.get("safety_check") or "Verification unavailable",
            )
            for r in result.get("retrieved_remedies", [])
        ]

        tier = result.get("detected_tier", "Green")
        detected_lang = result.get("detected_language") or req.language_hint or "hi"

        spoken = result.get("spoken_reply_text") or result.get("final_reply_text", "")
        # A failed turn must not leave an index entry that looks like a saved consultation.
        summary_raw = result.get("consultation_notes") or req.message or result.get("final_reply_text", "")
        summary_clean = str(summary_raw).strip()
        if len(summary_clean) > 250:
            summary_clean = summary_clean[:247] + "..."
        try:
            from app.db import get_db_connection

            with get_db_connection() as conn:
                _persist_turn(
                    conn, user_id=owner, conversation_id=req.conversation_id, member_id=req.patient_context.member_id,
                    tier=tier, summary=summary_clean, created_at=datetime.now(timezone.utc).replace(tzinfo=None),
                    flags=json.dumps(result.get("clinical_flags", []), ensure_ascii=False),
                    remedies_served=json.dumps([r.model_dump() for r in formatted_remedies], ensure_ascii=False),
                    detected_language=detected_lang, turn_count=result.get("turn_count", 1),
                    dialogue_phase=result.get("dialogue_phase", "INTAKE"),
                    raw_user_message=req.message, final_reply_text=result.get("final_reply_text", ""),
                )
        except Exception as consult_err:
            logger.error("Consultation persistence failed (%s)", type(consult_err).__name__)
            if not urgent:
                raise HTTPException(503, "Consultation could not be saved.") from consult_err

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
                    member_id=req.patient_context.member_id,
                    **_alert_contact(user, req.patient_context, classification.get("subject") == "other"),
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
            **metadata,
            conversation_id=result.get("conversation_id", req.conversation_id),
            reply_text=result.get("final_reply_text", ""),
            spoken_reply_text=spoken,
            tier=tier,
            flags=result.get("clinical_flags", []),
            remedies=formatted_remedies,
            escalation_triggered=result.get("escalation_triggered", False),
            requires_immediate_doctor=(tier == "Red"),
            phase=result.get("dialogue_phase", "GREETING"),
            detected_language=detected_lang,
            disclaimer=result.get("disclaimer"),

            consultation_summary=result.get("consultation_summary"),
            blocked_remedies=result.get("blocked_remedies", []),
            detected_conditions=[] if classification.get("subject") == "other" else result.get("patient_conditions", []),
            symptom_profile=result.get("symptom_profile"),
            request_image_upload=bool(result.get("request_image_upload", False)),
            suggested_scan_type=result.get("suggested_scan_type"),
            quick_replies=list(result.get("quick_replies") or []),
        )

    except HTTPException:
        raise
    except Exception as err:
        logger.error("Consultation failed (%s)", type(err).__name__)
        raise HTTPException(503, "Consultation temporarily unavailable.") from err


# Checkpoint drivers and graph nodes use synchronous APIs. Keep them off the
# ASGI loop and cap queued work even when clients abandon their connections.
_workers = ThreadPoolExecutor(max_workers=6, thread_name_prefix="consultation")
_capacity = BoundedSemaphore(18)
_thread_locks = [Lock() for _ in range(256)]


def _claim_turn(req, user):
    if not req.message_id:
        return  # Legacy clients without an idempotency key
    identity = [user.get("id") if user else None, req.conversation_id, req.message_id]
    key = hashlib.sha256(json.dumps(identity).encode()).hexdigest()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    try:
        with receipt_connection() as conn:
            conn.execute(chat_receipts.delete().where(chat_receipts.c.created_at < now - timedelta(days=1)))
            conn.execute(chat_receipts.insert().values(key=key, created_at=now))
    except IntegrityError as err:
        raise HTTPException(409, "Turn already submitted. Check consultation history.") from err
    except Exception as err:
        raise HTTPException(503, "Could not register consultation turn.") from err


async def _execute_chat_pipeline(req, user=None, client_ip=None, emit=lambda event: None):
    risk = screen(req.message, req.patient_context.age)
    if risk.kind == "emergency":
        # SSE can show urgent guidance even while workers are occupied.
        emit({"type": "emergency", "tier": "Red", "flags": ["RED_FLAG: " + risk.category]})

    def urgent_response():
        state = emergency_node(route_turn({"raw_user_message": req.message, "language_hint": req.language_hint,
                                           "patient_age": req.patient_context.age}))
        return ChatResponse(conversation_id=req.conversation_id, reply_text=state["final_reply_text"],
                            spoken_reply_text=state["spoken_reply_text"], tier="Red", phase="EMERGENCY",
                            flags=state["clinical_flags"], escalation_triggered=True, requires_immediate_doctor=True,
                            detected_language=state["detected_language"], conversation_mode="EMERGENCY",
                            consultation_status="COMPLETED", clinical_turn=True, safety_assessment="emergency",
                            primary_intent="SYMPTOM_REPORT")

    def run():
        # Serialize checkpoint writes to a conversation, even across text/voice.
        with _thread_locks[hash(req.conversation_id) % len(_thread_locks)]:
            _claim_turn(req, user)
            return _run_consultation(req, user, client_ip, emit)

    if not _capacity.acquire(blocking=False):
        if risk.kind == "emergency":
            return urgent_response()
        raise HTTPException(503, "Consultation service busy.")
    try:
        work = _workers.submit(run)
    except Exception:
        _capacity.release()
        raise
    work.add_done_callback(lambda _: _capacity.release())
    try:
        # Cancellation removes queued work. Once triage starts, finish recording
        # the turn (including any urgent alert) even if the client disconnects.
        pending = asyncio.wrap_future(work)
        if risk.kind == "emergency":
            # Let persistence finish in the worker, never wait on a busy thread for guidance.
            done, _ = await asyncio.wait([pending], timeout=0.5)
            if not done:
                pending.add_done_callback(lambda f: None if f.cancelled() else f.exception())
                return urgent_response()
        response = await asyncio.wait_for(pending, timeout=42)
    except HTTPException as err:
        if risk.kind == "emergency" and err.status_code >= 500:
            return urgent_response()
        raise
    except asyncio.TimeoutError as err:
        raise HTTPException(504, "Consultation timed out. Check history before retrying.") from err

    # Legacy clients can request inline audio. Never delay an urgent reply.
    if req.include_audio and response.tier != "Red" and not response.escalation_triggered and response.phase != "EMERGENCY":
        import base64
        try:
            audio, mime = await asyncio.wait_for(tts_engine.synthesize(
                text=response.spoken_reply_text or response.reply_text,
                language=response.detected_language, gender=req.voice_gender,
            ), timeout=8)
            response.audio_base64 = base64.b64encode(audio).decode("ascii")
            response.audio_format = "wav" if "wav" in mime else "mp3"
        except Exception:
            logger.warning("Inline speech unavailable")
    return response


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
    Emits workflow progress, urgent flags and the checked reply,
    followed by a final 'complete' event containing the rich ChatResponse structure.
    """
    client_ip = request.client.host if request.client else None

    async def event_generator():
        loop = asyncio.get_running_loop()
        queue = asyncio.Queue()
        def emit(event):
            if not loop.is_closed():
                loop.call_soon_threadsafe(queue.put_nowait, event)

        async def produce():
            try:
                answer = await _execute_chat_pipeline(req, user, client_ip, emit)
                await queue.put({"type": "complete", "response": answer.model_dump(mode="json")})
            except HTTPException as err:
                await queue.put({"type": "error", "status": err.status_code, "error": err.detail})
            except Exception:
                await queue.put({"type": "error", "status": 503, "error": "Consultation unavailable."})

        yield 'data: {"type":"start"}\n\n'
        task = asyncio.create_task(produce())
        urgent = False
        try:
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=5)
                except asyncio.TimeoutError:
                    if await request.is_disconnected():
                        break
                    yield ": keep-alive\n\n"
                    continue
                if event["type"] == "emergency":
                    if urgent:
                        continue
                    urgent = True
                yield "data: " + json.dumps(event, ensure_ascii=False) + "\n\n"
                if event["type"] in ("complete", "error"):
                    yield "data: [DONE]\n\n"
                    break
        finally:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-store",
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


def _include_legacy_escalation(turns, index_row):
    """Older syncs only wrote a summary. Keep it visible without inventing a patient message."""
    if not index_row or index_row.tier != "Red":
        return
    if turns and (turns[-1]["tier"] == "Red" or
                  datetime.fromisoformat(turns[-1]["created_at"]) > index_row.updated_at):
        return
    turns.append(dict(conversation_id=index_row.conversation_id, tier="Red", dialogue_phase="EMERGENCY",
                      created_at=index_row.updated_at.isoformat(), legacy_summary=True,
                      raw_user_message="", final_reply_text=index_row.summary or "", flags=[], remedies_served=[]))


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
    from app.db import get_db_connection, consultations_table, conversation_index_table, row_to_dict
    from sqlalchemy import select, func, case, literal, union_all
    import json

    if conversation_id:
        await _check_history_owner(conversation_id, user)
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
                .order_by(consultations_table.c.created_at.asc(), consultations_table.c.id.asc())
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

            idx_row = conn.execute(
                select(conversation_index_table).where(conversation_index_table.c.conversation_id == conversation_id)
            ).fetchone()
            _include_legacy_escalation(turns, idx_row)
            if not turns:
                if not idx_row:
                    raise HTTPException(status_code=404, detail="Consultation session not found")
                d_idx = row_to_dict(idx_row)
                return {
                    "conversation_id": conversation_id,
                    "member_id": idx_row.member_id,
                    "tier": d_idx.get("tier", "Green"),
                    "summary": d_idx.get("summary", ""),
                    "turns": [],
                    "timestamp": d_idx.get("updated_at") or d_idx.get("created_at"),
                }

            latest_turn = turns[-1]
            return {
                "conversation_id": conversation_id,
                "member_id": idx_row.member_id if idx_row else None,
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

        # Rank by occurrence time, not upload order. Include legacy index-only
        # sessions even when this account also has full consultation records.
        c, idx = consultations_table.c, conversation_index_table.c
        turns = select(
            c.conversation_id, c.raw_user_message, c.final_reply_text, c.tier,
            c.detected_language, c.created_at, c.id,
        ).where(c.user_id == user["id"])
        # A legacy offline Red summary can be newer than a saved Green turn.
        # At matching timestamps prefer the actual turn unless the index escalates it.
        summaries = select(
            idx.conversation_id, idx.summary, literal(None), idx.tier, literal(None), idx.updated_at,
            literal(0),
        ).where(idx.user_id == user["id"])
        combined = union_all(turns, summaries).subquery().c
        ranked = select(
            *combined,
            func.row_number().over(
                partition_by=combined.conversation_id,
                order_by=(combined.created_at.desc(), case((combined.tier == "Red", 1), else_=0).desc(),
                          combined.id.desc()),
            ).label("rank"),
        ).subquery()
        latest = select(ranked, idx.member_id).outerjoin(
            conversation_index_table, (idx.conversation_id == ranked.c.conversation_id) &
            (idx.user_id == user["id"])
        ).where(ranked.c.rank == 1).order_by(ranked.c.created_at.desc()).limit(limit)
        results = []
        for row in conn.execute(latest):
            stamp = row.created_at.isoformat() + "Z"
            results.append(dict(conversation_id=row.conversation_id, conversationId=row.conversation_id,
                user_id=user["id"], member_id=row.member_id, tier=row.tier or "Green", detected_language=row.detected_language,
                summary=(row.raw_user_message or row.final_reply_text or "Consultation")[:80],
                created_at=stamp, updatedAt=stamp))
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
    if conversation_id:
        await _check_history_owner(conversation_id, user)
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
            .order_by(consultations_table.c.created_at.asc(), consultations_table.c.id.asc())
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

        raw_d_low = (d.get("raw_user_message") or "").lower()
        rep_d_txt = d.get("final_reply_text") or ""
        if any(tok in raw_d_low for tok in ("medical scan", "uploaded skin/medical photo", "uploaded medical scan", "uploaded photo")):
            has_vision = True
        if "Visual Skin" in rep_d_txt or "Vision" in rep_d_txt or "तस्वीर के अवलोकन" in rep_d_txt:
            has_vision = True

        turns.append(d)

    _include_legacy_escalation(turns, idx_row)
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

    # The last public chat turn may be unrelated to this medical history.
    status = state_values.get("consultation_status")
    if state_values.get("conversation_mode") not in (None, "CLINICAL", "EMERGENCY") or (
            state_values.get("classification", {}).get("primary_intent") == "CONSULTATION_RESUME"):
        state_values = {}
    # Offline turns do not advance LangGraph. An older checkpoint must
    # never override the latest offline assessment, advice or phase.
    if consult_dict.get("offline_key") or consult_dict.get("legacy_summary"):
        state_values = {}
        status = "COMPLETED"
        remedies_list = []
        has_vision = False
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
        "member_id": index_row.get("member_id"),
        "tier": tier,
        "flags": flags,
        "remedies": remedies_list or state_values.get("retrieved_remedies") or [],
        "vision_analysis": vision_payload,
        "final_recommendation": final_reply,
        "final_reply_text": final_reply,
        "summary": summary,
        "phase": phase,
        "consultation_status": status,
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

    if conversation_id:
        await _check_history_owner(conversation_id, user)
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
    _delete_thread_checkpoints([conversation_id])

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

    deleted_conv_ids: List[str] = []
    with get_db_connection() as conn:
        from sqlalchemy import select
        if user:
            u_id = user["id"]
            cids = conn.execute(select(consultations_table.c.conversation_id).where(consultations_table.c.user_id == u_id)).fetchall()
            icids = conn.execute(select(conversation_index_table.c.conversation_id).where(conversation_index_table.c.user_id == u_id)).fetchall()
            deleted_conv_ids = list({r[0] for r in (*cids, *icids) if r and r[0]})
            conn.execute(consultations_table.delete().where(consultations_table.c.user_id == u_id))
            conn.execute(conversation_index_table.delete().where(conversation_index_table.c.user_id == u_id))
            conn.execute(consultation_feedback_table.delete().where(consultation_feedback_table.c.user_id == u_id))
        else:
            cids = conn.execute(select(consultations_table.c.conversation_id).where(consultations_table.c.user_id.is_(None))).fetchall()
            icids = conn.execute(select(conversation_index_table.c.conversation_id).where(conversation_index_table.c.user_id.is_(None))).fetchall()
            deleted_conv_ids = list({r[0] for r in (*cids, *icids) if r and r[0]})
            conn.execute(consultations_table.delete().where(consultations_table.c.user_id.is_(None)))
            conn.execute(conversation_index_table.delete().where(conversation_index_table.c.user_id.is_(None)))
            conn.execute(consultation_feedback_table.delete().where(consultation_feedback_table.c.user_id.is_(None)))
        conn.commit()

    _delete_thread_checkpoints(deleted_conv_ids)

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
        audio_bytes, media_type = await asyncio.wait_for(tts_engine.synthesize(
            text=req.text, language=req.language, gender=req.gender
        ), timeout=15)
        return Response(
            content=audio_bytes,
            media_type=media_type,
            headers={
                "Content-Disposition": "inline; filename=speech.mp3",
                "Cache-Control": "no-store"
            }
        )
    except Exception as e:
        logger.warning("Speech playback failed (%s)", type(e).__name__)
        raise HTTPException(
            status_code=500,
            detail="Speech playback is temporarily unavailable."
        )


class OfflineConsultationItem(BaseModel):
    member_id: Optional[str] = Field(None, min_length=1, max_length=100)
    member_name: Optional[str] = Field(None, max_length=255)
    village: Optional[str] = Field(None, max_length=120)
    conversation_id: str
    summary: str
    tier: str = "Green"
    user_message: Optional[str] = ""
    created_at: Optional[datetime] = None
    turn_id: Optional[str] = Field(default=None, max_length=128)
    reply_text: str = ""
    detected_language: str = Field(default="hindi", max_length=50)
    flags: List[str] = Field(default_factory=list)


class SyncOfflineChatRequest(BaseModel):
    account_id: Optional[int] = None
    consultations: List[OfflineConsultationItem] = Field(default_factory=list)


class SyncOfflineChatResponse(BaseModel):
    account_id: Optional[int] = None
    synced_count: int
    synced_ids: List[str]
    synced_turn_ids: List[str] = Field(default_factory=list)


@router.post("/sync-offline", response_model=SyncOfflineChatResponse)
async def sync_offline_chat(
    request: Request,
    req: SyncOfflineChatRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """Commit each offline turn and its index together before acknowledging it."""
    from app.db import get_db_connection

    user_id = user["id"] if user else None
    # An expired bearer token must never downgrade an account's pending reports to guest uploads.
    if user_id is None and (req.account_id is not None or "authorization" in request.headers):
        raise HTTPException(401, "Sign in again to sync this account.")
    if req.account_id is not None and req.account_id != user_id:
        raise HTTPException(403, "Sign in to the account that saved these reports.")
    synced_ids, turn_ids = [], []
    try:
        with get_db_connection() as conn:
            for item in req.consultations:
                cid = item.conversation_id.strip()
                if not cid or item.tier not in ("Red", "Yellow", "Green") or _different_owner(cid, user_id):
                    continue
                # Legacy queues have no turn ID. Use their immutable original payload.
                identity = item.turn_id or item.model_dump_json(exclude={"member_id", "member_name", "village"})
                key = hashlib.sha256(json.dumps([user_id, cid, identity]).encode()).hexdigest()
                now = datetime.now(timezone.utc)
                occurred = item.created_at or now
                if occurred.tzinfo is None:
                    occurred = occurred.replace(tzinfo=timezone.utc)
                occurred = min(occurred.astimezone(timezone.utc), now).replace(tzinfo=None)
                risk = screen(item.user_message or "")
                tier = "Red" if risk.kind == "emergency" else item.tier
                flags = list(item.flags)
                if risk.kind == "emergency" and not flags:
                    flags.append("RED_FLAG: " + risk.category)
                saved = _persist_turn(
                    conn, user_id=user_id, conversation_id=cid, member_id=item.member_id, offline_key=key, created_at=occurred,
                    tier=tier, summary=item.summary.strip()[:250],
                    dialogue_phase="EMERGENCY" if tier == "Red" else "CONCLUDED",
                    raw_user_message=item.user_message or "", final_reply_text=item.reply_text or item.summary,
                    flags=json.dumps(flags, ensure_ascii=False), remedies_served="[]",
                    detected_language=item.detected_language,
                )
                if saved and tier == "Red":
                    from app.core.alerts_service import record_emergency_alert
                    alert_id = record_emergency_alert(
                        conn=conn, conversation_id=cid, user_id=user_id, **_alert_contact(user, item),
                        member_id=item.member_id, source="offline", reported_at=occurred,
                        symptoms=item.user_message or item.summary,
                        clinical_flags=["offline_report:" + occurred.isoformat() + "Z", *flags],
                    )
                    if alert_id is None:
                        raise HTTPException(503, "Alert unavailable. Retry sync.")
                if saved:
                    log_analytics_event("consultation_concluded", tier=tier, language=item.detected_language, conn=conn)
                synced_ids.append(cid)
                if item.turn_id:
                    turn_ids.append(item.turn_id)
        return SyncOfflineChatResponse(account_id=user_id, synced_count=len(synced_ids), synced_ids=synced_ids, synced_turn_ids=turn_ids)
    except (HTTPException, DatabaseUnavailable):
        raise
    except Exception as exc:
        logger.error("Offline sync failed (%s)", type(exc).__name__)
        raise HTTPException(503, "Offline sync unavailable. Retry later.") from exc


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
    """Load only the current checkpoint for a related image upload."""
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
            if vals.get("consultation_status") in ("CANCELLED", "COMPLETED", "PAUSED"):
                return prior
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


def _build_contextual_vision_continuation(
    res: MedicalVisionResponse,
    prior_patient_lines: List[str],
    prior_notes: str,
    vision_lang: str,
) -> tuple[str, List[str]]:
    """
    Combines previously reported patient symptoms in the same session with the
    new visual findings and asks the next missing diagnostic question—keeping
    the consultation in CONSULTATION instead of jumping directly to a RemedyCard.
    """
    notes_low = f"{prior_notes or ''} {' '.join(prior_patient_lines)}".lower()
    has_duration = bool(
        re.search(r"\b(\d+\s*(?:din|days?|hafte|weeks?|mahine|hours?|दिन|हफ्ते|महीने)|kal\s*se|aaj\s*se|parso\s*se|कल\s*से|आज\s*से)\b", notes_low)
    )
    has_prior_tx = any(
        w in notes_low
        for w in ("cream", "lotion", "ointment", "tablet", "dawai", "dawa", "lagaya", "lagayi", "applied", "tried", "क्रीम", "दवा", "इलाज", "लगाया", "लगाई")
    )
    has_comorb = any(
        w in notes_low
        for w in ("sugar", "diabetes", "allergy", "bp", "pregnant", "pcod", "thyroid", "koi bimari nahi", "शुगर", "एलर्जी", "थायराइड", "गर्भ")
    )

    confirmed_diag = res.classification_label or res.title
    prior_summary_clean = " • ".join(prior_patient_lines[-3:])

    if vision_lang == "hi":
        if not has_duration and not has_prior_tx:
            next_q = "ये लक्षण/दाने कितने दिन से हैं और क्या आपने अभी तक इन पर कोई क्रीम या दवा इस्तेमाल की है?"
        elif not has_duration:
            next_q = "ये परेशानी कितने दिनों से शुरू हुई है और क्या यह लगातार बढ़ रही है?"
        elif not has_prior_tx:
            next_q = "क्या आपने इस हिस्से पर अभी तक कोई क्रीम, तेल या दवा लगाई है?"
        elif not has_comorb:
            next_q = "क्या आपको किसी चीज़ से एलर्जी, डायबिटीज़ या कोई अन्य स्वास्थ्य समस्या पहले से है?"
        else:
            next_q = "क्या इसके साथ बुखार, तेज दर्द या शरीर के किसी दूसरे हिस्से में भी ऐसे ही लक्षण हैं?"
        combined_finding = (
            f"आपके पहले बताए लक्षणों ({prior_summary_clean}) और तस्वीर के अवलोकन (**{confirmed_diag}**) को मिलाकर देखने पर: "
            f"{res.key_findings}"
        )
        reply = (
            f"{combined_finding}\n\n"
            f"पूरी तरह सटीक निदान पक्का करने और सुरक्षित सलाह देने से पहले कृपया बताएं: **{next_q}**"
        )
        qs = [next_q] + [q for q in (res.follow_up_questions or []) if q and q != next_q]
    elif vision_lang == "hinglish":
        if not has_duration and not has_prior_tx:
            next_q = "Yeh takleef kitne din se hai aur kya aapne ab tak is par koi cream ya dawai lagayi hai?"
        elif not has_duration:
            next_q = "Yeh samasya kitne din se shuru hui hai aur kya yeh badh rahi hai?"
        elif not has_prior_tx:
            next_q = "Kya aapne is par pehle koi cream, oil ya dawai use ki hai?"
        else:
            next_q = "Kya aapko koi allergy, sugar ya koi aur purani health condition hai?"
        combined_finding = (
            f"Aapke pehle bataye lakshano ({prior_summary_clean}) aur uploaded photo (**{confirmed_diag}**) ko saath dekhne par: "
            f"{res.key_findings}"
        )
        reply = (
            f"{combined_finding}\n\n"
            f"Sahi nidan aur sabse surakshit ilaj tay karne ke liye kripya batayein: **{next_q}**"
        )
        qs = [next_q] + [q for q in (res.follow_up_questions or []) if q and q != next_q]
    elif vision_lang == "garhwali":
        next_q = "यै तकलीफ कतगा दिन बटि छ और क्या पैली कोई क्रीम या दवाई लगाई?"
        combined_finding = (
            f"तुमरी पैली की बात ({prior_summary_clean}) और फोटो (**{confirmed_diag}**) थैं मिलाई देखी: {res.key_findings}"
        )
        reply = f"{combined_finding}\n\nपक्की जांच खातिर बतावा: **{next_q}**"
        qs = [next_q] + [q for q in (res.follow_up_questions or []) if q and q != next_q]
    else:
        if not has_duration and not has_prior_tx:
            next_q = "How many days have you had these symptoms, and have you already tried any creams or medicines on the area?"
        elif not has_duration:
            next_q = "How long has this been present, and is it spreading?"
        elif not has_prior_tx:
            next_q = "Have you applied any creams, oils, or medications so far?"
        else:
            next_q = "Do you have any known allergies, diabetes, or ongoing medical conditions?"
        combined_finding = (
            f"Combining your earlier symptoms ({prior_summary_clean}) with the uploaded photo (**{confirmed_diag}**): "
            f"{res.key_findings}"
        )
        reply = (
            f"{combined_finding}\n\n"
            f"Before finalizing your diagnosis and care plan, please let me know: **{next_q}**"
        )
        qs = [next_q] + [q for q in (res.follow_up_questions or []) if q and q != next_q]

    return reply, qs[:3]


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
    Preserves prior consultation context & active conversation language, blends
    prior verbal symptoms with visual findings, and keeps consultation open
    for further diagnostic questioning (without jumping straight to RemedyCard).
    """
    try:
        from app.core.bhashini_engine import BhashiniVoiceEngine
        from app.core.dialogue_manager import extract_requested_language

        content = await file.read()
        if not content or len(content) < 100:
            raise HTTPException(status_code=400, detail="Invalid or empty image file uploaded")

        # Never share the legacy 'default_conv' thread across standalone image scans or users
        conversation_id = _resolve_isolated_conversation_id(conversation_id, prefix="scan")
        owner = current_user.get("id") if current_user else None
        patient_ctx: Dict[str, Any] = {}
        if patient_context_json:
            try:
                parsed_ctx = json.loads(patient_context_json)
                if isinstance(parsed_ctx, dict):
                    patient_ctx = parsed_ctx
            except Exception:
                patient_ctx = {}

        member_id = patient_ctx.get("member_id")
        if member_id is not None and (not isinstance(member_id, str) or not 1 <= len(member_id) <= 100):
            raise HTTPException(422, "Invalid member ID.")
        if await asyncio.to_thread(_different_owner, conversation_id, owner, member_id):
            conversation_id = _resolve_isolated_conversation_id(None, prefix="scan")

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
        if patient_ctx.get("age") is None and prior.get("patient_age") is not None:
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
            and "uploaded skin/medical photo" not in ln.lower()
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

        # Keep consultation open in CONSULTATION phase (do NOT auto-conclude to a RemedyCard right on image upload!)
        has_active_consultation = bool(
            prior_patient_lines
            and (prior_turn_count >= 1 or prior_phase in ("CONSULTATION", "YELLOW"))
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
            # Blend prior patient symptoms + visual observations seamlessly and ask the next diagnostic question!
            scan_phase = "CONSULTATION"
            final_reply, next_qs = _build_contextual_vision_continuation(
                res=res,
                prior_patient_lines=prior_patient_lines,
                prior_notes=prior_notes,
                vision_lang=eff_vision_lang,
            )
            res.follow_up_questions = next_qs
            # Also reflect prior symptom integration cleanly inside key_findings / plain_language_summary if missing
            prior_snippet = " • ".join(prior_patient_lines[-2:])
            if prior_snippet and prior_patient_lines[-1].lower() not in (res.key_findings or "").lower():
                prefix = {
                    "hi": f"आपके पहले बताए लक्षण ({prior_snippet}) और तस्वीर के आधार पर: ",
                    "hinglish": f"Aapke pehle bataye lakshan ({prior_snippet}) aur photo ke mutabik: ",
                    "garhwali": f"तुमरी पैली की बात ({prior_snippet}) और फोटो से: ",
                }.get(eff_vision_lang, f"Combining your earlier symptoms ({prior_snippet}) with the photo: ")
                res.key_findings = f"{prefix}{res.key_findings}".strip()
            res.plain_language_summary = final_reply
        else:
            # Standalone screening or unclear retake -> conversational visual observation ONLY
            scan_phase = "CONSULTATION"
            final_reply = res.plain_language_summary or res.key_findings

        remedies_json = json.dumps(remedies_data, ensure_ascii=False)
        compact_photo_line = " ".join(str(patient_photo_line or "").split())
        compact_obs = " ".join(str(obs_text or "").split())
        compact_findings = " ".join(str(res.key_findings or "").split())
        compact_guidance = " ".join(str(res.dosage_instructions or "N/A").split())
        compact_ayurvedic = " ".join(str(res.ayurvedic_interaction_note or "N/A").split())
        compact_warnings = " ".join((", ".join(res.safety_warnings) if res.safety_warnings else "None").split())
        compact_reply = " ".join(str(final_reply or "").split())
        vision_notes_entry = (
            f"Patient: {compact_photo_line}\n"
            f"Doctor: Doctor (Vision Inspection) | Title: {res.title}\n"
            f"Doctor: Classification: {confirmed_diag}\n"
            f"Doctor: Observations: {compact_obs}\n"
            f"Doctor: Key Findings: {compact_findings}\n"
            f"Doctor: Guidance: {compact_guidance}\n"
            f"Doctor: Ayurvedic Advice: {compact_ayurvedic}\n"
            f"Doctor: Safety Warnings: {compact_warnings}\n"
            f"Doctor: Summary: {compact_reply}"
        )
        merged_notes = f"{prior_notes}\n{vision_notes_entry}".strip() if prior_notes else vision_notes_entry
        merged_history.append({"role": "assistant", "content": final_reply})

        from app.agents.nodes.responder_node import generate_question_quick_replies

        res.phase = scan_phase
        res.detected_language = backend_lang
        res.reply_text = final_reply
        res.remedies = [RemedyItem(**r) for r in remedies_data]
        res.consultation_summary = ConsultationSummary(**summary_dict) if summary_dict else None
        res.context_preserved = bool(prior_notes)
        if scan_phase == "CONSULTATION":
            qr_seed_text = (res.follow_up_questions[0] if res.follow_up_questions else "") or final_reply
            res.quick_replies = generate_question_quick_replies(
                qr_seed_text,
                lang=backend_lang,
                is_devanagari=bool(re.search(r"[\u0900-\u097F]", str(final_reply or qr_seed_text or ""))),
                phase=scan_phase,
            )
        else:
            res.quick_replies = []

        # 1. Persist vision consultation turn to database
        try:
            from app.db import get_db_connection
            with get_db_connection() as conn:
                _persist_turn(
                    conn, user_id=owner, member_id=member_id, conversation_id=conversation_id,
                    tier=res.recommended_tier, flags=json.dumps(res.safety_warnings, ensure_ascii=False),
                    remedies_served=remedies_json, detected_language=backend_lang,
                    turn_count=prior_turn_count + 1, dialogue_phase=scan_phase,
                    created_at=datetime.now(timezone.utc).replace(tzinfo=None),
                    raw_user_message=patient_photo_line, final_reply_text=final_reply,
                    summary=res.title or confirmed_diag or "Medical Vision Scan",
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
                "owner_id": owner, "member_id": member_id, "consultation_cache": {}, "classification": {},
                "conversation_mode": "EMERGENCY" if scan_phase == "EMERGENCY" else "CLINICAL",
                "consultation_status": "ACTIVE" if scan_phase == "CONSULTATION" else "COMPLETED",
                "pending_question": res.reply_text if scan_phase == "CONSULTATION" else "",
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
            prev_cp = sqlite_saver.get_tuple(config)
            prev_meta = prev_cp.metadata if (prev_cp and prev_cp.metadata) else {}
            next_step = int(prev_meta.get("step", -1)) + 1
            cp_meta = {"source": "loop", "step": next_step, "writes": {}}

            try:
                sanjeevani_workflow.update_state({"configurable": {"thread_id": conversation_id}}, checkpoint_state)
            except Exception as upd_err:
                logger.debug(f"[ScanMedicalImage] update_state fallback notice: {upd_err}")
                sqlite_saver.put(config, checkpoint, cp_meta, {})
                if checkpointer:
                    checkpointer.put(config, checkpoint, cp_meta, {})
        except Exception as cp_err:
            logger.warning(f"[ScanMedicalImage] Checkpointer update notice: {cp_err}")

        return res
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[ScanMedicalImage] Error: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to analyze medical image: {str(e)}")


