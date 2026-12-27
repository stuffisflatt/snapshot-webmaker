import { frameGroups, media as assets, unpack } from "@/lib/frame-groups";
import { useEffect, useRef, useState } from "react";
import { openContact } from "@/components/ContactSheet";
import { ArrowUpRight, CalendarCheck, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SwapText } from "@/components/HeroHeader";
import { CLINIC, CONFIG } from "@/lib/clinic";
import { SCENE_END, STEP_REST, storySettle } from "@/lib/story-scroll";
import { glideTo } from "@/components/SmoothScroll";
import { STORY_VIDEO_FRAMES, storyFrameIndex, storyFrameSrc } from "@/lib/story-timeline";
import {
  activeStep,
  CORNER,
  frameTab,
  photoRise,
  railProgress,
  sceneProgress,
  stepLine,
  textProgress,
  videoFrame,
} from "@/lib/story-motion";

// The three steps and the clinic photos come from the clinic config.
const STEPS = CONFIG.story.steps.map((s) => ({
  t: s.title,
  serif: s.serif,
  d: s.text,
  tags: s.tags,
}));
const PHOTOS = CONFIG.story.photos;

/** Text as words, each its own box, so the script can move every visual line on its own. */
const words = (text: string) =>
  text.split(/(\s+)/).map((w, i) =>
    w.trim() ? (
      <span key={i} className="sx-w">
        {w}
      </span>
    ) : (
      w
    ),
  );

