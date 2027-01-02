/**
 * Capacity_Report view-model (pure). Headline tiles, notices, AI section model,
 * model-call rows and runs-of-this-plan rows. No DOM.
 */
import type { ModelCallView, RunListItem } from '../../../../../src/api-types.ts';
import type {
  AiSection,
  CapacityReport,
  ReportEvent,
} from '../../../../../src/report/build.ts';
import {
  displayBreakingPoint,
  displayFirstDegradedRoute,
  displaySafeCapacity,
} from '../../../../../src/report/compare.ts';
import { fmtMs } from '../../../../../src/run/format.ts';
import type { ContainmentType, RunStatus } from '../../../../../src/types.ts';
import { fmtUtc } from './format.ts';

// ------------------------------------------------------ fixed wording ----

export const AI_WITHHELD_NOTE = 'AI explanation withheld: unverified number';
/** The server reports a removed suggestion with the same note as a withheld explanation; say which it was. */
export const AI_SUGGESTION_REMOVED_NOTE = 'AI suggestions that used a number this run did not measure were removed.';
/** The note the reporter puts in `ai.notes` when it removed a suggestion (reports from before this string used AI_WITHHELD_NOTE). */
const SERVER_SUGGESTION_REMOVED_NOTE = 'AI suggestion removed: unverified number';
export const AI_UNAVAILABLE_NOTE = 'AI explanation unavailable';
export const AI_PENDING_NOTE = 'AI explanation pending';
export const AI_NO_METRICS_NOTE = 'No AI explanation was requested because no stage was measured.';
export const MAX_LISTED_RUNS = 20;

// ----------------------------------------------------- pure view model ----

/** Re-run is offered only for Runs that ended in one of these states (13.1). */
export function canRerun(status: RunStatus): boolean {
  return status === 'completed' || status === 'halted' || status === 'stopped' || status === 'timed_out';
}

export type BadgeKind = 'ok' | 'warn' | 'bad' | 'neutral';

export function statusBadgeKind(status: RunStatus): BadgeKind {
  switch (status) {
    case 'completed':
      return 'ok';
    // A Supervisor halt is a deliberate decision, not a failure: neutral tone, the word and the reason carry it.
    case 'stopped':
    case 'timed_out':
      return 'warn';
    case 'failed':
    case 'interrupted':
      return 'bad';
    default:
      return 'neutral';
  }
}

export interface HeadlineItem {
  label: string;
  value: string;
  /** Set for the Run status, which is drawn as a badge. */
  badge?: BadgeKind;
  /** Color of the value: what the measured result says. */
  tone?: BadgeKind;
  /** One of the three answers the report exists for (drawn large). */
  key?: boolean;
}

/** Headline values with the shared wording for null values (13.2, 10.11). */
export function headlineItems(report: CapacityReport): HeadlineItem[] {
  const h = report.headline;
  return [
    {
      label: 'Safe capacity (users)',
      value: displaySafeCapacity(h.safeCapacity),
      tone: h.safeCapacity === null ? 'bad' : 'ok',
      key: true,
    },
    {
      label: 'Breaking point (users)',
      value: displayBreakingPoint(h.breakingPoint),
      tone: h.breakingPoint === null ? 'neutral' : 'bad',
      key: true,
    },
    {
      label: 'First route over a limit',
      value: displayFirstDegradedRoute(h.firstDegradedRoute),
      tone: h.firstDegradedRoute === null ? 'neutral' : 'warn',
      key: true,
    },
    { label: 'Run status', value: h.status, badge: statusBadgeKind(h.status) },
    { label: 'Sandbox runtime', value: report.runtime },
  ];
}

const EVENT_LABELS: Record<ContainmentType, string> = {
  sandbox_created: 'Sandbox created',
  egress_blocked: 'Connection blocked',
  memory_cap_hit: 'Memory limit reached',
  time_cap_hit: 'Time limit reached',
  sandbox_killed: 'Sandbox force-stopped',
  sandbox_removed: 'Sandbox removed',
  runner_created: 'Runner created',
  runner_deleted: 'Runner deleted',
};

/** Types shown with the warning highlight (amber) in the timeline. */
export function isWarningEvent(type: ContainmentType): boolean {
  return type === 'egress_blocked' || type === 'memory_cap_hit' || type === 'time_cap_hit';
}

