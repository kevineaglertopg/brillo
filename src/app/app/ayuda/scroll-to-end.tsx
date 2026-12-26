'use client';

import { useEffect, useRef } from 'react';

/** Brings the end of the conversation into view when a message is added, not when the page is first opened. */
export function ScrollToEnd({ count }: { count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(count);
  useEffect(() => {
    if (last.current === count) return;
    last.current = count;
    ref.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [count]);
  return <div ref={ref} aria-hidden />;
}
