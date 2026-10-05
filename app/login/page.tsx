import { redirect } from "next/navigation";
import { connection } from "next/server";
import { hasAnyUser } from "@/lib/auth-core";
import { currentUser } from "@/lib/session";
import { getSettings } from "@/lib/db/settings";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  await connection();
  if (!hasAnyUser()) redirect("/setup");
  if (await currentUser()) redirect("/");
  const cafe = getSettings();
  const logo = cafe["cafe.logo"];
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          {logo === "builtin:level9" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/brand/logo-hero.png" alt={cafe["cafe.name"]} className="mx-auto w-72 rounded-2xl" />
          ) : logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/brand/logo?v=${encodeURIComponent(logo)}`} alt={cafe["cafe.name"]} className="mx-auto max-h-40 w-auto max-w-full" />
          ) : (
            <h1 className="font-display text-4xl font-bold tracking-wide">{cafe["cafe.name"]}</h1>
          )}
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
