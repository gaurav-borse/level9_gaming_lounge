/** "Asha Rao" -> "AR", "Asha" -> "A", walk-in -> "W". */
export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "W";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Share of a planned session already played, 0 to 1. null when the session has no planned length. */
export function progressFraction(playedMs: number, plannedMinutes: number | null): number | null {
  if (!plannedMinutes || plannedMinutes <= 0) return null;
  return Math.min(1, Math.max(0, playedMs / (plannedMinutes * 60_000)));
}

export type FloorSummary = { total: number; inUse: number; free: number; ending: number };

/** Counts for the strip above the floor. "Ending soon" includes sessions already in overtime. */
export function summarize(cards: { maintenance: boolean; busy: boolean; status: string | null }[]): FloorSummary {
  return {
    total: cards.length,
    inUse: cards.filter((c) => c.busy).length,
    free: cards.filter((c) => !c.busy && !c.maintenance).length,
    ending: cards.filter((c) => c.busy && (c.status === "ending" || c.status === "overtime")).length,
  };
}
