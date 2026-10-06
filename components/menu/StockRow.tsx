"use client";
import { useState } from "react";
import { CircleAlert, CircleCheck, PackageX } from "lucide-react";
import { useCall } from "@/lib/useCall";
import { stockAction } from "@/app/(app)/menu/actions";
import { dateTime } from "@/lib/format";
import { stockStatus } from "@/lib/stock";
import { btnCls, inputCls } from "@/lib/ui";

type Move = { id: number; delta: number; reason: string; note: string; at: number };

const CHIP = {
  ok: { label: "In stock", icon: CircleCheck, cls: "bg-free/15 text-free" },
  low: { label: "Low", icon: CircleAlert, cls: "bg-warn/15 text-warn" },
  out: { label: "Out", icon: PackageX, cls: "bg-over/15 text-over" },
} as const;

/** One counted item: its on-hand number, restock/wastage (any staff), stock-take (owner), and its recent history. */
export function StockRow({ id, name, category, onHand, lowAt, history, role }: {
  id: number;
  name: string;
  category: string;
  onHand: number;
  lowAt: number | null;
  history: Move[];
  role: "owner" | "staff";
}) {
  const { call, pending } = useCall();
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const status = stockStatus(true, onHand, lowAt);
  const chip = status === "untracked" ? null : CHIP[status];

  const send = (kind: "restock" | "wastage" | "adjust") => {
    const fd = new FormData();
    fd.set("id", String(id));
    fd.set("kind", kind);
    fd.set("qty", qty);
    fd.set("note", note);
    call(() => stockAction(fd), { ok: kind === "restock" ? "Restocked" : kind === "wastage" ? "Wastage recorded" : "Count saved", onOk: () => { setQty(""); setNote(""); } });
  };

  return (
    <li className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-40 flex-1">
          <p className="font-semibold">{name}</p>
          <p className="text-xs text-mute">{category}{lowAt !== null ? ` · low at ${lowAt}` : ""}</p>
        </div>
        <div className="text-right">
          <p className="tnum font-display text-3xl font-bold leading-none">{onHand}</p>
          {chip && (
            <span className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${chip.cls}`}>
              <chip.icon className="size-3.5" aria-hidden />{chip.label}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label={`Quantity for ${name}`} inputMode="numeric" placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} className={`${inputCls} !w-20`} />
          <input aria-label={`Note for ${name}`} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} className={`${inputCls} !w-44`} />
          <button type="button" disabled={pending || !qty} className={btnCls} onClick={() => send("restock")}>Restock</button>
          <button type="button" disabled={pending || !qty} className={btnCls} onClick={() => send("wastage")}>Wastage</button>
          {role === "owner" && <button type="button" disabled={pending || !qty} className={btnCls} onClick={() => send("adjust")} title="Set the count to the number you typed">Set count</button>}
        </div>
      </div>
      {history.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-mute hover:text-ink">Recent changes</summary>
          <ul className="mt-2 divide-y divide-line">
            {history.map((m) => (
              <li key={m.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span className="capitalize">{m.reason}{m.note ? ` · ${m.note}` : ""}</span>
                <span className="tnum text-mute">{m.delta > 0 ? "+" : ""}{m.delta} · {dateTime(m.at)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}
