import type { Metadata } from "next";
import { OutboxFilters, type OutboxQuery } from "@/components/outbox/outbox-filters";
import { OutboxList } from "@/components/outbox/outbox-list";
import { clock } from "@/server/clock";
import { listOutbox, OUTBOX_LIMIT } from "@/server/services/outbox";

export const metadata: Metadata = { title: "Outbox" };
export const dynamic = "force-dynamic";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function OutboxPage({ searchParams }: PageProps<"/outbox">) {
  const sp = await searchParams;
  const channel = first(sp.channel);
  const role = first(sp.role);
  const delivery = first(sp.delivery)?.trim().slice(0, 20); // an unknown reference just yields the empty state
  const query: OutboxQuery = {
    channel: channel === "email" || channel === "whatsapp" ? channel : undefined,
    role: role === "customer" || role === "driver" ? role : undefined,
    delivery: delivery || undefined,
  };
  const items = listOutbox({ channel: query.channel, role: query.role, reference: query.delivery }, clock.now());
  return (
    <div className="mx-auto w-full max-w-190 space-y-3">
      <h1 className="font-heading text-lg font-semibold">Outbox</h1>
      <p className="text-sm text-muted-foreground">Simulated messages. Nothing is actually sent.</p>
      <OutboxFilters query={query} />
      <OutboxList items={items} limit={OUTBOX_LIMIT} />
    </div>
  );
}
