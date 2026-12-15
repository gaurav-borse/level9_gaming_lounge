"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Boxes, CalendarClock, ChartColumn, ChevronsLeft, LayoutGrid, LogOut, Receipt, Settings, Users } from "lucide-react";
import { logoutAction } from "@/app/login/actions";
import { setSidebarAction } from "@/app/(app)/theme-actions";
import { BrandIcon, BrandWide } from "@/components/brand";
import type { LogoSources } from "@/lib/logo";
import { canOpenSettings } from "@/lib/access";
import type { Perm } from "@/lib/access";

// `perm` is what the super admin switches on per person; the floor is open to everyone, Settings opens with any Settings tab.
const LINKS: { href: string; label: string; icon: typeof LayoutGrid; perm: Perm | "settings" | null }[] = [
  { href: "/", label: "Floor", icon: LayoutGrid, perm: null },
  { href: "/bookings", label: "Slot booking", icon: CalendarClock, perm: "bookings" },
  { href: "/bills", label: "Bills", icon: Receipt, perm: "bills" },
  { href: "/customers", label: "Customers", icon: Users, perm: "customers" },
  { href: "/menu", label: "Menu & stock", icon: Boxes, perm: "stock" },
  { href: "/reports", label: "Reports", icon: ChartColumn, perm: "reports" },
  { href: "/settings", label: "Settings", icon: Settings, perm: "settings" },
];

// Same box for every sidebar entry. Below 1280px the sidebar is a top bar of icons; from 1280px it is a labelled column
// (or icon-only when collapsed: the .side-* rules in globals.css handle that).
/** True while the app answers. */
async function alive(): Promise<boolean> {
  try {
    return (await fetch("/api/health", { cache: "no-store" })).ok;
  } catch {
    return false;
  }
}

const item =
  "side-link flex size-10 items-center justify-center gap-3 rounded-2xl transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:size-11 xl:size-auto xl:justify-start xl:px-3.5 xl:py-2.5";

function Label({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="side-label hidden text-sm font-medium xl:inline">{children}</span>
      <span className="sr-only xl:hidden">{children}</span>
    </>
  );
}

/** Page frame: rounded sidebar (collapsible on desktop) plus the page. `tools` sits top right on every page. */
export function AppShell({ name, brand, owner, perms, initialCollapsed, lowStock, tools, children }: {
  name: string;
  brand: { name: string; logo: LogoSources };
  owner: boolean; // the super admin
  perms: Perm[];
  initialCollapsed: boolean;
  lowStock: number; // items that are low or out: shown as a badge on Menu & stock
  tools: ReactNode;
  children: ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  const [offline, setOffline] = useState(false);

  // The app can stop under us (a crash, a restart of the computer's service). Ask it every few seconds; when it stops answering, say so
  // instead of leaving buttons that silently do nothing, and when it comes back, reload (the sign-in page: stopping signs everyone out).
  useEffect(() => {
    let fails = 0;
    let down = false;
    const id = setInterval(async () => {
      if (await alive()) {
        fails = 0;
        if (down) location.reload();
      } else if (++fails >= 2) {
        down = true;
        setOffline(true);
      }
    }, 4000);
    return () => clearInterval(id);
  }, []);

  const toggle = () => {
    setCollapsed(!collapsed);
    void setSidebarAction(!collapsed);
  };

  return (
    <div
      data-collapsed={collapsed}
      className="shell mx-auto my-2 w-[calc(100%-1rem)] max-w-[110rem] rounded-4xl bg-bg p-3 sm:my-3 sm:w-[calc(100%-1.5rem)] sm:p-4 xl:grid xl:gap-6 print:m-0 print:block print:w-full print:max-w-none print:rounded-none print:bg-white print:p-0"
    >
      <nav
        aria-label="Main"
        className="side no-print mb-4 flex items-center justify-between gap-2 rounded-4xl bg-panel p-3 xl:sticky xl:top-3 xl:mb-0 xl:h-[calc(100dvh-2.5rem)] xl:flex-col xl:items-stretch xl:justify-start xl:gap-0 xl:overflow-y-auto xl:p-4"
      >
        <Link href="/" aria-label={`${brand.name}, floor`} className="side-logo-link shrink-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand xl:block xl:w-full">
          <BrandWide name={brand.name} logo={brand.logo} className="side-logo-wide hidden w-full xl:flex" />
          <BrandIcon name={brand.name} logo={brand.logo} className="side-logo-icon size-10 sm:size-12 xl:mx-auto" />
        </Link>

        <ul className="flex items-center gap-1 xl:mt-6 xl:flex-col xl:items-stretch xl:gap-1.5">
          {LINKS.filter((l) => (l.perm === null ? true : l.perm === "settings" ? canOpenSettings(owner, perms) : perms.includes(l.perm))).map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`${item} relative ${active ? "bg-brand text-on-brand" : "text-silver hover:bg-raised hover:text-ink"}`}
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <Label>{label}</Label>
                  {href === "/menu" && lowStock > 0 && (
                    <span className="side-badge absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-warn px-1 text-[10px] font-bold leading-4 text-neutral-950 xl:right-3 xl:top-1/2 xl:-translate-y-1/2">
                      {lowStock}
                      <span className="sr-only"> items low or out of stock</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-1 xl:mt-auto xl:flex-col xl:items-stretch xl:gap-1.5">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="side-link hidden items-center gap-3 rounded-2xl px-3.5 py-2.5 text-silver transition hover:bg-raised hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand xl:flex"
          >
            <ChevronsLeft className="side-chevron size-5 shrink-0" aria-hidden />
            <span className="side-label text-sm font-medium">Collapse</span>
          </button>
          <div className="my-2 hidden border-t border-line xl:block" />
          <p className="side-user hidden px-3.5 xl:block">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="text-xs text-mute">{owner ? "Super admin" : "Staff"}</span>
          </p>
          <button
            type="button"
            onClick={async () => {
              await logoutAction();
              router.push("/login");
              router.refresh();
            }}
            className={`${item} text-silver hover:bg-raised hover:text-ink`}
          >
            <LogOut className="size-5 shrink-0" aria-hidden />
            <Label>Sign out</Label>
          </button>
        </div>
      </nav>

      {offline && (
        <div role="alert" className="fixed inset-0 z-50 grid place-items-center bg-bg p-6 text-center">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-wide">The app is not running</h1>
            <p className="mt-2 text-silver">Close this window and open Level 9 Lounge again. Your data is safe.</p>
          </div>
        </div>
      )}

      <main className="min-w-0">
        <div className="no-print mb-4 flex items-center justify-end gap-3">{tools}</div>
        {children}
      </main>
    </div>
  );
}
