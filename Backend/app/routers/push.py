"""Citizen-only browser push registration endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import VAPID_PUBLIC_KEY
from app.push_service import push_is_configured
from app.database import get_db
from app.models import PushSubscription
from app.schemas import PushSubscriptionDeleteIn, PushSubscriptionIn
from app.security import get_current_identity
from app.time_utils import now_utc

router = APIRouter(prefix="/api/push", tags=["Citizen push notifications"])


@router.get("/public-key")
def get_push_public_key() -> dict:
    """Expose only the public VAPID key; never expose the private key."""
    configured = push_is_configured()
    return {"enabled": configured, "public_key": VAPID_PUBLIC_KEY if configured else None}


@router.post("/subscriptions", status_code=status.HTTP_201_CREATED)
def register_push_subscription(
    payload: PushSubscriptionIn,
    identity: dict = Depends(get_current_identity),
    db: Session = Depends(get_db),
) -> dict:
    """Attach this browser endpoint to the signed-in citizen, not to a URL ID."""
    if identity.get("role") != "citizen":
        raise HTTPException(status_code=403, detail="Only citizen sessions can enable queue notifications.")

    user_id = int(identity["sub"])
    subscription = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == payload.endpoint))
    if subscription is None:
        subscription = PushSubscription(
            user_id=user_id, endpoint=payload.endpoint,
            p256dh=payload.keys.p256dh, auth=payload.keys.auth,
        )
        db.add(subscription)
    else:
        # A browser endpoint can be re-associated after a visitor signs in again.
        subscription.user_id = user_id
        subscription.p256dh = payload.keys.p256dh
        subscription.auth = payload.keys.auth
        subscription.updated_at = now_utc()

    db.commit()
    print(f"[SMART-Q][PUSH] Citizen subscription registered · user_id={user_id}", flush=True)
    return {"registered": True, "message": "Queue notifications are enabled for this browser."}


@router.delete("/subscriptions")
def remove_push_subscription(
    payload: PushSubscriptionDeleteIn,
    identity: dict = Depends(get_current_identity),
    db: Session = Depends(get_db),
) -> dict:
    """Unregister the current citizen's browser endpoint during sign-out."""
    if identity.get("role") != "citizen":
        raise HTTPException(status_code=403, detail="Only citizen sessions can manage queue notifications.")
    subscription = db.scalar(
        select(PushSubscription).where(
            PushSubscription.endpoint == payload.endpoint,
            PushSubscription.user_id == int(identity["sub"]),
        )
    )
    if subscription is not None:
        db.delete(subscription)
        db.commit()
    return {"removed": True}
