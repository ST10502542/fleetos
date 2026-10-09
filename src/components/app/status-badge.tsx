import { CalendarClock, ClockAlert, MapPinCheck, PackageCheck, Truck, TriangleAlert, UserCheck, type LucideIcon } from "lucide-react";
import type { Status } from "@/server/dto";
import { cn } from "@/lib/utils";

const base = "inline-flex h-[22px] items-center gap-1.5 rounded-sm border px-2 text-xs font-medium whitespace-nowrap";

// Literal class strings so Tailwind can see them.
const STATUS: Record<Status, { Icon: LucideIcon; cls: string }> = {
  scheduled: { Icon: CalendarClock, cls: "bg-status-scheduled/12 text-status-scheduled border-status-scheduled/30" },
  assigned: { Icon: UserCheck, cls: "bg-status-assigned/12 text-status-assigned border-status-assigned/30" },
  in_transit: { Icon: Truck, cls: "bg-status-in-transit/12 text-status-in-transit border-status-in-transit/30" },
  arrived: { Icon: MapPinCheck, cls: "bg-status-arrived/12 text-status-arrived border-status-arrived/30" },
  delivered: { Icon: PackageCheck, cls: "bg-status-delivered/12 text-status-delivered border-status-delivered/30" },
};

export function StatusBadge({ status, label, className }: { status: Status; label: string; className?: string }) {
  const { Icon, cls } = STATUS[status];
  return (
    <span className={cn(base, cls, className)}>
      <Icon aria-hidden className="size-3" />
      {label}
    </span>
  );
}

export function DelayedBadge({ children = "Delayed", className }: { children?: React.ReactNode; className?: string }) {
  return (
    <span className={cn(base, "bg-delayed/12 text-delayed border-delayed/30", className)}>
      <ClockAlert aria-hidden className="size-3" />
      {children}
    </span>
  );
}

export function ExceptionBadge({ className }: { className?: string }) {
  return (
    <span className={cn(base, "bg-exception/12 text-exception border-exception/30", className)}>
      <TriangleAlert aria-hidden className="size-3" />
      Exception
    </span>
  );
}
