import { test } from "node:test";
import assert from "node:assert/strict";
import { armAudioUnlock, audioReady, beep, unlockAudio } from "../lib/alerts.ts";

// A stand-in for the browser's AudioContext: starts suspended, running once resume() is called.
class FakeAudioContext {
  state = "suspended";
  currentTime = 0;
  destination = {};
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  createOscillator() {
    return { frequency: { value: 0 }, type: "", connect: () => ({ connect() {} }), start() {}, stop() {} };
  }
  createGain() {
    return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => ({ connect() {} }) };
  }
}

test("sound stays off until a click or key press, then switches on without a login", () => {
  (globalThis as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  assert.equal(audioReady(), false);
  assert.doesNotThrow(() => beep("overtime")); // before unlock: silent, never throws

  const handlers = new Map<string, () => void>();
  const target = {
    addEventListener: (type: string, fn: () => void) => void handlers.set(type, fn),
    removeEventListener: (type: string) => void handlers.delete(type),
  };
  armAudioUnlock(target);
  assert.deepEqual([...handlers.keys()].sort(), ["keydown", "pointerdown"]);

  handlers.get("pointerdown")!(); // any click anywhere in the app
  assert.equal(audioReady(), true);
  assert.equal(handlers.size, 0, "listeners remove themselves after the first unlock");
  assert.doesNotThrow(() => beep("ending"));
  unlockAudio(); // calling it again is harmless
});
