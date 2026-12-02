"""Timestamp serialization tests for citizen-facing elapsed timers."""

from datetime import datetime, timedelta, timezone

from app.queue_logic import _iso


def test_naive_database_timestamp_is_explicitly_utc() -> None:
    value = datetime(2026, 12, 2, 22, 27, 0)

    assert _iso(value) == "2026-12-02T22:27:00Z"


def test_aware_timestamp_is_normalized_to_utc() -> None:
    value = datetime(2026, 12, 3, 4, 0, 0, tzinfo=timezone(timedelta(hours=5, minutes=30)))

    assert _iso(value) == "2026-12-02T22:30:00Z"


def test_missing_timestamp_remains_null() -> None:
    assert _iso(None) is None
