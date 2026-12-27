from datetime import datetime, timezone, timedelta
from sqlalchemy import update
from app.db import get_db_connection
from app.db.schema import care_items
from tests.test_doctors import doctors


def test_visit_consent_scope_and_expiry(doctors, monkeypatch):
    client, ((_, admin), (first, dr), (second, other), (_, patient)), _ = doctors
    monkeypatch.setenv("CARE_CLINICIAN_IDS", f"{first},{second}")
    key = client.post("/community/items", headers=patient, json=dict(
        kind="review", title="Visit", recipient=first, member="me", detail="Question", consent=True)).json()["id"]
    path = "/clinic/visits/"+key
    doc = {"ciphertext":"YWJj"*20, "consent":True}
    assert client.post(path+"/file", headers=patient, json=doc).status_code == 404
    assert client.post("/community/items/"+key+"/accept", headers=dr).is_success
    assert client.post(path+"/file", headers=patient, json=dict(doc,consent=False)).status_code == 422
    assert client.post(path+"/file", headers=patient, json=doc).is_success
    assert client.post(path+"/open-file", headers=other).status_code == 404
    assert client.post(path+"/open-file", headers=dr).json()["ciphertext"] == doc["ciphertext"]
    assert client.post(path+"/revoke/file", headers=other).status_code == 404
    assert client.post(path+"/revoke/file", headers=patient).is_success
    assert client.post(path+"/open-file", headers=dr).status_code == 404
    due=(datetime.now(timezone.utc)+timedelta(days=12)).isoformat()
    assert client.post("/community/items/"+key+"/complete", headers=dr,
                       json={"note":"Reviewed", "followup": due}).is_success
    assert client.post(path+"/feedback", headers=patient, json={"stars":4}).is_success
    assert client.post(path+"/feedback", headers=patient, json={"stars":4}).status_code==409
    assert client.get("/admin/continuity",headers=dr).status_code==403
    assert client.post(path+"/follow",headers=patient,json={"consent":True}).is_success
    visits = client.get("/community/inbox", headers=patient).json()["items"]
    mine = next(v for v in visits if v["id"] == key)
    assert mine["feedback_given"] and mine["follow_enabled"]
    assert "feedback_given" not in next(v for v in client.get(
        "/community/inbox", headers=dr).json()["items"] if v["id"] == key)
    with get_db_connection() as db:
        db.execute(update(care_items).where(care_items.c.id==key).values(expires=datetime(2020,1,1)))
    assert client.get("/clinic/follow",headers=other).json()==[]
    assert client.post(path+"/checkin",headers=patient,json={"state":"same"}).is_success
    rows=client.get("/clinic/follow",headers=dr).json()
    assert rows[0]["answer"]=="same" and rows[0]["member"] is None
    assert client.get("/admin/continuity",headers=admin).json()["unreviewed"]>=1
    assert client.post(path+"/checkin",headers=other,json={"state":"reviewed"}).status_code==403
    assert client.post(path+"/checkin",headers=dr,json={"state":"reviewed"}).is_success
    assert client.post(path+"/revoke/checkin",headers=patient).is_success
    assert not client.get("/clinic/follow",headers=dr).json()
