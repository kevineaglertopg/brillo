'use client';

import { useEffect, useRef, useState } from 'react';
import { buildChecklist } from '@/core/checklist';
import { formatCLP } from '@/core/pricing';
import { useI18n } from '@/lib/i18n/client';
import { Icon } from './icon';

/** The real checklist a cleaner completes in a 1-bed/1-bath short rental. */
const TASKS = Object.groupBy(buildChecklist({ sqm: 55, beds: 1, baths: 1 }, 'turnover', []), (i) => i.zone);

interface Room {
  zone: string;
  es: string;
  en: string;
  /** floor outline */
  floor: string;
  label: [number, number];
  furniture: React.ReactNode;
  /** floor finish shown once the room is clean */
  finish: 'tile' | 'wood';
}

const ROOMS: Room[] = [
  {
    zone: 'Cocina', es: 'Cocina', en: 'Kitchen', floor: 'M10 10H235V180H10Z', label: [126, 128], finish: 'tile',
    furniture: (
      <>
        <path d="M18 18H227V62H62V172H18Z" />
        <rect x="84" y="27" width="46" height="26" rx="5" />
        <path d="M107 27v9" />
        <circle cx="166" cy="34" r="5.5" /><circle cx="184" cy="34" r="5.5" /><circle cx="166" cy="50" r="5.5" /><circle cx="184" cy="50" r="5.5" />
        <path d="M18 126H62M26 134v10" />
      </>
    ),
  },
  {
    zone: 'Baño 1', es: 'Baño', en: 'Bath', floor: 'M235 10H365V180H235Z', label: [318, 132], finish: 'tile',
    furniture: (
      <>
        <rect x="243" y="18" width="114" height="46" rx="6" />
        <rect x="251" y="25" width="98" height="32" rx="15" />
        <path d="M243 84h14v36h-14z" /><ellipse cx="272" cy="102" rx="15" ry="13" />
        <rect x="243" y="136" width="34" height="36" rx="4" /><ellipse cx="260" cy="154" rx="10" ry="12" />
      </>
    ),
  },
  {
    zone: 'Dormitorio 1', es: 'Dormitorio', en: 'Bedroom', floor: 'M365 10H550V265H365Z', label: [457, 226], finish: 'wood',
    furniture: (
      <>
        <rect x="402" y="18" width="112" height="146" rx="7" />
        <rect x="411" y="27" width="43" height="28" rx="6" /><rect x="462" y="27" width="43" height="28" rx="6" />
        <path d="M402 74H514M402 88H514" />
        <rect x="373" y="18" width="22" height="24" rx="3" /><rect x="521" y="18" width="22" height="24" rx="3" />
      </>
    ),
  },
  {
    zone: 'Living', es: 'Living', en: 'Living room', floor: 'M10 180H365V265H550V430H10Z', label: [285, 312], finish: 'wood',
    furniture: (
      <>
        <rect x="42" y="362" width="164" height="58" rx="9" /><path d="M42 380h16v40M206 380h-16v40M124 380v40M58 380h132" />
        <rect x="82" y="296" width="84" height="38" rx="5" />
        <path d="M66 236h116" /><rect x="60" y="224" width="128" height="10" rx="2" />
        <circle cx="452" cy="348" r="38" />
        <path d="M434 296h36v10h-36zM434 390h36v10h-36zM394 330h10v36h-10zM500 330h10v36h-10z" />
      </>
    ),
  },
];

/** Dust specks, fixed so server and client render the same. */
const DUST: Record<string, [number, number, number][]> = {
  'Cocina': [[90, 90, 3], [118, 104, 2], [150, 84, 4], [205, 96, 3], [188, 150, 4], [84, 158, 3], [214, 130, 2], [146, 162, 2], [100, 132, 2]],
  'Baño 1': [[300, 84, 3], [334, 92, 2], [350, 112, 4], [296, 160, 3], [340, 164, 3], [310, 108, 2]],
  'Dormitorio 1': [[384, 70, 3], [382, 130, 4], [530, 90, 3], [534, 150, 2], [400, 196, 4], [516, 190, 3], [388, 236, 2], [530, 236, 4], [440, 184, 2]],
  'Living': [[34, 206, 3], [220, 214, 4], [320, 204, 3], [30, 290, 4], [54, 340, 2], [228, 296, 3], [252, 376, 4], [330, 350, 3], [360, 292, 4], [372, 410, 3], [520, 292, 3], [528, 412, 4], [300, 408, 2], [200, 262, 2], [130, 266, 3], [416, 282, 2]],
};

/**
 * A 55 m² apartment plan where each room can be cleaned.
 * `total` turns on the interactive version with the payment strip; without it the plan is a still picture.
 */
