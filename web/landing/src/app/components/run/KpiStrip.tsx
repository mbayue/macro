import { memo, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import type { KpiStripItem } from './report-tabs.ts';

/** Progress through the running stage along the foot of the spring-green tile, updated via CSSOM. */
function TileProgress({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    ref.current?.style.setProperty('--p', String(value));
  }, [value]);
  return (
    <span className="absolute right-4 bottom-3 left-4 h-1.5 overflow-hidden rounded-sm bg-primary-foreground/20" aria-hidden="true">
      <span
        ref={ref}
        className="block h-full w-[calc(var(--p,0)*100%)] bg-primary-foreground transition-[width] duration-900 ease-linear motion-reduce:transition-none"
      />
    </span>
  );
}

const VALUE_TONE_CLASS: Record<KpiStripItem['tone'], string> = {
  live: 'text-accent-text',
  ok: 'text-ok',
  warn: 'text-warn',
  bad: 'text-bad',
  neutral: 'text-foreground',
};

/** Full-size four-tile live board / report headline shown on Overview. */
export function SignatureTiles({
  items,
  reportMode,
  ref,
}: {
  items: readonly KpiStripItem[];
  reportMode: boolean;
  ref?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      className="grid grid-cols-2 gap-2 sm:gap-3 min-[1180px]:grid-cols-4"
      role="group"
      aria-label={reportMode ? 'Headline values' : 'Live numbers'}
    >
      {items.map((item) => {
        const isLive = item.tone === 'live';
        const isBad = item.tone === 'bad';
        const isLongText = item.value.length > 9;
        const fullSub = item.unit ? `${item.unit}, ${item.sourceNote}` : item.sourceNote;

        return (
          <div
            key={item.id}
            className={cn(
              'relative flex min-h-[142px] min-w-0 flex-col justify-start gap-1 overflow-hidden rounded-md border p-3.5 sm:min-h-[104px] sm:p-4',
              item.progress !== undefined && 'pb-7 sm:pb-7',
              isLive
                ? 'border-primary bg-primary text-primary-foreground'
                : isBad
                  ? 'border-bad bg-bad/10 text-foreground'
                  : 'border-[var(--ap-line-strong)] bg-surface text-foreground',
            )}
          >
            <span className={cn('text-xs', isLive ? 'text-accent-ink-soft' : 'text-muted-foreground')}>
              {item.label}
            </span>
            <span
              className={cn(
                'font-display leading-[1.06] font-semibold break-words tabular-nums',
                isLongText
                  ? 'text-[1.25rem] tracking-[-0.02em] min-[861px]:text-[1.5rem]'
                  : 'text-[1.75rem] tracking-[-0.034em] min-[861px]:text-[2rem]',
                isLive ? 'text-primary-foreground' : VALUE_TONE_CLASS[item.tone],
              )}
            >
              {item.value}
            </span>
            <span
              className={cn(
                'mt-0.5 font-mono text-[11px] leading-snug tabular-nums',
                isLive ? 'text-accent-ink-soft' : 'text-muted-foreground',
              )}
            >
              {fullSub}
            </span>
            {/* Keyed by stage: the next stage starts an empty bar instead of rewinding the full one. */}
            {item.progress !== undefined ? <TileProgress key={item.label} value={item.progress} /> : null}
          </div>
        );
      })}
    </div>
  );
}

function compactStripSource(sourceNote: string): string {
  const stageMatch = /\bfrom stage \d+\b/i.exec(sourceNote);
  if (stageMatch) return stageMatch[0].toLowerCase();
  if (sourceNote.includes('after stage 1 ends')) return 'after stage 1 ends';
  if (sourceNote.includes('starts after queue')) return 'starts after queue';
  if (sourceNote.includes('no stage finished')) return 'no stage finished';
  if (sourceNote.startsWith('no stage was measured')) return 'no stage measured';
  if (sourceNote.startsWith('no stage stayed')) return 'no stage passed';
  if (sourceNote.startsWith('every stage stayed')) return 'within limits';
  if (sourceNote.startsWith('no single route')) return 'within limits';
  return sourceNote;
}

/** Sticky KPI strip shown above tabs when Overview tiles scroll out of view or on non-Overview tabs. */
export const KpiStrip = memo(function KpiStrip({ items }: { items: readonly KpiStripItem[] }) {
  return (
    <section
      aria-label="Key metrics summary"
      className="relative rounded-md border border-bar bg-surface text-foreground"
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-border">
        {items.map((item, idx) => {
          const isLive = item.tone === 'live';
          const readout = item.unit ? `${item.value} ${item.unit}` : item.value;
          const compactSource = compactStripSource(item.sourceNote);
          return (
            <div
              key={item.id}
              className={cn(
                'flex min-w-0 flex-col gap-0.5 px-3.5 py-2.5',
                idx % 2 === 1 && 'border-l border-border',
                idx >= 2 && 'border-t border-border lg:border-t-0',
                isLive && 'border-l-2 border-l-accent-text',
              )}
            >
              <span className="text-xs leading-tight text-muted-foreground">
                {item.label}
              </span>
              <span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2 font-mono tabular-nums">
                <span className={cn('text-sm font-medium', VALUE_TONE_CLASS[item.tone])}>
                  {readout}
                </span>
                <span className="truncate text-xs text-muted-foreground" title={item.sourceNote}>
                  {compactSource}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
});
