/**
 * Mailroom mark: a bold "M" made of a postal envelope's folded flaps.
 * Square geometry and a single stroke weight, in the spirit of the Supabase
 * dashboard icon set — but drawn for this product, not copied.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      role="img"
      aria-label="Mailroom"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="square"
      strokeLinejoin="miter"
    >
      <path d="M3 20V4l9 8 9-8v16" />
    </svg>
  );
}
