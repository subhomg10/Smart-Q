"""Public service catalogue and queue-status endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Service
from app.queue_logic import queue_snapshot_payload, require_head_office_location, resolve_service

router = APIRouter(prefix="/api/services", tags=["Services and public queues"])


def _service_payload(service: Service) -> dict:
    return {
        "service_id": str(service.service_id),
        "name": service.name,
        "slug": service.slug,
        "prefix": service.prefix,
        "is_active": service.is_active,
        "accepts_tokens": service.accepts_tokens,
        "avg_service_minutes": service.avg_service_minutes,
    }


@router.get("")
def list_services(db: Session = Depends(get_db)) -> dict:
    rows = db.scalars(
        select(Service).where(Service.is_active.is_(True)).order_by(Service.service_id)
    ).all()
    items = [_service_payload(service) for service in rows]
    print(f"[SMART-Q][SERVICE] Catalogue returned · count={len(items)}", flush=True)
    return {"items": items, "count": len(items)}


@router.get("/{service_ref}")
def get_service(service_ref: str, db: Session = Depends(get_db)) -> dict:
    service = resolve_service(db, service_ref)
    return _service_payload(service)


@router.get("/{service_ref}/queue-status")
def get_queue_status(
    service_ref: str,
    location_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict:
    service = resolve_service(db, service_ref)
    location = require_head_office_location(location_id)
    return queue_snapshot_payload(db, service, location)
