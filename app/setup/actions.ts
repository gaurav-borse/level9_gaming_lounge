"use server";
import { act } from "@/lib/action";
import { createUser, hasAnyUser } from "@/lib/auth-core";
import { getAuth } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { isValidUpiId } from "@/lib/engine/upi";
import { bool, str } from "@/lib/validate";
import { seedLevel9Starter } from "@/lib/db/seed";
import { setSettings } from "@/lib/db/settings";

export async function setupAction(fd: FormData) {
  return act(async () => {
    if (hasAnyUser()) throw new UserError("Setup is already done. Please sign in.");
    const cafeName = str(fd.get("cafeName"), "Cafe name", { max: 60 });
    const upiId = str(fd.get("upiId"), "UPI ID", { max: 80, required: false });
    if (upiId && !isValidUpiId(upiId)) throw new UserError("That UPI ID doesn't look right. It should look like name@bank.");
    const name = str(fd.get("ownerName"), "Your name", { max: 60 });
    const username = str(fd.get("username"), "Username", { max: 20 }).toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new UserError("Username can use letters, numbers and _ (3 to 20 characters)");
    const pin = String(fd.get("pin") ?? "");
    if (!/^\d{4,8}$/.test(pin)) throw new UserError("PIN must be 4 to 8 digits");
    if (pin !== String(fd.get("pin2") ?? "")) throw new UserError("The two PINs don't match");
    const starter = fd.get("starter") === "level9";

    await createUser(getAuth(), { username, pin, name, role: "owner" });
    if (starter) seedLevel9Starter();
    setSettings({
      "cafe.name": cafeName,
      "cafe.upiId": upiId,
      "gst.enabled": bool(fd.get("gst")) ? "1" : "0",
      "cafe.logo": starter ? "builtin:level9" : "",
      "setup.done": "1",
    });
  });
}
