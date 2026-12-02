"""Protected operator endpoints for the SMC Head Office console."""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Counter, Service, Ticket
from app.queue_logic import (
    ACTIVE_TICKET_STATUSES,
    admin_ticket_payload,
    bump_queue_version,
    counter_payload,
    get_counters,
    queue_snapshot_payload,
    require_head_office_location,
    resolve_service,
)
from app.realtime import queue_event_hub
from app.push_service import notify_ticket_called, notify_waiting_position_milestones
from app.schemas import CallNextIn, CounterUpdateIn
from app.security import require_admin
from app.time_utils import business_date, now_utc

router = APIRouter(prefix="/api/admin", tags=["Operator console"], dependencies=[Depends(require_admin)])


def _ticket_by_identifier(db: Session, ticket_ref: str) -> Ticket:
    ticket = None
    if ticket_ref.isdigit():
        ticket = db.get(Ticket, int(ticket_ref))
    if ticket is None:
        ticket = db.scalar(select(Ticket).where(Ticket.public_id == ticket_ref))
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket was not found.")
    return ticket


def _action_payload(db: Session, ticket: Ticket, queue_version: int) -> dict:
    counter = db.get(Counter, ticket.counter_id) if ticket.counter_id else None
    return {
        "ticket_id": str(ticket.ticket_id),
        "token_label": ticket.token_label,
        "status": ticket.status,
        "counter_status": counter.status if counter else None,
        "updated_at": ticket.updated_at.isoformat() if ticket.updated_at else now_utc().isoformat(),
        "queue_version": queue_version,
    }


def _release_counter(db: Session, ticket: Ticket) -> Counter | None:
    if not ticket.counter_id:
        return None
    counter = db.get(Counter, ticket.counter_id)
    if counter and counter.status == "OCCUPIED":
        counter.status = "AVAILABLE"
        counter.updated_at = now_utc()
    return counter


async def _publish_queue_change(db: Session, service_id: int, location_id: str, version: int) -> None:
    service = db.get(Service, service_id)
    summary = queue_snapshot_payload(db, service, location_id)
    await queue_event_hub.broadcast_queue_change(str(service_id), location_id, version, summary)


@router.get("/dashboard")
def get_admin_dashboard(db: Session = Depends(get_db)) -> dict:
    today = business_date()
    services = db.scalars(select(Service).where(Service.is_active.is_(True)).order_by(Service.service_id)).all()
    service_rows = []
    total_waiting = 0
    total_serving = 0
    for service in services:
        tickets = db.scalars(
            select(Ticket).where(
                Ticket.service_id == service.service_id,
                Ticket.location_id == "head-office",
                Ticket.queue_date == today,
            )
        ).all()
        counters = get_counters(db, service.service_id, "head-office")
        waiting = sum(1 for ticket in tickets if ticket.status == "WAITING")
        serving = sum(1 for ticket in tickets if ticket.status in {"CALLED", "SERVING"})
        total_waiting += waiting
        total_serving += serving
        service_rows.append(
            {
                "service_id": str(service.service_id),
                "service_name": service.name,
                "waiting_count": waiting,
                "active_counters": sum(1 for counter in counters if counter.status != "OFFLINE"),
                "available_counters": sum(1 for counter in counters if counter.status == "AVAILABLE"),
            }
        )

    today_tickets = db.scalars(select(Ticket).where(Ticket.queue_date == today)).all()
    all_counters = db.scalars(select(Counter).where(Counter.location_id == "head-office")).all()
    return {
        "generated_at": now_utc().isoformat(),
        "services_count": len(services),
        "waiting_count": total_waiting,
        "serving_count": total_serving,
        "completed_today": sum(1 for ticket in today_tickets if ticket.status == "COMPLETED"),
        "active_counters": sum(1 for counter in all_counters if counter.status != "OFFLINE"),
        "services": service_rows,
    }


