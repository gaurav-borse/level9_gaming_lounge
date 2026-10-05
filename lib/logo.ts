import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { UserError } from "./errors.ts";

/** The only file names we ever serve from data/uploads, so a setting can never point outside that folder. */
export const UPLOAD_NAME = /^logo-[0-9a-f]{16}\.(png|jpg|webp)$/;
export const MAX_LOGO_BYTES = 900 * 1024;

/** Identify an image by its first bytes, never by the file name the browser claims. */
export function sniffImage(b: Uint8Array): "png" | "jpg" | "webp" | null {
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

/** Validate and store a logo; returns the new file name. Deletes the previous upload. */
export function saveLogo(dir: string, bytes: Uint8Array, previous: string): string {
  if (bytes.length === 0) throw new UserError("Choose an image file");
  if (bytes.length > MAX_LOGO_BYTES) throw new UserError("That image is too large (max 900 KB)");
  const ext = sniffImage(bytes);
  if (!ext) throw new UserError("Use a PNG, JPG or WebP image");
  const uploads = path.join(dir, "uploads");
  fs.mkdirSync(uploads, { recursive: true });
  const name = `logo-${crypto.randomBytes(8).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(uploads, name), bytes);
  if (UPLOAD_NAME.test(previous)) fs.rmSync(path.join(uploads, previous), { force: true });
  return name;
}
