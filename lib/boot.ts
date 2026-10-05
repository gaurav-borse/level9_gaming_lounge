import path from "node:path";
import { dataDir, getDb } from "./db/index.ts";
import { applyPinResetFile, migrateAuth } from "./auth-core.ts";
import { authOpts, getAuth } from "./auth.ts";

/** Runs once when the server starts (via instrumentation.ts). Auth tables must exist before getAuth(). */
export async function bootServer(): Promise<void> {
  getDb();
  await migrateAuth(authOpts());
  const reset = await applyPinResetFile(getAuth(), path.join(dataDir(), "reset-owner-pin.txt"));
  if (reset) console.log("Owner PIN was reset from data/reset-owner-pin.txt");
}
