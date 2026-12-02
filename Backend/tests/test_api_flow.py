"""End-to-end API tests for the SMART-Q citizen/operator workflow.

The tests use a temporary SQLite database so they never touch a presenter's
local project database. Start with: python -m pytest -q
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

TEST_DB = Path(tempfile.gettempdir()) / "smartq-integration-tests.db"
if TEST_DB.exists():
    TEST_DB.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["ADMIN_EMAIL"] = "judge@smartq.local"
os.environ["ADMIN_PASSWORD"] = "Test-Operator-Password-123!"
os.environ["AUTH_SECRET"] = "test-only-secret-that-is-long-enough-for-smart-q"
os.environ["CORS_ORIGINS"] = "http://localhost:5173"

from fastapi.testclient import TestClient  # noqa: E402

from main import app  # noqa: E402


def test_full_citizen_and_operator_queue_lifecycle() -> None:
    """Exercise the main workflow exactly as the React app does."""
    with TestClient(app) as client:
        # 1. Backend starts and publishes the seeded SMC service catalogue.
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "healthy"

        catalogue = client.get("/api/services")
        assert catalogue.status_code == 200
        assert catalogue.json()["count"] == 25
        service = next(row for row in catalogue.json()["items"] if row["slug"] == "birth-certificate")
        service_id = service["service_id"]

        # 2. A visitor must create a session before joining a queue.
        no_session = client.post("/api/tickets", json={"service_id": service_id})
        assert no_session.status_code == 401

        citizen_session = client.post("/api/auth/visitor", json={"entry_mode": "citizen"})
        assert citizen_session.status_code == 201
        citizen_token = citizen_session.json()["access_token"]
        citizen_headers = {"Authorization": f"Bearer {citizen_token}"}

        # 3. Ticket creation is idempotent: a retry returns the same ticket.
        ticket_headers = {**citizen_headers, "Idempotency-Key": "test-join-request-001"}
        created = client.post("/api/tickets", json={"service_id": service_id}, headers=ticket_headers)
        assert created.status_code == 201
        ticket = created.json()
        assert ticket["status"] == "WAITING"
        assert ticket["public_id"]
        assert ticket["token_label"].startswith("BD-")
        # SQLite's naive CURRENT_TIMESTAMP must be serialized as explicit UTC.
        assert ticket["created_at"].endswith("Z")
        assert ticket["updated_at"].endswith("Z")

        retry = client.post("/api/tickets", json={"service_id": service_id}, headers=ticket_headers)
        assert retry.status_code == 201
        assert retry.json()["public_id"] == ticket["public_id"]

        # 4. Queue position and ticket details are served by the backend.
        snapshot = client.get(f"/api/services/{service_id}/queue-status")
        assert snapshot.status_code == 200
        assert snapshot.json()["waiting_count"] == 1
        tracked = client.get(f"/api/tickets/{ticket['public_id']}", headers=citizen_headers)
        assert tracked.status_code == 200
        assert tracked.json()["position"] == 1

        # 5. The same citizen cannot hold more than three active tickets.
        second = client.post(
            "/api/tickets", json={"service_id": service_id},
            headers={**citizen_headers, "Idempotency-Key": "test-join-request-002"},
        )
        third = client.post(
            "/api/tickets", json={"service_id": service_id},
            headers={**citizen_headers, "Idempotency-Key": "test-join-request-003"},
        )
        fourth = client.post(
            "/api/tickets", json={"service_id": service_id},
            headers={**citizen_headers, "Idempotency-Key": "test-join-request-004"},
        )
        assert second.status_code == 201
        assert third.status_code == 201
        assert fourth.status_code == 409

        # 6. A different citizen cannot inspect the first citizen's ticket.
        another_session = client.post("/api/auth/visitor", json={"entry_mode": "visitor"})
        another_headers = {"Authorization": f"Bearer {another_session.json()['access_token']}"}
        forbidden_ticket = client.get(f"/api/tickets/{ticket['public_id']}", headers=another_headers)
        assert forbidden_ticket.status_code == 403

        # 7. Admin routes reject citizen access and validate operator credentials.
        denied_dashboard = client.get("/api/admin/dashboard", headers=citizen_headers)
        assert denied_dashboard.status_code == 403
        bad_login = client.post(
            "/api/auth/admin", json={"admin_email": "judge@smartq.local", "admin_pwd": "wrong"}
        )
        assert bad_login.status_code == 401
        admin_login = client.post(
            "/api/auth/admin",
            json={"admin_email": "judge@smartq.local", "admin_pwd": "Test-Operator-Password-123!"},
        )
        assert admin_login.status_code == 200
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        dashboard = client.get("/api/admin/dashboard", headers=admin_headers)
        assert dashboard.status_code == 200
        assert dashboard.json()["services_count"] == 25

        admin_queue = client.get(f"/api/admin/queues/{service_id}", headers=admin_headers)
        assert admin_queue.status_code == 200
        assert len(admin_queue.json()["tickets"]) == 3
        available_counter = next(row for row in admin_queue.json()["counters"] if row["status"] == "AVAILABLE")
        counter_id = available_counter["counter_id"]

        # 8. First ticket: WAITING -> CALLED -> SERVING -> COMPLETED.
        called = client.post(
            f"/api/admin/queues/{service_id}/call-next",
            json={"counter_id": counter_id},
            headers={**admin_headers, "Idempotency-Key": "test-call-request-001"},
        )
        assert called.status_code == 200
        assert called.json()["status"] == "CALLED"
        first_ticket_id = called.json()["ticket_id"]

        started = client.post(f"/api/admin/tickets/{first_ticket_id}/start", headers=admin_headers)
        assert started.status_code == 200
        assert started.json()["status"] == "SERVING"

        completed = client.post(f"/api/admin/tickets/{first_ticket_id}/complete", headers=admin_headers)
        assert completed.status_code == 200
        assert completed.json()["status"] == "COMPLETED"

        # 9. Second ticket can be called and skipped; its counter is released.
        called_again = client.post(
            f"/api/admin/queues/{service_id}/call-next",
            json={"counter_id": counter_id},
            headers={**admin_headers, "Idempotency-Key": "test-call-request-002"},
        )
        assert called_again.status_code == 200
        skipped = client.post(
            f"/api/admin/tickets/{called_again.json()['ticket_id']}/skip",
            headers=admin_headers,
        )
        assert skipped.status_code == 200
        assert skipped.json()["status"] == "SKIPPED"

        # 10. Citizen can cancel a waiting ticket; the state is CANCELLED.
        cancelled = client.post(
            f"/api/tickets/{third.json()['public_id']}/cancel",
            headers=citizen_headers,
        )
        assert cancelled.status_code == 200
        assert cancelled.json()["status"] == "CANCELLED"

        # 11. Counter availability and public queue totals update from DB state.
        counter_offline = client.patch(
            f"/api/admin/counters/{counter_id}",
            json={"status": "OFFLINE"},
            headers=admin_headers,
        )
        assert counter_offline.status_code == 200
        assert counter_offline.json()["status"] == "OFFLINE"

        final_snapshot = client.get(f"/api/services/{service_id}/queue-status")
        assert final_snapshot.status_code == 200
        assert final_snapshot.json()["waiting_count"] == 0
        assert final_snapshot.json()["queue_version"] >= 5


def test_websocket_receives_a_queue_update_after_a_ticket_is_created() -> None:
    """A committed queue change is published to the citizen WebSocket room."""
    with TestClient(app) as client:
        services = client.get("/api/services").json()["items"]
        service_id = services[0]["service_id"]
        session = client.post("/api/auth/visitor", json={"entry_mode": "visitor"}).json()
        headers = {
            "Authorization": f"Bearer {session['access_token']}",
            "Idempotency-Key": "test-websocket-join-001",
        }

        with client.websocket_connect(f"/ws/queue/{service_id}?location_id=head-office") as socket:
            created = client.post("/api/tickets", json={"service_id": service_id}, headers=headers)
            assert created.status_code == 201
            event = socket.receive_json()
            assert event["event_type"] == "queue.updated"
            assert event["service_id"] == service_id
            assert event["queue_version"] >= 1
            assert event["data"]["waiting_count"] == 1


def test_citizen_push_subscription_registration_is_scoped_to_citizens() -> None:
    """Only an authenticated citizen can attach a browser endpoint to an account."""
    with TestClient(app) as client:
        missing_auth = client.post(
            "/api/push/subscriptions",
            json={
                "endpoint": "https://push.example.test/subscription/test-no-auth",
                "keys": {"p256dh": "test-p256dh", "auth": "test-auth"},
            },
        )
        assert missing_auth.status_code == 401

        admin_login = client.post(
            "/api/auth/admin",
            json={"admin_email": "judge@smartq.local", "admin_pwd": "Test-Operator-Password-123!"},
        )
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        admin_denied = client.post(
            "/api/push/subscriptions",
            json={
                "endpoint": "https://push.example.test/subscription/test-admin",
                "keys": {"p256dh": "test-p256dh", "auth": "test-auth"},
            },
            headers=admin_headers,
        )
        assert admin_denied.status_code == 403

        citizen_login = client.post("/api/auth/visitor", json={"entry_mode": "visitor"})
        citizen_headers = {"Authorization": f"Bearer {citizen_login.json()['access_token']}"}
        registered = client.post(
            "/api/push/subscriptions",
            json={
                "endpoint": "https://push.example.test/subscription/test-citizen",
                "expiration_time": None,
                "keys": {"p256dh": "test-p256dh", "auth": "test-auth"},
            },
            headers=citizen_headers,
        )
        assert registered.status_code == 201
        assert registered.json()["registered"] is True

        removed = client.request(
            "DELETE",
            "/api/push/subscriptions",
            json={"endpoint": "https://push.example.test/subscription/test-citizen"},
            headers=citizen_headers,
        )
        assert removed.status_code == 200
        assert removed.json()["removed"] is True


def test_push_public_key_endpoint_does_not_expose_private_key() -> None:
    with TestClient(app) as client:
        result = client.get("/api/push/public-key")
        assert result.status_code == 200
        assert "private" not in result.text.lower()
        assert set(result.json()) == {"enabled", "public_key"}



def test_citizen_ticket_history_is_scoped_to_signed_in_account() -> None:
    with TestClient(app) as client:
        service_id = client.get("/api/services").json()["items"][0]["service_id"]
        unauthorized = client.get("/api/tickets/mine")
        assert unauthorized.status_code == 401

        first_session = client.post("/api/auth/visitor", json={"entry_mode": "visitor"}).json()
        first_headers = {"Authorization": f"Bearer {first_session['access_token']}"}
        created = client.post(
            "/api/tickets", json={"service_id": service_id},
            headers={**first_headers, "Idempotency-Key": "history-owner-ticket-001"},
        )
        assert created.status_code == 201

        history = client.get("/api/tickets/mine", headers=first_headers)
        assert history.status_code == 200
        assert history.json()["count"] == 1
        assert history.json()["items"][0]["public_id"] == created.json()["public_id"]

        another_session = client.post("/api/auth/visitor", json={"entry_mode": "visitor"}).json()
        another_headers = {"Authorization": f"Bearer {another_session['access_token']}"}
        other_history = client.get("/api/tickets/mine", headers=another_headers)
        assert other_history.status_code == 200
        assert other_history.json()["items"] == []

        admin_session = client.post(
            "/api/auth/admin",
            json={"admin_email": "judge@smartq.local", "admin_pwd": "Test-Operator-Password-123!"},
        ).json()
        admin_headers = {"Authorization": f"Bearer {admin_session['access_token']}"}
        assert client.get("/api/tickets/mine", headers=admin_headers).status_code == 403
