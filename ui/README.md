# Jarbis UI

This is the deployable Next.js app for Jarbis.

## App Root

- Vercel Root Directory: `ui`
- Framework Preset: `Next.js`
- Router: App Router (`ui/src/app`)

## Local Commands

```bash
cd ui
npm install
npm run dev
npm run lint
npm run build -- --webpack
```

If you want the full local stack together, run `/Users/dmurljacic/jarbis/start-jarbis.sh` from the repo root. That launcher starts PocketBase from `pocketbase/pocketbase`, the FastAPI backend from the root Python environment, and this Next.js app from `ui/`.

## Vercel Notes

- Vercel auto-detect should work once the project root is set to `ui`.
- `ui/vercel.json` already includes the reminder cron route for `/api/reminders/process`.
- The current cron schedule is every 5 minutes. That is suitable for Pro, but Vercel Hobby only allows daily cron jobs, so Hobby deployments must either remove that cron or change it to a once-per-day schedule.
- The app now defaults JSON persistence to `/tmp/jarbis-data` and `/tmp/jarbis-temp` when `VERCEL=1`, so server writes do not fail on Vercel.
- `/tmp` storage is ephemeral. It is safe for smoke testing, but it is not durable production storage for tasks, settings, push subscriptions, or planner data.

## Required Deployment Environment Variables

Required for the app shell:

- `NEXT_PUBLIC_TIME_ZONE`

Required for real push reminders:

- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`
- `CRON_SECRET`
- optional compatibility alias: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`

Optional for Ollama-backed assistant behavior:

- `OLLAMA_URL`
- `OLLAMA_MODEL`
- `JARBIS_MODEL`

Optional runtime overrides:

- `JARBIS_DATA_ROOT`
- `JARBIS_TEMP_ROOT`
- `JARBIS_STORAGE_DRIVER`
- `POCKETBASE_URL`

## Browser Notifications

The Settings page now includes a browser notification panel that can:

- request browser permission only after a user click
- send a local foreground test notification while the app is open
- register the service worker for real web push
- save or remove the browser push subscription through PocketBase-backed persistence
- send a server-driven test push to the current browser subscription

Notification routes:

- `POST /api/notifications/subscribe`
- `POST /api/notifications/unsubscribe`
- `POST /api/notifications/test`

## Durable Persistence

Jarbis uses a shared persistence adapter, so the API layer keeps the same routes and flows while storage changes underneath it.

- `JARBIS_STORAGE_DRIVER=json` keeps the current local file storage
- `JARBIS_STORAGE_DRIVER=pocketbase` switches to durable PocketBase-backed documents

PocketBase expectations:

- a running PocketBase server
- `POCKETBASE_URL` set
- a collection named `jarbis_documents`
- fields:
  - `key` as required unique text
  - `data` as JSON
- API access that allows the Jarbis server to list, read, create, and update those records

If a document exists in local JSON but not yet in PocketBase, Jarbis migrates that document into PocketBase the first time it is read.

## Important Limits

These features are not fully Vercel-native today because they rely on local Python scripts and local credentials:

- Google Calendar bridge features
- YNAB calendar sync jobs
- recipe ingestion pipeline

Those routes may return clear errors in production unless you move that work to a Python-capable backend or separate worker service.

## iPhone Push Checklist

1. Deploy the app over HTTPS.
2. Set the VAPID keys and `CRON_SECRET` in Vercel.
3. Open the deployed URL in Safari on iPhone.
4. Add Jarbis to the Home Screen.
5. Launch from the Home Screen icon.
6. Open `/tasks` and tap `Enable notifications`.
7. Create a task with a near-future reminder.
8. Wait for the cron job to hit `/api/reminders/process`.
