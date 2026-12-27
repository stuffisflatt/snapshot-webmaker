import { CountUp } from "@/components/CountUp";
import { media } from "@/lib/frame-groups";
import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import { MobileNav } from "@/components/MobileNav";
import { openContact } from "@/components/ContactSheet";
import { ArrowUpRight, CalendarCheck, Phone } from "lucide-react";
import { CLINIC, CONFIG, fill } from "@/lib/clinic";
import { HeroDots } from "./HeroDots";
import { ShaderBackground } from "@/components/ui/7777";
import NavHeader from "@/components/ui/nav-header";

function SwapLine({ text }: { text: string }) {
  return (
    <span className="swap-line" aria-hidden="true">
      {[...text].map((char, i) => (
        <span key={i} className="swap-char" style={{ "--i": i } as CSSProperties}>
          {char}
        </span>
      ))}
    </span>
  );
}

export function SwapText({ text, hover }: { text: string; hover: string }) {
  return (
    <span className="swap">
      <span className="sr-only">{text}</span>
      <SwapLine text={text} />
      <SwapLine text={hover} />
    </span>
  );
}

const TAGLINES = CONFIG.hero.taglines;

/** The clinic name set as the hero headline: swash initial, two halves, small subline. */
function HeadlineRow() {
  const h = CONFIG.headline;
  return (
    <span
      className={`hl-row${h.center ? " hl-center" : ""}`}
      style={
        {
          ...(h.scale ? { "--hl-scale": h.scale } : {}),
          ...(h.shift ? { position: "relative", left: `${h.shift}px` } : {}),
        } as CSSProperties
      }
    >
      <span className="hl-left">
        {h.swash && <b className={`swash${h.plainInitial ? " swash-plain" : ""}`}>{h.swash}</b>}
        {h.left}
      </span>
      <span className="hl-right">
        {h.right}
        <span
          className="clinic-headline-sub"
          style={h.subShift ? { position: "relative", left: `${h.subShift}px` } : undefined}
        >
          {h.sub}
        </span>
      </span>
    </span>
  );
}

const lines = (list: string[]) =>
  list.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ));

// The outgoing line rolls up and out, then resets below once settled, so every change moves upward.
function RotatingTagline() {
  const [active, setActive] = useState(0);
  const [settled, setSettled] = useState(true);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let reset: number;
    const timer = window.setInterval(() => {
      setSettled(false);
      setActive((current) => (current + 1) % TAGLINES.length);
      reset = window.setTimeout(() => setSettled(true), 900);
    }, 3200);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(reset);
    };
  }, []);

  return (
    <p className="tagline-rotator">
      <span className="sr-only">{TAGLINES.join(". ")}</span>
      {TAGLINES.map((line, index) => (
        <span
          key={line}
          className="tagline-line"
          aria-hidden="true"
          data-state={
            index === active
              ? "in"
              : !settled && index === (active + TAGLINES.length - 1) % TAGLINES.length
                ? "out"
                : "below"
          }
        >
          {(line.match(/.՛?/gu) ?? []).map((char, i) => (
            <span key={i} className="tagline-char" style={{ "--i": i } as CSSProperties}>
              {char}
            </span>
          ))}
        </span>
      ))}
    </p>
  );
}

