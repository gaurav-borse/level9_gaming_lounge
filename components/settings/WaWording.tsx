"use client";
import { useEffect, useRef, useState } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { inputCls, labelCls } from "@/lib/ui";
import { unknownWords } from "@/lib/whatsapp/compose";
import type { MessageType } from "@/lib/whatsapp/compose";

const MAX = 1000; // same limit the server applies

/**
 * The wording box for one WhatsApp message. It starts with the text that is used today (standard or the lounge's own), so changing a few words never means retyping the rest.
 * The {words} are added with buttons, so nobody types a brace by hand, and a word the app does not know is flagged here and refused on save.
 */
export function WaWording({ id, name, type, start, standard, words }: { id: string; name: string; type: MessageType; start: string; standard: string; words: string[] }) {
  const [text, setText] = useState(start);
  const box = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null); // where the cursor goes after a word is added
  useEffect(() => {
    if (caret.current === null) return;
    box.current?.focus();
    box.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [text]);

  const isStandard = text.replace(/\r\n?/g, "\n").trim() === standard.trim();
  const bad = unknownWords(type, text);
  const add = (word: string) => {
    const at = box.current?.selectionStart ?? text.length;
    const to = box.current?.selectionEnd ?? at;
    const next = `${text.slice(0, at)}{${word}}${text.slice(to)}`;
    if (next.length > MAX) return;
    caret.current = at + word.length + 2;
    setText(next);
  };
  return (
    <div className="grid gap-2">
      <div className="flex items-end justify-between gap-3">
        <label className={labelCls} htmlFor={id}>Wording</label>
        <button
          type="button"
          disabled={isStandard}
          onClick={() => setText(standard)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-brand-text transition hover:bg-raised disabled:cursor-default disabled:text-mute disabled:opacity-60 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-brand"
        >
          <RotateCcw className="size-3.5" aria-hidden /> Reset
        </button>
      </div>
      <textarea ref={box} id={id} name={name} rows={3} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} aria-describedby={`${id}-words`} className={`${inputCls} field-sizing-content max-h-[32rem] font-mono text-[13px] leading-relaxed`} />
      <div id={`${id}-words`} className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-mute">Add a word where the cursor is. It is filled in for each customer:</span>
        {words.map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => add(w)}
            className="rounded-md border border-line bg-raised px-1.5 py-0.5 font-mono text-xs text-ink transition hover:border-brand focus-visible:outline-2 focus-visible:outline-brand"
          >
            {`{${w}}`}
          </button>
        ))}
      </div>
      <p role="status" className={bad.length ? "flex items-start gap-1.5 text-xs font-semibold text-over" : "sr-only"}>
        {bad.length > 0 && (
          <>
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
            <span>{bad.map((w) => `{${w}}`).join(", ")} {bad.length === 1 ? "is not a word" : "are not words"} the app fills in. Use the buttons above, or this will be refused on save.</span>
          </>
        )}
      </p>
    </div>
  );
}
