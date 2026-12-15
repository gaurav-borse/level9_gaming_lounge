import { ChevronDown, KeyRound, ShieldCheck } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { listStaff } from "@/lib/auth-core";
import { GROUPS, PERMS } from "@/lib/access";
import { allAccess } from "@/lib/db/access";
import { btnCls, btnDangerCls, btnPrimaryCls, cardCls, inputCls, labelCls } from "@/lib/ui";
import { createStaffAction, removeStaffAction, renameStaffAction, resetPinAction, saveAccessAction } from "./actions";

/** Super admin only: everyone who can sign in, and for each staff member what they may open or do beyond running the floor. */
export function StaffTab({ meId }: { meId: string }) {
  const staff = listStaff();
  const given = allAccess();
  return (
    <div className="space-y-6">
      <ActionForm action={createStaffAction} success="Staff login created" resetOnSuccess className={`${cardCls} flex flex-wrap items-end gap-3 p-5`}>
        <div>
          <label className={labelCls} htmlFor="sn">Name</label>
          <input id="sn" name="name" required maxLength={60} placeholder="e.g. Rahul Sharma" className={`${inputCls} !w-44`} />
        </div>
        <div>
          <label className={labelCls} htmlFor="su">Username</label>
          <input id="su" name="username" required autoCapitalize="none" autoComplete="off" placeholder="e.g. rahul (used to sign in)" className={`${inputCls} !w-40`} />
        </div>
        <div>
          <label className={labelCls} htmlFor="sp">PIN (4 to 8 digits)</label>
          <input id="sp" name="pin" type="password" inputMode="numeric" autoComplete="new-password" required placeholder="4 to 8 digits" className={`${inputCls} !w-40`} />
        </div>
        <button className={btnPrimaryCls}>Add staff</button>
      </ActionForm>

      <ul className="space-y-4">
        {staff.map((p) => {
          const has = new Set(given.get(p.id) ?? []);
          return (
            <li key={p.id} className={`${cardCls} divide-y divide-line`}>
              <div className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <ActionForm action={renameStaffAction} success="Name changed" className="flex items-center gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <input name="name" required maxLength={60} defaultValue={p.name} aria-label={`Name of @${p.username}`} placeholder="e.g. Rahul Sharma" className={`${inputCls} !w-52 font-semibold`} />
                    <button className={btnCls}>Rename</button>
                    {p.id === meId && <span className="text-sm text-mute">(you)</span>}
                  </ActionForm>
                  <div className="text-sm text-mute">@{p.username} · {p.role === "owner" ? "Super admin" : "Staff"}</div>
                </div>
                <ActionForm action={resetPinAction} success="PIN changed" resetOnSuccess className="flex items-center gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <input name="pin" type="password" inputMode="numeric" autoComplete="new-password" required aria-label={`New PIN for ${p.name}`} placeholder="New PIN" className={`${inputCls} !w-28`} />
                  <button className={btnCls}>Change PIN</button>
                </ActionForm>
                {p.role !== "owner" && (
                  <ActionForm action={removeStaffAction} success="Removed">
                    <input type="hidden" name="id" value={p.id} />
                    <button className={btnDangerCls}>Remove</button>
                  </ActionForm>
                )}
              </div>

              {p.role === "owner" ? (
                <p className="flex items-center gap-2 p-4 text-sm text-mute">
                  <ShieldCheck className="size-4 text-brand-text" aria-hidden /> The super admin can open and do everything, including this page. Nobody else can.
                </p>
              ) : (
                <details className="group/access">
                  <summary className="flex cursor-pointer list-none items-center gap-4 p-4 transition hover:bg-raised/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand/15 text-brand-text" aria-hidden>
                      <KeyRound className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">What {p.name} can open and do</span>
                      <span className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-raised px-2.5 py-0.5 text-xs font-medium text-silver">Run the floor</span>
                        {PERMS.filter((x) => has.has(x.id)).map((x) => (
                          <span key={x.id} className="rounded-full bg-brand/15 px-2.5 py-0.5 text-xs font-semibold text-brand-text">{x.label}</span>
                        ))}
                        {has.size === 0 && <span className="text-xs text-mute">No extra access</span>}
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-1.5 text-sm font-semibold text-ink">
                      <span className="group-open/access:hidden">Edit access</span>
                      <span className="hidden group-open/access:inline">Close</span>
                      <ChevronDown className="size-4 transition-transform group-open/access:rotate-180" aria-hidden />
                    </span>
                  </summary>
                  <ActionForm action={saveAccessAction} success={`Saved access for ${p.name}`} className="flex flex-col gap-6 border-t border-line p-5">
                    <input type="hidden" name="id" value={p.id} />
                    <p className="max-w-prose text-sm text-mute">
                      Everyone can run the floor: start, pause, extend and stop sessions, take payments, sell at the counter and add food. Switch on anything else {p.name} may use. Switching on a page gives everything on that page.
                    </p>
                    {GROUPS.map((g) => (
                      <fieldset key={g.id} className="flex flex-col gap-3">
                        <legend className="text-sm font-semibold">{g.label}<span className="ml-2 font-normal text-mute">{g.hint}</span></legend>
                        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                          {PERMS.filter((x) => x.group === g.id).map((x) => (
                            <label
                              key={x.id}
                              className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-raised/30 p-3 transition hover:border-silver/40 has-[:checked]:border-brand/60 has-[:checked]:bg-brand/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand"
                            >
                              <input type="checkbox" name={x.id} defaultChecked={has.has(x.id)} className="peer sr-only" />
                              <span
                                aria-hidden
                                className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-4"
                              />
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold">{x.label}</span>
                                <span className="mt-0.5 block text-xs leading-snug text-mute">{x.hint}</span>
                              </span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    ))}
                    <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                      <button className={btnPrimaryCls}>Save access</button>
                      <span className="text-xs text-mute">It applies on {p.name}&apos;s next click, no new sign-in needed.</span>
                    </div>
                  </ActionForm>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-mute">Everyone signs in with their own name and PIN. Only you can see this page, Backups and Clear data.</p>
    </div>
  );
}
