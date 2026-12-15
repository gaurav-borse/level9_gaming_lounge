import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { bookingsBetween } from "@/lib/db/bookings";
import { listStations, listZones } from "@/lib/db/catalog";
import { BookingBlock } from "@/components/bookings/BookingBlock";
import { LiveFilters } from "@/components/live-filters";
import { HOUR, blockSpan, dayKeyOf, dayWindow } from "@/lib/booking-time";
import { clock } from "@/lib/format";
import { btnCls, cardCls, inputCls } from "@/lib/ui";
import { actionProps, detailRows, bookingState } from "./shared";

const hourLabel = (h: number) => new Date(2000, 0, 1, h % 24).toLocaleTimeString("en-IN", { hour: "numeric", hour12: true });
const NAME_COL = "8rem";

/** One day, one row per station, hours across: empty space is a free slot, a block is a booking. */
export function DayView({ day, now }: { day: number; now: number }) {
  const prev = new Date(day); prev.setDate(prev.getDate() - 1);
  const next = new Date(day); next.setDate(next.getDate() + 1);
  const bookings = bookingsBetween(day, day + 26 * HOUR);
  const win = dayWindow(day, bookings);
  const hours = Array.from({ length: win.to - win.from }, (_, i) => win.from + i);
  const zones = listZones();
  const stations = listStations();
  const todayKey = dayKeyOf(now);
  const nowPct = dayKeyOf(day) === todayKey ? ((now - (day + win.from * HOUR)) / ((win.to - win.from) * HOUR)) * 100 : null;
  const title = new Date(day).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/bookings?view=day&date=${dayKeyOf(prev.getTime())}`} className={btnCls} aria-label="Previous day"><ChevronLeft className="size-4" aria-hidden /></Link>
        <Link href={`/bookings?view=day&date=${dayKeyOf(next.getTime())}`} className={btnCls} aria-label="Next day"><ChevronRight className="size-4" aria-hidden /></Link>
        <Link href="/bookings?view=day" className={btnCls}>Today</Link>
        <LiveFilters action="/bookings" className="flex items-center gap-2">
          <input type="hidden" name="view" value="day" />
          <input type="date" name="date" aria-label="Pick a date" defaultValue={dayKeyOf(day)} className={`${inputCls} !w-44`} />
        </LiveFilters>
        <h2 className="ml-1 font-display text-xl font-semibold">{title}</h2>
      </div>

      {stations.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-10 text-center text-mute">No stations yet. Add them under Settings, then Zones &amp; stations.</p>
      ) : (
        <div className={`${cardCls} overflow-x-auto`}>
          <div className="relative min-w-[56rem]">
            <div className="flex border-b border-line text-xs text-mute">
              <div className="shrink-0 px-3 py-2" style={{ width: NAME_COL }}>Station</div>
              <div className="flex flex-1">
                {hours.map((h) => <div key={h} className="flex-1 border-l border-line px-1 py-2">{hourLabel(h)}</div>)}
              </div>
            </div>
            {zones.map((z) => {
              const rows = stations.filter((s) => s.zoneId === z.id);
              if (!rows.length) return null;
              return (
                <div key={z.id}>
                  <p className="border-b border-line bg-raised/50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-mute">{z.name}</p>
                  {rows.map((s) => (
                    <div key={s.id} className="flex border-b border-line last:border-b-0">
                      <div className="shrink-0 truncate px-3 py-4 text-sm font-semibold" style={{ width: NAME_COL }}>
                        {s.name}{s.maintenance ? <span className="ml-1 text-xs font-normal text-warn">(maintenance)</span> : null}
                      </div>
                      <div className="relative h-14 flex-1">
                        <div className="absolute inset-0 flex" aria-hidden>{hours.map((h) => <div key={h} className="flex-1 border-l border-line/50" />)}</div>
                        {bookings.filter((b) => b.stationId === s.id).map((b) => {
                          const span = blockSpan(day, win, b);
                          const st = bookingState(b, now);
                          const time = `${clock(b.startAt)} to ${clock(b.endAt)}`;
                          return (
                            <BookingBlock
                              key={b.id}
                              tone={st.tone}
                              left={span.left}
                              width={span.width}
                              name={b.name}
                              time={time}
                              title={`${b.name}, ${b.stationName}`}
                              details={detailRows(b, now)}
                              actions={actionProps(b, now)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
            {nowPct !== null && nowPct >= 0 && nowPct <= 100 && (
              <div aria-hidden className="pointer-events-none absolute inset-y-0 z-10 w-px bg-over" style={{ left: `calc(${NAME_COL} + (100% - ${NAME_COL}) * ${nowPct / 100})` }} />
            )}
          </div>
        </div>
      )}
      <p className="text-xs text-mute">Empty space is free. Tap a booking to call, cancel or send the confirmation again. The red line is now.</p>
    </div>
  );
}
