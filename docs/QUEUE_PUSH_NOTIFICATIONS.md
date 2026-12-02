# SMART-Q citizen queue notifications

SMART-Q now supports citizen-only browser notifications. It uses the Web Push API and a service worker, so the browser can display ticket updates while the citizen is on another tab or (when the browser/device permits background push) after the SMART-Q tab is closed.

## Notification stages

1. **Queue joined** — confirms the token, current position, people ahead and estimated wait.
2. **Five people ahead** — “Your turn is approaching. Please keep your phone nearby.”
3. **Third position** — “You're almost next. Please move towards the waiting area.”
4. **Called to counter** — “Your turn is now. Please proceed to Counter …”.

Only one native notification card is kept per ticket (`tag=smartq-ticket-<public-id>`). Subsequent updates replace that ticket's previous notification, so the notification shade shows the latest position, people ahead, ETA and counter rather than accumulating a new card for every queue change. Tapping the card opens that ticket. The “My queues” action opens the citizen's active queue list.

## Browser permission

The app registers `public/service-worker.js` when it loads. It asks for notification permission only when a citizen clicks the existing **Join Queue** button. If permission is denied, joining a queue still works, but the browser will not show notifications.

## Enable real background Web Push (automatic on first backend start)

VAPID keys are generated locally the first time `Backend/start-backend.bat` runs. The private key is never included in the ZIP and is never sent to the browser.

1. Start SMART-Q using the root `Start-SMART-Q.bat` or start `Backend/start-backend.bat` from VS Code.
2. The backend startup script creates its virtual environment, installs `pywebpush`, and generates a per-install VAPID key pair if `Backend/vapid_private.pem` does not already exist. It automatically writes the public key settings to `Backend/.env`.
3. Confirm the backend log contains `[SMART-Q][PUSH] VAPID is configured; citizen background notifications are enabled`.
4. You can also open `http://127.0.0.1:8000/api/push/public-key`; it should return `enabled: true` and a public key.

The key-generation script can also be run manually from the `Backend` folder with `python scripts/generate_vapid_keys.py`, but do not run it again after the key already exists. Keep `Backend/vapid_private.pem` and `Backend/.env` private. Do not upload them, commit them, or put them in the frontend. If you deliberately replace the VAPID key, existing browser subscriptions must be recreated by the citizen browser.

The backend stores each browser subscription against the authenticated citizen ID. A new ticket triggers the join notification. Queue transitions send the five-ahead and third-position milestones once each. Between milestones, the same notification card is silently refreshed with the latest position, people ahead and ETA. The operator's call-next action sends the final “Your turn is here” notification. Expired push endpoints (HTTP 404/410) are removed automatically.

## Custom WAV sound

The supplied sound file is installed at `Frontend/Codes/public/sounds/smartq-notification.wav`. When a SMART-Q tab is visible, the service worker asks one tab to play this WAV and requests the native notification silently to avoid a second system chime. If the browser blocks page audio, the custom sound may not play and the visible-tab notification may remain silent. When no SMART-Q tab is visible (including when all tabs are closed), the device/browser controls the notification sound. Notification visibility is also affected by OS notification settings, Do Not Disturb mode, and browser power-saving policies.

## Notification panel / “Zomato-like” tracker limitation

A normal website cannot render arbitrary HTML or a continuously interactive mini-app inside the operating system's notification shade. SMART-Q approximates the requested experience by replacing one notification per ticket with the latest concise queue snapshot: token, position, people ahead, ETA, and counter when called. The browser/OS chooses the exact visual layout and may collapse or group notification text.

## Local development

Web Push works on `localhost` as a secure context. For a deployed app, use HTTPS and set the actual frontend origin in `CORS_ORIGINS`. Web Push subscriptions are per browser/device, so each citizen device needs to grant permission and register once.
