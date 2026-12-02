# SMART-Q code walkthrough

This guide follows one request through the app so the implementation can be explained to a project judge.

## 1. Main architecture

```text
React page / existing UI
        |
        v
useApp() — src/context/AppContext.tsx
        |
        +--------------------------+
        |                          |
        v                          v
HttpSmartQApi                 HttpCitizenIdentityAdapter
(queue and counter data)      (visitor/operator sessions)
        |                          |
        +-------------+------------+
                      |
                      v
            src/services/apiClient.ts
            - adds bearer token
            - logs HTTP request/result
                      |
                      v
               Vite /api proxy
               Vite /ws proxy
                      |
                      v
                FastAPI main.py
                      |
            +---------+----------+
            |                    |
            v                    v
       REST routers         WebSocket router
            |
            v
       queue_logic.py
            |
            v
       SQLAlchemy models
            |
            v
     SQLite / PostgreSQL
```

## 2. Where to find each responsibility

| File | What it does | How to explain it |
|---|---|---|
| `Frontend/Codes/src/context/AppContext.tsx` | Chooses mock or real API adapters once for the app | Pages ask the context for a service; they do not know whether it is mock or backend mode. |
| `src/adapters/SmartQApi.ts` | Frontend data contract | It lists the operations the screens need, such as listing services, joining queues and completing tickets. |
| `src/adapters/http/HttpSmartQApi.ts` | Calls REST endpoints and converts JSON to frontend types | It is the translation layer between backend response names (`service_id`) and frontend names (`serviceId`). |
| `src/adapters/http/HttpCitizenIdentityAdapter.ts` | Creates visitor and admin sessions | It sends visitor/operator credentials to FastAPI and saves the returned SMART-Q token. |
| `src/components/GoogleSignInButton.tsx` | Renders the Google visual placeholder | It is deliberately inert; no Google SDK or authentication request is loaded. |
| `src/services/apiClient.ts` | Shared Axios client | It adds `Authorization: Bearer ...` to requests and prints request/response logs in development. |
| `src/services/authSession.ts` | Stores the signed session | It provides one place to read, save and clear the access token. |
| `src/services/socketClient.ts` | Reconnects WebSocket channels | It receives notifications when the queue changes. |
| `Backend/main.py` | Creates the FastAPI app and shared middleware | It enables CORS, logs API traffic, initializes the database and registers routers. |
| `Backend/app/routers/` | HTTP endpoints | Each router groups related operations: auth, services, tickets and admin. |
| `Backend/app/queue_logic.py` | Queue calculations and response mapping | It is shared by all routes so ticket positions and queue totals are calculated consistently. |
| `Backend/app/models.py` | Database structure | It defines users, services, counters, queue state and tickets. |
| `Backend/app/realtime.py` | Live event broadcaster | It sends a small notification after a database change has committed. |

## 3. Example: citizen enters the portal

1. `CitizenLogin.tsx` renders a visual-only Google-branded placeholder and a working **Continue as visitor** action.
2. The visitor action calls `HttpCitizenIdentityAdapter.signIn(true)`.
3. FastAPI creates a visitor identity at `POST /api/auth/visitor` and returns a signed SMART-Q bearer token.
4. The frontend stores the session in `authSession.ts`; later API requests include the bearer token.

The Google-branded button does not initiate authentication in this prototype.

## 4. Example: citizen joins a queue

1. `CitizenServiceDetail.tsx` calls `api.createTicket(serviceRef, key, locationId)` when the user presses Join Queue.
2. `AppContext.tsx` supplied an `HttpSmartQApi` instance because `VITE_DATA_MODE=api`.
3. `HttpSmartQApi.createTicket()` sends `POST /api/tickets` with `{ "service_id": "..." }` and an `Idempotency-Key` header.
4. `apiClient.ts` adds the citizen bearer token and logs the HTTP request.
5. Vite proxies `/api` to FastAPI on port 8000.
6. `tickets.py` validates the citizen role, checks the three-active-ticket limit, assigns the next token and commits the ticket.
7. `queue_logic.py` calculates the response fields, including queue position and estimated wait.
8. The backend broadcasts `queue.updated` after commit.
9. FastAPI returns the ticket JSON. `HttpSmartQApi` maps it to the frontend `Ticket` object.
10. The page navigates to the ticket tracking screen using the returned public ticket ID.

The browser does not invent the ticket number or queue position. The backend/database is the source of truth.

## 5. Example: operator calls the next ticket

1. `OperatorLogin.tsx` reads the existing email/password inputs and calls `identity.signInAdmin()`.
2. FastAPI validates the credentials configured in `Backend/.env` and returns a signed access token.
3. `authSession.ts` stores that session; later Axios requests automatically include the bearer token.
4. `OperatorSelectWorkstation.tsx` gets the backend's counters and the operator selects one.
5. `OperatorQueue.tsx` calls `api.callNext(serviceId, counterId, idempotencyKey, locationId)`.
6. `HttpSmartQApi` sends `POST /api/admin/queues/{service}/call-next`.
7. FastAPI checks the admin role, confirms the selected counter belongs to the service, assigns the first waiting ticket, marks the counter occupied and commits.
8. The backend broadcasts updated queue and counter events.
9. The adapter refetches the canonical queue snapshot. React state changes to show the called ticket and occupied counter.
10. Start, Complete, Skip and Cancel follow the same route → database → event → refetch pattern.

