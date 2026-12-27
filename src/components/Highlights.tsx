import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SwapText } from "@/components/HeroHeader";
import { CONFIG } from "@/lib/clinic";
import { clamp01, easeOutCubic, followScroll } from "@/lib/scroll-follow";

// Before/after photos from the clinic config. A square with a "before" slides its "after" photo
// aside to reveal it. While results.sample is true, each photo carries the "Նմուշ" (sample) tag.
const RESULTS = CONFIG.results.items;

/** Where each photo of the 2×2 grid starts: which way it is pushed out (x, y) and its tilt. */
const SPREAD: [number, number, number][] = [
  [-1, -1, -7],
  [1, -1, 6],
  [-1, 1, 5],
  [1, 1, -6],
];

/**
 * As the results scroll in, the photos start spread apart and tilted and glide together into the
 * grid, one a beat after another; the copy beside them drifts up into place. Tied to scroll, so it
 * plays back in reverse. Nothing moves with reduced motion.
 */
function useGather(section: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const sec = section.current;
    const grid = sec?.querySelector<HTMLElement>(".hl-grid");
    if (!sec || !grid) return;
    const photos = [...grid.querySelectorAll<HTMLElement>(".hl-photo")];
    const copy = sec.querySelector<HTMLElement>(".hl-copy");
    return followScroll(
      () =>
        clamp01(
          (window.innerHeight - grid.getBoundingClientRect().top) / (window.innerHeight * 0.75),
        ),
      (v, still) => {
        const sizes = photos.map((p) => p.offsetWidth);
        photos.forEach((p, i) => {
          const k = still ? 0 : 1 - easeOutCubic(clamp01((v - i * 0.07) / 0.79));
          const [dx, dy, tilt] = SPREAD[i % 4]!;
          const size = sizes[i] ?? 0;
          p.style.transform =
            k < 0.001
              ? ""
              : `translate3d(${(dx * size * 0.5 * k).toFixed(1)}px, ${(dy * size * 0.36 * k).toFixed(1)}px, 0) rotate(${(tilt * k).toFixed(2)}deg) scale(${(1 - 0.12 * k).toFixed(4)})`;
        });
        if (copy) {
          const k = still ? 0 : 1 - easeOutCubic(v);
          copy.style.transform = k < 0.001 ? "" : `translate3d(0, ${(48 * k).toFixed(1)}px, 0)`;
        }
      },
      0.12,
    );
  }, [section]);
}

/** Adds data-in once the element is a fifth of the way into view, so its children can rise in. */
export function useRevealOnce<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          el.dataset["in"] = "true";
          io.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

/** Results: a 2×2 grid of before/after photos on the left, the story of the results on the right. */
export function Highlights({ onBook }: { onBook: () => void }) {
  const ref = useRevealOnce<HTMLElement>();
  useGather(ref);
  return (
    <section ref={ref} id="results" className="hl dark-sec" aria-labelledby="results-title">
      <div className="dark-inner hl-layout">
        <ul className="hl-grid" aria-label="Արդյունքների օրինակներ">
          {RESULTS.map((item, i) => (
            <li
              key={item.after}
              className="hl-card dark-rise"
              style={{ "--i": i } as CSSProperties}
            >
              <figure
                className="hl-photo"
                data-pair={item.before ? (i % 2 ? "right" : "left") : undefined}
                aria-label={item.alt}
                role="img"
              >
                {item.before && (
                  <img
                    className="hl-before"
                    src={item.before}
                    alt=""
                    width={1024}
                    height={1024}
                    loading="lazy"
                    decoding="async"
                  />
                )}
                <img
                  className="hl-after"
                  src={item.after}
                  alt=""
                  width={1024}
                  height={1024}
                  loading="lazy"
                  decoding="async"
                />
                {item.before && <span className="hl-tag hl-tag-before">Առաջ</span>}
                {item.before && <span className="hl-tag hl-tag-after">Հիմա</span>}
                {CONFIG.results.sample && <span className="hl-sample">Նմուշ</span>}
              </figure>
            </li>
          ))}
        </ul>
        <div className="hl-copy">
          <p className="dark-caption dark-rise" style={{ "--i": 1 } as CSSProperties}>
            (Արդյունքներ)
          </p>
          <h2
            id="results-title"
            className="dark-title dark-rise"
            style={{ "--i": 2 } as CSSProperties}
          >
            Ժպիտներ՝ <span className="dark-title-serif">առաջ և հետո</span>
          </h2>
          <p className="dark-lede dark-rise" style={{ "--i": 3 } as CSSProperties}>
            {CONFIG.results.lede}
          </p>
          <Button
            variant="ghost"
            className="clinic-hero-cta clinic-hero-cta-book dark-rise"
            style={{ "--i": 4 } as CSSProperties}
            onClick={onBook}
          >
            <SwapText text="Սկսել խորհրդատվությունից" hover="Ընտրել ժամը" />
            <ArrowUpRight />
          </Button>
        </div>
      </div>
    </section>
  );
}
