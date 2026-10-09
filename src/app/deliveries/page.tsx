import type { Metadata } from "next";
import { DeliveriesFilters } from "@/components/deliveries/deliveries-filters";
import { DeliveriesTable } from "@/components/deliveries/deliveries-table";
import { clock } from "@/server/clock";
import { parseListQuery } from "@/server/domain/validation";
import { listDeliveries } from "@/server/services/deliveries";

export const metadata: Metadata = { title: "Deliveries" };
export const dynamic = "force-dynamic";

export default async function DeliveriesPage({ searchParams }: PageProps<"/deliveries">) {
  const query = parseListQuery(await searchParams);
  const list = listDeliveries(query, clock.now());
  return (
    <div className="space-y-3">
      <h1 className="font-heading text-lg font-semibold">Deliveries</h1>
      <DeliveriesFilters query={query} />
      <DeliveriesTable list={list} query={query} />
    </div>
  );
}
