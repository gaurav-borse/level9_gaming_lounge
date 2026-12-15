import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshDb, station, MIN, T0 } from "./helpers.ts";
import { get } from "../lib/db/index.ts";
import {
  activeBookings, bookingsBetween, cancelBooking, createBooking, customerBookings, findClash, getBooking, listBookings, markCalled, missedBookings, sessionAdvance, upcomingOnStation,
} from "../lib/db/bookings.ts";
import { buildDraft, finalizeBill, getBill } from "../lib/db/bills.ts";
import { cancelSession, startSession, stopSession } from "../lib/db/sessions.ts";
import { updateStation } from "../lib/db/catalog.ts";
import { blockSpan, dayKeyOf, dayWindow, monthGrid, slotTimes } from "../lib/booking-time.ts";
import { ALL } from "../lib/access.ts";
import { createCustomer, listCustomers, searchCustomers } from "../lib/db/customers.ts";

beforeEach(freshDb);

const H = 60 * MIN;
const book = (over: Partial<Parameters<typeof createBooking>[0]> = {}) =>
  createBooking({ stationId: station("ps5"), name: "Asha Rao", phone: "98765 43210", startAt: T0 + 2 * H, endAt: T0 + 4 * H, advancePaise: 0, advanceMethod: null, staffId: "u1", now: T0, ...over });

test("a booking is saved with a clean phone number and shows on its station", () => {
  const id = book();
  const b = getBooking(id);
  assert.equal(b.phone, "919876543210");
  assert.equal(b.status, "booked");
  assert.equal(b.stationName, "PS5 1");
  assert.equal(b.advancePaise, 0);
  assert.equal(b.advanceMethod, null);
  assert.ok(get("SELECT 1 AS x FROM audit_log WHERE action = 'booking.create'"));
});

test("a clash on the same station is refused, and the message says who has it", () => {
  book(); // 17:00 to 19:00
  assert.throws(() => book({ startAt: T0 + 2 * H, endAt: T0 + 4 * H }), /PS5 1 is already booked 5:00 pm to 7:00 pm on .* by Asha Rao/);
  assert.throws(() => book({ startAt: T0 + 3 * H, endAt: T0 + 5 * H }), /already booked/, "overlaps the end");
  assert.throws(() => book({ startAt: T0 + 1 * H, endAt: T0 + 3 * H }), /already booked/, "overlaps the start");
  assert.throws(() => book({ startAt: T0 + 2.5 * H, endAt: T0 + 3 * H }), /already booked/, "inside it");
  assert.throws(() => book({ startAt: T0 + 1 * H, endAt: T0 + 5 * H }), /already booked/, "around it");
  assert.equal(findClash(station("ps5"), T0 + 3 * H, T0 + 5 * H)?.name, "Asha Rao");
});

test("back-to-back slots and other stations are fine", () => {
  book();
  assert.ok(book({ startAt: T0 + 4 * H, endAt: T0 + 5 * H, name: "Ravi" }), "starts the minute the other ends");
  assert.ok(book({ startAt: T0 + 1 * H, endAt: T0 + 2 * H, name: "Mona" }), "ends the minute the other starts");
  assert.ok(book({ stationId: station("pc") }), "same time, different station");
});

test("a cancelled booking frees its slot, and cannot be cancelled twice", () => {
  const id = book();
  cancelBooking(id, "customer called", "u1", T0 + MIN);
  assert.equal(getBooking(id).status, "cancelled");
  assert.equal(getBooking(id).cancelReason, "customer called");
  assert.ok(book(), "the slot can be booked again");
  assert.throws(() => cancelBooking(id, "again", "u1", T0), /already cancelled/);
  assert.throws(() => cancelBooking(book({ startAt: T0 + 6 * H, endAt: T0 + 7 * H }), "  ", "u1", T0), /reason/);
});

test("what a booking must have: a real name, phone, time in the future, sensible length, station not under maintenance", () => {
  assert.throws(() => book({ name: "  " }), /Name is required/);
  assert.throws(() => book({ phone: "12" }), /phone number/);
  assert.throws(() => book({ startAt: T0 - H, endAt: T0 + H }), /already passed/);
  assert.throws(() => book({ startAt: T0 + H, endAt: T0 + H + 10 * MIN }), /15 minutes and 24 hours/);
  assert.throws(() => book({ startAt: T0 + H, endAt: T0 + 26 * H }), /15 minutes and 24 hours/);
  assert.throws(() => book({ stationId: 9999 }), /Station not found/);
  updateStation(station("pc"), "PC 1", true);
  assert.throws(() => book({ stationId: station("pc") }), /maintenance/);
});

