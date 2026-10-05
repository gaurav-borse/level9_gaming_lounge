import Link from "next/link";
import { requireOwnerPage } from "@/lib/session";
import { CafeTab } from "./CafeTab";
import { ZonesTab } from "./ZonesTab";
import { RatesTab } from "./RatesTab";
import { StaffTab } from "./StaffTab";

const TABS = [
  { id: "cafe", label: "Lounge" },
  { id: "zones", label: "Zones & stations" },
  { id: "rates", label: "Rates & packages" },
  { id: "staff", label: "Staff" },
] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireOwnerPage();
  const wanted = (await searchParams).tab;
  const tab = TABS.find((t) => t.id === wanted)?.id ?? "cafe";
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold tracking-wide">Settings</h1>
      <nav aria-label="Settings sections" className="flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/settings?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition ${tab === t.id ? "border-brand text-ink" : "border-transparent text-mute hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "cafe" && <CafeTab />}
      {tab === "zones" && <ZonesTab />}
      {tab === "rates" && <RatesTab />}
      {tab === "staff" && <StaffTab meId={me.id} />}
    </div>
  );
}
