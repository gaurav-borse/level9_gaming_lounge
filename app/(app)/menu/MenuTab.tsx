import { ActionForm } from "@/components/action-form";
import { DeleteButton } from "@/components/menu/DeleteButton";
import { listCategories, listMenu } from "@/lib/db/menu";
import { btnCls, btnPrimaryCls, cardCls, inputCls, labelCls } from "@/lib/ui";
import { deleteCategoryAction, deleteItemAction, saveCategoryAction, saveItemAction } from "./actions";

/** Owner only: categories and items. Every item is counted in stock automatically and warns when 5 or fewer are left. */
export function MenuTab() {
  const categories = listCategories();
  const items = listMenu();

  return (
    <div className="space-y-6">
      <ActionForm action={saveCategoryAction} success="Category added" resetOnSuccess className={`${cardCls} flex flex-wrap items-end gap-2 p-4`}>
        <div>
          <label htmlFor="newcat" className={labelCls}>New category</label>
          <input id="newcat" name="name" required maxLength={60} placeholder="Category name, e.g. Drinks" className={`${inputCls} !w-60`} />
        </div>
        <button className={btnPrimaryCls}>Add category</button>
      </ActionForm>

      {categories.length === 0 && <p className="rounded-xl border border-dashed border-line p-8 text-center text-mute">Add a category (Drinks, Snacks…) to start your menu.</p>}

      {categories.map((c) => {
        const mine = items.filter((m) => m.categoryId === c.id);
        return (
          <section key={c.id} className={`${cardCls} space-y-4 p-5`}>
            <div className="flex flex-wrap items-center gap-3">
              <ActionForm action={saveCategoryAction} success="Category saved" className="flex flex-1 flex-wrap items-center gap-3">
                <input type="hidden" name="id" value={c.id} />
                <input name="name" required maxLength={60} aria-label="Category name" placeholder="Category name, e.g. Drinks" defaultValue={c.name} className={`${inputCls} !w-56 font-semibold`} />
                <button className={btnCls}>Save</button>
              </ActionForm>
              <ActionForm action={deleteCategoryAction} success="Category deleted">
                <input type="hidden" name="id" value={c.id} />
                <DeleteButton label="Delete category" confirmText={`Delete "${c.name}"${mine.length ? ` and its ${mine.length} ${mine.length === 1 ? "item" : "items"}` : ""}? Past bills keep their history.`} />
              </ActionForm>
            </div>

            <ul className="space-y-2">
              {mine.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-2">
                  <ActionForm action={saveItemAction} success="Item saved" className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-2">
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="categoryId" value={c.id} />
                    <input name="name" required maxLength={60} aria-label="Item name" placeholder="Item name, e.g. Coke" defaultValue={m.name} className={`${inputCls} !w-48`} />
                    <input name="price" required inputMode="decimal" aria-label="Price in rupees" placeholder="Price in ₹, e.g. 40" defaultValue={(m.pricePaise / 100).toFixed(m.pricePaise % 100 === 0 ? 0 : 2)} className={`${inputCls} !w-40`} />
                    <button className={btnCls}>Save</button>
                  </ActionForm>
                  <ActionForm action={deleteItemAction} success="Item deleted">
                    <input type="hidden" name="id" value={m.id} />
                    <DeleteButton icon label={`Delete ${m.name}`} confirmText={`Delete "${m.name}"? Past bills keep their history.`} />
                  </ActionForm>
                </li>
              ))}
            </ul>

            <ActionForm action={saveItemAction} success="Item added" resetOnSuccess className="flex flex-wrap items-end gap-x-3 gap-y-2 border-t border-line pt-4">
              <input type="hidden" name="categoryId" value={c.id} />
              <div>
                <label htmlFor={`n${c.id}`} className={labelCls}>New item</label>
                <input id={`n${c.id}`} name="name" required maxLength={60} placeholder="Item name, e.g. Coke" className={`${inputCls} !w-48`} />
              </div>
              <div>
                <label htmlFor={`p${c.id}`} className={labelCls}>Price ₹</label>
                <input id={`p${c.id}`} name="price" required inputMode="decimal" placeholder="Price in ₹, e.g. 40" className={`${inputCls} !w-40`} />
              </div>
              <button className={btnPrimaryCls}>Add item</button>
            </ActionForm>
          </section>
        );
      })}

      <p className="text-sm text-mute">
        New items appear in the Stock tab straight away, starting at zero: restock them there. You get a low-stock warning when 5 or fewer are left. GST is the lounge rate from Settings. A price change only affects items added afterwards.
      </p>
    </div>
  );
}
