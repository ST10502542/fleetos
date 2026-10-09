import Link from "next/link";
import { CalendarClock, ChevronRight, ClockAlert, MapPinCheck, PackageCheck, TriangleAlert, Truck, UserCheck } from "lucide-react";
import type { Kpis, Status } from "@/server/dto";
import { cn } from "@/lib/utils";

const lifecycle: { status: Status; label: string; Icon: typeof Truck; bar: string }[] = [
  { status: "scheduled", label: "Scheduled", Icon: CalendarClock, bar: "bg-status-scheduled" },
  { status: "assigned", label: "Assigned", Icon: UserCheck, bar: "bg-status-assigned" },
  { status: "in_transit", label: "In transit", Icon: Truck, bar: "bg-status-in-transit" },
  { status: "arrived", label: "Arrived", Icon: MapPinCheck, bar: "bg-status-arrived" },
  { status: "delivered", label: "Delivered", Icon: PackageCheck, bar: "bg-status-delivered" },
];

const cell =
  "relative flex min-w-0 flex-1 flex-col gap-1 bg-surface p-4 transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
const numeral = "font-heading text-3xl font-semibold tabular-nums";

export function KpiCards({ kpis }: { kpis: Kpis }) {
  const { vehicles } = kpis;
  const fleetTotal = vehicles.available + vehicles.onDelivery + vehicles.maintenance;
  const pct = (n: number) => (fleetTotal ? (n / fleetTotal) * 100 : 0);
  const fleet: [string, number][] = [
    ["Available", vehicles.available],
    ["On delivery", vehicles.onDelivery],
    ["Maintenance", vehicles.maintenance],
  ];
  return (
    <section aria-labelledby="kpi-heading" className="surface grid gap-px overflow-hidden bg-border xl:flex xl:gap-3 xl:border-0 xl:bg-transparent">
      <h2 id="kpi-heading" className="sr-only">Fleet overview</h2>
      <div className="grid grid-cols-2 gap-px bg-border md:grid-cols-5 xl:flex xl:flex-[5] xl:overflow-hidden xl:rounded-lg xl:border xl:border-border">
      {lifecycle.map(({ status, label, Icon, bar }, i) => (
        <Link key={status} href={`/deliveries?status=${status}`} className={cn(cell, status === "delivered" && "col-span-2 md:col-span-1")}>
          <span aria-hidden className={cn("absolute inset-x-0 top-0 h-[3px]", bar)} />
          <span className="label-caps flex items-center gap-1.5">
            <Icon aria-hidden className="size-3.5 shrink-0" />
            {label}
          </span>
          <span className={numeral}>{kpis.byStatus[status]}</span>
          {i < lifecycle.length - 1 && (
            <ChevronRight aria-hidden className="absolute -right-2 top-1/2 hidden md:block z-10 size-4 -translate-y-1/2 bg-surface text-subtle" />
          )}
        </Link>
      ))}
      </div>
      <div className="grid grid-cols-2 gap-px bg-border xl:flex xl:flex-[2.5] xl:overflow-hidden xl:rounded-lg xl:border xl:border-border">
      <Link href="/deliveries?delayed=1" className={cell}>
        <span className="label-caps flex items-center gap-1.5">
          <ClockAlert aria-hidden className="size-3.5 shrink-0" />
          Delayed
        </span>
        <span className={cn(numeral, kpis.delayed > 0 && "text-delayed")}>{kpis.delayed}</span>
      </Link>
      <Link href="/deliveries?exception=1" className={cell}>
        <span className="label-caps flex items-center gap-1.5">
          <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
          Open exceptions
        </span>
        <span className={cn(numeral, kpis.openExceptions > 0 && "text-exception")}>{kpis.openExceptions}</span>
      </Link>
      </div>
      <div className="flex flex-col gap-2 bg-surface p-4 xl:surface xl:flex-[2.5]">
        <div className="flex gap-6">
          {fleet.map(([label, n]) => (
            <div key={label} className="flex flex-col gap-1">
              <span className="label-caps">{label}</span>
              <span className={numeral}>{n}</span>
            </div>
          ))}
        </div>
        <div aria-hidden className="flex h-1 overflow-hidden rounded-sm bg-border-strong">
          <span className="bg-foreground" style={{ width: `${pct(vehicles.available)}%` }} />
          <span className="bg-status-in-transit" style={{ width: `${pct(vehicles.onDelivery)}%` }} />
          <span className="bg-subtle" style={{ width: `${pct(vehicles.maintenance)}%` }} />
        </div>
      </div>
    </section>
  );
}