export function HeroHeader({ onBook }: { onBook: () => void }) {
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const hero = useRef<HTMLElement>(null);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = false;
    const resume = () => {
      if (!document.hidden && !motion.matches && inView && video.current) {
        video.current.muted = true;
        void video.current.play().catch(() => {});
      } else video.current?.pause();
    };
    resume();
    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? false;
        if (inView) resume();
        else video.current?.pause();
      },
      { rootMargin: "100px" },
    );
    if (video.current) observer.observe(video.current);
    motion.addEventListener("change", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);

  // Desktop: the two halves read as rows across the centre. The white line on the video half shares
  // its centre line with the fact tags; the Google stars share theirs with the rotating phrase.
  // Layout offsets, so entrance motion never throws them off.
  useEffect(() => {
    const place = () => {
      const root = hero.current;
      const tagline = root?.querySelector<HTMLElement>(".clinic-hero-tagline");
      const chips = tagline?.querySelector<HTMLElement>("ul");
      const rotator = tagline?.querySelector<HTMLElement>(".tagline-rotator");
      const rating = tagline?.querySelector<HTMLElement>(".clinic-hero-rating");
      const line = root?.querySelector<HTMLElement>(".hero-statement");
      if (!tagline || !chips || !line || !line.getClientRects().length) {
        rating?.style.removeProperty("top");
        return;
      }
      line.style.top = `${tagline.offsetTop + chips.offsetTop + (chips.offsetHeight - line.offsetHeight) / 2}px`;
      if (rotator && rating)
        rating.style.top = `${rotator.offsetTop + (rotator.offsetHeight - rating.offsetHeight) / 2}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);

  return (
    <>
      <NavHeader onBook={onBook} />
      <section ref={hero} className="clinic-hero" aria-labelledby="clinic-hero-title">
        <MobileNav />
        {/* Everything that sinks away while the next section rises over the hero (RiseEdge). */}
        <div className="hero-rise">
          <div className="clinic-hero-shader" aria-hidden="true">
            <ShaderBackground grain={0} />
          </div>
          <HeroDots containerRef={hero} />
          <div className="clinic-hero-film" aria-hidden="true">
            <video
              ref={video}
              onPlaying={() => setPlaying(true)}
              muted
              loop
              playsInline
              preload="none"
              poster={media.hero[CONFIG.hero.poster] ?? CONFIG.hero.poster}
              disablePictureInPicture
            >
              <source
                src={media.hero[CONFIG.hero.videoPhone] ?? CONFIG.hero.videoPhone}
                type="video/mp4"
                media="(max-width: 767px)"
              />
              <source src={media.hero[CONFIG.hero.video] ?? CONFIG.hero.video} type="video/mp4" />
            </video>
            {!playing && <span className="film-loading" />}
          </div>

          <h1 id="clinic-hero-title" className="clinic-headline">
            <HeadlineRow />
          </h1>
          <div className="clinic-headline clinic-headline-light" aria-hidden="true">
            <HeadlineRow />
          </div>
          <div
            className="clinic-headline clinic-headline-light clinic-headline-tint"
            aria-hidden="true"
          >
            <HeadlineRow />
          </div>

          {/* Phones: the rating as its own layer in the hero, so Safari blends it with the photo like the headline. */}
          <div className="hero-rating-m" aria-hidden="true">
            <span aria-hidden="true">★★★★★</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.98h5.27c-.48 2.5-2.6 3.92-5.27 3.92a6 6 0 1 1 3.93-10.53l2.23-2.23A9.1 9.1 0 1 0 12.18 21c5.25 0 9.46-3.8 9.46-9 0-.3-.1-.6-.29-.9z"
              />
            </svg>
            <span>
              <CountUp text={CLINIC.ratingCount} delay={700} />
              <span className="hero-rating-word"> reviews</span>
            </span>
          </div>
          <div className="clinic-hero-tagline">
            <p className="hero-value">{lines(CONFIG.hero.value)}</p>
            <div
              className="clinic-hero-rating"
              role="img"
              aria-label={`Google-ում ${CONFIG.rating.value} գնահատական, ${CLINIC.ratingCount} կարծիք`}
            >
              <span aria-hidden="true">★★★★★</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.98h5.27c-.48 2.5-2.6 3.92-5.27 3.92a6 6 0 1 1 3.93-10.53l2.23-2.23A9.1 9.1 0 1 0 12.18 21c5.25 0 9.46-3.8 9.46-9 0-.3-.1-.6-.29-.9z"
                />
              </svg>
              <span>
                <CountUp text={CLINIC.ratingCount} delay={700} />
                <span className="hero-rating-word"> reviews</span>
              </span>
            </div>
            <ul>
              {CONFIG.hero.chips.map((chip) => (
                <li key={chip}>
                  <CountUp text={chip} delay={700} />
                </li>
              ))}
            </ul>
            <RotatingTagline />
          </div>

          {/* Desktop: one short white line on the video half, level with the fact tags. */}
          <p className="hero-statement hero-statement-right">{CONFIG.hero.statement}</p>

          <a
            className="clinic-location"
            href={CLINIC.yandex}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>Մեր հասցեն</span>
            <strong>{lines(CONFIG.contact.addressLines)}</strong>
            <small>
              {fill(CONFIG.hero.locationNote)} <ArrowUpRight size={14} />
            </small>
          </a>
          <div className="clinic-hero-ctas">
            <button className="clinic-hero-cta clinic-hero-cta-book" onClick={onBook}>
              <CalendarCheck size={21} />
              <SwapText text="Ամրագրել այցը" hover="Ընտրել ժամը" />
              <ArrowUpRight size={21} />
            </button>
            <a
              className="clinic-hero-cta clinic-hero-cta-call"
              href="#contact"
              onClick={(event) => {
                event.preventDefault();
                openContact();
              }}
            >
              <Phone size={21} />
              <SwapText text="Կապ մեզ հետ" hover="Գրել կամ զանգել" />
              <ArrowUpRight size={21} />
            </a>
          </div>
          <span className="hero-dim" aria-hidden="true" />
        </div>
      </section>
    </>
  );
}
