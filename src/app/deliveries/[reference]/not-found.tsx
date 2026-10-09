import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function DeliveryNotFound() {
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-4xl leading-none font-semibold">Delivery not found</h1>
      <p className="text-muted-foreground">No delivery matches that reference.</p>
      <Link href="/deliveries" className={buttonVariants({ variant: "secondary" })}>
        Back to deliveries
      </Link>
    </div>
  );
}
