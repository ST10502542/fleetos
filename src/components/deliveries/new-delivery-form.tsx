"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/hooks/use-run-action";
import { createDeliveryAction, getNewDeliveryOptionsAction } from "@/server/actions/deliveries";
import { INSTRUCTIONS_MAX_LENGTH as MAX } from "@/server/dto";
import type { NewDeliveryOptions } from "@/server/dto";
import { cn } from "@/lib/utils";

const control =
  "w-full rounded-md border border-input bg-background px-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-exception sm:text-sm dark:bg-input/30";
const h = "h-9";

type Opt = { id: number; label: string };

function Field({ name, label, error, required, span, children }: { name: string; label: string; error?: string; required?: boolean; span?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("space-y-1", span && "sm:col-span-2")}>
      <label htmlFor={name} className="text-sm font-medium">
        {label}
        {required && <span className="text-muted-foreground"> (required)</span>}
      </label>
      {children}
      {error && (
        <p id={`${name}-err`} className="flex items-center gap-1 text-xs font-medium text-exception">
          <CircleAlert aria-hidden className="size-3" />
          {error}
        </p>
      )}
    </div>
  );
}

export function NewDeliveryForm({ options: initial }: { options: NewDeliveryOptions }) {
  const router = useRouter();
  const { pending, run } = useRunAction();
  const [options, setOptions] = useState(initial);
  // One token per mount, rotated after success: Back-then-edit-then-submit must create a new delivery.
  const [createToken, setCreateToken] = useState(() => crypto.randomUUID());
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [done, setDone] = useState(false); // stays locked after success until the navigation lands
  const [len, setLen] = useState(0);
  const named = (xs: { id: number; name: string }[]): Opt[] => xs.map((x) => ({ id: x.id, label: x.name }));

  // Props shared by every control: id/name, plus aria wiring when the server rejected the field.
  const a = (name: string) => ({
    id: name,
    name,
    "aria-invalid": errors[name] ? (true as const) : undefined,
    "aria-describedby": errors[name] ? `${name}-err` : undefined,
  });

  const select = (name: string, placeholder: string, opts: Opt[], required = false, defaultValue = "") => (
    <select {...a(name)} required={required} defaultValue={defaultValue} className={cn(control, h)}>
      <option value="">{placeholder}</option>
      {opts.map((o) => (
        <option key={o.id} value={o.id}>{o.label}</option>
      ))}
    </select>
  );

  return (
    <form
      className="surface grid max-w-3xl gap-4 p-3 sm:grid-cols-2 sm:p-4"
      onChange={(e) => {
        const n = (e.target as unknown as HTMLInputElement).name;
        if (errors[n]) setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== n)));
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        run(() => createDeliveryAction(null, data), {
          success: "Delivery created",
          onOk: ({ reference }) => {
            setDone(true);
            setCreateToken(crypto.randomUUID());
            router.push(`/deliveries/${reference}`);
          },
          onError: (err) => {
            setErrors(err.fieldErrors ?? {});
            requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
            if (err.fieldErrors?.driverId || err.fieldErrors?.vehicleId) {
              // Refresh the pickers without router.refresh (it would remount and lose the form state).
              void getNewDeliveryOptionsAction({}).then((r) => {
                if (r.ok) setOptions((o) => ({ ...o, drivers: r.data.drivers, vehicles: r.data.vehicles }));
              });
            }
            return !!err.fieldErrors; // field errors render inline, no toast
          },
        });
      }}
    >
      <input type="hidden" name="createToken" value={createToken} />
      <Field name="customerId" error={errors.customerId?.[0]} label="Customer" required span>
        {select("customerId", "Select customer", named(options.customers), true)}
      </Field>
      <p className="text-sm text-muted-foreground sm:col-span-2">Choose both a driver and a vehicle to assign now. Otherwise the delivery is saved as Scheduled.</p>
      <Field name="driverId" error={errors.driverId?.[0]} label="Driver">
        {select("driverId", "None (schedule only)", named(options.drivers))}
      </Field>
      <Field name="vehicleId" error={errors.vehicleId?.[0]} label="Vehicle">
        {select("vehicleId", "None (schedule only)", options.vehicles.map((v) => ({ id: v.id, label: v.label })))}
      </Field>
      <Field name="containerNumber" error={errors.containerNumber?.[0]} label="Container number" required span>
        <input {...a("containerNumber")} required type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="MSCU1234567" className={cn(control, h, "font-mono")} />
      </Field>
      <Field name="containerSize" error={errors.containerSize?.[0]} label="Container size" required>
        <select {...a("containerSize")} required defaultValue="" className={cn(control, h)}>
          <option value="">Select size</option>
          <option value="20ft">20ft</option>
          <option value="40ft">40ft</option>
        </select>
      </Field>
      <Field name="containerType" error={errors.containerType?.[0]} label="Container type" required>
        <select {...a("containerType")} required defaultValue="dry" className={cn(control, h)}>
          <option value="dry">Dry</option>
          <option value="reefer">Reefer</option>
          <option value="open_top">Open top</option>
        </select>
      </Field>
      <Field name="pickupLocationId" error={errors.pickupLocationId?.[0]} label="Pickup" required>
        {select("pickupLocationId", "Select pickup", named(options.locations), true)}
      </Field>
      <Field name="destinationLocationId" error={errors.destinationLocationId?.[0]} label="Destination" required>
        {select("destinationLocationId", "Select destination", named(options.locations), true)}
      </Field>
      <Field name="scheduledDeparture" error={errors.scheduledDeparture?.[0]} label="Scheduled departure" required>
        <input {...a("scheduledDeparture")} required type="datetime-local" defaultValue={options.defaults.departure} className={cn(control, h, "font-mono")} />
      </Field>
      <Field name="scheduledDelivery" error={errors.scheduledDelivery?.[0]} label="Scheduled delivery" required>
        <input {...a("scheduledDelivery")} required type="datetime-local" defaultValue={options.defaults.delivery} className={cn(control, h, "font-mono")} />
      </Field>
      <Field name="instructions" error={errors.instructions?.[0]} label="Delivery instructions" span>
        <textarea {...a("instructions")} rows={4} maxLength={MAX} onChange={(e) => setLen(e.target.value.length)} className={cn(control, "min-h-24 py-2")} />
        <p className={cn("text-right font-mono text-xs", len >= MAX ? "text-exception" : len >= 900 ? "text-delayed" : "text-muted-foreground")}>
          {len} / {MAX}
        </p>
      </Field>
      <div className="flex sm:col-span-2 sm:justify-end">
        <Button type="submit" className="w-full sm:w-auto" disabled={pending || done}>
          {(pending || done) && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
          Create delivery
        </Button>
      </div>
    </form>
  );
}
