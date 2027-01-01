"use client";

import { ChartColumn, ListChecks, Map, Target, Timer } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";

export const NAV = [
  { href: "/city", label: "City", Icon: Map },
  { href: "/tasks", label: "Tasks", Icon: ListChecks },
  { href: "/goals", label: "Goals", Icon: Target },
  { href: "/focus", label: "Focus", Icon: Timer },
  { href: "/stats", label: "Stats", Icon: ChartColumn },
];

function useActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(href + "/");
}

/** Small counts shown on tabs (e.g. tasks due today, coins to collect), rendered on the server. */
export type NavBadges = Partial<Record<string, ReactNode>>;

/** Links in the header on wide screens. */
export function TopNav({ badges }: { badges?: NavBadges }) {
  const isActive = useActive();
  return (
    <nav aria-label="Main" className="hidden gap-1 md:flex">
      {NAV.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={isActive(l.href) ? "page" : undefined}
          className={`flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${
            isActive(l.href) ? "bg-accent text-on-accent" : "text-white/80 hover:bg-white/10"
          }`}
        >
          <l.Icon className="size-4" aria-hidden />
          {l.label}
          {badges?.[l.href]}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Opens each page at its top. Next.js leaves the scroll alone when the new page already counts as visible, but on phones its
 * heading can be hidden behind the menu. Back / forward (the browser restores the scroll) and #links are left alone.
 */
function useStartAtTop() {
  const pathname = usePathname();
  const last = useRef(pathname);
  const wentBack = useRef(false);
  useEffect(() => {
    const onPop = () => {
      wentBack.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    const back = wentBack.current;
    wentBack.current = false;
    if (back || location.hash) return;
    window.scrollTo(0, 0);
    document.querySelector(".app-frame > main")?.scrollTo(0, 0);
  }, [pathname]);
}

/** Tab bar on phones, right under the header; both stay at the top while the page scrolls (see the game layout). */
export function PhoneNav({ badges }: { badges?: NavBadges }) {
  const isActive = useActive();
  useStartAtTop();
  return (
    <nav aria-label="Main" className="border-b border-line bg-surface md:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5 pt-1">
        {NAV.map((l) => {
          const active = isActive(l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  active ? "text-accent-text" : "text-muted"
                }`}
              >
                <span className="relative">
                  <l.Icon className="size-6" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                  {badges?.[l.href] && <span className="absolute -top-1.5 left-4">{badges[l.href]}</span>}
                </span>
                {l.label}
                <span aria-hidden className={`mt-0.5 h-0.5 w-6 rounded-full ${active ? "bg-accent" : "bg-transparent"}`} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
