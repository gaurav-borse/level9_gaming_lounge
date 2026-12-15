import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshDb, station, MIN, T0 } from "./helpers.ts";
import { all, getDb } from "../lib/db/index.ts";
import { ALL, NONE, PERMS, PERM_IDS, canOf, canOpenSettings, cleanPerms, isPerm } from "../lib/access.ts";
import { allAccess, clearAccess, getAccess, setAccess } from "../lib/db/access.ts";
import { startSession, stopSession, cancelSession } from "../lib/db/sessions.ts";
import { finalizeBill, finalizeCounterSale, voidBill, buildDraft } from "../lib/db/bills.ts";
import { saveCategory, saveItem } from "../lib/db/menu.ts";
import { setSettings } from "../lib/db/settings.ts";

beforeEach(freshDb);

const person = (id: string, role = "staff") => getDb().prepare("INSERT INTO user (id, name, role) VALUES (?, ?, ?)").run(id, `Person ${id}`, role);

test("the list of permissions: unique, real, and nothing that opens Staff, Access, Backups or Clear data", () => {
  assert.equal(new Set(PERM_IDS).size, PERMS.length);
  assert.ok(PERM_IDS.every(isPerm));
  assert.ok(!isPerm("settings.staff") && !isPerm("settings.access") && !isPerm("settings.backups") && !isPerm("app.quit") && !isPerm(42) && !isPerm("__proto__"));
  assert.ok(!PERM_IDS.some((p) => /staff|access|backup|clear|quit/.test(p)), "owner-only things cannot be given");
});

test("cleanPerms keeps real permissions once each, in list order, and drops the rest", () => {
  assert.deepEqual(cleanPerms(["reports", "nonsense", "bills", "reports", "settings.staff"]), ["bills", "reports"]);
  assert.deepEqual(cleanPerms([]), []);
  const can = canOf(["bills"]);
  assert.deepEqual([can("bills"), can("reports")], [true, false]);
  assert.deepEqual([ALL("bills"), NONE("bills")], [true, false]);
});

test("a Settings link needs the owner or at least one Settings tab", () => {
  assert.equal(canOpenSettings(true, []), true);
  assert.equal(canOpenSettings(false, ["reports", "bills"]), false);
  assert.equal(canOpenSettings(false, ["reports", "settings.rates"]), true);
});

test("a new staff member has the floor only; grants are stored, replaced and listed", () => {
  person("s1");
  person("s2");
  assert.deepEqual(getAccess("s1"), [], "existing and new staff start with nothing beyond the floor");
  assert.equal(setAccess("s1", ["reports", "bills", "bogus", "settings.staff"], "boss", T0), "gave Bills, Reports");
  assert.deepEqual(getAccess("s1"), ["bills", "reports"]);
  assert.equal(setAccess("s1", ["bills", "stock"], "boss", T0), "gave Menu & stock; took away Reports");
  assert.deepEqual(getAccess("s1"), ["bills", "stock"]);
  assert.equal(setAccess("s1", ["bills", "stock"], "boss", T0), "", "no change, nothing to log");
  assert.deepEqual(getAccess("s2"), [], "one person's grants never reach another");
  assert.deepEqual([...allAccess()], [["s1", ["bills", "stock"]]]);
  assert.deepEqual(all<{ action: string; detail: string }>("SELECT action, detail FROM audit_log WHERE action = 'access.change' ORDER BY id").map((a) => a.detail), [
    "Person s1: gave Bills, Reports", "Person s1: gave Menu & stock; took away Reports",
  ]);
  setAccess("s1", [], "boss", T0);
  assert.deepEqual(getAccess("s1"), []);
});

test("the super admin cannot be edited, and an unknown person is refused", () => {
  person("boss", "owner");
  assert.throws(() => setAccess("boss", ["bills"], "boss"), /always has full access/);
  assert.throws(() => setAccess("nobody", ["bills"], "boss"), /Person not found/);
  assert.deepEqual(getAccess("boss"), []);
});

test("stale or injected rows in storage never open anything", () => {
  person("s1");
  getDb().prepare("INSERT INTO user_access (user_id, perm) VALUES ('s1', 'settings.staff'), ('s1', 'old.thing'), ('s1', 'reports')").run();
  assert.deepEqual(getAccess("s1"), ["reports"]);
  assert.deepEqual(allAccess().get("s1"), ["reports"]);
});

