import { media } from "@/lib/frame-groups";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { riseStyle, useScrollReveal, WordReveal } from "@/components/Reveal";
import { useSmoothScroll } from "@/components/SmoothScroll";
import {
  Phone,
  CalendarCheck,
  ChevronDown,
  MapPin,
  Instagram,
  Facebook,
  ShieldCheck,
} from "lucide-react";
import { CLINIC, CONFIG, fill } from "@/lib/clinic";
import { BookingSheet, line247, type BookingPreset } from "@/components/BookingSheet";
import { WriteSheet } from "@/components/WriteSheet";
import { S } from "@/lib/booking-strings";
import { StoryScroll } from "@/components/StoryScroll";
import { StoryBackdrop } from "@/components/StoryBackdrop";
import { DoctorShowcase } from "@/components/DoctorShowcase";
import { HeroHeader } from "@/components/HeroHeader";
import { ServiceAccordion } from "@/components/ServiceAccordion";
import { DarkBackdrop } from "@/components/DarkBackdrop";
import { CursorFx } from "@/components/CursorFx";
import { CountUp } from "@/components/CountUp";
import { Signature } from "@/components/Signature";
import { MobileActionBar } from "@/components/MobileActionBar";
import { ContactCards, ContactSheet } from "@/components/ContactSheet";
import { Highlights } from "@/components/Highlights";
import { Reviews, type Review } from "@/components/Reviews";
import { Button } from "@/components/ui/button";
import { useReturnHome } from "@/lib/return-home";

const origin = import.meta.env["VITE_SITE_URL"] as string | undefined;
export const Route = createFileRoute("/")({
  head: () => ({
    links: [
      {
        rel: "preload",
        as: "image",
        href: media.hero[CONFIG.hero.poster] ?? CONFIG.hero.poster,
        fetchPriority: "high",
      },
      ...(origin ? [{ rel: "canonical", href: new URL("/", origin).href }] : []),
    ],
    meta: [
      { title: fill(CONFIG.seo.title) },
      { name: "description", content: fill(CONFIG.seo.description) },
      { property: "og:title", content: fill(CONFIG.seo.ogTitle) },
      { property: "og:description", content: fill(CONFIG.seo.ogDescription) },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "hy_AM" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:image",
        content: origin ? new URL(CONFIG.seo.ogImage, origin).href : CONFIG.seo.ogImage,
      },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
    ],
  }),
  component: Index,
});

// Sample reviews carry a "Նմուշ" tag on screen; replace them with real ones before launch.
const REVIEWS: Review[] = CONFIG.reviews;
// The last question is the booking flow's own: when you can write and when the clinic calls.
const FAQ = [
  ...CONFIG.faq.map((f) => ({ q: f.q, a: fill(f.a) })),
  { q: S.faq_night_q, a: line247() },
];

