import { cn } from '../lib/utils';

/**
 * A deterministic GitHub-style identicon. Everyone gets one on first sign-in;
 * it is derived from the account address, never uploaded or invented. The grid
 * is mirrored horizontally like GitHub's default avatars.
 */
function hash(input: string): number {
  let value = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

const PALETTE = ['#1f7fd1', '#3ba7ff', '#0f9d8a', '#5b6ee1', '#2f7d5c'];

// The same hue at low alpha works on both the white and charcoal field.
const TINTS = PALETTE.map((color) => `${color}24`);

/** Small deterministic LCG so the same account always draws the same mark. */
function createRandom(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function Avatar({
  seed,
  className,
  label,
}: {
  seed: string | null | undefined;
  className?: string;
  label?: string;
}) {
  const source = (seed ?? 'mailroom').trim().toLowerCase();
  const next = createRandom(hash(source));
  const colorIndex = Math.floor(next() * PALETTE.length);
  const color = PALETTE[colorIndex] ?? PALETTE[0];
  const tint = TINTS[colorIndex] ?? TINTS[0];
  const cells: Array<[number, number]> = [];
  for (let row = 0; row < 5; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      if (next() > 0.52) {
        cells.push([column, row]);
        if (column < 2) cells.push([4 - column, row]);
      }
    }
  }
  // A blank identicon would read as a missing image; seed one corner.
  if (cells.length < 4) {
    cells.push([1, 1], [2, 1], [1, 2], [2, 2], [0, 3], [4, 3]);
  }

  return (
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center overflow-hidden rounded-[6px] border border-subtle',
        className ?? 'h-8 w-8',
      )}
      style={{ backgroundColor: tint }}
      aria-hidden="true"
      title={label}
    >
      <svg viewBox="0 0 5 5" className="h-full w-full" shapeRendering="crispEdges">
        {cells.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={color} />
        ))}
      </svg>
    </span>
  );
}
