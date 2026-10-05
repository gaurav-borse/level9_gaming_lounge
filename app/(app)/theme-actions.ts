"use server";
import { cookies } from "next/headers";

/** "light" or "dark" pins the theme; anything else goes back to following the system. */
export async function setThemeAction(theme: string): Promise<void> {
  const jar = await cookies();
  if (theme === "light" || theme === "dark") {
    jar.set("theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "strict", httpOnly: true });
  } else {
    jar.delete("theme");
  }
}
