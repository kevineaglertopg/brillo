'use client';

import { useEffect } from 'react';

/**
 * Marks every [data-reveal] element as seen once it scrolls into view; the motion itself is in globals.css.
 * Put data-reveal on elements that keep their React key when the language changes, or they would never be marked.
 */
export function RevealOnScroll() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute('data-seen', '');
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -18% 0px' },
    );
    document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}
