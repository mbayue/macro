import { ArrowLeftIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CompareView } from '../components/compare/CompareView.tsx';
import { useRunComparison } from '../components/compare/useRunComparison.ts';
import { getRun } from '../lib/api.ts';
import { StageBand } from '../components/studio/TelemetryFrame.tsx';

/** Run Compare screen (`#/compare/:a/:b`): fetches `/api/compare` and delegates rendering to `CompareView`. */
export function ComparePage({ a, b }: { a: string; b: string }) {
  const { loading, error, comparison, retry } = useRunComparison({ a, b });
  // The comparison payload has no limits; the baseline run's report (same plan) does.
  const [limits, setLimits] = useState<{ p95Ms: number; errorRatePct: number } | null>(null);
  useEffect(() => {
    if (comparison?.kind !== 'ok') {
      setLimits(null);
      return;
    }
    const abort = new AbortController();
    void getRun(a, abort.signal).then((res) => {
      if (abort.signal.aborted || !res.ok) return;
      const th = res.data.report?.thresholds ?? res.data.plan?.stopThresholds ?? null;
      if (th) setLimits({ p95Ms: th.p95Ms, errorRatePct: th.errorRatePct });
    });
    return () => abort.abort();
  }, [a, comparison]);

  return (
    <div className="mx-auto grid w-full max-w-[1440px] grid-cols-[minmax(0,1fr)] gap-6">
      <header className="flex flex-col justify-between gap-4 min-[861px]:flex-row min-[861px]:items-end">
        <div className="grid gap-2">
          <StageBand />
          <h1 className="m-0 font-display text-[2.25rem] leading-[1.08] font-semibold tracking-[-0.034em] text-balance text-foreground max-[860px]:text-[1.75rem]">
            Run Compare
          </h1>
          <p className="m-0 max-w-[64ch] text-sm text-muted-foreground">
            See what changed between two runs, stage by stage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button render={<a href="#/runs" />} nativeButton={false} variant="outline" className="border-bar">
            <ArrowLeftIcon data-icon="inline-start" />
            Runs Table
          </Button>
        </div>
      </header>

      <CompareView
        a={a}
        b={b}
        loading={loading}
        error={error}
        comparison={comparison}
        onRetry={retry}
        limits={limits ?? undefined}
      />
    </div>
  );
}
