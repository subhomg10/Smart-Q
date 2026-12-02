"""Password hashing, signed access tokens, and request identity dependencies."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any

from fastapi import Depends, Header, HTTPException, status

from app.config import AUTH_SECRET, AUTH_TOKEN_MINUTES


def _b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _unb64url(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def create_access_token(subject: str, role: str, label: str) -> tuple[str, int]:
    """Create a compact HMAC-SHA256 token without another runtime dependency."""
    expires_in = AUTH_TOKEN_MINUTES * 60
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(subject),
        "role": role,
        "label": label,
        "iat": int(time.time()),
        "exp": int(time.time()) + expires_in,
    }
    signing_input = f"{_b64url(json.dumps(header, separators=(',', ':')).encode())}.{_b64url(json.dumps(payload, separators=(',', ':')).encode())}"
    signature = hmac.new(AUTH_SECRET.encode(), signing_input.encode(), hashlib.sha256).digest()
    return f"{signing_input}.{_b64url(signature)}", expires_in


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        header_part, payload_part, signature_part = token.split(".")
        signing_input = f"{header_part}.{payload_part}"
        expected = hmac.new(AUTH_SECRET.encode(), signing_input.encode(), hashlib.sha256).digest()
        supplied = _unb64url(signature_part)
        if not hmac.compare_digest(expected, supplied):
            raise ValueError("signature mismatch")
        header = json.loads(_unb64url(header_part))
        payload = json.loads(_unb64url(payload_part))
        if header.get("alg") != "HS256" or int(payload.get("exp", 0)) <= int(time.time()):
            raise ValueError("expired or unsupported token")
        if not payload.get("sub") or payload.get("role") not in {"citizen", "admin"}:
            raise ValueError("invalid claims")
        return payload
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session is invalid or has expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def hash_password(password: str) -> str:
    """Hash passwords using PBKDF2-HMAC-SHA256 with a per-password salt."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310_000)
    return f"pbkdf2_sha256$310000${_b64url(salt)}${_b64url(digest)}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    if not stored_hash:
        return False
    try:
        algorithm, rounds_text, salt_text, digest_text = stored_hash.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        expected = _unb64url(digest_text)
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), _unb64url(salt_text), int(rounds_text)
        )
        return hmac.compare_digest(expected, actual)
    except (ValueError, TypeError):
        return False


def get_current_identity(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in to continue.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return decode_access_token(authorization.split(" ", 1)[1].strip())


def require_admin(identity: dict[str, Any] = Depends(get_current_identity)) -> dict[str, Any]:
    """Reject citizen sessions on every operator-only route."""
    if not identity or identity.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Administrator access is required.")
    return identity
