"use server";
import fs from "node:fs";
import path from "node:path";
import { act } from "@/lib/action";
import { ownerActor } from "@/lib/session";
import { UserError } from "@/lib/errors";
import { bool, hhmm, int, oneOf, rupeesToPaise, str } from "@/lib/validate";
import { isValidUpiId } from "@/lib/engine/upi";
import { createUser, listStaff, removeUser, setPin } from "@/lib/auth-core";
import { getAuth } from "@/lib/auth";
import { audit, dataDir } from "@/lib/db/index";
import { getSetting, setSettings } from "@/lib/db/settings";
import { saveLogo, UPLOAD_NAME } from "@/lib/logo";
import {
  ZONE_KINDS, archivePackage, archiveRate, archiveStation, archiveZone, createStation, createZone, renameZone, savePackage, saveRate, updateStation,
} from "@/lib/db/catalog";

const field = (fd: FormData, k: string) => fd.get(k);

export async function saveCafeAction(fd: FormData) {
  return act(async () => {
    const me = await ownerActor();
    const upiId = str(field(fd, "upiId"), "UPI ID", { max: 80, required: false });
    if (upiId && !isValidUpiId(upiId)) throw new UserError("That UPI ID doesn't look right. It should look like name@bank.");
    setSettings({
      "cafe.name": str(field(fd, "cafeName"), "Lounge name", { max: 60 }),
      "cafe.address": str(field(fd, "address"), "Address", { max: 200, required: false }),
      "cafe.phone": str(field(fd, "phone"), "Phone", { max: 30, required: false }),
      "cafe.gstin": str(field(fd, "gstin"), "GSTIN", { max: 20, required: false }),
      "cafe.upiId": upiId,
      "gst.enabled": bool(field(fd, "gst")) ? "1" : "0",
      "gst.pct": String(int(field(fd, "gstPct"), "GST %", { min: 0, max: 28 })),
      "alert.leadMin": String(int(field(fd, "leadMin"), "Ending-soon warning", { min: 1, max: 120 })),
      "staff.maxDiscountPct": String(int(field(fd, "maxDiscount"), "Staff discount limit", { min: 0, max: 100 })),
    });
    audit(me.id, "settings.cafe", "name, contact, tax or floor settings changed");
  });
}

export async function uploadLogoAction(fd: FormData) {
  return act(async () => {
    const me = await ownerActor();
    const f = field(fd, "logo");
    if (!(f instanceof File)) throw new UserError("Choose an image file");
    const name = saveLogo(dataDir(), new Uint8Array(await f.arrayBuffer()), getSetting("cafe.logo"));
    setSettings({ "cafe.logo": name });
    audit(me.id, "logo.upload", name);
  });
}

/** "builtin" goes back to the Level 9 logo, "none" shows the lounge name instead of a logo. */
export async function resetLogoAction(fd: FormData) {
  return act(async () => {
    const me = await ownerActor();
    const to = oneOf(field(fd, "to"), ["builtin", "none"] as const, "Logo");
    const current = getSetting("cafe.logo");
    if (UPLOAD_NAME.test(current)) fs.rmSync(path.join(dataDir(), "uploads", current), { force: true });
    setSettings({ "cafe.logo": to === "builtin" ? "builtin:level9" : "" });
    audit(me.id, "logo.reset", to);
  });
}

// ---- zones and stations ----
const zoneKind = (fd: FormData) => oneOf(field(fd, "kind"), ZONE_KINDS, "Zone type");

export const createZoneAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    createZone(str(field(fd, "name"), "Zone name", { max: 40 }), zoneKind(fd));
    audit(me.id, "zone.create", String(field(fd, "name")));
  });

export const updateZoneAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    renameZone(int(field(fd, "id"), "Zone"), str(field(fd, "name"), "Zone name", { max: 40 }), zoneKind(fd));
    audit(me.id, "zone.update", String(field(fd, "id")));
  });

export const archiveZoneAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    archiveZone(int(field(fd, "id"), "Zone"));
    audit(me.id, "zone.remove", String(field(fd, "id")));
  });

export const createStationAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    createStation(int(field(fd, "zoneId"), "Zone"), str(field(fd, "name"), "Station name", { max: 40 }));
    audit(me.id, "station.create", String(field(fd, "name")));
  });

export const updateStationAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    updateStation(int(field(fd, "id"), "Station"), str(field(fd, "name"), "Station name", { max: 40 }), bool(field(fd, "maintenance")));
    audit(me.id, "station.update", String(field(fd, "id")));
  });

