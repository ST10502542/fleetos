import { Loader2 } from "lucide-react";
import { EXCEPTION_ICON } from "@/components/app/exception-icon";
import { Button } from "@/components/ui/button";
import type { DeliveryDetail } from "@/server/dto";
import { cn } from "@/lib/utils";

type Props = { items: DeliveryDetail["exceptions"]; pending: boolean; resolvingId: number | null; onResolve: (id: number) => void };

export function ExceptionsCard({ items, pending, resolvingId, onResolve }: Props) {
  return (
    <section aria-labelledby="exc-h" className="surface p-3 sm:p-4">
      <h2 id="exc-h" className="mb-2 font-heading text-lg font-semibold">
        Exceptions
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No exceptions on this delivery.</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((x) => {
            const Icon = EXCEPTION_ICON[x.type];
            const open = x.status === "open";
            return (
              <li key={x.id} className="flex items-start gap-3 py-2 first:pt-0 last:pb-0">
                <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", open ? "text-exception" : "text-subtle")} />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className={cn("text-sm font-medium", !open && "text-muted-foreground")}>
                    {x.typeLabel} <span className="font-normal text-subtle">({open ? "open" : "resolved"})</span>
                  </p>
                  <p className="text-data break-words text-muted-foreground">{x.description}</p>
                  <p className="font-mono text-xs text-subtle">
                    Raised {x.raisedLabel}
                    {x.resolvedLabel && ` / resolved ${x.resolvedLabel}`}
                  </p>
                </div>
                {open && (
                  <Button variant="secondary" size="sm" className="h-8" disabled={pending} aria-label={`Resolve ${x.typeLabel}`} onClick={() => onResolve(x.id)}>
                    {pending && resolvingId === x.id && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
                    Resolve
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
