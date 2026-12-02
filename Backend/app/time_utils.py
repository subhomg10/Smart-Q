"""Time helpers: queue business dates use the SMC local timezone."""

from datetime import datetime
from zoneinfo import ZoneInfo

from app.config import APP_TIMEZONE


def now_utc() -> datetime:
    return datetime.now().astimezone(ZoneInfo("UTC"))


def business_date() -> str:
    return datetime.now(ZoneInfo(APP_TIMEZONE)).date().isoformat()
