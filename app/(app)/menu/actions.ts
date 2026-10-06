"use server";
import { act } from "@/lib/action";
import { actor, ownerActor } from "@/lib/session";
import { UserError } from "@/lib/errors";
import { bool, int, oneOf, rupeesToPaise, str } from "@/lib/validate";
import { recordStock, saveCategory, saveItem, setItemActive } from "@/lib/db/menu";

const field = (fd: FormData, k: string) => fd.get(k);
const blank = (v: FormDataEntryValue | null) => typeof v !== "string" || v.trim() === "";

export const saveCategoryAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    const id = blank(field(fd, "id")) ? null : int(field(fd, "id"), "Category");
    saveCategory(id, str(field(fd, "name"), "Category name", { max: 60 }), id === null ? true : bool(field(fd, "active")), me.id);
  });

export const saveItemAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    const id = blank(field(fd, "id")) ? null : int(field(fd, "id"), "Item");
    const track = bool(field(fd, "track"));
    saveItem(
      id,
      {
        categoryId: int(field(fd, "categoryId"), "Category"),
        name: str(field(fd, "name"), "Item name", { max: 60 }),
        pricePaise: rupeesToPaise(field(fd, "price"), "Price"),
        taxPct: blank(field(fd, "taxPct")) ? null : int(field(fd, "taxPct"), "GST %", { min: 0, max: 100 }),
        trackStock: track,
        lowAt: !track || blank(field(fd, "lowAt")) ? null : int(field(fd, "lowAt"), "Low-stock level", { min: 0, max: 100_000 }),
      },
      me.id,
    );
  });

export const setItemActiveAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    setItemActive(int(field(fd, "id"), "Item"), bool(field(fd, "active")), me.id);
  });

/** Restock and wastage are for any signed-in staff; a stock-take (adjust) overwrites the count, so it is owner-only. */
export const stockAction = async (fd: FormData) =>
  act(async () => {
    const kind = oneOf(field(fd, "kind"), ["restock", "wastage", "adjust"] as const, "Stock action");
    const me = kind === "adjust" ? await ownerActor() : await actor();
    const qtyRaw = field(fd, "qty");
    if (blank(qtyRaw)) throw new UserError("Enter a quantity");
    recordStock(int(field(fd, "id"), "Item"), kind, int(qtyRaw, "Quantity", { max: 1_000_000 }), me.id, str(field(fd, "note"), "Note", { max: 120, required: false }));
  });
