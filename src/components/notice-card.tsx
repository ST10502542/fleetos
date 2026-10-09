import type { LucideIcon } from "lucide-react";

export function NoticeCard({ icon: Icon, title, message, children }: { icon: LucideIcon; title: string; message: string; children: React.ReactNode }) {
  return (
    <div className="surface flex flex-col items-start gap-3 p-6">
      <Icon className="size-5 text-subtle" aria-hidden />
      <h1 className="font-heading text-lg font-semibold">{title}</h1>
      <p className="text-muted-foreground">{message}</p>
      {children}
    </div>
  );
}
