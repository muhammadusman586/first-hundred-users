import { TopBar } from "./TopBar";

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar />
      <main id="content" tabIndex={-1} className="mx-auto max-w-7xl px-4 pt-8 pb-24 outline-none sm:px-6">{children}</main>
    </>
  );
}
