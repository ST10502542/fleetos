import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-4xl font-semibold leading-none">Page not found</h1>
      <p className="text-muted-foreground">That page does not exist.</p>
      <Link href="/" className="underline underline-offset-4 hover:text-foreground">Back to dashboard</Link>
    </div>
  );
}
