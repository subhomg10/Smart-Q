"""Citizen ticket creation, tracking, and cancellation endpoints."""

from __future__ import annotations

from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.catalogue import HEAD_OFFICE_ID
from app.database import get_db
from app.models import Counter, Service, Ticket
from app.queue_logic import (
    ACTIVE_TICKET_STATUSES,
    active_ticket_count,
    bump_queue_version,
    queue_snapshot_payload,
    require_head_office_location,
    resolve_service,
    ticket_payload,
)
from app.realtime import queue_event_hub
from app.push_service import notify_ticket_joined, notify_waiting_position_milestones
from app.schemas import TicketCreateIn
from app.security import get_current_identity
from app.time_utils import business_date, now_utc

router = APIRouter(prefix="/api", tags=["Citizen tickets"])


@router.post("/tickets", status_code=status.HTTP_201_CREATED)
async def create_ticket(
    payload: TicketCreateIn,
    identity: dict = Depends(get_current_identity),
    location_id: str | None = Query(default=None),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
) -> dict:
    if identity.get("role") != "citizen":
        raise HTTPException(status_code=403, detail="A citizen session is required to join a queue.")
    service = resolve_service(db, payload.service_id)
    if not service.accepts_tokens:
        raise HTTPException(status_code=409, detail="This service is not accepting queue tokens.")
    location = require_head_office_location(location_id)
    key = (idempotency_key or str(uuid4())).strip()

    existing = db.scalar(select(Ticket).where(Ticket.idempotency_key == key))
    if existing:
        if existing.user_id != int(identity["sub"]):
            raise HTTPException(status_code=409, detail="This request key has already been used.")
        return ticket_payload(db, existing)

    if active_ticket_count(db, int(identity["sub"])) >= 3:
        raise HTTPException(
            status_code=409,
            detail="You already have 3 active queues. Leave or complete one before joining another.",
        )

    today = business_date()
    last_number = db.scalar(
        select(func.max(Ticket.token_number)).where(
            Ticket.service_id == service.service_id,
            Ticket.location_id == location,
            Ticket.queue_date == today,
        )
    ) or 0
    token_number = int(last_number) + 1
    ticket = Ticket(
        public_id=str(uuid4()),
        user_id=int(identity["sub"]),
        service_id=service.service_id,
        location_id=location,
        queue_date=today,
        token_number=token_number,
        token_label=f"{service.prefix}-{token_number:03d}",
        status="WAITING",
        idempotency_key=key,
    )
    db.add(ticket)
    try:
        version = bump_queue_version(db, service.service_id, location, today)
        db.commit()
        db.refresh(ticket)
    except IntegrityError as exc:
        db.rollback()
        # A concurrent insert with the same browser retry key is safe to read.
        existing = db.scalar(select(Ticket).where(Ticket.idempotency_key == key))
        if existing and existing.user_id == int(identity["sub"]):
            return ticket_payload(db, existing)
        raise HTTPException(status_code=409, detail="Another visitor joined at the same time. Please retry.") from exc

    result = ticket_payload(db, ticket)
    summary = queue_snapshot_payload(db, service, location)
    await queue_event_hub.broadcast_queue_change(str(service.service_id), location, version, summary)
    # Push is sent only to the authenticated citizen who owns this ticket.
    await notify_ticket_joined(db, ticket)
    await notify_waiting_position_milestones(
        db, service.service_id, location, today, skip_ticket_id=ticket.ticket_id
    )
    print(
        f"[SMART-Q][QUEUE] Ticket created · token={ticket.token_label} · service={service.slug} · user={ticket.user_id}",
        flush=True,
    )
    return result


@router.get("/tickets/mine")
def list_my_tickets(
    limit: int = Query(default=100, ge=1, le=200),
    identity: dict = Depends(get_current_identity),
    db: Session = Depends(get_db),
) -> dict:
    """Return the signed-in citizen's own tickets, newest first."""
    if identity.get("role") != "citizen":
        raise HTTPException(status_code=403, detail="A citizen session is required to view your queues.")

    tickets = db.scalars(
        select(Ticket)
        .where(Ticket.user_id == int(identity["sub"]))
        .order_by(Ticket.created_at.desc(), Ticket.ticket_id.desc())
        .limit(limit)
    ).all()
    return {"items": [ticket_payload(db, ticket) for ticket in tickets], "count": len(tickets)}


@router.get("/tickets/{public_id}")
def get_ticket(
    public_id: str,
    identity: dict = Depends(get_current_identity),
    db: Session = Depends(get_db),
) -> dict:
    ticket = db.scalar(select(Ticket).where(Ticket.public_id == public_id))
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket was not found.")
    is_owner = identity.get("role") == "citizen" and ticket.user_id == int(identity["sub"])
    is_admin = identity.get("role") == "admin"
    if not (is_owner or is_admin):
        raise HTTPException(status_code=403, detail="You do not have access to this ticket.")
    return ticket_payload(db, ticket)


@router.post("/tickets/{public_id}/cancel")
async def cancel_ticket(
    public_id: str,
    identity: dict = Depends(get_current_identity),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
) -> dict:
    ticket = db.scalar(select(Ticket).where(Ticket.public_id == public_id))
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket was not found.")
    if identity.get("role") != "citizen" or ticket.user_id != int(identity["sub"]):
        raise HTTPException(status_code=403, detail="Only the ticket owner can leave this queue.")
    if ticket.status == "CANCELLED":
        return ticket_payload(db, ticket)
    if ticket.status != "WAITING":
        raise HTTPException(status_code=409, detail="Only a waiting ticket can be cancelled. Please contact the operator after you are called.")

    ticket.status = "CANCELLED"
    ticket.cancelled_at = now_utc()
    ticket.updated_at = now_utc()
    version = bump_queue_version(db, ticket.service_id, ticket.location_id, ticket.queue_date)
    db.commit()
    db.refresh(ticket)
    service = db.get(Service, ticket.service_id)
    summary = queue_snapshot_payload(db, service, ticket.location_id)
    await queue_event_hub.broadcast_queue_change(str(ticket.service_id), ticket.location_id, version, summary)
    await notify_waiting_position_milestones(db, ticket.service_id, ticket.location_id, ticket.queue_date)
    print(f"[SMART-Q][QUEUE] Ticket cancelled · token={ticket.token_label}", flush=True)
    return ticket_payload(db, ticket)
