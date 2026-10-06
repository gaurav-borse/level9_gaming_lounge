import { all, get, run, tx, audit } from "./index.ts";
import { UserError } from "../errors.ts";
import { getSetting } from "./settings.ts";
import { stockStatus } from "../stock.ts";

export type MenuCategory = { id: number; name: string; active: boolean; sort: number };
export type MenuItem = {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  pricePaise: number;
  taxPct: number | null; // null = follow the lounge GST %
  trackStock: boolean;
  lowAt: number | null;
  active: boolean;
  onHand: number | null; // null when stock is not tracked
};

type RawItem = Omit<MenuItem, "trackStock" | "active"> & { trackStock: number; active: number };
const toItem = (r: RawItem): MenuItem => ({ ...r, trackStock: r.trackStock === 1, active: r.active === 1, onHand: r.trackStock === 1 ? (r.onHand ?? 0) : null });

const ITEM_SQL = `SELECT m.id, m.category_id AS categoryId, c.name AS categoryName, m.name, m.price_paise AS pricePaise,
    m.tax_pct AS taxPct, m.track_stock AS trackStock, m.low_at AS lowAt, m.active,
    (SELECT COALESCE(SUM(delta), 0) FROM stock_moves WHERE item_id = m.id) AS onHand
  FROM menu_items m JOIN menu_categories c ON c.id = m.category_id`;

// ---- categories ----
export function listCategories(includeInactive = false): MenuCategory[] {
  return all<{ id: number; name: string; active: number; sort: number }>(
    `SELECT id, name, active, sort FROM menu_categories ${includeInactive ? "" : "WHERE active = 1"} ORDER BY sort, id`,
  ).map((c) => ({ ...c, active: c.active === 1 }));
}

function cleanName(v: string, label: string): string {
  const s = v.trim();
  if (!s) throw new UserError(`${label} is required`);
  if (s.length > 60) throw new UserError(`${label} is too long (max 60 characters)`);
  return s;
}

export function saveCategory(id: number | null, name: string, active: boolean, staffId: string, now = Date.now()): number {
  const n = cleanName(name, "Category name");
  return tx(() => {
    if (id === null) {
      const next = (get<{ n: number }>("SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM menu_categories")?.n) ?? 1;
      const newId = Number(run("INSERT INTO menu_categories (name, sort) VALUES (?, ?)", n, next).lastInsertRowid);
      audit(staffId, "menu.category.create", n, now);
      return newId;
    }
    if (!get("SELECT 1 AS x FROM menu_categories WHERE id = ?", id)) throw new UserError("Category not found");
    run("UPDATE menu_categories SET name = ?, active = ? WHERE id = ?", n, active ? 1 : 0, id);
    audit(staffId, "menu.category.update", `${id}: ${n}${active ? "" : " (hidden)"}`, now);
    return id;
  });
}

// ---- items ----
export type ItemInput = { categoryId: number; name: string; pricePaise: number; taxPct: number | null; trackStock: boolean; lowAt: number | null };

function validateItem(i: ItemInput): ItemInput {
  const name = cleanName(i.name, "Item name");
  if (!Number.isInteger(i.pricePaise) || i.pricePaise < 0 || i.pricePaise > 10_000_000) throw new UserError("Price is not valid");
  if (i.taxPct !== null && (!Number.isInteger(i.taxPct) || i.taxPct < 0 || i.taxPct > 100)) throw new UserError("GST % must be between 0 and 100");
  if (i.lowAt !== null && (!Number.isInteger(i.lowAt) || i.lowAt < 0 || i.lowAt > 100_000)) throw new UserError("Low-stock level must be a whole number");
  if (!get("SELECT 1 AS x FROM menu_categories WHERE id = ?", i.categoryId)) throw new UserError("Choose a category");
  return { ...i, name, lowAt: i.trackStock ? i.lowAt : null };
}

export function saveItem(id: number | null, input: ItemInput, staffId: string, now = Date.now()): number {
  const i = validateItem(input);
  return tx(() => {
    if (id === null) {
      const next = (get<{ n: number }>("SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM menu_items WHERE category_id = ?", i.categoryId)?.n) ?? 1;
      const newId = Number(
        run(
          "INSERT INTO menu_items (category_id, name, price_paise, tax_pct, track_stock, low_at, sort) VALUES (?,?,?,?,?,?,?)",
          i.categoryId, i.name, i.pricePaise, i.taxPct, i.trackStock ? 1 : 0, i.lowAt, next,
        ).lastInsertRowid,
      );
      audit(staffId, "menu.item.create", `${i.name} @ ${i.pricePaise} paise`, now);
      return newId;
    }
    if (!get("SELECT 1 AS x FROM menu_items WHERE id = ?", id)) throw new UserError("Item not found");
    run(
      "UPDATE menu_items SET category_id = ?, name = ?, price_paise = ?, tax_pct = ?, track_stock = ?, low_at = ? WHERE id = ?",
      i.categoryId, i.name, i.pricePaise, i.taxPct, i.trackStock ? 1 : 0, i.lowAt, id,
    );
    audit(staffId, "menu.item.update", `${id}: ${i.name} @ ${i.pricePaise} paise`, now);
    return id;
  });
}

