"""Small pure-function tests for the citizen notification wording/payload."""

from types import SimpleNamespace

from app.push_service import _notification_message


def _ticket() -> SimpleNamespace:
    return SimpleNamespace(
        public_id="11111111-2222-4333-8444-555555555555",
        token_label="BD-012",
        status="WAITING",
    )


def test_joined_notification_contains_ticket_position_and_wait() -> None:
    message = _notification_message(
        _ticket(),
        SimpleNamespace(name="Birth Certificate"),
        "joined",
        {"position": 8, "people_ahead": 7, "eta_minutes": 28},
    )
    assert message["title"] == "Queue joined · BD-012"
    assert "Position 8" in message["body"]
    assert "7 people ahead" in message["body"]
    assert "28 min" in message["body"]
    assert message["tag"] == "smartq-ticket-11111111-2222-4333-8444-555555555555"


def test_near_turn_and_called_messages_are_actionable() -> None:
    ticket = _ticket()
    service = SimpleNamespace(name="Birth Certificate")

    five = _notification_message(ticket, service, "five_ahead", {"people_ahead": 5, "eta_minutes": 20})
    assert "turn is approaching" in five["body"]
    assert "5 people ahead" in five["body"]

    third = _notification_message(ticket, service, "third_position", {"position": 3, "people_ahead": 2, "eta_minutes": 10})
    assert "waiting area" in third["body"]
    assert "Position 3" in third["body"]

    called = _notification_message(
        SimpleNamespace(public_id=ticket.public_id, token_label=ticket.token_label, status="CALLED"),
        service,
        "called",
        {"counter": {"counter_name": "Counter 04"}},
    )
    assert "Counter 04" in called["body"]
    assert called["requireInteraction"] is True


def test_joined_notification_uses_near_turn_copy_for_short_queues() -> None:
    ticket = _ticket()
    service = SimpleNamespace(name="Birth Certificate")

    five_ahead = _notification_message(
        ticket, service, "joined", {"position": 6, "people_ahead": 5, "eta_minutes": 12}
    )
    assert five_ahead["title"].startswith("Get ready")
    assert "turn is approaching" in five_ahead["body"]

    third_position = _notification_message(
        ticket, service, "joined", {"position": 3, "people_ahead": 2, "eta_minutes": 6}
    )
    assert third_position["title"].startswith("You're nearly up")
    assert "waiting area" in third_position["body"]


def test_progress_notification_is_a_silent_update_to_the_same_card() -> None:
    message = _notification_message(
        _ticket(),
        SimpleNamespace(name="Birth Certificate"),
        "progress",
        {"position": 4, "people_ahead": 3, "eta_minutes": 12},
    )
    assert message["title"] == "Queue update · BD-012"
    assert "Position 4" in message["body"]
    assert "3 people ahead" in message["body"]
    assert message["renotify"] is False
    assert message["silent"] is True
