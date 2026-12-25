import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { getDb } from "../lib/db/index.ts";
import { freshDb, station, MIN, T0 } from "./helpers.ts";
import { createCustomer } from "../lib/db/customers.ts";
import { setSettings } from "../lib/db/settings.ts";
import { buildDraft, finalizeBill, voidBill } from "../lib/db/bills.ts";
import { pauseSession, startSession, stopSession } from "../lib/db/sessions.ts";
import { markMessage, pendingMessages } from "../lib/db/messages.ts";
import { DEFAULT_TEMPLATES, MESSAGE_TYPES, compose, fill, tidyWording, unknownWords, waLink } from "../lib/whatsapp/compose.ts";
import { ALL } from "../lib/access.ts";
import { cancelBooking, createBooking } from "../lib/db/bookings.ts";
import { bookingConfirmationLink } from "../lib/db/messages.ts";

beforeEach(freshDb);

const begin = (customerId: number | null, kind = "ps5", extra: Partial<Parameters<typeof startSession>[0]> = {}) =>
  startSession({ stationId: station(kind), staffId: "u1", plannedMinutes: 600, players: 1, customerId, now: T0, ...extra });
const types = (now = T0) => pendingMessages(now).map((m) => m.key.split(":")[0]).sort();
const pay = (s: number, at = 60 * MIN) => {
  stopSession(s, T0 + at, "u1");
  const total = buildDraft(s, T0 + at).lines.reduce((a, l) => a + l.qty * l.unitPaise, 0);
  return finalizeBill({ sessionId: s, staffId: "u1", can: ALL, discount: null, discountReason: "", payments: [{ method: "cash", amountPaise: total }], now: T0 + at + MIN });
};

test("fill, compose and waLink", () => {
  assert.equal(fill("Hi {name} {oops} {constructor}", { name: "Asha" }), "Hi Asha {oops} {constructor}", "unknown words stay as typed");
  assert.equal(compose("started", "  ", { name: "A", lounge: "L", station: "S", zone: "Z", start: "3:00 pm", mode: "M", rate: "R", end: "E" }), "Hi A, welcome to L! You're on S (Z). Started 3:00 pm · M · R · E.", "blank = standard wording");
  assert.equal(compose("started", "Yo {name}", { name: "A" }), "Yo A");
  assert.equal(waLink("919876543210", "a b\n&"), "https://wa.me/919876543210?text=a%20b%0A%26");
});

test("tidyWording stores nothing when the text is the standard wording, and fixes browser line breaks", () => {
  assert.equal(tidyWording("booked", DEFAULT_TEMPLATES.booked), "", "unchanged standard text is kept as 'standard', so later improvements still reach this lounge");
  assert.equal(tidyWording("booked", DEFAULT_TEMPLATES.booked.replace(/\n/g, "\r\n") + "  "), "", "a form post turns \\n into \\r\\n; that is still the standard text");
  assert.equal(tidyWording("started", "Hi {name}\r\nSee you"), "Hi {name}\nSee you", "own wording is kept, with plain line breaks");
  assert.equal(tidyWording("invoice", "   "), "", "blank = standard");
  assert.equal(tidyWording("invoice", DEFAULT_TEMPLATES.started), DEFAULT_TEMPLATES.started, "another message's text is not 'standard' for this one");
});

test("unknownWords finds a mistyped {word} so it is never sent to a customer", () => {
  for (const type of MESSAGE_TYPES) assert.deepEqual(unknownWords(type, DEFAULT_TEMPLATES[type]), [], `the standard ${type} text uses only known words`);
  assert.deepEqual(unknownWords("started", "Hi {nme}, welcome to {lounge}"), ["nme"]);
  assert.deepEqual(unknownWords("started", "Hi {Name}"), ["Name"], "words are case-exact, as in fill()");
  assert.deepEqual(unknownWords("started", "{oops} and {oops} and {nme}"), ["oops", "nme"], "each once, in order of appearance");
  assert.deepEqual(unknownWords("invoice", "Hi {station}"), ["station"], "a word of another message is unknown here");
  assert.deepEqual(unknownWords("started", "No braces here, 50% off (today)"), []);
  assert.deepEqual(unknownWords("started", ""), []);
});

test("a tray message carries its plain text, so staff can copy it when WhatsApp mangles the link", () => {
  begin(createCustomer("Asha Rao", "98765 43211"), "sim");
  const m = pendingMessages(T0)[0];
  assert.ok(m.text.startsWith("Hi Asha Rao, welcome to "));
  assert.equal(m.href, waLink("919876543211", m.text));
});

