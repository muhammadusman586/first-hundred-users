import type { Metadata } from "next";
import localFont from "next/font/local";
import { ThemeScript } from "@/components/ThemeScript";
import "./globals.css";

const sans = localFont({ src: "./fonts/geist.woff2", weight: "100 900", variable: "--font-geist" });
const mono = localFont({
  src: "./fonts/geist-mono.woff2",
  weight: "400 600",
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://127.0.0.1:3050",
  ),
  title: { default: "First Hundred Users", template: "%s | First Hundred Users" },
  description: "AI visitors try your website and show you where they got stuck.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <ThemeScript />
        <a
          href="#content"
          className="sr-only z-40 rounded-lg bg-press px-4 py-3 text-press-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:min-h-11 focus:py-2.5"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
