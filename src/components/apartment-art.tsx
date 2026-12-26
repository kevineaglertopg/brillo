import base from '@/assets/apartment/base.webp';
import baseSmall from '@/assets/apartment/base-small.webp';
import kitchen from '@/assets/apartment/kitchen.webp';
import bath from '@/assets/apartment/bath.webp';
import bedroom from '@/assets/apartment/bedroom.webp';
import living from '@/assets/apartment/living.webp';
import geometry from '@/assets/apartment/geometry.json';

/**
 * The picture is a 3D model (design/apartment.py): the whole apartment messy, plus one cut-out per clean room
 * that is wiped over it. Rooms go back to front, so nearer ones cover the ones behind.
 */
export const ROOMS = [
  { zone: 'Cocina', es: 'Cocina', en: 'Kitchen', img: kitchen, geo: geometry.kitchen, pin: [42, 29.5] },
  { zone: 'Baño 1', es: 'Baño', en: 'Bath', img: bath, geo: geometry.bath, pin: [62, 36] },
  { zone: 'Dormitorio 1', es: 'Dormitorio', en: 'Bedroom', img: bedroom, geo: geometry.bedroom, pin: [81, 54] },
  { zone: 'Living', es: 'Living', en: 'Living room', img: living, geo: geometry.living, pin: [38, 62] },
] as const;

export type RoomZone = (typeof ROOMS)[number]['zone'];
export const ALL_ROOMS: RoomZone[] = ROOMS.map((r) => r.zone);
const RATIO = base.width / base.height;

/** The apartment with the given rooms clean. Changing `clean` wipes the difference. `children` go on top. */
export function ApartmentArt({ clean, alt = '', sizes, eager, className = '', style, children }: {
  clean: readonly string[]; alt?: string; sizes: string; eager?: boolean; className?: string; style?: React.CSSProperties; children?: React.ReactNode;
}) {
  const loading = eager ? 'eager' : 'lazy';
  return (
    <div className={`relative select-none ${className}`} style={{ aspectRatio: RATIO, ...style }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={base.src} srcSet={`${baseSmall.src} ${baseSmall.width}w, ${base.src} ${base.width}w`} sizes={sizes} width={base.width} height={base.height} loading={loading} fetchPriority={eager ? 'high' : 'auto'} alt={alt} className="absolute inset-0 size-full max-w-none" draggable={false} />
      {ROOMS.map((r) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={r.zone} src={r.img.src} alt="" loading={loading} data-clean={clean.includes(r.zone)} className="apt-clean pointer-events-none absolute max-w-none" draggable={false} style={{ left: `${r.geo.box[0]}%`, top: `${r.geo.box[1]}%`, width: `${r.geo.box[2]}%`, height: `${r.geo.box[3]}%` }} />
      ))}
      {children}
    </div>
  );
}

/**
 * A window into one part of the apartment, wiped clean when it is scrolled to (inside a [data-reveal] parent).
 * `at` is the point of the picture, in %, to centre; `zoom` is how wide the picture is compared with the window.
 */
export function RoomWindow({ at, zoom, ratio, className = '', sizes }: { at: [number, number]; zoom: number; ratio: number; className?: string; sizes: string }) {
  return (
    <div aria-hidden className={`relative overflow-hidden bg-hero ${className}`} style={{ aspectRatio: ratio }}>
      <ApartmentArt clean={ALL_ROOMS} sizes={sizes} style={{ position: 'absolute', width: `${zoom * 100}%`, left: `${50 - at[0] * zoom}%`, top: `${50 - (at[1] * zoom * ratio) / RATIO}%` }} />
    </div>
  );
}

/** Zones of a booking checklist that match a room of the picture ("Dormitorio 2" counts as the bedroom). */
export function cleanRooms(tasks: { zone: string; done: boolean }[]): RoomZone[] {
  return ALL_ROOMS.filter((room) => {
    const kind = room.split(' ')[0];
    const mine = tasks.filter((x) => x.zone.startsWith(kind) || (kind === 'Living' && x.zone === 'Áreas comunes') || (kind === 'Dormitorio' && /^(Sala|Puestos)/.test(x.zone)));
    return mine.length > 0 && mine.every((x) => x.done);
  });
}
