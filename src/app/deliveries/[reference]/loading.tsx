const bar = "animate-pulse rounded-md bg-surface-hover";

export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="space-y-3">
        <div className={`${bar} h-9 w-56`} />
        <div className={`${bar} h-1`} />
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3 lg:col-start-1 lg:row-start-1">
          <div className="surface h-72 animate-pulse bg-surface-hover" />
          <div className="surface h-64 animate-pulse bg-surface-hover" />
        </div>
        <div className="space-y-3 lg:col-start-2 lg:row-start-1">
          <div className="surface h-40 animate-pulse bg-surface-hover" />
          <div className="surface h-28 animate-pulse bg-surface-hover" />
        </div>
      </div>
    </div>
  );
}
