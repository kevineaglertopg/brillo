'use client';

import { useState } from 'react';
import { useI18n } from '@/lib/i18n/client';

/** Option B: the same bedroom after one guest and before the next. Drag to clean it. */
export function BeforeAfter() {
  const { t } = useI18n();
  const [x, setX] = useState(46);
  return (
    <div className="relative h-80 select-none overflow-hidden rounded-2xl sm:h-[27rem]">
      <Scene clean />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${x}%)` }}><Scene /></div>
      <span className="absolute left-4 top-4 rounded-full bg-white px-3 py-1 text-sm font-semibold">{t('Después', 'After')}</span>
      <span className="absolute right-4 top-4 rounded-full bg-ink px-3 py-1 text-sm font-semibold text-white">{t('Antes', 'Before')}</span>
      <input type="range" min={0} max={100} value={x} onChange={(e) => setX(+e.target.value)} aria-label={t('Desliza para limpiar la pieza', 'Slide to clean the room')} className="peer absolute inset-0 z-10 size-full cursor-ew-resize touch-pan-y opacity-0" />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 w-1.5 -translate-x-1/2 bg-brand-600 peer-focus-visible:w-3" style={{ left: `${x}%` }}>
        <span className="absolute left-1/2 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-brand-600 text-white">
          <svg viewBox="0 0 24 24" className="size-7 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6 3 12l6 6M15 6l6 6-6 6" /></svg>
        </span>
      </div>
    </div>
  );
}

function Scene({ clean = false }: { clean?: boolean }) {
  const c = clean
    ? { wall: '#fff5f7', floor: '#e9b99a', plank: '#dba684', sky: '#cfe9f7', hill: '#8fb7cf', snow: '#fff', curtain: '#f59ab4', wood: '#9c5a3c', head: '#7a1740', sheet: '#ffffff', duvet: '#ffc2d1', fold: '#f59ab4', line: '#3f0a20', rug: '#fff5f7', rugLine: '#f59ab4', leaf: '#3f8f5f', pot: '#7a1740', shade: '#ffcf5c', chair: '#a93463', art: '#ffcf5c' }
    : { wall: '#d9d0c4', floor: '#a78f7c', plank: '#977f6c', sky: '#bcc6c8', hill: '#93a0a4', snow: '#d5d6d3', curtain: '#b58c94', wood: '#77564a', head: '#5d3342', sheet: '#e2dacd', duvet: '#c4a0a4', fold: '#ab858b', line: '#3f2a30', rug: '#c4b7ab', rugLine: '#a3928a', leaf: '#8a8a58', pot: '#5d3342', shade: '#c0a970', chair: '#7f5563', art: '#b9a878' };
  const s = { stroke: c.line, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg aria-hidden viewBox="0 0 1200 520" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
      <rect y="-400" width="1200" height="790" fill={c.wall} />
      <rect y="390" width="1200" height="130" fill={c.floor} />
      <path d="M0 422H1200M0 462H1200M0 502H1200M140 390v32M520 390v32M980 390v32M300 422v40M760 422v40M90 462v40M620 462v40M1050 462v40" stroke={c.plank} strokeWidth="3" />
      {/* window with the Andes */}
      <g {...s}>
        <rect x="120" y="70" width="230" height="210" fill={c.sky} />
        <path d="M120 235 170 175 205 205 262 130 305 190 325 170 350 205V280H120Z" fill={c.hill} />
        <path d="M244 154 262 130 279 154 268 150 262 158 254 149Z" fill={c.snow} strokeWidth="2" />
        <path d="M235 70V280M120 170H350" />
        {clean
          ? <><path d="M96 58H150C146 150 128 230 98 300H88V58Z" fill={c.curtain} /><path d="M374 58H320C324 150 342 230 372 300H382V58Z" fill={c.curtain} /></>
          : <><path d="M96 58H190C182 130 200 220 168 306L88 296V58Z" fill={c.curtain} /><path d="M374 58H338L352 210 342 312 382 300V58Z" fill={c.curtain} /></>}
        <path d="M74 56H396" strokeWidth="7" />
      </g>
      {/* picture */}
      <g {...s} transform={clean ? undefined : 'rotate(8 600 90)'}>
        <rect x="530" y="46" width="140" height="92" fill="#fff" fillOpacity={clean ? 1 : 0.6} />
        <circle cx="630" cy="78" r="13" fill={c.art} /><path d="M542 126 580 84 606 110 622 98 658 126Z" fill={c.fold} />
      </g>
      {/* rug */}
      <g {...s} transform={clean ? undefined : 'rotate(-3 600 470) translate(26 6)'}>
        <rect x="370" y="442" width="460" height="52" rx="8" fill={c.rug} /><path d="M388 455H812M388 481H812" stroke={c.rugLine} strokeWidth="5" />
      </g>
      {/* bed */}
      <g {...s}>
        <path d="M440 400V200a22 22 0 0 1 22-22H738a22 22 0 0 1 22 22V400Z" fill={c.head} />
        <path d="M446 420v24M754 420v24" strokeWidth="10" />
        <rect x="430" y="300" width="340" height="122" rx="14" fill={c.sheet} />
        {clean ? (
          <>
            <rect x="462" y="244" width="128" height="68" rx="20" fill={c.sheet} /><rect x="610" y="244" width="128" height="68" rx="20" fill={c.sheet} />
            <rect x="556" y="272" width="88" height="48" rx="14" fill={c.shade} />
            <path d="M426 334H774V414a14 14 0 0 1-14 14H440a14 14 0 0 1-14-14Z" fill={c.duvet} /><path d="M426 318H774V348H426Z" fill={c.fold} />
          </>
        ) : (
          <>
            <rect x="470" y="236" width="128" height="68" rx="20" fill={c.sheet} transform="rotate(-19 530 270)" />
            <path d="M556 322C600 296 640 334 690 306 730 286 772 312 782 344L806 446C760 470 720 436 676 458 640 474 610 440 580 430 548 410 520 360 556 322Z" fill={c.duvet} />
            <path d="M610 336C634 372 624 402 652 428M690 326C690 366 716 394 712 432M750 330C750 360 772 390 770 430" fill="none" />
            <path d="M448 330C470 344 500 332 520 352M456 370C486 372 500 392 530 388" fill="none" />
            <rect x="330" y="410" width="112" height="56" rx="18" fill={c.sheet} transform="rotate(12 386 438)" />
          </>
        )}
      </g>
      {/* bedside table and lamp */}
      <g {...s}>
        <rect x="806" y="326" width="96" height="88" rx="6" fill={c.wood} /><path d="M806 368H902M846 347h16M846 390h16" />
        <g transform={clean ? undefined : 'rotate(-10 854 326)'}><path d="M854 326V270" strokeWidth="6" /><path d="M826 272 838 222H870L882 272Z" fill={c.shade} /></g>
        {!clean && <><path d="M872 326l4-30h20l4 30z" fill={c.sheet} /><path d="M808 326l4-18h14l4 18z" fill={c.fold} /></>}
      </g>
      {/* armchair */}
      <g {...s}>
        <path d="M990 430v22M1110 430v22" strokeWidth="9" />
        <path d="M982 300a30 30 0 0 1 30-30h76a30 30 0 0 1 30 30v72H982Z" fill={c.chair} /><path d="M964 350a16 16 0 0 1 32 0v26H1104V350a16 16 0 0 1 32 0V434H964Z" fill={c.chair} />
        {clean ? <rect x="1022" y="318" width="58" height="54" rx="10" fill={c.shade} /> : <><path d="M1010 290C1040 262 1086 280 1098 312L1118 402 1078 390 1050 416 1028 372 996 384Z" fill={c.sheet} /><path d="M1040 300l14 60M1070 306l12 60" /></>}
      </g>
      {/* plant */}
      <g {...s}>
        {clean ? <path d="M60 372C20 330 28 290 34 270 60 290 66 320 64 360 66 310 84 280 108 262 112 300 100 340 70 372Z" fill={c.leaf} /> : <path d="M60 372C30 350 6 356 2 382 30 372 44 372 58 376 80 340 104 340 116 370 96 362 82 366 70 376Z" fill={c.leaf} />}
        <path d="M34 370H96L88 440H42Z" fill={c.pot} />
      </g>
      {/* what the last guest left behind */}
      {!clean && (
        <g {...s}>
          <path d="M880 470c20-26 52-10 70-20 24-12 44 8 36 28-14 22-88 24-106-8z" fill={c.sheet} />
          <rect x="196" y="446" width="112" height="24" rx="3" fill="#b59168" transform="rotate(-6 250 458)" /><path d="M222 446l60-34 12 28" fill="#b59168" />
          <path d="M700 476h50l14-7h16v20h-16l-14-7h-50z" fill="#7f9a80" />
          <g fill="#8d7f70" stroke="none">{[[420, 482, 5], [560, 500, 4], [640, 478, 3], [820, 496, 5], [150, 484, 4], [1040, 486, 4], [350, 498, 3], [470, 160, 4], [780, 120, 3], [960, 200, 4], [1080, 140, 3], [440, 90, 3]].map(([a, b, r], i) => <circle key={i} cx={a} cy={b} r={r} />)}</g>
        </g>
      )}
    </svg>
  );
}
