import { all, get, run, audit } from "./index.ts";
import { normalizePhone } from "../phone.ts";
import { UserError } from "../errors.ts";

export type Customer = { id: number; name: string; phone: string | null; whatsappConsent: boolean };
type Raw = Omit<Customer, "whatsappConsent"> & { whatsappConsent: number };
const toCustomer = (r: Raw): Customer => ({ ...r, whatsappConsent: r.whatsappConsent === 1 });

export function searchCustomers(q: string, limit = 8): Customer[] {
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  return all<Raw>(
    `SELECT id, name, phone, whatsapp_consent AS whatsappConsent FROM customers
     WHERE name LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' ORDER BY name LIMIT ?`,
    like, like, limit,
  ).map(toCustomer);
}

/** A typed phone becomes digits with country code (or null when blank); consent needs a number. */
function cleanPhone(phoneRaw: string, consent: boolean, defaultCc: string): string | null {
  let phone: string | null = null;
  if (phoneRaw.trim()) {
    phone = normalizePhone(phoneRaw, defaultCc);
    if (!phone) throw new UserError("That phone number doesn't look right");
  }
  if (consent && !phone) throw new UserError("Add a phone number to record WhatsApp consent");
  return phone;
}

export function createCustomer(name: string, phoneRaw: string, consent: boolean, defaultCc = "91", now = Date.now()): number {
  const phone = cleanPhone(phoneRaw, consent, defaultCc);
  return Number(
    run("INSERT INTO customers (name, phone, whatsapp_consent, created_at) VALUES (?, ?, ?, ?)", name, phone, consent ? 1 : 0, now).lastInsertRowid,
  );
}

export type CustomerRow = Customer & { notes: string; createdAt: number; visits: number; spentPaise: number; lastVisit: number | null };
type RawRow = Omit<CustomerRow, "whatsappConsent"> & { whatsappConsent: number };

// Visits and spend count paid bills only: a voided bill is not a visit.
const ROW_SQL = `SELECT c.id, c.name, c.phone, c.whatsapp_consent AS whatsappConsent, c.notes, c.created_at AS createdAt,
    (SELECT COUNT(*) FROM bills b WHERE b.customer_id = c.id AND b.status = 'paid') AS visits,
    (SELECT COALESCE(SUM(b.total_paise), 0) FROM bills b WHERE b.customer_id = c.id AND b.status = 'paid') AS spentPaise,
    (SELECT MAX(b.created_at) FROM bills b WHERE b.customer_id = c.id AND b.status = 'paid') AS lastVisit
  FROM customers c`;
const toRow = (r: RawRow): CustomerRow => ({ ...r, whatsappConsent: r.whatsappConsent === 1 });

/** Everyone, biggest spender first; `q` narrows by name or phone digits. */
export function listCustomers(q = "", limit = 300): CustomerRow[] {
  const t = q.trim();
  const like = `%${t.replace(/[%_!]/g, (c) => `!${c}`)}%`;
  const digits = t.replace(/\D/g, "");
  return all<RawRow>(
    `${ROW_SQL} ${t ? `WHERE c.name LIKE ? ESCAPE '!'${digits ? " OR c.phone LIKE ?" : ""}` : ""} ORDER BY spentPaise DESC, c.name LIMIT ?`,
    ...(t ? [like, ...(digits ? [`%${digits}%`] : [])] : []), limit,
  ).map(toRow);
}

export function getCustomer(id: number): CustomerRow | undefined {
  const r = get<RawRow>(`${ROW_SQL} WHERE c.id = ?`, id);
  return r ? toRow(r) : undefined;
}

export function updateCustomer(id: number, name: string, phoneRaw: string, consent: boolean, notes: string, staffId: string, defaultCc = "91", now = Date.now()): void {
  if (!name.trim()) throw new UserError("Customer name is required");
  if (!get("SELECT 1 AS x FROM customers WHERE id = ?", id)) throw new UserError("Customer not found");
  const phone = cleanPhone(phoneRaw, consent, defaultCc);
  run("UPDATE customers SET name = ?, phone = ?, whatsapp_consent = ?, notes = ? WHERE id = ?", name.trim(), phone, consent ? 1 : 0, notes.trim(), id);
  audit(staffId, "customer.update", `${id}: ${name.trim()}`, now);
}
