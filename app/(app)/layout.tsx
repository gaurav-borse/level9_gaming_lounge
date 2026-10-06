import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { hasAnyUser } from "@/lib/auth-core";
import { requireUser } from "@/lib/session";
import { isSetupDone } from "@/lib/db/settings";
import { parseAccent } from "@/lib/accent";
import { lowStockCount } from "@/lib/db/menu";
import { getSetting } from "@/lib/db/settings";
import { logoSources } from "@/lib/logo";
import { AppShell } from "@/components/app-shell";
import { AccentPicker } from "@/components/accent-picker";
import { Clock } from "@/components/clock";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await connection(); // always per request: never touch the database while building
  if (!hasAnyUser() || !isSetupDone()) redirect("/setup");
  const me = await requireUser();
  const jar = await cookies();
  return (
    <AppShell
      name={me.name}
      brand={{ name: getSetting("cafe.name"), logo: logoSources(getSetting("cafe.logo")) }}
      role={me.role}
      initialCollapsed={jar.get("sidebar")?.value === "collapsed"}
      lowStock={lowStockCount()}
      tools={
        <>
          <div className="mr-auto"><Clock /></div>
          <ThemeToggle />
          <AccentPicker current={parseAccent(jar.get("accent")?.value)} />
        </>
      }
    >
      {children}
    </AppShell>
  );
}
