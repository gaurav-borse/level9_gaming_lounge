"use client";
import { Plus, User } from "lucide-react";
import type { BoardStation } from "@/lib/db/sessions";
import { liveInfo } from "@/lib/live";
import { hms, rupees } from "@/lib/format";
import { STATUS, type StatusKey } from "./status";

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

  return (
    <button
      type="button"
      disabled={station.maintenance}
      onClick={s ? onOpen : onStart}
      className={`group flex min-h-40 flex-col rounded-xl border bg-panel p-4 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${st.card}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-xl font-bold leading-tight tracking-wide">{station.name}</span>
        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${st.chip}`}>
          <Icon className="size-3.5" />
          {st.label}
        </span>
      </div>

      {s ? (
        <>
          <div className="mt-3">
            <div className={`tnum font-display text-4xl font-bold leading-none ${key === "overtime" ? "text-brand-hi" : key === "ending" ? "text-warn" : "text-ink"}`}>{big}</div>
            <div className="mt-1 text-xs text-mute">
              {countdown ? (info!.remainingMs! < 0 ? "over time" : "time left") : info?.stopped ? "played" : "elapsed"}
              {s.plannedMinutes ? ` · ${s.plannedMinutes} min` : ""}
            </div>
          </div>
          <div className="mt-auto flex items-end justify-between pt-3 text-sm">
            <span className="flex min-w-0 items-center gap-1.5 text-silver">
              <User className="size-3.5 shrink-0 text-mute" />
              <span className="truncate">{s.customerName ?? "Walk-in"}</span>
            </span>
            <span className="tnum font-semibold">{info ? rupees(info.totalPaise) : ""}</span>
          </div>
        </>
      ) : (
        <div className="mt-auto flex items-center gap-2 pt-6 text-sm text-mute transition group-hover:text-ink">
          {station.maintenance ? (
            "Out of service"
          ) : (
            <>
              <span className="grid size-8 place-items-center rounded-full border border-line group-hover:border-brand group-hover:bg-brand/10">
                <Plus className="size-4" />
              </span>
              Start session
            </>
          )}
        </div>
      )}
    </button>
  );
}
