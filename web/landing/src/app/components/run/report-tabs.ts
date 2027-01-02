import type { DecisionView, ModelCallView, StageView } from '../../../../../../src/api-types.ts';
import type { CapacityReport, StageView as ReportStageView } from '../../../../../../src/report/build.ts';
import {
  displayBreakingPoint,
  displayFirstDegradedRoute,
  displaySafeCapacity,
} from '../../../../../../src/report/compare.ts';
import { fmtPct } from '../../../../../../src/run/format.ts';
import type { ContainmentType, RunStatus, SandboxRuntime, TestPlan } from '../../../../../../src/types.ts';
import { fmtCount, fmtGrouped, fmtMs, fmtUtc, groupDigits } from '../../lib/format.ts';
import { AI_WITHHELD_NOTE } from '../../lib/report-view.ts';
import {
  containmentLabel,
  currentStage,
  elapsedMs,
  formatDuration,
  isTerminal,
  isWarnContainment,
  reportExpected,
  statusWords,
  type RunModel,
} from '../../lib/run-view.ts';
import { routeName, routePhrase } from '../../lib/route-names.ts';
import type { RunTab } from '../../router.ts';
import type { Tone } from '../ui.tsx';
import { fitLabel } from './RouteEndLabels.tsx';

const DASH = '\u2013';
type StopThresholds = TestPlan['stopThresholds'];

export interface RunTabMeta {
  id: RunTab;
  label: string;
}

export const RUN_TAB_ITEMS: readonly RunTabMeta[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'stages', label: 'Stages & Routes' },
  { id: 'ai', label: 'AI Insights & Report Q&A' },
  { id: 'audit', label: 'Audit Log' },
] as const;

export const AI_TAB_DISABLED_REASON = 'available when the report is ready';

export interface KpiStripItem {
  id: 'stage-or-safe' | 'p95-or-breaking' | 'error-or-route' | 'safe-or-peak';
  label: string;
  value: string;
  unit: string | null;
  sourceNote: string;
  /** What the one-line KPI Strip shows instead, when the full note is too long for it. */
  shortNote?: string;
  tone: Tone;
  /** 0..1 progress along the bottom of the live stage tile when running. */
  progress?: number;
}

export interface AuditGateMetadata {
  verdictLabel: string;
  verdictTone: Tone;
  runId: string;
  status: RunStatus;
  statusReason: string | null;
  planName: string | null;
  planHash: string | null;
  target: string | null;
  stopThresholds: StopThresholds | null;
  runtime: SandboxRuntime;
  startedAtUtc: string;
  endedAtUtc: string | null;
}

export interface AuditDecisionItem {
  stageIndex: number;
  stageNumber: number;
  stageLabel: string;
  decision: DecisionView['decision'];
  decisionTone: Tone;
  source: DecisionView['source'];
  sourceLabel: string;
  reason: string;
  reasonWithheld: boolean;
  withheldNote: string | null;
}

export interface AuditContainmentItem {
  id: number;
  ts: number;
  utc: string;
  type: ContainmentType;
  label: string;
  warn: boolean;
  target: string | null;
  stageNumber: number | null;
  scopeLabel: string;
}

export interface AuditLogModel {
  gate: AuditGateMetadata;
  decisions: AuditDecisionItem[];
  containment: AuditContainmentItem[];
  modelCalls: readonly ModelCallView[];
}

export function resolveActiveRunTab(requestedTab: RunTab, hasReport: boolean): RunTab {
  if (requestedTab === 'ai' && !hasReport) return 'overview';
  return requestedTab;
}

function lastDoneStage(stages: readonly StageView[]): StageView | null {
  let top: StageView | null = null;
  for (const s of stages) {
    if (s.status === 'done' && s.metrics !== null && (top === null || s.index > top.index)) top = s;
  }
  return top;
}

function highestPassingStage(stages: readonly StageView[]): StageView | null {
  let best: StageView | null = null;
  for (const s of stages) {
    if (s.status === 'done' && s.verdict === 'pass' && (best === null || s.vus > best.vus || (s.vus === best.vus && s.index > best.index))) {
      best = s;
    }
  }
  return best;
}

type KpiNote = Pick<KpiStripItem, 'sourceNote' | 'shortNote'>;

/** A note that names the stage its value comes from; the KPI Strip keeps only that part. */
function fromStage(stage: number | undefined, ...rest: string[]): KpiNote {
  if (stage === undefined) return { sourceNote: rest.join(' · ') };
  const shortNote = `from stage ${stage}`;
  return { sourceNote: [shortNote, ...rest].join(' · '), shortNote };
}

