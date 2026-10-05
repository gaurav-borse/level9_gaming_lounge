import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter, Rajdhani } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/toast";
import { getSetting } from "@/lib/db/settings";

const display = Rajdhani({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-rajdhani" });
const sans = Inter({ subsets: ["latin"], variable: "--font-inter" });

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return { title: getSetting("cafe.name"), description: "Gaming lounge management" };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // read settings per request, never at build time
  const accent = getSetting("cafe.accent");
  const style = /^#[0-9a-f]{6}$/i.test(accent) ? ({ "--color-brand": accent } as React.CSSProperties) : undefined;
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`} style={style}>
      <body className="min-h-dvh antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
