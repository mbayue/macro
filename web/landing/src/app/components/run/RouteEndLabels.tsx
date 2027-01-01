import { cn } from '@/lib/utils';
import type { RouteEndLabel } from '../../lib/chart.ts';

type RouteNames = readonly { id: string; path: string }[];

const nameOf = (routes: RouteNames, id: string): string => routes.find((r) => r.id === id)?.path ?? id;

/** Characters that fit the chart's right margin at 11px Geist Mono. Discovered paths can be much longer. */
const END_LABEL_CHARS = 17;

/** Keeps both ends of a path, because `/assets/index-3f2a.js` says more than `/assets/index-…`. */
export function fitLabel(text: string, max = END_LABEL_CHARS): string {
  if (text.length <= max) return text;
  const tail = Math.floor((max - 1) / 2);
  return `${text.slice(0, max - 1 - tail)}\u2026${text.slice(-tail)}`;
}

/** Right-hand SVG leader lines, dash swatches, and route labels shared by multi-route charts. */
export function RouteEndLabels({ labels, routes }: { labels: readonly RouteEndLabel[]; routes: RouteNames }) {
  return (
    <>
      {labels.map((l) => {
        const ly = l.y - 4;
        const name = nameOf(routes, l.route);
        return (
          <g key={l.route}>
            {Math.abs(ly - l.at) > 2 ? (
              <path className="fill-none stroke-bar" strokeWidth={1} d={`M${l.x + 5} ${l.at} L${l.x + 10} ${ly}`} />
            ) : null}
            <line
              className={cn(l.lead ? 'stroke-accent-text' : 'stroke-bar')}
              strokeWidth={l.lead ? 2.5 : 1.75}
              x1={l.x + 12}
              x2={l.x + 30}
              y1={ly}
              y2={ly}
              strokeDasharray={l.dash}
            />
            <text
              className={cn(
                'font-mono text-[11px]',
                l.lead ? 'fill-foreground font-medium' : 'fill-muted-foreground',
              )}
              x={l.x + 35}
              y={l.y}
            >
              <title>{name}</title>
              {fitLabel(name)}
            </text>
          </g>
        );
      })}
    </>
  );
}

/** The same key as a wrapping list under the chart, where end labels would not fit. */
export function RouteLegend({
  items,
  routes,
}: {
  items: readonly { route: string; lead: boolean; dash: string | undefined }[];
  routes: RouteNames;
}) {
  return (
    <ul className="m-0 mt-1 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0">
      {items.map((it) => (
        <li key={it.route} className="flex min-w-0 items-center gap-1.5">
          <svg className="h-2 w-5 shrink-0" viewBox="0 0 20 8">
            <line
              className={cn(it.lead ? 'stroke-accent-text' : 'stroke-bar')}
              strokeWidth={it.lead ? 2.5 : 1.75}
              x1={0}
              x2={20}
              y1={4}
              y2={4}
              strokeDasharray={it.dash}
            />
          </svg>
          <span
            className={cn('truncate font-mono text-[11px]', it.lead ? 'text-foreground' : 'text-muted-foreground')}
            title={nameOf(routes, it.route)}
          >
            {fitLabel(nameOf(routes, it.route), 34)}
          </span>
        </li>
      ))}
    </ul>
  );
}
