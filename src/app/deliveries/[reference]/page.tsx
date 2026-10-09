import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeliveryLive } from "@/components/delivery/delivery-live";
import { clock } from "@/server/clock";
import { getDeliveryDetail } from "@/server/services/deliveries";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/deliveries/[reference]">): Promise<Metadata> {
  return { title: (await params).reference };
}

export default async function DeliveryPage({ params }: PageProps<"/deliveries/[reference]">) {
  const { reference } = await params;
  const detail = getDeliveryDetail(reference, clock.now());
  if (!detail) notFound();
  return <DeliveryLive key={detail.reference} initial={detail} />;
}
