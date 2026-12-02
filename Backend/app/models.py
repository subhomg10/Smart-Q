"""Database tables used by SMART-Q.

The database is the source of truth for visitors, tickets, services and counters.
Queue position is calculated from the current WAITING tickets, never from the
browser's local storage.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    user_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    display_name: Mapped[str] = mapped_column(String(120), default="Visitor")
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True, index=True)
    password_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_guest: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    tickets: Mapped[list["Ticket"]] = relationship(back_populates="user")


class Service(Base):
    __tablename__ = "services"

    service_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    prefix: Mapped[str] = mapped_column(String(8), nullable=False, default="Q")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    accepts_tokens: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    avg_service_minutes: Mapped[int] = mapped_column(Integer, default=7, nullable=False)

    counters: Mapped[list["Counter"]] = relationship(back_populates="service")
    tickets: Mapped[list["Ticket"]] = relationship(back_populates="service")


class Counter(Base):
    __tablename__ = "counters"

    counter_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    service_id: Mapped[int] = mapped_column(ForeignKey("services.service_id"), nullable=False, index=True)
    location_id: Mapped[str] = mapped_column(String(80), nullable=False, default="head-office", index=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="AVAILABLE")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    service: Mapped[Service] = relationship(back_populates="counters")
    tickets: Mapped[list["Ticket"]] = relationship(back_populates="counter")


class QueueState(Base):
    __tablename__ = "queue_states"
    __table_args__ = (UniqueConstraint("service_id", "location_id", "queue_date", name="uq_queue_state_scope"),)

    queue_state_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    service_id: Mapped[int] = mapped_column(ForeignKey("services.service_id"), nullable=False)
    location_id: Mapped[str] = mapped_column(String(80), nullable=False)
    queue_date: Mapped[str] = mapped_column(String(10), nullable=False)
    queue_version: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class Ticket(Base):
    __tablename__ = "tickets"
    __table_args__ = (
        UniqueConstraint("service_id", "location_id", "queue_date", "token_number", name="uq_ticket_daily_token"),
    )

    ticket_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    public_id: Mapped[str] = mapped_column(String(36), unique=True, nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.user_id"), nullable=False, index=True)
    service_id: Mapped[int] = mapped_column(ForeignKey("services.service_id"), nullable=False, index=True)
    location_id: Mapped[str] = mapped_column(String(80), nullable=False, default="head-office", index=True)
    queue_date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    token_number: Mapped[int] = mapped_column(Integer, nullable=False)
    token_label: Mapped[str] = mapped_column(String(24), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="WAITING", index=True)
    queue_version: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    counter_id: Mapped[int | None] = mapped_column(ForeignKey("counters.counter_id"), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    call_idempotency_key: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    called_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    skipped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship(back_populates="tickets")
    service: Mapped[Service] = relationship(back_populates="tickets")
    counter: Mapped[Counter | None] = relationship(back_populates="tickets")


class PushSubscription(Base):
    """A browser push endpoint registered by one citizen identity.

    Subscriptions are client-side only: operator accounts are not allowed to
    register for citizen queue notifications.
    """

    __tablename__ = "push_subscriptions"

    push_subscription_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True)
    endpoint: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    p256dh: Mapped[str] = mapped_column(String(255), nullable=False)
    auth: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class TicketNotificationState(Base):
    """Milestones sent for a ticket, preventing repeated queue reminders."""

    __tablename__ = "ticket_notification_states"

    ticket_id: Mapped[int] = mapped_column(ForeignKey("tickets.ticket_id", ondelete="CASCADE"), primary_key=True)
    joined_sent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    five_ahead_sent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    third_position_sent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    called_sent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
