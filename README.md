# SMART-Q — Integrated project

SMART-Q is a queue-management prototype for the Siliguri Municipal Corporation (SMC) Head Office. This handoff contains a React citizen portal, operator console and public display connected to a FastAPI service and a shared database.

The existing frontend screens, page structure, design system, 3D landing scene, animations and page layouts have been retained. Ticket elapsed time is derived from explicit UTC timestamps and updates every second; queue views use WebSockets for immediate updates with a 10-second REST refresh fallback and a refresh when a mobile browser becomes visible again. The Google-branded sign-in control is intentionally a visual-only prototype button; use the visitor flow for the demo. The added logo appears in the existing brand marks and as the browser favicon.

## Project structure

```text
SMART-Q-Integrated/
├── Backend/
│   ├── app/
│   │   ├── routers/       # HTTP endpoints and WebSocket routes
│   │   ├── models.py      # SQLAlchemy database tables
│   │   ├── schemas.py     # Request validation
│   │   ├── security.py    # Signed sessions and admin access rules
│   │   ├── queue_logic.py # Shared queue rules and response mapping
│   │   ├── realtime.py    # Live queue/counter event broadcaster
│   │   ├── push_service.py # Citizen push messages and milestone rules
│   │   ├── catalogue.py   # SMC Head Office queue services
│   │   └── seed.py        # Initial services, counters and queue state
│   ├── tests/             # End-to-end API workflow tests
│   ├── main.py             # FastAPI application and request logging
│   ├── requirements.txt
│   ├── .env.example
│   └── start-backend.bat
├── Frontend/
│   └── Codes/
│       ├── public/         # Logo, favicon, service worker, manifest and alert WAV
│       ├── src/adapters/   # Mock and HTTP data adapters
│       ├── src/services/   # HTTP client, session, WebSocket and push logic
│       ├── src/components/ # Includes the invisible citizen queue notification bridge
│       ├── src/context/    # Shared React application context
│       ├── scripts/        # Backend contract checker
│       └── Start-Smart-Q.bat
├── docs/
│   ├── CODE_WALKTHROUGH.md
│   ├── QUEUE_PUSH_NOTIFICATIONS.md
│   ├── INTEGRATION_AND_TESTS.md
│   └── IMPLEMENTATION_NOTES.md
└── Start-SMART-Q.bat
```

## Run SMART-Q on Windows

Requirements: Python 3.11 or later and Node.js 20 or later. PostgreSQL is optional for the local demo; SQLite is used automatically when `DATABASE_URL` is blank.

### Quick start

1. Extract the ZIP to a normal writable folder.
2. Double-click `Start-SMART-Q.bat` in the project root.
3. Two terminal windows open: one for the FastAPI backend and one for the React/Vite frontend.
4. Open the frontend address printed by Vite, normally `http://localhost:5173`.
5. The API documentation is available at `http://127.0.0.1:8000/docs`.

The first start creates the backend virtual environment, copies `Backend/.env.example` to `Backend/.env`, installs Python requirements, generates a local VAPID key pair for citizen push notifications, creates the local database, and seeds the SMC Head Office service catalogue. The frontend creates `.env.local` from `.env.example` and installs npm packages if needed. The first installation needs network access to the package registries.

### Demo operator sign-in

The default local demo credentials are:

```text
Email:    admin@smartq.local
Password: ChangeThisBeforeDemo!
```

They are only defaults for a local demonstration. Change `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `AUTH_SECRET` in `Backend/.env` before sharing the project or deploying it. Do not put backend credentials or the token-signing secret in any `VITE_` frontend variable.

### Stop the project

Close the two terminal windows or press `Ctrl+C` in each. SQLite data is stored in `Backend/data/smartq.db` and remains between runs.

## What happens when someone uses the app

- Citizen entry uses a working visitor session through `POST /api/auth/visitor`. The Google-branded button is intentionally visual-only for the prototype presentation and does not start authentication.
- The frontend stores the token in browser storage. `apiClient.ts` attaches it to later requests.
- Service screens request the backend catalogue and queue snapshot.
- Joining a queue calls `POST /api/tickets`. The database assigns a token and saves its state. My Queues loads the signed-in citizen’s tickets from `GET /api/tickets/mine`, so account tickets are not limited to the current browser’s local-storage list.
- The operator signs in through `POST /api/auth/admin`. Queue reads and operator mutations include the bearer token.
- Call Next, Start, Complete, Skip, Cancel and counter status changes are saved in the backend database.
- After a committed queue/counter change, the backend sends a WebSocket notification. Connected frontend views refetch the canonical REST response and update their React state. A 10-second REST fallback and focus/visibility refresh cover mobile browsers that suspend WebSockets in the background.

See `docs/CODE_WALKTHROUGH.md` for the request path and a judge-friendly explanation of each layer.

## Citizen entry button

The citizen login screen includes a Google-branded visual placeholder for the prototype. It does not load Google Identity Services, make a network request, or sign in a Google account. The button remains visible for the presentation; use **Continue as visitor** for the working citizen journey. No Google OAuth client ID is required.

## Configuration

Backend: edit `Backend/.env`. For PostgreSQL, set for example:

```env
DATABASE_URL=postgresql+psycopg://postgres:your_password@localhost:5432/smartq
```

When `DATABASE_URL` is empty, the backend uses `Backend/data/smartq.db`. The current WebSocket broadcaster is process-local, so run one backend worker for this single-machine demo. A multi-instance production deployment should use a shared event broker such as Redis Pub/Sub and a production-grade database.

Frontend: edit `Frontend/Codes/.env.local` only when necessary. For local development the blank API and WebSocket base URLs use Vite's `/api` and `/ws` proxies, which are configured to forward to `127.0.0.1:8000`.

## Useful commands

From `Backend/`:

```bash
python -m pytest -q
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

From `Frontend/Codes/`:

```bash
npm install
npm run dev
npm run check:backend
npm run typecheck
npm run lint
npm run test
npm run build
```

`npm run check:backend` verifies that the running API publishes all REST endpoints currently consumed by the frontend. It does not replace a workflow test; the Python test suite exercises the core citizen and operator journey.

## Important scope notes

- The Google-branded button is presentation-only. **Continue as visitor** is the active citizen entry flow.
- Optional email/OTP backend endpoints are present, but the current frontend screen does not expose an email/OTP registration form. No SMTP setup is required for the current no-login citizen journey.
- Previous-customer recall and counter pause/resume remain disabled in API mode because they are not part of the current backend workflow. The existing UI explains this in the affected controls; the original mock adapter retains its demo behaviors.
- The WebSocket channel sends public queue/counter status only. Mutating operator actions are protected by bearer-token authorization.
- The backend is an implementation for the supplied SMART-Q prototype and Head Office queue catalogue, not a production deployment certification. Before public deployment, add managed secrets, HTTPS, rate limits, audit retention, stronger admin account management, database migrations, and multi-process event broadcasting.


## Citizen push notifications

SMART-Q includes a citizen-only Web Push notification flow. The backend generates its own VAPID key pair during the first startup, and the citizen is asked for notification permission when clicking the existing Join Queue action. The uploaded bell WAV is attempted in one visible SMART-Q tab with a silent native card to avoid a double chime. If browser autoplay rules block page audio, the custom sound may not play and the visible-tab notification may remain silent; when no tab is visible, the browser/operating system controls the notification sound. Read [`docs/QUEUE_PUSH_NOTIFICATIONS.md`](docs/QUEUE_PUSH_NOTIFICATIONS.md) for milestone behaviour and browser notification-shade limitations. No page layout was changed.
