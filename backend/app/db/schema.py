from sqlalchemy import (
    MetaData, Table, Column, Integer, String, Text, DateTime, Boolean, ForeignKey, func, Index, text, inspect
)
from app.core.logger import logger

metadata = MetaData()

visit_extras = Table(
    "visit_extras", metadata,
    Column("visit", String(40), primary_key=True),
    Column("kind", String(16), primary_key=True),
    Column("patient", Integer, nullable=False, index=True),
    Column("doctor", Integer, nullable=False, index=True),
    Column("member", String(120), nullable=False),
    Column("value", Text, nullable=False),
    Column("expires", DateTime, nullable=False, index=True),
    Column("created", DateTime, nullable=False),
)

facility_resources = Table(
    "facility_resources", metadata,
    Column("id", String(36), primary_key=True),
    Column("facility", String(100), nullable=False),
    Column("resource", String(100), nullable=False),
    Column("quantity", Integer, nullable=False),
    Column("minimum", Integer, nullable=False),
    Column("revision", Integer, nullable=False),
    Column("updated", DateTime, nullable=False),
    Index("unique_facility_resource", "facility", "resource", unique=True),
)

devices = Table(
    "login_devices", metadata,
    Column("id", String(36), primary_key=True),
    Column("uid", Integer, index=True, nullable=False),
    Column("version", Integer, nullable=False),
    Column("agent", String(180)),
    Column("seen", DateTime, nullable=False),
    Column("expires", DateTime, nullable=False),
)
factors = Table(
    "account_factors", metadata,
    Column("uid", Integer, primary_key=True),
    Column("secret", Text, nullable=False),
    Column("active", Boolean, nullable=False),
    Column("counter", Integer, nullable=False),
    Column("created", DateTime, nullable=False),
)

# Public, reviewed district information and private, explicitly addressed requests.
care_items = Table(
    "care_items", metadata,
    Column("id", String(40), primary_key=True),
    Column("kind", String(20), nullable=False),
    Column("owner", Integer, nullable=False, index=True),
    Column("recipient", Integer, index=True),
    Column("status", String(16), nullable=False),
    Column("body", Text, nullable=False),
    Column("created", DateTime, nullable=False),
    Column("reviewed", DateTime),
    Column("expires", DateTime, nullable=False, index=True),
)


# Unique across workers. No patient text, audio or answer is stored in this receipt.
chat_receipts = Table(
    "chat_receipts", metadata,
    Column("key", String(64), primary_key=True),
    Column("created_at", DateTime, nullable=False, index=True),
)


# 1. Users Table
users_table = Table(
    "users",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String(255), nullable=False),
    Column("phone", String(50), unique=True, nullable=False),
    Column("hashed_password", String(255), nullable=False),
    Column("role", String(50), nullable=False, default="patient"),
    Column("village", String(255), default=""),
    Column("username", String(100), nullable=True),
    Column("email", String(255), nullable=True),
    Column("age", Integer, nullable=True),
    Column("gender", String(50), nullable=True),
    Column("district", String(255), nullable=True, default="Chamoli"),
    Column("state", String(255), nullable=True, default="Uttarakhand"),
    Column("blood_group", String(20), nullable=True),
    Column("emergency_contact_name", String(255), nullable=True),
    Column("emergency_contact_phone", String(50), nullable=True),
    Column("language_preference", String(50), nullable=True, default="hi"),
    Column("comorbidities", Text, nullable=True),
    Column("allergies", Text, nullable=True),
    Column("worker_id", String(100), nullable=True),
    Column("assigned_phc", String(255), nullable=True),
    Column("abha_id", String(100), nullable=True),
    Column("avatar_url", String(500), nullable=True),
    Column("settings_json", Text, nullable=True),
    Column("token_version", Integer, nullable=False, server_default="0"),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
)

