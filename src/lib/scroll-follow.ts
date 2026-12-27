export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/**
 * Calls `apply` with a scroll-linked value that chases `measure()` through a short damped follower
 * (`lag` seconds), so fast scrolling eases into place instead of snapping. Scrolling back plays it
 * in reverse. With reduced motion `still` is true and the value is exact; `apply` should then show
 * the finished state. Returns a cleanup function.
 */
export function followScroll(
  measure: () => number,
  apply: (value: number, still: boolean) => void,
  lag = 0.14,
): () => void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0;
  let shown = -1;
  let lastTime = 0;
  let lastKey = -1;

  const frame = (now: number) => {
    raf = 0;
    const target = measure();
    const still = reduced.matches;
    // After a pause the first step counts as one frame, so motion always eases in from rest.
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;
    shown = shown < 0 || still ? target : shown + (target - shown) * (1 - Math.exp(-dt / lag));
    if (Math.abs(target - shown) < 0.0008) shown = target;
    const key = still ? -2 : Math.round(shown * 4000);
    if (key !== lastKey) {
      lastKey = key;
      apply(shown, still);
    }
    if (shown !== target) schedule();
    else lastTime = 0;
  };
  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const reset = () => {
    lastKey = -1;
    schedule();
  };
  schedule();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", reset);
  reduced.addEventListener("change", reset);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", reset);
    reduced.removeEventListener("change", reset);
  };
}
