import { z } from "zod";
import { INSTRUCTIONS_MAX_LENGTH, PAGE_SIZE, type ListQuery } from "@/server/dto";
import { STATUSES } from "./status";
import { parseLocalDateTime } from "./time";

const id = (label: string) => z.coerce.number({ error: `${label} is required` }).int(`${label} is required`).positive(`${label} is required`);
/** FormData sends "" for an untouched select. */
const optionalId = (label: string) => z.preprocess((v) => (v === "" || v === null ? undefined : v), id(label).optional());
const required = (label: string) => ({ error: `${label} is required` });
const dateTime = (label: string) =>
  z.string(required(label)).trim().transform((s, ctx) => {
    const ms = parseLocalDateTime(s);
    if (Number.isNaN(ms)) ctx.issues.push({ code: "custom", message: `${label} is required`, input: s });
    return ms;
  });

/** Output has scheduledDeparture/scheduledDelivery as UTC ms (the input is a SAST datetime-local string). */
export const createDeliverySchema = z
  .object({
    createToken: z.uuid(required("Create token")),
    customerId: id("Customer"),
    driverId: optionalId("Driver"),
    vehicleId: optionalId("Vehicle"),
    containerNumber: z.string(required("Container number")).trim().toUpperCase()
      .min(1, { error: "Container number is required", abort: true })
      .regex(/^[A-Z]{4}\d{7}$/, "Container number must be 4 letters followed by 7 digits (e.g. MSCU1234567)"),
    containerSize: z.enum(["20ft", "40ft"], required("Container size")),
    containerType: z.enum(["dry", "reefer", "open_top"], required("Container type")).default("dry"),
    pickupLocationId: id("Pickup"),
    destinationLocationId: id("Destination"),
    scheduledDeparture: dateTime("Scheduled departure"),
    scheduledDelivery: dateTime("Scheduled delivery"),
    instructions: z.string().transform((v) => v.replace(/\r\n/g, "\n")) // browsers submit CRLF; count/store LF
      .pipe(z.string().max(INSTRUCTIONS_MAX_LENGTH, `Instructions can be at most ${INSTRUCTIONS_MAX_LENGTH} characters`)).default(""),
  })
  .refine((v) => v.pickupLocationId !== v.destinationLocationId, { path: ["destinationLocationId"], error: "Destination must differ from pickup" })
  .refine((v) => v.scheduledDelivery > v.scheduledDeparture, { path: ["scheduledDelivery"], error: "Delivery time must be after departure" });
export type CreateDeliveryInput = z.output<typeof createDeliverySchema>;

export { PAGE_SIZE };
export type { ListQuery };

/** Lenient URL parser (AC-S9-3): an invalid status means All, a bad page means 1; never throws. */
export function parseListQuery(q: Record<string, string | string[] | undefined> | URLSearchParams): ListQuery {
  const get = (k: string) => {
    const v = q instanceof URLSearchParams ? q.get(k) : q[k];
    return (Array.isArray(v) ? v[0] : v) ?? undefined;
  };
  const status = get("status");
  const page = Number(get("page"));
  return {
    status: STATUSES.find((s) => s === status),
    delayed: get("delayed") === "1" || undefined,
    exception: get("exception") === "1" || undefined,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}
