"use client";

import { useState } from "react";
import { CircleAlert, Loader2 } from "lucide-react";
import type { RunAction } from "@/hooks/use-run-action";
import { Button } from "@/components/ui/button";
import { assignDeliveryAction, dispatchDeliveryAction, markDeliveredAction } from "@/server/actions/deliveries";
import type { ActionError } from "@/server/action";
import type { DeliveryDetail } from "@/server/dto";
import { cn } from "@/lib/utils";

type Props = { detail: DeliveryDetail; pending: boolean; run: RunAction; refetch: () => void };

const selectCls =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-exception sm:text-sm dark:bg-input/30";

function Spin({ on }: { on: boolean }) {
  return on ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : null;
}

function Select({ id, label, value, onChange, options, empty, error }: {
  id: string; label: string; value: string; onChange: (v: string) => void;
  options: { id: number; label: string }[]; empty: string; error?: string;
}) {
  // A choice that vanished from the refetched options counts as unset.
  const v = options.some((o) => String(o.id) === value) ? value : "";
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <select
        id={id} required value={v} disabled={options.length === 0} onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} className={selectCls}
      >
        <option value="">{options.length ? `Select ${label.toLowerCase()}` : empty}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.label}</option>
        ))}
      </select>
      {error && (
        <p id={`${id}-err`} className="flex items-center gap-1 text-xs font-medium text-exception">
          <CircleAlert aria-hidden className="size-3" />
          {error}
        </p>
      )}
    </div>
  );
}

export function DeliveryActions({ detail, pending, run, refetch }: Props) {
  const { reference, version, actions, assignOptions } = detail;
  const [driver, setDriver] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState<"assign" | "dispatch" | "deliver" | null>(null);
  // Stale inline errors clear once the refetched delivery moves to a new version/status.
  const [seen, setSeen] = useState(`${version}:${detail.status}`);
  if (seen !== `${version}:${detail.status}`) {
    setSeen(`${version}:${detail.status}`);
    setErrors({});
  }
  const none =!actions.assign && !actions.dispatch && !actions.markDelivered;

  // Any failure (CONFLICT especially) means our copy is stale: the toast shows the message, we refetch.
  const opts = (success: string) => ({
    success,
    onOk: () => {
      setErrors({});
      refetch();
    },
    onError: (e: ActionError) => {
      setErrors(e.fieldErrors ?? {});
      refetch();
      return !!e.fieldErrors; // field errors render inline, no toast
    },
  });
  const go = (b: typeof busy) => setBusy(b);

  return (
    <section aria-labelledby="act-h" className="surface space-y-3 p-3 sm:p-4">
      <h2 id="act-h" className="font-heading text-lg font-semibold">Dispatcher actions</h2>
      {actions.assign && assignOptions && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            go("assign");
            run(() => assignDeliveryAction({ reference, version, driverId: Number(driver), vehicleId: Number(vehicle) }), opts("Driver and vehicle assigned"));
          }}
        >
          <Select id="assign-driver" label="Driver" value={driver} onChange={(v) => { setDriver(v); setErrors({}); }}empty="No free drivers" error={errors.driverId?.[0]}
            options={assignOptions.drivers.map((d) => ({ id: d.id, label: d.name }))} />
          <Select id="assign-vehicle" label="Vehicle" value={vehicle} onChange={(v) => { setVehicle(v); setErrors({}); }}empty="No free vehicles" error={errors.vehicleId?.[0]}
            options={assignOptions.vehicles} />
          <Button type="submit" className="w-full sm:w-auto" disabled={pending}>
            <Spin on={pending && busy === "assign"} />
            Assign
          </Button>
        </form>
      )}
      {actions.dispatch && (
        <Button
          className="w-full sm:w-auto" disabled={pending}
          onClick={() => { go("dispatch"); run(() => dispatchDeliveryAction({ reference, version }), opts("Delivery dispatched")); }}
        >
          <Spin on={pending && busy === "dispatch"} />
          Dispatch
        </Button>
      )}
      {actions.markDelivered && (
        <Button
          className="w-full sm:w-auto" disabled={pending}
          onClick={() => { go("deliver"); run(() => markDeliveredAction({ reference, version }), opts("Marked as delivered")); }}
        >
          <Spin on={pending && busy === "deliver"} />
          Mark delivered
        </Button>
      )}
      {none && (
        <p className={cn("text-sm text-muted-foreground")}>
          {detail.status === "delivered"
            ? "This delivery is complete."
            : detail.exceptions.some((x) => x.status === "open")
              ? "Resolve the open exception to continue."
              : "No dispatcher action is needed right now."}
        </p>
      )}
    </section>
  );
}
