"use client";
import { btnDangerCls } from "@/lib/ui";

/** A submit button that asks "are you sure?" first. Put it inside an ActionForm; cancelling stops the form from submitting. */
export function DeleteButton({ label = "Delete", confirmText }: { label?: string; confirmText: string }) {
  return (
    <button
      type="submit"
      className={btnDangerCls}
      onClick={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {label}
    </button>
  );
}
