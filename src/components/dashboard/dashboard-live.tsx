"use client";

import { useEffect } from "react";
import { usePoll } from "@/hooks/use-poll";
import { setLiveStatus } from "@/lib/live-status";
import type { LiveSnapshot } from "@/server/dto";
import { FleetMapLazy } from "@/components/map/fleet-map-lazy";
import { KpiCards } from "./kpi-cards";
import { DelayedList, ExceptionsList } from "./attention-lists";

export const POLL_MS = 2500;
// Shared by the map and the rail so they stay the same height from lg up.
const workH = "lg:h-[max(26.25rem,calc(100dvh-26rem))] xl:h-[max(26.25rem,calc(100dvh-16rem))]";
// Glide a little past the poll interval so trucks never rest between samples.
const GLIDE_MS = POLL_MS + 400;

export function DashboardLive({ initial }: { initial: LiveSnapshot }) {
  const { data, paused } = usePoll<LiveSnapshot>("/api/live", initial, POLL_MS);

  useEffect(() => {
    setLiveStatus({ paused, nowLabel: data.nowLabel });
  }, [paused, data.nowLabel]);
  useEffect(() => () => setLiveStatus({ paused: false, nowLabel: null }), []);

  return (
    <div className="space-y-2 sm:space-y-3">
      <KpiCards kpis={data.kpis} />
      <div className="grid gap-2 sm:gap-3 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-label="Live fleet map" className={`surface h-[55dvh] min-h-80 overflow-hidden md:h-[60dvh] ${workH}`}>
          <FleetMapLazy markers={data.markers} locations={data.locations} glideMs={GLIDE_MS} />
        </section>
        <div className={`grid gap-2 sm:gap-3 md:grid-cols-2 lg:grid-cols-1 lg:grid-rows-2 ${workH}`}>
          <ExceptionsList items={data.exceptions} />
          <DelayedList items={data.delayed} />
        </div>
      </div>
    </div>
  );
}
