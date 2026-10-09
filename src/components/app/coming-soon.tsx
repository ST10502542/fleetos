import { Construction } from "lucide-react";

export function ComingSoon({ title }: { title: string }) {
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-4xl font-semibold leading-none">{title}</h1>
      <div className="surface flex items-center gap-3 p-6 text-muted-foreground">
        <Construction aria-hidden className="size-5 text-subtle" />
        Coming soon
      </div>
    </div>
  );
}
