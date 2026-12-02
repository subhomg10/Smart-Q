"""Seed the SMC Head Office services and their initial counters."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.catalogue import AVERAGE_SERVICE_MINUTES, HEAD_OFFICE_ID, SERVICES
from app.models import Counter, QueueState, Service
from app.time_utils import business_date


def seed_catalogue(db: Session) -> None:
    for slug, name, prefix in SERVICES:
        service = db.scalar(select(Service).where(Service.slug == slug))
        if service is None:
            service = Service(
                slug=slug,
                name=name,
                prefix=prefix,
                is_active=True,
                accepts_tokens=True,
                avg_service_minutes=AVERAGE_SERVICE_MINUTES,
            )
            db.add(service)
            db.flush()

        # The mock frontend seeds three desks for two high-volume services and
        # two desks for the remaining Head Office services. Use the same pattern.
        counter_count = 3 if slug in {"birth-certificate", "property-tax"} else 2
        existing_counters = db.scalars(
            select(Counter).where(
                Counter.service_id == service.service_id,
                Counter.location_id == HEAD_OFFICE_ID,
            )
        ).all()
        if not existing_counters:
            for number in range(1, counter_count + 1):
                db.add(
                    Counter(
                        service_id=service.service_id,
                        location_id=HEAD_OFFICE_ID,
                        name=f"SMC Head Office · Desk {number:02d}",
                        status="AVAILABLE",
                    )
                )

        today = business_date()
        queue_state = db.scalar(
            select(QueueState).where(
                QueueState.service_id == service.service_id,
                QueueState.location_id == HEAD_OFFICE_ID,
                QueueState.queue_date == today,
            )
        )
        if queue_state is None:
            db.add(
                QueueState(
                    service_id=service.service_id,
                    location_id=HEAD_OFFICE_ID,
                    queue_date=today,
                    queue_version=0,
                )
            )

    db.commit()
