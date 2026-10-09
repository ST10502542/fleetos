import Link from "next/link";
import { Mail, MessageCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type OutboxQuery = { channel?: "email" | "whatsapp"; role?: "customer" | "driver"; delivery?: string };

/** Canonical /outbox URL; omits unset filters. */
export function outboxHref(q: OutboxQuery): string {
  const p = new URLSearchParams();
  if (q.channel) p.set("channel", q.channel);
  if (q.role) p.set("role", q.role);
  if (q.delivery) p.set("delivery", q.delivery);
  const s = p.toString();
  return s ? `/outbox?${s}` : "/outbox";
}

const chip =
  "inline-flex h-9 items-center gap-1.5 rounded-sm border px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:min-h-10";
const off = "border-border-strong text-muted-foreground hover:bg-surface-hover hover:text-foreground";
const on = "border-foreground bg-foreground text-background";

/** Pure links: the URL is the filter state. Clicking an active chip clears it. */
export function OutboxFilters({ query }: { query: OutboxQuery }) {
  const filtered = !!(query.channel || query.role || query.delivery);
  const toggle = (key: "channel" | "role", value: string) => outboxHref({ ...query, [key]: query[key] === value ? undefined : value });
  const chips = [
    { key: "channel", value: "email", label: "Email", Icon: Mail },
    { key: "channel", value: "whatsapp", label: "WhatsApp", Icon: MessageCircle },
    { key: "role", value: "customer", label: "Customer", Icon: null },
    { key: "role", value: "driver", label: "Driver", Icon: null },
  ] as const;
  const group = (key: "channel" | "role", label: string) => (
    <nav aria-label={label} className="flex gap-2">
      {chips
        .filter((c) => c.key === key)
        .map(({ value, label: text, Icon }) => (
          <Link key={value} href={toggle(key, value)} aria-current={query[key] === value ? "true" : undefined} className={cn(chip, query[key] === value ? on : off)}>
            {Icon && <Icon aria-hidden className="size-4" />}
            {text}
          </Link>
        ))}
    </nav>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {group("channel", "Filter by channel")}
      {group("role", "Filter by recipient")}
      <form method="get" action="/outbox" className="flex items-center gap-2">
        {query.channel && <input type="hidden" name="channel" value={query.channel} />}
        {query.role && <input type="hidden" name="role" value={query.role} />}
        <label htmlFor="outbox-delivery" className="text-sm text-muted-foreground">
          Delivery reference
        </label>
        <input
          id="outbox-delivery"
          name="delivery"
          type="search"
          defaultValue={query.delivery ?? ""}
          key={query.delivery ?? ""}
          placeholder="FOS-000123"
          maxLength={20}
          autoComplete="off"
          className="h-9 w-36 rounded-sm border border-border-strong bg-transparent px-3 font-mono text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:min-h-10"
        />
        <button type="submit" className={cn(chip, off)}>
          Filter
        </button>
      </form>
      {query.delivery && (
        <Link href={outboxHref({ ...query, delivery: undefined })} aria-label={`Remove delivery filter ${query.delivery}`} className={cn(chip, on, "font-mono")}>
          {query.delivery}
          <X aria-hidden className="size-4" />
        </Link>
      )}
      {filtered && (
        <Link href="/outbox" className={cn(chip, "border-transparent text-muted-foreground hover:text-foreground")}>
          Clear filters
        </Link>
      )}
    </div>
  );
}
