type AccountDashboardProps = {
  books: number;
  pagesUsedThisPeriod?: number;
  pagesPerMonth?: number;
};

const cardClasses =
  "relative flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md sm:p-6";

const titleClasses =
  "typography-label-medium font-semibold uppercase tracking-[0.14em] text-on-surface-variant";

const statClasses =
  "text-5xl font-bold leading-[1.1] tracking-[-0.03em] text-on-surface";

const hintClasses = "text-xs font-medium text-on-surface-variant/80";

function cappedCount(value: number, cap: number): string {
  return value > cap ? `${cap}+` : String(value);
}

function RemainingPill({ remaining, unit }: { remaining: number; unit: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container px-3 py-1 text-[11px] font-semibold text-on-primary-container">
      <svg viewBox="0 0 16 16" fill="none" className="h-3 w-3" aria-hidden="true">
        <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {remaining} {unit} remaining
    </span>
  );
}

function UsageBar({ used, cap }: { used: number; cap: number }) {
  const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  const nearCap = pct >= 90;
  const barColor = nearCap
    ? "bg-error"
    : pct >= 70
      ? "bg-tertiary"
      : "bg-primary";

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-on-surface-variant">
          {pct}% of cap
        </span>
        <span className="text-[11px] font-medium text-on-surface-variant">
          {used} / {cap} used
        </span>
      </div>
      <div
        className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-surface-variant"
        role="progressbar"
        aria-valuenow={Math.min(used, cap)}
        aria-valuemin={0}
        aria-valuemax={cap}
        aria-valuetext={`${pct} percent of cap used`}
        aria-label="Cap usage"
      >
        <div
          className={`h-2.5 rounded-full transition-all ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function MaxBadge({ cap }: { cap: number }) {
  return (
    <span className="shrink-0 rounded-full bg-surface-variant px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">
      {cap} MAX
    </span>
  );
}

function BooksCard({ books }: { books: number }) {
  return (
    <article className={cardClasses}>
      <div
        className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-secondary/10 blur-2xl"
        aria-hidden="true"
      />
      <div className="relative flex items-start justify-between gap-2">
        <h2 className={titleClasses}>Books</h2>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary/15 text-secondary">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
            <path d="M4 19.5V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v16.5l-3.5-2-2 2-2-2-2 2-2-2z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
      <p className={`relative mt-3 ${statClasses}`}>{books}</p>
      <p className={`relative mt-1 ${hintClasses}`}>
        Total books — unlimited on your plan
      </p>
    </article>
  );
}

function PagesCard({
  used,
  limit,
}: {
  used: number;
  limit: number;
}) {
  const remaining = Math.max(0, limit - used);

  return (
    <article className={cardClasses}>
      <div
        className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-primary/10 blur-2xl"
        aria-hidden="true"
      />
      <div className="relative flex items-start justify-between gap-2">
        <h2 className={titleClasses}>Pages this period</h2>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
            <path d="M7 3h7l4 4v14H7z" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M14 3v4h4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M9 13h6M9 16.5h6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
      <div className="relative mt-3 flex items-baseline gap-2">
        <p className={statClasses}>{cappedCount(used, limit)}</p>
        <MaxBadge cap={limit} />
      </div>
      <p className={`relative mt-1 ${hintClasses}`}>Pages available on your {limit}-page plan</p>

      <div className="relative mt-auto pt-4">
        <UsageBar used={used} cap={limit} />
        <div className="mt-3">
          <RemainingPill remaining={remaining} unit="page" />
        </div>
      </div>
    </article>
  );
}

export function AccountDashboard({
  books,
  pagesUsedThisPeriod = 0,
  pagesPerMonth,
}: AccountDashboardProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
      <PagesCard used={pagesUsedThisPeriod} limit={pagesPerMonth ?? 0} />
      <BooksCard books={books} />
    </div>
  );
}
