const cell = "h-[88px] animate-pulse bg-surface-hover";

export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      <div className="h-7 w-32 animate-pulse rounded-md bg-surface-hover" />
      <div className="surface grid grid-cols-2 gap-px overflow-hidden bg-border md:grid-cols-4 xl:grid-cols-8">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={cell} />
        ))}
      </div>
      <div className="grid gap-2 sm:gap-3 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="surface bg-hatch h-[55dvh] min-h-80 md:h-[60dvh] lg:h-[max(26.25rem,calc(100dvh-26rem))] xl:h-[max(26.25rem,calc(100dvh-16rem))]" />
        <div className="surface divide-y divide-border overflow-hidden">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-14 animate-pulse bg-surface-hover" />
          ))}
        </div>
      </div>
    </div>
  );
}
