const bar = "animate-pulse bg-surface-hover";

export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      <div className={`${bar} h-7 w-32 rounded-md`} />
      <div className={`${bar} h-9 w-full max-w-xl rounded-sm`} />
      <div className="surface divide-y divide-border overflow-hidden">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={`${bar} h-10`} />
        ))}
      </div>
    </div>
  );
}
