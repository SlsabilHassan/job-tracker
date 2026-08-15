import type { Application, StageId, Status, StoredFile } from '../types';
import { TERMINALS } from '../types';
import { daysAgo, daysBetween, fromISO, toISO } from './date';
import {
  FUNNEL_STAGES,
  furthestStage,
  isSubmitted,
  isTerminal,
  stageIndex,
  STATUS_META,
} from './stages';

export type RangeKey = '30' | '90' | '365' | 'all';

export const RANGES: { key: RangeKey; label: string }[] = [
  { key: '30', label: 'Last 30 days' },
  { key: '90', label: 'Last 90 days' },
  { key: '365', label: 'Last year' },
  { key: 'all', label: 'All time' },
];

/** The date an application counts as "entering" the tracker for range filtering. */
export function anchorDate(app: Application): string {
  return app.appliedAt ?? app.createdAt.slice(0, 10);
}

export function withinRange(app: Application, range: RangeKey): boolean {
  if (range === 'all') return true;
  return anchorDate(app) >= daysAgo(Number(range));
}

/** Monday-anchored ISO date for the week containing `iso`. */
export function weekStart(iso: string): string {
  const d = fromISO(iso);
  const dow = (d.getDay() + 6) % 7; // Mon = 0
  d.setDate(d.getDate() - dow);
  return toISO(d);
}

export function formatWeek(iso: string): string {
  return fromISO(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export interface FunnelRow {
  stage: StageId;
  label: string;
  count: number;
  /** Share of submitted applications that reached this stage, 0-1 */
  ofTotal: number;
  /** Share of the previous stage that converted into this one, 0-1 */
  fromPrev: number | null;
}

export function funnel(apps: Application[]): FunnelRow[] {
  const submitted = apps.filter(isSubmitted);
  const base = submitted.length;
  let prev: number | null = null;
  return FUNNEL_STAGES.map((stage) => {
    const idx = stageIndex(stage);
    const count = submitted.filter((a) => furthestStage(a) >= idx).length;
    const row: FunnelRow = {
      stage,
      label: STATUS_META[stage].label,
      count,
      ofTotal: base ? count / base : 0,
      fromPrev: prev === null ? null : prev ? count / prev : 0,
    };
    prev = count;
    return row;
  });
}

export interface Kpis {
  submitted: number;
  active: number;
  responseRate: number;
  interviewRate: number;
  offers: number;
  ghosted: number;
  medianDaysToResponse: number | null;
}

/** Any movement past "applied" counts as the company responding. */
function gotResponse(app: Application): boolean {
  return furthestStage(app) > stageIndex('applied') || app.status === 'rejected';
}

export function kpis(apps: Application[]): Kpis {
  const submitted = apps.filter(isSubmitted);
  const n = submitted.length;

  const responseDays: number[] = [];
  for (const app of submitted) {
    if (!app.appliedAt) continue;
    const next = app.events
      .filter((e) => e.status !== 'applied' && e.status !== 'saved' && e.date >= app.appliedAt!)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (next) {
      const d = daysBetween(app.appliedAt, next.date);
      if (d >= 0) responseDays.push(d);
    }
  }
  responseDays.sort((a, b) => a - b);
  const median =
    responseDays.length === 0
      ? null
      : responseDays.length % 2
        ? responseDays[(responseDays.length - 1) / 2]
        : Math.round(
            (responseDays[responseDays.length / 2 - 1] + responseDays[responseDays.length / 2]) / 2,
          );

  return {
    submitted: n,
    active: submitted.filter((a) => !isTerminal(a.status)).length,
    responseRate: n ? submitted.filter(gotResponse).length / n : 0,
    interviewRate: n
      ? submitted.filter((a) => furthestStage(a) >= stageIndex('interview')).length / n
      : 0,
    offers: submitted.filter((a) => furthestStage(a) >= stageIndex('offer')).length,
    ghosted: submitted.filter((a) => a.status === 'ghosted').length,
    medianDaysToResponse: median,
  };
}

export interface WeekPoint {
  week: string;
  label: string;
  applied: number;
  cumulative: number;
}

/** Weekly submission counts, gap-filled so the x-axis has no holes. */
export function weeklyApplications(apps: Application[]): WeekPoint[] {
  const dates = apps.filter(isSubmitted).map(anchorDate).sort();
  if (dates.length === 0) return [];

  const counts = new Map<string, number>();
  for (const d of dates) {
    const w = weekStart(d);
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }

  const first = weekStart(dates[0]);
  const last = weekStart(toISO(new Date()));
  const out: WeekPoint[] = [];
  let cumulative = 0;
  const cursor = fromISO(first);
  const end = fromISO(last);
  // Cap the axis so a very old first application can't produce thousands of bars.
  let guard = 0;
  while (cursor <= end && guard++ < 520) {
    const w = toISO(cursor);
    const applied = counts.get(w) ?? 0;
    cumulative += applied;
    out.push({ week: w, label: formatWeek(w), applied, cumulative });
    cursor.setDate(cursor.getDate() + 7);
  }
  return out;
}

export interface OutcomeRow {
  status: Status;
  label: string;
  count: number;
  color: string;
}

/** Where applications currently stand — open pipeline rolled up vs. closed. */
export function outcomes(apps: Application[]): OutcomeRow[] {
  const submitted = apps.filter(isSubmitted);
  const rows: OutcomeRow[] = [
    {
      status: 'interview' as Status,
      label: 'Still in play',
      count: submitted.filter((a) => !isTerminal(a.status)).length,
      color: 'var(--series-1)',
    },
  ];
  for (const t of TERMINALS) {
    const count = submitted.filter((a) => a.status === t).length;
    if (count > 0) {
      rows.push({ status: t, label: STATUS_META[t].label, count, color: STATUS_META[t].dot });
    }
  }
  return rows.filter((r) => r.count > 0);
}

export interface ResumeRow {
  id: string;
  label: string;
  sent: number;
  responded: number;
  interviews: number;
  offers: number;
}

/** Which resume actually gets replies. */
export function resumePerformance(apps: Application[], files: StoredFile[]): ResumeRow[] {
  const submitted = apps.filter(isSubmitted);
  const byId = new Map(files.map((f) => [f.id, f]));
  const groups = new Map<string, Application[]>();
  for (const app of submitted) {
    const key = app.resumeId && byId.has(app.resumeId) ? app.resumeId : '__none__';
    groups.set(key, [...(groups.get(key) ?? []), app]);
  }
  return [...groups.entries()]
    .map(([id, group]) => ({
      id,
      label: id === '__none__' ? 'No resume attached' : (byId.get(id)?.label ?? 'Unknown'),
      sent: group.length,
      responded: group.filter(gotResponse).length,
      interviews: group.filter((a) => furthestStage(a) >= stageIndex('interview')).length,
      offers: group.filter((a) => furthestStage(a) >= stageIndex('offer')).length,
    }))
    .sort((a, b) => b.sent - a.sent);
}

export const pct = (v: number) => `${Math.round(v * 100)}%`;
