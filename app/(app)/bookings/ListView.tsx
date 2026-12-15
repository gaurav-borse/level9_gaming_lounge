import Link from "next/link";
import { Search } from "lucide-react";
import { listBookings } from "@/lib/db/bookings";
import { listStations, listZones } from "@/lib/db/catalog";
import { BookingActions } from "@/components/bookings/BookingActions";
import { LiveFilters } from "@/components/live-filters";
import { Pagination } from "@/components/pagination";
import { clampPage, parsePageSize } from "@/lib/pagination";
import { clock, longDate } from "@/lib/format";
import { displayPhone } from "@/lib/phone";
import { btnCls, cardCls, inputCls, labelCls } from "@/lib/ui";
import { actionProps, advanceText, bookingState } from "./shared";

const CHIP = {
  booked: "bg-brand/15 text-brand-text",
  called: "bg-free/15 text-free",
  live: "bg-warn/15 text-warn",
  done: "bg-raised text-mute",
} as const;

/** Every booking as a table: Upcoming (not over yet, soonest first) or Past (over, done or cancelled, newest first). */
export function ListView({ when, q, stationId, page: wanted, size: wantedSize, now }: { when: "upcoming" | "past"; q: string; stationId: number; page: string | undefined; size: string | undefined; now: number }) {
  const size = parsePageSize(wantedSize);
  const filter = { when, q, stationId: stationId || undefined };
  const total = listBookings(filter, 1, 0, now).total;
  const page = clampPage(wanted, total, size);
  const { rows } = listBookings(filter, size, (page - 1) * size, now);
  const zones = new Map(listZones().map((z) => [z.id, z.name]));
  const stations = listStations();
  const params = (p: number, s: number) => new URLSearchParams({ view: "list", when, ...(q ? { q } : {}), ...(stationId ? { station: String(stationId) } : {}), size: String(s), page: String(p) }).toString();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-line p-0.5" role="group" aria-label="Which bookings">
          {(["upcoming", "past"] as const).map((w) => (
            <Link key={w} href={`/bookings?view=list&when=${w}`} aria-current={when === w ? "page" : undefined} className={`rounded-md px-3.5 py-1.5 text-sm font-semibold capitalize transition ${when === w ? "bg-brand text-on-brand" : "text-silver hover:text-ink"}`}>{w}</Link>
          ))}
        </div>
      </div>

      <LiveFilters action="/bookings" className={`${cardCls} flex flex-wrap items-end gap-3 p-4`}>
        <input type="hidden" name="view" value="list" />
        <input type="hidden" name="when" value={when} />
        <input type="hidden" name="size" value={size} />
        <div className="min-w-56 flex-1">
          <label className={labelCls} htmlFor="bq">Find a booking</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-mute" aria-hidden />
            <input id="bq" name="q" type="search" defaultValue={q} placeholder="Name or phone, e.g. Asha or 98765" className={`${inputCls} pl-9`} />
          </div>
        </div>
        <div className="w-48">
          <label className={labelCls} htmlFor="bs">Station</label>
          <select id="bs" name="station" defaultValue={stationId ? String(stationId) : ""} className={inputCls}>
            <option value="">All stations</option>
            {stations.map((s) => <option key={s.id} value={s.id}>{s.name} ({zones.get(s.zoneId)})</option>)}
          </select>
        </div>
        {(q || stationId > 0) && <Link href={`/bookings?view=list&when=${when}&size=${size}`} className={btnCls}>Clear</Link>}
      </LiveFilters>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-10 text-center text-mute">
          {q || stationId ? "No booking matches this search." : when === "upcoming" ? "No upcoming bookings. Use Add booking to take one." : "No past bookings yet."}
        </p>
      ) : (
        <div className={`${cardCls} overflow-x-auto`}>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-mute">
              <tr className="border-b border-line">
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Station</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Advance</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((b) => {
                const st = bookingState(b, now);
                return (
                  <tr key={b.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3">
                      <Link href={`/bookings?view=day&date=${new Date(b.startAt).toLocaleDateString("en-CA")}`} className="font-semibold text-brand-text hover:underline">{longDate(b.startAt)}</Link>
                      <div className="text-silver">{clock(b.startAt)} to {clock(b.endAt)}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{b.stationName}<div className="text-xs text-mute">{b.zoneName}</div></td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold">{b.name}<div className="text-xs font-normal text-mute">{displayPhone(b.phone)}</div></td>
                    <td className="whitespace-nowrap px-4 py-3 text-silver">{advanceText(b)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${CHIP[st.tone]}`}>{st.label}</span>
                      {b.status === "cancelled" && b.cancelReason && <div className="mt-1 max-w-48 text-xs text-mute">{b.cancelReason}</div>}
                    </td>
                    <td className="px-4 py-3"><BookingActions {...actionProps(b, now)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} pageSize={size} total={total} href={(p, s) => `/bookings?${params(p, s)}`} />
    </div>
  );
}
