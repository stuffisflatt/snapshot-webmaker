import { useEffect, useRef } from "react";
import { clamp01, easeOutCubic, followScroll } from "@/lib/scroll-follow";

const WORD = "Alphastom";

/**
 * The clinic's name, very large, at the very bottom of the page, cut off by the page's lower edge.
 * As the visitor reaches the end, its letters rise into place one after another, tied to scroll.
 * Decorative (the name is already on the page), so hidden from screen readers. Reduced motion
 * shows it in place.
 */
export function Signature() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const letters = [...el.querySelectorAll<HTMLElement>(".signature-letter")];
    const n = letters.length;
    return followScroll(
      () => clamp01((window.innerHeight - el.getBoundingClientRect().top) / el.offsetHeight),
      (v, still) => {
        letters.forEach((letter, i) => {
          const start = (i / n) * 0.45;
          const k = still ? 0 : 1 - easeOutCubic(clamp01((v - start) / 0.55));
          letter.style.transform = k < 0.001 ? "" : `translate3d(0, ${(k * 70).toFixed(2)}%, 0)`;
        });
      },
      0.12,
    );
  }, []);

  return (
    <div ref={root} className="signature" aria-hidden="true">
      {Array.from(WORD).map((ch, i) => (
        <span key={i} className="signature-letter">
          {ch}
        </span>
      ))}
    </div>
  );
}
