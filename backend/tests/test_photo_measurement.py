import numpy as np
import pytest
from fastapi import HTTPException

from app.api import screen


def test_skin_selection_changes_measured_pixels():
    rng = np.random.default_rng(2)
    img = rng.integers(60, 140, (240, 320, 3), dtype=np.uint8)
    img[:, :160, 2] += 90
    left = screen.measure_photo(img.copy(), "skin", 0.25, 0.5)
    right = screen.measure_photo(img.copy(), "skin", 0.75, 0.5)
    assert left["calculated_index"] > right["calculated_index"]
    assert left["abdm_fhir_report"]["valueQuantity"]["value"] == left["calculated_index"]
    assert left["risk_level"] == "NOT_ASSESSED"
    assert "estimated_metric" not in left


@pytest.mark.parametrize("modality", ["anemia", "jaundice", "oral", "skin"])
def test_unmeasurable_photo_returns_no_result(monkeypatch, modality):
    monkeypatch.setattr(screen, "locate_eye_regions", lambda img: None)
    monkeypatch.setattr(screen, "locate_mouth_region", lambda img: None)
    with pytest.raises(HTTPException) as error:
        screen.measure_photo(np.full((200, 200, 3), 125, np.uint8), modality)
    assert error.value.status_code == 422


def test_corrupt_upload():
    with pytest.raises(HTTPException) as error:
        screen._decode_image_file(b"this is not an image")
    assert error.value.status_code == 400
