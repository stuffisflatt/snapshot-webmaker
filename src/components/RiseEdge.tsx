import { useEffect, useRef } from "react";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Strong ease-out: the edge opens quickly, then settles flat. */
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const r = (x: number) => Math.round(x * 10) / 10;
/** How long the curve takes to catch up with the scroll (seconds). Keeps fast flicks soft. */
const LAG = 0.16;

/**
 * The section that holds this edge rises over the one before it with a curved top. The curve
 * starts as a wide, low hump in the middle, then widens and flattens to a straight line by the time
 * the section reaches the top of the screen. Meanwhile the section underneath sinks back: it moves
 * down a little (so it scrolls away more slowly), its film zooms in slightly and it darkens.
 *
 * The sinking follows the scroll exactly. The curve's shape follows it through a short damped
 * follower, so a fast scroll cannot snap it into a sharp bend. With reduced motion the edge is
 * straight and nothing sinks.
 */
export function RiseEdge({
  under,
  fill,
  sink = 0.26,
  dim = 0.42,
}: {
  /** The section being covered. It gets --rise-y, --rise-zoom and --rise-dim to style itself. */
  under: string;
  /** The rising section's colour at its very top. */
  fill: string;
  /** How far the covered section moves down, as a share of the screen height. */
  sink?: number;
  /** How dark the covered section gets at the end. */
  dim?: number;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);

  useEffect(() => {
    const edge = svg.current;
    const shape = path.current;
    const host = edge?.parentElement;
    if (!edge || !shape || !host) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let shown = -1; // the curve's own progress, chasing the scroll
    let lastKey = "";
    let lastTime = 0;

    const frame = (now: number) => {
      raf = 0;
      const prev = document.querySelector<HTMLElement>(under);
      const vh = window.innerHeight;
      const t = clamp01((vh - host.getBoundingClientRect().top) / (vh * 0.92));
      const still = reduced.matches;

      // After a pause the first step counts as one frame, so motion always eases in from rest.
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;
      shown = shown < 0 || still ? t : shown + (t - shown) * (1 - Math.exp(-dt / LAG));
      if (Math.abs(t - shown) < 0.0008) shown = t;

      // A wide hump whose height eases in over the first stretch of scroll (so nothing covers the
      // hero at rest and nothing pops) and then flattens to zero as it widens past the edges.
      const s = shown;
      const w = 230 + 690 * s ** 1.3;
      const h = still ? 0 : 100 * smoothstep(0, 0.2, s) * (1 - easeOut(s)) ** 1.1;
      const top = 100 - h;
      const key = `${Math.round(s * 4000)}|${Math.round(t * 2000)}|${still}`;
      if (key !== lastKey) {
        lastKey = key;
        shape.setAttribute(
          "d",
          `M-10 101 L${r(500 - w)} 101 C${r(500 - w * 0.4)} 101 ${r(500 - w * 0.52)} ${r(top)} 500 ${r(top)} ` +
            `C${r(500 + w * 0.52)} ${r(top)} ${r(500 + w * 0.4)} 101 ${r(500 + w)} 101 L1010 101 Z`,
        );
        edge.style.visibility = h < 0.2 ? "hidden" : "";
        if (prev) {
          prev.style.setProperty("--rise-y", still ? "0px" : `${r(t * sink * vh)}px`);
          prev.style.setProperty("--rise-zoom", still ? "1" : (1 + 0.06 * t).toFixed(4));
          prev.style.setProperty("--rise-dim", still ? "0" : (dim * t).toFixed(3));
        }
      }
      if (shown !== t) schedule();
      else lastTime = 0;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const resize = () => {
      lastKey = "";
      schedule();
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize);
    reduced.addEventListener("change", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      reduced.removeEventListener("change", resize);
    };
  }, [under, sink, dim]);

  return (
    <svg
      ref={svg}
      className="rise-edge"
      viewBox="0 0 1000 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path ref={path} fill={fill} />
    </svg>
  );
}
