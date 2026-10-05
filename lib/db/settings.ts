import { all, get, run, tx } from "./index.ts";

export const DEFAULTS = {
  "setup.done": "0",
  "cafe.name": "My Gaming Lounge",
  "cafe.address": "",
  "cafe.phone": "",
  "cafe.gstin": "",
  "cafe.upiId": "",
  "cafe.logo": "", // "" = none, "builtin:level9", or an uploaded file name under data/uploads
  "cafe.accent": "#d4121c",
  "cafe.hours": "",
  "gst.enabled": "0",
  "gst.pct": "18",
  "alert.leadMin": "10",
  "staff.maxDiscountPct": "10",
} as const;

export type SettingKey = keyof typeof DEFAULTS;
export type Settings = Record<SettingKey, string>;

export function getSettings(): Settings {
  const out: Settings = { ...DEFAULTS };
  for (const r of all<{ key: string; value: string }>("SELECT key, value FROM settings")) {
    if (r.key in DEFAULTS) out[r.key as SettingKey] = r.value;
  }
  return out;
}

export function getSetting(key: SettingKey): string {
  return get<{ value: string }>("SELECT value FROM settings WHERE key = ?", key)?.value ?? DEFAULTS[key];
}

export function setSettings(values: Partial<Settings>): void {
  tx(() => {
    for (const [k, v] of Object.entries(values)) {
      if (!(k in DEFAULTS) || v === undefined) continue;
      run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", k, v);
    }
  });
}

export const isSetupDone = (): boolean => getSetting("setup.done") === "1";
