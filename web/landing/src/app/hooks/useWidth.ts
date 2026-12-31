import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Width of an element in CSS pixels, measured before the first paint and kept current with a
 * ResizeObserver. Charts use it to draw at their real size, so axis labels stay the same size at every
 * screen width and nothing jumps from the fallback size.
 */
export function useWidth<T extends Element>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const w = ref.current?.getBoundingClientRect().width;
    if (w) setWidth(Math.round(w));
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth((now) => (Math.abs(w - now) > 1 ? Math.round(w) : now));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}
