import type { ListQuery } from "@/server/dto";

/** Canonical /deliveries URL for a query; omits defaults so shared URLs stay short. */
export function listHref(q: ListQuery): string {
  const p = new URLSearchParams();
  if (q.status) p.set("status", q.status);
  if (q.delayed) p.set("delayed", "1");
  if (q.exception) p.set("exception", "1");
  if (q.page > 1) p.set("page", String(q.page));
  const s = p.toString();
  return s ? `/deliveries?${s}` : "/deliveries";
}