@router.get("/queues/{service_ref}")
def get_admin_queue(
    service_ref: str,
    location_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict:
    service = resolve_service(db, service_ref)
    location = require_head_office_location(location_id)
    today = business_date()
    tickets = db.scalars(
        select(Ticket)
        .where(
            Ticket.service_id == service.service_id,
            Ticket.location_id == location,
            Ticket.queue_date == today,
        )
        .order_by(Ticket.token_number)
    ).all()
    snapshot = queue_snapshot_payload(db, service, location)
    return {
        "service_id": str(service.service_id),
        "queue_date": today,
        "queue_version": snapshot["queue_version"],
        "waiting_count": snapshot["waiting_count"],
        "counters": [counter_payload(counter) for counter in get_counters(db, service.service_id, location)],
        "tickets": [admin_ticket_payload(db, ticket) for ticket in tickets],
    }


@router.post("/queues/{service_ref}/call-next")
async def call_next(
    service_ref: str,
    payload: CallNextIn,
    location_id: str | None = Query(default=None),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
) -> dict:
    service = resolve_service(db, service_ref)
    location = require_head_office_location(location_id)
    counter_ref = payload.counter_id
    if not counter_ref.isdigit():
        raise HTTPException(status_code=404, detail="The selected counter was not found.")
    counter = db.get(Counter, int(counter_ref))
    if not counter or counter.service_id != service.service_id or counter.location_id != location:
        raise HTTPException(status_code=404, detail="The selected counter does not belong to this service and office.")

    if idempotency_key:
        previous = db.scalar(select(Ticket).where(Ticket.call_idempotency_key == idempotency_key))
        if previous:
            return {
                "ticket_id": str(previous.ticket_id),
                "public_id": previous.public_id,
                "token_label": previous.token_label,
                "status": previous.status,
                "counter": {"counter_id": str(counter.counter_id), "counter_name": counter.name},
                "called_at": (previous.called_at or previous.updated_at or now_utc()).isoformat(),
                "queue_version": previous.queue_version,
            }

    if counter.status != "AVAILABLE":
        raise HTTPException(status_code=409, detail="This counter is not available to call another visitor.")

    ticket = db.scalar(
        select(Ticket)
        .where(
            Ticket.service_id == service.service_id,
            Ticket.location_id == location,
            Ticket.queue_date == business_date(),
            Ticket.status == "WAITING",
        )
        .order_by(Ticket.token_number)
        .with_for_update()
        .limit(1)
    )
    if ticket is None:
        raise HTTPException(status_code=409, detail="There are no waiting visitors in this queue.")

    now = now_utc()
    ticket.status = "CALLED"
    ticket.counter_id = counter.counter_id
    ticket.called_at = now
    ticket.updated_at = now
    ticket.call_idempotency_key = idempotency_key
    counter.status = "OCCUPIED"
    counter.updated_at = now
    version = bump_queue_version(db, service.service_id, location, ticket.queue_date)
    db.commit()
    db.refresh(ticket)
    await _publish_queue_change(db, service.service_id, location, version)
    await queue_event_hub.broadcast_counter_change(str(service.service_id), location, counter_payload(counter))
    await notify_ticket_called(db, ticket)
    await notify_waiting_position_milestones(db, service.service_id, location, ticket.queue_date)
    print(f"[SMART-Q][OPERATOR] Called next · token={ticket.token_label} · counter={counter.name}", flush=True)
    return {
        "ticket_id": str(ticket.ticket_id),
        "public_id": ticket.public_id,
        "token_label": ticket.token_label,
        "status": ticket.status,
        "counter": {"counter_id": str(counter.counter_id), "counter_name": counter.name},
        "called_at": now.isoformat(),
        "queue_version": version,
    }


async def _change_ticket_status(db: Session, ticket_ref: str, action: str) -> dict:
    ticket = _ticket_by_identifier(db, ticket_ref)
    now = now_utc()

    if action == "start":
        if ticket.status != "CALLED":
            raise HTTPException(status_code=409, detail="Only a called ticket can be started.")
        ticket.status = "SERVING"
        ticket.started_at = now
    elif action == "complete":
        if ticket.status not in {"CALLED", "SERVING"}:
            raise HTTPException(status_code=409, detail="Only a called or serving ticket can be completed.")
        ticket.status = "COMPLETED"
        ticket.completed_at = now
        _release_counter(db, ticket)
    elif action == "skip":
        if ticket.status != "CALLED":
            raise HTTPException(status_code=409, detail="Only a called ticket can be skipped.")
        ticket.status = "SKIPPED"
        ticket.skipped_at = now
        _release_counter(db, ticket)
    elif action == "cancel":
        if ticket.status not in ACTIVE_TICKET_STATUSES:
            raise HTTPException(status_code=409, detail="This ticket is no longer active.")
        ticket.status = "CANCELLED"
        ticket.cancelled_at = now
        _release_counter(db, ticket)
    else:
        raise HTTPException(status_code=400, detail="Unknown ticket operation.")

    ticket.updated_at = now
    version = bump_queue_version(db, ticket.service_id, ticket.location_id, ticket.queue_date)
    db.commit()
    db.refresh(ticket)
    counter = db.get(Counter, ticket.counter_id) if ticket.counter_id else None
    await _publish_queue_change(db, ticket.service_id, ticket.location_id, version)
    await notify_waiting_position_milestones(db, ticket.service_id, ticket.location_id, ticket.queue_date)
    if counter:
        await queue_event_hub.broadcast_counter_change(
            str(ticket.service_id), ticket.location_id, counter_payload(counter)
        )
    print(f"[SMART-Q][OPERATOR] Ticket {action} · token={ticket.token_label} · status={ticket.status}", flush=True)
    return _action_payload(db, ticket, version)


@router.post("/tickets/{ticket_ref}/start")
async def start_ticket(ticket_ref: str, db: Session = Depends(get_db)) -> dict:
    return await _change_ticket_status(db, ticket_ref, "start")


@router.post("/tickets/{ticket_ref}/complete")
async def complete_ticket(ticket_ref: str, db: Session = Depends(get_db)) -> dict:
    return await _change_ticket_status(db, ticket_ref, "complete")


@router.post("/tickets/{ticket_ref}/skip")
async def skip_ticket(ticket_ref: str, db: Session = Depends(get_db)) -> dict:
    return await _change_ticket_status(db, ticket_ref, "skip")


@router.post("/tickets/{ticket_ref}/cancel")
async def cancel_ticket_admin(ticket_ref: str, db: Session = Depends(get_db)) -> dict:
    return await _change_ticket_status(db, ticket_ref, "cancel")


@router.patch("/counters/{counter_ref}")
async def update_counter(
    counter_ref: str,
    payload: CounterUpdateIn,
    db: Session = Depends(get_db),
) -> dict:
    if not counter_ref.isdigit():
        raise HTTPException(status_code=404, detail="Counter was not found.")
    counter = db.get(Counter, int(counter_ref))
    if not counter:
        raise HTTPException(status_code=404, detail="Counter was not found.")
    if counter.status == "OCCUPIED":
        raise HTTPException(status_code=409, detail="Finish or advance the current visitor before changing counter availability.")
    counter.status = payload.status
    counter.updated_at = now_utc()
    version = bump_queue_version(db, counter.service_id, counter.location_id)
    db.commit()
    db.refresh(counter)
    await _publish_queue_change(db, counter.service_id, counter.location_id, version)
    await queue_event_hub.broadcast_counter_change(
        str(counter.service_id), counter.location_id, counter_payload(counter)
    )
    # A counter becoming available/offline changes estimated wait times even
    # when the number of people ahead has not changed. Refresh citizen cards.
    await notify_waiting_position_milestones(
        db, counter.service_id, counter.location_id, business_date()
    )
    print(f"[SMART-Q][OPERATOR] Counter status updated · {counter.name}={counter.status}", flush=True)
    return counter_payload(counter)