test("one welcome-and-details message per session, only for customers with a phone; switches turn it off", () => {
  begin(createCustomer("No Phone", ""), "pc");
  begin(null, "pool");
  assert.deepEqual(types(), []);

  const s = begin(createCustomer("Asha Rao", "98765 43211"), "sim");
  assert.deepEqual(types(), ["started"], "no separate welcome and no ending reminder any more");
  const started = pendingMessages(T0)[0];
  assert.equal(started.key, `started:${s}`);
  assert.equal(started.to, "Asha Rao");
  assert.match(decodeURIComponent(started.href), /^https:\/\/wa\.me\/919876543211\?text=Hi Asha Rao, welcome to .+! You're on .+ \(.+\)\. Started 3:00 pm · Fixed 600 min · ₹\d+\/hr · ends about .+\.$/);

  setSettings({ "wa.started": "0" });
  assert.deepEqual(types(), []);
  setSettings({ "wa.started": "1", "wa.enabled": "0" });
  assert.deepEqual(types(), []);
  setSettings({ "wa.enabled": "1", "wa.mode": "cloud" });
  assert.deepEqual(types(), [], "only prompt mode sends");
});

test("opened or skipped messages leave the tray and never come back; walk-ins get nothing", () => {
  const c = createCustomer("Asha Rao", "98765 43211");
  const a = begin(c, "ps5");
  const b = begin(c, "pc");
  assert.equal(pendingMessages(T0).length, 2, "each session has its own message");

  markMessage(`started:${a}`, "opened", T0);
  assert.deepEqual(pendingMessages(T0).map((m) => m.key), [`started:${b}`]);
  markMessage(`started:${b}`, "skipped", T0);
  markMessage(`started:${a}`, "skipped", T0); // a second tap changes nothing
  assert.deepEqual(types(), []);

  assert.throws(() => markMessage("rm -rf", "opened"), /not valid/);
  assert.throws(() => markMessage("welcome:1:2026-10-07", "opened"), /not valid/, "the old welcome and ending messages are gone");
  assert.throws(() => markMessage("ending:1", "opened"), /not valid/);
  begin(null, "pool");
  assert.deepEqual(types(), [], "walk-ins have nobody to message");
});

test("no reminder is ever offered while a session runs or is paused; a stopped session has nothing left to send", () => {
  const c = createCustomer("Asha Rao", "98765 43211");
  setSettings({ "wa.started": "0" });
  const s = begin(c, "pc", { plannedMinutes: 60 });
  assert.deepEqual(types(T0 + 55 * MIN), [], "no ending reminder, even five minutes before the end");
  pauseSession(s, T0 + 5 * MIN);
  assert.deepEqual(types(T0 + 5 * MIN), []);

  setSettings({ "wa.started": "1" });
  assert.deepEqual(pendingMessages(T0 + 6 * MIN).map((m) => m.key), [`started:${s}`]);
  stopSession(s, T0 + 30 * MIN, "u1");
  assert.deepEqual(types(T0 + 31 * MIN), [], "after Stop the welcome is no longer relevant");
});

test("a session without a set time is not called Fixed null min", () => {
  const c = createCustomer("Asha Rao", "98765 43211");
  const s = begin(c, "pc", { plannedMinutes: 30 });
  getDb().prepare("UPDATE sessions SET planned_minutes = NULL WHERE id = ?").run(s);
  assert.doesNotMatch(decodeURIComponent(pendingMessages(T0)[0].href), /null/);
});

test("invoice message appears the moment a bill is paid; not for void bills, old bills or when switched off", () => {
  const c = createCustomer("Asha Rao", "98765 43211");
  setSettings({ "wa.started": "0" });
  const s = begin(c, "ps5");
  assert.deepEqual(types(), [], "nothing before the bill exists");
  const { billId } = pay(s);

  const at = T0 + 62 * MIN;
  const [m] = pendingMessages(at);
  assert.equal(m.key, `invoice:${billId}`);
  const text = decodeURIComponent(m.href);
  assert.match(text, /INV-000001/);
  assert.match(text, /Total: ₹/);
  assert.deepEqual(types(T0 + 26 * 60 * MIN), [], "a day later it is too late to offer");

  setSettings({ "wa.invoice": "0" });
  assert.deepEqual(types(at), []);
  setSettings({ "wa.invoice": "1" });
  markMessage(m.key, "opened", at);
  assert.deepEqual(types(at), [], "an opened invoice is not offered again");

  voidBill(billId, "mistake", "u1", ALL, T0 + 63 * MIN);
  markMessage(m.key, "skipped", at); // harmless
  assert.deepEqual(types(T0 + 64 * MIN), []);
});

test("a voided bill leaves the tray before it is opened", () => {
  const c = createCustomer("Asha Rao", "98765 43211");
  setSettings({ "wa.started": "0" });
  const { billId } = pay(begin(c, "ps5"));
  assert.deepEqual(types(T0 + 62 * MIN), ["invoice"]);
  voidBill(billId, "mistake", "u1", ALL, T0 + 63 * MIN);
  assert.deepEqual(types(T0 + 64 * MIN), []);
});

const book = (over: Partial<Parameters<typeof createBooking>[0]> = {}) =>
  createBooking({ stationId: station("ps5"), name: "Asha Rao", phone: "98765 43210", startAt: T0 + 60 * MIN, endAt: T0 + 240 * MIN, advancePaise: 0, advanceMethod: null, staffId: "u1", now: T0, ...over });
const text = (href: string) => decodeURIComponent(href.split("?text=")[1]);

test("fill drops a line that was only an empty {word}, and keeps lines that were always blank", () => {
  assert.equal(fill("a\n{x}\n\nb", { x: "" }), "a\n\nb");
  assert.equal(fill("a\n{x}\nb", { x: "hi" }), "a\nhi\nb");
});

test("a booking puts a slot confirmation in the tray: the customer's own format, filled in, for someone who is not a saved customer", () => {
  setSettings({ "cafe.name": "Level 9 Gaming Lounge", "cafe.phone": "9209934224", "cafe.address": "Shop No. A4, Porwal Road, Lohegaon, Pune 411047." });
  const id = book();
  const [m] = pendingMessages(T0);
  assert.equal(m.key, `booked:${id}`);
  assert.equal(m.type, "booked");
  assert.equal(m.to, "Asha Rao");
  assert.ok(m.href.startsWith("https://wa.me/919876543210?text="));
  assert.equal(text(m.href), [
    "Your slot is confirmed at Level 9 Gaming Lounge! 🎮",
    "",
    "Name: Asha Rao",
    "Contact no.: +91 98765 43210",
    "",
    "> 📅 Date: 07/10/2026",
    "> ⏰ Time: 4:00 pm to 7:00 pm",
    "> 🕹️ Game station: PS5 1",
    "> ⏳ Please reach 5 minutes before your slot starts so you don't lose any game time.",
    "> 🍔 Outside food and drinks are not permitted. Beverages, snacks, sandwiches and coffee are available at the lounge.",
    "",
    "To change or cancel your slot, call 9209934224.",
    "> 📍 Shop No. A4, Porwal Road, Lohegaon, Pune 411047.",
  ].join("\n"));
});

test("the confirmation mentions an advance only when there is one, and falls back to the Level 9 phone and address when Settings has none", () => {
  const paid = book({ advancePaise: 50000, advanceMethod: "upi" });
  const msg = text(pendingMessages(T0).find((m) => m.key === `booked:${paid}`)!.href);
  assert.match(msg, /> 🕹️ Game station: PS5 1\n💰 Advance received: ₹500\n> ⏳/);
  assert.match(msg, /call 9209934224\./, "no phone in Settings: the lounge's own number");
  assert.match(msg, /> 📍 Shop No\. A4, Aurum Elementto/, "no address in Settings: the lounge's own address");
  const plain = book({ stationId: station("pc"), name: "Ravi" });
  assert.equal(text(pendingMessages(T0).find((m) => m.key === `booked:${plain}`)!.href).includes("Advance"), false, "no advance line, and no blank gap");
  assert.doesNotMatch(text(pendingMessages(T0).find((m) => m.key === `booked:${plain}`)!.href), /station: PC 1\n\n/);
});

test("a booking's confirmation leaves the tray once opened or skipped, when cancelled, when switched off and a day after it was made", () => {
  const a = book();
  const b = book({ stationId: station("pc"), name: "Ravi" });
  assert.deepEqual(types(), ["booked", "booked"]);
  markMessage(`booked:${a}`, "opened", T0);
  assert.deepEqual(pendingMessages(T0).map((m) => m.key), [`booked:${b}`]);
  cancelBooking(b, "changed mind", "u1", T0);
  assert.deepEqual(pendingMessages(T0), [], "a cancelled booking is not confirmed");
  const c = book({ stationId: station("pool"), name: "Mona" });
  assert.deepEqual(pendingMessages(T0).map((m) => m.key), [`booked:${c}`]);
  setSettings({ "wa.booked": "0" });
  assert.deepEqual(pendingMessages(T0), [], "its own switch is off");
  setSettings({ "wa.booked": "1" });
  assert.deepEqual(pendingMessages(T0 + 25 * 60 * MIN), [], "a day after it was made it is no longer offered");
  assert.match(bookingConfirmationLink(c) ?? "", /^https:\/\/wa\.me\/919876543210\?text=/, "staff can still ask for it again from the bookings page");
  assert.equal(bookingConfirmationLink(b), null, "but not for a cancelled booking");
});
