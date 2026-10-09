export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      <div className="h-7 w-40 animate-pulse rounded-md bg-surface-hover" />
      <div className="surface h-[32rem] max-w-3xl animate-pulse bg-surface-hover" />
    </div>
  );
}
