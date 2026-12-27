import { useEffect, useRef } from "react";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Strong ease-out: the edge opens quickly, then settles flat. */
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const r = (x: number) => Math.round(x * 10) / 10;

/**
 * The section that holds this edge rises over the one before it with a curved top. The curve
 * starts as a narrow hump in the middle, then widens and flattens to a straight line by the time
 * the section reaches the top of the screen. Meanwhile the section underneath sinks back: it moves
 * down a little (so it scrolls away more slowly), its film zooms in slightly and it darkens.
 *
 * Everything is tied to scroll position, so scrolling back plays it in reverse. With reduced
 * motion the edge is straight and nothing sinks.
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
    let last = -1;

    const frame = () => {
      raf = 0;
      const prev = document.querySelector<HTMLElement>(under);
      const vh = window.innerHeight;
      const t = clamp01((vh - host.getBoundingClientRect().top) / (vh * 0.92));
      const still = reduced.matches;
      const key = still ? -2 : Math.round(t * 2000);
      if (key === last) return;
      last = key;

      // Hump half-width grows from 15% to past the edges, slowly at first so it reads as a hump; its height pops up in the first few
      // pixels of scroll (so nothing covers the hero at rest) and then flattens to zero.
      const e = still ? 1 : easeOut(t);
      const w = 180 + 740 * t ** 1.4;
      const h = still ? 0 : 100 * Math.min(1, t / 0.1) * (1 - e) ** 1.1;
      const top = 100 - h;
      const x0 = 500 - w;
      const x1 = 500 + w;
      shape.setAttribute(
        "d",
        `M-10 101 L${r(x0)} 101 C${r(500 - w * 0.42)} 101 ${r(500 - w * 0.5)} ${r(top)} 500 ${r(top)} ` +
          `C${r(500 + w * 0.5)} ${r(top)} ${r(500 + w * 0.42)} 101 ${r(x1)} 101 L1010 101 Z`,
      );
      edge.style.visibility = h < 0.2 ? "hidden" : "";

      if (prev) {
        prev.style.setProperty("--rise-y", still ? "0px" : `${r(t * sink * vh)}px`);
        prev.style.setProperty("--rise-zoom", still ? "1" : (1 + 0.06 * t).toFixed(4));
        prev.style.setProperty("--rise-dim", still ? "0" : (dim * t).toFixed(3));
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduced.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", schedule);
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
