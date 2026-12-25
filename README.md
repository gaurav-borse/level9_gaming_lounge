# Level 9 Gaming Lounge Manager

A simple desktop app for running a gaming lounge from one laptop. It keeps the live timers for every pool table, PS5 and PC, takes payments, prints invoices, tracks stock, and tells you at the end of the day how much you actually made.

It works offline. Your data stays on your laptop, in a normal file you can back up and move around.

## Get the app

1. Open the [Releases page](https://github.com/gaurav-borse/level9_gaming_lounge/releases/latest) and download **Level9-Lounge-Setup-1.0.1.exe**.
2. Double-click it. It installs for your Windows user only, so it never asks for admin rights.
3. Open **Level 9 Lounge** from the Desktop or Start menu.

Windows may say "Windows protected your PC" the first time, because the installer is not code-signed. Click **More info**, then **Run anyway**. You only do this once.

Closing the window closes the app. Nothing keeps running in the background.

### First time you open it

- **Brand new lounge:** you land on a setup page. Choose a name, a username and a PIN of 4 to 8 digits. That makes the owner account.
- **Coming from the old folder version:** the app asks whether you have old data. Choose **Choose the old data folder**, pick the old `data` folder (the one with `lounge.db` inside), and your bills, customers, logins and pictures all come across. Pick **Start fresh** if you don't have any.

### Updating

Run the newer installer over the old one. Your data lives outside the install folder, so an update or even an uninstall never touches it.

### Where your data lives

`%LOCALAPPDATA%\Level 9 Lounge\data` holds the database, uploaded pictures, backups and log files. If something ever looks wrong, `server-error.log` in that folder is the first place to look.

## What it does

### The floor

The home screen shows every station as a card with a live timer, grouped into zones such as Pool Tables, PS5 or PC. Zones can be pool, PS5, PC, simulator, VR or anything you name.

- **Start a session** for a station: pick a customer (or add one on the spot), the number of players, the price, and either a fixed time or open-ended play.
- **Pause, resume and extend** a session. Paused time is never billed.
- **Alerts with sound** before time runs out (you choose how many minutes before) and a louder siren when it ends. A bell in the top bar collects sessions about to end, payments waiting and low-stock items.
- **Counter sale** for someone who only buys a drink or a snack, with no session.
- **Add food and drinks** to a running session so they land on the same bill.
- **Today's bookings** show up on the floor, and a booking starting soon is ticked for you when you start a session.

### Billing

- Prices already include GST. Set your GST percentage once and invoices show the breakdown.
- Give a discount, up to the limit you set for staff.
- Split a payment across **cash, UPI and card**. A **UPI QR code** with the exact amount is shown for the customer to scan.
- Every bill gets an invoice number and a printable invoice.
- Wrong bill? Mark it invalid (it then stays out of every report). Missed writing one down? Add a past bill by hand.
- If staff take less than the total, they have to give a reason, and the owner sees it.

### Slot booking

- Book a station for a day and time, and see it as a list, a day view or a month view.
- The app refuses a booking that clashes with another one, and tells you who has the slot and when.
- Take an **advance**. It is taken off the bill when the customer pays.
- It reminds you to **call and confirm** a set number of minutes before the slot.
- Send the customer a **slot confirmation on WhatsApp** in one click.
- Whoever books is saved to Customers automatically. When you start their session, tick their booking and the customer is filled in. Untick it and they are removed again. If the same person missed earlier bookings, you are told so you can ask for an advance.

### Customers

A list of everyone who has played, found by name or phone number, with a profile page showing their visits, bills and bookings.

### Menu and stock

- Add food, drinks and extras with a price, an icon and a stock count.
- Restock with a note (for example "delivery"), and do a stock-take when you count the shelf.
- Items are marked in stock, running low or out of stock, and low stock appears in the alert bell and beside **Menu & stock** in the sidebar.

### Reports

Pick Today, Yesterday or any date range, and read:

- **Overview:** money taken, expenses, net profit, takings by day, how it was paid, and a "from sales to profit" chart.
- **Sales:** time versus food, by zone, by station, best sellers, and by staff member.
- **Day by day:** every day with its takings, and the best day.
- **Busy hours:** when sessions start, by weekday and by hour.
- **Expenses:** add and review what you spent.
- **Closing sheet:** a one-page summary to check the drawer at the end of the day. You can print it.
- **Investments:** record what you put into the lounge and see how much has come back.

### Settings

| Tab | What it is for |
| --- | --- |
| Lounge | Name, address, logo, sign-in page picture, UPI ID, GST, alert timing, staff discount limit, booking reminder time |
| Zones & stations | Add, rename or remove zones and stations |
| Rates | A normal price per zone (per hour, plus a price for each extra controller) and any special prices you want to name |
| WhatsApp | Switch each message on or off and write your own wording |
| Staff & access | Add staff, reset a PIN, and choose which pages and tabs each person can open |
| Export | Download bills, items, customers, stock and expenses as one Excel file |
| Backups | Download, back up, restore, and clear test data (owner only) |
| Activity | A log of who did what, and when |

### WhatsApp messages

The app opens WhatsApp with the message already written. You press send. There are three: a welcome with session details, the invoice, and the slot confirmation. Nothing is sent from the app itself.

In **Settings, WhatsApp** each message's box is already filled with the standard wording, so change a few words instead of typing it all again. **Reset** puts the standard wording back. Add the `{name}`-style words with the buttons under the box instead of typing them; a word the app doesn't know (a typo like `{nme}`) is flagged and refused on save, so a customer never receives it.

If WhatsApp ever shows the emoji as question marks, press the copy button beside **Send** in the message tray and paste the text into the chat. A pasted message always keeps its emoji.

### People and access

- The **owner** can do everything. **Staff** run the floor: start, pause, extend, stop, take payment, counter sales.
- The owner can switch on extra pages and Settings tabs for each staff member, one by one.
- Signing in uses a username and PIN. Five wrong tries in a minute pauses that username for a short while.
- Staff & access, Backups and Clear data stay with the owner always.
- Everyone is signed out whenever the app restarts.

### Look and feel

Light and dark mode, a choice of accent colours, and a sidebar that collapses to icons on smaller screens.

## Backups and moving to a new laptop

The app makes a backup by itself when it starts and checks every hour, making a new one whenever the latest is more than 6 hours old. You can also set a second folder (a USB drive or a synced folder) to receive a copy.

To move to another computer:

1. On the old one: **Settings, Backups, Download a backup**. Keep the file safe.
2. On the new one: install the app, create an owner account, then go to **Settings, Backups** and use **Restore from a file**.

Before every restore, and before every database upgrade, the app saves a safety copy first, so a restore can itself be undone.

Pictures (logo, sign-in picture) are not inside a backup file. Upload them again after moving, or use the old-data import on first run, which brings them along.

### If you forget the owner PIN

Close the app. In the data folder, create a file called `reset-owner-pin.txt` and type the new PIN inside. Open the app and the PIN is changed, then the file is deleted.

## Run it from the code

You need Node.js 24 or newer (the app uses its built-in SQLite).

```
npm install
npm run dev
```

Open http://localhost:3000. Data goes in `./data`, which Git ignores.

### Check your work

```
npm test                       # unit tests
npx tsc --noEmit && npx eslint
npm run build                  # production build
```

`npm run smoke` is a full click-through of the app over HTTP (about 38 steps). Start the production server first (`.next/standalone/server.js`, with `PORT=3100`, `LOUNGE_DATA_DIR` pointing at an empty folder and `NODE_ENV=production`; copy `public/` and `.next/static/` into `.next/standalone/` first), then:

```
BASE=http://127.0.0.1:3100 DATA=<that same folder> npm run smoke
```

### Build the installer

```
npm run exe
```

This builds the app, packs it with Electron, and writes two things to `desktop/dist`:

- `Level9-Lounge-Setup-<version>.exe`, the installer.
- `win-unpacked/`, the same app without installing, handy for testing.

Close the app before rebuilding, or the build fails because the old copy is still using its files. To check a build without opening a window, run the app with `--selftest` and `LOUNGE_SELFTEST_OUT` set to a file path; it loads the sign-in page and writes the result there.

To publish a new version, change `version` in `desktop/package.json`, run `npm run exe`, and attach the new installer to a GitHub release. GitHub will not take a file this large (over 100 MB) in the normal repository, which is why the installer lives on the Releases page.

### How it is put together

- **Next.js 16** (App Router) with React 19 and Tailwind 4, run as a local server inside **Electron**.
- **SQLite** through Node's built-in `node:sqlite`. Every query lives in `lib/db`. Schema changes are numbered migrations that only ever get added to.
- **Better Auth** handles sign-in with username and PIN.
- Money is stored as whole paise, never as decimals.
- `desktop/` holds the Electron shell. It has its own `package.json` so the app's own dependencies stay clean.
- `next build` must never open the database. Put `await connection()` or `await headers()` before any database call in layouts, pages and route handlers.
