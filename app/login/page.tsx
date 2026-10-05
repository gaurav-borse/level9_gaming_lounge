import { redirect } from "next/navigation";
import { connection } from "next/server";
import { hasAnyUser } from "@/lib/auth-core";
import { currentUser } from "@/lib/session";
import { BRAND } from "@/lib/brand";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  await connection();
  if (!hasAnyUser()) redirect("/setup");
  if (await currentUser()) redirect("/");
  return (
    <main className="force-dark texture-carbon grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto w-72 overflow-hidden rounded-2xl bg-plate shadow-[0_0_60px_-10px_rgb(212_18_28/0.45)] ring-1 ring-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={BRAND.logo.hero} alt={BRAND.name} className="h-auto w-full" />
          </div>
          <p className="mt-5 font-display text-xs font-semibold uppercase tracking-[0.3em] text-silver">{BRAND.tagline}</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