// The scrubbed video is encoded with a keyframe every few frames so any scroll
// position decodes at once. Phones get a narrower crop of the same footage.
export function StoryScroll({
  videoSrc,
  phoneVideoSrc,
  posterSrc,
  onBook,
}: {
  videoSrc?: string;
  phoneVideoSrc?: string;
  posterSrc?: string;
  onBook: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [step, setStep] = useState(0);
  const [phone, setPhone] = useState(false);
  const [blobSrc, setBlobSrc] = useState<string>();
  // Touch screens show stills cut from the clip instead of scrubbing the video: iOS can refuse to
  // paint a video it may not play (Low Power Mode, data saver), while an image always shows.
  const [stills, setStills] = useState(false);
  const frameRef = useRef<HTMLImageElement>(null);
  const framesRef = useRef<HTMLImageElement[]>([]);
  const refreshFrame = useRef<(() => void) | null>(null);
  const readyRef = useRef<boolean[]>([]);
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReduceMotion(motion.matches);
      setStills(motion.matches || window.matchMedia("(pointer: coarse)").matches);
    };
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, []);
  const src = phone && phoneVideoSrc ? phoneVideoSrc : videoSrc;
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const sync = () => setPhone(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  // Download the whole file before scrubbing: seeking inside a blob never waits
  // on a network range request. Start when the story approaches the viewport.
  useEffect(() => {
    const section = ref.current;
    // Touch screens show stills: never download the clip there (checked directly, as the stills
    // flag is only set after the first render).
    if (
      !src ||
      !section ||
      stills ||
      window.matchMedia("(pointer: coarse), (prefers-reduced-motion: reduce)").matches
    )
      return;
    let url: string | undefined,
      cancelled = false;
    const controller = new AbortController();
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        observer.disconnect();
        fetch(src, { signal: controller.signal })
          .then((r) => {
            if (!r.ok) throw new Error("Story unavailable");
            return r.blob();
          })
          .then((blob) => {
            if (cancelled) return;
            url = URL.createObjectURL(blob);
            setBlobSrc(url);
          })
          .catch(() => {
            if (!cancelled) setBlobSrc(src);
          });
      },
      { rootMargin: "0px 0px 50px" },
    );
    const start = () => {
      if (window.scrollY <= 0) return;
      window.removeEventListener("scroll", start);
      observer.observe(section);
    };
    window.addEventListener("scroll", start, { passive: true });
    start();
    return () => {
      window.removeEventListener("scroll", start);
      cancelled = true;
      observer.disconnect();
      controller.abort();
      if (url) URL.revokeObjectURL(url);
      setBlobSrc(undefined);
    };
  }, [src, stills]);
  // Stills: load and decode every frame well before the section arrives, and keep them in memory.
  // Scrolling only ever shows a frame that is ready (or the nearest ready one), so on a slow network
  // the picture never goes blank or stalls on a frame that is still downloading.
  useEffect(() => {
    const section = ref.current;
    if (!stills || !section) return;
    let cancelled = false;
    const controller = new AbortController();
    const urls: string[] = [];
    const groups = reduceMotion ? [[storyFrameIndex(0.5), STORY_VIDEO_FRAMES - 1]] : frameGroups();
    let nextGroup = 0;
    readyRef.current = [true];
    framesRef.current = [];
    const decode = async (index: number, blob?: Blob) => {
      const img = new Image();
      img.decoding = "async";
      if (blob) {
        img.src = URL.createObjectURL(blob);
        urls.push(img.src);
      } else img.src = storyFrameSrc(index);
      try {
        await img.decode();
        if (!cancelled) {
          framesRef.current[index] = img;
          readyRef.current[index] = true;
          refreshFrame.current?.();
        }
      } catch {
        if (!cancelled && blob) await decode(index);
      }
    };
    const load = async () => {
      while (!cancelled && nextGroup < groups.length) {
        const group = nextGroup++;
        const indices = groups[group]!;
        const pack =
          !reduceMotion && CONFIG.story.frames === "/media/story-frames" && assets.packs[group];
        let blobs: Blob[] = [];
        if (pack) {
          try {
            const res = await fetch(pack, { signal: controller.signal });
            if (res.ok) blobs = unpack(await res.arrayBuffer(), indices.length);
          } catch {
            /* Fall back to individual WebPs for this group. */
          }
        }
        for (let j = 0; !cancelled && j < indices.length; j += 2) {
          await Promise.all(indices.slice(j, j + 2).map((index, k) => decode(index, blobs[j + k])));
        }
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        observer.disconnect();
        for (let worker = 0; worker < 2; worker++) void load();
      },
      { rootMargin: "0px 0px 50px" },
    );
    // The story can peek below the hero on tall phones. Keep the first still
    // visible and reserve bandwidth for the hero until the user scrolls.
    const start = () => {
      if (window.scrollY <= 0) return;
      window.removeEventListener("scroll", start);
      observer.observe(section);
    };
    window.addEventListener("scroll", start, { passive: true });
    start();
    return () => {
      cancelled = true;
      controller.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
      window.removeEventListener("scroll", start);
      observer.disconnect();
    };
  }, [stills, reduceMotion]);
  // iOS Safari draws no frame for a video that has never played, so scrubbing currentTime leaves the
  // frame blank. Once the file is in, play it muted for an instant and pause: from then on, seeks
  // paint. Harmless elsewhere; the scroll position sets the real time right after.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !blobSrc) return;
    let primed = false;
    const prime = () => {
      if (primed) return;
      primed = true;
      const time = video.currentTime;
      video
        .play()
        .then(() => {
          video.pause();
          video.currentTime = time;
        })
        .catch(() => {});
    };
    if (video.readyState >= 2) prime();
    video.addEventListener("loadeddata", prime);
    return () => video.removeEventListener("loadeddata", prime);
  }, [blobSrc]);
  useEffect(() => {
    setStep(0);
    const section = ref.current;
    if (!section) return;
    const video = videoRef.current;
    const photos = [...section.querySelectorAll<HTMLElement>(".sx-photo")];
    const lines = [...section.querySelectorAll<HTMLElement>(".sx-step")].map((s) => [
      ...s.querySelectorAll<HTMLElement>(".sx-line > *"),
    ]);
    const shade = section.querySelector<HTMLElement>(".sx-shade");
    const frame = section.querySelector<HTMLElement>(".sx-video");
    const ext = section.querySelector<HTMLElement>(".sx-ext");
    const fillet = section.querySelector<HTMLElement>(".sx-fillet");
    const railFill = section.querySelector<HTMLElement>(".sx-rail-fill");
    // Tag rows: each tag is masked by its own rounded shape instead of the row's straight edge.
    // Row height and tag radius are read once and again after a resize, never per frame.
    const tagRows = new Map<HTMLElement, { h: number; r: string }>();
    const tagRow = (row: HTMLElement) => {
      let m = tagRows.get(row);
      if (!m) {
        m = {
          h: row.offsetHeight,
          r: getComputedStyle(row.firstElementChild ?? row).borderTopLeftRadius,
        };
        tagRows.set(row, m);
      }
      return m;
    };
    // Text blocks (title, description) move one visual line at a time: their words are grouped
    // by the row they sit on, and each row gets its own place in the stagger and its own mask.
    // Measured from layout (offsetTop ignores transforms) once, and again after a resize.
    type Unit = { el: HTMLElement } | { words: HTMLElement[]; h: number };
    let units: Unit[][] | null = null;
    const measure = (): Unit[][] =>
      lines.map((stepLines) =>
        stepLines.flatMap((el): Unit[] => {
          const ws = [...el.querySelectorAll<HTMLElement>(".sx-w")];
          if (!ws.length) return [{ el }];
          const rows = new Map<number, HTMLElement[]>();
          for (const w of ws) {
            const top = Math.round(w.offsetTop);
            rows.set(top, [...(rows.get(top) ?? []), w]);
          }
          return [...rows.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([, row]) => ({ words: row, h: row[0]!.offsetHeight || 1 }));
        }),
      );
    let phoneWidth = -1;
    const forgetTags = () => {
      phoneWidth = -1;
      tagRows.clear();
      units = null;
    };
    // Style writes only when a value actually changes: most lines sit still most of the time,
    // and rewriting ~150 word styles every scroll frame is what made the step points stutter.
    const written = new WeakMap<HTMLElement, Record<string, string>>();
    const put = (el: HTMLElement, prop: "opacity" | "transform" | "clipPath", value: string) => {
      let w = written.get(el);
      if (!w) {
        w = {};
        written.set(el, w);
      }
      if (w[prop] === value) return;
      w[prop] = value;
      el.style[prop] = value;
    };
    void document.fonts?.ready.then(() => {
      units = null;
      schedule();
    });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0,
      target = 0,
      currentStep = 0;
    let visible = false,
      disposed = false;
    const storyRect = () => section.getBoundingClientRect();
    const scrollMetrics = () => ({ range: Math.max(1, section.offsetHeight - window.innerHeight) });
    // Keep only the latest seek target. A slow decoder can never queue old seeks
    // or block the motion, scrolling, or leaving this section.
    const still = frameRef.current;
    let shownFrame = -1;
    const syncVideo = () => {
      if (still) {
        const wanted = storyFrameIndex(reduced.matches ? ([0, 0.5, 1][currentStep] ?? 0) : target);
        // The nearest frame that has finished decoding; until any has, keep the current picture.
        let index = -1;
        for (let d = 0; d < STORY_VIDEO_FRAMES && index < 0; d++) {
          if (readyRef.current[wanted - d]) index = wanted - d;
          else if (readyRef.current[wanted + d]) index = wanted + d;
        }
        if (index >= 0 && index !== shownFrame) {
          shownFrame = index;
          still.src = framesRef.current[index]?.src ?? storyFrameSrc(index);
        }
        return;
      }
      if (
        !video ||
        video.seeking ||
        !visible ||
        !Number.isFinite(video.duration) ||
        video.duration <= 0
      )
        return;
      // Map the whole scroll range onto the whole clip, last frame included.
      // Reduced motion swaps the walk-through for one still per step.
      const end = Math.max(0, video.duration - 1 / 24);
      const time = reduced.matches ? ([0, 0.5, 1][currentStep] ?? 0) * end : target * end;
      if (Math.abs(video.currentTime - time) >= 1 / 48) video.currentTime = time;
    };
    const schedule = () => {
      if (!raf && visible && !disposed) raf = requestAnimationFrame(render);
    };
    // Text progress runs on its own clock (see textProgress): scroll only decides which step is due.
    let tp = 0,
      last = 0;
    function render(now = performance.now()) {
      raf = 0;
      if (disposed || !visible || !section) return;
      const dt = last ? (now - last) / 1000 : 0;
      last = now;
      const p = sceneProgress(target),
        still = reduced.matches;
      // Stable grid: only the frame moves and resizes, exactly at scroll progress.
      if (frame) {
        const pose = videoFrame(still ? 0 : p);
        const media = frame.parentElement;
        if (media) {
          // Phones: one large square, nearly the full screen width, instead of the widescreen frame.
          const scale = phone ? 1 + (pose.scale - 1) * 0.2 : pose.scale;
          const aspect = phone ? 4 / 3 : pose.aspect;
          const width = phone
            ? Math.min(window.innerWidth - 32, Math.max(220, window.innerHeight - 340))
            : Math.min(
                media.offsetWidth * scale,
                window.innerWidth - 40,
                Math.max(180, window.innerHeight - 190) * pose.aspect,
              );
          if (!phone || phoneWidth !== width) frame.style.width = `${width}px`;
          if (phone && phoneWidth !== width) {
            phoneWidth = width;
            // frame height (the title sits above it) and width (title and text share its left edge)
            section.style.setProperty("--sx-frame", `${frame.offsetHeight}px`);
            section.style.setProperty("--sx-fw", `${width}px`);
          }
          if (!phone || section.style.getPropertyValue("--sx-ar") !== String(aspect))
            section.style.setProperty("--sx-ar", String(aspect));
        }
      }
      // Photos travel up from below the screen into the row under the video; transform
      // and opacity only, so the fixed video and text never re-lay out.
      const travel = window.innerHeight;
      photos.forEach((photo, i) => {
        const r = photoRise(photos.length - 1 - i, p, still);
        photo.style.opacity = String(r.opacity);
        photo.style.transform = `translate3d(0, ${r.y * travel}px, 0) scale(${r.scaleX}, ${r.scaleY})`;
      });
      // Progress line: fills 1:1 with the scroll through the three steps.
      if (railFill) railFill.style.transform = `scaleY(${railProgress(p, still)})`;
      // The shade drifts left to right and dips low mid-way, following the walk-through.
      if (shade && !still)
        shade.style.transform = `translate3d(${(p - 0.5) * 10}vw, ${Math.sin(p * Math.PI) * 5}vh, 0)`;
      // One frame deforms: it pours down under the rightmost photo, then stretches left across
      // the others in arrival order. Each stretch overshoots a touch and settles (frameTab).
      if (ext) {
        const W = ext.offsetWidth,
          H = ext.offsetHeight,
          n = photos.length;
        const starts = photos.map((ph) => ph.offsetLeft);
        const grown = photos.map((_, i) => frameTab(n - 1 - i, p, still));
        // The pour starts at the last photo's full width and only grows in height.
        let left = starts[n - 1] ?? W;
        for (let i = n - 2; i >= 0; i--)
          left -= ((starts[i + 1] ?? 0) - (starts[i] ?? 0)) * (grown[i] ?? 0);
        left = Math.max(0, left);
        const height = H * Math.min(1, grown[n - 1] ?? 0);
        ext.style.clipPath =
          height > 0
            ? `inset(0 0 ${H - height}px ${left}px round 0 0 ${CORNER}px ${CORNER}px)`
            : "inset(0 100% 100% 0)";
        // Where the frame turns back under the video, an inner fillet rounds the corner the
        // same 12px as every outer corner, so the outline reads as one shape.
        if (fillet) {
          const shown = height > CORNER && left > CORNER;
          fillet.style.opacity = shown ? "1" : "0";
          fillet.style.transform = `translate3d(${left - CORNER}px, 0, 0)`;
        }
        // The video's bottom corners straighten exactly as far as the white has flowed past
        // them: the right one by the pour's depth, the left one as the stretch reaches it.
        if (frame)
          frame.style.borderRadius = `${CORNER}px ${CORNER}px ${Math.max(0, CORNER - height)}px ${Math.min(CORNER, left)}px`;
      }
      // Step text: each line slides within its own mask, by a share of its own height.
      units ??= measure();
      const due = activeStep(p);
      tp = textProgress(
        tp,
        due,
        units.map((u) => u.length),
        dt,
        still,
      );
      // Keep playing until the hand-over has landed, even if the scroll has stopped.
      if (
        activeStep(tp) !== due ||
        textProgress(
          tp,
          due,
          units.map((u) => u.length),
          0.016,
          still,
        ) !== tp
      )
        schedule();
      else last = 0;
      units.forEach((stepUnits, s) =>
        stepUnits.forEach((unit, l) => {
          const line = stepLine(s, l, tp, still);
          if ("words" in unit) {
            // One visual line: its words travel by the line's own height and are clipped by the
            // place where they rest, so only this line's window shows them.
            const shift = line.y * unit.h;
            const top = line.leaving ? Math.max(0, -shift) : 0,
              bottom = Math.max(0, shift);
            const clip = top || bottom ? `inset(${top}px -.4em ${bottom}px -.4em)` : "none";
            for (const w of unit.words) {
              put(w, "opacity", String(line.opacity));
              // 2D, and none at rest: a word never gets its own compositor layer.
              put(
                w,
                "transform",
                shift || line.scaleY !== 1
                  ? `translate(0, ${shift.toFixed(2)}px) scaleY(${line.scaleY.toFixed(4)})`
                  : "none",
              );
              put(w, "clipPath", clip);
            }
            return;
          }
          const { el } = unit;
          put(el, "opacity", String(line.opacity));
          put(
            el,
            "transform",
            `translate3d(0, ${(line.y * 100).toFixed(2)}%, 0) scaleY(${line.scaleY.toFixed(4)})`,
          );
          if (el.classList.contains("sx-tags")) {
            // Each tag keeps a window where it rests and is clipped by that window with its own
            // rounded corners: it lifts out of the top when leaving and rises from the bottom when
            // arriving. The settle overshoot is never clipped.
            const { h, r } = tagRow(el);
            const shift = line.y * h;
            const top = line.leaving ? Math.max(0, -shift) : 0,
              bottom = Math.max(0, shift);
            const clip = top || bottom ? `inset(${top}px 0 ${bottom}px 0 round ${r})` : "";
            for (const tag of el.children) put(tag as HTMLElement, "clipPath", clip);
          }
        }),
      );
      const nextStep = activeStep(p);
      if (nextStep !== currentStep) {
        currentStep = nextStep;
        setStep(nextStep);
      }
      syncVideo();
    }
    // Media showcase: the frame arrives a little small and grows to full size as the section
    // rises into place (scale only, so the layout never shifts).
    const media = section.querySelector<HTMLElement>(".sx-media");
    let scrolled = false;
    // When scrolling stops with the frame halfway through a move, glide to the nearer end of it.
    // Any new scroll interrupts the glide; a finger resting on the screen blocks it.
    let settleTimer = 0,
      touching = false;
    const onTouch = (event: TouchEvent) => {
      touching = event.type === "touchstart";
    };
    const settle = () => {
      if (disposed || touching || reduced.matches || target <= 0 || target >= 1) return;
      const p = storySettle(sceneProgress(target));
      if (p === null) return;
      glideTo(window.scrollY + storyRect().top + p * SCENE_END * scrollMetrics().range, 0.7);
    };
    const update = () => {
      const rect = storyRect();
      target = Math.min(1, Math.max(0, -rect.top / scrollMetrics().range));
      if (media) {
        const arrive = Math.min(1, Math.max(0, 1 - rect.top / window.innerHeight));
        media.style.scale = reduced.matches ? "" : String(0.86 + 0.14 * (1 - (1 - arrive) ** 3));
      }
      if (scrolled !== target > 0.03) {
        scrolled = target > 0.03;
        section.dataset["scrolled"] = String(scrolled);
      }
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settle, 220);
      schedule();
    };
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("touchend", onTouch, { passive: true });
    window.addEventListener("touchcancel", onTouch, { passive: true });
    // The browser (through Lenis) owns scrolling; nothing here holds or caps the wheel.
    const onScroll = () => {
      if (visible) update();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? false;
        if (visible) update();
        else {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(section);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener("resize", forgetTags);
    reduced.addEventListener("change", update);
    // Decoded frames need only repaint the image, not recompute text and geometry.
    let imageRaf = 0;
    if (still)
      refreshFrame.current = () => {
        if (!visible || raf || imageRaf || disposed) return;
        imageRaf = requestAnimationFrame(() => {
          imageRaf = 0;
          if (visible && !raf && !disposed) syncVideo();
        });
      };
    video?.addEventListener("loadedmetadata", syncVideo);
    video?.addEventListener("seeked", syncVideo);
    update();
    return () => {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
      window.removeEventListener("resize", forgetTags);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchend", onTouch);
      window.removeEventListener("touchcancel", onTouch);
      clearTimeout(settleTimer);
      reduced.removeEventListener("change", update);
      cancelAnimationFrame(imageRaf);
      refreshFrame.current = null;
      video?.removeEventListener("loadedmetadata", syncVideo);
      video?.removeEventListener("seeked", syncVideo);
    };
  }, [phone, blobSrc, stills]);

  // Step buttons glide to the point where that step is fully shown.
  const goStep = (i: number) => {
    const section = ref.current;
    if (!section) return;
    const range = Math.max(1, section.offsetHeight - window.innerHeight);
    const top = window.scrollY + section.getBoundingClientRect().top;
    glideTo(top + (STEP_REST[i] ?? 0) * SCENE_END * range + (i === 0 ? 1 : 0), 1);
  };

  return (
    <section ref={ref} id="how" aria-label="Ինչպես ենք աշխատում" className="sx" data-step={step}>
      <div className="sx-stage">
        <div className="sx-shade" aria-hidden="true" />
        <div className="sx-grid">
          <div className="sx-media">
            <div className="sx-video">
              {/* Progress through the three steps, pinned to the frame’s left edge: it moves, arrives
                  and leaves with the frame. */}
              <div className="sx-rail" aria-hidden="true">
                <span className="sx-rail-fill" />
              </div>
              {stills ? (
                <img
                  ref={frameRef}
                  className="sx-still"
                  src={storyFrameSrc(0)}
                  alt=""
                  aria-hidden="true"
                  width={1280}
                  height={720}
                  decoding="async"
                />
              ) : (
                src && (
                  <video
                    ref={videoRef}
                    src={blobSrc}
                    poster={posterSrc}
                    muted
                    playsInline
                    preload="auto"
                    aria-hidden="true"
                    disablePictureInPicture
                  />
                )
              )}
              {CONFIG.story.sample && <span className="sx-sample">Նմուշ տեսանյութ</span>}
              <span className="sx-video-count" aria-hidden="true">
                {step + 1}/{STEPS.length}
              </span>
              {/* Which step is showing, and a cue that this part is scrolled through. */}
              <div className="sx-dots">
                {STEPS.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    className="sx-dot"
                    aria-label={`Քայլ ${i + 1}`}
                    aria-current={i === step ? "step" : undefined}
                    onClick={() => goStep(i)}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </button>
                ))}
                <span className="sx-hint" aria-hidden="true">
                  Ոլորեք
                  <svg viewBox="0 0 16 16" width="14" height="14">
                    <path
                      d="M8 3v9m0 0-3.5-3.5M8 12l3.5-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </div>
            </div>
          </div>
          <div className="sx-text">
            <div className="sx-steps">
              {STEPS.map((s, i) => (
                <div key={i} className="sx-step" aria-hidden={i !== step} inert={i !== step}>
                  <div className="sx-line">
                    <span className="sx-num">
                      <span className="sx-num-big">{String(i + 1).padStart(2, "0")}</span>
                      <span className="sx-count">
                        {i + 1}/{STEPS.length}
                      </span>
                    </span>
                  </div>
                  <div className="sx-line">
                    <h2 className="sx-title">
                      {words(s.t)} <span className="sx-title-serif">{words(s.serif)}</span>
                    </h2>
                  </div>
                  <div className="sx-line">
                    <p className="sx-desc">{words(s.d)}</p>
                  </div>
                  <div className="sx-line">
                    <ul className="sx-tags">
                      {s.tags.map((tag) => (
                        <li key={tag} className="sx-tag">
                          {tag}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {i === 2 && (
                    <div className="sx-line">
                      <div className="sx-actions">
                        <Button
                          variant="ghost"
                          className="clinic-hero-cta clinic-hero-cta-book"
                          onClick={onBook}
                        >
                          <CalendarCheck />
                          <SwapText text="Ամրագրել այցը" hover="Ընտրել ժամը" />
                          <ArrowUpRight />
                        </Button>
                        <Button
                          asChild
                          variant="ghost"
                          className="clinic-hero-cta clinic-hero-cta-call"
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
                    </div>
                  )}
                </div>
              ))}
            </div>
            {/* Phones: the two buttons stay under every step, not only the last. */}
            <div className="sx-actions sx-actions-m">
              <Button
                variant="ghost"
                className="clinic-hero-cta clinic-hero-cta-book"
                onClick={onBook}
              >
                <CalendarCheck />
                <SwapText text="Ամրագրել այցը" hover="Ընտրել ժամը" />
                <ArrowUpRight />
              </Button>
              <Button asChild variant="ghost" className="clinic-hero-cta clinic-hero-cta-call">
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
          </div>
        </div>
      </div>
    </section>
  );
}
