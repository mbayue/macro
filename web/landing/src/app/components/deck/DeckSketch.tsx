/**
 * Small line drawings of the Load Deck for screens with no run to draw. They carry no data, so they are
 * hidden from assistive technology and always sit beside the words that say the same thing.
 */
const ROWS = [1, 2, 4, 8] as const;

function Supports({ y }: { y: number }) {
  return (
    <>
      <path className="fill-surface stroke-bar" strokeWidth={1.5} strokeLinejoin="round" d={`M24 ${y + 2} l6 10 h-12 Z`} />
      <circle className="fill-surface stroke-bar" strokeWidth={1.5} cx={456} cy={y + 7.5} r={5} />
    </>
  );
}

/** A deck with the places for the loads marked and nothing on it yet. */
export function EmptyDeck() {
  return (
    <svg className="block h-auto w-full max-w-[480px]" viewBox="0 0 480 124" aria-hidden="true">
      {ROWS.map((rows, i) => (
        <g key={rows}>
          {Array.from({ length: rows }, (_, r) => (
            <rect
              key={r}
              className="fill-none stroke-bar"
              strokeWidth={1}
              strokeDasharray="3 3"
              x={24 + 108 * i + 27.5}
              y={100 - 4 - (r + 1) * 11 + 1.5}
              width={53}
              height={8}
              rx={1.5}
            />
          ))}
        </g>
      ))}
      <path className="fill-none stroke-foreground" strokeWidth={3} strokeLinecap="round" d="M24 100 H456" />
      <Supports y={100} />
    </svg>
  );
}

/** A deck with its middle span missing. */
export function MissingSpan() {
  return (
    <svg className="block h-auto w-full max-w-[480px]" viewBox="0 0 480 96" aria-hidden="true">
      <path className="fill-none stroke-bar" strokeWidth={1.5} strokeDasharray="5 5" d="M186 40 H294" />
      <path
        className="fill-none stroke-foreground"
        strokeWidth={3}
        strokeLinecap="round"
        d="M24 40 H150 C174 40 180 46 186 66 M456 40 H330 C306 40 300 46 294 66"
      />
      <Supports y={40} />
    </svg>
  );
}
