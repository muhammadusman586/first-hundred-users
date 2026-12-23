import Link from "next/link";

export default function NotFound() {
  return <div className="py-24"><h1 className="text-4xl font-bold tracking-tight">Nobody is here</h1><p className="mt-3 text-soft">This visit was deleted or never happened.</p><Link href="/" className="mt-6 inline-block font-semibold text-go underline underline-offset-4">Send new visitors</Link></div>;
}
