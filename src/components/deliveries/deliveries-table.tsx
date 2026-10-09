import Link from "next/link";
import { ChevronLeft, ChevronRight, SearchX } from "lucide-react";
import { DelayedBadge, ExceptionBadge, StatusBadge } from "@/components/app/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { listHref } from "./list-href";
import type { DeliveryList, DeliveryRow } from "@/server/dto";
import type { ListQuery } from "@/server/dto";
import { cn } from "@/lib/utils";

const ref = "font-mono font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const th = "label-caps h-10 px-3 text-left font-medium whitespace-nowrap xl:sticky xl:top-12 xl:z-10 bg-surface first:xl:rounded-tl-lg last:xl:rounded-tr-lg";
const td = "h-10 px-3 whitespace-nowrap";
const accent = "shadow-[inset_2px_0_0_var(--exception)]";

function Flags({ r }: { r: DeliveryRow }) {
  if (!r.delayed && !r.hasOpenException) return <span className="sr-only">None</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {r.delayed && <DelayedBadge />}
      {r.hasOpenException && <ExceptionBadge />}
    </span>
  );
}

function Empty() {
  return (
    <div className="surface flex flex-col items-start gap-3 p-6">
      <SearchX aria-hidden className="size-5 text-subtle" />
      <div>
        <h2 className="font-heading text-lg font-semibold">No deliveries match</h2>
        <p className="text-sm text-muted-foreground">Try a different status or remove a filter.</p>
      </div>
      <Link href="/deliveries" className={buttonVariants({ variant: "secondary" })}>Clear filters</Link>
    </div>
  );
}

function Pager({ list, query }: { list: DeliveryList; query: ListQuery }) {
  const { page, pageCount, pageSize, total } = list;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const prev = page > 1;
  const next = page < pageCount;
  const disabled = cn(buttonVariants({ variant: "secondary" }), "pointer-events-none opacity-50");
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        <span className="font-mono tabular-nums">{from}-{to}</span> of <span className="font-mono tabular-nums">{total}</span>
        <span className="sr-only">, page {page} of {pageCount}</span>
      </p>
      <div className="flex gap-2">
        {prev ? (
          <Link href={listHref({ ...query, page: page - 1 })} rel="prev" className={buttonVariants({ variant: "secondary" })}>
            <ChevronLeft aria-hidden />
            Previous
          </Link>
        ) : (
          <span aria-disabled="true" className={disabled}>
            <ChevronLeft aria-hidden />
            Previous
          </span>
        )}
        {next ? (
          <Link href={listHref({ ...query, page: page + 1 })} rel="next" className={buttonVariants({ variant: "secondary" })}>
            Next
            <ChevronRight aria-hidden />
          </Link>
        ) : (
          <span aria-disabled="true" className={disabled}>
            Next
            <ChevronRight aria-hidden />
          </span>
        )}
      </div>
    </nav>
  );
}

export function DeliveriesTable({ list, query }: { list: DeliveryList; query: ListQuery }) {
  if (list.rows.length === 0) return <Empty />;
  return (
    <div className="space-y-3">
      {/* lg and up: dense table; the reference column stays pinned if the wrapper scrolls sideways. */}
      <div className="surface hidden overflow-x-auto lg:block xl:overflow-visible">
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-border-strong">
            <tr>
              <th scope="col" className={cn(th, "sticky left-0 z-20")}>Reference</th>
              <th scope="col" className={th}>Customer</th>
              <th scope="col" className={th}>Status</th>
              <th scope="col" className={th}>Driver</th>
              <th scope="col" className={th}>Vehicle</th>
              <th scope="col" className={cn(th, "hidden xl:table-cell")}>Container</th>
              <th scope="col" className={th}>Scheduled delivery</th>
              <th scope="col" className={th}>Flags</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {list.rows.map((r) => (
              <tr key={r.reference} className="group hover:bg-surface-hover">
                <td className={cn(td, "sticky left-0 bg-surface group-hover:bg-surface-hover", r.hasOpenException && accent)}>
                  <Link href={`/deliveries/${r.reference}`} className={ref}>{r.reference}</Link>
                </td>
                <td className={td}>{r.customer}</td>
                <td className={td}><StatusBadge status={r.status} label={r.statusLabel} /></td>
                <td className={cn(td, !r.driver && "text-subtle")}>{r.driver ?? "Unassigned"}</td>
                <td className={cn(td, r.vehicleReg ? "font-mono" : "text-subtle")}>{r.vehicleReg ?? "Unassigned"}</td>
                <td className={cn(td, "hidden font-mono xl:table-cell")}>{r.containerNumber}</td>
                <td className={cn(td, "font-mono")}>{r.scheduledDeliveryLabel}</td>
                <td className={td}><Flags r={r} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Under lg: one stacked card per delivery. */}
      <ul className="grid gap-2 sm:grid-cols-2 lg:hidden">
        {list.rows.map((r) => (
          <li key={r.reference} className={cn("surface space-y-2 p-3", r.hasOpenException && accent)}>
            <div className="flex items-start justify-between gap-2">
              <Link href={`/deliveries/${r.reference}`} className={cn(ref, "text-base")}>{r.reference}</Link>
              <StatusBadge status={r.status} label={r.statusLabel} />
            </div>
            <p className="font-medium">{r.customer}</p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Driver</dt>
              <dd className={cn(!r.driver && "text-subtle")}>{r.driver ?? "Unassigned"}</dd>
              <dt className="text-muted-foreground">Vehicle</dt>
              <dd className={r.vehicleReg ? "font-mono" : "text-subtle"}>{r.vehicleReg ?? "Unassigned"}</dd>
              <dt className="text-muted-foreground">Container</dt>
              <dd className="font-mono">{r.containerNumber}</dd>
              <dt className="text-muted-foreground">Scheduled</dt>
              <dd className="font-mono">{r.scheduledDeliveryLabel}</dd>
            </dl>
            {(r.delayed || r.hasOpenException) && <Flags r={r} />}
          </li>
        ))}
      </ul>
      <Pager list={list} query={{ ...query, page: list.page }} />
    </div>
  );
}
