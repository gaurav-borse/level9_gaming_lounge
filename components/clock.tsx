"use client";
import { useNow } from "@/lib/useNow";

export function Clock() {
  const now = useNow();
  if (!now) return <span className="tnum text-mute">--:--</span>;
  const d = new Date(now);
  return (
    <span className="tnum text-sm text-mute">
      {d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
      <span className="ml-3 font-display text-lg font-semibold text-ink">
        {d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })}
      </span>
    </span>
  );
}
