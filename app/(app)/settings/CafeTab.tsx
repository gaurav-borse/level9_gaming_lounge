import { ActionForm } from "@/components/action-form";
import { Brand } from "@/components/brand";
import { BRAND } from "@/lib/brand";
import { getSettings } from "@/lib/db/settings";
import { btnPrimaryCls, cardCls, inputCls, labelCls } from "@/lib/ui";
import { saveCafeAction } from "./actions";

export function CafeTab() {
  const s = getSettings();
  return (
    <div className="grid max-w-3xl gap-6">
      <section className={`${cardCls} flex items-center gap-5 p-5`}>
        <Brand className="w-40 shrink-0" />
        <div className="min-w-0 text-sm">
          <h2 className="font-display text-xl font-semibold">{BRAND.name}</h2>
          <p className="mt-1 text-silver">{BRAND.address}</p>
          <p className="text-mute">{BRAND.email} · {BRAND.hours}</p>
        </div>
      </section>

      <ActionForm action={saveCafeAction} success="Saved" className={`${cardCls} flex flex-col gap-5 p-6`}>
        <h2 className="font-display text-xl font-semibold">Contact and payments</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="address">Address (shown on invoices)</label>
            <input id="address" name="address" maxLength={200} defaultValue={s["cafe.address"] || BRAND.address} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="phone">Phone</label>
            <input id="phone" name="phone" maxLength={30} defaultValue={s["cafe.phone"]} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="upiId">UPI ID (for payment QR codes)</label>
            <input id="upiId" name="upiId" defaultValue={s["cafe.upiId"]} placeholder="yourname@bank" className={inputCls} />
          </div>
        </div>

        <h2 className="pt-2 font-display text-xl font-semibold">Tax</h2>
        <div className="grid items-end gap-4 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-sm text-silver sm:col-span-1">
            <input type="checkbox" name="gst" defaultChecked={s["gst.enabled"] === "1"} className="size-4 accent-brand" /> Show GST on invoices
          </label>
          <div>
            <label className={labelCls} htmlFor="gstPct">GST % (included in your prices)</label>
            <input id="gstPct" name="gstPct" inputMode="numeric" defaultValue={s["gst.pct"]} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="gstin">GSTIN</label>
            <input id="gstin" name="gstin" maxLength={20} defaultValue={s["cafe.gstin"]} className={inputCls} />
          </div>
        </div>

        <h2 className="pt-2 font-display text-xl font-semibold">Floor rules</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="leadMin">Warn when this many minutes are left</label>
            <input id="leadMin" name="leadMin" inputMode="numeric" defaultValue={s["alert.leadMin"]} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="maxDiscount">Most discount staff can give (%)</label>
            <input id="maxDiscount" name="maxDiscount" inputMode="numeric" defaultValue={s["staff.maxDiscountPct"]} className={inputCls} />
          </div>
        </div>
        <button className={`${btnPrimaryCls} self-start`}>Save changes</button>
      </ActionForm>
    </div>
  );
}
