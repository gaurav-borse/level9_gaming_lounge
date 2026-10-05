import { redirect } from "next/navigation";
import { connection } from "next/server";
import { hasAnyUser } from "@/lib/auth-core";
import { requireUser } from "@/lib/session";
import { getSettings, isSetupDone } from "@/lib/db/settings";
import { Brand } from "@/components/brand";
import { Clock } from "@/components/clock";
import { NavLinks, SignOut } from "@/components/nav";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await connection(); // always per request: never touch the database while building
  if (!hasAnyUser() || !isSetupDone()) redirect("/setup");
  const me = await requireUser();
  const cafe = getSettings();
  return (
    <div className="flex min-h-dvh">
      <aside className="no-print sticky top-0 flex h-dvh w-60 shrink-0 flex-col border-r border-line bg-panel">
        <div className="px-4 pb-4 pt-5">
          <Brand name={cafe["cafe.name"]} logo={cafe["cafe.logo"]} />
        </div>
        <NavLinks role={me.role} />
        <div className="mt-auto border-t border-line p-3">
          <div className="px-3 pb-2">
            <div className="truncate text-sm font-semibold">{me.name}</div>
            <div className="text-xs capitalize text-mute">{me.role}</div>
          </div>
          <SignOut />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-14 items-center justify-end gap-4 border-b border-line px-6">
          <ThemeToggle />
          <Clock />
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