test("an advance needs a way it was paid; none stores zero", () => {
  assert.throws(() => book({ advancePaise: 50000, advanceMethod: null }), /how the advance was paid/);
  assert.throws(() => book({ advancePaise: -5 }), /not valid/);
  const id = book({ advancePaise: 50000, advanceMethod: "upi" });
  assert.deepEqual([getBooking(id).advancePaise, getBooking(id).advanceMethod], [50000, "upi"]);
  const none = book({ stationId: station("pc"), advancePaise: 0, advanceMethod: "cash" });
  assert.equal(getBooking(none).advanceMethod, null, "a method with no amount is dropped");
});

test("markCalled notes the call once and clears nothing else", () => {
  const id = book();
  markCalled(id, "u1", T0 + MIN);
  assert.equal(getBooking(id).calledAt, T0 + MIN);
  markCalled(id, "u1", T0 + 5 * MIN);
  assert.equal(getBooking(id).calledAt, T0 + MIN, "the first call time stays");
  cancelBooking(id, "x", "u1", T0);
  assert.throws(() => markCalled(id, "u1", T0), /not active/);
});

test("bookingsBetween returns bookings touching the range, leaves out cancelled ones, soonest first", () => {
  const a = book({ startAt: T0 + 5 * H, endAt: T0 + 6 * H, name: "Late" });
  const b = book({ startAt: T0 + 1 * H, endAt: T0 + 2 * H, name: "Early" });
  const gone = book({ startAt: T0 + 3 * H, endAt: T0 + 4 * H, name: "Gone" });
  cancelBooking(gone, "no", "u1", T0);
  assert.deepEqual(bookingsBetween(T0, T0 + 24 * H).map((x) => x.id), [b, a]);
  assert.deepEqual(bookingsBetween(T0 + 2 * H, T0 + 5 * H).map((x) => x.id), [], "ends exactly where the range starts: not in it");
  assert.deepEqual(bookingsBetween(T0 + 90 * MIN, T0 + 100 * MIN).map((x) => x.id), [b], "a range inside a booking finds it");
  assert.deepEqual(bookingsBetween(T0, T0 + 24 * H, station("pc")).map((x) => x.id), []);
});

test("listBookings: upcoming is what is not over yet, past is the rest; search by name or phone; paging counts all", () => {
  const over = book({ startAt: T0 + 1 * H, endAt: T0 + 2 * H, name: "Over Ovi" });
  const live = book({ startAt: T0 + 3 * H, endAt: T0 + 5 * H, name: "Live Lata", phone: "91111 22222" });
  const cancelled = book({ startAt: T0 + 6 * H, endAt: T0 + 7 * H, name: "Cancel Chitra" });
  cancelBooking(cancelled, "no", "u1", T0);
  const now = T0 + 4 * H; // Over has ended, Live is on
  assert.deepEqual(listBookings({ when: "upcoming" }, 10, 0, now).rows.map((b) => b.id), [live]);
  assert.deepEqual(listBookings({ when: "past" }, 10, 0, now).rows.map((b) => b.id), [cancelled, over], "newest first, cancelled included");
  assert.deepEqual(listBookings({ when: "past", q: "ovi" }, 10, 0, now).rows.map((b) => b.id), [over]);
  assert.deepEqual(listBookings({ when: "upcoming", q: "1111" }, 10, 0, now).rows.map((b) => b.id), [live]);
  assert.equal(listBookings({ when: "past", q: "100%" }, 10, 0, now).total, 0, "wildcards are plain characters");
  assert.deepEqual(listBookings({ when: "past", stationId: station("pc") }, 10, 0, now).total, 0);
  const page = listBookings({ when: "past" }, 1, 1, now);
  assert.equal(page.total, 2);
  assert.deepEqual(page.rows.map((b) => b.id), [over]);
});

