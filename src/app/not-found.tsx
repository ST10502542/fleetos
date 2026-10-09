import Link from "next/link";
import { MapPinOff } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { NoticeCard } from "@/components/notice-card";

export default function NotFound() {
  return (
    <NoticeCard icon={MapPinOff} title="Page not found" message="That page does not exist.">
      <Link href="/" className={buttonVariants({ variant: "secondary" })}>Back to dashboard</Link>
    </NoticeCard>
  );
}
