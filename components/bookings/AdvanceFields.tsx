"use client";
import { useState } from "react";
import { inputCls, labelCls } from "@/lib/ui";

/** "Advance paid?" Yes/No; the amount and how it was paid appear only on Yes. Form fields: advance, amount, method. */
export function AdvanceFields() {
  const [paid, setPaid] = useState(false);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className={labelCls}>Advance paid?</legend>
      <div className="flex gap-2" role="radiogroup" aria-label="Advance paid?">
        {[["no", "No"], ["yes", "Yes"]].map(([v, text]) => (
          <label key={v} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-raised px-4 py-2 text-sm font-medium has-[:checked]:border-brand/60 has-[:checked]:bg-brand/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
            <input type="radio" name="advance" value={v} checked={paid === (v === "yes")} onChange={() => setPaid(v === "yes")} className="sr-only" />
            {text}
          </label>
        ))}
      </div>
      {paid && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls} htmlFor="bk-amount">Advance (₹)</label>
            <input id="bk-amount" name="amount" required inputMode="decimal" placeholder="e.g. 500" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="bk-method">Paid by</label>
            <select id="bk-method" name="method" className={inputCls} defaultValue="upi">
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
            </select>
          </div>
        </div>
      )}
    </fieldset>
  );
}
