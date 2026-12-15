import { BookingActions } from "@/components/bookings/BookingActions";
import type { Tone } from "@/components/bookings/BookingBlock";
import type { Booking } from "@/lib/db/bookings";
import { bookingConfirmationLink } from "@/lib/db/messages";
import { clock, longDate, rupees } from "@/lib/format";
import { displayPhone } from "@/lib/phone";

/** What state a booking is in, in the words staff use, and the colour that goes with it. */
export function bookingState(b: Booking, now: number): { label: string; tone: Tone } {
  if (b.status === "cancelled") return { label: "Cancelled", tone: "done" };
  if (b.status === "done") return { label: "Done", tone: "done" };
  if (b.started) return { label: "In session", tone: "live" };
  if (b.endAt < now) return { label: "Missed", tone: "done" };
  if (b.calledAt !== null) return { label: "Called", tone: "called" };
  return { label: "Booked", tone: "booked" };
}

export const whenText = (b: Booking): string => `${longDate(b.startAt)}, ${clock(b.startAt)} to ${clock(b.endAt)}`;

const METHOD = { cash: "cash", upi: "UPI", card: "card" } as const;

export const advanceText = (b: Booking): string => (b.advancePaise > 0 && b.advanceMethod ? `${rupees(b.advancePaise)} by ${METHOD[b.advanceMethod]}` : "None");

/** The same buttons everywhere a booking appears. */
export function actionProps(b: Booking, now: number): React.ComponentProps<typeof BookingActions> {
  return {
    id: b.id,
    name: b.name,
    phone: b.phone,
    active: b.status === "booked" && b.endAt >= now,
    called: b.calledAt !== null,
    started: b.started,
    wa: b.status === "booked" ? bookingConfirmationLink(b.id) : null,
  };
}

export const detailRows = (b: Booking, now: number): { label: string; value: string }[] => [
  { label: "Customer", value: `${b.name}, ${displayPhone(b.phone)}` },
  { label: "Station", value: `${b.stationName} (${b.zoneName})` },
  { label: "When", value: whenText(b) },
  { label: "Advance", value: advanceText(b) },
  { label: "Status", value: bookingState(b, now).label + (b.status === "cancelled" && b.cancelReason ? `: ${b.cancelReason}` : "") },
];
