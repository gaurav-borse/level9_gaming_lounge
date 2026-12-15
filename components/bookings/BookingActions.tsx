"use client";
import { MessageCircle, PhoneCall } from "lucide-react";
import { useCall } from "@/lib/useCall";
import { ActionForm } from "@/components/action-form";
import { DialogButton } from "@/components/dialog-button";
import { cancelBookingAction, markCalledAction } from "@/app/(app)/bookings/actions";
import { btnCls, btnPrimaryCls, inputCls, labelCls } from "@/lib/ui";

/** What staff can do with one booking: ring the customer, note that they did, send the confirmation again, or cancel. */
export function BookingActions({ id, name, phone, active, called, started, wa }: {
  id: number;
  name: string;
  phone: string; // digits with country code
  active: boolean; // still booked
  called: boolean;
  started: boolean; // a session is running for it
  wa: string | null; // WhatsApp link with the confirmation text
}) {
  const { call, pending } = useCall();
  if (!active) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={`tel:+${phone}`} className={btnCls}><PhoneCall className="size-4" aria-hidden /> Call</a>
      {!called && !started && (
        <button type="button" disabled={pending} className={btnCls} onClick={() => call(() => markCalledAction(id), { ok: "Marked as called" })}>Mark as called</button>
      )}
      {wa && <a href={wa} target="_blank" rel="noreferrer" className={btnCls}><MessageCircle className="size-4" aria-hidden /> Resend on WhatsApp</a>}
      {!started && (
        <DialogButton danger label="Cancel booking" title={`Cancel ${name}'s booking`}>
          <ActionForm action={cancelBookingAction} success="Booking cancelled" className="flex flex-col gap-4">
            <input type="hidden" name="id" value={id} />
            <div>
              <label className={labelCls} htmlFor={`cr-${id}`}>Why is it cancelled?</label>
              <input id={`cr-${id}`} name="reason" required maxLength={120} placeholder="e.g. customer called to cancel" className={inputCls} autoFocus />
            </div>
            <button className={btnPrimaryCls}>Cancel booking</button>
          </ActionForm>
        </DialogButton>
      )}
    </div>
  );
}