function reportKpiItems(model: RunModel, report: CapacityReport, now: number): KpiStripItem[] {
  const th = report.thresholds;
  const ran = report.stages;
  const measured = ran.filter((s) => s.overall !== null);
  const unmeasured: KpiNote | null = measured.length === 0 ? { sourceNote: 'no stage was measured', shortNote: 'no stage measured' } : null;
  const planned = Math.max(model.plan?.stages.length ?? 0, ran.length);

  const safe = report.headline.safeCapacity;
  let safeStage: ReportStageView | undefined;
  if (safe !== null) {
    for (const s of ran) {
      if (s.verdict === 'pass' && s.vus === safe) safeStage = s;
    }
  }
  const safeNote: KpiNote =
    safe !== null
      ? fromStage(safeStage?.displayIndex, `highest within ${fmtGrouped(th.p95Ms)} ms and ${th.errorRatePct}% errors`)
      : (unmeasured ?? { sourceNote: 'no stage stayed under both limits', shortNote: 'no stage passed' });

  const brk = report.headline.breakingPoint;
  const breakStage = brk !== null ? ran.find((s) => s.vus === brk && s.verdict === 'fail') : undefined;
  const breakNote: KpiNote =
    brk !== null
      ? fromStage(breakStage?.displayIndex, 'first stage over a limit overall')
      : (unmeasured ?? { sourceNote: 'every stage stayed under both limits, all routes together', shortNote: 'within limits' });

  const firstRoute = report.headline.firstDegradedRoute;
  const where = firstRoute
    ? ran.map((s) => ({ s, r: s.routes.find((r) => r.route === firstRoute && r.exceedsThresholds) })).find((x) => x.r)
    : undefined;
  // The tile names the route; the note repeats a path only when the tile had to shorten it.
  const routeShown = firstRoute === null ? displayFirstDegradedRoute(null) : fitLabel(routeName(firstRoute, model.routes), 28);
  const routePath = where && firstRoute !== null && routeShown !== routeName(firstRoute, model.routes) ? routeName(firstRoute, model.routes) : 'this route';
  const routeNote: KpiNote = where?.r
    ? {
        sourceNote:
          where.r.raw.p95 > th.p95Ms
            ? `${routePath} alone: ${groupDigits(where.r.display.p95)} ms from stage ${where.s.displayIndex} (${fmtCount(where.s.vus)} users), limit ${fmtCount(th.p95Ms)} ms`
            : `${routePath} alone: error rate ${where.r.display.errorRatePct} from stage ${where.s.displayIndex} (${fmtCount(where.s.vus)} users), limit ${th.errorRatePct}%`,
        shortNote: `from stage ${where.s.displayIndex}`,
      }
    : firstRoute !== null
      ? { sourceNote: `over a stop limit (${fmtCount(th.p95Ms)} ms or ${th.errorRatePct}% errors)` }
      : (unmeasured ?? { sourceNote: 'no single route went over a limit', shortNote: 'within limits' });

  let peakStage: ReportStageView | undefined;
  for (const s of measured) {
    if (!peakStage || s.vus > peakStage.vus) peakStage = s;
  }
  const elapsed = formatDuration(elapsedMs(model.run, now));
  const stageWord = planned === 1 ? 'stage' : 'stages';
  const ranNote = `${measured.length} of ${planned} ${stageWord} · ${elapsed} in total`;
  const peakNote: KpiNote = unmeasured ? { ...unmeasured, sourceNote: `${unmeasured.sourceNote} · ${ranNote}` } : fromStage(peakStage?.displayIndex, ranNote);

  return [
    {
      id: 'stage-or-safe',
      label: 'Safe capacity',
      value: displaySafeCapacity(safe),
      unit: safe !== null ? 'users' : null,
      ...safeNote,
      tone: safe !== null ? 'live' : 'neutral',
    },
    {
      id: 'p95-or-breaking',
      label: 'Breaking point',
      value: displayBreakingPoint(brk),
      unit: brk !== null ? 'users' : null,
      ...breakNote,
      tone: brk === null ? 'neutral' : 'bad',
    },
    {
      id: 'error-or-route',
      label: 'First route over a limit',
      value: routeShown,
      unit: null,
      ...routeNote,
      tone: firstRoute === null ? 'neutral' : 'warn',
    },
    {
      id: 'safe-or-peak',
      label: 'Tested up to',
      value: peakStage ? fmtCount(peakStage.vus) : DASH,
      unit: peakStage ? 'users' : null,
      ...peakNote,
      tone: 'neutral',
    },
  ];
}

