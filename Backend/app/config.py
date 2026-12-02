"""Central configuration for the SMART-Q API.

All secrets and environment-specific settings live here. Frontend code never
receives database credentials or the token-signing secret.
"""

from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import quote_plus

from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_ROOT / ".env")

DATA_DIR = BACKEND_ROOT / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def _database_url() -> str:
    """Use DATABASE_URL, legacy DB_* variables, or a local SQLite file."""
    explicit_url = os.getenv("DATABASE_URL", "").strip()
    if explicit_url:
        # psycopg v3 is used for PostgreSQL. Accept the SQLAlchemy psycopg2
        # spelling too, but normalize it to the installed psycopg v3 driver.
        if explicit_url.startswith("postgresql://"):
            return explicit_url.replace("postgresql://", "postgresql+psycopg://", 1)
        if explicit_url.startswith("postgresql+psycopg2://"):
            return explicit_url.replace("postgresql+psycopg2://", "postgresql+psycopg://", 1)
        return explicit_url

    legacy_keys = ("DB_USERNAME", "DB_PWD", "DB_HOST", "DB_PORT", "DB_NAME")
    if all(os.getenv(key) for key in legacy_keys):
        user = quote_plus(os.environ["DB_USERNAME"])
        password = quote_plus(os.environ["DB_PWD"])
        host = os.environ["DB_HOST"]
        port = os.environ["DB_PORT"]
        database = os.environ["DB_NAME"]
        return f"postgresql+psycopg://{user}:{password}@{host}:{port}/{database}"

    return f"sqlite:///{(DATA_DIR / 'smartq.db').as_posix()}"


DATABASE_URL = _database_url()
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@smartq.local").strip().lower()
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "ChangeThisBeforeDemo!")
AUTH_SECRET = os.getenv("AUTH_SECRET", "local-development-secret-change-before-deployment")
AUTH_TOKEN_MINUTES = int(os.getenv("AUTH_TOKEN_MINUTES", "720"))
APP_TIMEZONE = os.getenv("APP_TIMEZONE", "Asia/Kolkata")
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]
SQL_ECHO = os.getenv("SQL_ECHO", "false").lower() in {"1", "true", "yes"}

# Web Push (VAPID) configuration. The private key must stay on the backend.
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY", "").strip()
VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "").strip()
VAPID_PRIVATE_KEY_PATH = os.getenv("VAPID_PRIVATE_KEY_PATH", "").strip()
VAPID_SUBJECT = os.getenv("VAPID_SUBJECT", "mailto:admin@smartq.local").strip()
