import Link from "next/link";
import { ClockCheck, PackageX, ShieldCheck, Stamp, TrafficCone, TriangleAlert, Wrench } from "lucide-react";
import type { LiveSnapshot } from "@/server/dto";

// Keyed by the server's typeLabel (the DTO carries no raw type).
const TYPE_ICON = { Breakdown: Wrench, "Traffic incident": TrafficCone, "Customs hold": Stamp, "Failed collection": PackageX };
function TypeIcon({ label }: { label: string }) {
  const Icon = TYPE_ICON[label as keyof typeof TYPE_ICON] ?? TriangleAlert;
  return <Icon aria-hidden className="size-4 shrink-0" />;
}

const row =
  "flex flex-col gap-0.5 px-4 py-2 transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

function Panel({ id, title, count, children }: { id: string; title: string; count: number; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="surface flex min-h-0 flex-col overflow-hidden">
      <h2 id={id} className="flex items-baseline justify-between border-b border-border px-4 py-2 font-heading text-lg font-semibold">
        {title}
        <span className="font-mono text-data text-muted-foreground">{count}</span>
      </h2>
      <div className="max-h-72 min-h-0 flex-1 overflow-y-auto lg:max-h-none">{children}</div>
    </section>
  );
}

function Empty({ Icon, title, line }: { Icon: typeof ShieldCheck; title: string; line: string }) {
  return (
    <div className="flex flex-col gap-1 p-4">
      <Icon aria-hidden className="size-5 text-subtle" />
      <p className="text-sm font-medium">{title}</p>
      <p className="text-data text-muted-foreground">{line}</p>
    </div>
  );
}

export function ExceptionsList({ items }: { items: LiveSnapshot["exceptions"] }) {
  return (
    <Panel id="exceptions-heading" title="Open exceptions" count={items.length}>
      {items.length === 0 ? (
        <Empty Icon={ShieldCheck} title="No open exceptions" line="Nothing is blocked right now." />
      ) : (
        <ul className="divide-y divide-border">
          {items.map((x) => (
            <li key={x.id}>
              <Link href={`/deliveries/${x.reference}`} className={row}>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-sm">{x.reference}</span>
                  <span className="font-mono text-xs text-subtle">{x.raisedLabel}</span>
                </span>
                <span className="flex items-center gap-1.5 text-sm font-medium text-exception">
                  <TypeIcon label={x.typeLabel} />
                  {x.typeLabel}
                </span>
                <span className="text-data text-muted-foreground">{x.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function DelayedList({ items }: { items: LiveSnapshot["delayed"] }) {
  return (
    <Panel id="delayed-heading" title="Delayed" count={items.length}>
      {items.length === 0 ? (
        <Empty Icon={ClockCheck} title="No delayed deliveries" line="Every active job is on schedule." />
      ) : (
        <ul className="divide-y divide-border">
          {items.map((x) => (
            <li key={x.reference}>
              <Link href={`/deliveries/${x.reference}`} className={row}>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-sm">{x.reference}</span>
                  <span className="font-mono text-xs text-delayed">{x.overdueMinutes} min late</span>
                </span>
                <span className="text-data">{x.customer}</span>
                <span className="text-data text-muted-foreground">{x.statusLabel}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
