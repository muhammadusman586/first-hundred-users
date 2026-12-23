import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const face = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-face" });

export const metadata: Metadata = {
  title: { default: "First Hundred Users", template: "%s | First Hundred Users" },
  description: "AI visitors try your website and show you where they got stuck.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={face.variable}>
      <body>
        <header className="mx-auto max-w-6xl px-5 py-5">
          <Link href="/" className="text-lg font-bold tracking-tight">First Hundred Users</Link>
        </header>
        <main className="mx-auto max-w-6xl px-5 pb-24">{children}</main>
      </body>
    </html>
  );
}
