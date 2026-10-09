import Link from "next/link";
import { ClockAlert, TriangleAlert, X } from "lucide-react";
import { listHref } from "./list-href";
import { STATUSES, STATUS_LABEL } from "@/server/dto";
import type { ListQuery } from "@/server/dto";
import { cn } from "@/lib/utils";

const chip =
  "inline-flex h-9 items-center gap-1.5 rounded-sm border px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:min-h-10";
const off = "border-border-strong text-muted-foreground hover:bg-surface-hover hover:text-foreground";
const on = "border-foreground bg-foreground text-background";

/** Pure links: the URL is the filter state, so reload/share/back all work. Changing a filter resets to page 1. */
export function DeliveriesFilters({ query }: { query: ListQuery }) {
  const filtered = !!(query.status || query.delayed || query.exception);
  const base = { ...query, page: 1 };
  return (
    <div className="space-y-2">
      <nav aria-label="Filter by status" className="-mx-3 flex gap-2 overflow-x-auto px-3 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {[undefined, ...STATUSES].map((s) => (
          <Link
            key={s ?? "all"}
            href={listHref({ ...base, status: s })}
            aria-current={query.status === s ? "true" : undefined}
            className={cn(chip, query.status === s ? on : off)}
          >
            {s ? STATUS_LABEL[s] : "All"}
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={listHref({ ...base, delayed: !query.delayed || undefined })} aria-current={query.delayed ? "true" : undefined} className={cn(chip, query.delayed ? on : off)}>
          <ClockAlert aria-hidden className="size-4" />
          Delayed
        </Link>
        <Link href={listHref({ ...base, exception: !query.exception || undefined })} aria-current={query.exception ? "true" : undefined} className={cn(chip, query.exception ? on : off)}>
          <TriangleAlert aria-hidden className="size-4" />
          Exception
        </Link>
        {filtered && (
          <Link href="/deliveries" className={cn(chip, "border-transparent text-muted-foreground hover:text-foreground")}>
            <X aria-hidden className="size-4" />
            Clear filters
          </Link>
        )}
      </div>
    </div>
  );
}
