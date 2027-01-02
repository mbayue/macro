/**
 * The capacity report panels once the run has ended. Every number comes from the
 * stored metrics; AI text appears only in the section labelled as the AI's.
 * Wording and states follow lib/report-view.ts, whose view models are reused.
 */
import { memo, useEffect, useReducer, useRef, useState } from 'react';
import { ChevronDownIcon, DownloadIcon, ExternalLinkIcon, GitCompareIcon, PlayIcon, PrinterIcon, XIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import type { CapacityReport, MetricsView, RouteRowView, StageView } from '../../../../../../src/report/build.ts';
import type { Comparison } from '../../../../../../src/report/compare.ts';
import { reportCsvFilename, reportToCsv } from '../../../../../../src/report/export.ts';
import { useApp } from '../../context.tsx';
import { CopyButton } from '../CopyButton.tsx';
import { type ApiError, getRunsForPlan, postRun, VERIFICATION_ERROR } from '../../lib/api.ts';
import { downloadText } from '../../lib/export.ts';
import { fmtGrouped, groupDigits } from '../../lib/format.ts';
import { aiModel, canRerun, MAX_LISTED_RUNS, type RunListRow, runListRows } from '../../lib/report-view.ts';
import { routeName } from '../../lib/route-names.ts';
import { compareHref, runHref } from '../../router.ts';
import { CompareView, type CompareViewError } from '../compare/CompareView.tsx';
import { togglePickedRun } from '../compare/runs-table-view.ts';
import { useRunComparison } from '../compare/useRunComparison.ts';
import { plainReason } from './report-tabs.ts';
import { TelemetryPanel } from '../studio/TelemetryFrame.tsx';
import { TurnstileBox, useTurnstile } from '../Turnstile.tsx';
import { AlertRegion, Busy, StatusBadge, TableWrap } from '../ui.tsx';

/** What decides a verdict comes first, so it is on screen before the table scrolls sideways on a phone. */
export const METRIC_HEADS = ['Response time (ms)', 'Error rate', 'p50 (ms)', 'p99 (ms)', 'Requests', 'Requests/s', 'HTTP 429'] as const;

/** Explains the time columns of `METRIC_HEADS` once, above the table. */
export function MetricHeadsNote() {
  return (
    <p className="m-0 max-w-[64ch] text-xs leading-relaxed text-muted-foreground">
      Response time is the time 95% of requests stayed under; p50 is the median and p99 is the time 99% stayed under.
    </p>
  );
}

function MetricCells({ m }: { m: MetricsView }) {
  const d = m.display;
  return (
    <>
      {[d.p95, d.errorRatePct, d.p50, d.p99, d.requests, d.rps, d.http429].map((v, i) => (
        <td key={i} className="num font-mono tabular-nums">
          {groupDigits(v)}
        </td>
      ))}
    </>
  );
}

function verdictBadge(s: StageView) {
  if (s.status === 'error') return <Badge variant="destructive">error</Badge>;
  if (s.verdict === 'pass') return <Badge variant="ok">pass</Badge>;
  if (s.verdict === 'fail') return <Badge variant="destructive">fail</Badge>;
  return <Badge variant="outline">no metrics</Badge>;
}

export const ReportStages = memo(function ReportStages({ report, routes = [] }: { report: CapacityReport; routes?: readonly { id: string; path: string }[] }) {
  const withRoutes = report.stages.filter((s) => s.routes.length > 0);
  return (
    <TelemetryPanel ticks="bar" aria-labelledby="report-stages-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="report-stages-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
          Stages
        </h2>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {report.stages.length} {report.stages.length === 1 ? 'stage' : 'stages'}
        </span>
      </div>
      <MetricHeadsNote />
      <TableWrap label="Stages">
        <table className="data-table w-full min-w-[860px] table-fixed print:min-w-0 print:table-auto">
          <caption className="sr-only">Stages</caption>
          <colgroup>
            <col className="w-14" />
            <col className="w-16" />
            <col className="w-24" />
            {METRIC_HEADS.map((h) => (
              <col key={h} />
            ))}
            <col className="w-24" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Stage</th>
              <th scope="col" className="num">
                Users
              </th>
              <th scope="col">Verdict</th>
              {METRIC_HEADS.map((h) => (
                <th key={h} scope="col" className="num whitespace-normal">
                  {h}
                </th>
              ))}
              <th scope="col" className="num">
                Duration
              </th>
            </tr>
          </thead>
          <tbody>
            {report.stages.map((s) => (
              <tr key={s.index}>
                <th scope="row" className="idx font-mono tabular-nums">
                  {s.displayIndex}
                </th>
                <td className="num font-mono tabular-nums">{fmtGrouped(s.vus)}</td>
                <td>{verdictBadge(s)}</td>
                {s.overall !== null ? (
                  <MetricCells m={s.overall} />
                ) : (
                  <td colSpan={7} className="text-muted-foreground">
                    {s.status === 'error'
                      ? `Stage failed${s.errorReason !== null ? `: ${plainReason(s.errorReason)}` : '.'}`
                      : 'This stage has no metrics.'}
                  </td>
                )}
                <td className="num font-mono tabular-nums">{s.durationSec} s</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>

      {withRoutes.length > 0 ? (
        <details className="group grid gap-3 pt-1">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-1 focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="m-0 font-sans text-sm font-medium text-foreground">Routes per stage</h3>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">{withRoutes.length} stages</span>
            </div>
            <ChevronDownIcon
              className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </summary>
          <div className="flex flex-col gap-5">
            {withRoutes.map((s) => (
              <RouteTable key={s.index} stage={s} routes={routes} />
            ))}
          </div>
        </details>
      ) : null}
    </TelemetryPanel>
  );
});

function RouteTable({ stage, routes }: { stage: StageView; routes: readonly { id: string; path: string }[] }) {
  return (
    <TableWrap label={`Stage ${stage.displayIndex} routes`}>
      <table className="data-table w-full min-w-[860px] table-fixed print:min-w-0 print:table-auto">
        <colgroup>
          <col className="w-[132px]" />
          <col className="w-24" />
          {METRIC_HEADS.map((h) => (
            <col key={h} />
          ))}
        </colgroup>
        <caption className="pt-2 text-left text-sm font-medium text-foreground">
          Stage {stage.displayIndex} routes ({fmtGrouped(stage.vus)} users)
        </caption>
        <thead>
          <tr>
            <th scope="col">Route</th>
            <th scope="col">Limits</th>
            {METRIC_HEADS.map((h) => (
              <th key={h} scope="col" className="num whitespace-normal">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stage.routes.map((r: RouteRowView) => (
            <tr key={r.route}>
              <th scope="row" className="wrap-anywhere">
                {routeName(r.route, routes)}
              </th>
              <td>
                {r.exceedsThresholds ? (
                  <Badge variant="warn">over</Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">within</span>
                )}
              </td>
              <MetricCells m={r} />
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

export const AiSection = memo(function AiSection({ report }: { report: CapacityReport }) {
  const m = aiModel(report);
  return (
    <TelemetryPanel aria-labelledby="report-ai-heading">
      <div className="flex flex-col gap-1.5">
        <h2 id="report-ai-heading" className="m-0 flex items-center gap-2 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
          <span>What the AI makes of it</span>
          <Badge variant="secondary">AI</Badge>
        </h2>
        <p className="m-0 max-w-[72ch] text-sm text-muted-foreground">
          An AI model wrote this from the measured numbers. The headline values and tables never come from the AI.
        </p>
      </div>

      {m.withheld ? (
        <div className="flex max-w-[78ch] flex-col gap-1 rounded-md border border-warn px-4 py-3">
          <p className="m-0 text-sm font-medium text-foreground">The AI explanation was held back</p>
          <p className="m-0 text-sm text-muted-foreground">
            It used a number this run did not measure. The summary below is written by fixed code from the measured values instead, not by the AI.
          </p>
        </div>
      ) : null}
      <div role={m.pending ? undefined : 'status'} className="empty:hidden">
        {m.notes.map((n) => (
          <p key={n} className="m-0 text-sm text-muted-foreground">
            {n}
          </p>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-5 min-[1180px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] min-[1180px]:gap-8">
        {m.explanation !== null ? (
          <div className="flex flex-col gap-1.5">
            <h3 className="m-0 font-sans text-[0.8125rem] font-medium tracking-normal text-muted-foreground">
              {m.withheld ? 'Summary from the measured values' : 'Explanation'}
            </h3>
            <p className="m-0 max-w-[72ch] text-[0.9375rem] leading-relaxed text-foreground">{plainReason(m.explanation)}</p>
          </div>
        ) : null}
        {m.suggestions.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <h3 className="m-0 font-sans text-[0.8125rem] font-medium tracking-normal text-muted-foreground">
              {m.withheld ? 'Suggestions from the AI that passed the check' : 'Suggestions'}
            </h3>
            <ol className="m-0 grid list-decimal gap-2 pl-5 text-[0.9375rem] leading-relaxed text-foreground marker:font-mono marker:text-xs marker:text-muted-foreground">
              {m.suggestions.map((s, i) => (
                <li key={i} className="max-w-[72ch]">
                  {plainReason(s)}
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </TelemetryPanel>
  );
});

/**
 * The two export buttons for the report: the measured CSV file and the browser's
 * print dialog (save as PDF). Print opens every closed disclosure inside `[data-report-root="true"]`
 * and afterprint restores only those that were closed.
 */
const ReportExport = memo(function ReportExport({ report }: { report: CapacityReport }) {
  const { announce } = useApp();

  useEffect(() => {
    let wereClosed: HTMLDetailsElement[] = [];
    const before = (): void => {
      wereClosed = Array.from(document.querySelectorAll<HTMLDetailsElement>('[data-report-root="true"] details:not([open])'));
      for (const d of wereClosed) d.open = true;
    };
    const after = (): void => {
      for (const d of wereClosed) d.open = false;
      wereClosed = [];
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  const downloadCsv = (): void => {
    downloadText(reportCsvFilename(report.runId), reportToCsv(report), 'text/csv;charset=utf-8');
    announce('Report exported.');
  };

  return (
    <div className="flex flex-wrap items-center gap-2.5 print:hidden">
      <Button type="button" variant="outline" onClick={downloadCsv}>
        <DownloadIcon data-icon="inline-start" />
        Download CSV
      </Button>
      <Button type="button" variant="outline" onClick={() => window.print()}>
        <PrinterIcon data-icon="inline-start" />
        Print / save as PDF
      </Button>
    </div>
  );
});

/** What was tested and under which limits, the IDs that identify it, and the exports. */
export const ReportDetails = memo(function ReportDetails({ report }: { report: CapacityReport }) {
  const items: readonly { term: string; value: string; copy?: string }[] = [
    { term: 'Site', value: report.target },
    { term: 'Stop limits', value: `Response time ${fmtGrouped(report.thresholds.p95Ms)} ms, errors ${report.thresholds.errorRatePct}%` },
    { term: 'Sandbox runtime', value: report.runtime },
    { term: 'Run ID', value: report.runId, copy: 'run ID' },
    { term: 'Approved plan hash', value: report.planHash, copy: 'plan hash' },
  ];
  return (
    <TelemetryPanel aria-labelledby="report-details-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="report-details-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
          Report details
        </h2>
        <ReportExport report={report} />
      </div>
      <dl className="m-0 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((it) => (
          <div key={it.term} className={cn('flex min-w-0 flex-col gap-0.5', it.copy === 'plan hash' && 'lg:col-span-2')}>
            <dt className="text-xs text-muted-foreground">{it.term}</dt>
            <dd className="m-0 flex min-w-0 items-center gap-2">
              <span className="min-w-0 font-mono text-xs break-all text-foreground tabular-nums" translate="no">
                {it.value}
              </span>
              {it.copy ? <CopyButton text={it.value} what={it.copy} className="print:hidden" /> : null}
            </dd>
          </div>
        ))}
      </dl>
    </TelemetryPanel>
  );
});

export interface InlineRunComparisonProps {
  a: string;
  b: string;
  loading: boolean;
  error: CompareViewError | null;
  comparison: Comparison | null;
  onRetry: () => void;
  onClose: () => void;
  limits?: { p95Ms: number; errorRatePct: number } | undefined;
}

/** Inline Run Compare view rendered inside `RunsPanel`, reusing `CompareView` with a link to `#/compare/:a/:b`. */
export function InlineRunComparison({
  a,
  b,
  loading,
  error,
  comparison,
  onRetry,
  onClose,
  limits,
}: InlineRunComparisonProps) {
  return (
    <div className="flex flex-col gap-3 pt-1 print:pt-0">
      <Separator className="print:hidden" />
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h3 className="m-0 font-sans text-[0.9375rem] font-medium text-foreground">Run comparison</h3>
          <span className="font-mono text-xs text-muted-foreground" translate="no">
            {a.slice(0, 8)} and {b.slice(0, 8)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            render={<a href={compareHref(a, b)} />}
            nativeButton={false}
            variant="outline"
            size="sm"
            className="border-bar"
          >
            Open full compare view
            <ExternalLinkIcon data-icon="inline-end" />
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            <XIcon data-icon="inline-start" />
            Close comparison
          </Button>
        </div>
      </div>

      <CompareView a={a} b={b} loading={loading} error={error} comparison={comparison} onRetry={onRetry} limits={limits} />
    </div>
  );
}

export type PlanRunsListState =
  | { kind: 'loading' }
  | { kind: 'ready'; rows: RunListRow[] }
  | { kind: 'error'; error: ApiError };

export type PlanRunsListEvent =
  | { type: 'load' }
  | { type: 'succeed'; rows: RunListRow[] }
  | { type: 'fail'; error: ApiError };

export function planRunsListReducer(state: PlanRunsListState, event: PlanRunsListEvent): PlanRunsListState {
  switch (event.type) {
    case 'load':
      return { kind: 'loading' };
    case 'succeed':
      return state.kind === 'loading' ? { kind: 'ready', rows: event.rows } : state;
    case 'fail':
      return state.kind === 'loading' ? { kind: 'error', error: event.error } : state;
  }
}

export type RerunActionState =
  | { kind: 'idle'; error: ApiError | null }
  | { kind: 'confirming' }
  | { kind: 'starting' };

export type RerunActionEvent =
  | { type: 'open_confirm' }
  | { type: 'close_confirm' }
  | { type: 'start' }
  | { type: 'fail'; error: ApiError };

export function rerunActionReducer(state: RerunActionState, event: RerunActionEvent): RerunActionState {
  switch (event.type) {
    case 'open_confirm':
      return state.kind === 'idle' ? { kind: 'confirming' } : state;
    case 'close_confirm':
      return state.kind === 'confirming' ? { kind: 'idle', error: null } : state;
    case 'start':
      return state.kind === 'starting' ? state : { kind: 'starting' };
    case 'fail':
      return state.kind === 'starting' ? { kind: 'idle', error: event.error } : state;
  }
}

/** Re-run the same approved plan, list its runs, and compare two runs inline via `CompareView`. */
export const RunsPanel = memo(function RunsPanel({ report }: { report: CapacityReport }) {
  const { navigate, announce } = useApp();
  const turnstile = useTurnstile();
  const [listState, dispatchList] = useReducer(planRunsListReducer, { kind: 'loading' });
  const [picked, setPicked] = useState<string[]>([]);
  const [comparePair, setComparePair] = useState<{ a: string; b: string } | null>(null);
  const [rerunState, dispatchRerun] = useReducer(rerunActionReducer, { kind: 'idle', error: null });
  const alive = useRef(true);

  const rows = listState.kind === 'ready' ? listState.rows : null;
  const listError = listState.kind === 'error' ? listState.error : null;
  const rerunConfirmOpen = rerunState.kind === 'confirming';
  const rerunBusy = rerunState.kind === 'starting';
  const rerunError = rerunState.kind === 'idle' ? rerunState.error : null;

  const { loading: compareLoading, error: compareError, comparison, retry: retryCompare } = useRunComparison(comparePair);

  useEffect(() => {
    alive.current = true;
    const abort = new AbortController();
    dispatchList({ type: 'load' });
    void (async () => {
      const res = await getRunsForPlan(report.planHash, abort.signal);
      if (!alive.current) return;
      if (res.ok) dispatchList({ type: 'succeed', rows: runListRows(res.data.runs) });
      else dispatchList({ type: 'fail', error: res.error });
    })();
    return () => {
      alive.current = false;
      abort.abort();
    };
  }, [report.planHash]);

  async function rerun() {
    if (rerunBusy) return;
    dispatchRerun({ type: 'start' });
    announce('Starting the run.');
    let result: Awaited<ReturnType<typeof postRun>>;
    try {
      const token = await turnstile.token();
      result = await postRun({ planHash: report.planHash, turnstileToken: token });
    } catch {
      result = { ok: false, error: VERIFICATION_ERROR };
    } finally {
      turnstile.reset();
    }
    if (!alive.current) return;
    if (result.ok) {
      navigate(`/run/${encodeURIComponent(result.data.runId)}`);
      return;
    }
    dispatchRerun({ type: 'fail', error: result.error });
    announce(result.error.message);
  }

  const toggle = (id: string, on: boolean) => setPicked((p) => togglePickedRun(p, id, on));

  const canCompare = picked.length === 2;
  const comparable = rows === null || rows.length > 1;

  const startCompare = () => {
    if (!canCompare) return;
    const next = { a: picked[0]!, b: picked[1]! };
    if (comparePair?.a === next.a && comparePair.b === next.b) {
      retryCompare();
      return;
    }
    setComparePair(next);
  };

  return (
    <TelemetryPanel
      ticks="bar"
      aria-labelledby="report-runs-heading"
      className={cn(
        comparePair === null ? 'print:hidden' : 'print:border-0 print:bg-transparent print:p-0',
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 print:hidden">
        <h2 id="report-runs-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
          Run again and compare
        </h2>
      </div>

      {canRerun(report.headline.status) ? (
        <div className="flex flex-col gap-2.5 print:hidden">
          <p className="m-0 text-sm text-muted-foreground">
            Start a new run of this same approved plan. The plan is not changed.
          </p>
          <TurnstileBox boxRef={turnstile.box} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="secondary" disabled={rerunBusy} onClick={() => dispatchRerun({ type: 'open_confirm' })}>
              <PlayIcon data-icon="inline-start" />
              Run this plan again
            </Button>
            {rerunBusy ? <Busy>Starting the run…</Busy> : null}
          </div>
          <Dialog
            open={rerunConfirmOpen}
            onOpenChange={(open) => dispatchRerun({ type: open ? 'open_confirm' : 'close_confirm' })}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Run this plan again?</DialogTitle>
                <DialogDescription>
                  Run &ldquo;{report.planName}&rdquo; again against{' '}
                  <span className="font-mono text-foreground">{report.target}</span>? This starts a new run of the same
                  approved plan.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button type="button" variant="secondary" />}>Cancel</DialogClose>
                <Button type="button" variant="default" disabled={rerunBusy} onClick={() => void rerun()}>
                  <PlayIcon data-icon="inline-start" />
                  Start new run
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <AlertRegion error={rerunError} />
        </div>
      ) : null}

      <div className="flex flex-col gap-2 print:hidden">
        <h3 className="m-0 font-sans text-[0.8125rem] font-medium text-muted-foreground">Runs of this plan</h3>
        {listError ? (
          <AlertRegion error={listError} />
        ) : rows === null ? (
          <p className="m-0 text-sm text-muted-foreground" role="status">
            Loading runs.
          </p>
        ) : rows.length === 0 ? (
          <p className="m-0 text-sm text-muted-foreground">No runs of this plan were found.</p>
        ) : (
          <TableWrap label="Runs of this plan">
            <table className={cn('data-table data-table--stack w-full min-[861px]:min-w-[680px]', comparable && 'data-table--pick')} role="table">
              <caption className="sr-only">
                Most recent runs of this plan, newest first (up to {MAX_LISTED_RUNS})
              </caption>
              <thead role="rowgroup">
                <tr role="row">
                  {comparable ? (
                    <th scope="col" role="columnheader" className="w-11">
                      <span className="sr-only">Select</span>
                    </th>
                  ) : null}
                  <th scope="col" role="columnheader">Started (UTC)</th>
                  <th scope="col" role="columnheader">Run ID</th>
                  <th scope="col" role="columnheader">Status</th>
                  <th scope="col" role="columnheader" className="num">
                    Safe capacity (users)
                  </th>
                  <th scope="col" role="columnheader" className="num">
                    Breaking point (users)
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {rows.map((r) => {
                  const on = picked.includes(r.runId);
                  return (
                    <tr key={r.runId} role="row" className={cn(on && 'bg-surface-2')}>
                      {comparable ? (
                        <td role="cell" className="align-middle">
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={picked.length >= 2 && !on}
                            aria-label={`Select run ${r.runId.slice(0, 8)}, started ${r.started}`}
                            onChange={(e) => toggle(r.runId, e.target.checked)}
                            className="size-6 cursor-pointer rounded-sm align-middle accent-[var(--accent-text)] focus-visible:outline-[3px] focus-visible:outline-offset-[2px] focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45 min-[861px]:size-[18px]"
                          />
                        </td>
                      ) : null}
                      <th scope="row" role="rowheader" className="font-normal">
                        <a href={runHref(r.runId)} className="font-mono text-xs text-foreground tabular-nums underline decoration-bar underline-offset-4 hover:text-accent-text hover:decoration-accent-text">
                          {r.started}
                        </a>
                        {r.runId === report.runId ? <span className="text-xs text-muted-foreground"> this run</span> : null}
                      </th>
                      <td role="cell" data-label="Run ID" className="font-mono text-xs text-muted-foreground tabular-nums" title={r.runId}>
                        {r.runId.slice(0, 8)}
                      </td>
                      <td role="cell" data-label="Status">
                        <StatusBadge status={r.status} />
                      </td>
                      <td role="cell" data-label="Safe capacity (users)" className="num font-mono tabular-nums">{r.safeCapacity}</td>
                      <td role="cell" data-label="Breaking point (users)" className="num font-mono tabular-nums">{r.breakingPoint}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>

      {rows !== null && !comparable ? (
        <p className="m-0 text-sm text-muted-foreground print:hidden">
          Run the plan again to get a second run to compare this one with.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <Button type="button" variant="secondary" disabled={!canCompare} onClick={startCompare}>
            <GitCompareIcon data-icon="inline-start" />
            Compare selected runs
          </Button>
          {picked.length > 0 ? (
            <Button type="button" variant="outline" className="border-bar" onClick={() => setPicked([])}>
              Clear selection
            </Button>
          ) : null}
          {!canCompare ? (
            <span className="text-xs text-muted-foreground">
              {picked.length === 1 ? 'Select one more run.' : 'Select two runs to compare them side by side.'}
            </span>
          ) : null}
        </div>
      )}

      {comparePair !== null ? (
        <InlineRunComparison
          a={comparePair.a}
          b={comparePair.b}
          loading={compareLoading}
          error={compareError}
          comparison={comparison}
          onRetry={retryCompare}
          onClose={() => setComparePair(null)}
          limits={report.thresholds}
        />
      ) : null}
    </TelemetryPanel>
  );
});
