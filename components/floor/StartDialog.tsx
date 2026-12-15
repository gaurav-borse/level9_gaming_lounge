"use client";
import { useEffect, useState } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { Modal } from "@/components/modal";
import { useCall } from "@/lib/useCall";
import { useToast } from "@/components/toast";
import { useNow } from "@/lib/useNow";
import { createCustomerAction, rateQuoteAction, searchCustomersAction, startSessionAction, stationBookingsAction } from "@/app/(app)/actions";
import { btnCls, btnPrimaryCls, inputCls, labelCls } from "@/lib/ui";
import type { Customer } from "@/lib/db/customers";
import { clock, rupees } from "@/lib/format";

type Pick = { id: number; name: string };
type Slot = { id: number; name: string; startAt: number; endAt: number; customer: Pick | null };

const slotMinutes = (s: Slot) => Math.min(1440, Math.max(1, Math.round((s.endAt - s.startAt) / 60_000)));

/** What the controllers cost, in words: the price per hour and per extra controller, and the total for the minutes chosen. */
function controllerNote(q: { hourlyPaise: number; extraControllerPaise: number }, players: number, minutes: number): string {
  const extra = Number.isInteger(players) && players > 1 ? players - 1 : 0;
  if (q.extraControllerPaise === 0) return extra > 0 ? "No extra-controller price is set for this zone, so extra controllers are free. The owner can set one under Settings > Rates." : `${rupees(q.hourlyPaise)}/hr. No extra-controller price is set, so extra controllers are free.`;
  const base = `${rupees(q.hourlyPaise)}/hr, plus ${rupees(q.extraControllerPaise)}/hr for each extra controller.`;
  if (extra === 0 || !Number.isInteger(minutes) || minutes < 1) return base;
  return `${base} ${extra} extra: ${rupees(Math.round((q.hourlyPaise + q.extraControllerPaise * extra) * minutes / 60))} for ${minutes} minutes.`;
}

