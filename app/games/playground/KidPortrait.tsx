import { useEffect, useRef } from "react";
import type { KidLook } from "./config";
import { drawKidPortrait } from "./render";

/** A kid's face and shoulders, gently animated. */
export function KidPortrait({ look, size = 120 }: { look: KidLook; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext("2d")!;
    let raf = 0;
    const tick = (t: number) => {
      drawKidPortrait(ctx, look, size, dpr, t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [look, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden />;
}
