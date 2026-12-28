import hashlib
import json
from datetime import datetime, timezone, timedelta
from sqlalchemy import select
from app.api.flow import document, items
from app.db import get_db_connection
from app.config import settings
from tests.test_clinic import clinic
from tests.test_doctors import doctors


def test_check_in_booking_and_proof(clinic):
    c, (dr, a, b), _, _ = clinic
    now = datetime.now(timezone.utc)
    start = now.replace(minute=now.minute//15*15, second=0, microsecond=0)+timedelta(minutes=15)
    def open_slot(time):
        return c.post("/clinic/slots", headers=dr, json={"when": time.isoformat()})
    assert c.post("/clinic/languages", headers=dr, json={"languages":"Hindi"}).status_code == 200
    assert open_slot(start).status_code == 200
    slots = c.get("/clinic/slots", headers=a).json()
    assert slots[0]["languages"]=="Hindi"
    book = lambda h, slot: c.post("/clinic/slots/"+slot+"/book", headers=h,
        json={"detail":"approved","consent":True,"history":["sample"]}).json()["id"]
    key = book(a,slots[0]["id"])
    path="/clinic/visits/"+key
    assert c.get(path+"/queue",headers=b).status_code==404
    assert c.post(path+"/arrive",headers=b).status_code==404
    assert c.post(path+"/arrive",headers=a).status_code==200
    assert c.get(path+"/queue",headers=a).json()["position"]==1
    assert c.post(path+"/arrive",headers=dr).status_code==200
    assert c.get(path+"/queue",headers=a).json()["called"]
    assert c.post("/community/items/"+key+"/complete",headers=dr,json={"note":"Sample note"}).status_code==200
    with get_db_connection() as db:
        data=document(db.execute(select(items).where(items.c.id==key)).first())
    proof={"key":key,"digest":hashlib.sha256(json.dumps(data,separators=(",",":")).encode()).hexdigest()}
    assert c.post("/clinic/verify",json=proof).json()["valid"]
    assert not c.post("/clinic/verify",json=dict(proof,digest="a"*64)).json()["valid"]


def test_leave_cancel_and_atomic_move(clinic):
    c, (dr, a, b), _, _ = clinic
    start=(datetime.now(timezone.utc)+timedelta(days=2)).replace(minute=0,second=0,microsecond=0)
    leave={"starts":start.isoformat(),"ends":(start+timedelta(hours=1)).isoformat()}
    assert c.post("/clinic/leave",headers=dr,json=leave).status_code==200
    assert c.post("/clinic/slots",headers=dr,json={"when":start.isoformat()}).status_code==409
    uid=c.get("/clinic/leave",headers=dr).json()[0]["id"]
    assert c.post("/clinic/leave/"+uid+"/remove",headers=dr).status_code==200
    for n in (0,15):
        assert c.post("/clinic/slots",headers=dr,json={"when":(start+timedelta(minutes=n)).isoformat()}).status_code==200
    assert c.post("/clinic/leave",headers=dr,json=leave).status_code==409
    slots=c.get("/clinic/slots",headers=a).json()
    key=c.post("/clinic/slots/"+slots[0]["id"]+"/book",headers=a,json={"consent":True,"detail":"example"}).json()["id"]
    path="/clinic/visits/"+key
    from app.db.schema import notification_schedules_table as reminders
    with get_db_connection() as db:
        owner = db.scalar(select(items.c.owner).where(items.c.id == key))
        db.execute(reminders.insert().values(user_id=owner, client_uid="clinic-"+key, title="Visit",
                   category="followup", body="Open app", schedule_kind="once", next_due_at=start.replace(tzinfo=None)))
    def due():
        with get_db_connection() as db:
            return db.scalar(select(reminders.c.next_due_at).where(reminders.c.client_uid=="clinic-"+key))
    assert c.post(path+"/move",headers=a,json={"slot":"missing"}).status_code==409
    assert due() == start.replace(tzinfo=None)
    assert c.post(path+"/move",headers=a,json={"slot":slots[1]["id"]}).status_code==200
    assert due() == start.replace(tzinfo=None)+timedelta(minutes=15)
    reopened=c.get("/clinic/slots",headers=a).json()[0]
    assert reopened["id"]==slots[0]["id"] and reopened["reviewed"]
    assert c.post(path+"/cancel",headers=b).status_code==404
    assert due() is not None
    assert c.post(path+"/cancel",headers=dr).status_code==200
    assert due() is None
    assert c.get("/clinic/calls/"+key,headers=a).status_code==404


def test_field_permissions_and_mfa(doctors,monkeypatch):
    c, ((_,admin),(uid,worker),(_,patient),_),_ = doctors
    assert c.post("/clinic/field-access",headers=worker,json={"workplace":"Test","worker_code":"EX"}).status_code==200
    path=f"/admin/field-access/{uid}"
    approval=dict(action="approve",checked=True,reason="Verified by supervisor")
    assert c.post(path,headers=patient,json=approval).status_code==403
    assert c.post(path,headers=admin,json=approval).status_code==200
    assert c.get("/admin/operations",headers=admin).status_code==200
    report = c.get("/admin/monthly.pdf",headers=admin)
    assert report.status_code == 200 and report.content.startswith(b"%PDF")
    assert c.get("/admin/monthly.pdf",headers=patient).status_code==403
    assert any(w["id"]==uid for w in c.get("/community/inbox",headers=patient).json()["workers"])
    assert c.post(path,headers=admin,json=dict(approval,action="restrict")).status_code==200
    assert not any(w["id"]==uid for w in c.get("/community/inbox",headers=patient).json()["workers"])
    monkeypatch.setattr(settings,"APP_ENV","production")
    assert c.get("/admin/operations",headers=admin).status_code==403
    assert c.get("/devices",headers=admin).json()["required"]
    # Optional authentication must not expose a staff identity before enrollment.
    assert c.post("/notifications/dispatch-due",headers=admin).status_code==401
    assert c.get("/community/inbox",headers=patient).status_code==200


def test_credential_review_and_supervisor_notification(doctors,monkeypatch):
    c, ((_,admin),(uid,dr),(_,other),_),_ = doctors
    monkeypatch.setenv("CARE_CLINICIAN_IDS",str(uid))
    review={"specialty":"Family practice","date":(datetime.now(timezone.utc)+timedelta(days=90)).isoformat(),
            "reference":"Test council","checked":True}
    path=f"/clinic/applications/{uid}/renew"
    assert c.post(path,headers=other,json=review).status_code==403
    assert c.post(path,headers=admin,json=review).status_code==200
    assert c.get("/clinic/profile",headers=dr).json()["specialty"]=="Family practice"
    assert c.post("/asha/escalate",headers=other,json={"count":1}).status_code==403
    assert c.post("/asha/escalate",headers=admin,json={"count":2}).status_code==200
    assert "2 overdue" in c.get("/admin/operations",headers=admin).json()["escalations"][0]["description"]
