import { Mail, MessageCircle } from "lucide-react";
import type { DeliveryDetail } from "@/server/dto";
import { cn } from "@/lib/utils";

type Item = DeliveryDetail["timeline"][number];

// Dot colour = the status the event moves the delivery into. Literal class strings for Tailwind.
const DOT: Record<string, string> = {
  created: "bg-status-scheduled",
  assigned: "bg-status-assigned",
  departed: "bg-status-in-transit",
  arrived_pickup: "bg-status-in-transit",
  collected: "bg-status-in-transit",
  arrived_destination: "bg-status-arrived",
  delivered: "bg-status-delivered",
  exception_raised: "rounded-none bg-exception",
  exception_resolved: "rounded-none border-2 border-exception",
  notification: "border border-subtle",
};

function Dot({ kind }: { kind: string }) {
  return <span aria-hidden className={cn("absolute top-1.5 -left-1 size-[9px] rounded-full", DOT[kind] ?? "bg-subtle")} />;
}

export function Timeline({ items }: { items: Item[] }) {
  return (
    <ol className="text-sm">
      {items.map((e) => {
        const Icon = e.channel === "whatsapp" ? MessageCircle : e.channel === "email" ? Mail : null;
        return (
          <li key={e.id}>
            {e.dateLabel && <p className="label-caps border-t border-border pt-2 pb-1">{e.dateLabel}</p>}
            <div className="grid grid-cols-[3.5rem_1fr] gap-x-2">
              <time className="pt-0.5 font-mono text-data text-muted-foreground">{e.timeLabel}</time>
              <div className="relative border-l border-border-strong pb-3 pl-4">
                <Dot kind={e.kind} />
                <p className={cn("flex items-start gap-1.5 break-words", e.kind === "notification" && "text-muted-foreground")}>
                  {Icon && <Icon aria-hidden className="mt-0.5 size-3 shrink-0" />}
                  <span className="min-w-0">{e.label}</span>
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
