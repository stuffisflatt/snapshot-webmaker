import { createElement, useEffect, type CSSProperties, type DependencyList } from "react";

/**
 * Marks every [data-reveal] block with data-in once a fifth of it is on screen (with a slight
 * lower-viewport bias), then stops watching it: the reveal plays once, never on every pass.
 * Pass deps when the blocks are replaced without the page remounting (one category page to the next).
 */
export function useScrollReveal(deps: DependencyList = []) {
  useEffect(() => {
    const blocks = document.querySelectorAll<HTMLElement>("[data-reveal]");
    if (!("IntersectionObserver" in window)) {
      blocks.forEach((b) => (b.dataset["in"] = "true"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          (entry.target as HTMLElement).dataset["in"] = "true";
          io.unobserve(entry.target);
        }),
      { threshold: 0.2, rootMargin: "0px 0px -10% 0px" },
    );
    blocks.forEach((b) => io.observe(b));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** A heading whose words fade and rise into place one after another (staggered word reveal). */
/** Letters of a word, each Armenian stress or question mark (՛ ՜ ՞) kept with the letter it sits on. */
function letterGroups(word: string): string[] {
  const out: string[] = [];
  for (const ch of word) {
    if (/[\u055B-\u055F]/.test(ch) && out.length) out[out.length - 1] += ch;
    else out.push(ch);
  }
  return out;
}

export function WordReveal({
  text,
  as = "h2",
  className = "",
  delay = 0,
  letters = false,
}: {
  text: string;
  as?: "h1" | "h2" | "h3" | "p";
  className?: string;
  delay?: number;
  /** Also split each word into letters, so they can rise one by one near the cursor (CursorFx). */
  letters?: boolean;
}) {
  const words = text.split(" ");
  return createElement(
    as,
    {
      className: `word-reveal ${className}`,
      "aria-label": text,
      "data-lift": letters || undefined,
    },
    words.map((word, i) => (
      <span key={i} aria-hidden="true">
        <span className="word-reveal-word" style={{ "--word-index": i + delay } as CSSProperties}>
          {letters
            ? letterGroups(word).map((ch, j) => (
                <span key={j} className="wr-letter">
                  {ch}
                </span>
              ))
            : word}
        </span>
        {i < words.length - 1 && " "}
      </span>
    )),
  );
}

/** Stagger index for a .rise element. */
export const riseStyle = (i: number) => ({ "--i": i }) as CSSProperties;
