/**
 * Runs Table (`#/runs`): signed-in account runs (up to 50) when available; otherwise browser-local runs (up to 10).
 * Filterable by kind, status, and search query, with two-row selection for Run Compare.
 */
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { getRouteApi } from '@tanstack/react-router';
import { GitCompareIcon, RotateCcwIcon, SearchIcon, XIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  canComparePickedRuns,
  compareSelectionHint,
  filterRunsRows,
  formatCapacityCell,
  getPickedComparePair,
  KIND_FILTER_OPTIONS,
  prunePickedRuns,
  rowHasReport,
  STATUS_FILTER_OPTIONS,
  togglePickedRun,
} from '../components/compare/runs-table-view.ts';
import { CapacityGauge, gaugeScale } from '../components/compare/CapacityGauge.tsx';
import { EmptyDeck } from '../components/deck/DeckSketch.tsx';
import { StageBand, TelemetryPanel } from '../components/studio/TelemetryFrame.tsx';
import { StatusBadge, TableWrap } from '../components/ui.tsx';
import { useApp } from '../context.tsx';
import { useRecentRunsData } from '../hooks/useRecentRunsData.ts';
import { fmtGrouped } from '../lib/format.ts';
import { compareHref, DEFAULT_RUNS_SEARCH, probeHref, runHref, type RunsSearch } from '../router.ts';

const runsRouteApi = getRouteApi('/runs');

