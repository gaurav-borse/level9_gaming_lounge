import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { freshDb, station, MIN, T0 } from "./helpers.ts";
import { all, closeDb, get, getDb, run } from "../lib/db/index.ts";
import { MIGRATIONS } from "../lib/db/migrations.ts";
import {
  getMenuItem, listMenu, listStock, lowStockCount, recordStock, saveCategory, saveItem, setItemActive, stockHistory,
} from "../lib/db/menu.ts";
import { addMenuItem, getSession, listItems, startSession, stopSession } from "../lib/db/sessions.ts";
import { buildDraft, counterLines, finalizeBill, finalizeCounterSale, getBill, voidBill } from "../lib/db/bills.ts";
import { setSettings } from "../lib/db/settings.ts";
import { sortByStockStatus, stockStatus } from "../lib/stock.ts";
import { computeBill } from "../lib/engine/bill.ts";

beforeEach(freshDb);

const cat = (name = "Drinks") => saveCategory(null, name, true, "u1");
const item = (categoryId: number, over: Partial<Parameters<typeof saveItem>[1]> = {}) =>
  saveItem(null, { categoryId, name: "Coke", pricePaise: 4000, taxPct: null, trackStock: true, lowAt: 5, ...over }, "u1");
const onHand = (id: number) => getMenuItem(id)!.onHand;

test("stockStatus: untracked, ok, low at the threshold, out at zero or below", () => {
  assert.equal(stockStatus(false, null, null), "untracked");
  assert.equal(stockStatus(true, 10, 5), "ok");
  assert.equal(stockStatus(true, 5, 5), "low");
  assert.equal(stockStatus(true, 3, null), "ok");
  assert.equal(stockStatus(true, 0, 5), "out");
  assert.equal(stockStatus(true, -2, 5), "out");
});

