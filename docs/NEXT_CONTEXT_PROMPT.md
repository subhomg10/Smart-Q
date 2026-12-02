You are continuing work on the SMART-Q prototype for Siliguri Municipal Corporation (SMC) Head Office.

Use the current `SMART-Q-Integrated` project as the source of truth. This is the prototype-final handoff. Preserve the existing visual design, 3D landing scene, colour palette, service catalogue, SMC Head Office-only scope, existing citizen/operator/public-display workflows and supplied assets unless I explicitly ask for a change. Do not redesign or remove existing screens just to simplify the code.

Important product decisions:
1. The citizen login screen must keep the Google-branded “Continue with Google” button as a visual-only prototype element. It must not authenticate, open a popup, load a Google SDK, make a network request or call a backend Google route. The working citizen entry is “Continue as visitor”. Do not reconnect Google login unless I explicitly request it.
2. The citizen ticket page's “Time spent waiting” is a real elapsed timer, calculated from the ticket's backend `created_at` timestamp and refreshed every second. Backend timestamps are explicit UTC ISO values (`Z`) so browsers in India do not treat UTC as local time. Waiting time freezes when the ticket is called or leaves the waiting state. Service duration starts when service starts and freezes when it ends.
3. WebSockets are the primary live update channel. Queue screens also use a 10-second REST refresh fallback and refresh on focus/visibility restoration because mobile browsers can suspend background WebSockets and timers. API responses remain authoritative.
4. Mobile layout is important because I will demonstrate the prototype on a phone. Preserve the phone-specific layout fixes and verify citizen login, service catalogue, service detail, My Queues, ticket details, operator screens and public display at 360, 375, 390 and 430 px widths. Check for horizontal overflow, overlapping buttons, clipped text and unreadable theme states.
5. The uploaded waiting/continuity illustration is intentional. Do not replace it or remove the animation unless explicitly requested.

Engineering expectations:
- Keep frontend/backend contracts aligned. Frontend owns React UI and API adapters; backend owns queue state, authorization, token allocation, persistence and notifications.
- Do not store server credentials or secrets in Vite variables.
- Keep test and demo changes isolated from production data. Backend tests use a temporary SQLite database.
- Do not delete assets or components without proving they are unused.
- When changing queue behaviour, check citizen ticket detail, My Queues, operator queue and public display together.
- When changing timestamps, test naive database UTC values, timezone-aware values and the browser's local-time rendering.

Useful commands:
- Backend: `cd Backend && python -m pytest -q`
- Frontend: `cd Frontend/Codes && npm install && npm run check:backend && npm run typecheck && npm run lint && npm run test && npm run build`
- Start the integrated Windows prototype with the root `Start-SMART-Q.bat` file.

Before making changes, read `FINAL_REVIEW_AND_TEST_REPORT.md` and `docs/INTEGRATION_AND_TESTS.md`. Report honestly which checks were actually run; do not claim a full build or phone-browser visual test unless it was completed. Ask before adding major new features or changing the agreed prototype scope.
