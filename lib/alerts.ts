// Browsers only allow sound after a click, so call unlockAudio() from any button press (login does).
let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    /* no audio available: alerts stay visual */
  }
}

/** True once the browser has allowed sound. */
export const audioReady = (): boolean => ctx !== null && ctx.state === "running";

type Target = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/**
 * Browsers keep sound off after a reload until the person touches the page. Call once on the floor screen:
 * the first click or key press anywhere switches alerts on, so a restart no longer silences them.
 */
export function armAudioUnlock(target: Target): void {
  const events = ["pointerdown", "keydown"];
  const unlock = () => {
    unlockAudio();
    for (const e of events) target.removeEventListener(e, unlock);
  };
  for (const e of events) target.addEventListener(e, unlock);
}

/** "ending" = two soft beeps, "overtime" = three sharp ones. */
export function beep(kind: "ending" | "overtime"): void {
  if (!ctx || ctx.state !== "running") return;
  const count = kind === "ending" ? 2 : 3;
  const freq = kind === "ending" ? 660 : 880;
  for (let i = 0; i < count; i++) {
    const t = ctx.currentTime + i * 0.28;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    osc.type = kind === "ending" ? "sine" : "square";
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  }
}
