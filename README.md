# Gaming Lounge Manager

Gaming lounge management for one laptop: floor board with live timers, billing with UPI QR, digital invoices, staff PINs. Next.js 16, Tailwind v4, SQLite (`node:sqlite`), Better Auth. Offline.

## Develop

    npm install
    npm run dev         # http://localhost:3000 (data in ./data)
    npm test            # unit tests (Node 24 test runner)
    npx tsc --noEmit && npx eslint

## Ship to a lounge laptop

    npm run exe         # builds desktop/dist: Level9-Lounge-Setup-<version>.exe, and win-unpacked/ (the same app, runs without installing)

Give the owner the installer. It installs for the current Windows user (no admin rights), adds a Desktop and Start-menu icon, and opens the app in its own window; closing the window quits the app. It is not code-signed, so Windows may show "More info, Run anyway" once. Updating = running a newer installer over the old one.

Data lives in `%LOCALAPPDATA%\Level 9 Lounge\data` (database, uploads, backups, logs), outside the install folder, so updates and uninstalling never touch it. On the first start the app offers to copy the data of the old folder version (`release\data`). Moving to another computer: Settings > Backups > Download a backup, then Restore from a file on the new one. Forgot the owner PIN: put the new PIN in `reset-owner-pin.txt` in the data folder and open the app.

`desktop/` is the Electron shell (own `package.json`, so the app's dependencies stay clean). `desktop --selftest` starts the app, loads the sign-in page in a hidden window, and writes the result to the file named by `LOUNGE_SELFTEST_OUT`.

## Check a build over HTTP

Start the production server (`.next/standalone/server.js` with `PORT=3100 LOUNGE_DATA_DIR=<an empty folder> NODE_ENV=production`; copy `public/` and `.next/static/` into `.next/standalone/` first), then:

    BASE=http://127.0.0.1:3100 DATA=<that folder> npm run smoke

The smoke test needs an empty data folder and no browser. It can also be pointed at the packaged app's server (`desktop/dist/win-unpacked/resources/app/server.js`, run with Electron as Node: `ELECTRON_RUN_AS_NODE=1`).

## Notes

- All money is stored as integer paise. SQL lives only in `lib/db`; moving to Postgres on Vercel later means rewriting that folder.
- `next build` must never open the database: put `await connection()` or `await headers()` before any database call in layouts, pages and route handlers.
- Data (`data/`) and builds (`desktop/dist`, `desktop/stage`) are git-ignored.