test("a fresh database has the menu tables and an upgrade keeps data and leaves a safety copy", () => {
  assert.ok(get("SELECT 1 AS x FROM sqlite_master WHERE name = 'stock_moves'"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lounge-up-"));
  const file = path.join(dir, "lounge.db");
  try {
    const old = new DatabaseSync(file);
    old.exec(MIGRATIONS[0]);
    old.exec("PRAGMA user_version = 1");
    old.prepare("INSERT INTO settings (key, value) VALUES ('cafe.name', 'Before')").run();
    old.close();

    process.env.LOUNGE_DB = file;
    closeDb();
    getDb();
    assert.equal((get<{ user_version: number }>("PRAGMA user_version"))?.user_version, MIGRATIONS.length);
    assert.equal(get<{ value: string }>("SELECT value FROM settings WHERE key = 'cafe.name'")?.value, "Before");
    const copy = new DatabaseSync(path.join(dir, "backups", "lounge-before-v2.db"), { readOnly: true });
    assert.equal((copy.prepare("SELECT value FROM settings WHERE key = 'cafe.name'").get() as { value: string }).value, "Before");
    assert.equal((copy.prepare("PRAGMA user_version").get() as { user_version: number }).user_version, 1, "the copy is the old version");
    copy.close();
  } finally {
    closeDb();
    process.env.LOUNGE_DB = ":memory:";
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("categories and items: validation, hiding, and hidden items leave the sale list but keep history", () => {
  const c = cat();
  assert.throws(() => saveCategory(null, "  ", true, "u1"), /required/);
  assert.throws(() => item(c, { name: "" }), /required/);
  assert.throws(() => item(c, { pricePaise: -1 }), /Price/);
  assert.throws(() => item(c, { taxPct: 101 }), /GST/);
  assert.throws(() => item(c, { lowAt: 1.5 }), /whole number/);
  assert.throws(() => item(9999), /category/);
  const id = item(c, { trackStock: false, lowAt: 7 });
  assert.equal(getMenuItem(id)!.lowAt, null, "low-stock level is dropped when stock is not tracked");
  assert.equal(getMenuItem(id)!.onHand, null);
  assert.equal(listMenu().length, 1);
  setItemActive(id, false, "u1");
  assert.equal(listMenu().length, 0);
  assert.equal(listMenu(true).length, 1);
  saveItem(id, { categoryId: c, name: "Pepsi", pricePaise: 3500, taxPct: 5, trackStock: false, lowAt: null }, "u1");
  assert.deepEqual([getMenuItem(id)!.name, getMenuItem(id)!.pricePaise, getMenuItem(id)!.taxPct], ["Pepsi", 3500, 5]);
  const hiddenCat = saveCategory(c, "Drinks", false, "u1");
  setItemActive(id, true, "u1");
  assert.equal(listMenu().length, 0, "items of a hidden category are not offered");
  assert.equal(hiddenCat, c);
});

test("recordStock: restock, wastage, stock-take, and the refusals", () => {
  const id = item(cat());
  assert.equal(onHand(id), 0);
  recordStock(id, "restock", 24, "u1", "delivery");
  recordStock(id, "wastage", 2, "u1", "dropped");
  assert.equal(onHand(id), 22);
  recordStock(id, "adjust", 20, "u1", "stock-take");
  assert.equal(onHand(id), 20);
  assert.deepEqual(stockHistory(id).map((m) => [m.reason, m.delta]), [["adjust", -2], ["wastage", -2], ["restock", 24]]);
  assert.throws(() => recordStock(id, "adjust", 20, "u1", ""), /already shows 20/);
  assert.throws(() => recordStock(id, "restock", 0, "u1", ""), /1 or more/);
  assert.throws(() => recordStock(id, "wastage", 1.5, "u1", ""), /whole number/);
  assert.throws(() => recordStock(id, "adjust", -1, "u1", ""), /zero or more/);
  const plain = item(cat("Snacks"), { name: "Chips", trackStock: false });
  assert.throws(() => recordStock(plain, "restock", 5, "u1", ""), /does not track stock/);
  assert.throws(() => recordStock(9999, "restock", 5, "u1", ""), /not found/);
  assert.ok(all("SELECT 1 FROM audit_log WHERE action = 'stock.restock'").length >= 1);
});

test("lowStockCount counts tracked items that are low or out, and listStock skips untracked and hidden ones", () => {
  const c = cat();
  const a = item(c, { name: "A", lowAt: 5 });
  const b = item(c, { name: "B", lowAt: 5 });
  item(c, { name: "C", trackStock: false });
  const hidden = item(c, { name: "D" });
  setItemActive(hidden, false, "u1");
  assert.equal(lowStockCount(), 2, "A and B start at zero stock");
  recordStock(a, "restock", 10, "u1", "");
  recordStock(b, "restock", 5, "u1", "");
  assert.equal(lowStockCount(), 1, "B is at its threshold, A is fine");
  assert.deepEqual(listStock().map((m) => m.name), ["A", "B"]);
});

test("menu item on a tab: snapshots the price, stock leaves once when paid, untracked items never touch stock", () => {
  const c = cat();
  const coke = item(c, { pricePaise: 4000 });
  const chips = item(c, { name: "Chips", pricePaise: 3000, trackStock: false });
  recordStock(coke, "restock", 10, "u1", "");
  const s = startSession({ stationId: station("ps5"), staffId: "u1", mode: "open", players: 1, now: T0 });
  addMenuItem(s, coke, 2, T0);
  addMenuItem(s, chips, 1, T0);
  saveItem(coke, { categoryId: c, name: "Coke", pricePaise: 9900, taxPct: null, trackStock: true, lowAt: 5 }, "u1");
  assert.deepEqual(listItems(s).map((i) => [i.name, i.unitPaise, i.itemId]), [["Coke", 4000, coke], ["Chips", 3000, chips]], "price is frozen when added");
  assert.equal(onHand(coke), 10, "nothing leaves stock while the tab is open");
  stopSession(s, T0 + 30 * MIN, "u1");
  const total = buildDraft(s, T0 + 30 * MIN).lines.reduce((a, l) => a + l.qty * l.unitPaise, 0);
  const bill = finalizeBill({ sessionId: s, staffId: "u1", role: "owner", discount: null, discountReason: "", payments: [{ method: "cash", amountPaise: total }], now: T0 + 31 * MIN });
  assert.equal(onHand(coke), 8);
  assert.deepEqual(all<{ delta: number; reason: string; bill_id: number }>("SELECT delta, reason, bill_id FROM stock_moves WHERE reason = 'sale'"), [{ delta: -2, reason: "sale", bill_id: bill.billId }]);
  assert.equal(get<{ n: number }>("SELECT COUNT(*) AS n FROM stock_moves WHERE item_id = ?", chips)?.n, 0);
  assert.throws(() => addMenuItem(s, coke, 1, T0), /already billed/);
});

test("addMenuItem refuses hidden items and bad quantities", () => {
  const c = cat();
  const id = item(c);
  const s = startSession({ stationId: station("pc"), staffId: "u1", mode: "open", players: 1, now: T0 });
  assert.throws(() => addMenuItem(s, id, 0, T0), /between 1 and 99/);
  assert.throws(() => addMenuItem(s, id, 100, T0), /between 1 and 99/);
  setItemActive(id, false, "u1");
  assert.throws(() => addMenuItem(s, id, 1, T0), /not on the menu/);
  assert.equal(getSession(s).billed, false);
});

test("GST: an item's own rate wins, blank follows the lounge rate, and GST off means no tax anywhere", () => {
  const c = cat();
  const food = item(c, { name: "Sandwich", pricePaise: 10500, taxPct: 5, trackStock: false });
  const soft = item(c, { name: "Soda", pricePaise: 11800, taxPct: null, trackStock: false });
  setSettings({ "gst.enabled": "1", "gst.pct": "18" });
  const lines = counterLines([{ itemId: food, qty: 1 }, { itemId: soft, qty: 1 }]);
  assert.deepEqual(lines.map((l) => l.taxPct), [5, 18]);
  assert.equal(computeBill(lines, null).taxPaise, 500 + 1800);
  setSettings({ "gst.enabled": "0" });
  assert.deepEqual(counterLines([{ itemId: food, qty: 1 }]).map((l) => l.taxPct), [0]);
});

test("counter sale: no session, sequential invoice numbers, merged lines, stock leaves once, bad payments change nothing", () => {
  const c = cat();
  const coke = item(c);
  recordStock(coke, "restock", 10, "u1", "");
  const pay = (amountPaise: number, over: Record<string, unknown> = {}) =>
    finalizeCounterSale({ lines: [{ itemId: coke, qty: 1 }, { itemId: coke, qty: 2 }], staffId: "u1", role: "owner", discount: null, discountReason: "", payments: [{ method: "upi", amountPaise }], now: T0, ...over });

  assert.throws(() => pay(11999), /add up/);
  assert.equal(onHand(coke), 10, "a refused payment leaves stock alone");
  assert.equal(get<{ n: number }>("SELECT COUNT(*) AS n FROM bills")?.n, 0);

  const first = pay(12000);
  assert.equal(first.invoiceNo, 1);
  assert.equal(onHand(coke), 7, "1 + 2 merged into 3");
  const b = getBill(first.billId)!;
  assert.equal(b.stationName, null);
  assert.deepEqual(b.lines.map((l) => [l.name, l.qty, l.unitPaise]), [["Coke", 3, 4000]]);
  assert.deepEqual(b.payments, [{ method: "upi", amountPaise: 12000 }]);
  assert.equal(pay(12000).invoiceNo, 2);

  assert.throws(() => finalizeCounterSale({ lines: [], staffId: "u1", role: "owner", discount: null, discountReason: "", payments: [], now: T0 }), /at least one item/);
  assert.throws(() => finalizeCounterSale({ lines: [{ itemId: coke, qty: 100 }], staffId: "u1", role: "owner", discount: null, discountReason: "", payments: [], now: T0 }), /between 1 and 99/);
  setItemActive(coke, false, "u1");
  assert.throws(() => pay(12000), /not on the menu/);
});

test("counter sale discounts: a reason is required and staff are capped, the owner is not", () => {
  const coke = item(cat());
  setSettings({ "staff.maxDiscountPct": "10" });
  const sale = (role: "owner" | "staff", value: number, reason: string, pay: number) =>
    finalizeCounterSale({ lines: [{ itemId: coke, qty: 1 }], staffId: "u1", role, discount: { type: "percent", value }, discountReason: reason, payments: [{ method: "cash", amountPaise: pay }], now: T0 });
  assert.throws(() => sale("owner", 10, "", 3600), /reason/);
  assert.throws(() => sale("staff", 50, "friend", 2000), /at most 10%/);
  assert.equal(sale("staff", 10, "regular", 3600).invoiceNo, 1);
  assert.equal(sale("owner", 50, "friend", 2000).invoiceNo, 2);
});

test("voiding a bill puts back exactly what it took out, once", () => {
  const coke = item(cat());
  recordStock(coke, "restock", 10, "u1", "");
  const sold = finalizeCounterSale({ lines: [{ itemId: coke, qty: 4 }], staffId: "u1", role: "owner", discount: null, discountReason: "", payments: [{ method: "cash", amountPaise: 16000 }], now: T0 });
  assert.equal(onHand(coke), 6);
  assert.throws(() => voidBill(sold.billId, "x", "u2", "staff", T0), /Only the owner/);
  assert.equal(onHand(coke), 6);
  voidBill(sold.billId, "wrong item", "u1", "owner", T0 + MIN);
  assert.equal(onHand(coke), 10);
  assert.throws(() => voidBill(sold.billId, "again", "u1", "owner", T0 + 2 * MIN), /already void/);
  assert.equal(onHand(coke), 10);
  assert.deepEqual(stockHistory(coke).map((m) => m.reason), ["void", "sale", "restock"]);
});

test("a bill with no menu items (free-text extras only) never touches stock", () => {
  const coke = item(cat());
  recordStock(coke, "restock", 3, "u1", "");
  const s = startSession({ stationId: station("pool"), staffId: "u1", mode: "open", players: 1, now: T0 });
  run("INSERT INTO session_items (session_id, name, qty, unit_paise, created_at) VALUES (?,?,?,?,?)", s, "Coke", 1, 4000, T0);
  stopSession(s, T0 + 20 * MIN, "u1");
  const total = buildDraft(s, T0 + 20 * MIN).lines.reduce((a, l) => a + l.qty * l.unitPaise, 0);
  finalizeBill({ sessionId: s, staffId: "u1", role: "owner", discount: null, discountReason: "", payments: [{ method: "cash", amountPaise: total }], now: T0 + 21 * MIN });
  assert.equal(onHand(coke), 3);
});

test("sortByStockStatus: out first, then low, then ok, keeping the original order inside a status", () => {
  const rows = [
    { n: "a", status: "ok" as const }, { n: "b", status: "low" as const }, { n: "c", status: "out" as const },
    { n: "d", status: "ok" as const }, { n: "e", status: "out" as const },
  ];
  assert.deepEqual(sortByStockStatus(rows).map((r) => r.n), ["c", "e", "b", "a", "d"]);
});
