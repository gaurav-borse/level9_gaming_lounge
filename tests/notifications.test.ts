import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshDb, station, MIN, T0 } from "./helpers.ts";
import { listBoard, startSession, stopSession } from "../lib/db/sessions.ts";
import { buildAlerts } from "../lib/notifications.ts";
import type { BookingAlert } from "../lib/notifications.ts";

beforeEach(freshDb);

const stations = () => listBoard().flatMap((z) => z.stations.filter((s) => s.session).map((s) => ({ id: s.id, name: s.name, session: s.session! })));

test("buildAlerts: time up, ending soon and awaiting payment come from the live clock, most urgent first", () => {
  startSession({ stationId: station("ps5"), staffId: "u1", plannedMinutes: 60, players: 1, now: T0 }); // 60 min plan
  startSession({ stationId: station("pc"), staffId: "u1", plannedMinutes: 30, players: 1, now: T0 });
  const pool = startSession({ stationId: station("pool"), staffId: "u1", plannedMinutes: 1, players: 1, now: T0 });
  stopSession(pool, T0 + 5 * MIN, "u1");

  const at = (min: number) => buildAlerts({ stations: stations(), stock: [], leadMin: 10, now: T0 + min * MIN });
  assert.deepEqual(at(1).map((a) => a.kind), ["payment"], "only the stopped session needs attention a minute in");
  assert.deepEqual(at(21).map((a) => [a.kind, a.detail]), [["ending", "9 minutes left"], ["payment", "Stopped, waiting for payment"]]);
  assert.deepEqual(at(31).map((a) => a.kind), ["timeup", "payment"], "30-minute plan is over");
  const late = at(65);
  assert.deepEqual(late.map((a) => a.kind), ["timeup", "timeup", "payment"]);
  assert.equal(late[0].detail, "Time is up · add time or stop");
});

test("buildAlerts: stock that is out or low, listed after time alerts; healthy stock is silent", () => {
  const stock = [
    { id: 1, name: "Coke", onHand: 24 },
    { id: 2, name: "Water", onHand: 5 },
    { id: 3, name: "Chips", onHand: 0 },
    { id: 4, name: "Gum", onHand: -2 },
    { id: 5, name: "Cake", onHand: 6 },
  ];
  const a = buildAlerts({ stations: [], stock, leadMin: 10, now: T0 });
  assert.deepEqual(a.map((x) => [x.title, x.kind, x.detail]), [
    ["Chips", "out", "Out of stock"], ["Gum", "out", "Out of stock"], ["Water", "low", "Only 5 left"],
  ]);
  assert.ok(a.every((x) => x.href === "/menu"));
  assert.deepEqual(buildAlerts({ stations: [], stock: [], leadMin: 10, now: T0 }), []);
});

test("buildAlerts: a station with a running timer and a low item together keep a stable, severity-sorted order", () => {
  startSession({ stationId: station("pc"), staffId: "u1", plannedMinutes: 15, players: 1, now: T0 });
  const a = buildAlerts({ stations: stations(), stock: [{ id: 9, name: "Water", onHand: 2 }, { id: 8, name: "Coke", onHand: 0 }], leadMin: 10, now: T0 + 20 * MIN });
  assert.deepEqual(a.map((x) => x.kind), ["timeup", "out", "low"]);
  assert.deepEqual(a.map((x) => x.id), ["s" + stations()[0].id, "m8", "m9"]);
});

test("buildAlerts: unseen amount changes and a backup copy that is behind are listed for the owner, after sessions that are out of time", () => {
  startSession({ stationId: station("pc"), staffId: "u1", plannedMinutes: 15, players: 1, now: T0 });
  const a = buildAlerts({
    stations: stations(), stock: [], leadMin: 10, now: T0 + 20 * MIN, backupProblem: "The USB drive is not plugged in.",
    adjusted: [{ billId: 7, invoiceNo: 12, by: "Rahul", wasPaise: 30000, totalPaise: 25000, reason: "ran late" }],
  });
  assert.deepEqual(a.map((x) => x.kind), ["timeup", "adjust", "backup"]);
  assert.equal(a[1].href, "/bills/7");
  assert.match(a[1].detail, /Rahul: ₹300 to ₹250 · ran late/);
  assert.equal(a[2].href, "/settings?tab=backups");
});

test("buildAlerts: a booking is a 'call to check' reminder from the lead time until called, then 'late' 15 minutes after its start", () => {
  const b: BookingAlert = { id: 7, name: "Asha Rao", phone: "919876543210", stationName: "PS5 1", startAt: T0 + 180 * MIN, endAt: T0 + 240 * MIN, calledAt: null };
  const at = (min: number, over: Partial<typeof b> = {}) => buildAlerts({ stations: [], stock: [], leadMin: 10, now: T0 + min * MIN, bookings: [{ ...b, ...over }], bookingRemindMin: 120 });
  assert.deepEqual(at(59), [], "more than two hours ahead: nothing yet");
  const soon = at(60);
  assert.deepEqual(soon.map((a) => [a.kind, a.title]), [["booking", "Booking at 6:00 pm, PS5 1"]]);
  assert.equal(soon[0].detail, "Asha Rao, +91 98765 43210. Call to check they are still coming.");
  assert.equal(soon[0].href, "/bookings?view=day&date=2026-10-07");
  assert.deepEqual(at(60, { calledAt: T0 }), [], "once called, the reminder is gone");
  assert.deepEqual(at(194).map((a) => a.kind), ["booking"], "a few minutes after the start is not late yet");
  const late = at(195);
  assert.deepEqual(late.map((a) => [a.kind, a.title]), [["late", "Asha Rao is late for the 6:00 pm booking"]]);
  assert.match(late[0].detail, /PS5 1 is being held\. Call \+91 98765 43210, or cancel the booking\./);
  assert.deepEqual(at(195, { calledAt: T0 }).map((a) => a.kind), ["late"], "called but still not here: still late");
  assert.deepEqual(at(240), [], "the slot is over: no more reminders");
});

test("buildAlerts: a late booking sorts above everything but a session that is out of time", () => {
  startSession({ stationId: station("pc"), staffId: "u1", plannedMinutes: 30, players: 1, now: T0 });
  const b = { id: 1, name: "Ravi", phone: "919876500000", stationName: "PS5 1", startAt: T0, endAt: T0 + 120 * MIN, calledAt: null };
  const a = buildAlerts({ stations: stations(), stock: [{ id: 1, name: "Chips", onHand: 0 }], leadMin: 10, now: T0 + 40 * MIN, bookings: [b] });
  assert.deepEqual(a.map((x) => x.kind), ["timeup", "late", "out"]);
});
