import { all, get, run, tx, audit } from "./index.ts";
import { UserError } from "../errors.ts";
import { clock, longDate, rupees } from "../format.ts";
import { normalizePhone } from "../phone.ts";
import { findOrCreateCustomer } from "./customers.ts";
import { PAYMENT_METHODS } from "../engine/bill.ts";
import type { PaymentMethod } from "../engine/bill.ts";

export type BookingStatus = "booked" | "cancelled" | "done";

export type Booking = {
  id: number;
  stationId: number;
  customerId: number | null;
  stationName: string;
  zoneName: string;
  name: string;
  phone: string;
  startAt: number;
  endAt: number;
  advancePaise: number;
  advanceMethod: PaymentMethod | null;
  status: BookingStatus;
  calledAt: number | null;
  cancelReason: string;
  createdAt: number;
  started: boolean; // a session has been started for it
};

const SELECT = `SELECT b.id, b.customer_id AS customerId, b.station_id AS stationId, st.name AS stationName, z.name AS zoneName, b.name, b.phone, b.start_at AS startAt, b.end_at AS endAt,
  b.advance_paise AS advancePaise, b.advance_method AS advanceMethod, b.status, b.called_at AS calledAt, b.cancel_reason AS cancelReason, b.created_at AS createdAt,
  EXISTS (SELECT 1 FROM sessions s WHERE s.booking_id = b.id) AS started
  FROM bookings b JOIN stations st ON st.id = b.station_id JOIN zones z ON z.id = st.zone_id`;

type Raw = Omit<Booking, "started"> & { started: number };
const toBooking = ({ started, ...r }: Raw): Booking => ({ ...r, started: started === 1 });

export function getBooking(id: number): Booking {
  const r = get<Raw>(`${SELECT} WHERE b.id = ?`, id);
  if (!r) throw new UserError("Booking not found");
  return toBooking(r);
}

const MIN_MS = 15 * 60_000;
const MAX_MS = 24 * 3_600_000;

/** The booked slot on this station that overlaps [startAt, endAt), if any. A slot that ends exactly when another starts does not overlap. */
export function findClash(stationId: number, startAt: number, endAt: number, exceptId = 0): Booking | undefined {
  const r = get<Raw>(
    `${SELECT} WHERE b.station_id = ? AND b.status = 'booked' AND b.id <> ? AND b.start_at < ? AND b.end_at > ? ORDER BY b.start_at LIMIT 1`,
    stationId, exceptId, endAt, startAt,
  );
  return r ? toBooking(r) : undefined;
}

export type NewBooking = {
  stationId: number;
  name: string;
  phone: string;
  startAt: number;
  endAt: number;
  advancePaise: number;
  advanceMethod: PaymentMethod | null;
  staffId: string;
  now: number;
};

