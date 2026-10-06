import { ActionForm } from "@/components/action-form";
import { listRates, listZones } from "@/lib/db/catalog";
import type { RateRow } from "@/lib/engine/rates";
import { minToHHMM } from "@/lib/validate";
import { btnCls, btnDangerCls, btnPrimaryCls, cardCls, inputCls, labelCls } from "@/lib/ui";
import { archiveRateAction, saveRateAction } from "./actions";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HINT: Record<string, string> = {
  hourly: "e.g. 150", extra: "e.g. 50 (blank = none)", increment: "e.g. 1", min: "e.g. 15", grace: "e.g. 0", priority: "e.g. 0",
};
const paiseToInput = (p: number) => (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2));

function Num({ name, label, value, w = "!w-24" }: { name: string; label: string; value: string | number; w?: string }) {
  return (
    <div>
      <label className={labelCls} htmlFor={`${name}-${label}`}>{label}</label>
      <input id={`${name}-${label}`} name={name} defaultValue={value} inputMode="decimal" placeholder={HINT[name]} className={`${inputCls} ${w}`} />
    </div>
  );
}

function RateForm({ zoneId, rate }: { zoneId: number; rate?: RateRow }) {
  const mask = rate?.daysMask ?? 127;
  return (
    <ActionForm action={saveRateAction} success={rate ? "Rate saved" : "Rate added"} resetOnSuccess={!rate} className="flex flex-wrap items-end gap-3">
      {rate && <input type="hidden" name="id" value={rate.id} />}
      <input type="hidden" name="zoneId" value={zoneId} />
      <div>
        <label className={labelCls} htmlFor={`rn-${rate?.id ?? "new"}-${zoneId}`}>Name</label>
        <input id={`rn-${rate?.id ?? "new"}-${zoneId}`} name="name" required maxLength={40} defaultValue={rate?.name ?? ""} placeholder="Standard, Happy hour…" className={`${inputCls} !w-40`} />
      </div>
      <Num name="hourly" label="₹ per hour" value={rate ? paiseToInput(rate.hourlyPaise) : ""} />
      <Num name="extra" label="₹ per extra controller" value={rate ? paiseToInput(rate.extraControllerPaise) : ""} w="!w-36" />
      <Num name="increment" label="Bill in steps of (min)" value={rate?.incrementMin ?? 1} w="!w-36" />
      <Num name="min" label="Minimum (min)" value={rate?.minMinutes ?? 15} />
      <Num name="grace" label="Free minutes" value={rate?.graceMin ?? 0} />
      <div>
        <span className={labelCls}>Days</span>
        <div className="flex gap-1">
          {DAYS.map((d, i) => (
            <label key={d} className="cursor-pointer">
              <input type="checkbox" name={`d${i}`} defaultChecked={(mask & (1 << i)) !== 0} className="peer sr-only" />
              <span className="inline-block rounded-md border border-line px-2 py-2 text-xs font-semibold text-mute peer-checked:border-brand peer-checked:bg-brand/15 peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-brand">{d}</span>
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className={labelCls} htmlFor={`rf-${rate?.id ?? "new"}-${zoneId}`}>From</label>
        <input id={`rf-${rate?.id ?? "new"}-${zoneId}`} name="from" placeholder="e.g. 00:00" defaultValue={minToHHMM(rate?.fromMin ?? 0)} pattern="\d{1,2}:\d{2}" className={`${inputCls} !w-24`} />
      </div>
      <div>
        <label className={labelCls} htmlFor={`rt-${rate?.id ?? "new"}-${zoneId}`}>Until</label>
        <input id={`rt-${rate?.id ?? "new"}-${zoneId}`} name="to" placeholder="e.g. 24:00" defaultValue={minToHHMM(rate?.toMin ?? 1440)} pattern="\d{1,2}:\d{2}" className={`${inputCls} !w-24`} />
      </div>
      <Num name="priority" label="Priority" value={rate?.priority ?? 0} w="!w-20" />
      <button className={rate ? btnCls : btnPrimaryCls}>{rate ? "Save" : "Add rate"}</button>
    </ActionForm>
  );
}

export function RatesTab() {
  const zones = listZones();
  const rates = listRates();
  return (
    <div className="space-y-6">
      <p className="text-sm text-silver">
        A rate applies on the days and times you pick. If two rates match at the same moment, the one with the higher <b>priority</b> wins, so a Happy hour rate with priority 5 beats a Standard rate with priority 0. A session keeps the rate it started with. &quot;Until 24:00&quot; means end of day; From later than Until covers overnight.
      </p>
      {zones.map((z) => (
        <section key={z.id} className={`${cardCls} space-y-5 p-5`}>
          <h2 className="font-display text-xl font-semibold">{z.name}</h2>
          {rates.filter((r) => r.zoneId === z.id).map((r) => (
            <div key={r.id} className="flex flex-wrap items-end gap-3 border-b border-line pb-5">
              <div className="min-w-0 flex-1"><RateForm zoneId={z.id} rate={r} /></div>
              <ActionForm action={archiveRateAction} success="Rate removed">
                <input type="hidden" name="id" value={r.id} />
                <button className={btnDangerCls}>Remove</button>
              </ActionForm>
            </div>
          ))}
          {!rates.some((r) => r.zoneId === z.id) && <p className="text-sm text-warn">No rate yet. Stations in this zone can&apos;t be started until you add one.</p>}
          <div>
            <h3 className={labelCls}>Add a rate</h3>
            <RateForm zoneId={z.id} />
          </div>
        </section>
      ))}
    </div>
  );
}
