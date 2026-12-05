export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading content">
      <div className="h-8 w-56 rounded-xl bg-[#E8D2B5]/45" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-[#FCF9F4] border border-[#E4DACE]" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-32 rounded-2xl bg-[#FCF9F4] border border-[#E4DACE]" />
      ))}
    </div>
  );
}
