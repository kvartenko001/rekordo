import { currentLocaleTag } from "@/shared/lib/money";
import { useEffect, useRef, useState } from "react";

/** A number that counts up to its value when it appears (and when the value changes). */
export function useCountUp(target: number, ms = 1100) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now(), a = from.current, b = target;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setV(b); from.current = b; return; }
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      setV(a + (b - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

export function CountUp({ value, format = (n) => Math.round(n).toLocaleString(currentLocaleTag()), ms }: { value: number; format?: (n: number) => string; ms?: number }) {
  const v = useCountUp(value, ms);
  return <>{format(v)}</>;
}

/** true one frame after mount — use it to start CSS transitions from zero. */
export function useAppeared(key?: unknown) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(false);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
    return () => cancelAnimationFrame(id);
  }, [key]);
  return on;
}