test("the tab permissions cover everything on the tab: no separate menu, stock-take, void or past-bill permissions remain", () => {
  for (const old of ["menu.edit", "stock.adjust", "bill.void", "bill.pastbill"]) assert.ok(!PERM_IDS.includes(old as never), `${old} is part of its page now`);
  person("s2");
  getDb().prepare("INSERT INTO user_access (user_id, perm) VALUES ('s2', 'menu.edit'), ('s2', 'bill.void'), ('s2', 'stock')").run();
  assert.deepEqual(getAccess("s2"), ["stock"], "leftover rows from before open nothing by themselves");
  assert.deepEqual(PERMS.filter((p) => p.group === "actions").map((p) => p.id), ["session.cancel", "discount.unlimited", "bill.raise"], "only floor powers that belong to no page stay separate");
});

test("removing a person takes their grants with them", () => {
  person("s1");
  setAccess("s1", ["bills", "reports"], "boss");
  clearAccess("s1");
  assert.deepEqual(getAccess("s1"), []);
  assert.equal(all("SELECT 1 FROM user_access").length, 0);
});

const stopped = (kind = "pool", over: Record<string, unknown> = {}) => {
  const id = startSession({ stationId: station(kind), staffId: "u1", plannedMinutes: 60, players: 1, now: T0, ...over });
  stopSession(id, T0 + 60 * MIN, "u1");
  return id;
};
const pay = (id: number, amountPaise: number, can: ReturnType<typeof canOf>, over: Record<string, unknown> = {}) =>
  finalizeBill({ sessionId: id, staffId: "u2", can, discount: null, discountReason: "", payments: [{ method: "cash", amountPaise }], now: T0 + 70 * MIN, ...over });

test("discount limit and taking more are separate permissions", () => {
  setSettings({ "staff.maxDiscountPct": "10" });
  const half = { discount: { type: "percent", value: 50 }, discountReason: "friend" };
  assert.throws(() => pay(stopped(), 7500, NONE, half), /at most 10%/);
  assert.throws(() => pay(stopped("pc"), 6500, canOf(["bill.raise"]), { discount: { type: "percent", value: 50 }, discountReason: "friend" }), /at most 10%/, "raising does not lift the cap");
  assert.ok(pay(stopped("sim"), 7500, canOf(["discount.unlimited"]), half).billId, "the cap permission lifts the cap");

  const id = stopped("ps5");
  const raise = { finalPaise: 16000, adjustReason: "extra" };
  assert.throws(() => pay(id, 16000, canOf(["discount.unlimited"]), raise), /Only the owner can raise/, "no cap permission is not a raise permission");
  assert.ok(pay(id, 16000, canOf(["bill.raise"]), raise).billId);
});

test("counter sales follow the same two permissions", () => {
  const cat = saveCategory(null, "Drinks", "u1");
  const coke = saveItem(null, { categoryId: cat, name: "Coke", pricePaise: 4000 }, "u1");
  const sale = (can: ReturnType<typeof canOf>, over: Record<string, unknown>) =>
    finalizeCounterSale({ lines: [{ itemId: coke, qty: 1 }], staffId: "u2", can, discount: null, discountReason: "", payments: [{ method: "cash", amountPaise: 4000 }], now: T0, ...over });
  setSettings({ "staff.maxDiscountPct": "10" });
  assert.throws(() => sale(NONE, { discount: { type: "percent", value: 50 }, discountReason: "x", payments: [{ method: "cash", amountPaise: 2000 }] }), /at most 10%/);
  assert.ok(sale(canOf(["discount.unlimited"]), { discount: { type: "percent", value: 50 }, discountReason: "x", payments: [{ method: "cash", amountPaise: 2000 }] }).billId);
  assert.throws(() => sale(ALL, { finalPaise: 5000, adjustReason: "x", payments: [{ method: "cash", amountPaise: 5000 }] }), /counter sale can only be lowered/, "even with every permission a counter sale cannot be raised");
});

test("voiding a bill and cancelling a session each need their own permission", () => {
  const id = stopped();
  const total = buildDraft(id, T0 + 60 * MIN).lines.reduce((a, l) => a + l.qty * l.unitPaise, 0);
  const { billId } = pay(id, total, NONE);
  assert.throws(() => voidBill(billId, "oops", "u2", NONE, T0), /access/);
  assert.throws(() => voidBill(billId, "oops", "u2", canOf(["session.cancel", "stock"]), T0), /access/, "other permissions do not help");
  voidBill(billId, "oops", "u2", canOf(["bills"]), T0); // the Bills page gives everything on it, voiding included

  const live = startSession({ stationId: station("pc"), staffId: "u1", plannedMinutes: 30, players: 1, now: T0 });
  assert.throws(() => cancelSession(live, "mistake", "u2", NONE, T0), /Only the owner/);
  assert.throws(() => cancelSession(live, "mistake", "u2", canOf(["bills"]), T0), /Only the owner/);
  cancelSession(live, "mistake", "u2", canOf(["session.cancel"]), T0);
});
