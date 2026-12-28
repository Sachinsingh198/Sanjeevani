"""Patient-authorized referrals and operational district aggregates."""
import json
from datetime import timedelta
from io import BytesIO
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, insert, select, update
from sqlalchemy.exc import IntegrityError

from app.api.clinic import doctor, private, write
from app.api.community import now
from app.api.doctors import clinician_profile, directory
from app.core.activity_logger import log_activity
from app.core.auth import get_current_user, require_role
from app.db import get_db_connection, users_table as users
from app.db.schema import care_items, facility_resources, patient_encounters_table, field_visit_dates

router = APIRouter(tags=["Coordination"], dependencies=[Depends(private)])
c = care_items.c
f = facility_resources.c
admin_only = require_role("admin")


class Proposal(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    target: int
    message: str = Field(min_length=5, max_length=1000)


class Decision(BaseModel):
    revision: str
    choice: Literal["share", "decline"]


def completed(db, key, account, column):
    row = db.execute(select(care_items).where(
        c.id == key, column == account, c.status == "done",
        c.kind.in_(("appointment", "review")), c.expires > now()
    ).with_for_update()).first()
    if not row:
        raise HTTPException(404, "Completed consultation unavailable")
    return row, json.loads(row.body)


def save_referral(db, row, body, user, action):
    changed = db.execute(update(care_items).where(
        c.id == row.id, c.body == row.body, c.status == "done", c.expires > now()
    ).values(body=json.dumps(body, ensure_ascii=False)))
    if not changed.rowcount:
        raise HTTPException(409, "Consultation changed. Refresh and try again.")
    record(db, user, action)


def record(db, user, action):
    if not log_activity(action=action, user_id=user["id"], user_name=user["name"],
                        user_role=user["role"], description=action.replace("_", " ").title(), conn=db):
        raise HTTPException(503, "Activity log unavailable")


@router.post("/clinic/visits/{key}/refer")
def suggest(key: str, entry: Proposal, user=Depends(doctor)):
    with get_db_connection() as db:
        row, body = completed(db, key, user["id"], c.recipient)
        target = clinician_profile(db, entry.target)
        if not target or entry.target in (row.owner, row.recipient):
            raise HTTPException(422, "Choose another verified doctor")
        if body.get("handoff"):
            raise HTTPException(409, "Already proposed")
        body["handoff"] = dict(target=entry.target, name=target["name"],
                               facility=target["assigned_phc"], message=entry.message,
                               state="proposed", revision=str(uuid4()))
        save_referral(db, row, body, user, "REFERRAL_PROPOSED")
    return {"success": True}


@router.post("/clinic/visits/{key}/decision")
def decide(key: str, entry: Decision, user=Depends(get_current_user)):
    with get_db_connection() as db:
        row, body = completed(db, key, user["id"], c.owner)
        proposal = body.get("handoff", {})
        if proposal.get("revision") != entry.revision or proposal.get("state") != "proposed":
            raise HTTPException(409, "Refresh before deciding")
        if entry.choice == "share":
            target = clinician_profile(db, proposal["target"])
            if (not target or target["name"] != proposal["name"]
                    or target["assigned_phc"] != proposal["facility"]
                    or not clinician_profile(db, row.recipient)):
                raise HTTPException(409, "Doctor details have changed. Contact the clinic.")
            # Send only the reviewed proposal. Household IDs are stripped by render().
            write(db, row.owner, "review", "pending", now() + timedelta(days=7),
                  dict(title="Referral review", clinician_name=target["name"], referral_source=row.id,
                       detail=proposal["message"], member=body.get("member", "self")),
                  recipient=proposal["target"])
            proposal["state"] = "shared"
        else:
            proposal["state"] = "declined"
        save_referral(db, row, body, user, "REFERRAL_" + proposal["state"].upper())
    return {"success": True}


class Resource(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    id: str | None = None
    revision: int = Field(default=0, ge=0)
    facility: str = Field(min_length=2, max_length=100)
    resource: str = Field(min_length=2, max_length=100)
    quantity: int = Field(ge=0, le=1000000)
    minimum: int = Field(ge=0, le=1000000)


@router.post("/admin/resources")
def resource(entry: Resource, user=Depends(admin_only)):
    values = entry.model_dump(exclude={"id", "revision"})
    values.update(updated=now(), revision=entry.revision+1)
    try:
        with get_db_connection() as db:
            if entry.id:
                if not db.execute(update(facility_resources).where(
                        f.id == entry.id, f.revision == entry.revision).values(**values)).rowcount:
                    raise HTTPException(409, "Record changed. Refresh before editing.")
            else:
                db.execute(insert(facility_resources).values(id=str(uuid4()), **values))
            record(db, user, "FACILITY_RESOURCE_UPDATED")
    except IntegrityError:
        raise HTTPException(409, "This facility already lists that resource")
    return {"success": True}


@router.get("/admin/district")
def district(user=Depends(admin_only)):
    stamp = now()
    with get_db_connection() as db:
        supplies = [dict(r._mapping, updated=r.updated.isoformat()+"Z") for r in db.execute(
            select(facility_resources).order_by(f.facility, f.resource))]
        team = {d.id: dict(name=d.name, role="Doctor", active=0, completed=0)
                for d in db.execute(directory())}
        for uid, status, total in db.execute(select(c.recipient, c.status, func.count()).where(
                c.kind.in_(("review", "appointment")), c.expires > stamp,
                c.status.in_(("pending", "accepted", "done"))).group_by(c.recipient, c.status)):
            if uid in team:
                team[uid]["completed" if status == "done" else "active"] += total
        e = patient_encounters_table.c
        workers = {str(w.id): dict(name=w.name, role="ASHA", completed=0)
                   for w in db.execute(select(users.c.id, users.c.name).where(users.c.role == "asha"))}
        villages = {}
        recorded, unknown, delayed = {}, 0, 0
        dates = field_visit_dates.c
        for key, village, synced, visited in db.execute(
                select(e.id, e.village, e.synced_at, dates.visited_at)
                .outerjoin(field_visit_dates, dates.encounter_id == e.id).where(
                e.synced_at >= stamp-timedelta(days=30))):
            parts = key.split(":", 2)
            if len(parts) == 3 and parts[0] == "worker" and parts[1] in workers:
                workers[parts[1]]["completed"] += 1
            name = (village or "").strip() or "Unmapped"
            if visited and visited >= stamp-timedelta(days=14):
                recorded.setdefault(name, [0, 0])[0 if visited >= stamp-timedelta(days=7) else 1] += 1
            if synced >= stamp-timedelta(days=14):
                unknown += int(visited is None)
                delayed += int(bool(visited and synced-visited >= timedelta(days=1)))
                counts = villages.setdefault((village or "").strip() or "Unmapped", [0, 0])
                counts[0 if synced >= stamp-timedelta(days=7) else 1] += 1
        return dict(resources=supplies, workload=[*team.values(), *workers.values()],
                    recorded=[dict(name=k, recent=v[0], previous=v[1]) for k,v in recorded.items()],
                    unknown_dates=unknown, delayed=delayed,
                    villages=[dict(name=k, recent=v[0], previous=v[1]) for k,v in villages.items()])


def workbook(data):
    from xlsxwriter import Workbook
    buf = BytesIO()
    with Workbook(buf, {"in_memory": True, "strings_to_formulas": False, "strings_to_urls": False}) as book:
        sheet = book.add_worksheet(data["period"])
        heading = book.add_format({"bold": True, "bg_color": "#174E42", "font_color": "#FFFFFF"})
        sheet.set_column(0, 4, 19)
        sheet.freeze_panes(1, 0)
        sheet.write_row(0, 0, ["Date (UTC)", "Field visits", "Chats", "Red tier", "Total records"], heading)
        for index, row in enumerate(data["daily_timeline"], 1):
            sheet.write_row(index, 0, [row[k] for k in ("date", "field", "chat", "red", "total_cases")])
        sheet.autofilter(0, 0, len(data["daily_timeline"]), 4)
    return buf.getvalue()


@router.get("/admin/monthly.xlsx")
def excel(user=Depends(admin_only)):
    from app.api.admin_api import monthly_report
    return Response(workbook(monthly_report(user)),
                    media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": "attachment; filename=monthly.xlsx"})
