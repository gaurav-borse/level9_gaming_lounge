import Link from "next/link";
import { connection } from "next/server";
import { requirePage } from "@/lib/session";
import { listStations, listZones } from "@/lib/db/catalog";
import { ActionForm } from "@/components/action-form";
import { BookerFields } from "@/components/bookings/BookerFields";
import { AdvanceFields } from "@/components/bookings/AdvanceFields";
import { DialogButton } from "@/components/dialog-button";
import { dayStart } from "@/lib/bills-filter";
import { dayKeyOf } from "@/lib/booking-time";
import { btnPrimaryCls, inputCls, labelCls } from "@/lib/ui";
import { addBookingAction } from "./actions";
import { DayView } from "./DayView";
import { ListView } from "./ListView";
import { MonthView } from "./MonthView";

type Params = { view?: string; when?: string; date?: string; month?: string; q?: string; station?: string; page?: string; size?: string };

const VIEWS = [["list", "List"], ["day", "Day"], ["month", "Month"]] as const;

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await connection(); // "now" is read below: never freeze it at build time
  await requirePage("bookings");
  const p = await searchParams;
  const now = new Date().getTime();
  const view = p.view === "day" || p.view === "month" ? p.view : "list";
  const today = dayStart(dayKeyOf(now)) as number;
  const day = dayStart(p.date) ?? today;
  const [y, m] = /^(\d{4})-(\d{2})$/.test(p.month ?? "") ? (p.month as string).split("-").map(Number) : [new Date(now).getFullYear(), new Date(now).getMonth() + 1];
  const zones = listZones();
  const stations = listStations();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold tracking-wide">Slot booking</h1>
        <DialogButton label="Add booking" title="Add a booking">
          <ActionForm action={addBookingAction} success="Booking added. Send the confirmation from the WhatsApp button at the top." resetOnSuccess className="flex flex-col gap-4">
            <BookerFields />
            <div>
              <label className={labelCls} htmlFor="bk-station">Station</label>
              <select id="bk-station" name="stationId" required defaultValue="" className={inputCls}>
                <option value="" disabled>Choose a station</option>
                {zones.map((z) => (
                  <optgroup key={z.id} label={z.name}>
                    {stations.filter((s) => s.zoneId === z.id).map((s) => <option key={s.id} value={s.id} disabled={s.maintenance}>{s.name}{s.maintenance ? " (maintenance)" : ""}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className={labelCls} htmlFor="bk-date">Date</label>
                <input id="bk-date" name="date" type="date" required min={dayKeyOf(now)} defaultValue={view === "day" ? dayKeyOf(day) : dayKeyOf(now)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="bk-start">From</label>
                <input id="bk-start" name="start" type="time" required className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="bk-end">To</label>
                <input id="bk-end" name="end" type="time" required className={inputCls} />
              </div>
            </div>
            <p className="-mt-2 text-xs text-mute">If it ends after midnight, just enter the later time, for example 11:00 pm to 1:00 am.</p>
            <AdvanceFields />
            <button className={btnPrimaryCls}>Add booking</button>
          </ActionForm>
        </DialogButton>
      </div>

      <nav aria-label="Views" className="inline-flex rounded-lg border border-line p-0.5">
        {VIEWS.map(([v, label]) => (
          <Link key={v} href={`/bookings?view=${v}`} aria-current={view === v ? "page" : undefined} className={`rounded-md px-4 py-1.5 text-sm font-semibold transition ${view === v ? "bg-brand text-on-brand" : "text-silver hover:text-ink"}`}>{label}</Link>
        ))}
      </nav>

      {view === "day" && <DayView day={day} now={now} />}
      {view === "month" && <MonthView year={y} month={m - 1} now={now} />}
      {view === "list" && <ListView when={p.when === "past" ? "past" : "upcoming"} q={(p.q ?? "").slice(0, 60)} stationId={Number(p.station) || 0} page={p.page} size={p.size} now={now} />}
    </div>
  );
}