export function StartDialog({ stationName, stationId, onClose }: {
  stationName: string;
  stationId: number;
  onClose: () => void;
}) {
  const { call, pending } = useCall();
  const toast = useToast();
  const [minutes, setMinutes] = useState("60");
  const [players, setPlayers] = useState("1");
  const [customer, setCustomer] = useState<Pick | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Customer[]>([]);
  const [adding, setAdding] = useState(false);
  const [nName, setNName] = useState("");
  const [nPhone, setNPhone] = useState("");
  const [quote, setQuote] = useState<{ hourlyPaise: number; extraControllerPaise: number } | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]); // bookings on this station that are on now or start soon
  const [forBooking, setForBooking] = useState<number | null>(null); // the one this session is for; null = a walk-in
  const [fromBooking, setFromBooking] = useState(false); // the customer was filled in by ticking a booking, so unticking takes them out again

  useEffect(() => {
    rateQuoteAction(stationId).then((r) => r.ok && setQuote(r.data));
  }, [stationId]);

  useEffect(() => {
    stationBookingsAction(stationId).then((r) => {
      if (!r.ok) return;
      setSlots(r.data);
      const arriving = r.data.find((s) => s.startAt <= Date.now() + 15 * 60_000); // someone due right now is most likely who is at the counter
      if (arriving) {
        setForBooking(arriving.id);
        setMinutes(String(slotMinutes(arriving)));
        if (arriving.customer) { setCustomer(arriving.customer); setFromBooking(true); }
      }
    });
  }, [stationId]);

  const pickBooking = (s: Slot, on: boolean) => {
    setForBooking(on ? s.id : null);
    if (on) {
      setMinutes(String(slotMinutes(s)));
      if (s.customer) { setCustomer(s.customer); setFromBooking(true); } // the booker is the customer
    } else if (fromBooking) {
      setCustomer(null);
      setFromBooking(false);
    }
  };
  const now = useNow(); // 0 until the page has loaded in the browser
  const walkInClash = now > 0 && forBooking === null ? slots.find((s) => s.startAt < now + (Number(minutes) || 0) * 60_000 && s.endAt > now) : undefined;

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(async () => {
      const r = await searchCustomersAction(q);
      if (r.ok) setFound(r.data);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const shownFound = q.trim().length < 2 ? [] : found;

  async function addCustomer() {
    const r = await createCustomerAction(nName, nPhone);
    if (!r.ok) return toast("err", r.error);
    setCustomer(r.data);
    setFromBooking(false);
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
            () => startSessionAction({ stationId, players, customerId: customer?.id ?? null, minutes, bookingId: forBooking }),
            { ok: `${stationName} started`, onOk: onClose },
          );
        }}
      >
        {slots.length > 0 && (
          <div className="space-y-2 rounded-lg border border-brand/40 bg-brand/5 p-3 text-sm">
            <p className="font-semibold">{stationName} has {slots.length === 1 ? "a booking" : "bookings"}</p>
            {slots.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={forBooking === s.id} onChange={(e) => pickBooking(s, e.target.checked)} className="size-4 accent-brand" />
                <span>{clock(s.startAt)} to {clock(s.endAt)}, {s.name}. <span className="text-silver">Tick if this session is theirs.</span></span>
              </label>
            ))}
            {walkInClash && <p className="text-warn">Starting now for {minutes} minutes runs into {walkInClash.name}&apos;s slot at {clock(walkInClash.startAt)}. You can still go ahead.</p>}
          </div>
        )}

        <div>
          <label className={labelCls} htmlFor="mins">How many minutes?</label>
          <div className="mb-2 flex flex-wrap gap-2">
            {[30, 60, 90, 120, 180].map((m) => (
              <button key={m} type="button" onClick={() => setMinutes(String(m))} className={`${btnCls} !px-3 !py-1.5 ${minutes === String(m) ? "border-brand" : ""}`}>
                {m}
              </button>
            ))}
          </div>
          <input id="mins" className={inputCls} inputMode="numeric" placeholder="Minutes, e.g. 60" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          <p className="mt-1.5 text-xs text-mute">The full price for these minutes is charged up front. When time runs out the clock stops until you add more time or stop the session.</p>
        </div>

        <div>
          <label className={labelCls} htmlFor="players">Players / controllers</label>
          <input id="players" className={`${inputCls} max-w-28`} inputMode="numeric" placeholder="e.g. 2" value={players} onChange={(e) => setPlayers(e.target.value)} />
          {quote && <p className="mt-1.5 text-xs text-mute">{controllerNote(quote, Number(players), Number(minutes))}</p>}
        </div>

        <div>
          <span className={labelCls}>Customer</span>
          {customer ? (
            <div className="flex items-center justify-between rounded-lg border border-line bg-raised px-3 py-2 text-sm">
              <span>{customer.name}{fromBooking && <span className="ml-2 text-xs text-silver">From booking</span>}</span>
              {!fromBooking && (
                <button type="button" aria-label="Remove customer" onClick={() => setCustomer(null)} className="text-mute hover:text-ink">
                  <X className="size-4" />
                </button>
              )}
            </div>
          ) : adding ? (
            <div className="space-y-2 rounded-lg border border-line p-3">
              <input className={inputCls} placeholder="Customer name, e.g. Rahul Sharma" value={nName} onChange={(e) => setNName(e.target.value)} />
              <input className={inputCls} placeholder="Phone, e.g. 98765 43210 (optional)" inputMode="tel" value={nPhone} onChange={(e) => setNPhone(e.target.value)} />
              <div className="flex gap-2">
                <button type="button" className={btnPrimaryCls} onClick={addCustomer}>Save customer</button>
                <button type="button" className={btnCls} onClick={() => setAdding(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-mute" />
                <input className={`${inputCls} pl-9`} placeholder="Walk-in. Or type a name or phone to find a regular…" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              {shownFound.length > 0 && (
                <ul className="mt-1 overflow-hidden rounded-lg border border-line">
                  {shownFound.map((c) => (
                    <li key={c.id}>
                      <button type="button" className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-raised" onClick={() => { setCustomer({ id: c.id, name: c.name }); setFromBooking(false); setQ(""); }}>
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
