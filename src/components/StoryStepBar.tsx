import { useEffect, useRef } from "react";
import { sceneProgress } from "@/lib/story-motion";
import { stepTrack } from "@/lib/story-scroll";

/** Seconds each edge of the white pill takes to catch up: the front edge leads, the back one trails. */
const LEAD = 0.06;
const TRAIL = 0.14;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * The step bar at the bottom of the story's video card: 01 · 02 · 03 on the card's dark colour,
 * with a white pill that slides from step to step as the video moves between them. Its front edge
 * leads and its back edge trails, so it stretches a little while travelling and settles back to one
 * step's width. The numbers are drawn twice: white on the card, black on the pill layer, which is
 * clipped to the pill, so each digit turns black exactly where the white covers it.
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
  const bar = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = bar.current;
    const top = pill.current;
    const section = el?.closest<HTMLElement>(".sx");
    if (!el || !top || !section) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let left = -1; // edges, in steps (0 … count)
    let right = -1;
    let lastTime = 0;
    let lastKey = "";

    const frame = (now: number) => {
      raf = 0;
      const range = Math.max(1, section.offsetHeight - window.innerHeight);
      const p = sceneProgress(clamp01(-section.getBoundingClientRect().top / range));
      const still = reduced.matches;
      const at = still ? Math.round(stepTrack(p)) : stepTrack(p);
      // After a pause the first step counts as one frame, so motion always eases in from rest.
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;
      if (left < 0 || still) {
        left = at;
        right = at + 1;
      } else {
        const forward = at > left;
        const fast = 1 - Math.exp(-dt / LEAD);
        const slow = 1 - Math.exp(-dt / TRAIL);
        left += (at - left) * (forward ? slow : fast);
        right += (at + 1 - right) * (forward ? fast : slow);
        if (Math.abs(at - left) < 0.002) left = at;
        if (Math.abs(at + 1 - right) < 0.002) right = at + 1;
      }
      const w = el.clientWidth;
      const seg = w / count;
      const key = `${Math.round(left * seg * 10)}|${Math.round(right * seg * 10)}|${w}`;
      if (key !== lastKey) {
        lastKey = key;
        top.style.clipPath = `inset(0 ${(w - right * seg).toFixed(1)}px 0 ${(left * seg).toFixed(1)}px round var(--sx-pill-r))`;
      }
      if (left !== at || right !== at + 1) schedule();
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
    // The card changes width as the video moves; keep the pill on its step.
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

  const labels = Array.from({ length: count }, (_, i) => String(i + 1).padStart(2, "0"));
  return (
    <div ref={bar} className="sx-bar">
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
  );
}
