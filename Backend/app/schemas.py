"""Request models for the SMART-Q REST API."""

from typing import Literal

from pydantic import BaseModel, Field


class VisitorSessionIn(BaseModel):
    entry_mode: Literal["citizen", "visitor"] = "visitor"


class AdminLoginIn(BaseModel):
    admin_email: str = Field(min_length=3, max_length=255)
    admin_pwd: str = Field(min_length=1, max_length=200)


class RegisterIn(BaseModel):
    user_email: str


class OTPVerifyIn(BaseModel):
    user_otp: int
    user_name: str = Field(min_length=1, max_length=120)
    user_email: str
    user_pwd: str = Field(min_length=8, max_length=200)


class CitizenLoginIn(BaseModel):
    user_email: str
    user_pwd: str


class TicketCreateIn(BaseModel):
    service_id: str


class CallNextIn(BaseModel):
    counter_id: str


class CounterUpdateIn(BaseModel):
    status: Literal["AVAILABLE", "OFFLINE"]


class PushKeysIn(BaseModel):
    p256dh: str = Field(min_length=1, max_length=255)
    auth: str = Field(min_length=1, max_length=255)


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(min_length=20, max_length=4096)
    expiration_time: int | float | None = None
    keys: PushKeysIn


class PushSubscriptionDeleteIn(BaseModel):
    endpoint: str = Field(min_length=20, max_length=4096)
