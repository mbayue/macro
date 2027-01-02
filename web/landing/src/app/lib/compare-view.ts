/**
 * Side-by-side Run comparison (task 11.4, requirements 13.3, 13.4, 13.5).
 *
 *   parseComparison(payload)               validates GET /api/compare output
 *
 * The comparison is computed on the server (src/report/compare.ts). This view
 * only shows it, exactly as the fields say:
 *   - `different_plan`: the message and no values.
 *   - `ok`: the earlier Run is the baseline; a `ValueComparison` with
 *     `difference`/`percentChange` of `null` shows nothing in those cells;
 *     `"n/a"`, `"not run"` and `"no reading"` are shown as given.
 * Every string reaches the page as a text node.
 */
import {
  type Comparison,
  type HeadlineValue,
  type MetricsComparison,
  type RouteComparison,
  type RoutePath,
  type RunSummary,
  type StageComparison,
  NO_READING,
  NOT_AVAILABLE,
  type ValueComparison,
} from '../../../../../src/report/compare.ts';
import type { RouteId } from '../../../../../src/types.ts';
import type { DeckStage } from './deck.ts';
import { fmtGrouped } from './format.ts';
import { routeName } from './route-names.ts';

// ----------------------------------------------------------- parsing ----

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseValue(v: unknown): ValueComparison | null {
  if (!isRecord(v)) return null;
  const { baseline, later, difference, percentChange } = v;
  if (typeof baseline !== 'string' || typeof later !== 'string') return null;
  if (difference !== null && typeof difference !== 'string') return null;
  if (percentChange !== null && typeof percentChange !== 'string') return null;
  return { baseline, later, difference, percentChange };
}

function parseMetrics(v: unknown): MetricsComparison | null {
  if (!isRecord(v)) return null;
  const p95Ms = parseValue(v['p95Ms']);
  const errorRatePct = parseValue(v['errorRatePct']);
  const rps = parseValue(v['rps']);
  if (!p95Ms || !errorRatePct || !rps) return null;
  return { p95Ms, errorRatePct, rps };
}

function parseSummary(v: unknown): RunSummary | null {
  if (!isRecord(v)) return null;
  const nullableNumber = (x: unknown): x is number | null => x === null || typeof x === 'number';
  const nullableString = (x: unknown): x is string | null => x === null || typeof x === 'string';
  if (
    typeof v['runId'] !== 'string' ||
    typeof v['startedAt'] !== 'number' ||
    !nullableNumber(v['safeCapacity']) ||
    !nullableNumber(v['breakingPoint']) ||
    !nullableString(v['firstDegradedRoute']) ||
    typeof v['safeCapacityDisplay'] !== 'string' ||
    typeof v['breakingPointDisplay'] !== 'string' ||
    typeof v['firstDegradedRouteDisplay'] !== 'string'
  ) {
    return null;
  }
  return {
    runId: v['runId'],
    startedAt: v['startedAt'],
    safeCapacity: v['safeCapacity'],
    breakingPoint: v['breakingPoint'],
    firstDegradedRoute: v['firstDegradedRoute'] as RouteId | null,
    safeCapacityDisplay: v['safeCapacityDisplay'],
    breakingPointDisplay: v['breakingPointDisplay'],
    firstDegradedRouteDisplay: v['firstDegradedRouteDisplay'],
  };
}

function parseHeadlineValue(v: unknown): HeadlineValue | null {
  if (!isRecord(v) || typeof v['baseline'] !== 'string' || typeof v['later'] !== 'string') return null;
  return { baseline: v['baseline'], later: v['later'] };
}

function parseStage(v: unknown): StageComparison | null {
  if (!isRecord(v) || typeof v['index'] !== 'number' || typeof v['displayIndex'] !== 'number') return null;
  if (typeof v['vus'] !== 'number' || !Array.isArray(v['routes'])) return null;
  const overall = parseMetrics(v['overall']);
  if (!overall) return null;
  const routes: RouteComparison[] = [];
  for (const r of v['routes']) {
    const m = parseMetrics(r);
    if (!m || !isRecord(r) || typeof r['route'] !== 'string') return null;
    routes.push({ route: r['route'] as RouteId, ...m });
  }
  return { index: v['index'], displayIndex: v['displayIndex'], vus: v['vus'], overall, routes };
}

/**
 * Accepts the API payload `{ result: Comparison }` (a bare Comparison is also
 * accepted). Returns `null` when the shape is wrong, so the caller can show a
 * generic error instead of rendering half a table.
 */
export function parseComparison(payload: unknown): Comparison | null {
  const c = isRecord(payload) && 'result' in payload ? payload['result'] : payload;
  if (!isRecord(c)) return null;
  if (c['kind'] === 'different_plan') {
    return typeof c['message'] === 'string' ? { kind: 'different_plan', message: c['message'] } : null;
  }
  if (c['kind'] !== 'ok') return null;
  const baseline = parseSummary(c['baseline']);
  const later = parseSummary(c['later']);
  const h = c['headline'];
  if (!baseline || !later || !isRecord(h) || !Array.isArray(c['stages'])) return null;
  const safeCapacity = parseHeadlineValue(h['safeCapacity']);
  const breakingPoint = parseHeadlineValue(h['breakingPoint']);
  const firstDegradedRoute = parseHeadlineValue(h['firstDegradedRoute']);
  if (!safeCapacity || !breakingPoint || !firstDegradedRoute) return null;
  const routes = (Array.isArray(c['routes']) ? c['routes'] : []).flatMap((r: unknown) =>
    isRecord(r) && typeof r['id'] === 'string' && typeof r['path'] === 'string' ? [{ id: r['id'], path: r['path'] }] : [],
  );
  const stages: StageComparison[] = [];
  for (const s of c['stages']) {
    const parsed = parseStage(s);
    if (!parsed) return null;
    stages.push(parsed);
  }
  return { kind: 'ok', baseline, later, headline: { safeCapacity, breakingPoint, firstDegradedRoute }, stages, routes };
}

