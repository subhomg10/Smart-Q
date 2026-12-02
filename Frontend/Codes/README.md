# SMART-Q frontend

This React + TypeScript + Vite application contains the citizen portal, operator console and public display for the SMART-Q SMC Head Office prototype.

The original page/component tree, design tokens, layouts, 3D landing scene and supplied animation assets have been retained. The supplied Q logo is used in the existing brand marks and the browser favicon.

## Run

For the complete project, use the root `Start-SMART-Q.bat` file. It launches the FastAPI backend and this frontend in separate terminals.

To start the frontend by itself after the backend is running:

```bash
npm install
npm run dev
```

The app runs at `http://localhost:5173`. Vite forwards `/api` requests to `http://127.0.0.1:8000` and `/ws` WebSocket connections to the same backend.

## API mode and mock mode

The checked-in `.env.example` selects real API mode:

```env
VITE_DATA_MODE=api
VITE_API_BASE_URL=
VITE_WS_BASE_URL=
VITE_APP_TIMEZONE=Asia/Kolkata
```

Empty API and WebSocket base URLs intentionally use Vite's local development proxies. Do not place database passwords, admin passwords, or `AUTH_SECRET` in frontend environment variables. Vite variables are visible to the browser.

Set `VITE_DATA_MODE=mock` in `.env.local` only when you want to run the original browser-local mock experience. `MockSmartQApi` and `MockCitizenIdentityAdapter` remain available for UI development and frontend tests.

## Where the connection code lives

| File | Responsibility |
|---|---|
| `src/context/AppContext.tsx` | Selects the HTTP or mock adapter. |
| `src/adapters/SmartQApi.ts` | Shared data contract used by React pages. |
| `src/adapters/http/HttpSmartQApi.ts` | REST calls, account-backed ticket history, DTO-to-domain mapping and WebSocket subscriptions. |
| `src/adapters/http/HttpCitizenIdentityAdapter.ts` | Visitor sessions and operator login. |
| `src/components/GoogleSignInButton.tsx` | Renders a visual-only Google-branded prototype button; no sign-in is wired. |
| `src/services/apiClient.ts` | Axios client, bearer-token attachment and request logs. |
| `src/services/authSession.ts` | Stores and clears the current signed session. |
| `src/services/socketClient.ts` | WebSocket lifecycle and reconnection. |
| `vite.config.ts` | `/api` and `/ws` proxies plus terminal request logs. |

For a line-by-line explanation of the full request path, read `../../docs/CODE_WALKTHROUGH.md`. The complete startup, configuration, test and demo instructions are in `../../README.md`.

## Commands

```bash
npm run check:backend
npm run typecheck
npm run lint
npm run test
npm run build
```

Run these after `npm install`. `check:backend` verifies that the running backend publishes the REST endpoints used by this frontend. The backend's workflow tests live in `../../Backend/tests/`.

## Integration scope notes

- The Google-branded button is a visual-only prototype placeholder. It does not load Google services or authenticate. **Continue as visitor** is the working citizen entry flow.
- The current screen does not expose the optional backend email/OTP workflow.
- Previous-customer recall and counter pause/resume are not part of the connected backend workflow and remain unavailable in API mode.
- The mock adapter retains its separate local-only demonstration behavior.
