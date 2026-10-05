"use client";
import { Plus } from "lucide-react";
import type { BoardStation } from "@/lib/db/sessions";
import { liveInfo } from "@/lib/live";
import { hms, rupees } from "@/lib/format";
import { initials, progressFraction } from "@/lib/floor-view";
import { STATUS, type StatusKey } from "./status";

const R = 22;
const C = 2 * Math.PI * R;

function Ring({ fraction, className }: { fraction: number; className: string }) {
  return (
    <svg viewBox="0 0 52 52" className={`size-14 shrink-0 -rotate-90 ${className}`} aria-hidden>
      <circle cx="26" cy="26" r={R} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="5" />
      <circle cx="26" cy="26" r={R} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - fraction)} className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none" />
    </svg>
  );
}

export function StationCard({ station, now, leadMin, onOpen, onStart }: {
  station: BoardStation;
  now: number;
  leadMin: number;
  onOpen: () => void;
  onStart: () => void;
}) {
  const s = station.session;
  const info = s && now ? liveInfo(s, leadMin, now) : null;
  const key: StatusKey = station.maintenance ? "maintenance" : !s ? "free" : (info?.status ?? "running");
  const st = STATUS[key];
  const Icon = st.icon;
  const countdown = info && info.remainingMs !== null && !info.stopped;
  const big = !info ? "-:--:--" : countdown ? (info.remainingMs! < 0 ? `+${hms(-info.remainingMs!)}` : hms(info.remainingMs!)) : hms(info.playedMs);
  const fraction = s && info ? progressFraction(info.playedMs, s.plannedMinutes) : null;
  const tone = key === "overtime" ? "text-brand" : key === "ending" ? "text-warn" : "text-free";

  return (
    <button
      type="button"
      disabled={station.maintenance}
      onClick={s ? onOpen : onStart}
      className={`group flex min-h-44 flex-col rounded-2xl border bg-panel p-4 text-left shadow-sm transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-safe:enabled:hover:-translate-y-0.5 enabled:hover:shadow-lg ${st.card}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-xl font-bold leading-tight tracking-wide">{station.name}</span>
        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${st.chip}`}>
          <Icon className="size-3.5" aria-hidden />
          {st.label}
        </span>
      </div>

      {s ? (
        <>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className={`tnum font-mono text-3xl font-semibold leading-none tracking-tight ${key === "overtime" ? "text-brand-hi" : key === "ending" ? "text-warn" : "text-ink"}`}>{big}</div>
              <div className="mt-1.5 text-xs text-mute">
                {countdown ? (info!.remainingMs! < 0 ? "over time" : "time left") : info?.stopped ? "played" : "elapsed"}
                {s.plannedMinutes ? ` · ${s.plannedMinutes} min` : ""}
              </div>
            </div>
            {fraction !== null && <Ring fraction={fraction} className={tone} />}
          </div>
          <div className="mt-auto flex items-end justify-between gap-2 pt-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-silver">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-raised text-xs font-bold text-ink ring-1 ring-line">{initials(s.customerName)}</span>
              <span className="truncate">{s.customerName ?? "Walk-in"}</span>
            </span>
            <span className="tnum font-mono font-semibold">{info ? rupees(info.totalPaise) : ""}</span>
          </div>
        </>
      ) : (
        <div className="mt-auto flex items-center gap-2 pt-6 text-sm text-mute transition group-enabled:group-hover:text-ink">
          {station.maintenance ? (
            "Out of service"
          ) : (
            <>
              <span className="grid size-8 place-items-center rounded-full border border-line group-hover:border-brand group-hover:bg-brand/10">
                <Plus className="size-4" aria-hidden />
              </span>
              Start session
            </>
          )}
        </div>
      )}
    </button>
  );
}
