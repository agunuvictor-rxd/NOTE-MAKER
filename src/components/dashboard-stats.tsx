export function growthPercent(current: number, previous: number): number {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

function GrowthPill({ current, previous }: { current: number; previous: number }) {
  const pct = growthPercent(current, previous);
  const isUp = pct >= 0;
  const pillClasses = isUp
    ? "bg-green-100 text-green-700"
    : "bg-error-container text-on-error-container";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${pillClasses}`}
      title={`${isUp ? "+" : ""}${pct}% vs previous period`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        className="h-3 w-3"
        aria-hidden="true"
      >
        {isUp ? (
          <path d="m6 15 6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
      {Math.abs(pct)}%
    </span>
  );
}

const headlineClasses =
  "text-[3.25rem] font-medium leading-[1.1] tracking-[-0.03em] text-card-heading";
const subtextClasses = "text-sm font-medium text-card-heading/70";

export function StatCard({
  label,
  value,
  current,
  previous,
}: {
  label: string;
  value: string;
  current: number;
  previous: number;
}) {
  return (
    <div className="relative flex flex-col rounded-xl border border-card-border bg-card-bg px-6 pb-10 pt-5">
      <span className="absolute right-5 top-5">
        <GrowthPill current={current} previous={previous} />
      </span>
      <p className={headlineClasses}>{value}</p>
      <p className={`mt-2 ${subtextClasses}`}>{label}</p>
    </div>
  );
}

export function ImageCapCard({
  used,
  limit,
  current,
  previous,
}: {
  used: number;
  limit: number;
  current: number;
  previous: number;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  return (
    <div className="relative rounded-xl border border-card-border bg-card-bg px-6 pb-10 pt-5">
      <span className="absolute right-5 top-5">
        <GrowthPill current={current} previous={previous} />
      </span>
      <h2 className="text-sm font-semibold text-card-heading">Image Cap</h2>
      <p className={`mt-3 ${headlineClasses}`}>
        {used}
        <span className={`ml-2 align-middle tracking-normal ${subtextClasses}`}>
          of {limit}
        </span>
      </p>
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-card-border">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
