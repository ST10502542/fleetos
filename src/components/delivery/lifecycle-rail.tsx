import type { DeliveryDetail, Status } from "@/server/dto";
import { cn } from "@/lib/utils";

const STEPS: { status: Status; label: string; fill: string }[] = [
  { status: "scheduled", label: "Scheduled", fill: "bg-status-scheduled" },
  { status: "assigned", label: "Assigned", fill: "bg-status-assigned" },
  { status: "in_transit", label: "In transit", fill: "bg-status-in-transit" },
  { status: "arrived", label: "Arrived", fill: "bg-status-arrived" },
  { status: "delivered", label: "Delivered", fill: "bg-status-delivered" },
];

export function LifecycleRail({ status, statusLabel }: Pick<DeliveryDetail, "status" | "statusLabel">) {
  const at = STEPS.findIndex((s) => s.status === status);
  return (
    <div role="img" aria-label={`Status: ${statusLabel}, step ${at + 1} of 5`} className="space-y-1.5">
      <div className="grid grid-cols-5 gap-0.5">
        {STEPS.map((s, i) => (
          <div key={s.status} className={cn("h-1 rounded-sm", i <= at ? STEPS[at].fill : "bg-border-strong")} />
        ))}
      </div>
      <div className="hidden grid-cols-5 gap-0.5 text-xs font-medium lg:grid">
        {STEPS.map((s, i) => (
          <span key={s.status} className={i === at ? "text-foreground" : "text-subtle"}>
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
