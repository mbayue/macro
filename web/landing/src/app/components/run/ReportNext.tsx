/** Under a Capacity Report: the own-site next step (Demo Target reports only) and a way to send feedback. */
import { ArrowRightIcon, MailIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CapacityReport } from '../../../../../../src/report/build.ts';
import { useApp } from '../../context.tsx';
import { feedbackHref, ownSiteStep } from '../../lib/visitor-guidance.ts';
import { TelemetryPanel } from '../studio/TelemetryFrame.tsx';

export function ReportNext({ report }: { report: CapacityReport }) {
  const { config, me } = useApp();
  const step = ownSiteStep({ target: report.target, webOrigin: config.webOrigin, me });

  return (
    <TelemetryPanel ticks="bar" aria-labelledby="report-next-heading" className="print:hidden">
      <div className="flex flex-col gap-1.5">
        <h2 id="report-next-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
          {step?.title ?? 'Was this report useful?'}
        </h2>
        <p className="m-0 max-w-[72ch] text-sm text-muted-foreground">
          {step?.text ?? 'Tell us what was unclear or missing.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {step ? (
          <Button render={<a href={step.href} />} nativeButton={false}>
            {step.action}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        ) : null}
        <Button render={<a href={feedbackHref(report.runId)} />} nativeButton={false} variant="secondary">
          <MailIcon data-icon="inline-start" />
          Send feedback
        </Button>
      </div>
    </TelemetryPanel>
  );
}
