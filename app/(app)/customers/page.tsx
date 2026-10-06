import Link from "next/link";
import { MessageCircle, Search } from "lucide-react";
import { requireUser } from "@/lib/session";
import { listCustomers } from "@/lib/db/customers";
import { ActionForm } from "@/components/action-form";
import { dateTime, rupees } from "@/lib/format";
import { displayPhone } from "@/lib/phone";
import { btnCls, btnPrimaryCls, cardCls, inputCls, labelCls } from "@/lib/ui";
import { addCustomerAction } from "./actions";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const q = ((await searchParams).q ?? "").slice(0, 60);
  const rows = listCustomers(q);
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold tracking-wide">Customers</h1>

      <div className="grid gap-4 xl:grid-cols-2">
        <form method="get" action="/customers" className={`${cardCls} flex items-end gap-3 p-4`}>
          <div className="flex-1">
            <label className={labelCls} htmlFor="q">Find a customer</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-mute" aria-hidden />
              <input id="q" name="q" type="search" defaultValue={q} placeholder="Name or phone, e.g. Asha or 98765" className={`${inputCls} pl-9`} />
            </div>
          </div>
          <button className={btnPrimaryCls}>Search</button>
          {q && <Link href="/customers" className={btnCls}>Clear</Link>}
        </form>

        <ActionForm action={addCustomerAction} success="Customer added" resetOnSuccess className={`${cardCls} flex flex-wrap items-end gap-3 p-4`}>
          <div>
            <label className={labelCls} htmlFor="cn">Add a customer</label>
            <input id="cn" name="name" required maxLength={80} placeholder="Name, e.g. Asha Rao" className={`${inputCls} w-52!`} />
          </div>
          <input name="phone" aria-label="Phone" maxLength={30} inputMode="tel" placeholder="Phone, e.g. 98765 43210" className={`${inputCls} w-48!`} />
          <label className="flex items-center gap-2 pb-2 text-sm text-silver">
            <input type="checkbox" name="consent" className="size-4 accent-brand" /> OK to WhatsApp
          </label>
          <button className={btnPrimaryCls}>Add</button>
        </ActionForm>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-10 text-center text-mute">
          {q ? "Nobody matches this search." : "No customers yet. Add one above, or while starting a session."}
        </p>
      ) : (
        <div className={`${cardCls} overflow-x-auto`}>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-mute">
              <tr className="border-b border-line">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 text-right font-medium">Visits</th>
                <th className="px-4 py-3 text-right font-medium">Spent</th>
                <th className="px-4 py-3 font-medium">Last visit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-raised/60">
                  <td className="px-4 py-3 font-semibold"><Link className="text-brand-text hover:underline" href={`/customers/${c.id}`}>{c.name}</Link></td>
                  <td className="px-4 py-3 text-silver">
                    {c.phone ? displayPhone(c.phone) : "—"}
                    {c.whatsappConsent && <MessageCircle className="ml-1.5 inline size-3.5 text-free" aria-label="OK to message on WhatsApp" />}
                  </td>
                  <td className="tnum px-4 py-3 text-right">{c.visits}</td>
                  <td className="tnum px-4 py-3 text-right font-semibold">{rupees(c.spentPaise)}</td>
                  <td className="px-4 py-3 text-silver">{c.lastVisit ? dateTime(c.lastVisit) : "Never"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
