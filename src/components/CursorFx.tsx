import { useEffect } from "react";

/** Letters within this distance of the cursor lift, up to LIFT px, most at the cursor. */
const LIFT_RADIUS = 120;
const LIFT = 9;

/**
 * Desktop cursor touches, for a fine pointer only and never with reduced motion:
 * - letters of titles marked data-lift (split by WordReveal's `letters`) rise near the cursor;
 * - a service card carries a soft light under the cursor (--mx, --my; drawn in CSS).
 * Buttons stay where they are: no magnetic pull. Positions are read before anything is written each
 * frame, and from the resting place (the current lift taken back out), so nothing chases itself.
 */
export function CursorFx() {
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || reduced.matches) return;
    let x = -1e4;
    let y = -1e4;
    let raf = 0;
    const offset = new WeakMap<HTMLElement, [number, number]>();

    const frame = () => {
      raf = 0;
      // Read everything first.
      const letters: { el: HTMLElement; d: number }[] = [];
      for (const title of document.querySelectorAll<HTMLElement>("[data-lift]")) {
        const box = title.getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) continue;
        const near = y > box.top - LIFT_RADIUS && y < box.bottom + LIFT_RADIUS;
        for (const el of title.querySelectorAll<HTMLElement>(".wr-letter")) {
          if (!near) {
            letters.push({ el, d: Infinity });
            continue;
          }
          const r = el.getBoundingClientRect();
          const lift = offset.get(el)?.[1] ?? 0;
          letters.push({
            el,
            d: Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2 - lift)),
          });
        }
      }
      // Then write.
      for (const { el, d } of letters) {
        const k = Math.max(0, 1 - d / LIFT_RADIUS);
        const lift = LIFT * k * k;
        offset.set(el, [0, -lift]);
        el.style.translate = lift > 0.05 ? `0 ${(-lift).toFixed(2)}px` : "";
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      x = event.clientX;
      y = event.clientY;
      const card = (event.target as Element | null)?.closest?.<HTMLElement>(".service-card");
      if (card) {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${Math.round(x - r.left)}px`);
        card.style.setProperty("--my", `${Math.round(y - r.top)}px`);
      }
      schedule();
    };
    const onLeave = () => {
      x = y = -1e4;
      schedule();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", schedule);
    };
  }, []);
  return null;
}