export function FloorPlan({ total }: { total?: number }) {
  const { t, tr } = useI18n();
  const live = total !== undefined;
  const [clean, setClean] = useState<Record<string, boolean>>(live ? {} : { 'Cocina': true, 'Baño 1': true, 'Dormitorio 1': true });
  const [active, setActive] = useState('Cocina');

  const [hint, setHint] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const tour = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stopTour = () => {
    tour.current.forEach(clearTimeout);
    tour.current = [];
  };

  // Once the plan is on screen, three rooms get cleaned one after another. The last one is left for the visitor.
  useEffect(() => {
    if (!live) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const rooms = still ? ['Cocina'] : ['Cocina', 'Baño 1', 'Dormitorio 1'];
      tour.current = rooms.map((zone, i) => setTimeout(() => {
        setActive(zone);
        setClean((c) => ({ ...c, [zone]: true }));
      }, still ? 0 : 1500 + i * 1500));
      if (!still) tour.current.push(setTimeout(() => { setActive('Living'); setHint(true); }, 6000));
    }, { threshold: 0.35 });
    io.observe(box.current!);
    return () => {
      io.disconnect();
      stopTour();
    };
  }, [live]);

  const toggle = (zone: string) => {
    stopTour();
    setHint(false);
    setActive(zone);
    setClean((c) => ({ ...c, [zone]: !c[zone] }));
  };
  const left = ROOMS.filter((r) => !clean[r.zone]).length;
  const room = ROOMS.find((r) => r.zone === active)!;

  return (
    <div ref={box}>
      <svg viewBox="0 0 560 440" className={`block w-full select-none ${live ? 'plan-live' : ''}`} role={live ? 'group' : 'img'} aria-label={live ? t('Plano de un departamento. Elige un ambiente para limpiarlo.', 'Apartment floor plan. Choose a room to clean it.') : t('Plano de un departamento', 'Apartment floor plan')}>
        <defs>
          <pattern id="plan-tile" width="19" height="19" patternUnits="userSpaceOnUse"><path d="M19 0H0V19" fill="none" stroke="var(--color-brand-100)" strokeWidth="1.5" /></pattern>
          <pattern id="plan-wood" width="90" height="22" patternUnits="userSpaceOnUse"><path d="M0 0H90M28 0V11M0 11H90M70 11V22" fill="none" stroke="var(--color-brand-100)" strokeWidth="1.5" /></pattern>
        </defs>
        {ROOMS.map((r) => {
          const on = !!clean[r.zone];
          return (
            <g
              key={r.zone}
              className="plan-room"
              data-clean={on}
              {...(live && {
                role: 'button',
                tabIndex: 0,
                'aria-pressed': on,
                'aria-label': `${t('Limpiar', 'Clean')} ${t(r.es, r.en)}`,
                onClick: () => toggle(r.zone),
                onKeyDown: (e: React.KeyboardEvent) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggle(r.zone);
                  }
                },
              })}
            >
              <path d={r.floor} fill="var(--color-dust)" />
              <g fill="#cfc6b2" stroke="#8b8574" strokeWidth="2">{r.furniture}</g>
              <g fill="#a89f8a">{DUST[r.zone].map(([x, y, s], i) => <circle key={i} cx={x} cy={y} r={s} />)}</g>
              <path d={r.floor} className="plan-wet" fill="var(--color-brand-200)" />
              <g className="plan-clean">
                <path d={r.floor} fill="#fff" />
                <path d={r.floor} fill={`url(#plan-${r.finish})`} />
                <g fill="#fff" stroke="var(--color-brand-600)" strokeWidth="2.2" strokeLinejoin="round">{r.furniture}</g>
              </g>
              <text x={r.label[0]} y={r.label[1]} textAnchor="middle" className="font-display" fontSize="21" fontWeight="700" fill="var(--color-ink)">{t(r.es, r.en)}</text>
              <path className="plan-focus" d={r.floor} fill="none" stroke="var(--color-brand-500)" strokeWidth="14" />
              {hint && r.zone === 'Living' && <path className="plan-hint" d={r.floor} fill="var(--color-hero)" fillOpacity="0.5" opacity="0" />}
            </g>
          );
        })}
        {/* walls, drawn last; the gaps are doors and windows */}
        <g fill="none" stroke="var(--color-brand-900)" strokeWidth="9" strokeLinecap="square" className="plan-walls pointer-events-none">
          <path pathLength="1" d="M10 10H550V430H300M250 430H10V10" />
          <path pathLength="1" d="M10 180H150M200 180H300M345 180H365V10M235 10V180M365 180V200M365 245V265H550" />
        </g>
        <g fill="none" stroke="var(--color-brand-900)" strokeWidth="2" className="plan-openings pointer-events-none">
          <path d="M250 430V380A50 50 0 0 1 300 430M155 180V225A45 45 0 0 0 200 180M305 180V220A40 40 0 0 0 345 180" />
        </g>
        <g stroke="var(--color-brand-200)" strokeWidth="5" className="plan-openings pointer-events-none">
          <path d="M80 10H170M270 10H330M410 10H505M550 310V390M10 260V350" />
        </g>
      </svg>

      {live && (
        <div className="mt-4 rounded-xl bg-white p-4 sm:p-5">
          <div className="min-h-18" aria-live="polite">
            <p className="font-display text-lg font-bold">{t(room.es, room.en)}</p>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              {TASKS[active]!.map(({ label }) => (
                <li key={label} className="flex items-center gap-1.5">
                  <span className={`grid size-4 place-items-center rounded-sm transition-colors duration-500 ${clean[active] ? 'bg-forest-600 text-white' : 'border-2 border-slate-300'}`}>{clean[active] && <Icon name="check" className="tick-draw size-3 stroke-[3.5]" />}</span>
                  {tr(label)}
                </li>
              ))}
            </ul>
          </div>
          <div className={`mt-4 flex items-center justify-between gap-4 rounded-lg px-4 py-3 transition-colors duration-500 ${left ? 'bg-hold-100' : 'bg-forest-600 text-white'}`}>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Icon name={left ? 'lock' : 'check'} />
              {left
                ? t(`Pago retenido. ${left === 1 ? 'Falta 1 ambiente' : `Faltan ${left} ambientes`}.`, `Payment on hold. ${left === 1 ? '1 room' : `${left} rooms`} to go.`)
                : t('Todo limpio. Apruebas y se libera el pago.', 'All clean. You approve and the payment is released.')}
            </p>
            <span className="font-display text-xl font-bold tabular-nums">{formatCLP(total)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
