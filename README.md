# OpsLog

OpsLog is a local incident tracker for an engineer who gets failure reports in chat. It keeps the affected service, current status and past fixes together. A recurring problem can be reopened without losing its original resolution.

![OpsLog showing active and resolved service incidents](docs/screenshots/dashboard.png)

[View status history](docs/screenshots/detail.png) · [View the 375 px dashboard](docs/screenshots/mobile.png)

## Run the demo

### Windows download with a prebuilt interface

Extract the Windows ZIP to a new folder, then double-click **Start-OpsLog.cmd**. Keep the window open and visit [OpsLog](http://127.0.0.1:5173) when it prints the address. The first launch needs internet access to install the server dependencies and download MongoDB. This route works with Node 22.11.0 and npm 10.9.0 without loading Vite or Rolldown. The launcher uses the compiled files in `client/demo-dist`, which are included only in the Windows release.

### Full development setup or a source checkout

Use Node.js 24 LTS (24.15 or later in the 24.x line), npm and an OS supported by MongoDB 8.0. Run these commands in the project root.

```powershell
npm ci
npm run demo
```

In a Windows release, `npm run demo` uses the bundled interface. To see live changes to the client source, use the development instructions below.

Open [the dashboard](http://127.0.0.1:5173). The demo starts a real, private MongoDB process and adds 18 synthetic incidents on first launch. Changes persist in the ignored `.data/demo` folder. Stop it with Ctrl+C. The demo ignores `server/.env` and runs separately from your development database.

The demo and server tests use `mongodb-memory-server-core`. First use downloads MongoDB 8.0.12 from MongoDB's servers and caches it. Allow time for this download. If downloads are blocked, install MongoDB Community locally and set `MONGOMS_SYSTEM_BINARY` to the absolute path of the `mongod` executable before running the commands. This starts an independent process even when using an installed executable.

## Develop with your own MongoDB

1. Stop the demo to free ports 5173 and 5000. Run `npm ci` if needed.
2. Install MongoDB Community and start its service. On Windows, use the Services app or `Start-Service MongoDB` in an elevated PowerShell if installed as a service. Alternatively, run `mongod --dbpath <existing-data-directory>` in a separate terminal.
3. Copy the example below once. The defaults are `PORT=5000` and `MONGODB_URI=mongodb://127.0.0.1:27017/opslog`. For Atlas, skip the local service, restrict access to your IP and put a private connection string for a dedicated development database in `server/.env`. Keep credentials out of the client and Git.
4. Seed and start the app from the root.

```powershell
Copy-Item server/.env.example server/.env
npm run seed
npm run dev
```

The server workspace loads `server/.env`. Keep the API on port 5000 unless you also update the proxy in `client/vite.config.js`. Open [React](http://127.0.0.1:5173) or [the API list](http://127.0.0.1:5000/api/incidents). To debug separately, run `npm start -w server` and `npm run dev -w client` in two terminals.

Seeding is optional. It only runs against databases named `opslog` or `opslog_demo` outside production. Use those names exclusively for development. Stable IDs and `$setOnInsert` preserve existing examples and user records. Running the seed again restores deleted samples.

## Track an incident

- Report a title (5–100 characters), service (2–50), description (10–1000) and severity (Low, Medium, High or Critical). Text is trimmed.
- Select a row to edit details or follow **Open → Investigating → Resolved**. Resolving and reopening both require a 5–500 character note. Reopening returns to **Investigating**. Delete requires confirmation and permanently removes the record.
- Press `/` to search by title or service. Status and severity filters combine with search. Cards show totals across the full list. Their lines show entries into each status in rolling three-hour windows, sampled hourly for the last day. The filtered count is separate.
- **Activity** shows status events across incidents, newest first. An individual incident shows its history oldest first. Times display in the browser's local time zone. Use refresh to see another tab's updates.

## Architecture and API

React and Vite serve the interface. `client/src/IncidentDialog.jsx` submits JSON through `client/src/api.js`. Vite proxies `/api` to Express 5 on Node.js. `server/src/app.js` registers routes and JSON error handling separately from the listener in `server/src/index.js`. The route handlers validate allowed fields and types in `validation.js` before using the Mongoose schema in `incident.js`.

| Method | Path | Success |
| --- | --- | --- |
| GET | `/api/incidents` | 200, latest update first |
| POST | `/api/incidents` | 201, saved record with one Open event |
| GET | `/api/incidents/:id` | 200, one record with history |
| PATCH | `/api/incidents/:id` | 200, updated details |
| PATCH | `/api/incidents/:id/status` | 200, updated status and history |
| DELETE | `/api/incidents/:id` | 204, empty body |

**Try a status change in PowerShell**

```powershell
$api = "http://127.0.0.1:5000/api/incidents"
$body = @{
  title = "Checkout API returning 502"
  service = "checkout-api"
  severity = "High"
  description = "Customers cannot finish card payments."
} | ConvertTo-Json
$item = Invoke-RestMethod -Method Post -Uri $api -ContentType "application/json" -Body $body
$url = "$api/$($item._id)/status"
$start = @{ expectedStatus="Open"; nextStatus="Investigating" } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri $url -ContentType "application/json" -Body $start
$fix = @{ expectedStatus="Investigating"; nextStatus="Resolved"; note="Rolled back the checkout release." } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri $url -ContentType "application/json" -Body $fix
(Invoke-RestMethod "$api/$($item._id)").history
```

**Concurrent updates.** The server checks whether the requested move is legal, then matches both the ID and expected status in one MongoDB `findOneAndUpdate`. It uses `$set` for status and `$push` for history in that same write. Once one tab changes the status, a duplicate request no longer matches. The other tab receives 409 and can refresh. The client displays the saved record and fetches the full list again.

Errors contain `message` and optional `fields`. Invalid input or malformed IDs return 400, missing records 404, conflicts 409 and unexpected failures a generic 500.

## Verify

```powershell
npm test
npm run lint
npm run build
```

- `server/test/incidents.test.js` uses Node's test runner and Supertest with a disposable MongoDB process. It ignores `MONGODB_URI`. Assertions read persisted documents after rejected and concurrent writes.
- `client/src/App.test.jsx` uses Vitest, jsdom and React Testing Library for validation, filters, failed saves, retries and conflict recovery.
- ESLint checks both workspaces. Vite writes the production client bundle to `client/dist`.

### Manual checks

1. Report the checkout example. Compare the POST ID with the next GET, reload and check for one Open event.
2. Open that incident in two tabs. Start investigating in both. The second tab should offer refresh. Expect two events total.
3. Try a blank resolution note, then provide a fix. Reopen with a reason. Expect four events with the earlier fix intact.
4. Combine service, severity and status filters. Try a nonexistent title and clear the filters. Totals should stay fixed. Repeat at 375 px width.
5. Stop the separate API during an edit. A failed save should retain the form. Restart and retry. Cancel a deletion, then confirm it and verify the row disappears.

## Design limits

This single-user tool has no authentication. Keep it on loopback and use synthetic data. There is no public deployment, monitoring integration or automatic polling. The full list and embedded histories suit small datasets. Larger installations would need pagination and a history retention policy. Detail edits are last-write-wins. The status condition detects a changed state but cannot detect an intervening cycle back to the same state.

## AI development experience

Codex assisted with the MERN implementation, automated tests and Chromium checks. These checks include a rejected blank resolution, a two-tab status conflict and recovery from a failed edit. The required Code0 extension activities and the applicant's personal verification are still pending.
