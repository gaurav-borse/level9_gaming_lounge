"use client";
import { useEffect, useRef, useState } from "react";
import type { BoardZone } from "@/lib/db/sessions";
import type { PackageRow } from "@/lib/db/catalog";
import { liveInfo } from "@/lib/live";
import { armAudioUnlock, audioReady, beep } from "@/lib/alerts";
import { rupees } from "@/lib/format";
import { summarize } from "@/lib/floor-view";
import { useNow } from "@/lib/useNow";
import { useToast } from "@/components/toast";
import { StationCard } from "./StationCard";
import { StartDialog } from "./StartDialog";
import { SessionDrawer } from "./SessionDrawer";
import { ZONE_ICON } from "./status";

function Stat({ label, value, tone = "text-ink" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-32 flex-1 rounded-2xl border border-line bg-panel px-4 py-3 shadow-sm">
      <div className={`tnum font-mono text-2xl font-semibold leading-none ${tone}`}>{value}</div>
      <div className="mt-1.5 text-xs font-medium uppercase tracking-wider text-mute">{label}</div>
    </div>
  );
}

export function Board({ zones, packages, leadMin, cafe, role }: {
  zones: BoardZone[];
  packages: PackageRow[];
  leadMin: number;
  cafe: { name: string; upiId: string };
  role: "owner" | "staff";
}) {
  const now = useNow();
  const toast = useToast();
  const [starting, setStarting] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [zoneFilter, setZoneFilter] = useState<number | null>(null);
  const seen = useRef(new Map<number, { status: string; lastBeep: number }>());

  // After a reload or restart the browser keeps alert sound off until the first touch of the page.
  useEffect(() => armAudioUnlock(window), []);
  const soundOff = now > 0 && !audioReady();

  // Beep and toast when a session crosses into "ending soon" or "overtime"; overtime repeats every minute.
  useEffect(() => {
    if (!now) return;
    for (const z of zones) {
      for (const st of z.stations) {
        const s = st.session;
        if (!s || s.endedAt !== null) continue;
        const status = liveInfo(s, leadMin, now).status;
        const prev = seen.current.get(s.id);
        if (prev && prev.status !== status && (status === "ending" || status === "overtime")) {
          beep(status);
          toast("info", `${st.name}: ${status === "ending" ? `${leadMin} minutes or less left` : "time is up"}`);
          seen.current.set(s.id, { status, lastBeep: now });
        } else if (prev && status === "overtime" && now - prev.lastBeep >= 60_000) {
          beep("overtime");
          seen.current.set(s.id, { status, lastBeep: now });
        } else if (!prev || prev.status !== status) {
          seen.current.set(s.id, { status, lastBeep: now });
        }
      }
    }
  }, [now, zones, leadMin, toast]);

  const all = zones.flatMap((z) => z.stations);
  const busy = all.filter((s) => s.session);
  const running = busy.reduce((sum, s) => sum + (now ? liveInfo(s.session!, leadMin, now).totalPaise : 0), 0);
  const summary = summarize(all.map((s) => ({ maintenance: s.maintenance, busy: !!s.session, status: s.session && now ? liveInfo(s.session, leadMin, now).status : null })));
  const activeZone = zones.some((z) => z.id === zoneFilter) ? zoneFilter : null;
  const visibleZones = activeZone === null ? zones : zones.filter((z) => z.id === activeZone);
  const openStation = open === null ? null : all.find((s) => s.id === open) ?? null;
  const openZone = openStation ? zones.find((z) => z.stations.some((s) => s.id === openStation.id)) : null;
  const startStation = starting === null ? null : all.find((s) => s.id === starting) ?? null;
  const startZone = startStation ? zones.find((z) => z.stations.some((s) => s.id === startStation.id)) : null;

  if (zones.length === 0) {
    return <p className="rounded-xl border border-dashed border-line p-10 text-center text-mute">No stations yet. Add zones and stations in Settings.</p>;
  }

  return (
    <div className="space-y-8">
      <h1 className="font-display text-3xl font-bold tracking-wide">Floor</h1>

      <div className="flex flex-wrap gap-3">
        <Stat label="In use" value={`${summary.inUse} / ${summary.total}`} tone={summary.inUse > 0 ? "text-brand" : "text-ink"} />
        <Stat label="Free" value={String(summary.free)} tone="text-free" />
        <Stat label="Ending soon" value={String(summary.ending)} tone={summary.ending > 0 ? "text-warn" : "text-ink"} />
        <Stat label="On the clock" value={rupees(running)} />
      </div>

      {zones.length > 1 && (
        <div role="group" aria-label="Show zone" className="flex flex-wrap gap-2">
          {[{ id: null, name: "All zones", kind: "" }, ...zones].map((z) => {
            const Icon = z.id === null ? null : (ZONE_ICON[z.kind] ?? ZONE_ICON.custom);
            const on = activeZone === z.id;
            return (
              <button
                key={z.id ?? "all"}
                type="button"
                aria-pressed={on}
                onClick={() => setZoneFilter(z.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${on ? "border-brand bg-brand text-white" : "border-line bg-panel text-silver hover:border-brand/60 hover:text-ink"}`}
              >
                {Icon && <Icon className="size-4" aria-hidden />}
                {z.name}
              </button>
            );
          })}
        </div>
      )}

      {soundOff && (
        <p role="status" className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-2.5 text-sm text-warn">
          Alert sound is off. Click anywhere on the page to turn it on.
        </p>
      )}

      {visibleZones.map((z) => {
        const Icon = ZONE_ICON[z.kind] ?? ZONE_ICON.custom;
        return (
          <section key={z.id} aria-label={z.name}>
            <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold uppercase tracking-widest text-silver">
              <Icon className="size-5 text-brand" /> {z.name}
              <span className="text-sm font-medium normal-case tracking-normal text-mute">{z.stations.filter((s) => s.session).length}/{z.stations.length}</span>
            </h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
              {z.stations.map((st) => (
                <StationCard key={st.id} station={st} now={now} leadMin={leadMin} onOpen={() => setOpen(st.id)} onStart={() => setStarting(st.id)} />
              ))}
            </div>
          </section>
        );
      })}

      {startStation && startZone && (
        <StartDialog stationId={startStation.id} stationName={startStation.name} packages={packages.filter((p) => p.zoneId === startZone.id)} onClose={() => setStarting(null)} />
      )}
      {openStation?.session && openZone && now > 0 && (
        <SessionDrawer station={openStation} zoneName={openZone.name} siblings={openZone.stations} now={now} leadMin={leadMin} cafe={cafe} role={role} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
