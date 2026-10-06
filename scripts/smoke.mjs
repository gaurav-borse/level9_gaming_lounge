// End-to-end smoke test over HTTP against a RUNNING app with an EMPTY data folder.
//   BASE=http://127.0.0.1:3100 DATA=path/to/that/data/folder node scripts/smoke.mjs
// It drives the real server: first-run setup, login, lockout, role limits, sessions, billing, settings, theme cookie.
// (No browser: remote debugging is blocked on some company laptops. This checks everything except how it looks.)
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
const DATA = process.env.DATA;
if (!DATA) throw new Error("Set DATA to the app's data folder (the one start.bat uses)");
const manifest = JSON.parse(fs.readFileSync(process.env.MANIFEST ?? ".next/server/server-reference-manifest.json", "utf8")).node;
const db = () => new DatabaseSync(path.join(DATA, "lounge.db"), { readOnly: true });
const q = (sql, ...p) => { const d = db(); try { return d.prepare(sql).all(...p).map((r) => ({ ...r })); } finally { d.close(); } };

const byName = new Map();
for (const [id, v] of Object.entries(manifest)) byName.set(v.exportedName, { id, page: Object.keys(v.workers)[0] });
const pagePath = (worker) => "/" + worker.replace(/^app\//, "").replace(/\/page$/, "").split("/").filter((s) => !s.startsWith("(")).join("/");

const jar = (res, cookie = "") => {
  const set = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  if (!set.length) return cookie;
  const map = new Map(cookie.split("; ").filter(Boolean).map((c) => [c.split("=")[0], c]));
  for (const c of set) map.set(c.split("=")[0], c);
  return [...map.values()].join("; ");
};

/** Call a server action that takes plain JSON arguments. Returns { result, cookie }. */
async function call(name, args, cookie = "") {
  const a = byName.get(name);
  assert.ok(a, `no action ${name}`);
  const res = await fetch(BASE + pagePath(a.page), {
    method: "POST",
    headers: { "Next-Action": a.id, "Content-Type": "text/plain;charset=UTF-8", Accept: "text/x-component", Cookie: cookie, Origin: BASE },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  const line = text.split("\n").find((l) => l.startsWith("1:"));
  return { result: line ? JSON.parse(line.slice(2)) : { raw: text.slice(0, 200), status: res.status }, cookie: jar(res, cookie) };
}

/** Submit a FormData server action the way a browser without JavaScript would. */
async function form(name, fields, cookie = "") {
  const a = byName.get(name);
  assert.ok(a, `no action ${name}`);
  const fd = new FormData();
  fd.append(`$ACTION_ID_${a.id}`, "");
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const res = await fetch(BASE + pagePath(a.page), { method: "POST", headers: { Cookie: cookie, Origin: BASE }, body: fd, redirect: "manual" });
  await res.text();
  return jar(res, cookie);
}

const statusWithHost = (host) =>
  new Promise((resolve, reject) => {
    const u = new URL(BASE);
    http.get({ host: u.hostname, port: u.port, path: "/api/health", headers: { Host: host } }, (r) => { r.resume(); resolve(r.statusCode); }).on("error", reject);
  });

const get = (p, cookie = "", headers = {}) => fetch(BASE + p, { headers: { Cookie: cookie, ...headers }, redirect: "manual" });
let passed = 0;
const step = async (name, fn) => { await fn(); passed++; console.log("ok  ", name); };

await step("health, signed-out redirects, wrong Host refused", async () => {
  assert.equal((await get("/api/health")).status, 200);
  assert.equal((await get("/")).status, 307);
  assert.match((await get("/login")).headers.get("location"), /\/setup$/); // no users yet
  assert.equal(await statusWithHost("evil.example:3100"), 421); // fetch() can't override Host, so use http directly
  assert.equal(await statusWithHost(new URL(BASE).host), 200);
});

let owner = "";
await step("first-run setup creates the owner and the Level 9 starter", async () => {
  await form("setupAction", { ownerName: "Gabor", username: "owner", pin: "4821", pin2: "4821" });
  assert.equal((await get("/login")).status, 200);
  assert.match((await get("/setup")).headers.get("location"), /\/login$/);
  assert.equal(q("SELECT count(*) AS n FROM stations")[0].n, 4);
  assert.deepEqual(q("SELECT hourly_paise AS h FROM rates ORDER BY id").map((r) => r.h), [15000, 15000, 13000, 15000]);
  const again = await form("setupAction", { ownerName: "x", username: "evil", pin: "1111", pin2: "1111" });
  assert.equal(q("SELECT count(*) AS n FROM user")[0].n, 1, "second setup must not create a user");
  assert.equal(q("SELECT value FROM settings WHERE key='cafe.name'")[0].value, "Level 9 Gaming Lounge");
  void again;
});

await step("browser sign-in and sign-up straight to /api/auth are refused", async () => {
  const h = { "Content-Type": "application/json", Origin: BASE };
  assert.equal((await fetch(`${BASE}/api/auth/sign-in/username`, { method: "POST", headers: h, body: JSON.stringify({ username: "owner", password: "4821" }) })).status, 403);
  assert.equal((await fetch(`${BASE}/api/auth/sign-up/email`, { method: "POST", headers: h, body: JSON.stringify({ name: "x", email: "x@y.com", password: "1234", username: "evil" }) })).status, 403);
});

await step("login: wrong PIN, lockout after 5 misses, right PIN sets an httpOnly cookie", async () => {
  const bad = await call("loginAction", ["owner", "0000"]);
  assert.deepEqual(bad.result, { ok: false, error: "Wrong username or PIN" });
  const ghost = `ghost${Date.now()}`; // fresh name: lockout is remembered for a minute
  for (let i = 0; i < 5; i++) assert.equal((await call("loginAction", [ghost, "0000"])).result.error, "Wrong username or PIN");
  const locked = await call("loginAction", [ghost, "0000"]);
  assert.match(locked.result.error, /Too many wrong tries/);
  const good = await call("loginAction", ["owner", "4821"]);
  assert.equal(good.result.ok, true);
  assert.ok(good.cookie.includes("better-auth"), "session cookie expected");
  owner = good.cookie;
  const raw = await fetch(BASE + pagePath(byName.get("loginAction").page), {
    method: "POST",
    headers: { "Next-Action": byName.get("loginAction").id, "Content-Type": "text/plain;charset=UTF-8", Origin: BASE },
    body: JSON.stringify(["owner", "4821"]),
  });
  assert.match(raw.headers.getSetCookie().join(";"), /HttpOnly/i);
});

await step("setup leaves GST off; the owner turns it on in settings", async () => {
  assert.equal(q("SELECT count(*) AS n FROM settings WHERE key = 'gst.enabled' AND value = '1'")[0].n, 0);
  await form("saveCafeAction", { cafeName: "Level 9 Gaming Lounge", address: "Lohegaon, Pune", gst: "on", gstPct: "18", leadMin: "10", maxDiscount: "10", upiId: "level9@okhdfc" }, owner);
  assert.equal(q("SELECT value FROM settings WHERE key = 'gst.enabled'")[0].value, "1");
});

await step("pages render for the owner with real data", async () => {
  const floor = await (await get("/", owner)).text();
  for (const s of ["Pool 1", "PS5 1", "PC 1", "Sim 1", "Level 9 Gaming Lounge"]) assert.ok(floor.includes(s), `floor missing ${s}`);
  for (const p of ["/bills", "/settings", "/settings?tab=zones", "/settings?tab=rates", "/settings?tab=staff"]) assert.equal((await get(p, owner)).status, 200, p);
  assert.equal((await get("/login", owner)).status, 307); // already signed in
});

const station = (name) => q("SELECT id FROM stations WHERE name = ?", name)[0].id;
let sessionId;
await step("start a session: bad input refused, good input runs, double start refused", async () => {
  const ps5 = station("PS5 1");
  assert.equal((await call("startSessionAction", [{ stationId: ps5, mode: "fixed", players: 1, customerId: null, minutes: "abc" }], owner)).result.ok, false);
  assert.equal((await call("startSessionAction", [{ stationId: ps5, mode: "hack", players: 1, customerId: null }], owner)).result.ok, false);
  const ok = await call("startSessionAction", [{ stationId: ps5, mode: "fixed", players: 2, customerId: null, minutes: 60 }], owner);
  assert.equal(ok.result.ok, true);
  sessionId = ok.result.data;
  const dup = await call("startSessionAction", [{ stationId: ps5, mode: "open", players: 1, customerId: null }], owner);
  assert.match(dup.result.error, /already in use/);
  assert.equal(q("SELECT rate_json AS r FROM sessions WHERE id = ?", sessionId).length, 1);
  assert.match((await (await get("/", owner)).text()), /Ending soon|Running/);
});

await step("signed-out callers can't run actions", async () => {
  const r = await call("pauseAction", [sessionId], "");
  assert.notEqual(r.result.ok, true);
  assert.equal(q("SELECT paused_at AS p FROM sessions WHERE id = ?", sessionId)[0].p, null);
});

await step("pause, resume, add item, stop, preview the bill", async () => {
  assert.equal((await call("pauseAction", [sessionId], owner)).result.ok, true);
  assert.notEqual(q("SELECT paused_at AS p FROM sessions WHERE id = ?", sessionId)[0].p, null);
  assert.equal((await call("resumeAction", [sessionId], owner)).result.ok, true);
  assert.equal((await call("addItemAction", [sessionId, "Coke", 2, "40"], owner)).result.ok, true);
  assert.equal((await call("addItemAction", [sessionId, "Coke", 0, "40"], owner)).result.ok, false);
  assert.equal((await call("addItemAction", [sessionId, "<img src=x onerror=alert(1)>", 1, "10"], owner)).result.ok, true);
  assert.equal((await call("stopAction", [sessionId], owner)).result.ok, true);
  const d = await call("getDraftAction", [sessionId], owner);
  assert.equal(d.result.ok, true);
  assert.equal(d.result.data.lines[0].kind, "session");
  assert.equal(d.result.data.lines.length, 3);
});

let billId;
await step("billing: wrong total refused, correct total paid, second payment refused, invoice renders escaped", async () => {
  const d = (await call("getDraftAction", [sessionId], owner)).result.data;
  const total = d.lines.reduce((a, l) => a + l.qty * l.unitPaise, 0);
  const rupees = (p) => (p / 100).toFixed(2);
  const pay = (amount) => call("finalizeBillAction", [{ sessionId, discountType: "none", discountValue: "", reason: "", payments: [{ method: "cash", rupees: amount }] }], owner);
  assert.match((await pay(rupees(total - 1))).result.error, /add up/);
  const ok = await pay(rupees(total));
  assert.equal(ok.result.ok, true);
  billId = ok.result.data.billId;
  assert.equal(ok.result.data.invoiceNo, 1);
  assert.match((await pay(rupees(total))).result.error, /already billed/);
  assert.equal(q("SELECT count(*) AS n FROM bills")[0].n, 1);
  const html = await (await get(`/bills/${billId}`, owner)).text();
  assert.ok(html.includes("INV-000001") && html.includes("Paid by"));
  assert.ok(!html.includes("<img src=x onerror"), "item names must be escaped");
  assert.ok((await (await get("/bills", owner)).text()).includes("INV-000001"));
  // the GST breakup was recorded because setup switched GST on
  assert.ok(q("SELECT tax_paise AS t FROM bills WHERE id = ?", billId)[0].t > 0);
});

let staff = "";
await step("staff: created by the owner, can run the floor, cannot reach owner-only things", async () => {
  await form("createStaffAction", { name: "Counter", username: "counter", pin: "1234" }, owner);
  assert.equal(q("SELECT role FROM user WHERE username = 'counter'")[0].role, "staff");
  const login = await call("loginAction", ["counter", "1234"]);
  assert.equal(login.result.ok, true);
  staff = login.cookie;
  assert.equal((await get("/", staff)).status, 200);
  assert.equal((await get("/settings", staff)).status, 307); // bounced to the floor
  assert.equal((await call("voidBillAction", [billId, "nope"], staff)).result.error, "Only the owner can void a bill");
  await form("saveCafeAction", { cafeName: "Level 9 Gaming Lounge", address: "Hijacked", upiId: "evil@bank", gstPct: "18", leadMin: "10", maxDiscount: "10" }, staff);
  assert.notEqual(q("SELECT value FROM settings WHERE key='cafe.address'")[0].value, "Hijacked");
  assert.equal(q("SELECT count(*) AS n FROM settings WHERE key='cafe.upiId' AND value='evil@bank'")[0].n, 0);
  await form("createStaffAction", { name: "Evil", username: "evil", pin: "9999" }, staff);
  assert.equal(q("SELECT count(*) AS n FROM user WHERE username = 'evil'")[0].n, 0);
  const s = await call("startSessionAction", [{ stationId: station("Pool 1"), mode: "open", players: 1, customerId: null }], staff);
  assert.equal(s.result.ok, true);
});

await step("staff discount cap is enforced on the server", async () => {
  const id = q("SELECT id FROM sessions WHERE billed = 0")[0].id;
  await call("stopAction", [id], staff);
  const pay = (role, type, value) => call("finalizeBillAction", [{ sessionId: id, discountType: type, discountValue: value, reason: "friend", payments: [{ method: "cash", rupees: "1.00" }] }], role);
  const r = await pay(staff, "percent", "50");
  assert.match(r.result.error, /at most 10%/);
});

await step("owner changes settings; a bad UPI ID rejects the whole save; the lounge name can be changed", async () => {
  const setting = (k) => q("SELECT value FROM settings WHERE key = ?", k)[0]?.value;
  const base = { address: "Lohegaon, Pune", gst: "on", gstPct: "18", leadMin: "5", maxDiscount: "10", upiId: "level9@okhdfc" };
  await form("saveCafeAction", { cafeName: "Renamed Lounge", ...base }, owner);
  assert.equal(setting("cafe.address"), "Lohegaon, Pune");
  assert.equal(setting("cafe.upiId"), "level9@okhdfc");
  assert.equal(setting("cafe.name"), "Renamed Lounge", "the owner can rename the lounge");
  assert.ok((await (await get("/", owner)).text()).includes("Renamed Lounge"));
  await form("saveCafeAction", { cafeName: "", ...base, address: "Blank name" }, owner);
  assert.equal(setting("cafe.address"), "Lohegaon, Pune", "an empty lounge name rejects the whole save");
  await form("saveCafeAction", { cafeName: "Level 9 Gaming Lounge", ...base, address: "Changed", upiId: "not valid" }, owner);
  assert.equal(setting("cafe.address"), "Lohegaon, Pune", "bad UPI ID must reject the whole save");
  await form("saveCafeAction", { cafeName: "Level 9 Gaming Lounge", ...base }, owner);
  assert.equal(setting("cafe.name"), "Level 9 Gaming Lounge");
  assert.equal((await get("/brand/logo-hero.png")).status, 200, "built-in logo is served");
});

await step("logo: owner uploads a real image, junk and staff are refused, reset goes back to the Level 9 logo or to none", async () => {
  const setting = () => q("SELECT value FROM settings WHERE key = 'cafe.logo'")[0]?.value ?? "builtin:level9";
  const png = new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 1, 2, 3, 4])], "my logo.png", { type: "image/png" });
  const junk = new File([new TextEncoder().encode("<svg onload=alert(1)></svg>")], "logo.png", { type: "image/png" });
  assert.ok(byName.has("uploadLogoAction") && byName.has("resetLogoAction"));

  await form("uploadLogoAction", { logo: png }, staff);
  assert.equal(setting(), "builtin:level9", "staff cannot change the logo");
  await form("uploadLogoAction", { logo: junk }, owner);
  assert.equal(setting(), "builtin:level9", "a file that is not a PNG, JPG or WebP is refused whatever it is called");
  await form("uploadLogoAction", { logo: png }, owner);
  assert.match(setting(), /^logo-[0-9a-f]{16}\.png$/);
  const served = await get("/api/brand/logo");
  assert.equal(served.status, 200, "the logo is public, the sign-in page needs it");
  assert.equal(served.headers.get("content-type"), "image/png");
  assert.equal(served.headers.get("x-content-type-options"), "nosniff");
  assert.ok((await (await get("/", owner)).text()).includes("/api/brand/logo?v=logo-"), "the sidebar uses the uploaded logo");
  assert.ok((await (await get("/login")).text()).includes("/api/brand/logo?v=logo-"), "so does the sign-in page");

  await form("resetLogoAction", { to: "none" }, owner);
  assert.equal(setting(), "");
  assert.equal((await get("/api/brand/logo")).status, 404);
  assert.equal(fs.readdirSync(path.join(DATA, "uploads")).length, 0, "the old upload file is deleted");
  await form("resetLogoAction", { to: "builtin" }, owner);
  assert.equal(setting(), "builtin:level9");
  assert.equal((await get("/api/brand/logo")).status, 200);
});

