import { all, get, run, tx, audit } from "./index.ts";
import { UserError } from "../errors.ts";
import { PERMS, cleanPerms } from "../access.ts";
import type { Perm } from "../access.ts";

/** What one person has been given beyond the floor. Names that are no longer real permissions are ignored. */
export function getAccess(userId: string): Perm[] {
  return cleanPerms(all<{ perm: string }>("SELECT perm FROM user_access WHERE user_id = ?", userId).map((r) => r.perm));
}

/** Everyone's grants at once, for the Access page. */
export function allAccess(): Map<string, Perm[]> {
  const by = new Map<string, string[]>();
  for (const r of all<{ userId: string; perm: string }>("SELECT user_id AS userId, perm FROM user_access")) by.set(r.userId, [...(by.get(r.userId) ?? []), r.perm]);
  return new Map([...by].map(([id, list]) => [id, cleanPerms(list)]));
}

/**
 * Replace what a person may do. The super admin (the owner login) always has everything and cannot be edited here.
 * Only real permissions are stored. Returns what changed, in words, for the activity log.
 */
export function setAccess(userId: string, wanted: readonly string[], byId: string, now = Date.now()): string {
  const next = cleanPerms(wanted);
  return tx(() => {
    const u = get<{ name: string; role: string }>("SELECT name, role FROM user WHERE id = ?", userId);
    if (!u) throw new UserError("Person not found");
    if (u.role === "owner") throw new UserError("The super admin always has full access");
    const was = getAccess(userId);
    run("DELETE FROM user_access WHERE user_id = ?", userId);
    for (const p of next) run("INSERT INTO user_access (user_id, perm) VALUES (?, ?)", userId, p);
    const label = (p: Perm) => PERMS.find((x) => x.id === p)!.label;
    const added = next.filter((p) => !was.includes(p)).map(label);
    const removed = was.filter((p) => !next.includes(p)).map(label);
    const text = [added.length ? `gave ${added.join(", ")}` : "", removed.length ? `took away ${removed.join(", ")}` : ""].filter(Boolean).join("; ");
    if (text) audit(byId, "access.change", `${u.name}: ${text}`, now);
    return text;
  });
}

/** When a person is removed, their grants go with them. */
export const clearAccess = (userId: string): void => void run("DELETE FROM user_access WHERE user_id = ?", userId);
