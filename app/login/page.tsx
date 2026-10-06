import { redirect } from "next/navigation";
import { connection } from "next/server";
import { hasAnyUser } from "@/lib/auth-core";
import { currentUser } from "@/lib/session";
import { BRAND } from "@/lib/brand";
import { getSetting } from "@/lib/db/settings";
import { logoSources } from "@/lib/logo";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  await connection();
  if (!hasAnyUser()) redirect("/setup");
  if (await currentUser()) redirect("/");
  const name = getSetting("cafe.name");
  const setting = getSetting("cafe.logo");
  const logo = logoSources(setting);
  return (
    <main className="force-dark texture-carbon grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto grid w-72 place-items-center overflow-hidden rounded-2xl bg-plate shadow-[0_0_60px_-10px_rgb(0_0_0/0.6)] ring-1 ring-white/10">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={setting === "builtin:level9" ? BRAND.logo.hero : logo.wide} alt={name} className={setting === "builtin:level9" ? "h-auto w-full" : "max-h-44 w-full object-contain p-4"} />
            ) : (
              <h1 className="px-6 py-10 font-display text-3xl font-bold tracking-wide text-white">{name}</h1>
            )}
          </div>
          {setting === "builtin:level9" && <p className="mt-5 font-display text-xs font-semibold uppercase tracking-[0.3em] text-silver">{BRAND.tagline}</p>}
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
