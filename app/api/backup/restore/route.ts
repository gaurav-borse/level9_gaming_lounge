import { connection } from "next/server";
import { currentUser } from "@/lib/session";
import { audit, dataDir, getDb } from "@/lib/db/index";
import { MAX_UPLOAD, restoreFromUpload } from "@/lib/backup";
import { UserError } from "@/lib/errors";

const reply = (status: number, error: string) => Response.json({ ok: false, error }, { status });

/**
 * Restore from a backup file the owner chose (field "file"). A route and not a server action because a real database is far bigger than the
 * server-action limit. Server actions check the request came from this site for us; a route has to do it itself.
 */
export async function POST(req: Request) {
  await connection();
  const me = await currentUser();
  if (!me) return reply(401, "Sign in first");
  if (me.role !== "owner") return reply(403, "Only the owner can do that");
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) return reply(403, "That request did not come from this app");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD + 1024 * 1024) return reply(413, "That file is too big to be a backup");

  try {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) return reply(400, "Choose a backup file first");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { safety } = restoreFromUpload(getDb(), bytes, dataDir());
    audit(me.id, "backup.restore", `from a file (safety copy: ${safety})`);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof UserError) return reply(400, e.message);
    throw e;
  }
}
