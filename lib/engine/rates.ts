export type RateRow = {
  id: number;
  zoneId: number;
  name: string;
  hourlyPaise: number;
  extraControllerPaise: number;
  incrementMin: number;
  minMinutes: number;
  graceMin: number;
  daysMask: number; // bit 0 = Sunday ... bit 6 = Saturday
  fromMin: number; // minutes since midnight, inclusive
  toMin: number; // minutes since midnight, exclusive (1440 = end of day)
  priority: number;
};

/** Highest-priority rate for a zone at a moment; ties go to the lowest id. Null = no price set. */
export function pickRate(rates: RateRow[], zoneId: number, at: Date): RateRow | null {
  const day = at.getDay();
  const minute = at.getHours() * 60 + at.getMinutes();
  const matches = rates.filter((r) => {
    if (r.zoneId !== zoneId) return false;
    if ((r.daysMask & (1 << day)) === 0) return false;
    const inWindow =
      r.fromMin <= r.toMin
        ? minute >= r.fromMin && minute < r.toMin
        : minute >= r.fromMin || minute < r.toMin; // overnight window
    return inWindow;
  });
  if (matches.length === 0) return null;
  return matches.sort((a, b) => b.priority - a.priority || a.id - b.id)[0];
}
