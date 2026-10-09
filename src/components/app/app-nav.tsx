"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Inbox, LayoutDashboard, List, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLiveStatus } from "@/lib/live-status";

const links = [
  { href: "/", label: "Dashboard", short: "Home", Icon: LayoutDashboard },
  { href: "/deliveries", label: "Deliveries", short: "List", Icon: List },
  { href: "/deliveries/new", label: "New delivery", short: "New", Icon: Plus },
  { href: "/outbox", label: "Outbox", short: "Outbox", Icon: Inbox },
];

export function AppNav() {
  const pathname = usePathname();
  const { paused, nowLabel } = useLiveStatus();
  // /deliveries/new has its own link, so /deliveries is active only for the list and detail pages.
  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/deliveries") return pathname === href || (pathname.startsWith("/deliveries/") && pathname !== "/deliveries/new");
    return pathname === href;
  };
  return (
    <div className="sticky top-0 z-40">
    <header className="flex h-12 items-center gap-3 border-b border-border bg-background px-3 md:gap-6 md:px-4">
      <Link href="/" className="flex shrink-0 items-center gap-2 rounded-sm font-heading text-lg font-semibold focus-visible:outline-2 focus-visible:outline-ring">
        <span aria-hidden className="size-2.5 bg-foreground" />
        FleetOS
      </Link>
      <nav aria-label="Main" className="flex h-full min-w-0 flex-1 items-stretch gap-0 md:gap-4">
        {links.map(({ href, label, short, Icon }) => {
          const on = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-1 whitespace-nowrap px-1 text-sm md:gap-1.5 md:px-2 font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                on ? "text-foreground after:absolute after:inset-x-1 md:after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon aria-hidden className="size-4 md:hidden" />
              <span className="md:hidden">{short}</span>
              <span className="hidden md:inline">{label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="hidden shrink-0 items-center gap-2 text-sm text-muted-foreground md:flex">
        {paused ? (
          <span role="status" className="rounded-sm bg-delayed/12 px-2 py-0.5 text-xs text-delayed">
            <span className="lg:hidden">Paused, retrying</span>
            <span className="hidden lg:inline">Live updates paused, retrying</span>
          </span>
        ) : (
          <>
            <span className="live-dot" aria-hidden />
            <span>Live</span>
            {nowLabel && <span className="hidden font-mono text-data lg:inline">{nowLabel}</span>}
          </>
        )}
        {/* Dropped below lg while paused, so the longer pill fits beside the full labels at md. */}
        <span className={paused ? "hidden lg:contents" : "contents"}>
          <span className="text-border-strong" aria-hidden>|</span>
          <span>Demo Dispatcher</span>
        </span>
      </div>
    </header>
    {paused && (
      <div role="status" className="bg-delayed/12 px-3 py-1 text-xs text-delayed md:hidden">Live updates paused, retrying</div>
    )}
    </div>
  );
}
