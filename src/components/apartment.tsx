'use client';

import { useEffect, useRef, useState } from 'react';
import { buildChecklist } from '@/core/checklist';
import { formatCLP } from '@/core/pricing';
import { useI18n } from '@/lib/i18n/client';
import base from '@/assets/apartment/base.webp';
import baseSmall from '@/assets/apartment/base-small.webp';
import kitchen from '@/assets/apartment/kitchen.webp';
import bath from '@/assets/apartment/bath.webp';
import bedroom from '@/assets/apartment/bedroom.webp';
import living from '@/assets/apartment/living.webp';
import geometry from '@/assets/apartment/geometry.json';
import { Icon } from './icon';

/** The real checklist a cleaner completes in a 1-bed/1-bath short rental. */
const TASKS = Object.groupBy(buildChecklist({ sqm: 55, beds: 1, baths: 1 }, 'turnover', []), (i) => i.zone);

/**
 * The picture is a 3D model (design/apartment.py): the whole apartment messy, plus one cut-out per clean room
 * that is wiped over it. Rooms go back to front, so nearer ones cover the ones behind.
 */
const ROOMS = [
  { zone: 'Cocina', es: 'Cocina', en: 'Kitchen', img: kitchen, geo: geometry.kitchen, pin: [42, 29.5] },
  { zone: 'Baño 1', es: 'Baño', en: 'Bath', img: bath, geo: geometry.bath, pin: [62, 36] },
  { zone: 'Dormitorio 1', es: 'Dormitorio', en: 'Bedroom', img: bedroom, geo: geometry.bedroom, pin: [81, 54] },
  { zone: 'Living', es: 'Living', en: 'Living room', img: living, geo: geometry.living, pin: [38, 62] },
] as const;

/** `total` turns on the interactive version with the payment strip; without it, it is a still picture. */
export function Apartment({ total }: { total?: number }) {
  const { t, tr } = useI18n();
  const live = total !== undefined;
  const [clean, setClean] = useState<Record<string, boolean>>(live ? {} : { 'Cocina': true, 'Baño 1': true, 'Dormitorio 1': true, 'Living': true });
  const [active, setActive] = useState('Cocina');
  const [hint, setHint] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const tour = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stopTour = () => {
    tour.current.forEach(clearTimeout);
    tour.current = [];
  };

  // Once the picture is on screen, three rooms get cleaned one after another. The last one is left for the visitor.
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
      }, still ? 0 : 1500 + i * 1600));
      if (!still) tour.current.push(setTimeout(() => { setActive('Living'); setHint(true); }, 6400));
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
      <div className={`relative select-none ${live ? 'apt-in' : ''}`} style={{ aspectRatio: `${base.width} / ${base.height}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={base.src}
          srcSet={`${baseSmall.src} ${baseSmall.width}w, ${base.src} ${base.width}w`}
          sizes="(min-width: 1024px) 620px, 100vw"
          width={base.width}
          height={base.height}
          fetchPriority={live ? 'high' : 'auto'}
          alt={live ? t('Departamento de un dormitorio visto desde arriba, con los ambientes desordenados', 'One-bedroom apartment seen from above, with messy rooms') : t('Departamento de un dormitorio visto desde arriba, limpio y ordenado', 'One-bedroom apartment seen from above, clean and tidy')}
          className="absolute inset-0 size-full"
          draggable={false}
        />
        {ROOMS.map((r) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={r.zone} src={r.img.src} alt="" data-clean={!!clean[r.zone]} className="apt-clean pointer-events-none absolute max-w-none" draggable={false} style={{ left: `${r.geo.box[0]}%`, top: `${r.geo.box[1]}%`, width: `${r.geo.box[2]}%`, height: `${r.geo.box[3]}%` }} />
        ))}
        {live && (
          <>
            {/* the floors are clickable too; the labelled buttons below do the same for keyboards and screen readers */}
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
              {ROOMS.map((r) => (
                <polygon key={r.zone} points={r.geo.floor.map((p) => p.join(',')).join(' ')} onClick={() => toggle(r.zone)} className={`cursor-pointer fill-white opacity-0 transition-opacity hover:opacity-20 ${hint && r.zone === 'Living' ? 'apt-hint' : ''}`} />
              ))}
            </svg>
            {ROOMS.map((r) => {
              const on = !!clean[r.zone];
              return (
                <button
                  key={r.zone}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${t('Limpiar', 'Clean')} ${t(r.es, r.en)}`}
                  onClick={() => toggle(r.zone)}
                  className="group absolute grid min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center outline-none"
                  style={{ left: `${r.pin[0]}%`, top: `${r.pin[1]}%` }}
                >
                  <span className={`flex items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-1 pr-2.5 text-xs font-semibold shadow-[0_2px_8px_rgb(14_28_68/0.28)] transition-[background-color,color,scale] duration-300 group-hover:scale-105 group-active:scale-95 group-focus-visible:outline-3 group-focus-visible:outline-offset-2 group-focus-visible:outline-brand-600 sm:text-sm ${on ? 'bg-forest-600 text-white' : 'bg-white text-ink'}`}>
                    <span className={`grid size-5 place-items-center rounded-full ${on ? 'bg-white text-forest-600' : 'border-2 border-slate-300'}`}>{on && <Icon name="check" className="tick-draw size-3.5 stroke-[3.5]" />}</span>
                    {t(r.es, r.en)}
                  </span>
                </button>
              );
            })}
          </>
        )}
      </div>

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
