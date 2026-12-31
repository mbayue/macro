import { PanelsTopLeftIcon, PlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MissingSpan } from '../components/deck/DeckSketch.tsx';
import { TelemetryPanel } from '../components/studio/TelemetryFrame.tsx';

/** Fallback view (`*`) when the hash route does not match any app screen. */
export function NotFound() {
  return (
    <section className="mx-auto grid w-full max-w-[1440px] grid-cols-[minmax(0,1fr)] gap-6" aria-labelledby="not-found-heading">
      <TelemetryPanel className="items-start gap-6 min-[861px]:p-10">
        <MissingSpan />
        <div className="flex flex-col gap-2">
          <h1
            id="not-found-heading"
            className="m-0 font-display text-[2.25rem] leading-[1.08] font-semibold tracking-[-0.034em] text-balance text-foreground max-[860px]:text-[1.75rem]"
          >
            Page not found
          </h1>
          <p className="m-0 max-w-[60ch] text-sm text-muted-foreground">
            This address does not lead to any screen in Macro. If it was a run, check that the whole link was copied.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button render={<a href="#/" />} nativeButton={false}>
            <PlusIcon data-icon="inline-start" />
            Test Studio
          </Button>
          <Button render={<a href="#/runs" />} nativeButton={false} variant="secondary">
            <PanelsTopLeftIcon data-icon="inline-start" />
            Runs Table
          </Button>
        </div>
      </TelemetryPanel>
    </section>
  );
}
