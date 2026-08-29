type AccountDashboardProps = {
  books: number;
  pagesUsedThisPeriod?: number;
  pagesPerMonth?: number;
};

const cardClasses =
  "flex h-full flex-col rounded-lg border border-outline-variant bg-surface-variant p-4 shadow-[var(--effect-soft-shadow)] sm:p-5";

const titleClasses =
  "typography-label-medium font-semibold uppercase tracking-[0.14em] text-on-surface-variant";

const statClasses =
  "text-4xl font-medium leading-[1.15] tracking-[-0.02em] text-on-surface";

const hintClasses = "text-xs font-medium text-on-surface-variant/70";

function cappedCount(value: number, cap: number): string {
  return value > cap ? `${cap}+` : String(value);
}

function RemainingPill({ remaining, unit }: { remaining: number; unit: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-on-surface px-2 py-0.5 text-[11px] font-semibold text-surface">
      {remaining} {unit} remaining
    </span>
  );
}

function UsageBar({ used, cap }: { used: number; cap: number }) {
  const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  const nearCap = pct >= 90;
  const barColor = nearCap ? "bg-error" : "bg-on-surface";

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-on-surface-variant">
          {pct}% of cap
        </span>
        <span className="text-[11px] font-medium text-on-surface-variant">
          {used} / {cap}
        </span>
      </div>
      <div
        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-on-surface/20"
        role="progressbar"
        aria-valuenow={Math.min(used, cap)}
        aria-valuemin={0}
        aria-valuemax={cap}
        aria-valuetext={`${pct} percent of cap used`}
        aria-label="Cap usage"
      >
        <div
          className={`h-1.5 rounded-full ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function MaxBadge({ cap }: { cap: number }) {
  return (
    <span className="shrink-0 rounded-full bg-on-surface/10 px-2 py-0.5 text-[11px] font-semibold text-on-surface-variant">
      {cap} MAX
    </span>
  );
}

function BooksCard({ books }: { books: number }) {
  return (
    <article className={cardClasses}>
      <div className="flex items-start justify-between gap-2">
        <h2 className={titleClasses}>Books</h2>
      </div>
      <p className={`mt-2 ${statClasses}`}>{books}</p>
      <p className={`mt-1 ${hintClasses}`}>
        Total books—unlimited on your plan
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
      <div className="flex items-start justify-between gap-2">
        <h2 className={titleClasses}>Pages this period</h2>
        <MaxBadge cap={limit} />
      </div>
      <p className={`mt-2 ${statClasses}`}>{cappedCount(used, limit)}</p>
      <p className={`mt-1 ${hintClasses}`}>Pages available on your {limit}-page plan</p>

      <div className="mt-auto pt-4">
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
