"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { loginAction } from "./actions";
import { unlockAudio } from "@/lib/alerts";
import { btnPrimaryCls, inputCls, labelCls } from "@/lib/ui";

export function LoginForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-4 rounded-2xl border border-line bg-panel p-6"
      onSubmit={(e) => {
        e.preventDefault();
        unlockAudio(); // this click is what lets the timer alerts make sound later
        const fd = new FormData(e.currentTarget);
        setError("");
        start(async () => {
          const r = await loginAction(String(fd.get("username") ?? ""), String(fd.get("pin") ?? ""));
          if (r.ok) {
            router.push("/");
            router.refresh();
          } else setError(r.error);
        });
      }}
    >
      <div>
        <label htmlFor="username" className={labelCls}>Username</label>
        <input id="username" name="username" autoComplete="username" autoCapitalize="none" autoFocus required placeholder="Your username, e.g. owner" className={inputCls} />
      </div>
      <div>
        <label htmlFor="pin" className={labelCls}>PIN</label>
        <input id="pin" name="pin" type="password" inputMode="numeric" autoComplete="current-password" required placeholder="Your PIN" className={inputCls} />
      </div>
      {error && <p role="alert" className="text-sm text-over">{error}</p>}
      <button disabled={pending} className={`${btnPrimaryCls} w-full !py-3`}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
