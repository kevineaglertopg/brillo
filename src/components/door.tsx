/**
 * The Naki door: the "n" is a doorway with the light on. Shared by the logo and the main buttons.
 * Coordinates sit on the wordmark's x-height box (0..42). Keep in sync with src/app/icon.svg.
 */
export function DoorLeaf({ className, knob }: { className: string; knob: string }) {
  return (
    <g className="door-leaf">
      <path d="M11 42V20.500C11 14 14 12 17 13.500C20.500 15.200 23 19 23 24.500V49Z" className={className} />
      <circle cx="19.300" cy="32" r="1.700" className={knob} />
    </g>
  );
}

/** Small doorway for buttons; the door swings open on hover and focus. */
export function DoorGlyph() {
  return (
    <svg aria-hidden viewBox="9 8 24 42" className="-my-1 h-9 w-auto shrink-0">
      <path d="M11 42V20a9.500 9.500 0 0 1 19 0V42Z" className="fill-lamp" />
      <DoorLeaf className="fill-hero" knob="fill-brand-900" />
    </svg>
  );
}
