"use client";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { btnPrimaryCls, inputCls, labelCls } from "@/lib/ui";
import { setupAction } from "./actions";

export function SetupForm() {
  const router = useRouter();
  return (
    <ActionForm action={setupAction} success="All set. Please sign in." onSuccess={() => router.push("/login")} className="space-y-6 rounded-2xl border border-line bg-panel p-6">
      <fieldset className="space-y-4">
        <legend className="mb-1 font-display text-xl font-semibold">Your lounge</legend>
        <div>
          <label htmlFor="cafeName" className={labelCls}>Lounge name</label>
          <input id="cafeName" name="cafeName" required maxLength={60} className={inputCls} placeholder="Level 9 Gaming Lounge" />
        </div>
        <div>
          <label htmlFor="upiId" className={labelCls}>UPI ID for payment QR codes (optional)</label>
          <input id="upiId" name="upiId" className={inputCls} placeholder="yourname@bank" />
        </div>
        <label className="flex items-center gap-2 text-sm text-silver">
          <input type="checkbox" name="gst" className="size-4 accent-[var(--color-brand)]" /> Show GST on invoices (prices include 18% GST)
        </label>
        <div>
          <span className={labelCls}>Start with</span>
          <label className="mb-2 flex items-start gap-2 text-sm">
            <input type="radio" name="starter" value="level9" defaultChecked className="mt-1 accent-[var(--color-brand)]" />
            <span>Level 9 starter: Pool, PS5, PC Gaming and Sim Racing zones with their hourly rates, and the Level 9 logo</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" name="starter" value="empty" className="mt-1 accent-[var(--color-brand)]" />
            <span>Empty: I&apos;ll add my own zones, stations and rates</span>
          </label>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-1 font-display text-xl font-semibold">Owner login</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ownerName" className={labelCls}>Your name</label>
            <input id="ownerName" name="ownerName" required maxLength={60} className={inputCls} />
          </div>
          <div>
            <label htmlFor="username" className={labelCls}>Username</label>
            <input id="username" name="username" required autoCapitalize="none" autoComplete="off" className={inputCls} placeholder="owner" />
          </div>
          <div>
            <label htmlFor="pin" className={labelCls}>PIN (4 to 8 digits)</label>
            <input id="pin" name="pin" type="password" inputMode="numeric" required autoComplete="new-password" className={inputCls} />
          </div>
          <div>
            <label htmlFor="pin2" className={labelCls}>Repeat PIN</label>
            <input id="pin2" name="pin2" type="password" inputMode="numeric" required autoComplete="new-password" className={inputCls} />
          </div>
        </div>
        <p className="text-xs text-mute">Forgot the PIN later? Put a new one in a file called <code>reset-owner-pin.txt</code> inside the <code>data</code> folder and restart the app.</p>
      </fieldset>

      <button className={`${btnPrimaryCls} w-full !py-3 text-base`}>Create my lounge</button>
    </ActionForm>
  );
}
