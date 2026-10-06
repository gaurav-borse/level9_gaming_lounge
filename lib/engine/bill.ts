export type BillLineInput = {
  kind: "session" | "item";
  name: string;
  qty: number;
  unitPaise: number;
  taxPct: number; // 0 when GST is off
  itemId?: number; // the menu item this line came from, if any
};

export type Discount = { type: "flat" | "percent"; value: number } | null;

export type BillTotals = {
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number; // included in total (prices are tax-inclusive)
  totalPaise: number;
};

export const PAYMENT_METHODS = ["cash", "upi", "card"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type PaymentInput = { method: PaymentMethod; amountPaise: number };

export function computeBill(lines: BillLineInput[], discount: Discount): BillTotals {
  const lineTotals = lines.map((l) => l.qty * l.unitPaise);
  const subtotalPaise = lineTotals.reduce((a, b) => a + b, 0);

  let discountPaise = 0;
  if (discount && subtotalPaise > 0) {
    discountPaise =
      discount.type === "flat"
        ? Math.min(Math.max(0, Math.round(discount.value)), subtotalPaise)
        : Math.round((subtotalPaise * Math.min(100, Math.max(0, discount.value))) / 100);
  }

  // Spread the discount across lines in proportion, last line absorbs rounding.
  let allocated = 0;
  let taxPaise = 0;
  lines.forEach((l, i) => {
    const share =
      i === lines.length - 1
        ? discountPaise - allocated
        : subtotalPaise === 0
          ? 0
          : Math.round((discountPaise * lineTotals[i]) / subtotalPaise);
    allocated += share;
    const after = lineTotals[i] - share;
    taxPaise += Math.round((after * l.taxPct) / (100 + l.taxPct));
  });

  return { subtotalPaise, discountPaise, taxPaise, totalPaise: subtotalPaise - discountPaise };
}

/** Even split in paise; the first `remainder` shares carry one extra paisa. Sum always equals total. */
export function splitEven(totalPaise: number, people: number): number[] {
  const n = Math.max(1, Math.floor(people));
  const base = Math.floor(totalPaise / n);
  const rem = totalPaise - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}

/** Returns an error message, or null when payments are valid and cover the total exactly. */
export function validatePayments(totalPaise: number, payments: PaymentInput[]): string | null {
  if (totalPaise === 0 && payments.length === 0) return null;
  if (payments.length === 0) return "Add at least one payment";
  for (const p of payments) {
    if (!PAYMENT_METHODS.includes(p.method)) return "Unknown payment method";
    if (!Number.isInteger(p.amountPaise) || p.amountPaise <= 0) return "Payment amounts must be positive";
  }
  const sum = payments.reduce((a, p) => a + p.amountPaise, 0);
  return sum === totalPaise ? null : "Payments must add up to the bill total";
}
