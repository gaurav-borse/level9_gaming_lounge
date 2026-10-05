import { test } from "node:test";
import assert from "node:assert/strict";
import { initials, progressFraction, summarize } from "../lib/floor-view.ts";

test("initials: two names, one name, walk-in, extra spaces, lowercase", () => {
  assert.equal(initials("Asha Rao"), "AR");
  assert.equal(initials("Asha Devi Rao"), "AR");
  assert.equal(initials("asha"), "A");
  assert.equal(initials("  rohit   sharma "), "RS");
  assert.equal(initials(null), "W");
  assert.equal(initials(undefined), "W");
  assert.equal(initials("   "), "W");
});

test("progressFraction: empty at the start, half way, full and clamped at overtime", () => {
  assert.equal(progressFraction(0, 60), 0);
  assert.equal(progressFraction(30 * 60_000, 60), 0.5);
  assert.equal(progressFraction(60 * 60_000, 60), 1);
  assert.equal(progressFraction(90 * 60_000, 60), 1);
  assert.equal(progressFraction(-5, 60), 0);
});

test("progressFraction: no ring for open sessions or a zero length plan", () => {
  assert.equal(progressFraction(10_000, null), null);
  assert.equal(progressFraction(10_000, 0), null);
});

test("summarize counts in use, free, ending soon (including overtime) and skips maintenance from free", () => {
  const s = summarize([
    { maintenance: false, busy: false, status: null },
    { maintenance: false, busy: true, status: "running" },
    { maintenance: false, busy: true, status: "ending" },
    { maintenance: false, busy: true, status: "overtime" },
    { maintenance: false, busy: true, status: "paused" },
    { maintenance: true, busy: false, status: null },
  ]);
  assert.deepEqual(s, { total: 6, inUse: 4, free: 1, ending: 2 });
});

test("summarize on an empty floor", () => {
  assert.deepEqual(summarize([]), { total: 0, inUse: 0, free: 0, ending: 0 });
});