team_settings = Table(
    "team_settings", metadata,
    Column("uid", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("directory_access", Boolean),
    Column("specialty", String(100)),
    Column("languages", String(120)),
    Column("renewal", DateTime),
    Column("field_status", String(16)),
    Column("workplace", String(120)),
    Column("worker_code", String(60)),
    Column("decision", String(240)),
    Column("updated", DateTime),
)

clinic_leave = Table(
    "clinic_leave", metadata,
    Column("id", String(36), primary_key=True),
    Column("uid", Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False),
    Column("starts", DateTime, nullable=False),
    Column("ends", DateTime, nullable=False),
)

doctor_applications = Table(
    "doctor_applications", metadata,
    Column("uid", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("revision", String(36), nullable=False),
    Column("status", String(16), nullable=False, index=True),
    Column("full_name", String(120), nullable=False),
    Column("council", String(120)),
    Column("registration", String(60)),
    Column("qualification", String(100)),
    Column("facility", String(120)),
    Column("approved_key", String(64), unique=True),
    Column("submitted", DateTime, nullable=False),
    Column("reviewed", DateTime),
    Column("reviewer", Integer),
    Column("feedback", String(400)),
    Column("reference", String(160)),
)

# 2. OTP Verification Table
otps_table = Table(
    "otps",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("target", String(255), nullable=False),
    Column("target_type", String(50), nullable=False),
    Column("otp_code", String(10), nullable=False),
    Column("purpose", String(50), nullable=False),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
    Column("expires_at", String(100), nullable=False),
    Column("verified", Integer, nullable=False, default=0),
)

# Alias for backward compatibility
password_reset_otps_table = otps_table

# 3. Conversation Index Table (Lightweight listing for patient history)
conversation_index_table = Table(
    "conversation_index",
    metadata,
    Column("conversation_id", String(255), primary_key=True),
    Column("member_id", String(100), nullable=True),
    Column("user_id", Integer, nullable=True),
    Column("summary", Text, nullable=True),
    Column("tier", String(50), nullable=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
    Column("updated_at", DateTime, nullable=False, server_default=func.now(), onupdate=func.now()),
)

# 4. Patient Encounters (ASHA Worker Offline-First Encounters)
patient_encounters_table = Table(
    "patient_encounters",
    metadata,
    Column("id", String(255), primary_key=True),
    Column("name", String(255), nullable=False),
    Column("village", String(255), nullable=True),
    Column("tier", String(50), nullable=True),
    Column("symptom", Text, nullable=True),
    Column("vitals", Text, nullable=True),
    Column("synced_at", DateTime, nullable=False, server_default=func.now()),
)

# Kept separate so legacy encounters retain an unknown visit time.
field_visit_dates = Table(
    "field_visit_dates", metadata,
    Column("encounter_id", String(255), primary_key=True),
    Column("visited_at", DateTime, nullable=False, index=True),
)

# Keep mutable completion state separate from immutable visit details.
field_followups = Table(
    "field_followups", metadata,
    Column("encounter_id", String(255), primary_key=True),
    Column("review_on", String(10)),
    Column("completed_at", DateTime),
)

field_claims = Table(
    "field_claims", metadata,
    Column("action_id", Integer, primary_key=True),
    Column("worker_id", Integer, nullable=False),
    Column("worker_name", String(255), nullable=False),
    Column("claimed_at", DateTime, nullable=False, server_default=func.now()),
    Column("completed_at", DateTime),
)

# Alias
asha_encounters_table = patient_encounters_table

# 5. Privacy-Preserving Aggregate Analytics Events (Zero PII)
analytics_events_table = Table(
    "analytics_events",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("event_type", String(100), nullable=False),
    Column("tier", String(50), nullable=True),
    Column("language", String(50), nullable=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
)

# 6. User Activity Audit Logs Table
activity_logs_table = Table(
    "activity_logs",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("user_id", Integer, nullable=True, index=True),
    Column("user_name", String(255), nullable=True),
    Column("user_role", String(50), nullable=True, index=True),
    Column("action", String(100), nullable=False, index=True),
    Column("description", Text, nullable=True),
    Column("village", String(255), nullable=True, index=True),
    Column("ip_address", String(100), nullable=True),
    Column("metadata_json", Text, nullable=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now(), index=True),
)

# 7. Consultations Table (Full Clinical Triage Turn & Encounter Log)
consultations_table = Table(
    "consultations",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("user_id", Integer, nullable=True, index=True),
    Column("conversation_id", String(255), nullable=False, index=True),
    Column("tier", String(50), nullable=True, index=True),
    Column("flags", Text, nullable=True),
    Column("remedies_served", Text, nullable=True),
    Column("detected_language", String(50), nullable=True),
    Column("turn_count", Integer, nullable=True, default=1),
    Column("dialogue_phase", String(50), nullable=True),
    Column("offline_key", String(64), nullable=True),
    Column("raw_user_message", Text, nullable=True),
    Column("final_reply_text", Text, nullable=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now(), index=True),
)

offline_turn_index = Index("uq_consultations_offline_key", consultations_table.c.offline_key, unique=True)

# 8. Patient Data Access Audit Logs Table (Compliance & Privacy Governance)
access_logs_table = Table(
    "access_logs",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("user_id", Integer, nullable=True, index=True),
    Column("user_role", String(50), nullable=True, index=True),
    Column("resource_type", String(100), nullable=False, index=True),
    Column("resource_id", String(255), nullable=True),
    Column("action", String(50), nullable=False, default="READ"),
    Column("ip_address", String(100), nullable=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now(), index=True),
)

# 9. Consultation Feedback Table (Phase 3 Intelligence Loop)
consultation_feedback_table = Table(
    "consultation_feedback",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("conversation_id", String(255), nullable=False, index=True),
    Column("user_id", Integer, nullable=True, index=True),
    Column("turn_index", Integer, nullable=True, default=1),
    Column("helpful", Boolean, nullable=False),
    Column("note", Text, nullable=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now(), index=True),
)

# 10. Emergency Alerts Table (Phase 4 Real-time Red-Tier Dispatch to ASHA & Admin)
emergency_alerts_table = Table(
    "emergency_alerts",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("conversation_id", String(255), nullable=False, index=True),
    Column("user_id", Integer, nullable=True, index=True),
    Column("patient_name", String(255), nullable=True),
    Column("village", String(255), nullable=True, index=True),
    Column("phone", String(50), nullable=True),
    Column("symptoms", Text, nullable=True),
    Column("clinical_flags", Text, nullable=True),
    Column("tier", String(50), nullable=False, default="Red"),
    Column("acknowledged", Boolean, nullable=False, default=False),
    Column("acknowledged_by", String(255), nullable=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now(), index=True),
)

# Only explicitly attributed patient reports appear in a profile's update history.
alert_reports_table = Table(
    "alert_reports", metadata,
    Column("alert_id", Integer, ForeignKey("emergency_alerts.id", ondelete="CASCADE"), primary_key=True),
    Column("member_id", String(100), nullable=False),
    Column("source", String(24), nullable=False),
    Column("reported_at", DateTime, nullable=True),
)

alert_events_table = Table(
    "alert_events", metadata,
    Column("alert_id", Integer, ForeignKey("emergency_alerts.id", ondelete="CASCADE"), primary_key=True),
    Column("step", Integer, primary_key=True),
    Column("status", String(32), nullable=False),
    Column("actor_id", Integer),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
)

# 11. System Settings Table (Dynamic runtime config managed from Admin Dashboard)
system_settings_table = Table(
    "system_settings",
    metadata,
    Column("key", String(100), primary_key=True),
    Column("value", Text, nullable=False),
    Column("category", String(50), nullable=False, default="general"),
    Column("updated_by", String(255), nullable=True),
    Column("updated_at", DateTime, nullable=False, server_default=func.now(), onupdate=func.now()),
)

# 12. CMO District Health Advisories & Outbreak Broadcasts
cmo_broadcasts_table = Table(
    "cmo_broadcasts",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("title", String(255), nullable=False),
    Column("message", Text, nullable=False),
    Column("severity", String(50), nullable=False, default="info"),  # info, warning, emergency
    Column("target_village", String(255), nullable=True, default="all"),
    Column("disease_tag", String(100), nullable=True),
    Column("is_active", Boolean, nullable=False, default=True),
    Column("author", String(255), nullable=True, default="District CMO"),
    Column("created_at", DateTime, nullable=False, server_default=func.now(), index=True),
    Column("updated_at", DateTime, nullable=False, server_default=func.now(), onupdate=func.now()),
)

# 13. District Outbreak Actions (Field Dispatch & Containment Orders)
outbreak_actions_table = Table(
    "outbreak_actions",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("action_type", String(100), nullable=False),  # ASHA_DISPATCH, ADVISORY_ISSUED, CONTAINMENT_TEAM
    Column("village", String(255), nullable=False),
    Column("disease", String(100), nullable=True),
    Column("notes", Text, nullable=True),
    Column("initiated_by", String(255), nullable=False),
    Column("created_at", DateTime, nullable=False, server_default=func.now(), index=True),
)

# 14. Triage Encounter Audit Logs Table
triage_logs_table = Table(
    "triage_logs",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("session_id", String(255), nullable=False, index=True),
    Column("user_id", Integer, nullable=True, index=True),
    Column("tier", String(50), nullable=False, index=True),
    Column("chief_complaint", Text, nullable=True),
    Column("symptoms", Text, nullable=True),
    Column("clinical_flags", Text, nullable=True),
    Column("remedies_suggested", Text, nullable=True),
    Column("detected_conditions", Text, nullable=True),
    Column("blocked_remedies", Text, nullable=True),
    Column("dialogue_phase", String(50), nullable=True),
    Column("language", String(50), nullable=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now(), index=True),
)

# 15. Computer Vision Screening Audit Logs Table
screening_logs_table = Table(
    "screening_logs",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("screening_type", String(50), nullable=False, index=True),
    Column("risk_level", String(100), nullable=False, index=True),
    Column("biomarker", String(255), nullable=True),
    Column("calculated_index", String(50), nullable=True),
    Column("estimated_metric", String(255), nullable=True),
    Column("confidence_score", String(50), nullable=True),
    Column("roi_localization_method", String(50), nullable=True),
    Column("abdm_report_id", String(255), nullable=True),
    Column("user_id", Integer, nullable=True, index=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now(), index=True),
)

# 15. User Live Notification Schedules (Medicine Dosage, Yoga, Meditation, Health Follow-ups)
notification_schedules_table = Table(
    "notification_schedules",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("user_id", Integer, nullable=False, index=True),
    Column("client_uid", String(120), nullable=True, index=True),
    Column("category", String(40), nullable=False, index=True),  # medicine | yoga | meditation | followup
    Column("title", String(255), nullable=False),
    Column("body", Text, nullable=False),
    Column("schedule_kind", String(30), nullable=False, server_default="daily"),  # daily | once
    Column("time_of_day", String(10), nullable=True),  # "HH:MM" in user's local timezone
    Column("timezone_offset_minutes", Integer, nullable=False, server_default="330"),
    Column("next_due_at", DateTime, nullable=False, index=True),
    Column("last_notified_at", DateTime, nullable=True),
    Column("last_acked_at", DateTime, nullable=True),
    Column("status", String(30), nullable=False, server_default="active", index=True),  # active | paused | completed | dismissed
    Column("target_url", String(255), nullable=True),
    Column("meta_json", Text, nullable=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
    Column("updated_at", DateTime, nullable=False, server_default=func.now()),
)

# 16. Per-User Notification Preferences (ntfy push topic, quiet hours, timezone)
user_notification_prefs_table = Table(
    "user_notification_prefs",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("user_id", Integer, unique=True, nullable=False, index=True),
    Column("ntfy_topic", String(160), nullable=True),
    Column("push_enabled", Boolean, nullable=False, default=True),
    Column("timezone_offset_minutes", Integer, nullable=False, server_default="330"),
    Column("quiet_start", String(10), nullable=True),
    Column("quiet_end", String(10), nullable=True),
    Column("updated_at", DateTime, nullable=False, server_default=func.now()),
)


def _migrate_columns_safely(engine):
    """
    Safely adds any missing columns to existing database tables without data loss.
    Supports both SQLite and PostgreSQL.
    """
    new_user_columns = [
        ("age", "INTEGER"),
        ("gender", "VARCHAR(50)"),
        ("district", "VARCHAR(255)"),
        ("state", "VARCHAR(255)"),
        ("blood_group", "VARCHAR(20)"),
        ("emergency_contact_name", "VARCHAR(255)"),
        ("emergency_contact_phone", "VARCHAR(50)"),
        ("language_preference", "VARCHAR(50)"),
        ("comorbidities", "TEXT"),
        ("allergies", "TEXT"),
        ("worker_id", "VARCHAR(100)"),
        ("assigned_phc", "VARCHAR(255)"),
        ("abha_id", "VARCHAR(100)"),
        ("avatar_url", "VARCHAR(500)"),
        ("settings_json", "TEXT"),
        ("token_version", "INTEGER DEFAULT 0"),
    ]

    try:
        with engine.begin() as conn:
            existing_cols = set()
            if engine.dialect.name == "sqlite":
                col_info = conn.execute(text("PRAGMA table_info(users)")).fetchall()
                existing_cols = {col[1] for col in col_info}
            else:
                col_info = conn.execute(text("""
                    SELECT column_name FROM information_schema.columns 
                    WHERE table_name = 'users'
                """)).fetchall()
                existing_cols = {col[0] for col in col_info}

            for col_name, col_type in new_user_columns:
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_type}"))
                    logger.info(f"[DB] Added missing column '{col_name}' to users table.")
    except Exception as e:
        logger.warning(f"[DB] Column migration check note: {e}")


def create_all_tables(engine):
    """
    Creates all tables defined in metadata using the configured engine.
    Ensures safe schema alignment and creates supporting indexes.
    """
    metadata.create_all(engine)
    _migrate_columns_safely(engine)
    # Existing deployments predate offline turn IDs. Online turns keep a NULL key.
    with engine.begin() as conn:
        if "offline_key" not in {c["name"] for c in inspect(conn).get_columns("consultations")}:
            conn.execute(text("ALTER TABLE consultations ADD COLUMN offline_key VARCHAR(64)"))
        if "member_id" not in {c["name"] for c in inspect(conn).get_columns("conversation_index")}:
            conn.execute(text("ALTER TABLE conversation_index ADD COLUMN member_id VARCHAR(100)"))
        offline_turn_index.create(conn, checkfirst=True)

    if engine.dialect.name == "postgresql":
        try:
            with engine.begin() as conn:
                for table_name in [
                    "users", "otps", "analytics_events", "activity_logs",
                    "consultations", "access_logs", "consultation_feedback",
                    "notification_schedules", "user_notification_prefs",
                ]:
                    conn.execute(text(f"""
                        SELECT setval(
                            pg_get_serial_sequence('{table_name}', 'id'),
                            COALESCE((SELECT MAX(id) FROM {table_name}), 0) + 1,
                            false
                        )
                    """))
        except Exception as e:
            logger.debug(f"[DB] Sequence sync note: {e}")
    logger.info("[DB] Verified all SQLAlchemy Core tables exist.")
