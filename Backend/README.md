# SMART-Q Backend

FastAPI service for the SMART-Q citizen portal, operator console and public queue display.

## What it does

- Seeds the 25 Head Office queue-enabled services used by the current frontend catalogue.
- Creates server-side visitor sessions; the Google-branded citizen button is a visual-only prototype placeholder.
- Authenticates the operator using credentials configured in `.env`.
- Stores tickets, counters and queue versions in SQLAlchemy-managed database tables.
- Returns the signed-in citizen’s own ticket history through `GET /api/tickets/mine`.
- Enforces the three-active-queues-per-citizen limit on the server.
- Allocates daily service tokens and supports idempotent join/call-next operations.
- Exposes live queue and counter changes through WebSockets.
- Uses the same queue state for citizen, operator and public-display requests.

## 1. Setup

Python 3.11 or later is recommended.

### Windows PowerShell

```powershell
cd Backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Open `.env` and change `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `AUTH_SECRET` before the demo. No Google OAuth configuration is required; the Google-branded button is deliberately not connected, and citizens use the visitor flow.

By default the backend uses a local SQLite database at `Backend/data/smartq.db`, so it can run without installing PostgreSQL or Redis. To use PostgreSQL, set `DATABASE_URL` in `.env`, for example:

```env
DATABASE_URL=postgresql+psycopg://postgres:password@localhost:5432/smartq
```

The tables and initial Head Office service/counter records are created on the first run.

## 2. Start the API

```powershell
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Open:

- API docs: http://127.0.0.1:8000/docs
- OpenAPI JSON: http://127.0.0.1:8000/openapi.json
- Health: http://127.0.0.1:8000/health

## 3. Operator demo login

The default values in `.env.example` are for a local demo only:

- Email: `admin@smartq.local`
- Password: `ChangeThisBeforeDemo!`

Replace these values in `.env` before the presentation. The frontend operator login form uses these credentials and receives a signed bearer token.

## 4. Live event model

After a queue transaction commits, the API sends a small `queue.updated` or `counter.updated` event. The frontend then fetches the authoritative REST snapshot. This avoids treating partial WebSocket messages as the full ticket record.

The included WebSocket hub is in-process and is designed for one Uvicorn worker during local demos. For a multi-instance production deployment, use Redis Pub/Sub or another shared event bus.

## 5. API route groups

- `/api/auth/*` — visitor, optional email OTP and operator sessions
- `/api/services/*` — service catalogue and public queue status
- `/api/tickets*` — join, track and cancel a citizen ticket
- `/api/admin/*` — dashboard, counter selection and operator queue actions
- `/ws/queue/{service_id}` — citizen/public queue notifications
- `/ws/admin/queues/{service_id}` — operator queue/counter notifications

## 6. Tests

From this directory run:

```powershell
python -m pytest -q
```

The tests use a temporary SQLite database and do not need a live PostgreSQL server, Redis instance or SMTP account.


## Citizen Web Push setup

Install the updated requirements, then generate backend-only VAPID keys with `python scripts/generate_vapid_keys.py`. Copy the printed `VAPID_PUBLIC_KEY` into `.env`; keep `VAPID_PRIVATE_KEY_PATH=vapid_private.pem`. Restart FastAPI and confirm `/api/push/public-key` reports `enabled: true`. The private PEM must never be committed or copied into the frontend. See `../docs/QUEUE_PUSH_NOTIFICATIONS.md` for the complete browser setup and notification lifecycle.
