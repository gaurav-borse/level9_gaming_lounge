import { all, get, run, tx, audit } from "./index.ts";
import { UserError } from "../errors.ts";
import { billableMs, chargedMinutes, sessionChargePaise } from "../engine/pricing.ts";
import { computeBill, validatePayments } from "../engine/bill.ts";
import type { BillLineInput, Discount, PaymentInput, PaymentMethod } from "../engine/bill.ts";
import { getSession, listItems } from "./sessions.ts";
import type { SessionRow } from "./sessions.ts";
import { getSetting } from "./settings.ts";

export type Draft = {
  session: SessionRow;
  stationName: string;
  customerName: string | null;
  playedMs: number;
  lines: BillLineInput[];
};

/** What the bill would be right now. For a stopped session this is final; for a running one it is a preview. */
export function buildDraft(sessionId: number, now: number): Draft {
  const session = getSession(sessionId);
  const st = get<{ name: string }>("SELECT name FROM stations WHERE id = ?", session.stationId);
  const cust = session.customerId
    ? get<{ name: string }>("SELECT name FROM customers WHERE id = ?", session.customerId)
    : undefined;
  const playedMs = billableMs(session, now);
  const taxPct = getSetting("gst.enabled") === "1" ? Number(getSetting("gst.pct")) : 0;

  const charge = sessionChargePaise(playedMs, session.rate, session.players, session.plannedMinutes);
  const label =
    session.rate.packagePaise !== null
      ? `${st?.name ?? "Station"} - ${session.plannedMinutes} min package`
      : `${st?.name ?? "Station"} - ${chargedMinutes(playedMs, session.rate)} min`;

  const lines: BillLineInput[] = [{ kind: "session", name: label, qty: 1, unitPaise: charge, taxPct }];
  for (const it of listItems(sessionId)) {
    lines.push({ kind: "item", name: it.name, qty: it.qty, unitPaise: it.unitPaise, taxPct });
  }
  return { session, stationName: st?.name ?? "Station", customerName: cust?.name ?? null, playedMs, lines };
}

export type FinalizeInput = {
  sessionId: number;
  staffId: string;
  role: "owner" | "staff";
  discount: Discount;
  discountReason: string;
  payments: PaymentInput[]; // collected now; any prepaid advance is added automatically
  now: number;
};