export function buildKpiStripItems(model: RunModel, now: number): KpiStripItem[] {
  const report = isTerminal(model.run.status) ? model.report : null;
  if (report !== null) {
    return reportKpiItems(model, report, now);
  }

  const cur = currentStage(model);
  const status = model.run.status;
  const running = status === 'running';
  const top = model.stages.find((s) => s.index === (cur?.position ?? 0) - 1) ?? null;
  const stageSec =
    top?.startedAt != null && top.status === 'running'
      ? Math.max(0, Math.round((now - top.startedAt) / 1000))
      : null;
  const done = lastDoneStage(model.stages);
  const m = done?.metrics?.overall ?? null;
  const limit = model.plan?.stopThresholds ?? null;
  const safeStage = highestPassingStage(model.stages);

  // What the tiles say before their first reading. A queued run has no stages yet.
  const waiting =
    status === 'queued'
      ? {
          label: 'Queued',
          value: model.run.queuePosition != null ? `#${model.run.queuePosition}` : DASH,
          stage: 'waiting for the active run to finish',
          reading: 'starts after queue',
          safe: 'run has not started yet',
        }
      : isTerminal(status) && !reportExpected(status)
        ? { label: `Run ${statusWords(status)}`, value: DASH, stage: 'ended before stage 1 started', reading: 'no stage finished', safe: 'no stage passed' }
        : { label: 'Starting', value: DASH, stage: 'preparing the first sandbox', reading: 'after stage 1 ends', safe: 'no stage has passed yet' };

  const stageProgress =
    stageSec !== null && top ? [`${Math.min(stageSec, top.durationSec)} s of ${top.durationSec} s`] : running && top?.status === 'done' ? ['finished'] : [];
  const stageNote: KpiNote = cur ? fromStage(cur.position, ...stageProgress) : { sourceNote: waiting.stage };
  // Between two stages the bar stays, full, and the note says why, so the tiles also keep their height.
  const progress = !running
    ? undefined
    : stageSec !== null && top
      ? Math.min(1, stageSec / Math.max(1, top.durationSec))
      : cur
        ? 1
        : 0;

  const p95Limit = limit ? [`limit ${fmtMs(limit.p95Ms)} ms`] : [];
  const errLimit = limit ? [`limit ${limit.errorRatePct}%`] : [];
  const noReading = (limits: string[]): KpiNote => ({ sourceNote: [...limits, waiting.reading].join(' · '), shortNote: waiting.reading });
  const p95Note = done ? fromStage(done.index + 1, '95% took this or less', ...p95Limit) : noReading(p95Limit);
  const errNote = done ? fromStage(done.index + 1, ...errLimit) : noReading(errLimit);
  const safeNote: KpiNote = safeStage ? fromStage(safeStage.index + 1, 'highest stage that passed') : { sourceNote: waiting.safe };
  return [
    {
      id: 'stage-or-safe',
      label: cur ? `Stage ${cur.position}${cur.total !== null ? ` of ${cur.total}` : ''}` : waiting.label,
      value: cur ? fmtCount(cur.vus) : waiting.value,
      unit: cur ? 'users' : null,
      ...stageNote,
      tone: running ? 'live' : 'neutral',
      ...(progress !== undefined ? { progress } : {}),
    },
    {
      id: 'p95-or-breaking',
      label: done ? `Response time at stage ${done.index + 1}` : 'Response time',
      value: m ? `${fmtMs(m.p95)} ms` : DASH,
      unit: null,
      ...p95Note,
      tone: 'neutral',
    },
    {
      id: 'error-or-route',
      label: done ? `Error rate at stage ${done.index + 1}` : 'Error rate',
      value: m ? fmtPct(m.errorRatePct) : DASH,
      unit: null,
      ...errNote,
      tone: 'neutral',
    },
    {
      id: 'safe-or-peak',
      label: 'Safe capacity so far',
      value: safeStage !== null ? fmtCount(safeStage.vus) : DASH,
      unit: safeStage !== null ? 'users' : null,
      ...safeNote,
      tone: 'neutral',
    },
  ];
}

/**
 * Status reasons are written by the server with requirement terms (Supervisor_Agent, Stage_Verdict,
 * Stop_Thresholds). Say them in plain words on screen.
 */