## 6. Understanding the terminal messages

Example frontend/Vite terminal:

```text
[SMART-Q][PROXY → HTTP] POST /api/tickets
[SMART-Q][PROXY ← HTTP] 201 POST /api/tickets
```

Example frontend browser developer console:

```text
[SMART-Q][HTTP →] POST /api/tickets
[SMART-Q][HTTP ←] 201 POST /api/tickets
```

Example backend terminal:

```text
[SMART-Q][HTTP ->] POST /api/tickets
[SMART-Q][QUEUE] Ticket created · token=BD-001 · service=birth-certificate · user=...
[SMART-Q][HTTP <-] 201 POST /api/tickets  (time in milliseconds)
```

WebSocket messages appear as:

```text
[SMART-Q][WS] Connected · channel=queue · service=... · location=head-office
```

The arrows mean a request is leaving or a response is returning. `201` means a new resource was created; `200` means the request succeeded. `401` means no valid login token was supplied, `403` means the signed-in role is not allowed to perform the action, and `409` means the requested queue action conflicts with its current state.

## 7. UI preservation

The integration does not replace the component tree or rewrite the page layouts. Most work is confined to adapters, session handling, the shared HTTP client, Vite's development proxy and the backend. Existing brand-mark containers now render the supplied Q logo, and `index.html` points the browser to the new favicon. The 3D hero scene and its original animation asset remain in place.

## 8. Citizen push notifications and the live queue card

```text
Citizen clicks Join Queue
        |
        v
Notification.requestPermission()
        |
        v
PushManager.subscribe(VAPID public key)
        |
        v
POST /api/push/subscriptions (citizen bearer token)
        |
        v
Backend stores endpoint + browser encryption keys
        |
        v
Ticket is created / queue position changes / operator calls next
        |
        v
Backend push_service.py sends an encrypted Web Push payload
        |
        v
public/service-worker.js receives the push event
        |
        v
showNotification() — same tag replaces the previous ticket card
```

| File | Responsibility | Judge-friendly explanation |
|---|---|---|
| `src/services/pushNotifications.ts` | Requests permission, subscribes the browser and handles foreground notification fallbacks | The browser creates a subscription using the public VAPID key. The private key never enters frontend code. |
| `src/components/QueueNotificationBridge.tsx` | Watches saved citizen tickets while the citizen is in the portal | It is invisible; it does not add or change a screen component. It only listens for ticket updates. |
| `public/service-worker.js` | Receives background push events and displays native notifications | A service worker can receive push events when the page is not open, subject to browser/device settings. |
| `public/sounds/smartq-notification.wav` | Supplied bell sound | One open SMART-Q tab attempts to play this sound when an alert milestone arrives. |
| `Backend/app/routers/push.py` | Registers and removes browser subscriptions | Only a signed-in citizen can register a queue-notification subscription. |
| `Backend/app/push_service.py` | Builds and sends ticket notifications | It sends the join, five-ahead, third-position and called alerts. It also silently refreshes the same card with the current queue snapshot. |
| `Backend/app/models.py` | Stores subscriptions and milestone flags | The database remembers which milestones have already been sent, preventing repeated alerts. |

The notification card uses a stable per-ticket tag. A queue movement updates the same card with the latest position, people ahead and estimated wait instead of creating a new card each time. The milestone alerts are intentionally audible/attention-grabbing; ordinary progress refreshes are silent. Admin/operator identities are not registered as recipients, and the frontend watcher only runs for a citizen identity.

**Browser limitation to explain clearly:** a website cannot choose a custom sound for a native notification when every SMART-Q tab is closed. In that case the browser/operating system chooses the sound. The supplied WAV is played when a SMART-Q page is open and the browser allows audio playback. When a visible tab plays the supplied WAV, the native card is requested silently to avoid a double chime; browser autoplay rules can still block page audio, leaving that visible-tab notification silent. If no tab is visible, the OS supplies the notification sound. The OS also controls the exact appearance and grouping of the notification shade; SMART-Q updates one compact notification card per ticket rather than embedding a full custom HTML widget inside the OS panel.


## 7. Live refresh and mobile recovery

Queue changes are pushed immediately over WebSockets. Citizen ticket detail, My Queues, service queue summaries, operator workstations and the public display also refresh periodically and when the browser returns to the foreground. This is a recovery path for mobile browsers that suspend WebSockets while the app is backgrounded. The waiting/service elapsed timer updates once per second and is based on explicit UTC timestamps from the backend.
