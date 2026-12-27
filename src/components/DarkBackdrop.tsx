import { useEffect, useRef, type ReactNode } from "react";
import { ShaderBackground } from "@/components/ui/7777";
import { followScroll, smoothstep } from "@/lib/scroll-follow";

type RGB = [number, number, number];

// Near-black greys with the story section's two reds; the second red leans a touch toward orange.
const MESH_COLORS: RGB[] = [
  [0.1, 0.1, 0.105],
  [0.055, 0.055, 0.06],
  [0.1, 0.1, 0.105],
  [0.69, 0.33, 0.3],
  [0.84, 0.45, 0.3],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];

/** Where the red sits at the top of the first section, and where it has travelled by the end of the second. */
const FROM: [number, number] = [-0.3, 0.35];
const TO: [number, number] = [0.45, -0.5];
/** How quickly the background catches up with the scroll position (per second); critically damped. */
const FOLLOW = 5;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * One pinned dark mesh behind the sections it wraps. As the visitor scrolls through them, the red
 * glides from one corner to the other a beat behind the scroll, so it carries across the seam
 * between the sections instead of restarting in each one. desktopTravelFrom (a selector) starts that
 * glide at a later section on desktop, where the sections before it cover the mesh with their own photo.
 */
export function DarkBackdrop({
  children,
  desktopTravelFrom,
  opensOver,
}: {
  children: ReactNode;
  desktopTravelFrom?: string;
  /**
   * The section before this one (a selector). If given, this section arrives as a rounded card with
   * margins at the sides and opens out to the full width as it scrolls up, its first photo settling
   * from a slight zoom, while the section before steps back: it sinks, shrinks a touch and darkens.
   */
  opensOver?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const offset = useRef<[number, number]>([...FROM]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0,
      last = 0,
      bg = -1;

    const frame = (now: number) => {
      raf = 0;
      const box = el.getBoundingClientRect();
      const from =
        desktopTravelFrom && window.innerWidth >= 768 ? el.querySelector(desktopTravelFrom) : null;
      const top = from ? from.getBoundingClientRect().top : box.top;
      const travel = Math.max(1, box.bottom - top - window.innerHeight);
      const target = smoother(clamp01(-top / travel));
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1;
      last = now;
      bg = bg < 0 || reduced.matches ? target : bg + (target - bg) * (1 - Math.exp(-FOLLOW * dt));
      if (Math.abs(target - bg) < 0.0005) bg = target;
      offset.current = [FROM[0] + (TO[0] - FROM[0]) * bg, FROM[1] + (TO[1] - FROM[1]) * bg];
      if (bg !== target) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [desktopTravelFrom]);

  useEffect(() => {
    const el = root.current;
    if (!el || !opensOver) return;
    const photo = el.querySelector<HTMLElement>("#services");
    return followScroll(
      () =>
        Math.min(
          1,
          Math.max(0, (window.innerHeight - el.getBoundingClientRect().top) / window.innerHeight),
        ),
      (v, still) => {
        const back = document.querySelector<HTMLElement>(opensOver);
        const vw = window.innerWidth;
        const open = still ? 1 : smoothstep(0.08, 1, v);
        const side = Math.min(96, Math.max(14, vw * 0.06)) * (1 - open);
        const round = Math.min(44, Math.max(24, vw * 0.032)) * (1 - open);
        el.style.clipPath =
          open >= 0.999 ? "" : `inset(0 ${side.toFixed(1)}px round ${round.toFixed(1)}px)`;
        photo?.style.setProperty("--open-zoom", (1 + 0.12 * (1 - open)).toFixed(4));
        if (back) {
          back.style.setProperty(
            "--rise-y",
            still ? "0px" : `${Math.round(v * 0.2 * window.innerHeight)}px`,
          );
          back.style.setProperty("--open-back", still ? "1" : (1 - 0.05 * v).toFixed(4));
          back.style.setProperty("--rise-dim", still ? "0" : (0.5 * v).toFixed(3));
        }
      },
    );
  }, [opensOver]);

  return (
    <div ref={root} className="dark-backdrop">
      <div className="dark-backdrop-layer" aria-hidden="true">
        <div className="dark-backdrop-pin">
          <ShaderBackground colors={MESH_COLORS} offsetRef={offset} />
        </div>
      </div>
      {children}
    </div>
  );
}
