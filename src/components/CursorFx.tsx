import { useEffect } from "react";

/** Buttons that lean toward the cursor when it comes close. */
const MAGNETIC = ".clinic-hero-cta-book, .contact-section .btn-white, .nav-book";
/** How far around a button the pull reaches, how strongly it follows, and its cap (px). */
const REACH = 48;
const PULL = 0.22;
const MAX_PULL = 8;
/** Letters within this distance of the cursor lift, up to LIFT px, most at the cursor. */
const LIFT_RADIUS = 120;
const LIFT = 9;

const cap = (v: number, m: number) => Math.max(-m, Math.min(m, v));
/** Share of the remaining distance a button covers each frame (a soft spring, ~150 ms). */
const EASE = 0.22;

/**
 * Desktop cursor touches, for a fine pointer only and never with reduced motion:
 * - booking buttons lean a few pixels toward a nearby cursor and spring back when it leaves;
 * - letters of titles marked data-lift (split by WordReveal's `letters`) rise near the cursor;
 * - a service card carries a soft light under the cursor (--mx, --my; drawn in CSS).
 * Positions are read before anything is written each frame, and from the resting place (the
 * current offset taken back out), so nothing chases itself.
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
    let moving = false;

    const frame = () => {
      raf = 0;
      moving = false;
      // Read everything first.
      const buttons = [...document.querySelectorAll<HTMLElement>(MAGNETIC)].map((el) => {
        const r = el.getBoundingClientRect();
        const [ox, oy] = offset.get(el) ?? [0, 0];
        return { el, r, cx: r.left + r.width / 2 - ox, cy: r.top + r.height / 2 - oy };
      });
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
      for (const { el, r, cx, cy } of buttons) {
        const dx = x - cx;
        const dy = y - cy;
        const inside = Math.abs(dx) < r.width / 2 + REACH && Math.abs(dy) < r.height / 2 + REACH;
        const goal = inside ? [cap(dx * PULL, MAX_PULL), cap(dy * PULL, MAX_PULL)] : [0, 0];
        const [ox, oy] = offset.get(el) ?? [0, 0];
        let next: [number, number] = [ox + (goal[0]! - ox) * EASE, oy + (goal[1]! - oy) * EASE];
        if (Math.abs(next[0] - goal[0]!) < 0.05 && Math.abs(next[1] - goal[1]!) < 0.05)
          next = [goal[0]!, goal[1]!];
        else moving = true;
        offset.set(el, next);
        el.style.translate =
          next[0] || next[1] ? `${next[0].toFixed(2)}px ${next[1].toFixed(2)}px` : "";
      }
      for (const { el, d } of letters) {
        const k = Math.max(0, 1 - d / LIFT_RADIUS);
        const lift = LIFT * k * k;
        offset.set(el, [0, -lift]);
        el.style.translate = lift > 0.05 ? `0 ${(-lift).toFixed(2)}px` : "";
      }
      if (moving) schedule();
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
