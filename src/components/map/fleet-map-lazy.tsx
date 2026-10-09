"use client";

import { Component, type ReactNode } from "react";
import dynamic from "next/dynamic";
import type { LiveSnapshot } from "@/server/dto";
import { TilesUnavailable } from "./tiles-unavailable";

// maplibre-gl touches window/WebGL, so it is client-only.
const FleetMap = dynamic(() => import("./fleet-map"), {
  ssr: false,
  loading: () => <div className="bg-hatch size-full animate-pulse" aria-busy="true" />,
});

// WebGL can be unavailable (old GPU, headless); degrade to the same fallback as tile failure.
class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="relative size-full">
        <TilesUnavailable />
      </div>
    ) : (
      this.props.children
    );
  }
}

export function FleetMapLazy(props: { markers: LiveSnapshot["markers"]; locations: LiveSnapshot["locations"]; glideMs: number }) {
  return (
    <MapBoundary>
      <FleetMap {...props} />
    </MapBoundary>
  );
}
