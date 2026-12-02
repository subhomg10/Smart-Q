# Integration and test status

## Connected REST routes

| Feature | Route | Access |
|---|---|---|
| Create visitor session | `POST /api/auth/visitor` | Public entry |
| Operator sign-in | `POST /api/auth/admin` | Credentials checked by backend |
| Service catalogue | `GET /api/services` | Public |
| Service detail | `GET /api/services/{service_ref}` | Public |
| Queue summary | `GET /api/services/{service_ref}/queue-status` | Public |
| Join queue | `POST /api/tickets` | Citizen bearer token |
| List my queues/history | `GET /api/tickets/mine` | Current citizen bearer token; own tickets only |
| Get ticket | `GET /api/tickets/{public_id}` | Ticket owner or admin |
| Cancel own ticket | `POST /api/tickets/{public_id}/cancel` | Ticket owner |
| Operator dashboard | `GET /api/admin/dashboard` | Admin bearer token |
| Operator queue | `GET /api/admin/queues/{service_ref}` | Admin bearer token |
| Call next | `POST /api/admin/queues/{service_ref}/call-next` | Admin bearer token |
| Start ticket | `POST /api/admin/tickets/{ticket_ref}/start` | Admin bearer token |
| Complete ticket | `POST /api/admin/tickets/{ticket_ref}/complete` | Admin bearer token |
| Skip ticket | `POST /api/admin/tickets/{ticket_ref}/skip` | Admin bearer token |
| Cancel ticket | `POST /api/admin/tickets/{ticket_ref}/cancel` | Admin bearer token |
| Change counter availability | `PATCH /api/admin/counters/{counter_ref}` | Admin bearer token |
| Get public Web Push key | `GET /api/push/public-key` | Public key only |
| Register citizen browser | `POST /api/push/subscriptions` | Citizen bearer token only |
| Remove citizen browser | `DELETE /api/push/subscriptions` | Owning citizen bearer token only |

WebSocket routes:

- `ws://localhost:5173/ws/queue/{service_ref}` during Vite development (proxied to FastAPI).
- `ws://localhost:5173/ws/admin/queues/{service_ref}` during Vite development (proxied to FastAPI).

## Automated backend tests

Command executed from `Backend/`:

```text
python -m pytest -q
```

Result:

```text
Backend pytest results are listed in `FINAL_REVIEW_AND_TEST_REPORT.md`.
```

The tests cover health, all 25 seeded services, visitor sessions, bearer-token access, request idempotency, queue join, account-scoped ticket history, ticket lookup, the three-active-ticket limit, ownership checks, admin authorization, dashboard retrieval, operator queue retrieval, call-next, start, complete, skip, citizen cancellation, counter availability changes, WebSocket queue-change events, citizen-only push-subscription registration/removal, public-key privacy, and notification wording/payload behaviour.

The tests use a temporary SQLite database and do not touch `Backend/data/smartq.db`.

## Additional source verification

- FastAPI Python modules passed `python -m compileall -q app main.py scripts tests`.
- All 65 frontend TypeScript/TSX source files plus `vite.config.ts` passed TypeScript compiler-API syntax parsing. This checks syntax only and is not a substitute for the complete application typecheck.
- The service worker, backend contract-checker, Tailwind, PostCSS and ESLint configuration JavaScript passed `node --check`.
- A live backend health/OpenAPI contract check confirmed all 21 frontend REST endpoints are published.
- Notification payload tests verify the join, five-ahead, third-position, called and silent progress-card content.

## Frontend verification limitation

The environment used to prepare this archive did not have the frontend's npm dependencies installed. `npm install` timed out, and an offline retry reported that the packages were not cached. As a result, a full Vite production build, Vitest run, ESLint run and project TypeScript typecheck could not be completed here. Live delivery through a browser push provider was also not exercised in this offline build environment; it requires the browser to grant permission and create a real Push API subscription. The package scripts are included so these checks can be run on the presentation machine after `npm install`.

From `Frontend/Codes/` run:

```bash
npm install
npm run check:backend
npm run typecheck
npm run lint
npm run test
npm run build
```

`npm run check:backend` checks the live backend's OpenAPI paths against the REST route list used by the frontend. The full browser/OS notification appearance and delivery are controlled by the citizen device and its notification settings.


The citizen screen shows a Google-branded prototype button for presentation only. It is deliberately inert and does not load external Google scripts or call an authentication endpoint. Use **Continue as visitor** during the demonstration.