export function finalizeBill(i: FinalizeInput): { billId: number; invoiceNo: number; refundPaise: number } {
  return tx(() => {
    const s = getSession(i.sessionId);
    if (s.billed) throw new UserError("This session is already billed");
    if (s.endedAt === null) throw new UserError("Stop the session before billing it");

    const draft = buildDraft(i.sessionId, s.endedAt);
    const totals = computeBill(draft.lines, i.discount);

    if (totals.discountPaise > 0) {
      if (!i.discountReason.trim()) throw new UserError("Give a reason for the discount");
      if (i.role === "staff") {
        const maxPct = Number(getSetting("staff.maxDiscountPct"));
        if (totals.discountPaise * 100 > totals.subtotalPaise * maxPct) {
          throw new UserError(`Staff can give at most ${maxPct}% discount. Ask the owner.`);
        }
      }
    }

    const advanceApplied = s.advanceMethod ? Math.min(s.advancePaise, totals.totalPaise) : 0;
    const refundPaise = s.advancePaise - advanceApplied;
    const all_: PaymentInput[] = [
      ...(advanceApplied > 0 && s.advanceMethod ? [{ method: s.advanceMethod, amountPaise: advanceApplied }] : []),
      ...i.payments,
    ];
    const bad = validatePayments(totals.totalPaise, all_);
    if (bad) throw new UserError(bad);

    const invoiceNo = (get<{ n: number }>("SELECT COALESCE(MAX(invoice_no), 0) + 1 AS n FROM bills")?.n) ?? 1;
    const billId = Number(
      run(
        `INSERT INTO bills (invoice_no, session_id, customer_id, staff_id, subtotal_paise, discount_paise, discount_reason,
                            tax_paise, total_paise, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        invoiceNo, s.id, s.customerId, i.staffId, totals.subtotalPaise, totals.discountPaise, i.discountReason.trim(),
        totals.taxPaise, totals.totalPaise, i.now,
      ).lastInsertRowid,
    );
    for (const l of draft.lines) {
      run("INSERT INTO bill_lines (bill_id, kind, name, qty, unit_paise, tax_pct) VALUES (?,?,?,?,?,?)", billId, l.kind, l.name, l.qty, l.unitPaise, l.taxPct);
    }
    for (const p of all_) run("INSERT INTO payments (bill_id, method, amount_paise) VALUES (?,?,?)", billId, p.method, p.amountPaise);
    run("UPDATE sessions SET billed = 1 WHERE id = ?", s.id);
    audit(i.staffId, "bill.create", `INV-${invoiceNo} total ${totals.totalPaise}${refundPaise ? ` refund ${refundPaise}` : ""}`, i.now);
    return { billId, invoiceNo, refundPaise };
  });
}

export function voidBill(billId: number, reason: string, userId: string, role: "owner" | "staff", now: number): void {
  if (role !== "owner") throw new UserError("Only the owner can void a bill");
  if (!reason.trim()) throw new UserError("Give a reason for voiding this bill");
  tx(() => {
    const b = get<{ status: string; invoiceNo: number }>("SELECT status, invoice_no AS invoiceNo FROM bills WHERE id = ?", billId);
    if (!b) throw new UserError("Bill not found");
    if (b.status === "void") throw new UserError("This bill is already void");
    run("UPDATE bills SET status = 'void', void_reason = ?, voided_by = ? WHERE id = ?", reason.trim(), userId, billId);
    audit(userId, "bill.void", `INV-${b.invoiceNo}: ${reason.trim()}`, now);
  });
}

export type BillSummary = {
  id: number;
  invoiceNo: number;
  totalPaise: number;
  status: "paid" | "void";
  createdAt: number;
  stationName: string | null;
  customerName: string | null;
};

export const listBills = (limit = 50, offset = 0): BillSummary[] =>
  all<BillSummary>(
    `SELECT b.id, b.invoice_no AS invoiceNo, b.total_paise AS totalPaise, b.status, b.created_at AS createdAt,
            st.name AS stationName, c.name AS customerName
     FROM bills b
     LEFT JOIN sessions s ON s.id = b.session_id
     LEFT JOIN stations st ON st.id = s.station_id
     LEFT JOIN customers c ON c.id = b.customer_id
     ORDER BY b.id DESC LIMIT ? OFFSET ?`,
    limit, offset,
  );

export type BillDetail = BillSummary & {
  subtotalPaise: number;
  discountPaise: number;
  discountReason: string;
  taxPaise: number;
  voidReason: string | null;
  staffId: string;
  lines: { kind: string; name: string; qty: number; unitPaise: number; taxPct: number }[];
  payments: { method: PaymentMethod; amountPaise: number }[];
};

export function getBill(id: number): BillDetail | undefined {
  const b = billRow(id);
  if (!b) return undefined;
  return {
    ...b,
    lines: all("SELECT kind, name, qty, unit_paise AS unitPaise, tax_pct AS taxPct FROM bill_lines WHERE bill_id = ? ORDER BY id", id),
    payments: all("SELECT method, amount_paise AS amountPaise FROM payments WHERE bill_id = ? ORDER BY id", id),
  };
}

function billRow(id: number) {
  return get<Omit<BillDetail, "lines" | "payments">>(
    `SELECT b.id, b.invoice_no AS invoiceNo, b.total_paise AS totalPaise, b.status, b.created_at AS createdAt,
            st.name AS stationName, c.name AS customerName, b.subtotal_paise AS subtotalPaise,
            b.discount_paise AS discountPaise, b.discount_reason AS discountReason, b.tax_paise AS taxPaise,
            b.void_reason AS voidReason, b.staff_id AS staffId
     FROM bills b
     LEFT JOIN sessions s ON s.id = b.session_id
     LEFT JOIN stations st ON st.id = s.station_id
     LEFT JOIN customers c ON c.id = b.customer_id
     WHERE b.id = ?`,
    id,
  );
}

export type TodaySummary = { bills: number; totalPaise: number; byMethod: Record<PaymentMethod, number> };

/** Paid (not void) bills created at or after `sinceMs`, with the takings split by how they were paid. */
export function todaySummary(sinceMs: number): TodaySummary {
  const t = get<{ n: number; total: number }>(
    "SELECT COUNT(*) AS n, COALESCE(SUM(total_paise), 0) AS total FROM bills WHERE status = 'paid' AND created_at >= ?",
    sinceMs,
  );
  const byMethod: Record<PaymentMethod, number> = { cash: 0, upi: 0, card: 0 };
  for (const r of all<{ method: PaymentMethod; paise: number }>(
    `SELECT p.method, SUM(p.amount_paise) AS paise FROM payments p JOIN bills b ON b.id = p.bill_id
     WHERE b.status = 'paid' AND b.created_at >= ? GROUP BY p.method`,
    sinceMs,
  )) byMethod[r.method] = r.paise;
  return { bills: t?.n ?? 0, totalPaise: t?.total ?? 0, byMethod };
}
