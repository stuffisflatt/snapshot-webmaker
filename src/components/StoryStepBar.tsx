import { useEffect, useRef } from "react";
import { stepGlide, stepLine } from "@/lib/story-scroll";

/** Seconds the pill's back edge takes to catch up with its front edge (a short stretch in motion). */
const TRAIL = 0.09;

/**
 * The step bar at the bottom of the story's video card: a compact 01 · 02 · 03 group on the left
 * and a progress line filling the rest of the bar. The white pill in the group follows the scroll
 * directly, from the moment the section's top reaches the middle of the screen; it arrives on 02
 * and 03 exactly when those steps come to rest and moves with every bit of scroll in between
 * (stepGlide). Its front edge is glued to the scroll; only the back edge trails for a moment, so
 * it stretches a little while moving and closes up when the scroll stops. The numbers are drawn
 * twice (white on the card, black on a pill layer clipped to the pill), so each digit turns black
 * exactly where the white covers it.
 *
 * With reduced motion the pill sits on the current step and does not stretch.
 */
export function StoryStepBar({
  count,
  step,
  onStep,
}: {
  count: number;
  step: number;
  onStep: (i: number) => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const current = useRef(step);
  current.current = step;

  useEffect(() => {
    const el = group.current;
    const top = pill.current;
    const line = fill.current;
    const section = el?.closest<HTMLElement>(".sx");
    if (!el || !top || !line || !section) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let back = -1; // the trailing edge, in steps
    let lastTime = 0;
    let lastKey = "";

    const frame = (now: number) => {
      raf = 0;
      const vh = window.innerHeight;
      const range = Math.max(1, section.offsetHeight - vh);
      const scrolled = vh * 0.5 - section.getBoundingClientRect().top;
      const still = reduced.matches;
      const at = still ? current.current : stepGlide(scrolled, vh, range);
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;
      if (back < 0 || still) back = at;
      else {
        back += (at - back) * (1 - Math.exp(-dt / TRAIL));
        if (Math.abs(at - back) < 0.002) back = at;
      }
      const w = el.clientWidth;
      const seg = w / count;
      const left = Math.min(at, back) * seg;
      const right = (Math.max(at, back) + 1) * seg;
      const lineTo = still ? (current.current + 1) / count : stepLine(scrolled, vh, range);
      const key = `${Math.round(left * 10)}|${Math.round(right * 10)}|${w}|${Math.round(lineTo * 1000)}`;
      if (key !== lastKey) {
        lastKey = key;
        top.style.clipPath = `inset(0 ${(w - right).toFixed(1)}px 0 ${left.toFixed(1)}px round var(--sx-pill-r))`;
        line.style.transform = `scaleX(${lineTo.toFixed(4)})`;
      }
      if (back !== at) schedule();
      else lastTime = 0;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const reset = () => {
      lastKey = "";
      schedule();
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", reset);
    reduced.addEventListener("change", reset);
    const ro = new ResizeObserver(reset);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", reset);
      reduced.removeEventListener("change", reset);
      ro.disconnect();
    };
  }, [count]);

  // With reduced motion the pill only changes when the step does.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      window.dispatchEvent(new Event("scroll"));
  }, [step]);

  const labels = Array.from({ length: count }, (_, i) => String(i + 1).padStart(2, "0"));
  return (
    <div className="sx-bar">
      <div ref={group} className="sx-bar-group">
        <div className="sx-bar-row">
          {labels.map((label, i) => (
            <button
              key={label}
              type="button"
              className="sx-bar-step"
              aria-label={`Քայլ ${i + 1}`}
              aria-current={i === step ? "step" : undefined}
              onClick={() => onStep(i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div ref={pill} className="sx-bar-pill" aria-hidden="true">
          {labels.map((label) => (
            <span key={label} className="sx-bar-step">
              {label}
            </span>
          ))}
        </div>
      </div>
      <span className="sx-bar-line" aria-hidden="true">
        <span ref={fill} className="sx-bar-fill" />
      </span>
    </div>
  );
}