/** Plain wording for one Containment_Event, e.g. `Connection blocked: example.com:443`. */
export function eventText(ev: ReportEvent): string {
  const base = EVENT_LABELS[ev.type] ?? String(ev.type);
  const target = ev.host !== undefined ? (ev.port !== undefined ? `${ev.host}:${ev.port}` : ev.host) : null;
  return target === null ? base : `${base}: ${target}`;
}

/** `2026-05-21 14:03:07 UTC` for epoch ms or a date string; other text is shown as given. */
export function eventTime(ts: number | string): string {
  if (typeof ts === 'number') return fmtUtc(ts);
  const ms = Date.parse(ts);
  return Number.isNaN(ms) ? ts : fmtUtc(ms);
}

/** Where an event happened: `Stage 2` (1-based) or `Run` for Run-level events. */
export function eventScope(ev: ReportEvent): string {
  return ev.stageIdx === null ? 'Run' : `Stage ${ev.stageIdx + 1}`;
}

export interface AiModel {
  /** Number Guard replaced the AI explanation; `explanation` is then written by fixed code, not by the AI. */
  withheld: boolean;
  /** `ai` is undefined: the report event has not carried the AI part yet. */
  pending: boolean;
  /** Fixed notes, in order, without duplicates. */
  notes: string[];
  explanation: string | null;
  suggestions: string[];
}

/**
 * What the AI-generated section shows (10.8-10.10). `report.ai` is the only
 * source of text. A missing note is filled in for the `withheld` and
 * `unavailable` states so the label is always on screen.
 */
export function aiModel(report: Pick<CapacityReport, 'ai' | 'noStageMetrics'>): AiModel {
  const ai: AiSection | undefined = report.ai;
  if (ai === undefined) {
    return {
      withheld: false,
      pending: report.noStageMetrics === null,
      notes: report.noStageMetrics === null ? [AI_PENDING_NOTE] : [AI_NO_METRICS_NOTE],
      explanation: null,
      suggestions: [],
    };
  }
  // A withheld explanation has its own message; a separate note says when a suggestion was removed as well.
  const withheld = ai.status === 'withheld';
  const notes: string[] = [];
  const add = (n: string): void => {
    if (!notes.includes(n)) notes.push(n);
  };
  if (ai.status === 'unavailable') add(AI_UNAVAILABLE_NOTE);
  for (const n of ai.notes ?? []) {
    if (n === SERVER_SUGGESTION_REMOVED_NOTE || (n === AI_WITHHELD_NOTE && !withheld)) add(AI_SUGGESTION_REMOVED_NOTE);
    else if (n !== AI_WITHHELD_NOTE) add(n);
  }
  return {
    withheld,
    pending: false,
    notes,
    explanation: ai.explanation !== undefined && ai.explanation !== '' ? ai.explanation : null,
    suggestions: ai.suggestions ?? [],
  };
}

export interface ModelCallRow {
  n: number;
  agent: string;
  model: string;
  outcome: ModelCallView['outcome'];
  latency: string;
  tokens: string;
}

export function tokensText(c: Pick<ModelCallView, 'promptTokens' | 'completionTokens'>): string {
  if (c.promptTokens === null && c.completionTokens === null) return 'not reported';
  const part = (n: number | null): string => (n === null ? 'not reported' : String(n));
  return `prompt ${part(c.promptTokens)}, completion ${part(c.completionTokens)}`;
}

/** Model-call rows in the order given (request order). */
export function modelCallRows(calls: readonly ModelCallView[]): ModelCallRow[] {
  return calls.map((c, i) => ({
    n: i + 1,
    agent: c.agent,
    model: c.model,
    outcome: c.outcome,
    latency: fmtMs(c.latencyMs),
    tokens: tokensText(c),
  }));
}

export interface RunListRow {
  runId: string;
  started: string;
  status: RunStatus;
  safeCapacity: string;
  breakingPoint: string;
}

/** At most 20 Runs, newest first (13.2); Safe_Capacity `none`, Breaking_Point `not reached`. */
export function runListRows(runs: readonly RunListItem[]): RunListRow[] {
  return [...runs]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, MAX_LISTED_RUNS)
    .map((r) => ({
      runId: r.runId,
      started: fmtUtc(r.startedAt),
      status: r.status,
      safeCapacity: displaySafeCapacity(r.safeCapacity),
      breakingPoint: displayBreakingPoint(r.breakingPoint),
    }));
}

