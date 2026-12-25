import { all, get, run } from "./index.ts";
import { getSettings } from "./settings.ts";
import type { SettingKey, Settings } from "./settings.ts";
import { getSession } from "./sessions.ts";
import { getBill } from "./bills.ts";
import { UserError } from "../errors.ts";
import { clock, invoiceNo, rupees, slashDate } from "../format.ts";
import { displayPhone } from "../phone.ts";
import { BRAND } from "../brand.ts";
import { compose, waLink } from "../whatsapp/compose.ts";
import type { MessageType } from "../whatsapp/compose.ts";

/** One message waiting in the tray. `href` opens WhatsApp with the text filled in; `text` is the same message to copy. */
export type TrayMessage = { key: string; type: MessageType; to: string; href: string; text: string };

type Contact = { name: string; phone: string };

const DAY = 24 * 60 * 60 * 1000;

/** Everyone with a phone number is messaged. */
function contact(customerId: number | null): Contact | undefined {
  if (customerId == null) return undefined;
  return get<Contact>("SELECT name, phone FROM customers WHERE id = ? AND phone IS NOT NULL", customerId);
}

/** The master switch, the sender mode (only "prompt" exists) and this message's own switch. */
const offered = (cfg: Settings, type: MessageType): boolean =>
  cfg["wa.enabled"] === "1" && cfg["wa.mode"] === "prompt" && cfg[`wa.${type}` as SettingKey] === "1";

function make(cfg: Settings, key: string, type: MessageType, c: Contact, vars: Record<string, string>): TrayMessage {
  const text = compose(type, cfg[`wa.tpl.${type}` as SettingKey], { name: c.name, lounge: cfg["cafe.name"], ...vars });
  return { key, type, to: c.name, href: waLink(c.phone, text), text };
}

/** Welcome and session details in one message, for a session that is running now. */
function startedMessage(cfg: Settings, sessionId: number): TrayMessage | null {
  if (!offered(cfg, "started")) return null;
  const s = getSession(sessionId);
  if (s.billed || s.endedAt !== null) return null;
  const c = contact(s.customerId);
  const where = get<{ station: string; zone: string }>(
    "SELECT st.name AS station, z.name AS zone FROM stations st JOIN zones z ON z.id = st.zone_id WHERE st.id = ?",
    s.stationId,
  );
  if (!c || !where) return null;
  return make(cfg, `started:${s.id}`, "started", c, {
    station: where.station,
    zone: where.zone,
    start: clock(s.startedAt),
    mode: s.plannedMinutes === null ? "Open session" : `Fixed ${s.plannedMinutes} min`,
    rate: `${rupees(s.rate.hourlyPaise)}/hr`,
    end: s.plannedMinutes !== null ? `ends about ${clock(s.startedAt + s.plannedMinutes * 60_000)}` : "no fixed end time",
  });
}

/** The itemised invoice for a paid bill that has a customer with a phone. Not for void bills or bills typed in afterwards. */
function invoiceMessage(cfg: Settings, billId: number): TrayMessage | null {
  if (!offered(cfg, "invoice")) return null;
  const bill = getBill(billId);
  if (!bill || bill.status !== "paid" || bill.byHand) return null;
  const c = contact(get<{ customerId: number | null }>("SELECT customer_id AS customerId FROM bills WHERE id = ?", billId)?.customerId ?? null);
  if (!c) return null;
  return make(cfg, `invoice:${bill.id}`, "invoice", c, {
    invoice: invoiceNo(bill.invoiceNo),
    items: bill.lines.map((l) => `• ${l.name}${l.qty > 1 ? ` × ${l.qty}` : ""}: ${rupees(l.qty * l.unitPaise)}`).join("\n"),
    total: rupees(bill.totalPaise),
  });
}

/** The slot confirmation for a booking made in the last day that is still on. The contact is the booking's own, so the person need not be a saved customer. */
function bookedMessage(cfg: Settings, bookingId: number, always = false): TrayMessage | null {
  if (!always && !offered(cfg, "booked")) return null;
  const b = get<{ name: string; phone: string; station: string; startAt: number; endAt: number; advancePaise: number; status: string }>(
    `SELECT b.name, b.phone, st.name AS station, b.start_at AS startAt, b.end_at AS endAt, b.advance_paise AS advancePaise, b.status
     FROM bookings b JOIN stations st ON st.id = b.station_id WHERE b.id = ?`,
    bookingId,
  );
  if (!b || b.status !== "booked") return null;
  return make(cfg, `booked:${bookingId}`, "booked", { name: b.name, phone: b.phone }, {
    phone: displayPhone(b.phone),
    date: slashDate(b.startAt),
    time: `${clock(b.startAt)} to ${clock(b.endAt)}`,
    station: b.station,
    advance: b.advancePaise > 0 ? `💰 Advance received: ${rupees(b.advancePaise)}` : "",
    contact: cfg["cafe.phone"].trim() || BRAND.phone,
    address: cfg["cafe.address"].trim() || BRAND.address,
  });
}

const KEY = /^(started|invoice|booked):(\d+)$/;

/**
 * Messages staff can send right now, worked out from running sessions (welcome and details), the last day's paid bills (invoice) and the last day's new bookings (slot confirmation).
 * Nothing is queued ahead of time and nothing opens by itself: staff tap Send in the tray. Anything already opened or skipped is left out.
 * Prompt mode only: another sender would take over when `wa.mode` changes.
 */
export function pendingMessages(now = Date.now()): TrayMessage[] {
  const cfg = getSettings();
  if (cfg["wa.enabled"] !== "1" || cfg["wa.mode"] !== "prompt") return [];
  const keys = [
    ...all<{ id: number }>("SELECT id FROM sessions WHERE billed = 0 AND ended_at IS NULL AND customer_id IS NOT NULL ORDER BY id").map((r) => `started:${r.id}`),
    ...all<{ id: number }>("SELECT id FROM bills WHERE status = 'paid' AND entered_by_hand = 0 AND customer_id IS NOT NULL AND created_at >= ? ORDER BY id", now - DAY).map((r) => `invoice:${r.id}`),
    ...all<{ id: number }>("SELECT id FROM bookings WHERE status = 'booked' AND created_at >= ? AND end_at > ? ORDER BY id", now - DAY, now).map((r) => `booked:${r.id}`),
  ];
  const done = new Set(all<{ key: string }>("SELECT key FROM message_log WHERE at >= ?", now - 7 * DAY).map((r) => r.key));
  return keys.filter((k) => !done.has(k)).flatMap((k) => {
    const m = KEY.exec(k)!;
    const build = { started: startedMessage, invoice: invoiceMessage, booked: bookedMessage }[m[1] as MessageType];
    const msg = build(cfg, Number(m[2]));
    return msg ? [msg] : [];
  });
}

/** "opened" = staff tapped Send (WhatsApp may still not have delivered it), "skipped" = staff dismissed it. Either way it is not offered again. */
export function markMessage(key: string, outcome: "opened" | "skipped", now = Date.now()): void {
  if (!KEY.test(key)) throw new UserError("That message is not valid");
  run("INSERT OR IGNORE INTO message_log (key, outcome, at) VALUES (?, ?, ?)", key, outcome, now);
}

/** The WhatsApp link for a booking's confirmation, for the "send again" button on the bookings page. Ignores the tray switches: staff asked for it. */
export const bookingConfirmationLink = (bookingId: number): string | null => bookedMessage(getSettings(), bookingId, true)?.href ?? null;
