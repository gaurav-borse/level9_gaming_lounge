import Link from "next/link";
import { CalendarClock, Check } from "lucide-react";
import { activeBookings } from "@/lib/db/bookings";
import { clock } from "@/lib/format";
import { dayKeyOf } from "@/lib/booking-time";

/** A slim line above the floor: bookings still to come today, so staff see what is due without opening anything. Hidden when there are none. */
export function BookingsStrip({ now, canOpen }: { now: number; canOpen: boolean }) {
  const today = dayKeyOf(now);
  const list = activeBookings(now, 24 * 3_600_000).filter((b) => dayKeyOf(b.startAt) === today || b.startAt <= now);
  if (list.length === 0) return null;
  return (
    <section aria-label="Bookings today" className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel px-4 py-2.5 text-sm">
      <span className="inline-flex items-center gap-1.5 font-semibold"><CalendarClock className="size-4 text-brand-text" aria-hidden /> Bookings today</span>
      {list.map((b) => {
        const late = now >= b.startAt + 15 * 60_000;
        return (
          <span key={b.id} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${late ? "border-over/50 bg-over/10 text-over" : "border-line bg-raised text-silver"}`}>
            <b className="tnum text-ink">{clock(b.startAt)}</b> {b.stationName}, {b.name}
            {b.calledAt !== null && <Check className="size-3.5 text-free" aria-label="Called" />}
            {late && <span className="font-semibold">late</span>}
          </span>
        );
      })}
      {canOpen && <Link href={`/bookings?view=day&date=${today}`} className="ml-auto text-brand-text hover:underline">Open bookings</Link>}
    </section>
  );
}
