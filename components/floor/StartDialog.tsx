"use client";
import { useEffect, useState } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { Modal } from "@/components/modal";
import { useCall } from "@/lib/useCall";
import { useToast } from "@/components/toast";
import { createCustomerAction, searchCustomersAction, startSessionAction } from "@/app/(app)/actions";
import { btnCls, btnPrimaryCls, inputCls, labelCls } from "@/lib/ui";
import { rupees } from "@/lib/format";
import type { PackageRow } from "@/lib/db/catalog";
import type { Customer } from "@/lib/db/customers";

type Mode = "open" | "fixed" | "prepaid" | "package";
type Pick = { id: number; name: string };

export function StartDialog({ stationName, stationId, packages, onClose }: {
  stationName: string;
  stationId: number;
  packages: PackageRow[]; // already limited to this station's zone
  onClose: () => void;
}) {
  const { call, pending } = useCall();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("open");
  const [minutes, setMinutes] = useState("60");
  const [rupeesIn, setRupeesIn] = useState("");
  const [method, setMethod] = useState("cash");
  const [packageId, setPackageId] = useState(packages[0]?.id ?? 0);
  const [players, setPlayers] = useState("1");
  const [customer, setCustomer] = useState<Pick | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Customer[]>([]);
  const [adding, setAdding] = useState(false);
  const [nName, setNName] = useState("");
  const [nPhone, setNPhone] = useState("");
  const [nConsent, setNConsent] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(async () => {
      const r = await searchCustomersAction(q);
      if (r.ok) setFound(r.data);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const shownFound = q.trim().length < 2 ? [] : found;
  const modes: [Mode, string][] = [["open", "Open (stopwatch)"], ["fixed", "Fixed time"], ["prepaid", "Prepaid"], ...(packages.length ? ([["package", "Package"]] as [Mode, string][]) : [])];

  async function addCustomer() {
    const r = await createCustomerAction(nName, nPhone, nConsent);
    if (!r.ok) return toast("err", r.error);
    setCustomer(r.data);
    setAdding(false);
    setQ("");
  }

  return (
    <Modal open onClose={onClose} title={`Start · ${stationName}`}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          call(
            () => startSessionAction({ stationId, mode, players, customerId: customer?.id ?? null, minutes, packageId, rupees: rupeesIn, method }),
            { ok: `${stationName} started`, onOk: onClose },
          );
        }}
      >
        <div>
          <span className={labelCls}>How will they pay for time?</span>
          <div className="grid grid-cols-2 gap-2">
            {modes.map(([m, label]) => (
              <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className={`${btnCls} ${mode === m ? "border-brand bg-brand/10 text-ink" : ""}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {mode === "fixed" && (
          <div>
            <label className={labelCls} htmlFor="mins">Minutes</label>
            <div className="mb-2 flex flex-wrap gap-2">
              {[30, 60, 90, 120, 180].map((m) => (
                <button key={m} type="button" onClick={() => setMinutes(String(m))} className={`${btnCls} !px-3 !py-1.5 ${minutes === String(m) ? "border-brand" : ""}`}>
                  {m}
                </button>
              ))}
            </div>
            <input id="mins" className={inputCls} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </div>
        )}

        {mode === "prepaid" && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls} htmlFor="adv">Amount paid now (₹)</label>
              <input id="adv" className={inputCls} inputMode="decimal" value={rupeesIn} onChange={(e) => setRupeesIn(e.target.value)} placeholder="150" />
            </div>
            <div>
              <label className={labelCls} htmlFor="adm">Paid by</label>
              <select id="adm" className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
              </select>
            </div>
          </div>
        )}

        {mode === "package" && (
          <div>
            <label className={labelCls} htmlFor="pkg">Package</label>
            <select id="pkg" className={inputCls} value={packageId} onChange={(e) => setPackageId(Number(e.target.value))}>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.minutes} min · {rupees(p.pricePaise)}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className={labelCls} htmlFor="players">Players / controllers</label>
          <input id="players" className={`${inputCls} max-w-28`} inputMode="numeric" value={players} onChange={(e) => setPlayers(e.target.value)} />
        </div>

        <div>
          <span className={labelCls}>Customer</span>
          {customer ? (
            <div className="flex items-center justify-between rounded-lg border border-line bg-raised px-3 py-2 text-sm">
              {customer.name}
              <button type="button" aria-label="Remove customer" onClick={() => setCustomer(null)} className="text-mute hover:text-ink">
                <X className="size-4" />
              </button>
            </div>
          ) : adding ? (
            <div className="space-y-2 rounded-lg border border-line p-3">
              <input className={inputCls} placeholder="Name" value={nName} onChange={(e) => setNName(e.target.value)} />
              <input className={inputCls} placeholder="Phone (optional)" inputMode="tel" value={nPhone} onChange={(e) => setNPhone(e.target.value)} />
              <label className="flex items-center gap-2 text-sm text-silver">
                <input type="checkbox" checked={nConsent} onChange={(e) => setNConsent(e.target.checked)} className="size-4 accent-[var(--color-brand)]" />
                OK to message them on WhatsApp
              </label>
              <div className="flex gap-2">
                <button type="button" className={btnPrimaryCls} onClick={addCustomer}>Save customer</button>
                <button type="button" className={btnCls} onClick={() => setAdding(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-mute" />
                <input className={`${inputCls} pl-9`} placeholder="Walk-in. Type to find a regular…" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              {shownFound.length > 0 && (
                <ul className="mt-1 overflow-hidden rounded-lg border border-line">
                  {shownFound.map((c) => (
                    <li key={c.id}>
                      <button type="button" className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-raised" onClick={() => { setCustomer({ id: c.id, name: c.name }); setQ(""); }}>
                        {c.name}
                        <span className="text-mute">{c.phone ?? ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" onClick={() => setAdding(true)} className="mt-2 inline-flex items-center gap-1.5 text-sm text-silver hover:text-ink">
                <UserPlus className="size-4" /> New customer
              </button>
            </>
          )}
        </div>

        <button type="submit" disabled={pending} className={`${btnPrimaryCls} w-full !py-3 text-base`}>
          {pending ? "Starting…" : "Start session"}
        </button>
      </form>
    </Modal>
  );
}
