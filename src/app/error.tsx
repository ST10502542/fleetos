"use client";

import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="surface space-y-4 p-4">
      <h1 className="font-heading text-4xl font-semibold leading-none">Something went wrong</h1>
      <p className="text-muted-foreground">The control centre hit an unexpected error.</p>
      <Button size="lg" onClick={reset}>Try again</Button>
    </div>
  );
}
