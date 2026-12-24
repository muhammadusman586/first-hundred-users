"use client";
import {
  Footprints,
  LayoutDashboard,
  Menu,
  Settings,
  Plus,
  TriangleAlert,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Logo } from "../landing/Logo";

export type Counts = { visits: number; problems: number };

const row =
  "group flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-muted transition-colors hover:bg-tint hover:text-ink aria-[current=page]:bg-tint-strong aria-[current=page]:font-medium aria-[current=page]:text-ink max-lg:min-h-11 pointer-coarse:min-h-11";
const heading = "px-2.5 pb-1.5 text-xs font-medium text-muted";

function Item({
  href,
  icon: Icon,
  label,
  count,
  current,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  count?: number;
  current: boolean;
}) {
  return (
    <li>
      <Link href={href} aria-current={current ? "page" : undefined} className={row}>
        <Icon
          size={16}
          strokeWidth={1.75}
          className="shrink-0 transition-[translate] duration-200 ease-out group-hover:translate-x-0.5"
        />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {count !== undefined && count > 0 && (
          <span className="font-mono text-xs text-muted tabular-nums">{count}</span>
        )}
      </Link>
    </li>
  );
}

export function Links({ counts }: { counts?: Counts }) {
  const path = usePathname();
  const site = useSearchParams().get("site");
  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      <ul className="grid gap-0.5">
        <Item
          href="/app"
          icon={LayoutDashboard}
          label="Overview"
          current={path === "/app" && !site}
        />
        <Item href="/app/new" icon={Plus} label="New visit" current={path === "/app/new"} />
      </ul>
      <div>
        <p className={heading}>Results</p>
        <ul className="grid gap-0.5">
          <Item
            href="/app/visits"
            icon={Footprints}
            label="Visits"
            count={counts?.visits}
            current={path === "/app/visits" || path.startsWith("/run/")}
          />
          <Item
            href="/app/problems"
            icon={TriangleAlert}
            label="Problems"
            count={counts?.problems}
            current={path === "/app/problems"}
          />
          <Item
            href="/app/visitors"
            icon={Users}
            label="Visitors"
            current={path === "/app/visitors"}
          />
        </ul>
      </div>
      <ul className="border-t border-line pt-4">
        <Item
          href="/app/settings"
          icon={Settings}
          label="Settings"
          current={path.startsWith("/app/settings")}
        />
      </ul>
    </nav>
  );
}

export function PhoneMenu({ children }: { children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => dialog.current?.close(), [path, search]);
  return (
    <>
      <button
        type="button"
        aria-label="Open menu"
        onClick={() => dialog.current?.showModal()}
        className="grid size-11 place-items-center rounded-lg text-ink-2 hover:bg-tint-strong lg:hidden"
      >
        <Menu size={18} strokeWidth={1.75} />
      </button>
      <dialog
        ref={dialog}
        aria-label="Menu"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-line bg-card p-0 text-ink transition-[translate,display,overlay] transition-discrete duration-250 ease-out not-open:-translate-x-full backdrop:bg-black/50 backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-250 not-open:backdrop:opacity-0 starting:open:-translate-x-full starting:open:backdrop:opacity-0"
      >
        <div className="flex h-full flex-col gap-6 overflow-y-auto p-4">
          <div className="flex items-center justify-between">
            <Logo />
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => dialog.current?.close()}
              className="grid size-11 place-items-center rounded-lg text-muted hover:bg-tint-strong"
            >
              <X size={18} strokeWidth={1.75} />
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}

const names: Record<string, string> = {
  "/app": "Overview",
  "/app/settings": "Settings",
  "/app/settings/usage": "Usage",
  "/app/settings/your-data": "Your data",
  "/app/account": "Account",
  "/app/account/security": "Security",
  "/app/new": "New visit",
  "/app/visits": "Visits",
  "/app/problems": "Problems",
  "/app/visitors": "Visitors",
};

export function Crumbs() {
  const path = usePathname();
  const site = useSearchParams().get("site");
  const run = path.match(/^\/run\/[^/]+/)?.[0];
  const trail: [string, string?][] = run
    ? [
        ["Visits", "/app/visits"],
        ["Results", path === run ? undefined : run],
        ...(path.includes("/visitor/")
          ? [["Replay"] as [string]]
          : path.endsWith("/compare")
            ? [["Compare"] as [string]]
            : []),
      ]
    : /^\/app\/(settings|account)\/./.test(path)
      ? [
          path.startsWith("/app/settings")
            ? ["Settings", "/app/settings"]
            : ["Account", "/app/account"],
          [names[path] ?? "Not found"],
        ]
      : [
          [names[path] ?? "Not found", site && names[path] ? path : undefined],
          ...(site && names[path] ? [[site] as [string]] : []),
        ];
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-2 text-sm">
        {trail.map(([label, href], i) => (
          <li
            key={label}
            className={`flex min-w-0 items-center gap-2 ${trail.length > 2 && i === 0 ? "max-sm:hidden" : ""}`}
          >
            {i > 0 && (
              <span
                aria-hidden
                className={`text-faint ${trail.length > 2 && i === 1 ? "max-sm:hidden" : ""}`}
              >
                /
              </span>
            )}
            {href ? (
              <Link
                href={href}
                className="flex min-h-11 items-center text-muted transition-colors hover:text-ink"
              >
                {label}
              </Link>
            ) : (
              <span className="truncate font-medium">{label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
