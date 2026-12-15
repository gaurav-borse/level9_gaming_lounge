import { dayStart } from "./bills-filter.ts";
import { hhmm } from "./validate.ts";
import { UserError } from "./errors.ts";

const HOUR = 3_600_000;
const DAY_MS = 24 * HOUR;

/**
 * The date and the two clock times typed on the booking form, as start and end in the lounge's own local time.
 * An end at or before the start means the slot runs past midnight ("10:00 pm to 1:00 am").
 */
export function slotTimes(date: string, start: string, end: string): { startAt: number; endAt: number } {
  const day = dayStart(date);
  if (day === undefined) throw new UserError("Pick the date of the booking");
  const s = hhmm(start, "Start time");
  const e = hhmm(end, "End time");
  const at = (min: number) => { const d = new Date(day); d.setHours(0, min, 0, 0); return d.getTime(); }; // setHours keeps daylight-saving days right
  const startAt = at(s);
  let endAt = at(e);
  if (endAt <= startAt) { const d = new Date(day); d.setDate(d.getDate() + 1); d.setHours(0, e, 0, 0); endAt = d.getTime(); }
  return { startAt, endAt };
}

/** The hours the day timeline shows: 10 am to 2 am next day, widened to take in any booking that touches the day. Hours count from midnight, so 26 = 2 am tomorrow. */
export function dayWindow(day: number, bookings: { startAt: number; endAt: number }[]): { from: number; to: number } {
  let from = 10;
  let to = 26;
  for (const b of bookings) {
    from = Math.min(from, Math.max(0, Math.floor((b.startAt - day) / HOUR)));
    to = Math.max(to, Math.min(48, Math.ceil((b.endAt - day) / HOUR)));
  }
  return { from, to };
}

/** Where a booking sits on the timeline, as a left offset and width in percent of the window. Parts outside the window are cut off. */
export function blockSpan(day: number, win: { from: number; to: number }, b: { startAt: number; endAt: number }): { left: number; width: number } {
  const w0 = day + win.from * HOUR;
  const w1 = day + win.to * HOUR;
  const s = Math.max(b.startAt, w0);
  const e = Math.min(b.endAt, w1);
  const span = w1 - w0;
  return { left: ((s - w0) / span) * 100, width: Math.max(0, ((e - s) / span) * 100) };
}

/** Six rows of seven days for a month page, Monday first. Each cell is the start of that local day and whether it belongs to the month. */
export function monthGrid(year: number, month: number): { day: number; inMonth: boolean }[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(year, month, 1 - lead + i);
    return { day: d.getTime(), inMonth: d.getMonth() === month };
  });
}

/** "2026-12-11" for a local day start. */
export const dayKeyOf = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export { DAY_MS, HOUR };