/** Items are hidden, never deleted, so old tabs and bills keep their history. */
export function setItemActive(id: number, active: boolean, staffId: string, now = Date.now()): void {
  if (!get("SELECT 1 AS x FROM menu_items WHERE id = ?", id)) throw new UserError("Item not found");
  run("UPDATE menu_items SET active = ? WHERE id = ?", active ? 1 : 0, id);
  audit(staffId, active ? "menu.item.show" : "menu.item.hide", String(id), now);
}

export function listMenu(includeInactive = false): MenuItem[] {
  return all<RawItem>(
    `${ITEM_SQL} ${includeInactive ? "" : "WHERE m.active = 1 AND c.active = 1"} ORDER BY c.sort, c.id, m.sort, m.id`,
  ).map(toItem);
}

export function getMenuItem(id: number): MenuItem | undefined {
  const r = get<RawItem>(`${ITEM_SQL} WHERE m.id = ?`, id);
  return r ? toItem(r) : undefined;
}

/** The GST % a line is billed at. GST off means 0 everywhere; otherwise an item's own rate, else the lounge rate. */
export function lineTaxPct(itemId: number | null): number {
  if (getSetting("gst.enabled") !== "1") return 0;
  const lounge = Number(getSetting("gst.pct"));
  if (itemId === null) return lounge;
  return get<{ t: number | null }>("SELECT tax_pct AS t FROM menu_items WHERE id = ?", itemId)?.t ?? lounge;
}

// ---- stock ----
export type StockMove = { id: number; delta: number; reason: string; note: string; staffId: string; at: number; billId: number | null };

export type StockKind = "restock" | "wastage" | "adjust";

/** restock adds `qty`, wastage removes `qty`, adjust sets the on-hand count to `qty` (a stock-take). */
export function recordStock(itemId: number, kind: StockKind, qty: number, staffId: string, note: string, now = Date.now()): void {
  if (!Number.isInteger(qty) || qty < 0 || qty > 1_000_000 || (kind !== "adjust" && qty < 1)) {
    throw new UserError(kind === "adjust" ? "Count must be a whole number, zero or more" : "Quantity must be a whole number, 1 or more");
  }
  tx(() => {
    const item = getMenuItem(itemId);
    if (!item) throw new UserError("Item not found");
    if (!item.trackStock) throw new UserError(`${item.name} does not track stock. Turn tracking on in the Menu tab first.`);
    const delta = kind === "restock" ? qty : kind === "wastage" ? -qty : qty - (item.onHand ?? 0);
    if (delta === 0) throw new UserError(`${item.name} already shows ${qty}`);
    run("INSERT INTO stock_moves (item_id, delta, reason, staff_id, note, at) VALUES (?,?,?,?,?,?)", itemId, delta, kind, staffId, note.trim().slice(0, 120), now);
    audit(staffId, `stock.${kind}`, `${item.name}: ${delta > 0 ? "+" : ""}${delta}${note.trim() ? ` (${note.trim().slice(0, 120)})` : ""}`, now);
  });
}

export const stockHistory = (itemId: number, limit = 30): StockMove[] =>
  all<StockMove>(
    "SELECT id, delta, reason, note, staff_id AS staffId, at, bill_id AS billId FROM stock_moves WHERE item_id = ? ORDER BY id DESC LIMIT ?",
    itemId, limit,
  );

/** Active items that are counted, for the Stock tab. */
export const listStock = (): MenuItem[] => listMenu(true).filter((m) => m.active && m.trackStock);

/** Tracked, active items that are low or out: the number on the sidebar badge. */
export function lowStockCount(): number {
  return listStock().filter((m) => stockStatus(m.trackStock, m.onHand, m.lowAt) !== "ok").length;
}

/** Called inside the bill transaction: each tracked item on the bill leaves stock once. */
export function deductForBill(billId: number, staffId: string, now: number): void {
  const rows = all<{ itemId: number; qty: number }>(
    `SELECT bl.item_id AS itemId, SUM(bl.qty) AS qty FROM bill_lines bl JOIN menu_items m ON m.id = bl.item_id
     WHERE bl.bill_id = ? AND m.track_stock = 1 GROUP BY bl.item_id`,
    billId,
  );
  for (const r of rows) {
    run("INSERT INTO stock_moves (item_id, delta, reason, bill_id, staff_id, at) VALUES (?,?,?,?,?,?)", r.itemId, -r.qty, "sale", billId, staffId, now);
  }
}

/** Voiding a bill puts back exactly what that bill took out. */
export function restoreForBill(billId: number, staffId: string, now: number): void {
  const rows = all<{ itemId: number; qty: number }>(
    "SELECT item_id AS itemId, -SUM(delta) AS qty FROM stock_moves WHERE bill_id = ? AND reason = 'sale' GROUP BY item_id",
    billId,
  );
  for (const r of rows) {
    if (r.qty > 0) run("INSERT INTO stock_moves (item_id, delta, reason, bill_id, staff_id, at) VALUES (?,?,?,?,?,?)", r.itemId, r.qty, "void", billId, staffId, now);
  }
}
