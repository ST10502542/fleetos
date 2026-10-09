import { DashboardLive } from "@/components/dashboard/dashboard-live";
import { clock } from "@/server/clock";
import { getLiveSnapshot } from "@/server/services/dashboard";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  // Ticks the simulation, so the first paint is already current.
  const initial = getLiveSnapshot(clock.now());
  return (
    <div className="space-y-3">
      <h1 className="font-heading text-lg font-semibold">Dashboard</h1>
      <DashboardLive initial={initial} />
    </div>
  );
}
