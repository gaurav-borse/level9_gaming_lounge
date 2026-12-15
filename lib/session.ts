import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth.ts";
import type { Role } from "./auth-core.ts";
import { UserError } from "./errors.ts";
import { PERM_IDS, canOf } from "./access.ts";
import type { Can, Perm } from "./access.ts";
import { getAccess } from "./db/access.ts";

/** `perms` is everything this person may open or do beyond the floor: all of it for the owner (super admin), what was granted for staff. */
export type Me = { id: string; name: string; username: string; role: Role; perms: Perm[]; can: Can };

export async function currentUser(): Promise<Me | null> {
  const h = await headers(); // first: it makes the page dynamic before anything touches the database
  const s = await getAuth().auth.api.getSession({ headers: h });
  if (!s) return null;
  const u = s.user as typeof s.user & { role?: string; username?: string };
  const role: Role = u.role === "owner" ? "owner" : "staff";
  const perms = role === "owner" ? [...PERM_IDS] : getAccess(u.id); // read on every request, so a change by the super admin applies on the next click
  return { id: u.id, name: u.name, username: u.username ?? u.name, role, perms, can: canOf(perms) };
}

/** For pages and layouts: send signed-out visitors to the login screen. */
export async function requireUser(): Promise<Me> {
  const me = await currentUser();
  if (!me) redirect("/login");
  return me;
}

export async function requireOwnerPage(): Promise<Me> {
  const me = await requireUser();
  if (me.role !== "owner") redirect("/");
  return me;
}

/** For pages: the person must be allowed this page, or they are sent back to the floor. */
export async function requirePage(perm: Perm): Promise<Me> {
  const me = await requireUser();
  if (!me.can(perm)) redirect("/");
  return me;
}

/** For server actions: throw a message the screen can show instead of redirecting mid-action. */
export async function actor(): Promise<Me> {
  const me = await currentUser();
  if (!me) throw new UserError("You were signed out. Sign in again.");
  return me;
}

export async function ownerActor(): Promise<Me> {
  const me = await actor();
  if (me.role !== "owner") throw new UserError("Only the owner can do that");
  return me;
}

/** For server actions: the person must hold this permission (the owner always does). */
export async function actorCan(perm: Perm): Promise<Me> {
  const me = await actor();
  if (!me.can(perm)) throw new UserError("You don't have access to that. Ask the owner.");
  return me;
}
