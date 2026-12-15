import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { canOpenSettings } from "@/lib/access";
import type { Perm } from "@/lib/access";
import { CafeTab } from "./CafeTab";
import { ZonesTab } from "./ZonesTab";
import { RatesTab } from "./RatesTab";
import { StaffTab } from "./StaffTab";
import { WhatsAppTab } from "./WhatsAppTab";
import { ExportTab } from "./ExportTab";
import { BackupsTab } from "./BackupsTab";
import { ActivityTab } from "./ActivityTab";

// `perm` is what the super admin can give a person; null means the super admin only (Staff & access, Backups).
const TABS: { id: string; label: string; perm: Perm | null }[] = [
  { id: "cafe", label: "Lounge", perm: "settings.lounge" },
  { id: "zones", label: "Zones & stations", perm: "settings.zones" },
  { id: "rates", label: "Rates", perm: "settings.rates" },
  { id: "whatsapp", label: "WhatsApp", perm: "settings.whatsapp" },
  { id: "staff", label: "Staff & access", perm: null },
  { id: "export", label: "Export", perm: "settings.export" },
  { id: "backups", label: "Backups", perm: null },
  { id: "activity", label: "Activity", perm: "settings.activity" },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; page?: string; size?: string }> }) {
  const me = await requireUser();
  const owner = me.role === "owner";
  if (!canOpenSettings(owner, me.perms)) redirect("/");
  const { tab: wanted, q, page, size } = await searchParams;
  const shown = TABS.filter((t) => (t.perm === null ? owner : me.can(t.perm)));
  const tab = (shown.find((t) => t.id === wanted) ?? shown[0]).id; // a tab the person may not open falls back to their first one
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold tracking-wide">Settings</h1>
      <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto border-b border-line">
        {shown.map((t) => (
          <Link
            key={t.id}
            href={`/settings?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${tab === t.id ? "border-brand text-ink" : "border-transparent text-mute hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "cafe" && <CafeTab />}
      {tab === "zones" && <ZonesTab />}
      {tab === "rates" && <RatesTab />}
      {tab === "whatsapp" && <WhatsAppTab />}
      {tab === "staff" && <StaffTab meId={me.id} />}
      {tab === "export" && <ExportTab />}
      {tab === "backups" && <BackupsTab />}
      {tab === "activity" && <ActivityTab q={(q ?? "").slice(0, 60)} page={Math.max(1, Math.floor(Number(page)) || 1)} size={size} />}
    </div>
  );
}
