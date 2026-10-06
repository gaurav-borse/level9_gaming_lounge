import { ActionForm } from "@/components/action-form";
import { ZONE_KINDS, listStations, listZones } from "@/lib/db/catalog";
import { btnCls, btnDangerCls, btnPrimaryCls, cardCls, inputCls } from "@/lib/ui";
import { archiveStationAction, archiveZoneAction, createStationAction, createZoneAction, updateStationAction, updateZoneAction } from "./actions";

const KIND_LABEL: Record<string, string> = { pool: "Pool / snooker", ps5: "PS5 / console", pc: "PC gaming", sim: "Sim racing", vr: "VR", custom: "Other" };

function KindSelect({ value }: { value: string }) {
  return (
    <select name="kind" aria-label="Zone type" defaultValue={value} className={`${inputCls} !w-44`}>
      {ZONE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
    </select>
  );
}

export function ZonesTab() {
  const zones = listZones();
  const stations = listStations();
  return (
    <div className="space-y-6">
      <ActionForm action={createZoneAction} success="Zone added" resetOnSuccess className={`${cardCls} flex flex-wrap items-end gap-2 p-4`}>
        <input name="name" required maxLength={40} aria-label="New zone name" placeholder="New zone name, e.g. VR Corner" className={`${inputCls} !w-64`} />
        <KindSelect value="custom" />
        <button className={btnPrimaryCls}>Add zone</button>
      </ActionForm>

      {zones.map((z) => (
        <section key={z.id} className={`${cardCls} space-y-4 p-5`}>
          <div className="flex flex-wrap items-center gap-2">
            <ActionForm action={updateZoneAction} success="Zone saved" className="flex flex-1 flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={z.id} />
              <input name="name" required maxLength={40} aria-label="Zone name" placeholder="Zone name, e.g. Pool Tables" defaultValue={z.name} className={`${inputCls} !w-56 font-semibold`} />
              <KindSelect value={z.kind} />
              <button className={btnCls}>Save</button>
            </ActionForm>
            <ActionForm action={archiveZoneAction} success="Zone removed">
              <input type="hidden" name="id" value={z.id} />
              <button className={btnDangerCls}>Remove zone</button>
            </ActionForm>
          </div>

          <ul className="space-y-2">
            {stations.filter((s) => s.zoneId === z.id).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2">
                <ActionForm action={updateStationAction} success="Station saved" className="flex flex-1 flex-wrap items-center gap-3">
                  <input type="hidden" name="id" value={s.id} />
                  <input name="name" required maxLength={40} aria-label="Station name" placeholder="Station name, e.g. Pool 1" defaultValue={s.name} className={`${inputCls} !w-44`} />
                  <label className="flex items-center gap-2 text-sm text-silver">
                    <input type="checkbox" name="maintenance" defaultChecked={s.maintenance} className="size-4 accent-[var(--color-brand)]" /> Under maintenance
                  </label>
                  <button className={btnCls}>Save</button>
                </ActionForm>
                <ActionForm action={archiveStationAction} success="Station removed">
                  <input type="hidden" name="id" value={s.id} />
                  <button className={btnDangerCls}>Remove</button>
                </ActionForm>
              </li>
            ))}
          </ul>

          <ActionForm action={createStationAction} success="Station added" resetOnSuccess className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <input type="hidden" name="zoneId" value={z.id} />
            <input name="name" required maxLength={40} aria-label={`New station in ${z.name}`} placeholder="New station name, e.g. PS5 2" className={`${inputCls} !w-52`} />
            <button className={btnCls}>Add station</button>
          </ActionForm>
        </section>
      ))}
    </div>
  );
}
