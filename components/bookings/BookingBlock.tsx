"use client";
import { useState, type ComponentProps } from "react";
import { Modal } from "@/components/modal";
import { BookingActions } from "./BookingActions";

export type Tone = "booked" | "called" | "live" | "done";

export const TONE: Record<Tone, string> = {
  booked: "border-brand/50 bg-brand/15 hover:bg-brand/25",
  called: "border-free/50 bg-free/15 hover:bg-free/25",
  live: "border-warn/50 bg-warn/15 hover:bg-warn/25",
  done: "border-line bg-raised text-mute hover:bg-line",
};

/** One booking on the day timeline: a coloured block that opens the booking's details and actions. */
export function BookingBlock({ tone, left, width, name, time, title, details, actions }: {
  tone: Tone;
  left: number; // percent of the timeline
  width: number;
  name: string;
  time: string;
  title: string;
  details: { label: string; value: string }[];
  actions: ComponentProps<typeof BookingActions>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{ left: `${left}%`, width: `${width}%` }}
        title={`${name}, ${time}`}
        className={`absolute inset-y-1 overflow-hidden rounded-lg border px-2 text-left text-xs leading-tight transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${TONE[tone]}`}
      >
        <span className="block truncate font-semibold">{name}</span>
        <span className="block truncate text-[11px] text-silver">{time}</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
            {details.map((d) => (
              <div key={d.label} className="contents"><dt className="text-mute">{d.label}</dt><dd className="font-medium">{d.value}</dd></div>
            ))}
          </dl>
          <BookingActions {...actions} />
        </div>
      </Modal>
    </>
  );
}
