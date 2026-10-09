import Link from "next/link";
import { CheckCheck, Inbox } from "lucide-react";
import type { OutboxItem } from "@/server/dto";

const refLink =
  "rounded-sm font-mono hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

// Bodies are React text children (escaped) with whitespace-pre-wrap; never HTML.
function EmailCard({ m }: { m: OutboxItem }) {
  return (
    <li className="max-w-full sm:max-w-[85%]">
      <article aria-label={`Email to ${m.recipientName}`} className="surface p-3 sm:p-4">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">To ({m.roleLabel})</dt>
            <dd className="mt-0.5 text-sm">
              {m.recipientName}
              <span className="block break-all font-mono text-data text-muted-foreground">{m.recipientAddress}</span>
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Subject</dt>
            <dd className="mt-0.5 text-sm font-semibold break-words">{m.subject}</dd>
          </div>
        </dl>
        <hr className="my-3 border-border" />
        <p className="text-sm break-words whitespace-pre-wrap">{m.body}</p>
        <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 text-data">
          <Link href={`/deliveries/${m.reference}`} className={refLink}>
            {m.reference}
          </Link>
          <span className="font-mono text-subtle">{m.createdLabel}</span>
        </footer>
      </article>
    </li>
  );
}

function Bubble({ m }: { m: OutboxItem }) {
  return (
    <li className="flex justify-end">
      <article aria-label={`WhatsApp to ${m.recipientName}`} className="bubble-out w-full max-w-[85%] p-3 sm:max-w-105">
        <p className="mb-1 text-data break-words text-whatsapp-meta">
          {m.recipientName} <span className="font-mono whitespace-nowrap">{m.recipientAddress}</span> <span className="sr-only">({m.roleLabel})</span>
        </p>
        <p className="text-sm break-words whitespace-pre-wrap">{m.body}</p>
        <footer className="mt-2 flex items-center justify-between gap-3 text-data text-whatsapp-meta">
          <Link href={`/deliveries/${m.reference}`} className={refLink}>
            {m.reference}
          </Link>
          <span className="flex items-center gap-1 font-mono">
            {m.createdLabel}
            <CheckCheck aria-hidden className="size-3.5" />
            <span className="sr-only">Sent</span>
          </span>
        </footer>
      </article>
    </li>
  );
}

export function OutboxList({ items, limit }: { items: OutboxItem[]; limit: number }) {
  if (items.length === 0) {
    return (
      <div className="surface flex flex-col items-start gap-3 p-6">
        <Inbox aria-hidden className="size-5 text-subtle" />
        <div>
          <h2 className="font-heading text-lg font-semibold">No messages</h2>
          <p className="text-sm text-muted-foreground">Nothing matches these filters.</p>
        </div>
      </div>
    );
  }
  return (
    <>
      <ul className="space-y-3" aria-label="Messages, newest first">
        {items.map((m) => (m.channel === "email" ? <EmailCard key={m.id} m={m} /> : <Bubble key={m.id} m={m} />))}
      </ul>
      {items.length >= limit && <p className="text-center text-sm text-muted-foreground">Showing latest {limit}</p>}
    </>
  );
}
