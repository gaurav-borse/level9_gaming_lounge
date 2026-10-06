import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/db/settings";
import { listStock, stockHistory } from "@/lib/db/menu";
import { sortByStockStatus, stockStatus } from "@/lib/stock";
import { StockRow } from "@/components/menu/StockRow";
import { MenuTab } from "./MenuTab";

export default async function MenuPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireUser();
  const tab = (await searchParams).tab === "menu" && me.role === "owner" ? "menu" : "stock";
  const tabs = [{ id: "stock", label: "Stock" }, ...(me.role === "owner" ? [{ id: "menu", label: "Menu" }] : [])];
  const cafe = getSettings();

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold tracking-wide">Menu &amp; stock</h1>
      {tabs.length > 1 && (
        <nav aria-label="Menu sections" className="flex gap-1 border-b border-line">
          {tabs.map((t) => (
            <Link
              key={t.id}
              href={`/menu?tab=${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition ${tab === t.id ? "border-brand text-ink" : "border-transparent text-mute hover:text-ink"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      )}
      {tab === "menu" ? <MenuTab gstOn={cafe["gst.enabled"] === "1"} gstPct={cafe["gst.pct"]} /> : <StockTab role={me.role} />}
    </div>
  );
}

function StockTab({ role }: { role: "owner" | "staff" }) {
  const items = sortByStockStatus(listStock().map((m) => ({ ...m, status: stockStatus(m.trackStock, m.onHand, m.lowAt) })));
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line p-10 text-center text-mute">
        No items are counted yet. {role === "owner" ? "Open the Menu tab, add items and tick “Count stock”." : "Ask the owner to turn on stock counting for items."}
      </p>
    );
  }
  return (
    <ul className="max-w-4xl space-y-3">
      {items.map((m) => (
        <StockRow key={m.id} id={m.id} name={m.name} category={m.categoryName} onHand={m.onHand ?? 0} lowAt={m.lowAt} history={stockHistory(m.id, 10)} role={role} />
      ))}
    </ul>
  );
}
