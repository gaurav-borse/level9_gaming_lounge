import { all, run } from "./index.ts";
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

export function createCustomer(name: string, phoneRaw: string, consent: boolean, defaultCc = "91", now = Date.now()): number {
  let phone: string | null = null;
  if (phoneRaw.trim()) {
    phone = normalizePhone(phoneRaw, defaultCc);
    if (!phone) throw new UserError("That phone number doesn't look right");
  }
  if (consent && !phone) throw new UserError("Add a phone number to record WhatsApp consent");
  return Number(
    run("INSERT INTO customers (name, phone, whatsapp_consent, created_at) VALUES (?, ?, ?, ?)", name, phone, consent ? 1 : 0, now).lastInsertRowid,
  );
}
