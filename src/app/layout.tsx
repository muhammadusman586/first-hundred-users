import type { Metadata } from "next";
import localFont from "next/font/local";
import { ThemeScript } from "@/components/ThemeScript";
import { TopBar } from "@/components/TopBar";
import "./globals.css";

const inter = localFont({ src: "./fonts/inter.woff2", weight: "400 700", variable: "--font-inter" });
const mono = localFont({ src: "./fonts/geist-mono.woff2", weight: "400 600", variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: { default: "First Hundred Users", template: "%s | First Hundred Users" },
  description: "AI visitors try your website and show you where they got stuck.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <ThemeScript />
        <a href="#content" className="sr-only z-40 rounded-lg bg-press px-4 py-3 text-press-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
        <TopBar />
        <main id="content" tabIndex={-1} className="mx-auto max-w-7xl px-4 pt-8 pb-24 outline-none sm:px-6">{children}</main>
      </body>
    </html>
  );
}
