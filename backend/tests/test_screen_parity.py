from evals.screen_report import cases, report


def test_shared_screening_expectations():
    rows = cases()
    assert rows and len({row["id"] for row in rows}) == len(rows)
    for group, results in report().items():
        assert results["disagreements"] == [], group