test("a session started for a booking links to it; the booking leaves the reminders and a cancelled session frees it again", () => {
  const id = book({ startAt: T0 + 10 * MIN, endAt: T0 + 70 * MIN });
  assert.deepEqual(activeBookings(T0, 6 * H).map((b) => b.id), [id]);
  assert.deepEqual(upcomingOnStation(station("ps5"), T0, 6 * H).map((b) => b.id), [id]);
  assert.deepEqual(upcomingOnStation(station("pc"), T0, 6 * H), []);

  assert.throws(() => startSession({ stationId: station("pc"), staffId: "u1", plannedMinutes: 60, players: 1, bookingId: id, now: T0 }), /different station/);
  assert.throws(() => startSession({ stationId: station("ps5"), staffId: "u1", plannedMinutes: 60, players: 1, bookingId: 999, now: T0 }), /not active/);
  const s = startSession({ stationId: station("ps5"), staffId: "u1", plannedMinutes: 60, players: 1, bookingId: id, now: T0 + 10 * MIN });
  assert.equal(getBooking(id).started, true);
  assert.deepEqual(activeBookings(T0, 6 * H), [], "no reminder for a booking that has started");
  assert.throws(() => cancelBooking(id, "x", "u1", T0), /session has started/);

  cancelSession(s, "wrong station", "u1", ALL, T0 + 12 * MIN);
  assert.equal(getBooking(id).started, false, "a cancelled session does not use up the booking");
  assert.deepEqual(activeBookings(T0, 6 * H).map((b) => b.id), [id]);
});

test("the advance comes off the bill when ticked: one payment row by the advance's method, the rest taken now, and the booking is done", () => {
  const id = book({ startAt: T0, endAt: T0 + H, advancePaise: 5000, advanceMethod: "upi" });
  const s = startSession({ stationId: station("ps5"), staffId: "u1", plannedMinutes: 60, players: 1, bookingId: id, now: T0 });
  stopSession(s, T0 + H, "u1");
  assert.deepEqual(sessionAdvance(s), { bookingId: id, name: "Asha Rao", paise: 5000, method: "upi" });
  const total = buildDraft(s, T0 + H).lines.reduce((a, l) => a + l.qty * l.unitPaise, 0);
  assert.equal(total, 15000);

  const input = { sessionId: s, staffId: "u1", can: ALL, discount: null, discountReason: "", now: T0 + H };
  assert.throws(() => finalizeBill({ ...input, useAdvance: true, payments: [{ method: "cash", amountPaise: 15000 }] }), /add up/, "the advance already covers part of it");
  const { billId } = finalizeBill({ ...input, useAdvance: true, payments: [{ method: "cash", amountPaise: 10000 }] });
  assert.deepEqual(getBill(billId)!.payments, [{ method: "upi", amountPaise: 5000 }, { method: "cash", amountPaise: 10000 }]);
  assert.equal(getBooking(id).status, "done");
});

test("an advance larger than the bill is capped at the bill; unticked leaves the bill exactly as before", () => {
  const big = book({ startAt: T0, endAt: T0 + H, advancePaise: 40000, advanceMethod: "cash" });
  const s = startSession({ stationId: station("ps5"), staffId: "u1", plannedMinutes: 60, players: 1, bookingId: big, now: T0 });
  stopSession(s, T0 + H, "u1");
  const input = { sessionId: s, staffId: "u1", can: ALL, discount: null, discountReason: "", now: T0 + H };
  const { billId } = finalizeBill({ ...input, useAdvance: true, payments: [] });
  assert.deepEqual(getBill(billId)!.payments, [{ method: "cash", amountPaise: 15000 }], "only the bill's worth of the advance is used");

  const small = book({ stationId: station("pc"), startAt: T0, endAt: T0 + H, advancePaise: 5000, advanceMethod: "upi" });
  const s2 = startSession({ stationId: station("pc"), staffId: "u1", plannedMinutes: 60, players: 1, bookingId: small, now: T0 });
  stopSession(s2, T0 + H, "u1");
  const total = buildDraft(s2, T0 + H).lines.reduce((a, l) => a + l.qty * l.unitPaise, 0);
  const bill = finalizeBill({ ...input, sessionId: s2, payments: [{ method: "cash", amountPaise: total }] });
  assert.deepEqual(getBill(bill.billId)!.payments, [{ method: "cash", amountPaise: total }], "not ticked: the advance is not touched");
  assert.equal(getBooking(small).status, "done", "paid either way, the booking is done");
  assert.equal(get<{ n: number }>("SELECT COUNT(*) AS n FROM payments WHERE method = 'upi'")?.n, 0);
});

