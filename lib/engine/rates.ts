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
  const today = at.getDay();
  const yesterday = (today + 6) % 7;
  const minute = at.getHours() * 60 + at.getMinutes();
  const matches = rates.filter((r) => {
    if (r.zoneId !== zoneId) return false;
    const has = (d: number) => (r.daysMask & (1 << d)) !== 0;
    if (r.fromMin <= r.toMin) return has(today) && minute >= r.fromMin && minute < r.toMin;
    // Overnight window: the evening part belongs to today, the after-midnight part to the day it started on.
    return (has(today) && minute >= r.fromMin) || (has(yesterday) && minute < r.toMin);
  });
  if (matches.length === 0) return null;
  return matches.sort((a, b) => b.priority - a.priority || a.id - b.id)[0];
}
