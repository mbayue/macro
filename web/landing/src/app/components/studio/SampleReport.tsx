/**
 * What a finished test looks like, shown with a real public demo run before anything is drafted: its verdict
 * and its Load Deck. The run is fetched once, only when the panel comes on screen; until then, or if it
 * cannot be read, the panel is the link and its description.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowRightIcon } from 'lucide-react';
import type { RunSnapshot } from '../../../../../../src/api-types.ts';
import { Button } from '@/components/ui/button';
import { getRun } from '../../lib/api.ts';
import { deckStagesFromRun } from '../../lib/deck.ts';
import { fmtGrouped } from '../../lib/format.ts';
import type { FeaturedRunItem } from '../../lib/scenario-templates.ts';
import { LoadDeck } from '../deck/LoadDeck.tsx';
import { TelemetryPanel } from './TelemetryFrame.tsx';

/** A finished run never changes, so coming back to the Test Studio does not fetch it again. */
const seen = new Map<string, RunSnapshot>();

function ReportLink({ item, primary }: { item: FeaturedRunItem; primary: boolean }) {
  return (
    <Button render={<a href={`#/run/${item.runId}`} />} nativeButton={false} variant={primary ? 'secondary' : 'outline'} size={primary ? 'default' : 'sm'}>
      {item.label}
      <ArrowRightIcon data-icon="inline-end" />
    </Button>
  );
}

/** One plain sentence from the stored headline, the same facts the report leads with. */
function sampleLine(run: RunSnapshot): string | null {
  const h = run.report?.headline;
  if (!h) return null;
  if (h.safeCapacity === null) return `“${run.plan?.name ?? 'This run'}” found no safe capacity.`;
  const held = `“${run.plan?.name ?? 'This run'}” held ${fmtGrouped(h.safeCapacity)} virtual users`;
  return h.breakingPoint === null
    ? `${held}, the most it tried, without crossing a stop limit.`
    : `${held} and went over a stop limit at ${fmtGrouped(h.breakingPoint)}.`;
}

export function SampleReport({ runs }: { runs: readonly FeaturedRunItem[] }) {
  const first = runs[0];
  const panel = useRef<HTMLElement>(null);
  const runId = first?.runId;
  const [cached, setCached] = useState<RunSnapshot | null>(() => seen.get(runId ?? '') ?? null);
  // Keyed by id: when the featured list changes, the old snapshot is not shown under the new run's links.
  const run = cached !== null && cached.run.id === runId ? cached : null;

  useEffect(() => {
    const el = panel.current;
    if (!el || runId === undefined || typeof IntersectionObserver === 'undefined') return;
    const known = seen.get(runId);
    if (known) {
      setCached(known);
      return;
    }
    const abort = new AbortController();
    const io = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      io.disconnect();
      void getRun(runId, abort.signal).then((res) => {
        if (abort.signal.aborted || !res.ok || res.data.report === null) return;
        seen.set(runId, res.data);
        setCached(res.data);
      });
    });
    io.observe(el);
    return () => {
      io.disconnect();
      abort.abort();
    };
  }, [runId]);

  if (first === undefined) return null;
  const line = run === null ? null : sampleLine(run);

  return (
    <TelemetryPanel ref={panel} aria-labelledby="sample-report-heading">
      <div className="flex flex-col gap-1.5">
        <h2 id="sample-report-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
          {runs.length > 1 ? 'Sample reports' : 'Sample report'}
        </h2>
        <p className="m-0 max-w-[72ch] text-sm text-muted-foreground">
          {line === null
            ? first.summary
            : `${line} The blocks are its users; the deck sank by the p95 latency each stage measured.`}
        </p>
      </div>
      {run !== null && run.plan !== null ? (
        <LoadDeck
          title="Load and p95 latency by stage in the sample report"
          stages={deckStagesFromRun({ run: run.run, plan: run.plan, stages: run.stages }, run.run.endedAt ?? 0)}
          limits={run.plan.stopThresholds}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-2.5">
        {runs.map((item, i) => (
          <ReportLink key={item.runId} item={item} primary={i === 0} />
        ))}
      </div>
    </TelemetryPanel>
  );
}
