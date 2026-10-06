import Link from "next/link";
import { requireUser } from "@/lib/session";
import { listBills } from "@/lib/db/bills";
import { dateTime, invoiceNo, rupees } from "@/lib/format";
import { btnCls, cardCls } from "@/lib/ui";

const PAGE = 50;

export default async function BillsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireUser();
  const page = Math.max(1, Math.floor(Number((await searchParams).page) || 1));
  const bills = listBills(PAGE + 1, (page - 1) * PAGE);
  const more = bills.length > PAGE;
  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-bold tracking-wide">Bills</h1>
      {bills.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-10 text-center text-mute">No bills yet. They appear here once a session is paid.</p>
      ) : (
        <div className={`${cardCls} overflow-x-auto`}>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-mute">
              <tr className="border-b border-line">
                <th className="px-4 py-3 font-medium">Invoice</th>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Station</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {bills.slice(0, PAGE).map((b) => (
                <tr key={b.id} className="hover:bg-raised/60">
                  <td className="px-4 py-3 font-semibold"><Link className="text-brand-text hover:underline" href={`/bills/${b.id}`}>{invoiceNo(b.invoiceNo)}</Link></td>
                  <td className="px-4 py-3 text-silver">{dateTime(b.createdAt)}</td>
                  <td className="px-4 py-3">{b.stationName ?? "Counter sale"}</td>
                  <td className="px-4 py-3">{b.customerName ?? "Walk-in"}</td>
                  <td className="tnum px-4 py-3 text-right font-semibold">{rupees(b.totalPaise)}</td>
                  <td className="px-4 py-3">{b.status === "void" ? <span className="rounded-full bg-line px-2 py-0.5 text-xs text-mute">Void</span> : <span className="rounded-full bg-free/15 px-2 py-0.5 text-xs text-free">Paid</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex gap-2">
        {page > 1 && <Link className={btnCls} href={`/bills?page=${page - 1}`}>Newer</Link>}
        {more && <Link className={btnCls} href={`/bills?page=${page + 1}`}>Older</Link>}
      </div>
    </div>
  );
}
