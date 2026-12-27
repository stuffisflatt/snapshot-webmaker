"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";

type CursorPosition = { left: number; width: number; opacity: number };

const LINKS = [
  { href: "#services", label: "Ծառայություններ" },
  { href: "#doctors", label: "Մասնագետներ" },
  { href: "#reviews", label: "Կարծիքներ" },
  { href: "#faq", label: "Հարցեր" },
];

const TAB_CLASS =
  "relative z-10 block cursor-pointer text-center text-[8px] font-medium normal-case text-white mix-blend-difference md:text-[10px] md:uppercase";
const LABEL_CLASS =
  "block w-full cursor-pointer whitespace-nowrap py-1 leading-4 text-inherit no-underline hover:no-underline";

const measure = (tab: HTMLLIElement): CursorPosition => ({
  width: tab.getBoundingClientRect().width,
  opacity: 1,
  left: tab.offsetLeft,
});

// The pill rests on the booking tab and only leaves it while another tab is hovered.
function NavHeader({ onBook }: { onBook: () => void }) {
  const [position, setPosition] = useState<CursorPosition | null>(null);
  // While the bar itself is resizing, the pill moves with it instead of springing after it.
  const [instant, setInstant] = useState(false);
  const bookTab = useRef<HTMLLIElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const header = useRef<HTMLElement>(null);
  const goHome = useCallback(() => {
    setInstant(false);
    if (bookTab.current) setPosition(measure(bookTab.current));
  }, []);
  const follow = useCallback(() => {
    setInstant(true);
    if (bookTab.current) setPosition(measure(bookTab.current));
  }, []);

  useEffect(() => {
    goHome();
    window.addEventListener("resize", goHome);
    // The bar changes width when it drops into its compact shape: keep the pill on its tab.
    const ro = new ResizeObserver(follow);
    if (list.current) ro.observe(list.current);
    return () => {
      window.removeEventListener("resize", goHome);
      ro.disconnect();
    };
  }, [goHome, follow]);

  // Once the story has risen past mid-screen the bar drops into a compact, rounder shape with a
  // short liquid bulge (data-mini, data-drop; CSS), and a white line inside it shows how far down
  // the page the visitor is (--page-progress). Back over the hero it returns to full width.
  useEffect(() => {
    let raf = 0;
    let mini = false;
    const frame = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      list.current?.style.setProperty("--page-progress", p.toFixed(4));
      const story = document.getElementById("how");
      const next = story ? story.getBoundingClientRect().top < window.innerHeight * 0.5 : p > 0.08;
      const el = header.current;
      if (el && next !== mini) {
        mini = next;
        el.dataset["mini"] = String(next);
        el.dataset["drop"] = next ? "in" : "out";
      }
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
  }, []);

  return (
    <header
      ref={header}
      className="site-nav"
      data-mini="false"
      onMouseLeave={goHome}
      onAnimationEnd={(event) => {
        if (event.target === header.current) delete header.current.dataset["drop"];
      }}
    >
      <ul
        ref={list}
        className="nav-list relative isolate mx-auto grid w-[355px] grid-cols-5 border-2 border-transparent md:w-[min(1155px,calc(100vw-32px))] md:p-1"
      >
        {LINKS.map((link) => (
          <Tab key={link.href} href={link.href} setPosition={setPosition} onBlur={goHome}>
            {link.label}
          </Tab>
        ))}
        <li ref={bookTab} onMouseEnter={goHome} className={`${TAB_CLASS} nav-book`}>
          <button
            type="button"
            onClick={onBook}
            onFocus={goHome}
            className={`${LABEL_CLASS} md:uppercase`}
          >
            Ամրագրել այցը
          </button>
        </li>

        {position && <Cursor position={position} instant={instant} />}
      </ul>
    </header>
  );
}

const Tab = ({
  children,
  href,
  setPosition,
  onBlur,
}: {
  children: React.ReactNode;
  href: string;
  setPosition: (position: CursorPosition) => void;
  onBlur: () => void;
}) => {
  const ref = useRef<HTMLLIElement>(null);
  const moveCursor = () => {
    if (ref.current) setPosition(measure(ref.current));
  };

  return (
    <li ref={ref} onMouseEnter={moveCursor} className={TAB_CLASS}>
      <a href={href} onFocus={moveCursor} onBlur={onBlur} className={LABEL_CLASS}>
        {children}
      </a>
    </li>
  );
};

const Cursor = ({ position, instant }: { position: CursorPosition; instant: boolean }) => {
  return (
    <motion.li
      initial={false}
      animate={position}
      {...(instant ? { transition: { duration: 0 } } : {})}
      aria-hidden="true"
      className="absolute top-0 z-0 h-6 rounded-[10px] bg-white md:top-1"
    />
  );
};

export default NavHeader;
