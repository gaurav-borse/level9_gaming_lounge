import { AlarmClock, CircleCheck, CircleDot, Car, Gamepad2, Glasses, LayoutGrid, Monitor, Pause, Play, Timer, Wallet, Wrench, type LucideIcon } from "lucide-react";
import type { LiveStatus } from "@/lib/live";

export type StatusKey = LiveStatus | "free" | "maintenance";

// Always colour + icon + label, so status never depends on colour alone.
export const STATUS: Record<StatusKey, { label: string; icon: LucideIcon; chip: string; card: string }> = {
  free: { label: "Free", icon: CircleCheck, chip: "bg-free/15 text-free", card: "border-line hover:border-free/50" },
  running: { label: "Running", icon: Play, chip: "bg-brand/15 text-brand-hi", card: "border-brand/50" },
  ending: { label: "Ending soon", icon: Timer, chip: "bg-warn/15 text-warn", card: "border-warn/70" },
  overtime: { label: "Overtime", icon: AlarmClock, chip: "bg-brand text-white", card: "overtime border-brand" },
  paused: { label: "Paused", icon: Pause, chip: "bg-paused/20 text-paused", card: "border-paused/50" },
  awaiting: { label: "Awaiting payment", icon: Wallet, chip: "bg-silver/15 text-silver", card: "border-silver/50" },
  maintenance: { label: "Maintenance", icon: Wrench, chip: "bg-line text-mute", card: "border-dashed border-line opacity-70" },
};

export const ZONE_ICON: Record<string, LucideIcon> = {
  pool: CircleDot,
  ps5: Gamepad2,
  pc: Monitor,
  sim: Car,
  vr: Glasses,
  custom: LayoutGrid,
};