export function createBooking(i: NewBooking): number {
  const name = i.name.trim();
  if (!name) throw new UserError("Name is required");
  if (name.length > 60) throw new UserError("Name is too long (max 60 characters)");
  const phone = normalizePhone(i.phone);
  if (!phone) throw new UserError("That phone number doesn't look right");
  if (!Number.isInteger(i.startAt) || !Number.isInteger(i.endAt)) throw new UserError("Pick the date and times of the booking");
  if (i.startAt < i.now) throw new UserError("That time has already passed. Pick a later time.");
  if (i.endAt - i.startAt < MIN_MS || i.endAt - i.startAt > MAX_MS) throw new UserError("A booking must be between 15 minutes and 24 hours long");
  if (!Number.isInteger(i.advancePaise) || i.advancePaise < 0 || i.advancePaise > 100_000_000) throw new UserError("The advance amount is not valid");
  if (i.advancePaise > 0 && (!i.advanceMethod || !PAYMENT_METHODS.includes(i.advanceMethod))) throw new UserError("Choose how the advance was paid");

  return tx(() => {
    const st = get<{ name: string; maintenance: number }>(
      "SELECT st.name, st.maintenance FROM stations st JOIN zones z ON z.id = st.zone_id WHERE st.id = ? AND st.active = 1 AND z.active = 1",
      i.stationId,
    );
    if (!st) throw new UserError("Station not found");
    if (st.maintenance) throw new UserError(`${st.name} is under maintenance`);
    const clash = findClash(i.stationId, i.startAt, i.endAt);
    if (clash) {
      throw new UserError(`${st.name} is already booked ${clock(clash.startAt)} to ${clock(clash.endAt)} on ${longDate(clash.startAt)} by ${clash.name}. Pick another time or station.`);
    }
    const customer = findOrCreateCustomer(name, phone, "91", i.now); // the booker goes into Customers, so they can be found when the session starts
    const id = Number(
      run(
        `INSERT INTO bookings (station_id, customer_id, name, phone, start_at, end_at, advance_paise, advance_method, created_by, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        i.stationId, customer.id, name, phone, i.startAt, i.endAt, i.advancePaise, i.advancePaise > 0 ? i.advanceMethod : null, i.staffId, i.now,
      ).lastInsertRowid,
    );
    audit(i.staffId, "booking.create", `${name}, ${st.name}, ${longDate(i.startAt)} ${clock(i.startAt)} to ${clock(i.endAt)}${i.advancePaise > 0 ? `, advance ${rupees(i.advancePaise)}` : ""}${customer.created ? ", added to Customers" : ""}`, i.now);
    return id;
  });
}

export function cancelBooking(id: number, reason: string, staffId: string, now: number): void {
  const why = reason.trim();
  if (!why) throw new UserError("Give a reason for cancelling");
  if (why.length > 120) throw new UserError("The reason is too long (max 120 characters)");
  tx(() => {
    const b = getBooking(id);
    if (b.status !== "booked") throw new UserError(b.status === "cancelled" ? "This booking is already cancelled" : "This booking is already done");
    if (b.started) throw new UserError("A session has started for this booking. Finish it from the floor.");
    run("UPDATE bookings SET status = 'cancelled', cancel_reason = ? WHERE id = ?", why, id);
    audit(staffId, "booking.cancel", `${b.name}, ${b.stationName}, ${longDate(b.startAt)} ${clock(b.startAt)}: ${why}`, now);
  });
}

/** Staff phoned the customer and they are still coming. Clears the "call to check" reminder. */
export function markCalled(id: number, staffId: string, now: number): void {
  tx(() => {
    const b = getBooking(id);
    if (b.status !== "booked") throw new UserError("This booking is not active");
    if (b.calledAt !== null) return;
    run("UPDATE bookings SET called_at = ? WHERE id = ?", now, id);
    audit(staffId, "booking.called", `${b.name}, ${b.stationName}, ${clock(b.startAt)}`, now);
  });
}

/** Bookings that touch [from, to), cancelled ones left out, earliest first. Feeds the day and month views and the floor strip. */
export function bookingsBetween(from: number, to: number, stationId?: number): Booking[] {
  const rows = stationId === undefined
    ? all<Raw>(`${SELECT} WHERE b.status <> 'cancelled' AND b.start_at < ? AND b.end_at > ? ORDER BY b.start_at, b.id`, to, from)
    : all<Raw>(`${SELECT} WHERE b.status <> 'cancelled' AND b.station_id = ? AND b.start_at < ? AND b.end_at > ? ORDER BY b.start_at, b.id`, stationId, to, from);
  return rows.map(toBooking);
}

export type BookingFilter = { when: "upcoming" | "past"; q?: string; stationId?: number };

/** The list view. Upcoming = booked and not over yet, soonest first. Past = anything over, cancelled or done, newest first. */
export function listBookings(f: BookingFilter, limit: number, offset: number, now: number): { rows: Booking[]; total: number } {
  const where: string[] = [f.when === "upcoming" ? "b.status = 'booked' AND b.end_at >= ?" : "NOT (b.status = 'booked' AND b.end_at >= ?)"];
  const args: (string | number)[] = [now];
  if (f.q?.trim()) {
    const like = `%${f.q.trim().replace(/[%_!]/g, (c) => `!${c}`)}%`;
    where.push("(b.name LIKE ? ESCAPE '!' OR b.phone LIKE ? ESCAPE '!')");
    args.push(like, like);
  }
  if (f.stationId) { where.push("b.station_id = ?"); args.push(f.stationId); }
  const w = `WHERE ${where.join(" AND ")}`;
  const order = f.when === "upcoming" ? "b.start_at, b.id" : "b.start_at DESC, b.id DESC";
  return {
    rows: all<Raw>(`${SELECT} ${w} ORDER BY ${order} LIMIT ? OFFSET ?`, ...args, limit, offset).map(toBooking),
    total: get<{ n: number }>(`SELECT COUNT(*) AS n FROM bookings b ${w}`, ...args)?.n ?? 0,
  };
}

/** Booked, not started, not over: what the reminders and the floor strip are about. */
export function activeBookings(now: number, horizonMs: number): Booking[] {
  return all<Raw>(`${SELECT} WHERE b.status = 'booked' AND b.end_at > ? AND b.start_at < ? AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.booking_id = b.id) ORDER BY b.start_at, b.id`, now, now + horizonMs).map(toBooking);
}

/** The advance paid for the booking a session was started for, if there is one. The bill panel offers to take it off the bill. */
export function sessionAdvance(sessionId: number): { bookingId: number; name: string; paise: number; method: PaymentMethod } | null {
  const r = get<{ bookingId: number; name: string; paise: number; method: PaymentMethod }>(
    `SELECT b.id AS bookingId, b.name, b.advance_paise AS paise, b.advance_method AS method FROM bookings b JOIN sessions s ON s.booking_id = b.id
     WHERE s.id = ? AND b.advance_paise > 0 AND b.advance_method IS NOT NULL`,
    sessionId,
  );
  return r ?? null;
}

/** Bookings on one station that are on now or start within `horizonMs`, not yet started. The Start dialog warns about these. */
export const upcomingOnStation = (stationId: number, now: number, horizonMs: number): Booking[] =>
  activeBookings(now, horizonMs).filter((b) => b.stationId === stationId);

/** A customer's bookings, newest first, cancelled ones left out. Shown on their profile. */
export const customerBookings = (customerId: number): Booking[] =>
  all<Raw>(`${SELECT} WHERE b.customer_id = ? AND b.status <> 'cancelled' ORDER BY b.start_at DESC, b.id DESC`, customerId).map(toBooking);

/** How many times this customer booked and never came: the slot ended and no session was started for it. */
export function missedBookings(customerId: number, now: number): number {
  return get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM bookings b WHERE b.customer_id = ? AND b.status = 'booked' AND b.end_at < ? AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.booking_id = b.id)",
    customerId, now,
  )?.n ?? 0;
}
