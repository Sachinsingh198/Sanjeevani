"""
District CMO Health Advisory & Outbreak Broadcast Service.
Allows Health Administrators to publish persistent regional advisories,
water purification alerts, epidemic notices, and vector warnings.
"""
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone
from sqlalchemy import select, insert, update
from app.db import get_db_connection, cmo_broadcasts_table, rows_to_dicts, row_to_dict
from app.core.logger import logger

def get_active_broadcast(village: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """No fallback notice. A scoped request never returns another village's notice."""
    from sqlalchemy import func
    stmt = select(cmo_broadcasts_table).where(cmo_broadcasts_table.c.is_active.is_(True))
    if village is not None:
        target = func.lower(func.trim(cmo_broadcasts_table.c.target_village))
        stmt = stmt.where(target.in_(["all", village.strip().lower()]))
    with get_db_connection() as conn:
        row = conn.execute(stmt.order_by(cmo_broadcasts_table.c.id.desc()).limit(1)).first()
        return row_to_dict(row) if row else None


def list_all_broadcasts(limit: int = 30) -> List[Dict[str, Any]]:
    """Returns historical broadcast notices for administrative audit."""
    with get_db_connection() as conn:
        stmt = select(cmo_broadcasts_table).order_by(cmo_broadcasts_table.c.id.desc()).limit(limit)
        return rows_to_dicts(conn.execute(stmt).fetchall())


def publish_broadcast(
    title: str,
    message: str,
    severity: str = "info",
    target_village: str = "all",
    disease_tag: Optional[str] = None,
    author: str = "District CMO",
) -> Dict[str, Any]:
    """Publishes a new persistent CMO district health advisory broadcast."""
    with get_db_connection() as conn:
        ins = (
            insert(cmo_broadcasts_table)
            .values(
                title=title.strip(),
                message=message.strip(),
                severity=severity.lower(),
                target_village=target_village.strip() or "all",
                disease_tag=disease_tag.strip() if disease_tag else None,
                is_active=True,
                author=author,
                created_at=datetime.now(timezone.utc),
                updated_at=datetime.now(timezone.utc),
            )
        )
        res = conn.execute(ins)
        new_id = res.inserted_primary_key[0] if res.inserted_primary_key else None

        row = conn.execute(
            select(cmo_broadcasts_table).where(cmo_broadcasts_table.c.id == new_id)
        ).fetchone()

        logger.info(f"[Broadcast] Published new advisory #{new_id} by {author}: '{title}'")
        return row_to_dict(row)


def deactivate_broadcast(broadcast_id: int, author: str = "Admin") -> bool:
    """Marks a broadcast advisory inactive."""
    with get_db_connection() as conn:
        stmt = (
            update(cmo_broadcasts_table)
            .where(cmo_broadcasts_table.c.id == broadcast_id, cmo_broadcasts_table.c.is_active.is_(True))
            .values(
                is_active=False,
                updated_at=datetime.now(timezone.utc),
            )
        )
        res = conn.execute(stmt)
        logger.info(f"[Broadcast] Advisory #{broadcast_id} deactivated by {author}")
        return res.rowcount > 0