test("slotTimes reads the form's date and clock times in local time, and a late end means after midnight", () => {
  const t = slotTimes("2026-12-11", "12:00", "15:00");
  assert.equal(t.startAt, new Date(2026, 11, 11, 12, 0).getTime());
  assert.equal(t.endAt, new Date(2026, 11, 11, 15, 0).getTime());
  const night = slotTimes("2026-12-11", "23:00", "01:00");
  assert.equal(night.endAt, new Date(2026, 11, 12, 1, 0).getTime());
  assert.equal(slotTimes("2026-12-31", "22:00", "00:30").endAt, new Date(2027, 0, 1, 0, 30).getTime());
  assert.throws(() => slotTimes("", "12:00", "13:00"), /date/);
  assert.throws(() => slotTimes("2026-02-31", "12:00", "13:00"), /date/);
  assert.throws(() => slotTimes("2026-12-11", "noon", "13:00"), /Start time/);
});

test("the day timeline shows 10 am to 2 am and widens for early or late bookings; blocks sit by the hour", () => {
  const day = new Date(2026, 11, 11).getTime();
  assert.deepEqual(dayWindow(day, []), { from: 10, to: 26 });
  assert.deepEqual(dayWindow(day, [{ startAt: day + 8.5 * H, endAt: day + 9 * H }]), { from: 8, to: 26 });
  assert.deepEqual(dayWindow(day, [{ startAt: day + 22 * H, endAt: day + 28.5 * H }]), { from: 10, to: 29 });
  assert.deepEqual(dayWindow(day, [{ startAt: day - 2 * H, endAt: day + 1 * H }]), { from: 0, to: 26 }, "started the evening before");
  const win = { from: 10, to: 26 };
  assert.deepEqual(blockSpan(day, win, { startAt: day + 10 * H, endAt: day + 18 * H }), { left: 0, width: 50 });
  assert.deepEqual(blockSpan(day, win, { startAt: day + 18 * H, endAt: day + 20 * H }), { left: 50, width: 12.5 });
  assert.equal(blockSpan(day, win, { startAt: day + 9 * H, endAt: day + 11 * H }).width, (1 / 16) * 100, "the part before 10 am is cut off");
});

test("the month grid is six Monday-first weeks that include the whole month", () => {
  const g = monthGrid(2026, 11); // December 2026 starts on a Tuesday
  assert.equal(g.length, 42);
  assert.equal(new Date(g[0].day).getDay(), 1, "starts on a Monday");
  assert.equal(dayKeyOf(g[0].day), "2026-11-30");
  assert.equal(g.filter((c) => c.inMonth).length, 31);
  assert.equal(dayKeyOf(g.filter((c) => c.inMonth)[30].day), "2026-12-31");
  assert.equal(dayKeyOf(new Date(2026, 11, 5).getTime()), "2026-12-05");
});

test("booking adds the person to Customers, so they can be found when the session starts", () => {
  const id = book({ name: "Yash Shete", phone: "97654 32109" });
  const c = getBooking(id).customerId;
  assert.ok(c, "the booking points at a customer");
  assert.equal(listCustomers().length, 1);
  assert.deepEqual(searchCustomers("Yash").map((x) => x.id), [c]);
  assert.deepEqual(searchCustomers("97654").map((x) => x.id), [c]);
  assert.match(String(get<{ detail: string }>("SELECT detail FROM audit_log WHERE action = 'booking.create'")?.detail), /added to Customers/);
});

