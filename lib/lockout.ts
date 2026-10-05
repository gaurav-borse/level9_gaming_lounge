/** Per-name brute-force guard for PIN logins. In memory: a restart clears it, which is fine for one laptop. */
export function makeLockout(maxFails = 5, windowMs = 60_000, now: () => number = Date.now) {
  const fails = new Map<string, number[]>();
  const recent = (key: string): number[] => {
    const t = now();
    const list = (fails.get(key) ?? []).filter((x) => t - x < windowMs);
    fails.set(key, list);
    return list;
  };
  return {
    /** Seconds the caller must wait, or 0 when a try is allowed. */
    wait(key: string): number {
      const list = recent(key);
      return list.length >= maxFails ? Math.ceil((windowMs - (now() - list[0])) / 1000) : 0;
    },
    fail(key: string): void {
      recent(key).push(now());
    },
    clear(key: string): void {
      fails.delete(key);
    },
  };
}
