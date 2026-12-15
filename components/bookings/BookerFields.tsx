"use client";
import { useEffect, useRef, useState } from "react";
import { UserCheck, UserPlus } from "lucide-react";
import { customerLookupAction } from "@/app/(app)/bookings/actions";
import { inputCls, labelCls } from "@/lib/ui";

type Found = { id: number; name: string; visits: number; missed: number };
type Hint = { digits: string; valid: boolean; customer: Found | null };

/**
 * Name and phone for a booking. Once the phone is typed it looks the number up in Customers: a returning customer fills in the name
 * (when it is empty) and shows their visits and earlier no-shows; a new number says it will be added. Form fields: name, phone.
 */
export function BookerFields() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [hint, setHint] = useState<Hint | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const digits = phone.replace(/\D/g, "");

  useEffect(() => {
    if (digits.length < 10) return;
    const t = setTimeout(async () => {
      const r = await customerLookupAction(phone);
      if (!r.ok) return;
      setHint({ digits, ...r.data });
      const saved = r.data.customer?.name;
      if (saved) setName((n) => (n.trim() ? n : saved)); // only fills an empty name, never overwrites what was typed
    }, 300);
    return () => clearTimeout(t);
  }, [digits, phone]);

  useEffect(() => { // the form is cleared after a booking is saved: clear this too
    const form = wrap.current?.closest("form");
    const clear = () => { setName(""); setPhone(""); setHint(null); };
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  const shown = hint && hint.digits === digits ? hint : null;
  return (
    <div ref={wrap} className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className={labelCls} htmlFor="bk-phone">Phone number</label>
        <input id="bk-phone" name="phone" required maxLength={30} inputMode="tel" placeholder="e.g. 98765 43210" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} autoFocus />
      </div>
      <div>
        <label className={labelCls} htmlFor="bk-name">Name</label>
        <input id="bk-name" name="name" required maxLength={60} placeholder="e.g. Asha Rao" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      {shown?.valid && (
        <p className="flex items-start gap-2 text-sm sm:col-span-2" role="status">
          {shown.customer ? (
            <>
              <UserCheck className="mt-0.5 size-4 shrink-0 text-free" aria-hidden />
              <span>
                Saved customer: {shown.customer.name}, {shown.customer.visits} {shown.customer.visits === 1 ? "visit" : "visits"}.
                {shown.customer.missed > 0 && <span className="text-warn"> Missed {shown.customer.missed} earlier {shown.customer.missed === 1 ? "booking" : "bookings"}. Think about taking an advance.</span>}
              </span>
            </>
          ) : (
            <>
              <UserPlus className="mt-0.5 size-4 shrink-0 text-silver" aria-hidden />
              <span className="text-silver">New customer. They will be added to Customers.</span>
            </>
          )}
        </p>
      )}
    </div>
  );
}
