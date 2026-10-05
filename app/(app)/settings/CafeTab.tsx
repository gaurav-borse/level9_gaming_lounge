import { ActionForm } from "@/components/action-form";
import { Brand } from "@/components/brand";
import { getSettings } from "@/lib/db/settings";
import { btnCls, btnDangerCls, btnPrimaryCls, cardCls, inputCls, labelCls } from "@/lib/ui";
import { removeLogoAction, saveCafeAction, uploadLogoAction } from "./actions";

export function CafeTab() {
  const s = getSettings();
  return (
    <div className="grid max-w-3xl gap-6">
      <ActionForm action={saveCafeAction} success="Saved" className={`${cardCls} space-y-5 p-6`}>
        <h2 className="font-display text-xl font-semibold">Your lounge</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="cafeName">Lounge name</label>
            <input id="cafeName" name="cafeName" required maxLength={60} defaultValue={s["cafe.name"]} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="address">Address (shown on invoices)</label>
            <input id="address" name="address" maxLength={200} defaultValue={s["cafe.address"]} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="phone">Phone</label>
            <input id="phone" name="phone" maxLength={30} defaultValue={s["cafe.phone"]} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="upiId">UPI ID (for payment QR codes)</label>
            <input id="upiId" name="upiId" defaultValue={s["cafe.upiId"]} placeholder="yourname@bank" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="accent">Accent colour</label>
            <input id="accent" name="accent" type="color" defaultValue={s["cafe.accent"]} className="h-10 w-20 cursor-pointer rounded-lg border border-line bg-raised p-1" />
          </div>
        </div>

        <h2 className="pt-2 font-display text-xl font-semibold">Tax</h2>
        <div className="grid items-end gap-4 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-sm text-silver sm:col-span-1">
            <input type="checkbox" name="gst" defaultChecked={s["gst.enabled"] === "1"} className="size-4 accent-[var(--color-brand)]" /> Show GST on invoices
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
        <button className={btnPrimaryCls}>Save changes</button>
      </ActionForm>

      <section className={`${cardCls} space-y-4 p-6`}>
        <h2 className="font-display text-xl font-semibold">Logo</h2>
        <div className="max-w-xs rounded-lg bg-black p-3">
          <Brand name={s["cafe.name"]} logo={s["cafe.logo"]} />
        </div>
        <ActionForm action={uploadLogoAction} success="Logo updated" className="flex flex-wrap items-center gap-3">
          <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" required className="text-sm text-silver file:mr-3 file:rounded-lg file:border file:border-line file:bg-raised file:px-3 file:py-2 file:text-sm file:text-ink" />
          <button className={btnCls}>Upload (PNG, JPG or WebP, up to 900 KB)</button>
        </ActionForm>
        {s["cafe.logo"] && (
          <ActionForm action={removeLogoAction} success="Logo removed">
            <button className={btnDangerCls}>Remove logo</button>
          </ActionForm>
        )}
      </section>
    </div>
  );
}
