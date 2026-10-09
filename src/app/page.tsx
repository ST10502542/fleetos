import { KpiCards } from "@/components/dashboard/kpi-cards";
import { clock } from "@/server/clock";
import { getKpis } from "@/server/services/dashboard";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  const kpis = getKpis(clock.now());
  return (
    <div className="space-y-6">
      <h1 className="font-heading text-lg font-semibold">Dashboard</h1>
      <KpiCards kpis={kpis} />
    </div>
  );
}
