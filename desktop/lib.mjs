// The parts of the desktop shell that are plain logic (no Electron), so tests can run them.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

/** Where the lounge's data lives: outside the install folder, so an update or an uninstall never touches it. Local, not Roaming: a live database must not sync between computers. */
export const dataFolder = (localAppData) => path.join(localAppData, "Level 9 Lounge", "data");

/** Only WhatsApp message links and phone-call links may leave the app, and they open in the system's own programs. */
export function isAllowedExternal(url) {
  try {
    const u = new URL(url);
    return u.protocol === "tel:" || (u.protocol === "https:" && u.hostname === "wa.me");
  } catch {
    return false;
  }
}

/** Is this address the lounge app itself (on this computer, on the port we started it on)? */
export function isInternal(url, port) {
  try {
    return new URL(url).origin === `http://127.0.0.1:${port}`;
  } catch {
    return false;
  }
}

/** A free port on this computer, found by asking the system for one. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

/** Polls the app's health address until it answers (true), or the time runs out or `alive()` says the server has died (false). */
export async function waitForHealth(port, timeoutMs, alive = () => true) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end && alive()) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (r.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

/** What belongs to the lounge's data in the old folder version (release\data). Pictures and the sign-in secret come too; logs and the browser profile do not. */
const OLD_DATA = ["lounge.db", "lounge.db-wal", "lounge.db-shm", "auth-secret", "uploads", "backups"];

/**
 * Copy the data of the old folder version into the new data folder. Refuses a folder without lounge.db, and never writes over an
 * existing database. It copies to a side folder first, so a failure halfway leaves the new data folder as it was.
 */
export function copyOldData(from, to) {
  if (!fs.existsSync(path.join(from, "lounge.db"))) throw new Error("That folder has no lounge.db, so it is not the lounge's data folder.");
  if (fs.existsSync(path.join(to, "lounge.db"))) throw new Error("There is already data here. Nothing was copied.");
  const side = `${to}.importing`;
  fs.rmSync(side, { recursive: true, force: true });
  fs.mkdirSync(side, { recursive: true });
  try {
    for (const name of OLD_DATA) {
      if (fs.existsSync(path.join(from, name))) fs.cpSync(path.join(from, name), path.join(side, name), { recursive: true });
    }
    fs.mkdirSync(to, { recursive: true });
    for (const name of fs.readdirSync(side)) fs.renameSync(path.join(side, name), path.join(to, name));
  } finally {
    fs.rmSync(side, { recursive: true, force: true });
  }
}
