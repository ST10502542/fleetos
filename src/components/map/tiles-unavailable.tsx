import { MapPinOff } from "lucide-react";

export function TilesUnavailable() {
  return (
    <div role="status" className="bg-hatch absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 p-4 text-center">
      <MapPinOff aria-hidden className="size-5 text-subtle" />
      <p className="font-heading text-lg font-semibold">Map tiles unavailable</p>
      <p className="text-sm text-muted-foreground">Live counts and lists keep updating.</p>
      <p className="mt-2 text-xs text-subtle">Map data from OpenStreetMap contributors, via OpenFreeMap</p>
    </div>
  );
}
