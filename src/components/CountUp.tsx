import { useEffect, useRef } from "react";

const NUMBER = /\d[\d\s.,]*\d|\d/;

/** Formats `value` like `sample`: same decimals, same space between thousands ("2 500"). */
function formatLike(sample: string, value: number): string {
  const decimals = /[.,](\d+)$/.exec(sample)?.[1]?.length ?? 0;
  const fixed = value.toFixed(decimals);
  if (!/\d\s\d/.test(sample)) return fixed;
  const [whole = "", frac] = fixed.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return frac ? `${grouped}.${frac}` : grouped;
}

/**
 * Text whose first number counts up from zero the first time it scrolls into view ("147+",
 * "4.8", "25+ տարի փորձ"); the rest of the text stays as it is. The final text is in the page from
 * the start (server render, no-JS, screen readers) and a hidden copy holds its width, so nothing
 * shifts while the digits change. Text without a number, and reduced motion, render plainly.
 */
export function CountUp({
  text,
  delay = 0,
  duration = 1100,
}: {
  text: string;
  delay?: number;
  duration?: number;
}) {
  const live = useRef<HTMLSpanElement>(null);
  const match = NUMBER.exec(text);

  useEffect(() => {
    const el = live.current;
    if (!el || !match) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const raw = match[0];
    const target = Number(raw.replace(/\s/g, "").replace(",", "."));
    if (!Number.isFinite(target) || target === 0) return;
    let raf = 0;
    let timer = 0;
    el.textContent = formatLike(raw, 0);
    const run = () => {
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - (1 - t) ** 3;
        el.textContent = formatLike(raw, target * eased);
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        timer = window.setTimeout(run, delay);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      el.textContent = raw;
    };
    // The text is static per render; match is derived from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, delay, duration]);

  if (!match) return <>{text}</>;
  const before = text.slice(0, match.index);
  const after = text.slice(match.index + match[0].length);
  return (
    <>
      {before}
      <span className="count-up">
        <span className="count-up-ghost" aria-hidden="true">
          {match[0]}
        </span>
        <span ref={live} className="count-up-live">
          {match[0]}
        </span>
      </span>
      {after}
    </>
  );
}
