# Implementation notes and scope boundary

## Why this package includes a backend implementation

The backend ZIP supplied during this task contained only a partial route set and did not provide the full request/response contract used by the existing frontend. It could not support the current citizen ticket lifecycle, operator dashboard/queue actions, or the frontend's live-update channels as uploaded.

To give SMART-Q a runnable, connected project rather than a frontend that only points at missing endpoints, this handoff includes a FastAPI backend implementation that supplies the routes consumed by `HttpSmartQApi` and `HttpCitizenIdentityAdapter`. The previous partial backend archive has not been silently presented as a complete backend.

The frontend's existing page/component architecture and its data contract (`SmartQApi`) are retained. The final pass adds a visitor-only active login flow, a static Google-branded presentation button, an elapsed timer that advances every second from UTC ticket timestamps, WebSocket-first queue updates with a 10-second REST recovery poll, and narrow-screen layout refinements.

## Core workflows implemented

- Visitor sessions with signed SMART-Q bearer tokens; Google is a visual-only login button in this prototype.
- Operator sign-in from backend environment credentials.
- 25 Head Office queue-enabled SMC catalogue services.
- Daily ticket numbering scoped to service, office and date.
- Public ticket IDs distinct from internal database IDs.
- Server-enforced maximum of three active queues per citizen.
- Queue snapshot, position and estimated waiting time.
- Citizen ticket lookup and cancellation.
- Admin dashboard, service queue, call-next, start, complete, skip and cancel.
- Counter online/offline state.
- Queue and counter notifications over WebSockets.
- Citizen-only Web Push subscriptions with backend VAPID signing and milestone notification state.
- Queue-join, five-ahead, third-position and called notifications; silent same-card refreshes for queue position/ETA updates.
- A service worker, web app manifest and the supplied notification WAV.
- Request idempotency for citizen ticket creation and operator call-next.

## Deliberate limitations

- The Google-branded button is intentionally not connected. Use the visitor entry path for the live prototype.
- The backend has optional email/OTP routes, but the current frontend has no email/OTP UI.
- Previous-customer recall and pause/resume are mock-only in the existing interface and remain disabled in API mode.
- The default local database is SQLite. PostgreSQL is supported through `DATABASE_URL`.
- WebSocket broadcasting is in-process for one backend process. A multi-instance deployment needs a shared message broker.
- The supplied WAV is attempted by one visible SMART-Q tab and the native card is requested silently to avoid a double chime; browser autoplay rules can block page audio, leaving the visible-tab notification silent. When no tab is visible, web standards do not let a website assign a custom sound to the native notification, so the browser/OS chooses that sound.
- The OS notification shade controls the exact layout. SMART-Q updates one compact notification per ticket with the latest position, people ahead, estimated wait and called counter, but cannot inject a fully custom interactive Zomato-style HTML widget into the system panel.

A Google-branded visual-only placeholder is shown on the citizen entry screen; the visitor path is the working entry method.
