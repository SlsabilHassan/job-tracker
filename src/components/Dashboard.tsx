import { useMemo } from 'react';
import type { Application, StoredFile } from '../types';
import type { RangeKey } from '../lib/stats';
import {
  funnel,
  kpis,
  outcomes,
  pct,
  RANGES,
  resumePerformance,
  weeklyApplications,
  withinRange,
} from '../lib/stats';
import type { Tokens } from '../lib/theme';
import { Funnel } from '../charts/Funnel';
import { AppliedOverTime } from '../charts/AppliedOverTime';
import { Outcomes } from '../charts/Outcomes';
import { ResumePerformance } from '../charts/ResumePerformance';
import { StatTile } from './ui';

export function Dashboard({
  apps,
  files,
  tokens,
  range,
  onRangeChange,
}: {
  apps: Application[];
  files: StoredFile[];
  tokens: Tokens;
  range: RangeKey;
  onRangeChange: (r: RangeKey) => void;
}) {
  const scoped = useMemo(() => apps.filter((a) => withinRange(a, range)), [apps, range]);

  const k = useMemo(() => kpis(scoped), [scoped]);
  const funnelRows = useMemo(() => funnel(scoped), [scoped]);
  const weekly = useMemo(() => weeklyApplications(scoped), [scoped]);
  const outcomeRows = useMemo(() => outcomes(scoped), [scoped]);
  const resumeRows = useMemo(() => resumePerformance(scoped, files), [scoped, files]);

  const rangeLabel = RANGES.find((r) => r.key === range)?.label.toLowerCase() ?? '';

  return (
    <div className="flex flex-col gap-4">
      {/* One filter row, above everything it scopes. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-ink">Dashboard</h1>
        <label className="flex items-center gap-2 text-xs text-muted">
          Range
          <select
            className="field w-auto py-1.5 text-xs"
            value={range}
            onChange={(e) => onRangeChange(e.target.value as RangeKey)}
          >
            {RANGES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(220px,1fr)_2fr]">
        <div className="card flex flex-col justify-center p-5">
          <p className="text-xs text-muted">Applications sent</p>
          <p className="mt-1 text-5xl leading-none font-semibold text-ink">{k.submitted}</p>
          <p className="mt-2 text-xs text-muted">
            {k.active} still open · {rangeLabel}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatTile
            label="Reply rate"
            value={pct(k.responseRate)}
            hint="Heard back at all"
          />
          <StatTile
            label="Interview rate"
            value={pct(k.interviewRate)}
            hint="Reached interview+"
          />
          <StatTile
            label="Offers"
            value={String(k.offers)}
            hint={k.offers > 0 ? 'Nice.' : 'Not yet'}
            tone={k.offers > 0 ? 'good' : undefined}
          />
          <StatTile
            label="Median reply time"
            value={k.medianDaysToResponse === null ? '—' : `${k.medianDaysToResponse}d`}
            hint="Applied → first reply"
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Funnel rows={funnelRows} />
        <Outcomes rows={outcomeRows} total={k.submitted} />
      </div>

      <AppliedOverTime data={weekly} tokens={tokens} />

      <ResumePerformance rows={resumeRows} />
    </div>
  );
}
