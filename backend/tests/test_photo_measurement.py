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


def test_targeted_measurement_uses_selected_eye_and_exact_pixels(monkeypatch):
    image = np.random.default_rng(17).integers(70, 130, (300, 600, 3), dtype=np.uint8)
    image[90:120, 435:465, 2] += 100
    left, right = (120, 80, 60, 50), (420, 80, 60, 50)
    monkeypatch.setattr(screen, "locate_eye_regions", lambda img: {
        "primary_eye": left, "left_eye": left, "right_eye": right,
    })
    result = screen.measure_photo(image.copy(), "anemia", .75, .35, .1)
    assert result["sample_pixels"] == {"x": 435, "y": 90, "width": 30, "height": 30}
    assert result["roi_localization_method"] == "verified_selection"
    assert result["risk_level"] == "NOT_ASSESSED"
    assert result["calculated_index"] > screen.measure_photo(image.copy(), "anemia", .25, .35, .1)["calculated_index"]
    with pytest.raises(HTTPException, match="outside detected") as error:
        screen.measure_photo(image.copy(), "anemia", .5, .35, .1)
    suggested = error.value.detail["suggestion"]
    adjusted = screen.measure_photo(image.copy(), "anemia", suggested["x"] / 100,
                                    suggested["y"] / 100, suggested["size"] / 100)
    assert adjusted["sample_pixels"] == {"x": 150, "y": 90, "width": 30, "height": 30}


def test_fit_selection_to_narrow_eye():
    assert screen._suggest_selection([(424, 169, 45, 11)], 820, 1024, 435, 160, 33) is None
    fit = screen._suggest_selection([(424, 169, 45, 12)], 820, 1024, 435, 160, 33)
    assert fit["size"] * 820 / 100 == pytest.approx(12)
    assert fit["y"] * 1024 / 100 == pytest.approx(175)


def test_reject_clipping_and_glare():
    image = np.random.default_rng(27).integers(80, 160, (300, 300, 3), dtype=np.uint8)
    with pytest.raises(HTTPException, match="whole selection"):
        screen.measure_photo(image, "skin", .99, .5, .2)
    image[120:135, 120:180] = 255
    with pytest.raises(HTTPException, match="glare"):
        screen.measure_photo(image, "skin", .5, .5, .2)


def test_half_pixel_selection_matches_browser_rounding():
    image = np.random.default_rng(19).integers(70, 140, (250, 250, 3), dtype=np.uint8)
    result = screen.measure_photo(image, "skin", .5, .5, .25)
    assert result["sample_pixels"] == {"x": 94, "y": 94, "width": 63, "height": 63}