// -------------------------------------------------------- view model ----

export interface CompareRow {
  /** `Overall` or a route's name. */
  scope: string;
  metric: string;
  value: ValueComparison;
}

export const METRIC_LABELS = {
  p95Ms: 'Response time (ms)',
  errorRatePct: 'Error rate',
  rps: 'Requests per second',
} as const;

/** Rows of one Stage table: Overall first, then each route, three metrics each. */
export function stageCompareRows(stage: StageComparison, routes: readonly RoutePath[] = []): CompareRow[] {
  const rows: CompareRow[] = [];
  const add = (scope: string, m: MetricsComparison): void => {
    rows.push({ scope, metric: METRIC_LABELS.p95Ms, value: m.p95Ms });
    rows.push({ scope, metric: METRIC_LABELS.errorRatePct, value: m.errorRatePct });
    rows.push({ scope, metric: METRIC_LABELS.rps, value: m.rps });
  };
  add('Overall', stage.overall);
  for (const r of stage.routes) add(routeName(r.route, routes), r);
  return rows;
}

export interface HeadlineCompareRow {
  label: string;
  baseline: string;
  later: string;
}

export function headlineCompareRows(c: Extract<Comparison, { kind: 'ok' }>): HeadlineCompareRow[] {
  return [
    { label: 'Safe capacity (users)', ...c.headline.safeCapacity },
    { label: 'Breaking point (users)', ...c.headline.breakingPoint },
    {
      label: 'First route over a limit',
      baseline: routeName(c.headline.firstDegradedRoute.baseline, c.routes),
      later: routeName(c.headline.firstDegradedRoute.later, c.routes),
    },
  ];
}

type OkComparison = Extract<Comparison, { kind: 'ok' }>;

/** A displayed value back to its number; `not run`, `no reading` and `n/a` have none. */
function shownNumber(text: string): number | null {
  const m = /^-?\d+(?:\.\d+)?(?=%?$)/.exec(text);
  return m === null ? null : Number(m[0]);
}

/**
 * Both runs as one Load Deck: the later run is the deck, the baseline its dashed outline. A run stops at
 * the stage that fails, so that stage is the one at the run's Breaking Point.
 */
export function comparisonDeck(c: OkComparison): { stages: DeckStage[]; ghostP95: (number | null)[] } {
  return {
    stages: c.stages.map((s) => {
      const p95Ms = shownNumber(s.overall.p95Ms.later);
      const missing = s.overall.p95Ms.later === NO_READING ? 'error' : 'skipped';
      return {
        position: s.displayIndex,
        vus: s.vus,
        durationSec: 0,
        state: p95Ms === null ? missing : s.vus === c.later.breakingPoint ? 'fail' : 'pass',
        p95Ms,
        errorRatePct: shownNumber(s.overall.errorRatePct.later),
        ghostError: s.overall.p95Ms.baseline === NO_READING,
      };
    }),
    ghostP95: c.stages.map((s) => shownNumber(s.overall.p95Ms.baseline)),
  };
}

/** Whether a run has any reading at all; only asked when it has no Safe Capacity. */
function wasMeasured(c: OkComparison, side: 'baseline' | 'later'): boolean {
  return c[side].breakingPoint !== null || c.stages.some((s) => shownNumber(s.overall.p95Ms[side]) !== null);
}

/** How many users each run held, or why it has no such number. */
function heldSentence(c: OkComparison): string {
  const n = fmtGrouped;
  const a = c.baseline.safeCapacity;
  const b = c.later.safeCapacity;
  if (a !== null && b !== null) {
    return a === b ? `The site handled ${n(a)} users at once in both runs.` : `The site now handles ${n(b)} users at once, ${b > a ? 'up' : 'down'} from ${n(a)}.`;
  }
  const why = (side: 'baseline' | 'later') => (wasMeasured(c, side) ? 'no stage stayed within the limits' : 'no stage was measured');
  if (b !== null) return `In the later run the site handled ${n(b)} users at once. In the earlier one ${why('baseline')}.`;
  if (a !== null) return `In the later run ${why('later')}. In the earlier one the site handled ${n(a)} users at once.`;

  const earlierMeasured = wasMeasured(c, 'baseline');
  const laterMeasured = wasMeasured(c, 'later');
  if (earlierMeasured && laterMeasured) return 'No stage stayed within the limits in either run.';
  if (earlierMeasured) return 'No stage was measured in the later run. In the earlier one no stage stayed within the limits.';
  if (laterMeasured) return 'No stage was measured in the earlier run. In the later one no stage stayed within the limits.';
  return 'No stage was measured in either run.';
}

/** The comparison in one or two plain sentences, from the displayed values only. */
export function compareVerdict(c: OkComparison): string {
  const n = fmtGrouped;
  const held = heldSentence(c);

  const shared = c.stages.filter((s) => shownNumber(s.overall.p95Ms.baseline) !== null && shownNumber(s.overall.p95Ms.later) !== null);
  const top = shared.reduce<StageComparison | null>((best, s) => (best === null || s.vus > best.vus ? s : best), null);
  if (top === null) return held;
  const before = shownNumber(top.overall.p95Ms.baseline)!;
  const after = shownNumber(top.overall.p95Ms.later)!;
  if (before === after) return `${held} At ${n(top.vus)} users it answered just as fast, in ${n(before)} ms.`;
  return `${held} At ${n(top.vus)} users it got ${after < before ? 'faster' : 'slower'}: ${n(after)} ms instead of ${n(before)} ms.`;
}
