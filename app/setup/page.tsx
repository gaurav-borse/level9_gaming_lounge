import { redirect } from "next/navigation";
import { connection } from "next/server";
import { hasAnyUser } from "@/lib/auth-core";
import { SetupForm } from "./SetupForm";

export default async function SetupPage() {
  await connection();
  if (hasAnyUser()) redirect("/login");
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-xl">
        <h1 className="font-display text-4xl font-bold tracking-wide">Welcome 👋</h1>
        <p className="mb-6 mt-1 text-silver">Let&apos;s set up your lounge. It takes a minute, and you can change everything later in Settings.</p>
        <SetupForm />
      </div>
    </main>
  );
}