test("a second booking with the same phone reuses the saved customer and keeps their saved name", () => {
  const first = book({ name: "Asha Rao" });
  const second = book({ name: "Asha R", phone: "+91 98765 43210", startAt: T0 + 5 * H, endAt: T0 + 6 * H });
  assert.equal(getBooking(second).customerId, getBooking(first).customerId);
  assert.equal(listCustomers().length, 1);
  assert.equal(listCustomers()[0].name, "Asha Rao");
  assert.equal(getBooking(second).name, "Asha R", "the booking keeps the name as it was given");
  const other = book({ name: "Ravi", phone: "91234 56789", startAt: T0 + 7 * H, endAt: T0 + 8 * H });
  assert.notEqual(getBooking(other).customerId, getBooking(first).customerId);
  assert.equal(listCustomers().length, 2);
  assert.equal(get<{ detail: string }>("SELECT detail FROM audit_log WHERE action = 'booking.create' ORDER BY id DESC LIMIT 1")?.detail.includes("added to Customers"), true);
  assert.equal(get<{ detail: string }>("SELECT detail FROM audit_log WHERE action = 'booking.create' AND detail LIKE 'Asha R,%'")?.detail.includes("added to Customers"), false, "known customer: not added again");
});

test("an existing customer with the same number is the one linked; cancelling keeps the customer", () => {
  const saved = createCustomer("Asha (regular)", "98765 43210");
  const id = book();
  assert.equal(getBooking(id).customerId, saved);
  cancelBooking(id, "changed plans", "u1", T0 + MIN);
  assert.equal(listCustomers().length, 1);
  assert.equal(customerBookings(saved).length, 0, "cancelled bookings are not listed on the profile");
});

test("starting a session for a booking uses the booker as the customer unless staff picked someone else", () => {
  const id = book({ startAt: T0 + 10 * MIN, endAt: T0 + 70 * MIN });
  const customer = getBooking(id).customerId as number;
  const s1 = startSession({ stationId: station("ps5"), staffId: "u1", plannedMinutes: 60, players: 1, bookingId: id, now: T0 + 10 * MIN });
  assert.equal(get<{ customer_id: number }>("SELECT customer_id FROM sessions WHERE id = ?", s1)?.customer_id, customer);
  const other = createCustomer("Someone else", "");
  const id2 = book({ startAt: T0 + 3 * H, endAt: T0 + 4 * H, name: "Ravi", phone: "91234 56789" });
  stopSession(s1, T0 + 20 * MIN, "u1");
  finalizeBill({ sessionId: s1, staffId: "u1", can: ALL, discount: null, discountReason: "", payments: [{ method: "cash", amountPaise: buildDraft(s1, T0 + 20 * MIN).lines.reduce((a, l) => a + l.qty * l.unitPaise, 0) }], now: T0 + 21 * MIN });
  const s2 = startSession({ stationId: station("ps5"), staffId: "u1", plannedMinutes: 60, players: 1, bookingId: id2, customerId: other, now: T0 + 3 * H });
  assert.equal(get<{ customer_id: number }>("SELECT customer_id FROM sessions WHERE id = ?", s2)?.customer_id, other);
  const walkIn = startSession({ stationId: station("pc"), staffId: "u1", plannedMinutes: 60, players: 1, now: T0 + 3 * H });
  assert.equal(get<{ customer_id: number | null }>("SELECT customer_id FROM sessions WHERE id = ?", walkIn)?.customer_id, null, "a walk-in stays without a customer");
});

test("missedBookings counts slots that ended with nobody coming, never ones that were used or cancelled", () => {
  const first = book({ startAt: T0 + 1 * H, endAt: T0 + 2 * H });
  const customer = getBooking(first).customerId as number;
  const used = book({ startAt: T0 + 3 * H, endAt: T0 + 4 * H });
  const cancelled = book({ startAt: T0 + 5 * H, endAt: T0 + 6 * H });
  book({ startAt: T0 + 20 * H, endAt: T0 + 21 * H }); // still to come
  startSession({ stationId: station("ps5"), staffId: "u1", plannedMinutes: 60, players: 1, bookingId: used, now: T0 + 3 * H });
  cancelBooking(cancelled, "called", "u1", T0 + 4 * H);
  assert.equal(missedBookings(customer, T0 + 10 * H), 1, "only the first was missed");
  assert.equal(missedBookings(customer, T0 + 90 * MIN), 0, "not missed while it is still on");
  assert.equal(customerBookings(customer).length, 3, "cancelled left out, the rest newest first");
  assert.equal(customerBookings(customer)[0].startAt, T0 + 20 * H);
});
