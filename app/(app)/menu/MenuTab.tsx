import { ActionForm } from "@/components/action-form";
import { listCategories, listMenu } from "@/lib/db/menu";
import { btnCls, btnPrimaryCls, cardCls, inputCls, labelCls } from "@/lib/ui";
import { saveCategoryAction, saveItemAction, setItemActiveAction } from "./actions";

const Check = ({ name, label, checked = false }: { name: string; label: string; checked?: boolean }) => (
  <label className="flex items-center gap-2 text-sm text-silver">
    <input type="checkbox" name={name} defaultChecked={checked} className="size-4 accent-[var(--color-brand)]" /> {label}
  </label>
);

/** Owner only: categories and items, with price, GST % and whether stock is counted. Items are hidden, never deleted. */
export function MenuTab({ gstOn, gstPct }: { gstOn: boolean; gstPct: string }) {
  const categories = listCategories(true);
  const items = listMenu(true);

  return (
    <div className="max-w-4xl space-y-6">
      <ActionForm action={saveCategoryAction} success="Category added" resetOnSuccess className={`${cardCls} flex flex-wrap items-end gap-2 p-4`}>
        <div>
          <label htmlFor="newcat" className={labelCls}>New category</label>
          <input id="newcat" name="name" required maxLength={60} placeholder="e.g. Drinks" className={`${inputCls} !w-60`} />
        </div>
        <button className={btnPrimaryCls}>Add category</button>
      </ActionForm>

      {categories.length === 0 && <p className="rounded-xl border border-dashed border-line p-8 text-center text-mute">Add a category (Drinks, Snacks…) to start your menu.</p>}

      {categories.map((c) => (
        <section key={c.id} className={`${cardCls} space-y-4 p-5 ${c.active ? "" : "opacity-70"}`}>
          <ActionForm action={saveCategoryAction} success="Category saved" className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={c.id} />
            <input name="name" required maxLength={60} aria-label="Category name" defaultValue={c.name} className={`${inputCls} !w-56 font-semibold`} />
            <Check name="active" label="Shown on the menu" checked={c.active} />
            <button className={btnCls}>Save</button>
          </ActionForm>

          <ul className="space-y-2">
            {items.filter((m) => m.categoryId === c.id).map((m) => (
              <li key={m.id} className={`flex flex-wrap items-center gap-2 ${m.active ? "" : "opacity-60"}`}>
                <ActionForm action={saveItemAction} success="Item saved" className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-2">
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="categoryId" value={c.id} />
                  <input name="name" required maxLength={60} aria-label="Item name" defaultValue={m.name} className={`${inputCls} !w-44`} />
                  <input name="price" required inputMode="decimal" aria-label="Price in rupees" defaultValue={(m.pricePaise / 100).toFixed(m.pricePaise % 100 === 0 ? 0 : 2)} className={`${inputCls} !w-24`} />
                  <input name="taxPct" inputMode="numeric" aria-label="GST percent" placeholder={gstOn ? `${gstPct}%` : "off"} defaultValue={m.taxPct ?? ""} className={`${inputCls} !w-20`} />
                  <Check name="track" label="Count stock" checked={m.trackStock} />
                  <input name="lowAt" inputMode="numeric" aria-label="Low-stock level" placeholder="Low at" defaultValue={m.lowAt ?? ""} className={`${inputCls} !w-24`} />
                  <button className={btnCls}>Save</button>
                </ActionForm>
                <ActionForm action={setItemActiveAction} success={m.active ? "Item hidden" : "Item shown"}>
                  <input type="hidden" name="id" value={m.id} />
                  {!m.active && <input type="hidden" name="active" value="on" />}
                  <button className={btnCls}>{m.active ? "Hide" : "Show"}</button>
                </ActionForm>
              </li>
            ))}
          </ul>

          <ActionForm action={saveItemAction} success="Item added" resetOnSuccess className="flex flex-wrap items-end gap-x-3 gap-y-2 border-t border-line pt-4">
            <input type="hidden" name="categoryId" value={c.id} />
            <div>
              <label htmlFor={`n${c.id}`} className={labelCls}>New item</label>
              <input id={`n${c.id}`} name="name" required maxLength={60} placeholder="e.g. Coke" className={`${inputCls} !w-44`} />
            </div>
            <div>
              <label htmlFor={`p${c.id}`} className={labelCls}>Price ₹</label>
              <input id={`p${c.id}`} name="price" required inputMode="decimal" placeholder="40" className={`${inputCls} !w-24`} />
            </div>
            <div>
              <label htmlFor={`t${c.id}`} className={labelCls}>GST %</label>
              <input id={`t${c.id}`} name="taxPct" inputMode="numeric" placeholder={gstOn ? `${gstPct}% (lounge)` : "off"} className={`${inputCls} !w-28`} />
            </div>
            <Check name="track" label="Count stock" />
            <div>
              <label htmlFor={`l${c.id}`} className={labelCls}>Low at</label>
              <input id={`l${c.id}`} name="lowAt" inputMode="numeric" placeholder="5" className={`${inputCls} !w-20`} />
            </div>
            <button className={btnPrimaryCls}>Add item</button>
          </ActionForm>
        </section>
      ))}

      <p className="text-sm text-mute">
        {gstOn ? `Leave GST % blank to use the lounge rate (${gstPct}%).` : "GST is off in Settings, so no tax is added to any item."} A hidden item disappears from the menu but stays on old bills.
        Prices are what customers pay; a price change only affects items added afterwards.
      </p>
    </div>
  );
}
