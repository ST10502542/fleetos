const bar = "animate-pulse bg-surface-hover";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-190 space-y-3" aria-busy="true" aria-label="Loading">
      <div className={`${bar} h-7 w-24 rounded-md`} />
      <div className={`${bar} h-9 w-full max-w-sm rounded-sm`} />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className={`${bar} h-28 rounded-lg`} />
      ))}
    </div>
  );
}
