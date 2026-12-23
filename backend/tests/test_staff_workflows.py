"""Exercise the two staff workspaces against an isolated database."""
from contextlib import contextmanager
import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from app.api import asha
from app.core import alerts_service, broadcast_service, surveillance_service
from app.db.schema import metadata

worker = dict(id=10, name="Test worker", village="North", role="asha")
other = dict(worker, id=20, village="North West")
admin = dict(worker, id=30, role="admin")


@pytest.fixture(autouse=True)
def db(monkeypatch):
    engine = create_engine("sqlite://")
    metadata.create_all(engine)

    @contextmanager
    def connect():
        with engine.begin() as conn:
            yield conn

    for mod in [asha, alerts_service, broadcast_service, surveillance_service]:
        monkeypatch.setattr(mod, "get_db_connection", connect)
    monkeypatch.setattr("app.core.activity_logger.log_activity", lambda **kw: None)
    yield
    engine.dispose()


def test_field_visit_followup_and_scoped_alerts():
    row = dict(id="visit", name="Example", village="North", tier="Red", symptom="Review", reviewOn="2028-02-21")
    def send():
        return asha.sync_batch_encounters(asha.SyncBatchRequest(encounters=[row]), worker)
    assert send().ids == ["visit"]
    saved = asha.list_synced_encounters(user=worker)[0]
    assert saved["reviewOn"] == "2028-02-21" and not saved["followedUp"]
    row["followedUp"] = True
    assert send().completed_ids == ["visit"]
    assert send().completed_ids == ["visit"]
    assert asha.list_synced_encounters(user=worker)[0]["followedUp"]
    assert not asha.list_synced_encounters(user=other)
    assert not asha.list_synced_encounters(mine=True, user=admin)
    assert not asha.get_asha_alerts(user=other, village="North")
    alerts = asha.get_asha_alerts(user=worker)
    assert len(alerts) == 1
    key = alerts[0]["id"]
    with pytest.raises(HTTPException):
        asha.acknowledge_asha_alert(key, other)
    assert asha.acknowledge_asha_alert(key, worker)["success"]
    assert not asha.get_asha_alerts(user=worker)
    with pytest.raises(HTTPException):
        asha.acknowledge_asha_alert(key, worker)
    row["name"] = "Altered"
    with pytest.raises(HTTPException, match="different details"):
        send()


def test_request_ownership():
    key = surveillance_service.dispatch_rapid_response_team("North", "Test", "Visit")["action_id"]
    assert not asha.list_field_requests(other)
    assert asha.list_field_requests(worker)[0]["id"] == key
    with pytest.raises(HTTPException):
        asha.change_field_request(key, "accept", other)
    asha.change_field_request(key, "accept", worker)
    for action in ("accept", "complete"):
        with pytest.raises(HTTPException):
            asha.change_field_request(key, action, dict(worker, id=12))
    asha.change_field_request(key, "complete", worker)
    task = asha.list_field_requests(admin)[0]
    assert task["worker_id"] == 10 and task["completed_at"]


def test_recorded_counts():
    assert not surveillance_service.get_outbreak_alerts()
    assert surveillance_service.get_surveillance_trends(7)["total_encounters"] == 0
    asha.sync_batch_encounters(asha.SyncBatchRequest(encounters=[
        dict(id="n", name="Test", village="North", tier="Yellow", symptom="cough"),
        dict(id="m", name="Test", village="South", tier="Red", symptom="Review"),
    ]), worker)
    data = surveillance_service.get_surveillance_heatmap("OTHER", 7, "red")
    assert data["total_district_cases"] == data["total_red_cases"] == 1
    assert data["sectors"][0]["name"] == "South"
    assert len(data["daily_timeline"]) == 7
    assert sum(item["total_cases"] for item in data["daily_timeline"]) == 1
    assert surveillance_service.get_surveillance_heatmap("OTHER", 7, "yellow")["field"] == 0


def test_notices_do_not_reappear_or_leak_between_villages():
    assert not broadcast_service.list_all_broadcasts()
    notice = broadcast_service.publish_broadcast("Test", "Test", target_village="North")
    assert not broadcast_service.get_active_broadcast("North West")
    assert broadcast_service.get_active_broadcast("north")["id"] == notice["id"]
    assert broadcast_service.deactivate_broadcast(notice["id"])
    assert not broadcast_service.get_active_broadcast("North")
