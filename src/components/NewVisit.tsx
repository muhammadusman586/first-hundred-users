"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { makeCrowd } from "@/lib/personas";
import { Person } from "./Person";

const sizes = [5, 10, 25, 50, 100] as const;

export function NewVisit() {
  const router = useRouter();
  const [crowd, setCrowd] = useState<number>(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const people = useMemo(() => makeCrowd(100), []);

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/runs", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: form.get("url"), goal: form.get("goal"), crowd, maySubmit: form.get("maySubmit") === "on", allowed: form.get("allowed") === "on" }),
      });
      const answer = await response.json();
      if (!response.ok) throw new Error(answer.error);
      router.push(`/run/${answer.id}`);
    } catch (failure) {
      setError(failure instanceof Error && failure.message !== "Failed to fetch" ? failure.message : "The app isn't answering. Check that it is still running.");
      setBusy(false);
    }
  }

  const field = "mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-3 text-base placeholder:text-soft/70";
  return (
    <form onSubmit={send} className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,27rem)_1fr]">
      <div>
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl">See where people get stuck on your website</h1>
        <div className="mt-6 grid gap-4">
          <label className="font-semibold">Website
            <input name="url" required autoComplete="url" inputMode="url" placeholder="yourwebsite.com" className={`${field} font-normal`} />
          </label>
          <label className="font-semibold">What should visitors try to do?
            <textarea name="goal" required minLength={5} maxLength={300} rows={2} placeholder="Find out what it costs and start a free trial" className={`${field} resize-none font-normal`} />
          </label>
          <fieldset>
            <legend className="font-semibold">How many visitors?</legend>
            <div className="mt-1.5 grid grid-cols-5 overflow-hidden rounded-lg border border-line bg-white">
              {sizes.map((n) => (
                <label key={n} className="cursor-pointer border-line py-2.5 text-center font-semibold not-first:border-l has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-go">
                  <input type="radio" name="crowd" value={n} checked={crowd === n} onChange={() => setCrowd(n)} className="sr-only" />{n}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-2 text-[15px]">
            <label className="flex gap-3"><input type="checkbox" name="maySubmit" className="mt-1 size-4 shrink-0 accent-go" />Let them send forms with made-up details</label>
            <label className="flex gap-3"><input type="checkbox" name="allowed" required className="mt-1 size-4 shrink-0 accent-go" />This is my website, or I have permission to test it</label>
          </div>
          {error && <p role="alert" className="rounded-lg bg-stuck-pale px-3.5 py-2.5 text-stuck">{error}</p>}
          <button disabled={busy} className="rounded-lg bg-go px-6 py-3.5 text-lg font-semibold text-white transition-[background,scale] hover:bg-go-deep active:scale-[.98] disabled:opacity-60">{busy ? "Sending them in" : `Send ${crowd} visitors`}</button>
        </div>
      </div>
      <div aria-hidden className="order-first flex min-h-40 flex-wrap content-end items-end justify-center gap-x-1.5 gap-y-1 overflow-hidden rounded-2xl bg-floor px-5 pt-8 pb-6 max-lg:hidden lg:order-none lg:gap-x-3 lg:gap-y-3 lg:px-10 lg:self-start">
        {people.map((p, i) => (
          <span key={i} className="transition-[opacity,transform] duration-300 ease-out" style={{ opacity: i < crowd ? 1 : 0.12, transform: i < crowd ? "none" : "translateY(3px)", transitionDelay: `${Math.min(i, 60) * 4}ms` }}>
            <Person persona={p} seat={i + 1} status="standing" size={50} />
          </span>
        ))}
      </div>
    </form>
  );
}
