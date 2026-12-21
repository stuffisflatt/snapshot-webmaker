import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { openContact } from "@/components/ContactSheet";
import { useSwipe } from "@/components/useSwipe";
import { ArrowUpRight, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SwapText } from "@/components/HeroHeader";
import { CONFIG } from "@/lib/clinic";

// Doctor profiles come from the clinic config (src/clinics/<clinic>.json), shown in its
// doctorShowcaseOrder when given. creds: [university, year] · certification · languages spoken.
const DOCTORS = (CONFIG.doctorShowcaseOrder ?? CONFIG.doctors.map((_, i) => i))
  .map((i) => CONFIG.doctors[i]!)
  .map((doctor) => ({ ...doctor, creds: [...doctor.education, doctor.languages.join(" · ")] }));

const pad = (n: number) => String(n).padStart(2, "0");

export type Dir = "next" | "prev";

export function Arrow() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 12h15m-6-6 6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Keeps the outgoing value on screen just long enough to roll it away. */
function useHandover<T>(value: T, ms = 1100) {
  const [state, setState] = useState({ current: value, previous: null as T | null, turn: 0 });
  useEffect(() => {
    if (Object.is(value, state.current)) return;
    setState((s) => ({ current: value, previous: s.current, turn: s.turn + 1 }));
    const timer = window.setTimeout(() => setState((s) => ({ ...s, previous: null })), ms);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return state;
}

function RollLine({
  text,
  mode,
  byWord,
  delay,
}: {
  text: string;
  mode: "static" | "in" | "out";
  byWord?: boolean | undefined;
  delay: number;
}) {
  let index = 0,
    key = 0;
  const words = text.split(" ");
  return (
    <span className="roll-line" data-mode={mode} aria-hidden={mode === "out" || undefined}>
      {words.map((word, w) => {
        const wordIndex = index;
        const chars = (word.match(/./gu) ?? []).map((char) => {
          const i = byWord ? w : index++;
          return (
            <span
              key={key++}
              className="roll-char"
              style={{ "--i": i, "--d": `${delay}ms` } as CSSProperties}
            >
              {char}
            </span>
          );
        });
        if (byWord) index = wordIndex + 1;
        return (
          <span key={w}>
            {w > 0 && " "}
            <span className="roll-word">{chars}</span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * The hero's rotating-text motion applied to any text: letters (or words, for long copy) roll
 * out through a mask while the new text rolls in behind them, staggered left to right.
 */
export function Roll({
  text,
  dir,
  byWord,
  delay = 0,
}: {
  text: string;
  dir: Dir;
  byWord?: boolean;
  delay?: number;
}) {
  const { current, previous, turn } = useHandover(text);
  return (
    <span className="roll" data-dir={dir}>
      <RollLine
        key={`in-${turn}`}
        text={current}
        mode={turn ? "in" : "static"}
        byWord={byWord}
        delay={delay}
      />
      {previous !== null && (
        <RollLine key={`out-${turn}`} text={previous} mode="out" byWord={byWord} delay={0} />
      )}
    </span>
  );
}

/**
 * Each portrait is its own card: the old card flies off while the next comes into its place. On phones
 * each card also carries that doctor's stat chips, language tag and arrows, so they leave and arrive
 * with their photo instead of vanishing (`overlay` draws them; `live` is false on the outgoing card).
 */
function PhotoRoll({
  index,
  dir,
  overlay,
  onSwipe,
}: {
  index: number;
  dir: Dir;
  overlay: (i: number, live: boolean) => ReactNode;
  onSwipe: (step: 1 | -1) => void;
}) {
  const { current, previous, turn } = useHandover(index);
  const swipe = useSwipe(onSwipe);
  const card = (i: number, mode: string, live: boolean) => (
    <figure
      key={`${mode}-${turn}`}
      className="doc-card"
      data-mode={mode}
      aria-hidden={!live || undefined}
    >
      <div className="doc-card-clip">
        <img
          loading="lazy"
          decoding="async"
          src={DOCTORS[i]!.photo}
          alt={live ? DOCTORS[i]!.name : ""}
          width={800}
          height={898}
        />
      </div>
      {overlay(i, live)}
    </figure>
  );
  return (
    <div className="doc-photo" data-dir={dir} {...swipe}>
      {card(current, turn ? "in" : "static", true)}
      {previous !== null && card(previous, "out", false)}
    </div>
  );
}

export function DoctorShowcase({ onBook }: { onBook: (doctor: string) => void }) {
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<Dir>("next");
  const doctor = DOCTORS[index]!;
  const last = DOCTORS.length - 1;
  const go = (to: number) => {
    if (to < 0 || to > last || to === index) return;
    setDir(to > index ? "next" : "prev");
    setIndex(to);
  };
  // Phones: what sits on the photo travels with it. The live card gets working arrows; the outgoing
  // card keeps a still copy of its own, so nothing pops out of place mid-swap.
  const overlay = (i: number, live: boolean) => {
    const d = DOCTORS[i]!;
    return (
      <div className="doc-card-over">
        <ul className="doc-stats doc-card-stats">
          {d.stats.map((stat, s) => (
            <li key={s} className="doc-chip">
              {stat}
            </li>
          ))}
        </ul>
        <p className="doc-langs doc-card-langs">
          {d.creds[2]!.split(" · ").map((lang, l) => (
            <span key={l}>
              {l > 0 && <span className="doc-langs-bar">|</span>}
              {lang}
            </span>
          ))}
        </p>
        <div className="doc-nav doc-card-nav">
          <button
            type="button"
            className="doc-arrow doc-prev"
            tabIndex={live ? 0 : -1}
            onClick={live ? () => go(i - 1) : undefined}
            aria-label="Նախորդ բժիշկը"
            data-shown={i > 0}
            disabled={!live || i === 0}
          >
            <span className="doc-next-arrows">
              <Arrow />
              <Arrow />
            </span>
          </button>
          <button
            type="button"
            className="doc-arrow doc-next"
            tabIndex={live ? 0 : -1}
            onClick={live ? () => go(i + 1) : undefined}
            aria-label="Հաջորդ բժիշկը"
            data-shown={i < last}
            disabled={!live || i === last}
          >
            <span className="doc-next-arrows">
              <Arrow />
              <Arrow />
            </span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <section
      id="doctors"
      className="doc"
      aria-roledescription="carousel"
      aria-label="Մեր բժիշկները"
    >
      <div className="doc-grid">
        <div className="doc-intro">
          <h2 className="doc-name">
            <span className="doc-title">Բժ․</span>
            <Roll text={doctor.name} dir={dir} />
          </h2>
          <p className="doc-role">
            <Roll text={doctor.role} dir={dir} delay={60} />
          </p>
          <ul className="doc-stats" aria-label="Փորձ">
            {doctor.stats.map((stat, i) => (
              <li key={i} className="doc-chip">
                <Roll text={stat} dir={dir} delay={120 + i * 50} />
              </li>
            ))}
          </ul>
          <p className="doc-line">
            <Roll text={doctor.line} dir={dir} byWord delay={90} />
          </p>
        </div>
        <div className="doc-specs">
          <p className="doc-caption">(Մասնագիտացում)</p>
          <ul>
            {[0, 1, 2].map((i) => (
              <li key={i}>
                <Roll text={doctor.specs[i] ?? ""} dir={dir} delay={90 + i * 50} />
              </li>
            ))}
          </ul>
        </div>
        <PhotoRoll index={index} dir={dir} overlay={overlay} onSwipe={(step) => go(index + step)} />
        <div className="doc-creds">
          <p className="doc-caption">(Կրթություն և լեզուներ)</p>
          <ul>
            {doctor.creds.slice(0, 2).map((cred, i) => (
              <li key={i}>
                <Roll text={cred} dir={dir} delay={80 + i * 50} />
              </li>
            ))}
          </ul>
          <p className="doc-langs" aria-label={doctor.creds[2]}>
            {doctor.creds[2]!.split(" · ").map((lang, i) => (
              <span key={i} aria-hidden="true">
                {i > 0 && <span className="doc-langs-bar">|</span>}
                {lang}
              </span>
            ))}
          </p>
        </div>
        <div className="doc-actions">
          <Button
            variant="ghost"
            className="clinic-hero-cta clinic-hero-cta-book doc-book"
            onClick={() => onBook(doctor.name)}
          >
            <SwapText text="Ընտրել մասնագետին" hover="Ընտրել ժամը" />
            <ArrowUpRight />
          </Button>
          <Button
            asChild
            variant="ghost"
            className="clinic-hero-cta clinic-hero-cta-call doc-contact"
          >
            <a
              href="#contact"
              onClick={(event) => {
                event.preventDefault();
                openContact();
              }}
            >
              <Phone />
              <SwapText text="Կապ մեզ հետ" hover="Գրել կամ զանգել" />
              <ArrowUpRight />
            </a>
          </Button>
        </div>
        <div className="doc-foot">
          <p className="doc-count" aria-live="polite">
            <Roll text={pad(index + 1)} dir={dir} />/{pad(DOCTORS.length)}
          </p>
          {/* Back appears from the second profile; forward disappears on the last, leaving only back. */}
          <div className="doc-nav">
            <button
              type="button"
              className="doc-arrow doc-prev"
              onClick={() => go(index - 1)}
              aria-label="Նախորդ բժիշկը"
              data-shown={index > 0}
              disabled={index === 0}
            >
              <span className="doc-next-arrows">
                <Arrow />
                <Arrow />
              </span>
            </button>
            <button
              type="button"
              className="doc-arrow doc-next"
              onClick={() => go(index + 1)}
              aria-label="Հաջորդ բժիշկը"
              data-shown={index < last}
              disabled={index === last}
            >
              <span className="doc-next-arrows">
                <Arrow />
                <Arrow />
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
