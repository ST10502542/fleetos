import Link from "next/link";
import { MapPinOff } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { NoticeCard } from "@/components/notice-card";

export default function DeliveryNotFound() {
  return (
    <NoticeCard icon={MapPinOff} title="Delivery not found" message="No delivery matches that reference.">
      <Link href="/deliveries" className={buttonVariants({ variant: "secondary" })}>Back to deliveries</Link>
    </NoticeCard>
  );
}
