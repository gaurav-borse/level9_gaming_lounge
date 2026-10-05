"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Native <dialog>: focus trap, Esc to close and a backdrop for free. Children only mount while open. */
export function Modal({ open, onClose, title, children, side = false }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const shape = side
    ? "m-0 ml-auto h-dvh max-h-none w-full max-w-[30rem] rounded-none border-y-0 border-r-0"
    : "m-auto w-full max-w-xl rounded-2xl";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
      className={`border border-line bg-panel p-0 text-ink shadow-2xl ${shape}`}
    >
      {open && (
        <div className="flex max-h-dvh flex-col">
          <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="font-display text-xl font-bold tracking-wide">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-mute hover:bg-raised hover:text-ink">
              <X className="size-5" />
            </button>
          </header>
          <div className="overflow-y-auto p-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
