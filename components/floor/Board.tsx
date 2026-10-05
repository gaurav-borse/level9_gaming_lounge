"use client";
import { useEffect, useRef, useState } from "react";
import type { BoardZone } from "@/lib/db/sessions";
import type { PackageRow } from "@/lib/db/catalog";
import { liveInfo } from "@/lib/live";
import { armAudioUnlock, audioReady, beep } from "@/lib/alerts";
import { rupees } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { useToast } from "@/components/toast";
import { StationCard } from "./StationCard";
import { StartDialog } from "./StartDialog";
import { SessionDrawer } from "./SessionDrawer";
import { ZONE_ICON } from "./status";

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
  const openStation = open === null ? null : all.find((s) => s.id === open) ?? null;
  const openZone = openStation ? zones.find((z) => z.stations.some((s) => s.id === openStation.id)) : null;
  const startStation = starting === null ? null : all.find((s) => s.id === starting) ?? null;
  const startZone = startStation ? zones.find((z) => z.stations.some((s) => s.id === startStation.id)) : null;

  if (zones.length === 0) {
    return <p className="rounded-xl border border-dashed border-line p-10 text-center text-mute">No stations yet. Add zones and stations in Settings.</p>;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-bold tracking-wide">Floor</h1>
        <p className="text-sm text-mute">
          <span className="tnum font-semibold text-ink">{busy.length}</span> of {all.length} stations in use · <span className="tnum font-semibold text-ink">{rupees(running)}</span> on the clock
        </p>
      </div>

      {soundOff && (
        <p role="status" className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-2.5 text-sm text-warn">
          Alert sound is off. Click anywhere on the page to turn it on.
        </p>
      )}

      {zones.map((z) => {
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
