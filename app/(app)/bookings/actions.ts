"use server";
import { act } from "@/lib/action";
import { actorCan } from "@/lib/session";
import { UserError } from "@/lib/errors";
import { int, oneOf, rupeesToPaise, str } from "@/lib/validate";
import { PAYMENT_METHODS } from "@/lib/engine/bill";
import { slotTimes } from "@/lib/booking-time";
import { cancelBooking, createBooking, markCalled, missedBookings } from "@/lib/db/bookings";
import { customerByPhone } from "@/lib/db/customers";
import { normalizePhone } from "@/lib/phone";

const field = (fd: FormData, k: string) => fd.get(k);

export const addBookingAction = async (fd: FormData) =>
  act(async () => {
    const me = await actorCan("bookings");
    const { startAt, endAt } = slotTimes(str(field(fd, "date"), "Date"), str(field(fd, "start"), "Start time"), str(field(fd, "end"), "End time"));
    const paid = field(fd, "advance") === "yes";
    const amount = paid ? rupeesToPaise(field(fd, "amount"), "Advance amount", { min: 1 }) : 0;
    if (paid && !PAYMENT_METHODS.includes(field(fd, "method") as never)) throw new UserError("Choose how the advance was paid");
    return createBooking({
      stationId: int(field(fd, "stationId"), "Station"),
      name: str(field(fd, "name"), "Name", { max: 60 }),
      phone: str(field(fd, "phone"), "Phone number", { max: 30 }),
      startAt,
      endAt,
      advancePaise: amount,
      advanceMethod: paid ? oneOf(field(fd, "method"), PAYMENT_METHODS, "Payment method") : null,
      staffId: me.id,
      now: Date.now(),
    });
  });

export const cancelBookingAction = async (fd: FormData) =>
  act(async () => {
    const me = await actorCan("bookings");
    cancelBooking(int(field(fd, "id"), "Booking"), str(field(fd, "reason"), "Reason", { max: 120 }), me.id, Date.now());
  });

export const markCalledAction = async (id: number) =>
  act(async () => {
    const me = await actorCan("bookings");
    markCalled(int(id, "Booking"), me.id, Date.now());
  });

/** Is this phone number already a saved customer? The booking form shows the answer as they type. */
export const customerLookupAction = async (phone: string) =>
  act(async () => {
    await actorCan("bookings");
    const p = str(phone, "Phone number", { max: 30, required: false });
    const c = customerByPhone(p);
    return {
      valid: normalizePhone(p) !== null,
      customer: c ? { id: c.id, name: c.name, visits: c.visits, missed: missedBookings(c.id, new Date().getTime()) } : null,
    };
  });
