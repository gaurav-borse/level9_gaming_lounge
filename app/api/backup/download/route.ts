import fs from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import { currentUser } from "@/lib/session";
import { audit, getDb } from "@/lib/db/index";
import { getSetting } from "@/lib/db/settings";
import { BACKUP_NAME, backupsDir, makeBackup } from "@/lib/backup";

/**
 * A backup as a file the owner can keep anywhere. `?now=1` makes a fresh backup and sends it; `?from=main|second&name=...` sends one from the
 * Restore list. Owner only: a backup holds every bill and customer and the (scrambled) sign-in PINs.
 */
export async function GET(req: Request) {
  await connection();
  const me = await currentUser();
  if (!me) return new Response("Sign in first", { status: 401 });
  if (me.role !== "owner") return new Response("Only the owner can download a backup", { status: 403 });

  const q = new URL(req.url).searchParams;
  let dir: string;
  let name: string;
  if (q.get("now") === "1") {
    const second = getSetting("backup.folder") || undefined;
    dir = backupsDir();
    name = makeBackup(getDb(), dir, { second }).name;
  } else {
    const from = q.get("from");
    const asked = q.get("name") ?? "";
    const other = getSetting("backup.folder");
    if ((from !== "main" && from !== "second") || !BACKUP_NAME.test(asked)) return new Response("That backup is not valid", { status: 400 });
    if (from === "second" && !other) return new Response("No second folder is set", { status: 400 });
    dir = from === "main" ? backupsDir() : other;
    name = asked;
  }
  const file = path.join(dir, name); // the name matched BACKUP_NAME (letters, digits and dashes only), so it cannot leave the folder
  if (!fs.existsSync(file)) return new Response("That backup file is no longer there", { status: 404 });
  audit(me.id, "backup.download", name);
  return new Response(new Uint8Array(fs.readFileSync(file)), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