export function plainReason(text: string): string {
  return text
    // Reasons stored before the server itself wrote them in plain words.
    .replace('No valid Supervisor_Agent decision was received; the Stage_Verdict was applied alone.', 'The supervisor (AI) gave no usable answer, so the stage result alone decided.')
    .replace('The Stage_Verdict was fail, which overrode the Supervisor_Agent decision to continue.', 'The stage failed, so the run stopped even though the supervisor (AI) said to continue.')
    .replace('macro-api restarted', 'Macro restarted during the run.')
    .replace('first degraded route:', 'first route over a limit:')
    .replace('failed the Stop_Thresholds', 'went over a stop limit')
    .replace(/on the Supervisor_Agent's decision/g, 'because the supervisor (AI) decided to stop')
    // The AI writes p95 and VU counts in its reasons.
    .replace(/(?<![\w/.-])p95(?: latency| response time)?(?![\w/-])/g, (_m, at: number, all: string) => (at === 0 || /[.!?] $/.test(all.slice(0, at)) ? 'Response time' : 'response time'))
    // It also names the demo shop's routes by id. `ledger` and `health` are ordinary words too, so they need a sign
    // that a route is meant.
    .replace(/(?<![\w/.-])(?:[Tt]he )?(?:(store_home|catalog_list|product_detail|order_create)(?: route| page)?|(ledger|health)(?: route| page| endpoint|(?= response time)|(?<=(?:route|limit): \w+)))(?![\w/-])/g, (_m, named: string | undefined, word: string, at: number, all: string) => {
      const id = named ?? word;
      const name = routePhrase(id);
      return at === 0 || /[.!?] $/.test(all.slice(0, at)) ? name[0]!.toUpperCase() + name.slice(1) : name;
    })
    .replace(/(?<![\w/.-])VUs(?![\w/-])/g, 'users')
    .replace(/\bVU count\b/g, 'number of users')
    .replace(/the Supervisor_Agent's decision/g, 'the supervisor (AI) decision')
    .replace(/Supervisor_Agent/g, 'supervisor (AI)')
    .replace(/Stop_Thresholds?/g, 'stop limits')
    .replace(/(?<![\w/.-])threshold(s?)(?![\w/-])/g, 'limit$1')
    .replace(/Stage_Verdicts?/g, 'stage result')
    .replace(/\b([A-Z][a-z]+)_([A-Z][a-z]+)\b/g, (_m, a: string, b: string) => `${a.toLowerCase()} ${b.toLowerCase()}`)
    .replace(/(?<![\w.,/-])\d{4,}(?= (?:ms|users)\b)/g, groupDigits)
    // Lower case inside a sentence only: "Stopped after stage 2", but "Stage 5 failed" at the start.
    .replace(/(?<=[^\s.!?:] )Stage (\d)/g, 'stage $1');
}

/**
 * The report's answer in one sentence, built only from the headline values and stage rows
 * (never from AI text): how much load held, where it broke, and the first route to go over.
 */
export function verdictLine(report: CapacityReport, routes: readonly { id: string; path: string }[] = []): string {
  const { safeCapacity: safe, breakingPoint: brk, firstDegradedRoute: route } = report.headline;
  const th = report.thresholds;
  const measured = report.stages.filter((s) => s.overall !== null);
  if (measured.length === 0) return 'No stage was measured, so this run cannot say how many users the site can take.';
  const fmtN = fmtGrouped;
  const top = Math.max(...measured.map((s) => s.vus));
  const brkStage = brk === null ? undefined : measured.find((s) => s.vus === brk && s.verdict === 'fail');

  const wentWrong = (s: ReportStageView | undefined): string => {
    const m = s?.overall;
    if (!m) return 'it went over a stop limit';
    const failing = `${m.display.errorRatePct} of requests failed`;
    const p95 = m.raw.p95 > th.p95Ms;
    const err = m.raw.errorRatePct > th.errorRatePct;
    if (p95 && err) return `it got too slow and ${failing}`;
    if (p95) return 'it got too slow';
    if (err) return failing;
    return 'it went over a stop limit';
  };

  let line: string;
  if (safe !== null && brk === null) {
    line = `The site handled ${fmtN(top)} users at once, the most this run tested, and stayed within both limits overall.`;
  } else if (safe !== null && brk !== null) {
    line = `The site handled ${fmtN(safe)} users at once. At ${fmtN(brk)}, ${wentWrong(brkStage)}.`;
  } else if (brk !== null) {
    line = `The site did not hold any load this run tested. At ${fmtN(brk)} users, the first stage measured, ${wentWrong(brkStage)}.`;
  } else {
    line = `Tested with up to ${fmtN(top)} users at once.`;
  }

  if (route) {
    const hit = measured.map((s) => ({ s, r: s.routes.find((r) => r.route === route && r.exceedsThresholds) })).find((x) => x.r);
    if (hit?.r) {
      // The stop limits judge all routes together; a single route over a limit is a warning, not the
      // Breaking Point. "On its own" and "already" say so, so the two never read as a contradiction.
      const reading =
        hit.r.raw.p95 > th.p95Ms ? 'too slow' : `failing ${hit.r.display.errorRatePct} of its requests`;
      const already = safe !== null && hit.s.vus <= safe ? 'already ' : '';
      line += ` Look at ${routePhrase(route, routes)} first: on its own, it was ${already}${reading} at ${fmtN(hit.s.vus)} users.`;
    }
  }
  return line;
}

/** Lightweight revision keys so memoized live panels skip re-renders on 1 s clock ticks. */
export function stagesRevisionKey(model: Pick<RunModel, 'stages'>): string {
  return model.stages
    .map((s) => `${s.index}:${s.status}:${s.verdict ?? ''}:${s.endedAt ?? ''}:${s.samples?.length ?? 0}`)
    .join(',');
}

export function feedRevisionKey(model: Pick<RunModel, 'stages' | 'decisions' | 'containment'>): string {
  const s = stagesRevisionKey(model);
  const d = model.decisions.map((x) => `${x.stageIdx}:${x.decision}:${x.source}:${x.reasonWithheld ? 1 : 0}`).join(',');
  return `${s}|d:${d}|c:${model.containment.length}`;
}

export function auditRevisionKey(model: RunModel): string {
  const f = feedRevisionKey(model);
  return `${model.run.status}:${model.run.statusReason ?? ''}:${model.run.endedAt ?? ''}|${f}|mc:${model.modelCalls.length}`;
}

export function buildAuditLogModel(model: RunModel): AuditLogModel {
  const report = isTerminal(model.run.status) ? model.report : null;
  const planHash = model.run.planHash ?? report?.planHash ?? null;
  const planName = model.plan?.name ?? report?.planName ?? null;
  const target = model.plan?.target ?? report?.target ?? null;
  const stopThresholds = model.plan?.stopThresholds ?? report?.thresholds ?? null;
  const hasApproval = planHash !== null || model.plan !== null;

  const decisions: AuditDecisionItem[] = [...model.decisions]
    .sort((a, b) => a.stageIdx - b.stageIdx)
    .map((d) => ({
      stageIndex: d.stageIdx,
      stageNumber: d.stageIdx + 1,
      stageLabel: `Stage ${d.stageIdx + 1}`,
      decision: d.decision,
      decisionTone: d.decision === 'continue' ? 'ok' : 'warn',
      source: d.source,
      sourceLabel: d.source === 'agent' ? 'supervisor (AI)' : 'fixed rule',
      reason: plainReason(d.reason),
      reasonWithheld: d.reasonWithheld,
      withheldNote: d.reasonWithheld ? AI_WITHHELD_NOTE : null,
    }));

  const containment: AuditContainmentItem[] = [...model.containment]
    .sort((a, b) => a.ts - b.ts || a.id - b.id)
    .map((e) => {
      const targetHost =
        e.host !== undefined
          ? e.port !== undefined
            ? `${e.host}:${e.port}`
            : e.host
          : e.port !== undefined
            ? `port ${e.port}`
            : null;
      return {
        id: e.id,
        ts: e.ts,
        utc: fmtUtc(e.ts),
        type: e.type,
        label: containmentLabel(e.type),
        warn: isWarnContainment(e.type),
        target: targetHost,
        stageNumber: e.stageIdx !== null ? e.stageIdx + 1 : null,
        scopeLabel: e.stageIdx !== null ? `Stage ${e.stageIdx + 1}` : 'Run',
      };
    });

  return {
    gate: {
      verdictLabel: hasApproval ? 'Passed the policy gate' : 'Not recorded',
      verdictTone: hasApproval ? 'ok' : 'neutral',
      runId: model.run.id,
      status: model.run.status,
      statusReason: model.run.statusReason === null ? null : plainReason(model.run.statusReason),
      planName,
      planHash,
      target,
      stopThresholds,
      runtime: model.run.runtime,
      startedAtUtc: fmtUtc(model.run.startedAt),
      endedAtUtc: model.run.endedAt !== null ? fmtUtc(model.run.endedAt) : null,
    },
    decisions,
    containment,
    modelCalls: model.modelCalls,
  };
}
