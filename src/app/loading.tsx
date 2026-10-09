export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-48 animate-pulse rounded-md bg-muted" />
      <div className="surface h-32 animate-pulse" />
    </div>
  );
}