export const archiveStationAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    archiveStation(int(field(fd, "id"), "Station"));
    audit(me.id, "station.remove", String(field(fd, "id")));
  });

// ---- rates and packages ----
export async function saveRateAction(fd: FormData) {
  return act(async () => {
    const me = await ownerActor();
    let daysMask = 0;
    for (let d = 0; d < 7; d++) if (bool(field(fd, `d${d}`))) daysMask |= 1 << d;
    if (daysMask === 0) throw new UserError("Pick at least one day");
    const fromMin = hhmm(field(fd, "from"), "From");
    const toMin = hhmm(field(fd, "to"), "Until", true);
    if (fromMin === toMin) throw new UserError("From and Until can't be the same time");
    const idRaw = field(fd, "id");
    const extra = str(field(fd, "extra"), "Extra controller price", { max: 12, required: false });
    saveRate({
      id: idRaw ? int(idRaw, "Rate") : undefined,
      zoneId: int(field(fd, "zoneId"), "Zone"),
      name: str(field(fd, "name"), "Rate name", { max: 40 }),
      hourlyPaise: rupeesToPaise(field(fd, "hourly"), "Hourly rate"),
      extraControllerPaise: extra ? rupeesToPaise(extra, "Extra controller price") : 0,
      incrementMin: int(field(fd, "increment"), "Billing step", { min: 1, max: 240 }),
      minMinutes: int(field(fd, "min"), "Minimum minutes", { min: 0, max: 600 }),
      graceMin: int(field(fd, "grace"), "Free minutes", { min: 0, max: 120 }),
      daysMask,
      fromMin,
      toMin,
      priority: int(field(fd, "priority"), "Priority", { min: 0, max: 100 }),
    });
    audit(me.id, "rate.save", `${String(field(fd, "name"))} ${String(field(fd, "hourly"))}/hr`);
  });
}

export const archiveRateAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    archiveRate(int(field(fd, "id"), "Rate"));
    audit(me.id, "rate.remove", String(field(fd, "id")));
  });

export async function savePackageAction(fd: FormData) {
  return act(async () => {
    const me = await ownerActor();
    const idRaw = field(fd, "id");
    savePackage({
      id: idRaw ? int(idRaw, "Package") : undefined,
      zoneId: int(field(fd, "zoneId"), "Zone"),
      name: str(field(fd, "name"), "Package name", { max: 40 }),
      minutes: int(field(fd, "minutes"), "Minutes", { min: 1, max: 1440 }),
      pricePaise: rupeesToPaise(field(fd, "price"), "Price"),
    });
    audit(me.id, "package.save", `${String(field(fd, "name"))} ${String(field(fd, "price"))}`);
  });
}

export const archivePackageAction = async (fd: FormData) =>
  act(async () => {
    const me = await ownerActor();
    archivePackage(int(field(fd, "id"), "Package"));
    audit(me.id, "package.remove", String(field(fd, "id")));
  });

// ---- staff ----
const pin = (fd: FormData) => {
  const p = String(field(fd, "pin") ?? "");
  if (!/^\d{4,8}$/.test(p)) throw new UserError("PIN must be 4 to 8 digits");
  return p;
};

export async function createStaffAction(fd: FormData) {
  return act(async () => {
    const me = await ownerActor();
    const username = str(field(fd, "username"), "Username", { max: 20 }).toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new UserError("Username can use letters, numbers and _ (3 to 20 characters)");
    await createUser(getAuth(), { username, pin: pin(fd), name: str(field(fd, "name"), "Name", { max: 60 }), role: "staff" });
    audit(me.id, "staff.create", username);
  });
}

export async function resetPinAction(fd: FormData) {
  return act(async () => {
    const me = await ownerActor();
    const id = str(field(fd, "id"), "Person", { max: 64 });
    if (!listStaff().some((s) => s.id === id)) throw new UserError("Person not found");
    await setPin(getAuth(), id, pin(fd));
    audit(me.id, "staff.pin_reset", id);
  });
}

export async function removeStaffAction(fd: FormData) {
  return act(async () => {
    const me = await ownerActor();
    const id = str(field(fd, "id"), "Person", { max: 64 });
    const target = listStaff().find((s) => s.id === id);
    if (!target) throw new UserError("Person not found");
    if (target.role === "owner") throw new UserError("The owner can't be removed");
    await removeUser(getAuth(), id);
    audit(me.id, "staff.remove", `${target.username} (${id})`);
  });
}
