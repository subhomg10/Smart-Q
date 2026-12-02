"""Queue WebSocket channels consumed by the citizen, operator and display UIs."""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.database import SessionLocal
from app.models import Service
from app.queue_logic import require_head_office_location, resolve_service
from app.realtime import queue_event_hub

router = APIRouter(tags=["Live updates"])


async def _serve_socket(channel: str, service_ref: str, location_ref: str | None, socket: WebSocket) -> None:
    with SessionLocal() as db:
        try:
            service = resolve_service(db, service_ref)
            location_id = require_head_office_location(location_ref)
        except Exception:
            await socket.close(code=1008, reason="Unknown SMART-Q service or location")
            return
        service_id = str(service.service_id)

    await queue_event_hub.connect(channel, service_id, location_id, socket)
    try:
        # The browser currently uses this channel as a one-way event stream.
        # Waiting for any inbound frame also lets us notice a disconnected tab.
        while True:
            await socket.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        await queue_event_hub.disconnect(channel, service_id, location_id, socket)


@router.websocket("/ws/queue/{service_ref}")
async def public_queue_socket(
    service_ref: str,
    socket: WebSocket,
    location_id: str | None = None,
) -> None:
    await _serve_socket("queue", service_ref, location_id, socket)


@router.websocket("/ws/admin/queues/{service_ref}")
async def admin_queue_socket(
    service_ref: str,
    socket: WebSocket,
    location_id: str | None = None,
) -> None:
    # Events reveal only public token/counter status, never user identity or email.
    # Mutating operator actions remain protected by bearer-token REST endpoints.
    await _serve_socket("admin", service_ref, location_id, socket)
