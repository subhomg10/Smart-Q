"""Reusable queue queries and JSON mapping functions.

Keeping these rules in one module means citizen, operator and public-display
routes all calculate the same queue position and wait estimate.
"""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.catalogue import HEAD_OFFICE_ID
from app.models import Counter, QueueState, Service, Ticket
from app.time_utils import business_date, now_utc

ACTIVE_TICKET_STATUSES = ("WAITING", "CALLED", "SERVING")


def resolve_service(db: Session, service_ref: str) -> Service:
    """Resolve a numeric database ID or the stable frontend service slug."""
    service = None
    if service_ref.isdigit():
        service = db.get(Service, int(service_ref))
    if service is None:
        service = db.scalar(select(Service).where(Service.slug == service_ref))
    if service is None or not service.is_active:
        raise HTTPException(status_code=404, detail="Service was not found or is inactive.")
    return service


def ensure_queue_state(db: Session, service_id: int, location_id: str, queue_date: str | None = None) -> QueueState:
    date_value = queue_date or business_date()
    state = db.scalar(
        select(QueueState).where(
            QueueState.service_id == service_id,
            QueueState.location_id == location_id,
            QueueState.queue_date == date_value,
        )
    )
    if state is None:
        state = QueueState(
            service_id=service_id,
            location_id=location_id,
            queue_date=date_value,
            queue_version=0,
        )
        db.add(state)
        db.flush()
    return state


def bump_queue_version(db: Session, service_id: int, location_id: str, queue_date: str | None = None) -> int:
    date_value = queue_date or business_date()
    state = ensure_queue_state(db, service_id, location_id, date_value)
    state.queue_version += 1
    db.flush()
    db.query(Ticket).filter(
        Ticket.service_id == service_id,
        Ticket.location_id == location_id,
        Ticket.queue_date == date_value,
    ).update({Ticket.queue_version: state.queue_version}, synchronize_session=False)
    db.flush()
    return state.queue_version


def get_queue_version(db: Session, service_id: int, location_id: str, queue_date: str | None = None) -> int:
    state = ensure_queue_state(db, service_id, location_id, queue_date)
    return state.queue_version


def get_counters(db: Session, service_id: int, location_id: str) -> list[Counter]:
    return db.scalars(
        select(Counter)
        .where(Counter.service_id == service_id, Counter.location_id == location_id)
        .order_by(Counter.counter_id)
    ).all()


def counter_payload(counter: Counter) -> dict[str, Any]:
    return {
        "counter_id": str(counter.counter_id),
        "service_id": str(counter.service_id),
        "location_id": counter.location_id,
        "name": counter.name,
        "status": counter.status,
        "is_paused": False,
        "created_at": _iso(counter.created_at),
        "updated_at": _iso(counter.updated_at),
    }


def _iso(value: datetime | None) -> str | None:
    """Serialize database timestamps as explicit UTC ISO-8601 values.

    SQLite returns ``CURRENT_TIMESTAMP`` as a naive datetime even though the
    value is UTC. Treat naive database values as UTC, then normalize aware
    values too. The explicit ``Z`` prevents browsers from interpreting UTC
    timestamps as local wall-clock time (which is especially important for
    elapsed queue timers in Asia/Kolkata).
    """
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def _queue_tickets(db: Session, service_id: int, location_id: str, queue_date: str) -> list[Ticket]:
    return db.scalars(
        select(Ticket)
        .where(
            Ticket.service_id == service_id,
            Ticket.location_id == location_id,
            Ticket.queue_date == queue_date,
        )
        .order_by(Ticket.token_number)
    ).all()


def _waiting_position(tickets: list[Ticket], ticket: Ticket) -> int | None:
    if ticket.status != "WAITING":
        return None
    waiting = [row for row in tickets if row.status == "WAITING"]
    for position, row in enumerate(waiting, start=1):
        if row.ticket_id == ticket.ticket_id:
            return position
    return None


