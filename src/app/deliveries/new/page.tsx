import type { Metadata } from "next";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "New delivery" };

export default function Page() {
  return <ComingSoon title="New delivery" />;
}
