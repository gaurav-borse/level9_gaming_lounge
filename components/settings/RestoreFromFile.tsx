"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { useToast } from "@/components/toast";
import { btnCls, btnDangerCls } from "@/lib/ui";

const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Restore from a backup file the owner downloaded earlier (or copied from a USB drive). Asks first, then replaces the data and goes to sign-in. */
export function RestoreFromFile() {
  const toast = useToast();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function restore() {
    if (!file) return;
    if (!window.confirm(`Restore from "${file.name}"?\n\nEverything entered since that backup was made (bills, customers, settings) will be replaced. A copy of today's data is saved first, so you can undo this. You will have to sign in again.`)) return;
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/backup/restore", { method: "POST", body });
      const r = (await res.json().catch(() => null)) as { ok: boolean; error?: string } | null;
      if (!res.ok || !r?.ok) {
        toast("err", r?.error ?? "The backup could not be restored. Nothing was changed.");
        return;
      }
      toast("ok", "Restored. Sign in again.");
      window.setTimeout(() => { router.replace("/login"); router.refresh(); }, 1200);
    } catch {
      toast("err", "The backup could not be restored. Nothing was changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-line px-6 py-5">
      <h3 className="font-display text-lg font-semibold">Restore from a file</h3>
      <p className="max-w-prose text-sm text-mute">
        Choose a backup file you saved earlier with Download a backup, for example from your Downloads folder or a USB drive.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input ref={input} type="file" accept=".db" className="sr-only" aria-label="Backup file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button type="button" className={btnCls} onClick={() => input.current?.click()}>
          <FileUp className="size-4" aria-hidden /> Choose backup file
        </button>
        {file && (
          <>
            <span className="text-sm text-silver">{file.name} ({size(file.size)})</span>
            <button type="button" className={btnDangerCls} disabled={busy} onClick={restore}>{busy ? "Restoring…" : "Restore this file"}</button>
          </>
        )}
      </div>
    </div>
  );
}
