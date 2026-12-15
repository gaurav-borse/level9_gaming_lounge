// electron-builder never copies a folder called node_modules into extraResources, but the lounge server needs its own
// (Next's standalone output ships the few packages it uses). Put it next to server.js by hand.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export default async function afterPack(context) {
  const from = path.join(here, "stage", "app", "node_modules");
  const to = path.join(context.appOutDir, "resources", "app", "node_modules");
  if (!fs.existsSync(from)) throw new Error(`${from} is missing: run the build through "npm run exe"`);
  fs.cpSync(from, to, { recursive: true });
}
