"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutGrid, LogOut, Receipt, Settings } from "lucide-react";
import { logoutAction } from "@/app/login/actions";

const LINKS = [
  { href: "/", label: "Floor", icon: LayoutGrid, owner: false },
  { href: "/bills", label: "Bills", icon: Receipt, owner: false },
  { href: "/settings", label: "Settings", icon: Settings, owner: true },
];

export function NavLinks({ role }: { role: "owner" | "staff" }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1 px-3">
      {LINKS.filter((l) => !l.owner || role === "owner").map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${active ? "bg-brand/15 text-ink shadow-[inset_3px_0_0_var(--color-brand)]" : "text-silver hover:bg-raised hover:text-ink"}`}
          >
            <Icon className="size-[1.15rem]" /> {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function SignOut() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await logoutAction();
        router.push("/login");
        router.refresh();
      }}
      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-mute transition hover:bg-raised hover:text-ink"
    >
      <LogOut className="size-4" /> Sign out
    </button>
  );
}