await step("theme cookie sets data-theme on the first paint; no cookie follows the system", async () => {
  const html = async (cookie) => (await (await get("/", cookie)).text()).match(/<html[^>]*>/)[0];
  assert.doesNotMatch(await html(owner), /data-theme/);
  assert.match(await html(`${owner}; theme=dark`), /data-theme="dark"/);
  assert.match(await html(`${owner}; theme=light`), /data-theme="light"/);
  assert.doesNotMatch(await html(`${owner}; theme=evil"onload="x`), /data-theme/, "unknown theme values are ignored");
});

await step("main colour: cookie recolours the first paint, junk falls back to teal, the action saves a cookie; sidebar cookie", async () => {
  const tag = async (cookie) => (await (await get("/", cookie)).text()).match(/<html[^>]*>/)[0];
  assert.match(await tag(owner), /--color-brand:#3dbda7/);
  assert.match(await tag(`${owner}; accent=%23d4121c`), /--color-brand:#d4121c;--color-on-brand:#ffffff/);
  assert.match(await tag(`${owner}; accent=%23F59E0B`), /--color-brand:#f59e0b;--color-on-brand:#06100e/, "hex is lowercased and gets dark text");
  assert.match(await tag(`${owner}; accent=red`), /--color-brand:#3dbda7/);
  assert.doesNotMatch(await tag(`${owner}; accent=%22onload%3D%22x`), /onload/, "a hostile cookie never reaches the markup");
  const saved = await call("setAccentAction", ["#8b5cf6"], owner);
  assert.match(saved.cookie, /accent=%238b5cf6/);
  assert.match(await tag(saved.cookie), /--color-brand:#8b5cf6/);
  const bad = await call("setAccentAction", ["javascript:alert(1)"], saved.cookie);
  assert.doesNotMatch(await tag(bad.cookie), /javascript/);
  const body = async (cookie) => (await get("/", cookie)).text();
  assert.doesNotMatch(await body(owner), /data-collapsed="true"/);
  assert.match(await body(`${owner}; sidebar=collapsed`), /data-collapsed="true"/);
  assert.ok((await body(owner)).includes("Today"), "floor shows the Today card");
});

await step("menu and stock: owner builds a menu, staff restock but cannot edit, tab item and counter sale move stock, void puts it back", async () => {
  await form("saveCategoryAction", { name: "Drinks" }, owner);
  const cat = q("SELECT id FROM menu_categories WHERE name = 'Drinks'")[0].id;
  await form("saveItemAction", { categoryId: cat, name: "Coke", price: "40" }, owner);
  await form("saveItemAction", { categoryId: cat, name: "Hidden", price: "10" }, staff);
  assert.equal(q("SELECT count(*) AS n FROM menu_items WHERE name = 'Hidden'")[0].n, 0, "staff cannot add menu items");
  await form("saveCategoryAction", { name: "Staff cat" }, staff);
  assert.equal(q("SELECT count(*) AS n FROM menu_categories WHERE name = 'Staff cat'")[0].n, 0, "staff cannot add categories");
  const coke = q("SELECT id, track_stock AS t FROM menu_items WHERE name = 'Coke'")[0];
  assert.equal(coke.t, 1, "every menu item is counted in stock automatically");
  assert.ok((await (await get("/menu", owner)).text()).includes("Coke"), "and it is on the stock list straight away");
  const onHand = () => q("SELECT COALESCE(SUM(delta), 0) AS n FROM stock_moves WHERE item_id = ?", coke.id)[0].n;

  await form("stockAction", { id: coke.id, kind: "restock", qty: "10", note: "delivery" }, staff);
  assert.equal(onHand(), 10, "staff can restock");
  await form("stockAction", { id: coke.id, kind: "adjust", qty: "99" }, staff);
  assert.equal(onHand(), 10, "staff cannot overwrite the count");
  await form("stockAction", { id: coke.id, kind: "adjust", qty: "12" }, owner);
  assert.equal(onHand(), 12, "the owner can take stock");
  await form("stockAction", { id: coke.id, kind: "wastage", qty: "1", note: "spilt" }, staff);
  assert.equal(onHand(), 11);

  for (const p of ["/menu", "/menu?tab=menu"]) assert.equal((await get(p, owner)).status, 200, p);
  assert.equal((await get("/menu", staff)).status, 200);
  assert.ok(!(await (await get("/menu?tab=menu", staff)).text()).includes("Add category"), "staff never see the menu editor");
  assert.ok((await (await get("/", owner)).text()).includes("Counter sale"));

  // on a tab: nothing leaves stock until the bill is paid
  const pc = station("PC 1");
  const started = await call("startSessionAction", [{ stationId: pc, mode: "open", players: 1, customerId: null }], owner);
  assert.equal(started.result.ok, true);
  const sid = started.result.data;
  assert.equal((await call("addMenuItemAction", [sid, coke.id, 2], owner)).result.ok, true);
  assert.equal((await call("addMenuItemAction", [sid, coke.id, 0], owner)).result.ok, false);
  assert.equal(onHand(), 11);
  await call("stopAction", [sid], owner);
  const d = (await call("getDraftAction", [sid], owner)).result.data;
  assert.equal(d.lines.find((l) => l.name === "Coke").taxPct, 18, "items use the lounge GST rate");
  const total = d.lines.reduce((a, l) => a + l.qty * l.unitPaise, 0);
  const paid = await call("finalizeBillAction", [{ sessionId: sid, discountType: "none", discountValue: "", reason: "", payments: [{ method: "cash", rupees: (total / 100).toFixed(2) }] }], owner);
  assert.equal(paid.result.ok, true);
  assert.equal(onHand(), 9, "two Cokes left stock when the bill was paid");

  // counter sale
  const lines = [{ itemId: coke.id, qty: 3 }];
  const sale = (rupees, who = owner) => call("counterSaleAction", [{ lines, discountType: "none", discountValue: "", reason: "", payments: [{ method: "upi", rupees }] }], who);
  assert.match((await sale("119.00")).result.error, /add up/);
  assert.equal(onHand(), 9, "a refused payment leaves stock alone");
  const ok = await sale("120.00", staff);
  assert.equal(ok.result.ok, true);
  assert.equal(onHand(), 6);
  assert.equal(q("SELECT session_id AS s FROM bills WHERE id = ?", ok.result.data.billId)[0].s, null, "a counter sale has no session");
  assert.ok((await (await get("/bills", owner)).text()).includes("Counter sale"));
  assert.ok((await (await get(`/bills/${ok.result.data.billId}`, owner)).text()).includes("Coke"));
  assert.equal((await call("counterSaleAction", [{ lines: [], discountType: "none", discountValue: "", reason: "", payments: [] }], owner)).result.ok, false);
  assert.notEqual((await call("counterSaleAction", [{ lines, discountType: "none", discountValue: "", reason: "", payments: [{ method: "upi", rupees: "120.00" }] }], "")).result.ok, true, "signed-out callers cannot sell");

  // void puts the stock back; deleting an item removes it from the menu and stock but not from old bills
  assert.equal((await call("voidBillAction", [ok.result.data.billId, "test"], owner)).result.ok, true);
  assert.equal(onHand(), 9);
  await form("deleteItemAction", { id: coke.id }, staff);
  assert.equal(q("SELECT active FROM menu_items WHERE id = ?", coke.id)[0].active, 1, "staff cannot delete items");
  await form("deleteItemAction", { id: coke.id }, owner);
  assert.equal((await sale("120.00")).result.ok, false, "deleted items cannot be sold");
  assert.ok(!(await (await get("/menu", owner)).text()).includes("Coke"), "a deleted item leaves the stock list");
  assert.ok(q("SELECT count(*) AS n FROM bill_lines WHERE item_id = ?", coke.id)[0].n >= 2, "history keeps the item");

  // deleting a category takes its items with it
  await form("saveCategoryAction", { name: "Temp" }, owner);
  const temp = q("SELECT id FROM menu_categories WHERE name = 'Temp'")[0].id;
  await form("saveItemAction", { categoryId: temp, name: "Gum", price: "5" }, owner);
  await form("deleteCategoryAction", { id: temp }, staff);
  assert.equal(q("SELECT active FROM menu_categories WHERE id = ?", temp)[0].active, 1, "staff cannot delete categories");
  await form("deleteCategoryAction", { id: temp }, owner);
  assert.deepEqual(q("SELECT active FROM menu_categories WHERE id = ?", temp).map((r) => r.active).concat(q("SELECT active FROM menu_items WHERE name = 'Gum'").map((r) => r.active)), [0, 0]);
});

await step("bills: payment column, search by invoice/station/counter, filter by method, status and date", async () => {
  const page = async (qs) => (await (await get(`/bills${qs}`, owner)).text());
  const all_ = await page("");
  assert.ok(all_.includes("Paid by"), "payment mode column");
  assert.ok(all_.includes("Cash") && all_.includes("UPI"), "both payment modes show up");
  assert.ok((await page("?q=counter")).includes("Counter sale") && !(await page("?q=counter")).includes("PC 1"), "search finds counter sales only");
  assert.ok((await page("?q=PS5%201")).includes("INV-000001"), "search by station");
  assert.ok((await page("?q=1")).includes("INV-000001"), "search by invoice number");
  assert.ok(!(await page("?method=card")).includes("INV-0000"), "no card bills, nothing listed");
  assert.ok((await page("?method=card")).includes("No bills match"), "and it says so");
  assert.ok((await page("?method=upi")).includes("Counter sale"), "UPI filter finds the counter sale");
  assert.ok((await page("?status=void")).includes("Void") && !(await page("?status=void")).includes("Paid</span>"), "void filter");
  const today = new Date().toLocaleDateString("en-CA");
  assert.ok((await page(`?from=${today}&to=${today}`)).includes("INV-0000"), "today is inside today");
  assert.ok((await page("?from=2020-01-01&to=2020-01-02")).includes("No bills match"), "an old date range is empty");
  assert.ok((await page("?q=%25_%27%22%3Cb%3E")).includes("No bills match"), "odd characters in the search are harmless");
});

await step("customers: staff and owner can add and edit, search works, spend counts paid bills, bad input is refused", async () => {
  await form("addCustomerAction", { name: "Quincy Vance", phone: "98765 43210", consent: "on" }, staff);
  const id = q("SELECT id FROM customers WHERE name = 'Quincy Vance'")[0].id;
  assert.equal(q("SELECT phone FROM customers WHERE id = ?", id)[0].phone, "919876543210");
  await form("addCustomerAction", { name: "No Phone", phone: "", consent: "on" }, owner);
  assert.equal(q("SELECT count(*) AS n FROM customers WHERE name = 'No Phone'")[0].n, 0, "consent needs a phone");
  await form("updateCustomerAction", { id, name: "Quincy V", phone: "98765 43210", notes: "likes pool" }, owner);
  assert.deepEqual(q("SELECT name, notes, whatsapp_consent AS c FROM customers WHERE id = ?", id)[0], { name: "Quincy V", notes: "likes pool", c: 0 });
  const list = async (qs = "") => (await (await get(`/customers${qs}`, staff)).text());
  assert.ok((await list()).includes("Quincy V") && (await list()).includes("+91 98765 43210"));
  assert.ok((await list("?q=98765")).includes("Quincy V"), "phone search finds her");
  const none = await list("?q=zzz");
  assert.ok(!none.includes("Quincy V"), "a search for nobody finds nobody: " + none.slice(Math.max(0, none.indexOf("Quincy V") - 150), none.indexOf("Quincy V") + 60));
  assert.equal((await get(`/customers/${id}`, staff)).status, 200);
  assert.equal((await get("/customers/99999", owner)).status, 404);
  assert.equal((await get("/customers", "")).status, 307, "signed-out visitors are sent to sign in");

  const s = await call("startSessionAction", [{ stationId: station("Sim 1"), mode: "open", players: 1, customerId: id }], owner);
  await call("stopAction", [s.result.data], owner);
  const total = (await call("getDraftAction", [s.result.data], owner)).result.data.lines.reduce((a, l) => a + l.qty * l.unitPaise, 0);
  await call("finalizeBillAction", [{ sessionId: s.result.data, discountType: "none", discountValue: "", reason: "", payments: [{ method: "upi", rupees: (total / 100).toFixed(2) }] }], owner);
  const page = await (await get(`/customers/${id}`, owner)).text();
  assert.ok(page.includes("INV-0000"), "the bill shows in the customer history");
  assert.ok((await (await get(`/bills?q=Quincy`, owner)).text()).includes("Quincy V"), "and bills can be searched by customer");
});

await step("zones, stations and rates: add a rate window and a package, duplicates refused", async () => {
  const zone = q("SELECT id FROM zones WHERE kind = 'ps5'")[0].id;
  const days = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [`d${d}`, "on"]));
  await form("saveRateAction", { zoneId: zone, name: "Happy hour", hourly: "100", extra: "", increment: "1", min: "15", grace: "0", from: "14:00", to: "17:00", priority: "5", ...days }, owner);
  assert.equal(q("SELECT count(*) AS n FROM rates WHERE name = 'Happy hour'")[0].n, 1);
  await form("saveRateAction", { zoneId: zone, name: "Broken", hourly: "-5", increment: "1", min: "15", grace: "0", from: "14:00", to: "17:00", priority: "5", ...days }, owner);
  assert.equal(q("SELECT count(*) AS n FROM rates WHERE name = 'Broken'")[0].n, 0);
  await form("savePackageAction", { zoneId: zone, name: "Night 3h", minutes: "180", price: "350" }, owner);
  assert.equal(q("SELECT price_paise AS p FROM packages")[0].p, 35000);
  await form("createStationAction", { zoneId: zone, name: "PS5 1" }, owner);
  assert.equal(q("SELECT count(*) AS n FROM stations WHERE name = 'PS5 1' AND active = 1")[0].n, 1);
  await form("createStationAction", { zoneId: zone, name: "PS5 2" }, owner);
  assert.equal(q("SELECT count(*) AS n FROM stations WHERE name = 'PS5 2'")[0].n, 1);
});

await step("owner resets a PIN: old PIN stops working, new one works", async () => {
  const id = q("SELECT id FROM user WHERE username = 'counter'")[0].id;
  await form("resetPinAction", { id, pin: "5566" }, owner);
  assert.equal((await call("loginAction", ["counter", "1234"])).result.ok, false);
  assert.equal((await call("loginAction", ["counter", "5566"])).result.ok, true);
  assert.equal((await get("/", staff)).status, 307, "old session is signed out after a PIN reset");
});

await step("owner actions are written to the audit log, and the launcher keeps a server log", async () => {
  const actions = new Set(q("SELECT action FROM audit_log").map((r) => r.action));
  for (const a of ["settings.cafe", "rate.save", "package.save", "station.create", "staff.create", "staff.pin_reset", "session.stop"]) {
    assert.ok(actions.has(a), `audit log is missing ${a}`);
  }
  assert.ok(fs.existsSync(path.join(DATA, "server.log")), "data/server.log should exist (start.bat writes it)");
});

console.log(`\n${passed} smoke steps passed`);
