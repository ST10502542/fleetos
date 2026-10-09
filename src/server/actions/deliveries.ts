"use server";

import { z } from "zod";
import { defineAction } from "@/server/action";
import { clock } from "@/server/clock";
import { createDeliverySchema } from "@/server/domain/validation";
import { assignDelivery, createDelivery, dispatchDelivery, getNewDeliveryOptions, markDelivered, resolveException } from "@/server/services/deliveries";

const ref = z.string().min(1, "Reference is required");
const num = (label: string) => z.coerce.number({ error: `${label} is required` }).int(`${label} is required`).positive(`${label} is required`);
const version = num("Version");

export const assignDeliveryAction = defineAction(
  z.object({ reference: ref, driverId: num("Driver"), vehicleId: num("Vehicle"), version }),
  (i) => assignDelivery(i, clock.now()),
);
export const dispatchDeliveryAction = defineAction(z.object({ reference: ref, version }), (i) => dispatchDelivery(i, clock.now()));
export const markDeliveredAction = defineAction(z.object({ reference: ref, version }), (i) => markDelivered(i, clock.now()));
export const resolveExceptionAction = defineAction(z.object({ exceptionId: num("Exception") }), (i) => resolveException(i, clock.now()));

export const createDeliveryAction = defineAction(createDeliverySchema, (i) => createDelivery(i, clock.now()));

/** Read-only: fresh form options (the service ticks under an immediate transaction). */
export const getNewDeliveryOptionsAction = defineAction(z.object({}), () => getNewDeliveryOptions(clock.now()));
