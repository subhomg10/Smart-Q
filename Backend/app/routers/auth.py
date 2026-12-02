"""Citizen and operator authentication endpoints."""

from __future__ import annotations

import secrets
import smtplib
import time
from email.message import EmailMessage
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import ADMIN_EMAIL, ADMIN_PASSWORD
from app.database import get_db
from app.models import User
from app.schemas import (
    AdminLoginIn,
    CitizenLoginIn,
    OTPVerifyIn,
    RegisterIn,
    VisitorSessionIn,
)
from app.security import create_access_token, hash_password, verify_password
from app.time_utils import now_utc

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
_pending_otps: dict[str, tuple[str, float]] = {}


def _session_response(subject: str, role: str, label: str, created_at: str) -> dict[str, Any]:
    access_token, expires_in = create_access_token(subject, role, label)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": expires_in,
        "identity": {
            "id": str(subject),
            "label": label,
            "created_at": created_at,
            "role": role,
        },
    }


@router.post("/visitor", status_code=status.HTTP_201_CREATED)
def create_visitor_session(
    payload: VisitorSessionIn,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Create a server-side visitor identity for the no-login citizen journey."""
    label = "Citizen" if payload.entry_mode == "citizen" else "Visitor"
    user = User(display_name=label, email=None, password_hash=None, is_guest=True)
    db.add(user)
    db.commit()
    db.refresh(user)
    created_at = (user.created_at or now_utc()).isoformat()
    print(f"[SMART-Q][AUTH] {label} session created · user_id={user.user_id}", flush=True)
    return _session_response(str(user.user_id), "citizen", label, created_at)


@router.post("/admin", status_code=status.HTTP_200_OK)
def admin_login(payload: AdminLoginIn) -> dict[str, Any]:
    """Validate the staff credentials configured in the backend .env file."""
    email_ok = secrets.compare_digest(payload.admin_email.strip().lower(), ADMIN_EMAIL)
    password_ok = secrets.compare_digest(payload.admin_pwd, ADMIN_PASSWORD)
    if not (email_ok and password_ok):
        print("[SMART-Q][AUTH] Admin sign-in rejected", flush=True)
        raise HTTPException(status_code=401, detail="The email or password is incorrect.")
    now = now_utc().isoformat()
    print("[SMART-Q][AUTH] Admin signed in · admin_id=1", flush=True)
    return _session_response("1", "admin", "SMC Operator", now)


@router.post("/register", status_code=status.HTTP_202_ACCEPTED)
def register_email(payload: RegisterIn) -> dict[str, Any]:
    """Start the optional email/OTP registration flow.

    If SMTP settings are configured, send the OTP. In a local development
    environment without SMTP, the OTP is intentionally printed in the backend
    terminal so the flow can be tested without exposing it through an API.
    """
    email = payload.user_email.strip().lower()
    otp = f"{secrets.randbelow(900000) + 100000}"
    _pending_otps[email] = (otp, time.time() + 300)

    from os import getenv

    smtp_host = getenv("SMTP_HOST", "").strip()
    smtp_port = int(getenv("SMTP_PORT", "587"))
    smtp_username = getenv("SMTP_USERNAME", "").strip()
    smtp_password = getenv("SMTP_PASSWORD", "")
    sender = getenv("SMTP_FROM", smtp_username).strip()

    if smtp_host and sender:
        message = EmailMessage()
        message["Subject"] = "SMART-Q email verification"
        message["From"] = sender
        message["To"] = email
        message.set_content(f"Your SMART-Q verification code is {otp}. It expires in 5 minutes.")
        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
            server.starttls()
            if smtp_username:
                server.login(smtp_username, smtp_password)
            server.send_message(message)
        delivery = "email"
    else:
        print(f"[SMART-Q][AUTH][DEV OTP] {email}: {otp} (valid for 5 minutes)", flush=True)
        delivery = "terminal"

    return {"message": "Verification code created.", "delivery": delivery, "expires_in": 300}


@router.post("/otp", status_code=status.HTTP_201_CREATED)
def verify_email_otp(payload: OTPVerifyIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    email = payload.user_email.strip().lower()
    pending = _pending_otps.get(email)
    if not pending or pending[1] < time.time():
        _pending_otps.pop(email, None)
        raise HTTPException(status_code=400, detail="The verification code has expired. Request a new one.")
    if not secrets.compare_digest(pending[0], str(payload.user_otp)):
        raise HTTPException(status_code=401, detail="The verification code is incorrect.")
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists. Please sign in.")
    user = User(
        display_name=payload.user_name.strip(),
        email=email,
        password_hash=hash_password(payload.user_pwd),
        is_guest=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    _pending_otps.pop(email, None)
    created_at = (user.created_at or now_utc()).isoformat()
    print(f"[SMART-Q][AUTH] Citizen account registered · user_id={user.user_id}", flush=True)
    return _session_response(str(user.user_id), "citizen", user.display_name, created_at)


@router.post("/login", status_code=status.HTTP_200_OK)
def citizen_login(payload: CitizenLoginIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    email = payload.user_email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user or not verify_password(payload.user_pwd, user.password_hash):
        raise HTTPException(status_code=401, detail="The email or password is incorrect.")
    created_at = (user.created_at or now_utc()).isoformat()
    print(f"[SMART-Q][AUTH] Citizen signed in · user_id={user.user_id}", flush=True)
    return _session_response(str(user.user_id), "citizen", user.display_name, created_at)
