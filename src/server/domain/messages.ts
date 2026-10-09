import { EXCEPTION_LABEL, type ExceptionType } from "./status";
import { formatDate, formatTime } from "./time";

export type Trigger = "assigned" | "departed" | "arrived" | "delivered" | `exception-${number}`;

export type MessageCtx = {
  reference: string;
  containerNumber: string;
  containerSize: string;
  containerType: string;
  pickup: string;
  destination: string;
  scheduledDepartureAt: number;
  scheduledDeliveryAt: number;
  customer: { name: string; email: string; phone: string };
  driver: { name: string; phone: string } | null;
  /** The instant the event happened (UTC ms). */
  at: number;
  exception?: { type: ExceptionType; description: string };
};

export type Message = {
  channel: "email" | "whatsapp";
  recipientRole: "customer" | "driver";
  recipientName: string;
  recipientAddress: string;
  subject: string | null;
  body: string;
};

export function messagesFor(trigger: Trigger, c: MessageCtx): Message[] {
  const cust = (channel: Message["channel"], subject: string | null, body: string): Message => ({
    channel,
    recipientRole: "customer",
    recipientName: c.customer.name,
    recipientAddress: channel === "email" ? c.customer.email : c.customer.phone,
    subject,
    body,
  });
  const t = formatTime(c.at);
  const deadline = `${formatTime(c.scheduledDeliveryAt)}, ${formatDate(c.scheduledDeliveryAt)}`;
  const departure = `${formatTime(c.scheduledDepartureAt)}, ${formatDate(c.scheduledDepartureAt)}`;
  const box = `${c.containerNumber} (${c.containerSize} ${c.containerType})`;

  if (trigger === "assigned") {
    const out = [
      cust(
        "email",
        `Delivery ${c.reference} scheduled`,
        `Delivery ${c.reference} is scheduled. Container ${c.containerNumber}, ${c.pickup} to ${c.destination}. Departure ${departure}, deliver by ${deadline}.`,
      ),
    ];
    if (c.driver) {
      out.unshift({
        channel: "whatsapp",
        recipientRole: "driver",
        recipientName: c.driver.name,
        recipientAddress: c.driver.phone,
        subject: null,
        body: `New job ${c.reference}: collect ${box} at ${c.pickup}, deliver to ${c.destination} by ${deadline}. Job sheet: /api/deliveries/${c.reference}/pdf`,
      });
    }
    return out;
  }
  if (trigger === "departed") {
    const body = `Your container ${c.containerNumber} on ${c.reference} has departed at ${t}.`;
    return [cust("email", `Delivery ${c.reference} has departed`, body), cust("whatsapp", null, body)];
  }
  if (trigger === "arrived") {
    return [cust("whatsapp", null, `${c.reference}: container ${c.containerNumber} arrived at ${c.destination} at ${t}.`)];
  }
  if (trigger === "delivered") {
    const body = `${c.reference}: container ${c.containerNumber} delivered at ${t}.`;
    return [cust("email", `Delivery ${c.reference} completed`, body), cust("whatsapp", null, body)];
  }
  const ex = c.exception;
  if (!ex) return [];
  return [
    cust(
      "email",
      `Delay notice for ${c.reference}`,
      `${EXCEPTION_LABEL[ex.type]}: ${ex.description}. Container ${c.containerNumber}. Raised ${t}.`,
    ),
  ];
}
