from io import BytesIO
from uuid import uuid4
from zipfile import ZipFile

import pytest
from tests.test_doctors import doctors


@pytest.mark.parametrize("choice", ["share", "decline"])
def test_patient_controls_handoff(doctors, monkeypatch, choice):
    client, ((_, patient), (first, source), (second, target), (_, other)), _ = doctors
    monkeypatch.setenv("CARE_CLINICIAN_IDS", f"{first},{second}")
    original = client.post("/community/items", headers=patient, json=dict(
        kind="review", title="Private", recipient=first, member="child", detail="Private history", consent=True))
    key = original.json()["id"]
    item = "/community/items/" + key
    path = "/clinic/visits/" + key
    assert client.post(item+"/accept", headers=source).is_success
    assert client.post(item+"/complete", headers=source, json={"note":"Private plan"}).is_success
    referral = dict(target=second, message="Please review the case")
    assert client.post(path+"/refer", headers=target, json=referral).status_code == 404
    assert client.post(path+"/refer", headers=source, json=referral).is_success
    assert not client.get("/community/inbox", headers=target).json()["items"]
    row = client.get("/community/inbox", headers=patient).json()["items"][0]
    decision = dict(choice=choice, revision=row["handoff"]["revision"])
    assert client.post(path+"/decision", headers=other, json=decision).status_code == 404
    assert client.post(path+"/decision", headers=patient, json=decision).is_success
    assert client.post(path+"/decision", headers=patient, json=decision).status_code == 409
    received = client.get("/community/inbox", headers=target).json()["items"]
    if choice == "share":
        assert len(received) == 1 and received[0]["detail"] == referral["message"]
        assert "member" not in received[0] and "Private" not in str(received)
        assert "referral_source" not in received[0]
        assert client.post("/community/items/"+received[0]["id"]+"/accept", headers=target).is_success
        original = client.get("/community/inbox", headers=source).json()["items"][0]
        assert original["handoff"]["acknowledged"]
    else:
        assert not received


def test_district_access_and_revision(doctors):
    client, ((_, admin), (_, patient), _, _), _ = doctors
    entry = dict(facility=str(uuid4()), resource="Kits", quantity=7, minimum=3)
    assert client.post("/admin/resources", headers=patient, json=entry).status_code == 403
    assert client.get("/admin/district", headers=patient).status_code == 403
    assert client.post("/admin/resources", headers=admin, json=entry).is_success
    from datetime import timedelta
    from app.api.community import now
    from app.db import get_db_connection
    from app.db.schema import patient_encounters_table, field_visit_dates
    place = str(uuid4())
    with get_db_connection() as db:
        db.execute(patient_encounters_table.insert().values(id=place, name="Test", village=place))
        db.execute(field_visit_dates.insert().values(encounter_id=place, visited_at=now()-timedelta(days=8)))
    summary = client.get("/admin/district", headers=admin).json()
    assert dict(name=place, recent=1, previous=0) in summary["villages"]
    assert dict(name=place, recent=0, previous=1) in summary["recorded"]
    assert summary["delayed"] >= 1
    rows = summary["resources"]
    row = next(r for r in rows if r["facility"] == entry["facility"])
    entry.update(id=row["id"], revision=row["revision"], quantity=2)
    assert client.post("/admin/resources", headers=admin, json=entry).is_success
    assert client.post("/admin/resources", headers=admin, json=entry).status_code == 409
    assert client.get("/admin/monthly.xlsx", headers=patient).status_code == 403
    sheet = client.get("/admin/monthly.xlsx", headers=admin)
    assert "xl/worksheets/sheet1.xml" in ZipFile(BytesIO(sheet.content)).namelist()
