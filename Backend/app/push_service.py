"""Server-side Web Push delivery and queue milestone notifications.

The browser owns the permission and subscription. The backend stores only the
browser endpoint/keys against the authenticated citizen and sends public queue
updates to that citizen. Admin users are never push recipients.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.config import (
    BACKEND_ROOT,
    VAPID_PRIVATE_KEY,
    VAPID_PRIVATE_KEY_PATH,
    VAPID_PUBLIC_KEY,
    VAPID_SUBJECT,
)
from app.models import PushSubscription, Service, Ticket, TicketNotificationState
from app.queue_logic import ticket_payload

logger = logging.getLogger("smartq.push")


def push_is_configured() -> bool:
    if not VAPID_PUBLIC_KEY:
        return False
    if VAPID_PRIVATE_KEY:
        return True
    if VAPID_PRIVATE_KEY_PATH:
        key_path = Path(VAPID_PRIVATE_KEY_PATH)
        if not key_path.is_absolute():
            key_path = BACKEND_ROOT / key_path
        return key_path.is_file()
    return False


def _private_key_reference() -> str:
    """Return a PEM file path (preferred) or an explicitly supplied DER key."""
    if VAPID_PRIVATE_KEY_PATH:
        key_path = Path(VAPID_PRIVATE_KEY_PATH)
        if not key_path.is_absolute():
            key_path = BACKEND_ROOT / key_path
        return str(key_path.resolve())
    return VAPID_PRIVATE_KEY


def _send_one(subscription: dict[str, str], message: dict[str, Any]) -> tuple[bool, bool, str | None]:
    """Send synchronously in a worker thread. Returns (sent, expired, error)."""
    try:
        from pywebpush import WebPushException, webpush
    except ImportError:
        return False, False, "pywebpush is not installed; run pip install -r requirements.txt"

    try:
        webpush(
            subscription_info={
                "endpoint": subscription["endpoint"],
                "keys": {"p256dh": subscription["p256dh"], "auth": subscription["auth"]},
            },
            data=json.dumps(message, separators=(",", ":")),
            vapid_private_key=_private_key_reference(),
            vapid_claims={"sub": VAPID_SUBJECT},
            ttl=60 * 60,
        )
        return True, False, None
    except WebPushException as exc:
        response = getattr(exc, "response", None)
        status_code = getattr(response, "status_code", None)
        return False, status_code in {404, 410}, str(exc)
    except Exception as exc:  # Keep one bad endpoint from failing a queue action.
        return False, False, str(exc)


async def send_push_to_user(db: Session, user_id: int, message: dict[str, Any]) -> int:
    """Send a push to every browser registered by a citizen. Returns sends."""
    if not push_is_configured():
        logger.info("[SMART-Q][PUSH][SKIP] VAPID keys are not configured; foreground notifications remain available")
        return 0

    subscriptions = db.scalars(
        select(PushSubscription).where(PushSubscription.user_id == user_id)
    ).all()
    if not subscriptions:
        logger.info("[SMART-Q][PUSH][SKIP] No registered browser subscription · user_id=%s", user_id)
        return 0

    sent = 0
    expired_endpoints: list[str] = []
    for item in subscriptions:
        details = {
            "endpoint": item.endpoint,
            "p256dh": item.p256dh,
            "auth": item.auth,
        }
        ok, expired, error = await run_in_threadpool(_send_one, details, message)
        if ok:
            sent += 1
        elif expired:
            expired_endpoints.append(item.endpoint)
            logger.info("[SMART-Q][PUSH] Removed expired subscription · user_id=%s", user_id)
        elif error:
            logger.warning("[SMART-Q][PUSH][ERROR] user_id=%s · %s", user_id, error)

    for endpoint in expired_endpoints:
        stale = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == endpoint))
        if stale is not None:
            db.delete(stale)
    if expired_endpoints:
        db.commit()

    if sent:
        logger.info("[SMART-Q][PUSH] Delivered notification · user_id=%s · devices=%s · stage=%s", user_id, sent, message.get("data", {}).get("stage"))
    return sent


def _notification_message(ticket: Ticket, service: Service | None, stage: str, details: dict[str, Any]) -> dict[str, Any]:
    token = ticket.token_label
    service_name = service.name if service else "SMC service"
    position = details.get("position")
    people_ahead = details.get("people_ahead")
    eta = details.get("eta_minutes")
    counter = details.get("counter")
    eta_text = f"Estimated wait: about {eta} min." if isinstance(eta, int) else "Estimated wait will update as the queue moves."
    ahead_text = (
        f"{people_ahead} {'person' if people_ahead == 1 else 'people'} ahead"
        if people_ahead is not None else "People ahead updating"
    )

    if stage == "joined":
        position_text = f"Position {position}" if position is not None else "Your place is reserved"
        ahead_text = ahead_text if people_ahead is not None else "Queue position is being updated"
        if position is not None and position <= 3:
            body = f"Your turn is close. Please move towards the waiting area.\n{position_text} · {ahead_text}\n{eta_text}"
            title = f"You're nearly up · {token}"
        elif people_ahead is not None and people_ahead <= 5:
            body = f"Your turn is approaching. Please keep your phone nearby.\n{position_text} · {ahead_text}\n{eta_text}"
            title = f"Get ready · {token}"
        else:
            body = f"You're in the queue for {service_name}.\n{position_text} · {ahead_text}\n{eta_text}"
            title = f"Queue joined · {token}"
    elif stage == "progress":
        position_text = f"Position {position}" if position is not None else "Position updating"
        body = f"{position_text} · {ahead_text}\n{eta_text}"
        title = f"Queue update · {token}"
    elif stage == "five_ahead":
        ahead = ahead_text if people_ahead is not None else "5 people ahead"
        body = f"Your turn is approaching. Please keep your phone nearby.\n{ahead} · {eta_text}"
        title = f"Get ready · {token}"
    elif stage == "third_position":
        body = f"You're almost next. Please move towards the waiting area.\nPosition {position or 3} · {ahead_text} · {eta_text}"
        title = f"You're nearly up · {token}"
    elif stage == "called":
        counter_name = counter.get("counter_name") if isinstance(counter, dict) else None
        body = f"Your turn is now. Please proceed to {counter_name or 'the assigned counter'}.\nToken {token} · {service_name}"
        title = f"It's your turn · {token}"
    else:
        body = f"Your queue status has been updated.\n{service_name} · {token}"
        title = f"SMART-Q update · {token}"

    return {
        "title": title,
        "body": body,
        # Reusing the ticket tag replaces its previous entry in notification shade.
        "tag": f"smartq-ticket-{ticket.public_id}",
        # Progress snapshots replace the same ticket card silently. Milestones
        # and the initial join are allowed to alert the citizen again.
        "renotify": stage != "progress",
        "silent": stage == "progress",
        "requireInteraction": stage == "called",
        "icon": "/smart-q-logo.png",
        "badge": "/smart-q-favicon.png",
        "data": {
            "stage": stage,
            "public_id": ticket.public_id,
            "token_label": token,
            "service_name": service_name,
            "position": position,
            "people_ahead": people_ahead,
            "eta_minutes": eta,
            "status": ticket.status,
            "counter_name": counter.get("counter_name") if isinstance(counter, dict) else None,
            "url": f"/citizen/tickets/{ticket.public_id}",
        },
    }


def _get_notification_state(db: Session, ticket: Ticket) -> TicketNotificationState:
    state = db.get(TicketNotificationState, ticket.ticket_id)
    if state is None:
        state = TicketNotificationState(ticket_id=ticket.ticket_id)
        db.add(state)
        db.flush()
    return state


async def notify_ticket_joined(db: Session, ticket: Ticket) -> None:
    state = _get_notification_state(db, ticket)
    if state.joined_sent:
        return
    details = ticket_payload(db, ticket)
    service = db.get(Service, ticket.service_id)
    sent = await send_push_to_user(
        db, ticket.user_id, _notification_message(ticket, service, "joined", details)
    )
    if sent:
        state.joined_sent = True
        # The initial queue-joined message already contains these values. Avoid
        # immediately replacing it with an identical near-turn reminder when a
        # citizen joins an almost-empty queue.
        if details.get("people_ahead") is not None and details["people_ahead"] <= 5:
            state.five_ahead_sent = True
        if details.get("position") is not None and details["position"] <= 3:
            state.third_position_sent = True
        db.commit()


async def notify_waiting_position_milestones(
    db: Session,
    service_id: int,
    location_id: str,
    queue_date: str,
    *,
    skip_ticket_id: int | None = None,
) -> None:
    """Refresh each citizen's live ticket card and send one-time queue milestones."""
    waiting = db.scalars(
        select(Ticket)
        .where(
            Ticket.service_id == service_id,
            Ticket.location_id == location_id,
            Ticket.queue_date == queue_date,
            Ticket.status == "WAITING",
        )
        .order_by(Ticket.token_number)
    ).all()
    service = db.get(Service, service_id)
    changed = False

    for position, ticket in enumerate(waiting, start=1):
        people_ahead = position - 1
        state = _get_notification_state(db, ticket)
        details = ticket_payload(db, ticket)
        details["position"] = position
        details["people_ahead"] = people_ahead

        # The third-position message is the more urgent milestone. If a queue
        # moves from six ahead directly to two ahead, send the urgent message
        # once and mark the earlier milestone as superseded.
        if position <= 3 and not state.third_position_sent:
            sent = await send_push_to_user(
                db, ticket.user_id, _notification_message(ticket, service, "third_position", details)
            )
            if sent:
                state.third_position_sent = True
                state.five_ahead_sent = True
                changed = True
        elif people_ahead <= 5 and not state.five_ahead_sent:
            sent = await send_push_to_user(
                db, ticket.user_id, _notification_message(ticket, service, "five_ahead", details)
            )
            if sent:
                state.five_ahead_sent = True
                changed = True
        elif state.joined_sent and ticket.ticket_id != skip_ticket_id:
            # Keep the one persistent notification card current between
            # milestone alerts. The service worker marks this update silent.
            await send_push_to_user(
                db, ticket.user_id, _notification_message(ticket, service, "progress", details)
            )

    if changed:
        db.commit()


async def notify_ticket_called(db: Session, ticket: Ticket) -> None:
    state = _get_notification_state(db, ticket)
    if state.called_sent:
        return
    details = ticket_payload(db, ticket)
    service = db.get(Service, ticket.service_id)
    sent = await send_push_to_user(
        db, ticket.user_id, _notification_message(ticket, service, "called", details)
    )
    if sent:
        state.called_sent = True
        db.commit()
