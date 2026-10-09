"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NoticeCard } from "@/components/notice-card";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <NoticeCard icon={TriangleAlert} title="Something went wrong" message="The control centre hit an unexpected error.">
      <Button variant="secondary" onClick={reset}>Try again</Button>
    </NoticeCard>
  );
}
