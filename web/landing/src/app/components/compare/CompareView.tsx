import { memo } from 'react';
import { AlertTriangleIcon, ChevronDownIcon, RotateCcwIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { type Comparison, NO_READING, NOT_AVAILABLE, NOT_RUN, type RoutePath, type StageComparison } from '../../../../../../src/report/compare.ts';
import type { ApiError } from '../../lib/api.ts';
import { comparisonDeck, compareVerdict, headlineCompareRows, stageCompareRows } from '../../lib/compare-view.ts';
import { fmtGrouped, fmtUtc, groupDigits } from '../../lib/format.ts';
import { runHref } from '../../router.ts';
import { LoadDeckPanel } from '../deck/LoadDeck.tsx';
import { plainReason } from '../run/report-tabs.ts';
import { TelemetryPanel } from '../studio/TelemetryFrame.tsx';
import { ApiErrorText, DASH, TableWrap } from '../ui.tsx';

export type CompareViewError = ApiError | 'unreadable';

export interface CompareViewProps {
  a: string;
  b: string;
  loading: boolean;
  error: CompareViewError | null;
  comparison: Comparison | null;
  onRetry?: (() => void) | undefined;
  /** Stop limits of the shared plan, when the caller has them; the comparison itself does not carry them. */
  limits?: { p95Ms: number; errorRatePct: number } | undefined;
  className?: string | undefined;
}

const UNREADABLE_ERROR: ApiError = {
  code: 'internal',
  message: 'The comparison could not be read. Please try again.',
};

function isMutedCompareValue(text: string | null): boolean {
  return text === NOT_RUN || text === NO_READING || text === NOT_AVAILABLE || text === 'none' || text === 'not reached';
}

function CompareNavigationLinks({ a, b }: { a: string; b: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button render={<a href={runHref(a)} />} nativeButton={false} variant="secondary">
        Open run <span className="font-mono tabular-nums" title={a} translate="no">{a.slice(0, 8)}</span>
      </Button>
      <Button render={<a href={runHref(b)} />} nativeButton={false} variant="secondary">
        Open run <span className="font-mono tabular-nums" title={b} translate="no">{b.slice(0, 8)}</span>
      </Button>
      <Button render={<a href="#/runs" />} nativeButton={false} variant="outline" className="border-bar">
        Back to Runs Table
      </Button>
    </div>
  );
}

/**
 * Reusable Run Compare presentation (`#/compare/:a/:b` and Capacity Report).
 * Handles loading, API/unreadable errors, `different_plan` notices, and full side-by-side tables.
 */
export const CompareView = memo(function CompareView({
  a,
  b,
  loading,
  error,
  comparison,
  onRetry,
  limits,
  className,
}: CompareViewProps) {
  if (loading) {
    return (
      <div
        className={cn('flex flex-col gap-4', className)}
        role="status"
        aria-busy="true"
        aria-label={`Loading comparison for runs ${a} and ${b}`}
      >
        <p className="m-0 text-sm text-muted-foreground">
          Comparing runs <span className="font-mono text-xs text-foreground">{a}</span> and{' '}
          <span className="font-mono text-xs text-foreground">{b}</span>…
        </p>
        <div className="grid grid-cols-1 gap-3 min-[861px]:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="flex animate-pulse flex-col gap-3 rounded-md border border-border bg-surface p-5 motion-reduce:animate-none"
            >
              <div className="h-3.5 w-32 rounded-sm bg-surface-2" />
              <div className="h-4 w-56 rounded-sm bg-surface-2" />
              <div className="h-3 w-40 rounded-sm bg-surface-2" />
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="h-12 rounded-sm bg-surface-2" />
                <div className="h-12 rounded-sm bg-surface-2" />
                <div className="h-12 rounded-sm bg-surface-2" />
              </div>
            </div>
          ))}
        </div>
        <div className="flex animate-pulse flex-col gap-3 rounded-md border border-border bg-surface p-5 motion-reduce:animate-none">
          <div className="h-4 w-44 rounded-sm bg-surface-2" />
          <div className="h-28 w-full rounded-sm bg-surface-2" />
        </div>
      </div>
    );
  }

  if (error !== null) {
    const resolvedError = error === 'unreadable' ? UNREADABLE_ERROR : error;
    return (
      <TelemetryPanel tone="bad" ticks="bad" role="alert" className={cn('gap-4', className)}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="destructive">Comparison unavailable</Badge>
        </div>
        <ApiErrorText error={resolvedError} />
        <div className="flex flex-wrap items-center gap-2.5">
          {onRetry ? (
            <Button type="button" variant="secondary" onClick={onRetry}>
              <RotateCcwIcon data-icon="inline-start" />
              Try again
            </Button>
          ) : null}
          <CompareNavigationLinks a={a} b={b} />
        </div>
      </TelemetryPanel>
    );
  }

  if (comparison === null) {
    return (
      <TelemetryPanel ticks="bar" className={cn('gap-4', className)}>
        <p className="m-0 text-sm text-muted-foreground">No comparison data is available for these runs.</p>
        <div className="flex flex-wrap items-center gap-2.5">
          {onRetry ? (
            <Button type="button" variant="secondary" onClick={onRetry}>
              <RotateCcwIcon data-icon="inline-start" />
              Try again
            </Button>
          ) : null}
          <CompareNavigationLinks a={a} b={b} />
        </div>
      </TelemetryPanel>
    );
  }

  if (comparison.kind === 'different_plan') {
    return (
      <TelemetryPanel
        ticks="bar"
        role="status"
        aria-labelledby="compare-different-plan-heading"
        className={cn('gap-4 border-warn', className)}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangleIcon className="size-4 shrink-0 text-warn" aria-hidden="true" />
            <h2 id="compare-different-plan-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
              These runs cannot be compared
            </h2>
          </div>
          <Badge variant="warn">Different plans</Badge>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="m-0 max-w-[72ch] text-sm text-foreground">{plainReason(comparison.message)}</p>
          <p className="m-0 max-w-[72ch] text-sm text-muted-foreground">
            Metrics and stage breakdowns cannot be compared side by side unless both runs used the same approved plan.
          </p>
        </div>
        <CompareNavigationLinks a={a} b={b} />
      </TelemetryPanel>
    );
  }

  const deck = comparisonDeck(comparison);
  const runs = [
    { role: 'Baseline (earlier run)', run: comparison.baseline },
    { role: 'Later run', run: comparison.later },
  ];

  return (
    <div className={cn('compare flex flex-col gap-4', className)}>
      <p className="m-0 max-w-[72ch] text-[1.0625rem] leading-normal text-pretty text-foreground min-[861px]:text-[1.1875rem]">
        {compareVerdict(comparison)}
      </p>

      <TelemetryPanel aria-labelledby="compare-headline-heading">
        <h2 id="compare-headline-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
          Headline comparison
        </h2>
        <TableWrap label="Headline comparison">
          <table className="data-table w-full">
            <caption className="sr-only">Headline values of both capacity reports</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Value</span>
                </th>
                {runs.map(({ role, run }) => (
                  <th key={role} scope="col" className="num max-sm:whitespace-normal">
                    <span className="flex flex-col items-end gap-0.5">
                      <span className="text-foreground">{role}</span>
                      <a
                        href={runHref(run.runId)}
                        title={run.runId}
                        className="font-mono text-xs font-normal text-muted-foreground tabular-nums underline decoration-bar underline-offset-4 hover:text-accent-text hover:decoration-accent-text"
                      >
                        {fmtUtc(run.startedAt)}
                      </a>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {headlineCompareRows(comparison).map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  {[r.baseline, r.later].map((value, i) => (
                    <td
                      key={i}
                      className={cn('num font-mono text-sm tabular-nums', isMutedCompareValue(value) ? 'text-muted-foreground' : 'text-foreground')}
                    >
                      {groupDigits(value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </TelemetryPanel>

      {comparison.stages.length === 0 ? (
        <TelemetryPanel>
          <p className="m-0 text-sm text-muted-foreground">Neither run has stage metrics to compare.</p>
        </TelemetryPanel>
      ) : (
        <>
          <LoadDeckPanel
            heading="Same load, both runs"
            headingId="compare-deck-heading"
            title="Users and response time by stage, later run against the baseline"
            note={
              <>
                The solid deck is the later run and the dashed one the baseline. The deck that sinks less answered faster under the
                same users.
              </>
            }
            stages={deck.stages}
            ghostP95={deck.ghostP95}
            limits={limits ?? null}
          >
            <TableWrap label="Response time by stage">
              <table className="data-table w-full min-w-[430px] [&_thead_th]:whitespace-normal">
                <caption className="sr-only">Overall response time and error rate by stage in both runs</caption>
                <thead>
                  <tr>
                    <th scope="col">Stage</th>
                    <th scope="col" className="num">Response time before (ms)</th>
                    <th scope="col" className="num">Response time later (ms)</th>
                    <th scope="col" className="num">Change</th>
                    <th scope="col" className="num">Error rate before</th>
                    <th scope="col" className="num">Error rate later</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.stages.map((st) => (
                    <tr key={st.index}>
                      <th scope="row" className="font-mono font-normal whitespace-nowrap tabular-nums">
                        {st.displayIndex} <span className="text-muted-foreground">· {fmtGrouped(st.vus)} users</span>
                      </th>
                      {[
                        st.overall.p95Ms.baseline,
                        st.overall.p95Ms.later,
                        st.overall.p95Ms.percentChange,
                        st.overall.errorRatePct.baseline,
                        st.overall.errorRatePct.later,
                      ].map((value, i) => (
                        <td key={i} className={cn('num font-mono tabular-nums', isMutedCompareValue(value) ? 'text-muted-foreground' : 'text-foreground')}>
                          {value === null ? DASH : groupDigits(value)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            <p className="m-0 max-w-[72ch] text-xs text-muted-foreground">
              Response time is the time 95% of requests stayed under, so lower is better. Two runs of the same plan always differ a little, so run it again before trusting a small change.
            </p>
          </LoadDeckPanel>

          <TelemetryPanel aria-labelledby="compare-detail-heading" className="gap-1">
            <h2 id="compare-detail-heading" className="m-0 mb-1.5 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
              Every metric, by route
            </h2>
            {comparison.stages.map((st) => (
              <StageDetail key={st.index} stage={st} routes={comparison.routes} />
            ))}
          </TelemetryPanel>
        </>
      )}
    </div>
  );
});

function StageDetail({ stage, routes }: { stage: StageComparison; routes: readonly RoutePath[] }) {
  return (
    <details className="group border-t border-border first-of-type:border-t-0">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3 focus-visible:outline-[3px] focus-visible:outline-offset-[2px] focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-sm font-medium text-foreground">Stage {stage.displayIndex}</span>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {fmtGrouped(stage.vus)} users, {stage.routes.length} {stage.routes.length === 1 ? 'route' : 'routes'}
          </span>
        </span>
        <ChevronDownIcon
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </summary>
      <div className="pb-4">
        <TableWrap label={`Stage ${stage.displayIndex} comparison`}>
          <table className="data-table w-full min-w-[640px]">
            <caption className="sr-only">
              Stage {stage.displayIndex} ({fmtGrouped(stage.vus)} users)
            </caption>
            <thead>
              <tr>
                <th scope="col">Scope</th>
                <th scope="col">Metric</th>
                <th scope="col" className="num">Baseline</th>
                <th scope="col" className="num">Later</th>
                <th scope="col" className="num">Difference</th>
                <th scope="col" className="num">Change</th>
              </tr>
            </thead>
            <tbody>
              {stageCompareRows(stage, routes).map((row, i) => (
                <tr key={`${row.scope}-${row.metric}-${i}`}>
                  <th scope="row" className={cn('text-xs text-foreground', row.scope === 'Overall' ? 'font-medium' : 'font-normal')}>
                    {row.scope}
                  </th>
                  <td>{row.metric}</td>
                  {[row.value.baseline, row.value.later, row.value.difference, row.value.percentChange].map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={cn('num font-mono tabular-nums', isMutedCompareValue(cell) ? 'text-muted-foreground' : 'text-foreground')}
                    >
                      {cell === null ? '' : groupDigits(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </div>
    </details>
  );
}
