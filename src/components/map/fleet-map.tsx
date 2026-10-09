"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Map, Marker, NavigationControl, Popup } from "@vis.gl/react-maplibre";
import { ArrowUpRight, ClockAlert, MapPinCheck, TriangleAlert, Truck } from "lucide-react";
import { useGlide, type Positions } from "@/hooks/use-glide";
import type { LiveSnapshot } from "@/server/dto";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TilesUnavailable } from "./tiles-unavailable";

// The bundler rewrites maplibre's import.meta.url, so it cannot find its worker; give it an emitted asset URL.
const WORKER_URL = new URL("../../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href;
const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";
const Z = { normal: 1, delayed: 2, exception: 3 } as const;
const TILE_ERRORS_BEFORE_FAIL = 3;

type Props = { markers: LiveSnapshot["markers"]; locations: LiveSnapshot["locations"]; glideMs: number };

function Glyph({ m }: { m: Props["markers"][number] }) {
  if (m.state === "exception") return <TriangleAlert aria-hidden />;
  if (m.state === "delayed") return <ClockAlert aria-hidden />;
  return m.status === "arrived" ? <MapPinCheck aria-hidden /> : <Truck aria-hidden />;
}

export default function FleetMap({ markers, locations, glideMs }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const loaded = useRef(false);
  const tileErrors = useRef(0);

  const targets = useMemo<Positions>(
    () => Object.fromEntries(markers.map((m) => [m.reference, { lng: m.lng, lat: m.lat }])),
    [markers],
  );
  const pos = useGlide(targets, glideMs);
  const sel = markers.find((m) => m.reference === selected);

  // A blackholed tile host fires no error event: give up on the style after 10 s.
  useEffect(() => {
    const t = setTimeout(() => {
      if (!loaded.current) setFailed(true);
    }, 10_000);
    return () => clearTimeout(t);
  }, []);

  // Fit the corridor once; later polls never touch the camera (AC-S2-8).
  const [bounds] = useState<[number, number, number, number]>(() => {
    const pts = locations.length ? locations : [{ lng: 28, lat: -26 }, { lng: 31, lat: -29.9 }];
    return [
      Math.min(...pts.map((p) => p.lng)),
      Math.min(...pts.map((p) => p.lat)),
      Math.max(...pts.map((p) => p.lng)),
      Math.max(...pts.map((p) => p.lat)),
    ];
  });

  return (
    <div className="relative size-full overflow-hidden bg-map">
      <Map
        style={{ width: "100%", height: "100%" }}
        mapStyle={STYLE_URL}
        workerUrl={WORKER_URL}
        initialViewState={{ bounds, fitBoundsOptions: { padding: 40 } }}
        onLoad={() => {
          loaded.current = true;
        }}
        onData={(e) => {
          if (e.dataType === "source" && "isSourceLoaded" in e && e.isSourceLoaded) {
            tileErrors.current = 0;
            setFailed(false);
          }
        }}
        onError={() => {
          // Style never loaded, or repeated tile failures: show the fallback.
          if (!loaded.current || ++tileErrors.current >= TILE_ERRORS_BEFORE_FAIL) setFailed(true);
        }}
        onClick={(e) => {
          if (!(e.originalEvent.target as Element | null)?.closest(".fleet-marker")) setSelected(null);
        }}
      >
        <NavigationControl position="top-right" showCompass={false} />
        {locations.map((l) => (
          <Marker key={l.code} longitude={l.lng} latitude={l.lat} style={{ zIndex: 0, pointerEvents: "none" }}>
            <span className="fleet-location" data-kind={l.kind} aria-hidden>
              <i />
              <b>{l.code}</b>
            </span>
          </Marker>
        ))}
        {markers.map((m) => {
          const p = pos[m.reference];
          const on = m.reference === selected;
          return (
            <Marker key={m.reference} longitude={p.lng} latitude={p.lat} style={{ zIndex: on ? 4 : Z[m.state] }}>
              <button
                type="button"
                className="fleet-marker"
                data-status={m.status}
                data-state={m.state}
                aria-pressed={on}
                aria-label={`${m.reference}, ${m.statusLabel}${m.state === "normal" ? "" : `, ${m.state}`}, ${m.customer}`}
                onClick={() => setSelected(on ? null : m.reference)}
              >
                <span className="fleet-marker__puck">
                  <Glyph m={m} />
                </span>
              </button>
            </Marker>
          );
        })}
        {sel && (
          <Popup
            longitude={pos[sel.reference].lng}
            latitude={pos[sel.reference].lat}
            offset={20}
            maxWidth="260px"
            closeOnClick={false}
            onClose={() => setSelected(null)}
          >
            <div className="flex flex-col gap-2" data-testid="marker-popup">
              <p className="pr-6 font-mono text-sm font-medium">{sel.reference}</p>
              <p className="flex flex-wrap items-center gap-x-2 text-data">
                <span>{sel.statusLabel}</span>
                {sel.state !== "normal" && (
                  <span className={cn("font-medium", sel.state === "exception" ? "text-exception" : "text-delayed")}>
                    {sel.state === "exception" ? "Exception" : "Delayed"}
                  </span>
                )}
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-data">
                <dt className="text-muted-foreground">Customer</dt>
                <dd className="min-w-0 break-words">{sel.customer}</dd>
                <dt className="text-muted-foreground">Driver</dt>
                <dd>{sel.driver ?? "Unassigned"}</dd>
                <dt className="text-muted-foreground">Vehicle</dt>
                <dd className="font-mono">{sel.vehicleReg ?? "None"}</dd>
              </dl>
              <Link href={`/deliveries/${sel.reference}`} className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "w-full")}>
                Open delivery <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            </div>
          </Popup>
        )}
      </Map>
      <Legend />
      {failed && <TilesUnavailable />}
    </div>
  );
}

function Legend() {
  // Collapsed under md so it never covers the attribution. The map is ssr:false, so window exists.
  const [open, setOpen] = useState(() => window.matchMedia("(min-width: 768px)").matches);
  const items = [
    ["In transit", "size-3 rounded-full bg-status-in-transit"],
    ["Arrived", "size-3 rounded-full bg-status-arrived"],
    ["Delayed", "size-3 rounded-full bg-delayed"],
    ["Exception", "size-[9px] rotate-45 rounded-[2px] bg-exception"],
  ];
  return (
    <div className="absolute bottom-12 left-2 z-[5] md:bottom-6 rounded-lg border border-border bg-surface/90 p-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="label-caps rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Legend
      </button>
      {open && (
        <ul className="mt-1 flex flex-col gap-1">
          {items.map(([label, swatch]) => (
            <li key={label} className="label-caps flex items-center gap-2">
              <span aria-hidden className="grid size-3 place-items-center">
                <span className={swatch} />
              </span>
              {label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