function Index() {
  useReturnHome();
  useScrollReveal();
  useSmoothScroll();
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<BookingPreset>({});
  const [faq, setFaq] = useState<number | null>(null);
  const book = useCallback((p: BookingPreset = {}) => {
    setPreset(p);
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);

  return (
    <div className="clinic-page">
      <CursorFx />
      <main id="top">
        <HeroHeader onBook={() => book()} />

        <StoryBackdrop>
          <StoryScroll
            videoSrc={CONFIG.story.video}
            posterSrc={CONFIG.story.poster}
            onBook={() => book()}
          />
          <DoctorShowcase onBook={(doctor) => book({ doctor })} />
        </StoryBackdrop>

        {/* Services, results and reviews share one moving dark mesh. On desktop the services photo
            covers it; on phones it runs unbroken through all three. */}
        <DarkBackdrop desktopTravelFrom="#results" roundedTop>
          <div className="sky-zone">
            {/* Services */}
            <section id="services" className="services-section scroll-mt-20 px-5 py-20">
              <div className="services-content mx-auto max-w-3xl" data-reveal>
                <div className="services-heading">
                  <WordReveal className="clinic-section-title" text="Ծառայություններ" />
                  <p className="rise mt-3 text-muted-foreground" style={riseStyle(1)}>
                    Ընտրեք ուղղությունը՝ մանրամասների համար։
                  </p>
                </div>
                <ServiceAccordion />
                <p
                  className="services-price-note services-price-note-below rise"
                  style={riseStyle(8)}
                >
                  Եթե չգիտեք՝ ինչ ընտրել, ամրագրեք խորհրդատվություն՝ բժիշկը կօգնի որոշել։
                </p>
              </div>
            </section>
          </div>

          <Highlights onBook={() => book()} />
          {REVIEWS.length > 0 ? (
            <Reviews
              reviews={REVIEWS}
              rating={CONFIG.rating.value}
              ratingCount={CLINIC.ratingCount}
              ratingHref={CLINIC.yandex}
              sampleLabel="Նմուշ"
            />
          ) : (
            <section id="reviews" className="dark-sec text-center">
              <a
                className="underline underline-offset-4"
                target="_blank"
                rel="noopener noreferrer"
                href={CLINIC.yandex}
              >
                Կարդալ կարծիքները Yandex Maps-ում ↗
              </a>
            </section>
          )}
        </DarkBackdrop>

        {/* FAQ */}
        <section id="faq" className="faq-section scroll-mt-20">
          <div className="faq-content" data-reveal>
            <p className="m-caption rise" style={riseStyle(0)}>
              (Հարցեր)
            </p>
            <WordReveal className="clinic-section-title" text="Հաճախ տրվող հարցեր" />
            <ul className="mt-8 divide-y divide-border border-y border-border">
              {FAQ.map((f, i) => (
                <li key={i} className="rise" style={riseStyle(i + 2)}>
                  <Button
                    variant="ghost"
                    aria-expanded={faq === i}
                    onClick={() => setFaq(faq === i ? null : i)}
                    className="h-auto whitespace-normal rounded-none flex w-full items-center justify-between gap-4 px-0 py-5 text-left font-semibold hover:bg-transparent hover:text-primary"
                  >
                    {f.q}
                    <ChevronDown
                      className={`size-5 shrink-0 transition-transform ${faq === i ? "rotate-180" : ""}`}
                    />
                  </Button>
                  <div
                    className={`grid transition-[grid-template-rows] duration-300 ${faq === i ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                  >
                    <p className="overflow-hidden text-muted-foreground">
                      <span className="block pb-5">{f.a}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Contact */}
        <section id="contact" className="contact-section relative scroll-mt-16 overflow-hidden">
          <div className="contact-content relative mx-auto max-w-6xl px-5 py-20" data-reveal>
            <p className="contact-open rise" style={riseStyle(0)}>
              <span className="co-pill">Հայտերի ընդունում {CLINIC.hours}</span>
              <span className="co-pill">
                <span className="co-star" aria-hidden="true">
                  ★
                </span>
                <CountUp text={CONFIG.rating.value} /> · <CountUp text={CLINIC.ratingCount} />{" "}
                կարծիք
              </span>
            </p>
            <WordReveal
              className="clinic-section-title max-w-xl"
              text="Պատրա՞ստ եք առաջին քայլին"
              letters
            />
            <p className="rise mt-4 max-w-md text-lg opacity-90" style={riseStyle(3)}>
              Ընտրեք հարմար ժամը․ կլինիկան կկապվի ձեզ հետ՝ այցը հաստատելու համար։
            </p>
            <div className="rise mt-8 flex flex-col gap-3 sm:flex-row" style={riseStyle(4)}>
              <Button onClick={() => book()} className="btn btn-white">
                <CalendarCheck className="size-5" />
                Ամրագրել այցը
              </Button>
              <a href={CLINIC.mobileHref} className="btn btn-ghost-white">
                <Phone className="size-5" />
                {CLINIC.mobile}
              </a>
            </div>
            {/* Under the buttons: when you can write and when the clinic calls back. */}
            <p className="contact-247 rise mt-3 max-w-md text-sm opacity-80" style={riseStyle(4)}>
              {line247()}
            </p>
            <ContactCards className="m-contact-cards rise" />
            <div className="contact-details mt-14 grid gap-4 sm:grid-cols-3">
              <a
                href={CLINIC.yandex}
                target="_blank"
                rel="noopener noreferrer"
                className="rise rounded-xl bg-sky-foreground/10 p-5 transition-colors hover:bg-sky-foreground/20"
                style={riseStyle(5)}
              >
                <MapPin className="size-6" />
                <p className="mt-3 font-semibold">{CLINIC.address}</p>
                <p className="mt-1 text-sm opacity-80">Ճանապարհը քարտեզի վրա ↗</p>
              </a>
              <div className="rise rounded-xl bg-sky-foreground/10 p-5" style={riseStyle(6)}>
                <Phone className="size-6" />
                <a href={CLINIC.mobileHref} className="mt-3 block font-semibold hover:underline">
                  {CLINIC.mobile}
                </a>
                {CLINIC.landline && (
                  <a
                    href={CLINIC.landlineHref}
                    className="mt-1 block font-semibold hover:underline"
                  >
                    {CLINIC.landline}
                  </a>
                )}
              </div>
              {CLINIC.instagram ? (
                <a
                  href={CLINIC.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rise rounded-xl bg-sky-foreground/10 p-5 transition-colors hover:bg-sky-foreground/20"
                  style={riseStyle(7)}
                >
                  <Instagram className="size-6" />
                  <p className="mt-3 font-semibold">{CONFIG.contact.instagramHandle}</p>
                  <p className="mt-1 text-sm opacity-80">Instagram ↗</p>
                </a>
              ) : CLINIC.facebook ? (
                <a
                  href={CLINIC.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rise rounded-xl bg-sky-foreground/10 p-5 transition-colors hover:bg-sky-foreground/20"
                  style={riseStyle(7)}
                >
                  <Facebook className="size-6" />
                  <p className="mt-3 font-semibold">{CONFIG.brand}</p>
                  <p className="mt-1 text-sm opacity-80">Facebook ↗</p>
                </a>
              ) : null}
            </div>
          </div>
        </section>
      </main>

      <footer
        data-reveal
        className="clinic-footer mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-sm text-muted-foreground"
      >
        <span className="rise">
          © {CONFIG.name} {CONFIG.headline.sub}
          {CONFIG.founded ? ` · ${CONFIG.founded}` : ""}
        </span>
        <span className="rise flex items-center gap-2" style={riseStyle(1)}>
          <ShieldCheck className="size-4" />
          <span className="rounded-sm border border-border px-2.5 py-0.5 text-xs font-medium">
            Concept preview
          </span>
        </span>
      </footer>
      <Signature />

      <MobileActionBar onBook={() => book()} />
      <BookingSheet open={open} preset={preset} onClose={close} />
      <ContactSheet />
      <WriteSheet />
    </div>
  );
}
