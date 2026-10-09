import type { Metadata } from "next";
import { NewDeliveryForm } from "@/components/deliveries/new-delivery-form";
import { clock } from "@/server/clock";
import { getNewDeliveryOptions } from "@/server/services/deliveries";

export const metadata: Metadata = { title: "New delivery" };
export const dynamic = "force-dynamic";

export default function NewDeliveryPage() {
  const options = getNewDeliveryOptions(clock.now());
  return (
    <div className="space-y-3">
      <h1 className="font-heading text-lg font-semibold">New delivery</h1>
      <NewDeliveryForm options={options} />
    </div>
  );
}
