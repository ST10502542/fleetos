"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FileDown, Inbox } from "lucide-react";
import { usePoll } from "@/hooks/use-poll";
import { useRunAction } from "@/hooks/use-run-action";
import { setLiveStatus } from "@/lib/live-status";
import { resolveExceptionAction } from "@/server/actions/deliveries";
import type { DeliveryDetail } from "@/server/dto";
import { buttonVariants } from "@/components/ui/button";
import { DelayedBadge, ExceptionBadge, StatusBadge } from "@/components/app/status-badge";
import { DeliveryActions } from "./delivery-actions";
import { ExceptionsCard } from "./exceptions-card";
import { LifecycleRail } from "./lifecycle-rail";
import { Timeline } from "./timeline";

const POLL_MS = 2500;

function Row({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}
const sub = "block text-data text-muted-foreground";

export function DeliveryLive({ initial }: { initial: DeliveryDetail }) {
  const { data: d, paused, refetch } = usePoll<DeliveryDetail>(`/api/deliveries/${initial.reference}`, initial, POLL_MS);
  const { pending, run } = useRunAction();
  const [resolvingId, setResolvingId] = useState<number | null>(null);

  // The nav chip reports this page's poller too.
  useEffect(() => {
    setLiveStatus({ paused, nowLabel: null });
  }, [paused]);
  useEffect(() => () => setLiveStatus({ paused: false, nowLabel: null }), []);

  const resolve = (exceptionId: number) => {
    setResolvingId(exceptionId);
    run(() => resolveExceptionAction({ exceptionId }), { success: "Exception resolved", onOk: refetch, onError: () => void refetch() });
  };

  return (
    <div className="space-y-4">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="font-heading text-4xl leading-none font-semibold tabular-nums">{d.reference}</h1>
          <StatusBadge status={d.status} label={d.statusLabel} />
          {d.delayed && <DelayedBadge />}
          {d.exceptions.some((x) => x.status === "open") && <ExceptionBadge />}
          {d.lateness && (
            <span className="text-sm text-muted-foreground">
              {d.lateness.late ? `Completed ${d.lateness.minutes} min late` : "Completed on time"}
            </span>
          )}
        </div>
        <LifecycleRail status={d.status} statusLabel={d.statusLabel} />
      </header>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
        <aside className="space-y-3 lg:col-start-2 lg:row-start-1">
          <DeliveryActions detail={d} pending={pending} run={run} refetch={refetch} />
          <ExceptionsCard items={d.exceptions} pending={pending} resolvingId={resolvingId} onResolve={resolve} />
          <section aria-labelledby="docs-h" className="surface space-y-2 p-3 sm:p-4">
            <h2 id="docs-h" className="font-heading text-lg font-semibold">Documents and messages</h2>
            {/* Plain anchor: an API file download, not a client navigation. */}
            <a href={`/api/deliveries/${d.reference}/pdf`} download className={buttonVariants({ variant: "secondary", className: "w-full justify-start" })}>
              <FileDown aria-hidden />
              Download job sheet (PDF)
            </a>
            <Link href={`/outbox?delivery=${d.reference}`} className={buttonVariants({ variant: "ghost", className: "w-full justify-start" })}>
              <Inbox aria-hidden />
              <span>Messages (<span className="font-mono tabular-nums">{d.outboxCount}</span>)</span>
            </Link>
          </section>
        </aside>

        <div className="space-y-3 lg:col-start-1 lg:row-start-1">
          <section aria-labelledby="det-h" className="surface p-3 sm:p-4">
            <h2 id="det-h" className="mb-3 font-heading text-lg font-semibold">Details</h2>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Row label="Customer">
                {d.customer.name}
                <span className={sub}>{d.customer.contactName}</span>
                <span className={sub}>{d.customer.email}</span>
                <span className={`${sub} font-mono`}>{d.customer.phone}</span>
              </Row>
              <Row label="Driver">
                {d.driver ? (
                  <>
                    {d.driver.name}
                    <span className={`${sub} font-mono`}>{d.driver.phone}</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Not assigned</span>
                )}
              </Row>
              <Row label="Vehicle">
                {d.vehicle ? (
                  <>
                    <span className="font-mono">{d.vehicle.registration}</span>
                    <span className={sub}>{d.vehicle.make} {d.vehicle.model}</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Not assigned</span>
                )}
              </Row>
              <Row label="Container">
                <span className="font-mono">{d.container.number}</span>
                <span className={sub}>{d.container.size}, {d.container.typeLabel}</span>
              </Row>
              <Row label="Pickup">{d.pickup}</Row>
              <Row label="Destination">{d.destination}</Row>
              <Row label="Scheduled departure"><span className="font-mono text-data">{d.scheduledDepartureLabel}</span></Row>
              <Row label="Scheduled delivery"><span className="font-mono text-data">{d.scheduledDeliveryLabel}</span></Row>
              {d.etaLabel && <Row label="Estimated completion"><span className="font-mono text-data">{d.etaLabel}</span></Row>}
              <Row label="Instructions" wide>
                {d.instructions ? <p tabIndex={0} aria-label="Delivery instructions" className="max-h-60 overflow-y-auto whitespace-pre-wrap pr-2 focus-visible:outline-2 focus-visible:outline-ring">{d.instructions}</p> : <span className="text-muted-foreground">No special instructions</span>}
              </Row>
            </dl>
          </section>

          <section aria-labelledby="tl-h" className="surface p-3 sm:p-4">
            <h2 id="tl-h" className="mb-3 font-heading text-lg font-semibold">Timeline</h2>
            <Timeline items={d.timeline} />
          </section>
        </div>
      </div>
    </div>
  );
}
