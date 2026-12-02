# SMART-Q — Final Review and Test Report

**Package:** SMART-Q Integrated · Prototype-final  
**Scope:** Siliguri Municipal Corporation Head Office citizen portal, operator console, public display and FastAPI backend.

## Final changes

### Citizen sign-in presentation

- Kept the Google-branded button and a clean Google logo for the prototype screen.
- The button is deliberately visual-only: it has no click handler, no Google SDK, no OAuth request and no backend Google-auth route.
- **Continue as visitor** remains the working route into the citizen portal.
- Removed the unused Google OAuth configuration, verifier, route, frontend adapter methods and `google-auth` dependency. No Google client ID is required.

### Real-time wait and service duration

- The ticket page calculates elapsed time from the ticket's backend `created_at` timestamp and updates its display every second.
- Waiting time freezes when the ticket is called or otherwise leaves the waiting state. Service duration begins at `started_at` and freezes when the service ends.
- Backend ticket timestamps are normalized to explicit UTC ISO-8601 values ending in `Z`. This prevents browsers in Asia/Kolkata from misreading SQLite's naive UTC timestamps as local time.
- The page refreshes ticket data every 10 seconds and immediately on focus/visibility restoration. This lets a phone catch up after its browser suspends background activity.

### Queue real-time behaviour

- WebSockets remain the primary near-instant update path after a committed queue/counter change.
- Citizen queue list, service detail, operator queue and public display also perform a 10-second REST refresh as a recovery fallback.
- Queue views refresh when the page becomes visible again. This is particularly important on phones where background tabs can suspend WebSocket connections and timers.
- REST responses remain the source of truth; WebSocket messages prompt a refresh rather than replacing the full ticket record with partial event data.

### Mobile layout

- Added narrow-screen safeguards for citizen login, ticket details, queue cards, waiting illustration and queue action buttons.
- Ticket metrics and the ticket/time-information panels collapse to a single column on phone-sized screens.
- Long service/counter labels can wrap instead of forcing horizontal overflow; ticket actions become full-width stacked controls.
- Added a smaller-screen adjustment for widths at or below 380 px.

## Verification performed

| Check | Result |
|---|---:|
| Backend Python compile (`compileall`) | Passed |
| Backend pytest suite | **12 passed** |
| Live health/OpenAPI contract check | **21/21 REST endpoints present** |
| TypeScript/TSX syntax parse | **66 files checked** (65 source files + Vite config) |
| Timer helper runtime cases | **5/5 passed** |
| JavaScript syntax checks | Passed for service worker, backend checker and project config files |
| JSON parsing | 3/3 files passed |
| CSS parsing | 628 top-level rules; 0 parser errors |

The backend tests cover the core citizen/operator lifecycle, ticket ownership and limits, queue updates over WebSocket, citizen push-subscription access and timestamp serialization. The timer helper runtime checks cover second/minute/hour rollover, an overnight duration, a fixed end timestamp and invalid input.

## Verification limitations

The full frontend dependency installation could not complete because the npm registry was unreachable from the preparation environment (`EAI_AGAIN` / install timeout) and the required packages were not cached. As a result, these commands were **not completed**:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

The TypeScript compiler-API pass checks TS/TSX syntax only; it is not a substitute for a full typecheck, lint run, Vitest suite or Vite production build. A real browser-based mobile visual run was also not completed because the frontend app could not be built without its npm packages. The responsive CSS and components were inspected and statically parsed, but should still be checked on the actual presentation phone after dependencies are installed.

Real browser Web Push delivery and the custom notification sound were not exercised end-to-end. They depend on VAPID setup, a secure browser context, device permission and the phone/browser notification policy. The Google button is intentionally not expected to authenticate.

## Run the remaining frontend checks

From `Frontend/Codes/` on a machine with npm registry access:

```bash
npm install
npm run check:backend
npm run typecheck
npm run lint
npm run test
npm run build
```

For the phone demonstration, verify at least 360 px, 375 px, 390 px and 430 px viewport widths. Test the citizen login, service selection, queue join, ticket details, My Queues and leave-queue flow. Background the browser briefly and return to the ticket page to confirm that the wait timer and queue state catch up.

## Known architecture boundary

The backend WebSocket broadcaster is process-local and is intended for a single Uvicorn worker in this prototype. A multi-instance deployment needs a shared event broker such as Redis Pub/Sub. The project is a prototype integration, not a public-production security/deployment certification.
