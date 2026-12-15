import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { bookingsBetween } from "@/lib/db/bookings";
import type { Booking } from "@/lib/db/bookings";
import { dayKeyOf, monthGrid } from "@/lib/booking-time";
import { clock } from "@/lib/format";
import { btnCls, cardCls } from "@/lib/ui";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthKey = (y: number, m: number) => `${new Date(y, m, 1).getFullYear()}-${String(new Date(y, m, 1).getMonth() + 1).padStart(2, "0")}`;

/** A month at a glance: how many bookings each day has and the first few. A day opens the day timeline. */
export function MonthView({ year, month, now }: { year: number; month: number; now: number }) {
  const grid = monthGrid(year, month);
  const cells = grid.slice(0, grid.findLastIndex((c) => c.inMonth) + 1 + ((7 - ((grid.findLastIndex((c) => c.inMonth) + 1) % 7)) % 7)); // only the weeks that have a day of this month
  const all = bookingsBetween(cells[0].day, cells[cells.length - 1].day + 26 * 3_600_000);
  const byDay = new Map<string, Booking[]>();
  for (const b of all) {
    const k = dayKeyOf(b.startAt);
    byDay.set(k, [...(byDay.get(k) ?? []), b]);
  }
  const today = dayKeyOf(now);
  const title = new Date(year, month, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/bookings?view=month&month=${monthKey(year, month - 1)}`} className={btnCls} aria-label="Previous month"><ChevronLeft className="size-4" aria-hidden /></Link>
        <Link href={`/bookings?view=month&month=${monthKey(year, month + 1)}`} className={btnCls} aria-label="Next month"><ChevronRight className="size-4" aria-hidden /></Link>
        <Link href="/bookings?view=month" className={btnCls}>This month</Link>
        <h2 className="ml-1 font-display text-xl font-semibold">{title}</h2>
      </div>
      <div className={`${cardCls} overflow-x-auto`}>
        <div className="grid min-w-[44rem] grid-cols-7">
          {WEEK.map((d) => <div key={d} className="border-b border-line px-2 py-2 text-xs font-medium uppercase tracking-wider text-mute">{d}</div>)}
          {cells.map((c) => {
            const key = dayKeyOf(c.day);
            const list = byDay.get(key) ?? [];
            const isToday = key === today;
            return (
              <Link
                key={c.day}
                href={`/bookings?view=day&date=${key}`}
                className={`flex min-h-24 flex-col gap-1 border-b border-l border-line p-2 text-xs transition hover:bg-raised focus-visible:bg-raised focus-visible:outline-none ${c.inMonth ? "" : "bg-bg/40 text-mute"}`}
              >
                <span className="flex items-center justify-between">
                  <span className={`grid size-6 place-items-center rounded-full text-sm font-semibold ${isToday ? "bg-brand text-on-brand" : ""}`}>{new Date(c.day).getDate()}</span>
                  {list.length > 0 && <span className="rounded-full bg-brand/15 px-1.5 py-0.5 font-semibold text-brand-text">{list.length}</span>}
                </span>
                {list.slice(0, 3).map((b) => <span key={b.id} className="truncate text-silver">{clock(b.startAt)} {b.name}</span>)}
                {list.length > 3 && <span className="text-mute">+{list.length - 3} more</span>}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