def ticket_payload(db: Session, ticket: Ticket) -> dict[str, Any]:
    service = db.get(Service, ticket.service_id)
    counter = db.get(Counter, ticket.counter_id) if ticket.counter_id else None
    tickets = _queue_tickets(db, ticket.service_id, ticket.location_id, ticket.queue_date)
    position = _waiting_position(tickets, ticket)
    people_ahead = position - 1 if position is not None else (0 if ticket.status in {"CALLED", "SERVING"} else None)
    counters = get_counters(db, ticket.service_id, ticket.location_id)
    available_count = sum(1 for item in counters if item.status == "AVAILABLE")
    parallel_counters = max(available_count, 1)
    eta_minutes = (
        math.ceil((people_ahead or 0) / parallel_counters) * (service.avg_service_minutes if service else 7)
        if position is not None
        else (0 if ticket.status in {"CALLED", "SERVING"} else None)
    )
    queue_version = get_queue_version(db, ticket.service_id, ticket.location_id, ticket.queue_date)

    return {
        "ticket_id": str(ticket.ticket_id),
        "public_id": ticket.public_id,
        "service_id": str(ticket.service_id),
        "location_id": ticket.location_id,
        "service_name": service.name if service else None,
        "queue_date": ticket.queue_date,
        "token_label": ticket.token_label,
        "status": ticket.status,
        "position": position,
        "people_ahead": people_ahead,
        "eta_minutes": eta_minutes,
        "counter": {
            "counter_id": str(counter.counter_id),
            "counter_name": counter.name,
        } if counter else None,
        "created_at": _iso(ticket.created_at),
        "updated_at": _iso(ticket.updated_at),
        "called_at": _iso(ticket.called_at),
        "started_at": _iso(ticket.started_at),
        "completed_at": _iso(ticket.completed_at),
        "skipped_at": _iso(ticket.skipped_at),
        "cancelled_at": _iso(ticket.cancelled_at),
        "queue_version": queue_version,
    }


def queue_snapshot_payload(db: Session, service: Service, location_id: str) -> dict[str, Any]:
    today = business_date()
    tickets = _queue_tickets(db, service.service_id, location_id, today)
    counters = get_counters(db, service.service_id, location_id)
    waiting = [ticket for ticket in tickets if ticket.status == "WAITING"]
    active = [ticket for ticket in tickets if ticket.status in {"CALLED", "SERVING"}]
    version = get_queue_version(db, service.service_id, location_id, today)
    return {
        "service_id": str(service.service_id),
        "queue_date": today,
        "queue_version": version,
        "waiting_count": len(waiting),
        "active_counters": sum(1 for counter in counters if counter.status != "OFFLINE"),
        "available_counters": sum(1 for counter in counters if counter.status == "AVAILABLE"),
        "currently_serving": [
            {
                "token_label": ticket.token_label,
                "counter_name": ticket.counter.name if ticket.counter else "Unassigned counter",
                "status": ticket.status,
            }
            for ticket in active
        ],
        "next_tokens": [
            {"token_label": ticket.token_label, "status": ticket.status}
            for ticket in waiting[:6]
        ],
    }


def admin_ticket_payload(db: Session, ticket: Ticket) -> dict[str, Any]:
    full = ticket_payload(db, ticket)
    return {
        "ticket_id": full["ticket_id"],
        "public_id": full["public_id"],
        "token_label": full["token_label"],
        "status": full["status"],
        "counter": full["counter"],
        "created_at": full["created_at"],
        "updated_at": full["updated_at"],
        "called_at": full["called_at"],
        "started_at": full["started_at"],
        "completed_at": full["completed_at"],
        "skipped_at": full["skipped_at"],
        "cancelled_at": full["cancelled_at"],
        "position": full["position"],
        "people_ahead": full["people_ahead"],
        "eta_minutes": full["eta_minutes"],
    }


def require_head_office_location(location_id: str | None) -> str:
    selected = location_id or HEAD_OFFICE_ID
    if selected != HEAD_OFFICE_ID:
        raise HTTPException(status_code=404, detail="Only the SMC Head Office is configured in this SMART-Q release.")
    return selected


def active_ticket_count(db: Session, user_id: int) -> int:
    return int(
        db.scalar(
            select(func.count(Ticket.ticket_id)).where(
                Ticket.user_id == user_id,
                Ticket.queue_date == business_date(),
                Ticket.status.in_(ACTIVE_TICKET_STATUSES),
            )
        )
        or 0
    )
