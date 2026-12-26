/** Small line icons shared by server and client components. */
const PATHS = {
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5zM12 15v2',
  key: 'M8 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 12h9v4M17 12v3',
  pin: 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  camera: 'M4 8h3.500L9 5.500h6L16.5 8H20v11H4zM12 16.500a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.400Z',
  check: 'm5 12.5 4.5 4.500L19 7.5',
  home: 'M4 11 12 4l8 7v9h-5.500v-5.500h-5V20H4z',
  calendar: 'M4 6h16v14H4zM4 10.500h16M8.5 3.500V7M15.5 3.500V7',
  plus: 'M12 5v14M5 12h14',
  building: 'M5 21V4h9v17M14 9h5v12M3 21h18M8.5 8h2M8.5 12h2M8.5 16h2',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l4.5 4.5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.500c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
  case: 'M4 5h16v11h-8.500L7 20v-4H4zM8 9h8M8 12h5',
  sliders: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 10.200a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.400ZM9 18.200a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.400Z',
  back: 'M14.5 5.500 8 12l6.500 6.500',
  shield: 'M12 3.500 5 6v5.500c0 4.500 3 7.600 7 9 4-1.400 7-4.500 7-9V6zM9 12l2.200 2.200L15 10.300',
  chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`inline-block shrink-0 fill-none stroke-current stroke-[1.9] ${className}`} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} pathLength={name === 'check' ? 1 : undefined} />
    </svg>
  );
}

/** Done / not done marker for requirement lists. */
export function Tick({ done }: { done: boolean }) {
  return (
    <span className={`grid size-5 shrink-0 place-items-center rounded ${done ? 'bg-forest-600 text-white' : 'border-2 border-slate-300 bg-white'}`}>
      {done && <Icon name="check" className="size-4 stroke-[3]" />}
    </span>
  );
}