function isoOrUndefined(ms: number): string | undefined {
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/** A labelled row of choices where one is always on. */
function FilterGroup<T extends string>({
  label,
  name,
  options,
  value,
  onChange,
}: {
  label: string;
  name: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={name}>
      <span className="mr-1 text-xs text-muted-foreground max-sm:w-full" aria-hidden="true">
        {label}
      </span>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            'min-h-8 cursor-pointer rounded-sm border px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-[3px] focus-visible:outline-offset-[2px] focus-visible:outline-ring motion-reduce:transition-none max-[860px]:min-h-10 max-[860px]:px-3',
            value === opt.value
              ? 'border-foreground bg-foreground text-background'
              : 'border-bar bg-background text-foreground hover:border-bar-hover',
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function RecentRunsPage() {
  const { config, me, navigate } = useApp();
  const searchInputId = useId();
  const { rows, source, loading, error, hasBrowserFallback, retry, showBrowserFallback } = useRecentRunsData(me);

  // Filters live in the URL (`?type=&status=&q=`) so back, reload and shared links keep them.
  const search = runsRouteApi.useSearch();
  const navigateRuns = runsRouteApi.useNavigate();
  const kindFilter = search.type;
  const statusFilter = search.status;
  const updateSearch = useCallback(
    (patch: Partial<RunsSearch>) => {
      void navigateRuns({ search: (prev) => ({ ...prev, ...patch }), replace: true });
    },
    [navigateRuns],
  );
  // The box keeps its own state so typing never waits on the router; URL changes made elsewhere
  // (back, forward, a pasted link) flow back in.
  const [searchQuery, setSearchQueryState] = useState(search.q);
  const lastWrittenQuery = useRef(search.q);
  useEffect(() => {
    if (search.q === lastWrittenQuery.current) return;
    lastWrittenQuery.current = search.q;
    setSearchQueryState(search.q);
  }, [search.q]);
  const setSearchQuery = useCallback(
    (q: string) => {
      setSearchQueryState(q);
      lastWrittenQuery.current = q;
      updateSearch({ q });
    },
    [updateSearch],
  );
  const setKindFilter = (type: RunsSearch['type']) => updateSearch({ type });
  const setStatusFilter = (status: RunsSearch['status']) => updateSearch({ status });
  const deferredQuery = useDeferredValue(searchQuery);
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    if (loading || error !== null) return;
    setPicked((prev) => {
      const next = prunePickedRuns(rows, prev);
      return next.length === prev.length && next.every((id, i) => id === prev[i]) ? prev : next;
    });
  }, [rows, loading, error]);

  const visibleRows = useMemo(
    () =>
      filterRunsRows(rows, {
        kind: kindFilter,
        status: statusFilter,
        query: deferredQuery,
      }),
    [rows, kindFilter, statusFilter, deferredQuery],
  );

  const hasActiveFilters = kindFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim() !== '';

  const clearFilters = useCallback(() => {
    setSearchQueryState('');
    lastWrittenQuery.current = '';
    updateSearch(DEFAULT_RUNS_SEARCH);
  }, [updateSearch]);

  const onToggleRow = useCallback((runId: string, on: boolean) => {
    setPicked((prev) => togglePickedRun(prev, runId, on));
  }, []);

  const gaugeMax = useMemo(() => gaugeScale(rows), [rows]);
  // The table shows its selection column and tray for the rows in view; an active selection keeps the tray.
  const visibleComparable = useMemo(() => visibleRows.filter((r) => rowHasReport(r)).length > 1, [visibleRows]);
  const canCompare = useMemo(() => canComparePickedRuns(rows, picked), [rows, picked]);
  const comparePair = useMemo(() => getPickedComparePair(rows, picked), [rows, picked]);
  const selectionHint = useMemo(() => compareSelectionHint(rows, picked), [rows, picked]);

  const onCompare = useCallback(() => {
    if (!comparePair) return;
    navigate(compareHref(comparePair.a, comparePair.b).replace(/^#/, ''));
  }, [comparePair, navigate]);

  return (
    <div className="mx-auto grid w-full max-w-[1440px] grid-cols-[minmax(0,1fr)] gap-5">
      <header className="grid gap-1.5">
        <StageBand />
        <h1 className="m-0 font-display text-[2.25rem] leading-[1.08] font-semibold tracking-[-0.034em] text-balance text-foreground max-[860px]:text-[1.75rem]">
          Runs Table
        </h1>
        <p className="m-0 max-w-[72ch] text-sm text-muted-foreground">
          {source === 'account' ? (
            'The latest 50 runs of your account. Reports of your own site are visible only to you.'
          ) : (
            <>
              The last 10 runs you started or opened in this browser.{' '}
              {me === null ? (
                <a href="#/sign-in" className="text-foreground underline underline-offset-4 hover:text-accent-text">
                  Sign in
                </a>
              ) : null}
              {me === null ? ' to keep up to 50 across devices.' : null}
            </>
          )}
        </p>
      </header>

      {loading ? (
        <TelemetryPanel ticks="bar" role="status" aria-busy="true" aria-label="Loading runs">
          <p className="m-0 text-sm text-muted-foreground">Loading your account runs…</p>
          <div className="flex animate-pulse flex-col gap-2.5 motion-reduce:animate-none">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-10 w-full rounded-sm bg-surface-2" />
            ))}
          </div>
        </TelemetryPanel>
      ) : error !== null ? (
        <TelemetryPanel tone="bad" ticks="bad" role="alert" className="gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="destructive">Could not load runs</Badge>
          </div>
          <p className="m-0 text-sm text-foreground">{error}</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="button" variant="secondary" onClick={retry}>
              <RotateCcwIcon data-icon="inline-start" />
              Try again
            </Button>
            {hasBrowserFallback ? (
              <Button
                type="button"
                variant="outline"
                className="border-bar"
                onClick={showBrowserFallback}
              >
                Show browser recent runs
              </Button>
            ) : null}
          </div>
        </TelemetryPanel>
      ) : rows.length === 0 ? (
        <TelemetryPanel aria-labelledby="no-runs-heading" className="items-start gap-5 min-[861px]:p-10">
          <EmptyDeck />
          <div className="flex flex-col gap-1.5">
            <h2 id="no-runs-heading" className="m-0 font-display text-[1.5rem] leading-[1.1] font-semibold tracking-[-0.03em] text-foreground">
              Nothing has been loaded yet
            </h2>
            <p className="m-0 max-w-[60ch] text-sm text-muted-foreground">
              {source === 'account'
                ? 'Describe the traffic you expect, approve the plan, and the run appears here with its safe capacity.'
                : 'Every run you start or open appears here with its safe capacity, so you can get back to it and compare.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button render={<a href="#/" />} nativeButton={false}>
              Start a new test
            </Button>
            {config.sampleRunId ? (
              <Button render={<a href={runHref(config.sampleRunId)} />} nativeButton={false} variant="secondary">
                View sample report
              </Button>
            ) : null}
            <Button
              render={<a href="#/probe" />}
              nativeButton={false}
              variant="outline"
              className="border-bar"
            >
              Run the containment probe
            </Button>
          </div>
        </TelemetryPanel>
      ) : (
        <>
          <TelemetryPanel aria-label="Runs" className="gap-5">
            {rows.length > 1 || hasActiveFilters ? (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex w-full max-w-md items-center">
                    <label htmlFor={searchInputId} className="sr-only">
                      Search runs by name or ID
                    </label>
                    <SearchIcon className="pointer-events-none absolute left-3 size-4 text-muted-foreground" aria-hidden="true" />
                    <input
                      id={searchInputId}
                      name="q"
                      type="text"
                      inputMode="search"
                      autoComplete="off"
                      spellCheck={false}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by plan name or run ID…"
                      className="h-10 w-full rounded-md border border-bar bg-background pr-10 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-[2px] focus-visible:outline-offset-[1px] focus-visible:outline-ring"
                    />
                    {searchQuery !== '' ? (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-1.5 grid size-7 cursor-pointer place-items-center rounded-sm text-muted-foreground hover:bg-surface-2 hover:text-foreground focus-visible:outline-[3px] focus-visible:outline-offset-[2px] focus-visible:outline-ring"
                      >
                        <XIcon className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-xs text-muted-foreground tabular-nums" role="status">
                      {visibleRows.length} of {rows.length} {rows.length === 1 ? 'run' : 'runs'}
                    </span>
                    {hasActiveFilters ? (
                      <Button type="button" variant="outline" size="sm" className="border-bar" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
                  <FilterGroup label="Type" name="Filter runs by kind" options={KIND_FILTER_OPTIONS} value={kindFilter} onChange={setKindFilter} />
                  <FilterGroup label="Status" name="Filter runs by status" options={STATUS_FILTER_OPTIONS} value={statusFilter} onChange={setStatusFilter} />
                </div>
              </div>
            ) : null}

            {visibleRows.length === 0 ? (
              <div className="flex flex-col items-start gap-3 border-t border-border pt-5">
                <p className="m-0 text-sm text-foreground">No runs match your current filters.</p>
                <Button type="button" variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              </div>
            ) : (
              <>
                <TableWrap label="Runs">
                  <table className={cn('data-table data-table--stack w-full min-[861px]:min-w-[780px]', visibleComparable && 'data-table--pick')} role="table">
                    <caption className="sr-only">{source === 'account' ? 'Account runs' : 'Browser recent runs'}</caption>
                    <thead role="rowgroup">
                      <tr role="row">
                        {visibleComparable ? (
                          <th scope="col" role="columnheader" className="w-11">
                            <span className="sr-only">Select</span>
                          </th>
                        ) : null}
                        <th scope="col" role="columnheader">Run</th>
                        <th scope="col" role="columnheader" className="w-[120px]">Status</th>
                        <th scope="col" role="columnheader" className="w-[30%]">Safe capacity (users)</th>
                        <th scope="col" role="columnheader" className="num w-[130px]">Breaking point</th>
                        <th scope="col" role="columnheader" className="num w-[150px]">Started (UTC)</th>
                      </tr>
                    </thead>
                    <tbody role="rowgroup">
                      {visibleRows.map((row) => {
                        const selected = picked.includes(row.runId);
                        const href = row.kind === 'probe' ? probeHref(row.runId) : runHref(row.runId);
                        return (
                          <tr key={row.runId} role="row" className={cn(selected && 'bg-surface-2')}>
                            {visibleComparable ? (
                              <td role="cell">
                                {/* Only runs with a report can be compared, so only they can be picked. */}
                                {rowHasReport(row) ? (
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    disabled={picked.length >= 2 && !selected}
                                    aria-label={`Select ${row.title}, started ${row.startedUtcLabel}`}
                                    onChange={(e) => onToggleRow(row.runId, e.target.checked)}
                                    className="size-6 cursor-pointer rounded-sm accent-[var(--accent-text)] focus-visible:outline-[3px] focus-visible:outline-offset-[2px] focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45 min-[861px]:size-[18px]"
                                  />
                                ) : null}
                              </td>
                            ) : null}
                            <th scope="row" role="rowheader">
                              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <a
                                  href={href}
                                  className="min-w-0 font-medium wrap-anywhere text-foreground underline decoration-bar underline-offset-4 hover:text-accent-text hover:decoration-accent-text"
                                >
                                  {row.title}
                                </a>
                                <span className="font-mono text-xs font-normal text-muted-foreground tabular-nums" title={row.runId} translate="no">
                                  {row.runId.slice(0, 8)}
                                </span>
                              </span>
                            </th>
                            <td role="cell" data-label="Status">
                              {row.status === 'checking' ? (
                                <Badge variant="outline">checking</Badge>
                              ) : row.status === 'unknown' ? (
                                <Badge variant="outline">status unknown</Badge>
                              ) : (
                                <StatusBadge status={row.status} />
                              )}
                            </td>
                            <td role="cell" data-label="Safe capacity (users)" data-wide={row.kind === 'probe' ? undefined : true}>
                              {row.kind === 'probe' ? (
                                <span className="text-xs text-muted-foreground">sends no load</span>
                              ) : (
                                <span className="grid w-full grid-cols-[5ch_minmax(0,1fr)] items-center gap-3">
                                  <span className="text-right font-mono text-xs text-foreground tabular-nums max-[860px]:text-left">
                                    {formatCapacityCell('safeCapacity', row.safeCapacity, row.hasReport)}
                                  </span>
                                  <CapacityGauge safe={row.safeCapacity} breaking={row.breakingPoint} max={gaugeMax} />
                                </span>
                              )}
                            </td>
                            <td
                              role="cell"
                              data-label="Breaking point (users)"
                              className={cn('num font-mono text-xs tabular-nums', row.breakingPoint === null ? 'text-muted-foreground' : 'text-foreground')}
                            >
                              {formatCapacityCell('breakingPoint', row.breakingPoint, row.hasReport)}
                            </td>
                            <td role="cell" data-label="Started (UTC)" className="num font-mono text-xs text-muted-foreground tabular-nums">
                              <time dateTime={isoOrUndefined(row.startedAt)} title={row.startedUtc}>
                                {row.startedUtcLabel}
                              </time>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableWrap>
                {visibleRows.some((r) => rowHasReport(r)) ? (
                  <p className="m-0 text-xs text-muted-foreground">
                    Bars share one scale, 0 to <span className="font-mono tabular-nums">{fmtGrouped(gaugeMax)}</span> users. A red mark is the
                    breaking point.
                  </p>
                ) : null}
              </>
            )}
          </TelemetryPanel>

          {visibleComparable || picked.length > 0 ? (
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-md border border-bar bg-surface px-4 py-3 data-[active=true]:sticky data-[active=true]:bottom-3 data-[active=true]:z-20 sm:px-6"
              data-active={picked.length > 0}
              role="region"
              aria-label="Run Compare selection"
            >
              <Button type="button" variant={canCompare ? 'default' : 'secondary'} disabled={!canCompare} onClick={onCompare}>
                <GitCompareIcon data-icon="inline-start" />
                Compare selected runs
              </Button>
              {picked.length > 0 ? (
                <Button type="button" variant="outline" className="border-bar" onClick={() => setPicked([])}>
                  Clear selection
                </Button>
              ) : null}
              <p className="m-0 text-xs text-muted-foreground" aria-live="polite">
                {selectionHint}
              </p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
