'use client';

import { useEffect, useRef, useState } from 'react';
import { formatCLP } from '@/core/pricing';

/** A price that counts to its new value when it changes. Screen readers only get the final value. */
export function RollingPrice({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let id = 0;
    const step = (now: number) => {
      const p = still ? 1 : Math.min(1, Math.max(0, now - start) / 420);
      current.current = p === 1 ? value : Math.round((from + (value - from) * (1 - (1 - p) ** 3)) / 10) * 10;
      setShown(current.current);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <span className={className}>
      <span aria-hidden>{formatCLP(shown)}</span>
      <span className="sr-only">{formatCLP(value)}</span>
    </span>
  );
}
