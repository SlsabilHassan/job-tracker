import { PIPELINE, TERMINALS } from '../types';
import type { Application, StageId, Status, TerminalId } from '../types';

interface StageMeta {
  label: string;
  short: string;
  /** CSS var carrying the chip dot color */
  dot: string;
  terminal: boolean;
}

export const STATUS_META: Record<Status, StageMeta> = {
  saved: { label: 'Saved', short: 'Saved', dot: 'var(--muted)', terminal: false },
  applied: { label: 'Applied', short: 'Applied', dot: 'var(--stage-2)', terminal: false },
  oa: { label: 'Assessment', short: 'OA', dot: 'var(--stage-3)', terminal: false },
  screen: { label: 'Phone screen', short: 'Screen', dot: 'var(--stage-4)', terminal: false },
  interview: { label: 'Interview', short: 'Interview', dot: 'var(--stage-5)', terminal: false },
  final: { label: 'Final round', short: 'Final', dot: 'var(--stage-6)', terminal: false },
  offer: { label: 'Offer', short: 'Offer', dot: 'var(--stage-7)', terminal: false },
  accepted: { label: 'Accepted', short: 'Accepted', dot: 'var(--good)', terminal: true },
  declined: { label: 'Declined offer', short: 'Declined', dot: 'var(--warning)', terminal: true },
  rejected: { label: 'Rejected', short: 'Rejected', dot: 'var(--critical)', terminal: true },
  withdrawn: { label: 'Withdrawn', short: 'Withdrawn', dot: 'var(--muted)', terminal: true },
  ghosted: { label: 'Ghosted', short: 'Ghosted', dot: 'var(--serious)', terminal: true },
};

export const ALL_STATUSES: Status[] = [...PIPELINE, ...TERMINALS];

/** Stages shown in the funnel — "saved" is not an application yet. */
export const FUNNEL_STAGES: StageId[] = ['applied', 'oa', 'screen', 'interview', 'final', 'offer'];

export function isTerminal(status: Status): status is TerminalId {
  return STATUS_META[status].terminal;
}

export function stageIndex(status: Status): number {
  return (PIPELINE as readonly string[]).indexOf(status);
}

/**
 * Furthest pipeline stage an application ever reached, by index into PIPELINE.
 * Derived from the event log, so the funnel stays monotonic even when you skip
 * logging an intermediate stage (jumping straight to "interview" still counts
 * the application as having cleared "screen").
 *
 * Terminal statuses carry two special cases: accepted/declined only happen
 * after an offer, so they floor the result at the offer stage.
 */
export function furthestStage(app: Application): number {
  let max = -1;
  for (const ev of app.events) {
    max = Math.max(max, stageIndex(ev.status));
  }
  max = Math.max(max, stageIndex(app.status));
  if (app.status === 'accepted' || app.status === 'declined') {
    max = Math.max(max, stageIndex('offer'));
  }
  // Anything with a submit date has at least been applied.
  if (app.appliedAt) max = Math.max(max, stageIndex('applied'));
  return max;
}

export function reached(app: Application, stage: StageId): boolean {
  return furthestStage(app) >= stageIndex(stage);
}

/** Has this application been submitted (as opposed to just bookmarked)? */
export function isSubmitted(app: Application): boolean {
  return furthestStage(app) >= stageIndex('applied');
}

/** Still in play — not closed out. */
export function isActive(app: Application): boolean {
  return !isTerminal(app.status);
}

/** The date an application entered a given status, if logged. */
export function dateOf(app: Application, status: Status): string | undefined {
  return app.events.find((e) => e.status === status)?.date;
}
