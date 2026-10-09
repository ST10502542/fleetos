import type { Metadata } from "next";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Outbox" };

export default function Page() {
  return <ComingSoon title="Outbox" />;
}
