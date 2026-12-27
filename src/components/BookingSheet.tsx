import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, Phone, RotateCcw } from "lucide-react";
import { BOOKING, CONFIG, DOCTORS, FIRST_AVAILABLE, MESSENGER_NAMES, SERVICES } from "@/lib/clinic";
import { useSheet } from "@/components/useSheet";
import { BrandIcon } from "@/components/BrandIcon";
import { DAYS_FULL, DAYS_SHORT, fmt, S } from "@/lib/booking-strings";
import {
  callbackWindows,
  eveningHint,
  isClosedDay,
  localTime,
  replyTiming,
  WEEKDAYS as DAY_KEYS,
  type CallWindow,
} from "@/lib/booking-time";
import {
  newLeadId,
  normalizePhone,
  sendLead,
  track as trackLive,
  visitSource,
  type ContactPreference,
  type Messenger,
} from "@/lib/lead";
import {
  frontDeskBooking,
  sendToFrontDesk,
  type FrontDeskBooking,
  type FrontDeskChannel,
} from "@/lib/front-desk";

const BOOKING_RATING = CONFIG.rating.count;

/** Optional context from the button that opened the form (a service card, a doctor). */
const preview = import.meta.env["VITE_BOOKING_ENABLED"] !== "true";
const track: typeof trackLive = (event) => {
  if (!preview) trackLive(event);
};

export type BookingPreset = { service?: string; doctor?: string };

type Step = "form" | "choose" | "callback" | "done" | "fallback";

const CONSULT = "Խորհրդատվություն";
const TIMES = [
  { id: "morning", label: "Առավոտ", hint: "09–12" },
  { id: "midday", label: "Կեսօր", hint: "12–15" },
  { id: "evening", label: "Երեկո", hint: "15–19" },
];

// Our own Armenian names: browsers' built-in Armenian date formatting is missing in several engines.
const WEEKDAYS = ["Կիր", "Երկ", "Երք", "Չրք", "Հնգ", "Ուրբ", "Շբթ"];
const MONTHS = [
  "հունվ",
  "փետր",
  "մարտ",
  "ապր",
  "մայիս",
  "հունիս",
  "հուլիս",
  "օգոստ",
  "սեպտ",
  "հոկտ",
  "նոյ",
  "դեկ",
];

/** The next seven days, starting today in the clinic's time zone (not the visitor's), labelled in Armenian. */
function nextDays() {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: BOOKING.timezone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());
  const get = (type: string) => Number(p.find((x) => x.type === type)?.value);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(get("year"), get("month") - 1, get("day") + i));
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
    return {
      key,
      weekday: WEEKDAYS[d.getUTCDay()]!,
      dayIndex: d.getUTCDay(),
      closed: isClosedDay(BOOKING.hours, d.getUTCDay()),
      day: i === 0 ? "Այսօր" : i === 1 ? "Վաղը" : WEEKDAYS[d.getUTCDay()]!,
      date: d.getUTCDate(),
      month: MONTHS[d.getUTCMonth()]!,
    };
  });
}

function Chips<T extends string>({
  label,
  note,
  options,
  value,
  onChange,
}: {
  label: string;
  note?: string;
  options: { id: T; text: string; hint?: string | undefined }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="bk-group">
      <legend className="bk-label">{label}</legend>
      {note && <p className="bf-hint bf-hint-dark bf-chips-note">{note}</p>}
      <div className="bk-chips">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className="bk-chip"
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
          >
            <span>{o.text}</span>
            {o.hint && <small>{o.hint}</small>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** "Write to us any time, 24/7. We call during working hours: …": shown in six places on the site. */
export const line247 = () => fmt(S.line_247, { hours: BOOKING.hoursText });

/** The clinic's phone as a link: visible on every step. */
export function CallNow({ className = "", label }: { className?: string; label?: string }) {
  return (
    <a className={className} href={BOOKING.phoneHref} onClick={() => track("call_now_click")}>
      <Phone aria-hidden="true" />
      {label ?? BOOKING.phoneDisplay}
    </a>
  );
}

/** Direct chat buttons for the messengers the clinic has (Viber, WhatsApp, Telegram). Same tab. */
export function ChatButtons({ className = "" }: { className?: string }) {
  if (!BOOKING.messengers.length) return null;
  return (
    <div className={`bf-apps ${className}`}>
      {BOOKING.messengers.map((m) => (
        <a
          key={m.id}
          className="bf-app"
          data-app={m.id}
          href={m.href}
          onClick={() => track(`direct_chat_click_${m.id}`)}
        >
          <BrandIcon app={m.id} />
          {MESSENGER_NAMES[m.id]}
        </a>
      ))}
    </div>
  );
}

/** The visitor's choices in one small card: service, doctor, day, time. */
function Summary({ items }: { items: string[] }) {
  return (
    <div className="bf-summary" aria-label={S.summary_label}>
      {items.map((x) => (
        <span key={x}>{x}</span>
      ))}
    </div>
  );
}

/** Today's opening hours for the call button ("10:00–20:00"), or the next open day's ("Երկ 10:00–20:00"). */
function hoursNext(now = new Date()) {
  const { day } = localTime(now, BOOKING.timezone);
  for (let i = 0; i < 7; i++) {
    const d = (day + i) % 7;
    const h = BOOKING.hours?.[DAY_KEYS[d]!];
    if (h) return `${i ? DAYS_SHORT[d] + " " : ""}${h[0]}–${h[1]}`;
  }
  return "";
}

/** After "confirm by call": soon while open, otherwise the next opening (clinic time). */
function calledLine(now = new Date()) {
  const t = replyTiming(now, BOOKING.hours, BOOKING.timezone, BOOKING.responseMinutes);
  if (t.kind === "soon") return S.called_soon;
  if (t.kind === "later") {
    const day =
      t.when === "today"
        ? S.day_today
        : t.when === "tomorrow"
          ? S.day_tomorrow
          : DAYS_FULL[t.weekday]!;
    return fmt(S.called_later, { day, time: t.time });
  }
  return fmt(S.general_call, { hours: BOOKING.hoursText });
}

/**
 * Booking in one frosted sheet (no new tab):
 * 1. The appointment form: service, doctor, preferred day and time, name and phone. Its send
 *    button saves the request to the clinic's webhook BEFORE step 2 shows; if that fails twice,
 *    the visitor gets the phone and messengers instead.
 * 2. "How should we reach you?": call (the default, already saved) or write on a messenger, sent
 *    as an update to the same lead. Closing here keeps "call".
 * Then an honest confirmation: when the clinic will answer, and how to reach it right now.
 */
export function BookingSheet(props: Parameters<typeof BookingDialog>[0]) {
  // Unmount the demo on dismissal so its in-memory fields are discarded.
  return preview && !props.open ? null : <BookingDialog {...props} />;
}

function BookingDialog({
  open,
  preset,
  onClose,
}: {
  open: boolean;
  preset: BookingPreset;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>("form");
  const [name, setName] = useState("");
  const [surname, setSurname] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState(CONSULT);
  const [doctor, setDoctor] = useState(FIRST_AVAILABLE);
  const [picking, setPicking] = useState(false);
  const [pickingService, setPickingService] = useState(false);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("morning");
  const [errors, setErrors] = useState<{ name?: boolean; phone?: boolean; day?: boolean }>({});
  const [msgNumber, setMsgNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [msgPhone, setMsgPhone] = useState("");
  const [msgError, setMsgError] = useState(false);
  const [called, setCalled] = useState(false);
  const [slot, setSlot] = useState("asap");
  const [callback, setCallback] = useState<CallWindow | null>(null);
  const [pref, setPref] = useState<ContactPreference>("call");
  const [app, setApp] = useState<Messenger | null>(null);
  const [updateFailed, setUpdateFailed] = useState(false);
  const lead = useRef<Record<string, unknown> | null>(null);
  const started = useRef(false);
  const bot = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { ref, closing, close, reopen } = useSheet(open, onClose);
  const days = useMemo(() => (open ? nextDays() : []), [open]);
  // The receptionist app's copy of this booking. The website may only ADD a booking there, never
  // change it, so it is sent once, when the visitor's way of contact is known: their step-2 choice,
  // or "call" if they close the sheet (or the page) before choosing, or right away if step 1's
  // request didn't go through.
  const desk = useRef<{ body: FrontDeskBooking | null; sent: boolean }>({
    body: null,
    sent: false,
  });
  const flushDesk = useCallback(async (channel?: FrontDeskChannel, phone?: string) => {
    const d = desk.current;
    if (preview || !d.body || d.sent || bot.current) return true;
    d.body = { ...d.body, ...(channel && { channel }), ...(phone && { phone }) };
    d.sent = true;
    const ok = await sendToFrontDesk(d.body);
    if (!ok) d.sent = false; // closing the sheet or the page tries once more
    return ok;
  }, []);
  useEffect(() => {
    if (!open) return;
    const onHide = () => {
      void flushDesk();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      void flushDesk();
    };
  }, [open, flushDesk]);

  // Every opening starts a fresh request (a service card or doctor may preset the choices).
  useEffect(() => {
    if (!open) return;
    setStep("form");
    setName("");
    setSurname("");
    setPhone("");
    setErrors({});
    setBusy(false);
    setService(preset.service ?? CONSULT);
    setDoctor(preset.doctor ?? FIRST_AVAILABLE);
    setPicking(false);
    setPickingService(false);
    setDay("");
    setTime("morning");
    setMsgPhone("");
    setMsgError(false);
    setCalled(false);
    setPref("call");
    setApp(null);
    setUpdateFailed(false);
    lead.current = null;
    started.current = false;
    bot.current = false;
    desk.current = { body: null, sent: false };
    reopen();
  }, [open, preset, reopen]);

  // Each new step is announced: focus moves to its title.
  useEffect(() => {
    if (open && step !== "form") heading.current?.focus();
  }, [open, step]);

  if (!open) return null;
  // Messengers that work by phone number: the visitor can be written to there.
  const apps = BOOKING.messengers.filter((m) => m.id !== "telegram");
  const doctors = [
    FIRST_AVAILABLE,
    ...DOCTORS.map((d) => d.name),
    ...(preset.doctor && !DOCTORS.some((d) => d.name === preset.doctor) ? [preset.doctor] : []),
  ];

  const begin = () => {
    if (!started.current) {
      started.current = true;
      track("form_started");
    }
  };

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (busy) return;
    const normalized = normalizePhone(phone);
    const next = { name: false, day: !day, phone: !normalized }; // the name is not checked
    setErrors(next);
    if (next.day || next.phone) {
      const target = ref.current?.querySelector<HTMLElement>(next.day ? "#bf-days" : "#bf-phone");
      requestAnimationFrame(() => {
        target?.scrollIntoView({ block: "center", behavior: "smooth" });
        (next.day ? target?.querySelector<HTMLElement>(".bk-day") : target)?.focus({
          preventScroll: true,
        });
      });
      return;
    }
    // Honeypot: a hidden field only bots fill. They see the normal next step; nothing is sent.
    const trap = ref.current?.querySelector<HTMLInputElement>("#bf-website")?.value;
    if (trap) {
      bot.current = true;
      setStep("choose");
      return;
    }

    // Demo follows normal validation but never creates a lead or queues delivery.
    if (preview) {
      setMsgPhone((normalized ?? "").replace(/^\+374(\d{2})(\d+)$/, "$1 $2"));
      setApp(null);
      setMsgError(false);
      setStep("choose");
      return;
    }
    const again = lead.current;
    lead.current = {
      event: again ? "lead_updated" : "lead_created",
      lead_id: (again?.["lead_id"] as string | undefined) ?? newLeadId(),
      created_at: (again?.["created_at"] as string | undefined) ?? new Date().toISOString(),
      clinic_id: BOOKING.clinicId,
      clinic_name: BOOKING.clinicName,
      clinic_phone: BOOKING.phoneDisplay,
      name: `${name.trim()} ${surname.trim()}`.trim(),
      phone: normalized,
      service,
      doctor,
      preferred_day: (() => {
        const d = days.find((x) => x.key === day);
        return d ? `${d.day}, ${d.date} ${d.month}` : "ցանկացած";
      })(),
      preferred_time: (() => {
        const x = TIMES.find((v) => v.id === time)!;
        return `${x.label} (${x.hint})`;
      })(),
      contact_preference: "call",
      messenger: "",
      consent: true,
      ...visitSource(window.location),
      status: "new",
    };
    // Not sent yet: kept (and refreshed if the visitor comes back to fix the form) until step 2.
    if (!desk.current.sent) {
      desk.current.body = frontDeskBooking({
        clinicId: BOOKING.clinicId,
        name: String(lead.current["name"]),
        phone: normalized ?? "",
        channel: "call",
        dayKey: day,
        window: time,
        service,
      });
    }
    setBusy(true);
    const saved = await sendLead(BOOKING.webhookUrl, lead.current);
    if (!saved) await flushDesk("call");
    setBusy(false);
    if (saved) {
      track("lead_submitted");
      setApp(null);
      setMsgError(false);
      setCalled(false);
      setStep("choose");
      track("step2_shown");
    } else {
      setStep("fallback");
      track("fallback_shown");
    }
  };

  // Tapping a messenger selects it (tap again to undo) and offers the visitor's number to check.
  const pick = (m: Messenger) => {
    if (busy) return;
    setMsgError(false);
    if (app === m) {
      setApp(null);
      return;
    }
    if (!msgPhone)
      setMsgPhone(String(lead.current?.["phone"] ?? "").replace(/^\+374(\d{2})(\d+)$/, "$1 $2"));
    setApp(m);
  };

  const choose = async (preference: ContactPreference, messenger: Messenger | null = null) => {
    if (busy) return;
    const number = messenger ? normalizePhone(msgPhone) : null;
    if (messenger && !number) {
      setMsgError(true);
      ref.current?.querySelector<HTMLInputElement>("#bf-msg-phone")?.focus();
      return;
    }
    track(preference === "call" ? "pref_call" : `pref_message_${messenger!}`);
    setPref(preference);
    setApp(messenger);
    setMsgNumber(number ?? "");
    if (!preview && !bot.current && lead.current) {
      setBusy(true);
      const channel: FrontDeskChannel =
        messenger === "whatsapp" || messenger === "viber" ? messenger : "call";
      const [saved, desked] = await Promise.all([
        sendLead(BOOKING.webhookUrl, {
          ...lead.current,
          event: "lead_updated",
          contact_preference: preference,
          messenger: messenger ?? "",
          messenger_phone: number ?? "",
          updated_at: new Date().toISOString(),
        }),
        flushDesk(channel, number ?? undefined),
      ]);
      setBusy(false);
      if (!saved || !desked) {
        setUpdateFailed(true);
        track("fallback_shown");
      }
    }
    // Call: confirmed right here (the messengers stay for booking now); message: the confirmation step.
    if (preference === "call") {
      setCalled(true);
      setApp(null);
    } else setStep("done");
  };

  // Call-back times before the visit (clinic clock), hours of one day only: the first day with all
  // three windows, else the day with the most. With no time left before the visit (booked late at
  // night for the next morning), the one window that runs into the visit is offered instead.
  const visitOffset = Math.max(
    0,
    days.findIndex((x) => x.key === day),
  );
  // Set when every call time left before the visit falls on a single day.
  let tightDay = false;
  const callWindows = (): CallWindow[] => {
    tightDay = false;
    const VISIT = { morning: [540, 720], midday: [720, 900], evening: [900, undefined] } as Record<
      string,
      [number, number | undefined]
    >;
    const [visitStart, visitEnd] = VISIT[time] ?? [undefined, undefined];
    const all = callbackWindows(new Date(), BOOKING.hours, BOOKING.timezone, {
      untilOffset: visitOffset,
      untilMinutes: visitStart,
    });
    if (!all.length) {
      tightDay = true;
      return callbackWindows(new Date(), BOOKING.hours, BOOKING.timezone, {
        untilOffset: visitOffset,
        untilMinutes: visitEnd,
      }).slice(0, 1);
    }
    const byDay = [...new Set(all.map((w) => w.offset))].map((o) =>
      all.filter((w) => w.offset === o),
    );
    if (byDay.length === 1) tightDay = true;
    return (
      byDay.find((d) => d.length >= 3) ?? byDay.reduce((a, b) => (b.length > a.length ? b : a))
    ).slice(0, 3);
  };
  const windows = step === "callback" ? callWindows() : [];
  const slotKey = (w: CallWindow) => `${w.offset}-${w.start}`;
  const dayWord = (offset: number) => {
    const d = days[offset];
    return offset === 0
      ? "Այսօր"
      : offset === 1
        ? "Վաղը"
        : d
          ? `${d.weekday}, ${d.date} ${d.month}`
          : "";
  };
  const openCallback = () => {
    if (busy) return;
    const first = callWindows()[0];
    setSlot(first ? slotKey(first) : "asap");
    setApp(null);
    setMsgError(false);
    setStep("callback");
  };
  const confirmCall = async () => {
    if (busy) return;
    const w = windows.find((x) => slotKey(x) === slot) ?? null;
    track("pref_call");
    setPref("call");
    setApp(null);
    setCallback(w);
    if (!preview && !bot.current && lead.current) {
      setBusy(true);
      const [saved, desked] = await Promise.all([
        sendLead(BOOKING.webhookUrl, {
          ...lead.current,
          event: "lead_updated",
          contact_preference: "call",
          messenger: "",
          messenger_phone: "",
          callback_slot: w
            ? `${days[w.offset] ? `${days[w.offset]!.weekday}, ${days[w.offset]!.date} ${days[w.offset]!.month}` : ""} ${w.start}–${w.end}`
            : S.callback_asap,
          updated_at: new Date().toISOString(),
        }),
        flushDesk("call"),
      ]);
      setBusy(false);
      if (!saved || !desked) {
        setUpdateFailed(true);
        track("fallback_shown");
      }
    }
    setStep("done");
  };
  const callbackLine = () => {
    if (!callback) return calledLine();
    const when =
      callback.offset === 0
        ? S.day_today
        : callback.offset === 1
          ? S.day_tomorrow
          : `${DAYS_FULL[callback.weekday]}, ${days[callback.offset]?.date ?? ""} ${days[callback.offset]?.month ?? ""}`;
    return fmt(S.callback_done, { when, start: callback.start, end: callback.end });
  };

  // What the visitor picked, shown back to them so they don't have to go back and check.
  const summary = (() => {
    const d = days.find((x) => x.key === day);
    const tm = TIMES.find((v) => v.id === time)!;
    return [
      doctor !== FIRST_AVAILABLE ? doctor : "",
      d ? `${d.weekday}, ${d.date} ${d.month}` : "",
      `${tm.label} ${tm.hint}`,
    ].filter(Boolean);
  })();

  // The top button steps back: to the form from step 2 or the fallback, to step 2 from the confirmation.
  const back = () => {
    if (busy) return;
    if (step === "form") close();
    else if (step === "done" || step === "callback") {
      setStep("choose");
      setApp(null);
    } else {
      setStep("form");
      setApp(null);
      setCalled(false);
    }
  };

  const title = {
    form: S.form_title,
    choose: S.options_title,
    callback: S.callback_title,
    fallback: S.fallback_title,
    done: preview
      ? "Փորձարկումն ավարտված է"
      : updateFailed
        ? S.received_title
        : app
          ? fmt(S.check_app_title, { app: MESSENGER_NAMES[app] })
          : S.done_call_title,
  }[step];

  return (
    <div
      className="bk bf"
      data-state={closing ? "closing" : "open"}
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-title"
    >
      <button className="bk-scrim" aria-label={S.close} tabIndex={-1} onClick={() => close()} />
      <div ref={ref} className="bk-sheet bf-sheet" data-lenis-prevent>
        <span className="bk-grabber" aria-hidden="true" />
        <header className="bk-head">
          <div>
            {step === "form" ? (
              <p className="bk-caption bk-rating">
                <span aria-hidden="true">★</span> {CONFIG.rating.value} · {BOOKING_RATING} կարծիք
                Google-ում
              </p>
            ) : (
              <p className="bk-caption">
                {preview ? "Փորձնական տարբերակ" : step === "choose" ? S.choose_caption : " "}
              </p>
            )}
            <h2 id="booking-title" ref={heading} tabIndex={-1} className="bk-title">
              {step === "form" ? (
                <>
                  {title} <span className="bk-serif">{S.form_title_serif}</span>
                </>
              ) : (
                title
              )}
            </h2>
          </div>
          <button
            type="button"
            className="bk-close"
            aria-label={step === "form" ? S.close : S.back}
            onClick={back}
          >
            <ChevronLeft />
          </button>
        </header>
        {/* The clinic's number stays in view on every step. */}

        <div key={step} className="bf-step" aria-live="polite">
          {step === "form" && (
            <form
              autoComplete={preview ? "off" : undefined}
              className="bk-form"
              noValidate
              onSubmit={submit}
              onFocus={begin}
              onInput={begin}
            >
              {preview && (
                <p role="note" className="bk-label">
                  Փորձնական տարբերակ․ տվյալները չեն պահպանվում կամ ուղարկվում։
                </p>
              )}
              {/* Service: like the doctor, two buttons; the second unfolds the services only when asked for. */}
              <fieldset className="bk-group">
                <legend className="bk-label">Ծառայություն</legend>
                <div className="bk-chips">
                  <button
                    type="button"
                    className="bk-chip"
                    aria-pressed={service === CONSULT}
                    onClick={() => {
                      setService(CONSULT);
                      setPickingService(false);
                    }}
                  >
                    <span>{CONSULT}</span>
                  </button>
                  <button
                    type="button"
                    className="bk-chip bk-chip-arrow"
                    aria-label={S.pick_service}
                    aria-expanded={pickingService}
                    aria-controls="bk-service-list"
                    onClick={() => setPickingService((p) => !p)}
                  >
                    <ChevronDown
                      className="bk-chip-chevron"
                      data-open={pickingService}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                {/* The picked service sits right under the main chip. */}
                {service !== CONSULT && (
                  <div className="bk-chips bf-picked">
                    <button
                      type="button"
                      className="bk-chip"
                      aria-pressed="true"
                      onClick={() => setPickingService((p) => !p)}
                    >
                      <span>{service}</span>
                    </button>
                  </div>
                )}
                {pickingService && (
                  <>
                    <div id="bk-service-list" className="bk-chips bk-doctor-list">
                      {SERVICES.filter((s) => s.title !== service).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className="bk-chip"
                          aria-pressed={service === s.title}
                          onClick={() => {
                            setService(s.title);
                            setPickingService(false);
                          }}
                        >
                          <span>{s.title}</span>
                        </button>
                      ))}
                    </div>
                    <p className="bf-hint">{S.pick_service_hint}</p>
                  </>
                )}
              </fieldset>
              {/* Doctor: two buttons; the second unfolds the list of doctors only when asked for. */}
              <fieldset className="bk-group">
                <legend className="bk-label">Բժիշկ</legend>
                <div className="bk-chips">
                  <button
                    type="button"
                    className="bk-chip"
                    aria-pressed={doctor === FIRST_AVAILABLE}
                    onClick={() => {
                      setDoctor(FIRST_AVAILABLE);
                      setPicking(false);
                    }}
                  >
                    <span>{FIRST_AVAILABLE}</span>
                  </button>
                  <button
                    type="button"
                    className="bk-chip bk-chip-arrow"
                    aria-label="Ընտրել բժշկին"
                    aria-expanded={picking}
                    aria-controls="bk-doctor-list"
                    onClick={() => setPicking((p) => !p)}
                  >
                    <ChevronDown
                      className="bk-chip-chevron"
                      data-open={picking}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                {doctor !== FIRST_AVAILABLE && (
                  <div className="bk-chips bf-picked">
                    <button
                      type="button"
                      className="bk-chip"
                      aria-pressed="true"
                      onClick={() => setPicking((p) => !p)}
                    >
                      <span>{doctor}</span>
                    </button>
                  </div>
                )}
                {picking && (
                  <div id="bk-doctor-list" className="bk-chips bk-doctor-list">
                    {doctors
                      .filter((d) => d !== FIRST_AVAILABLE && d !== doctor)
                      .map((d) => (
                        <button
                          key={d}
                          type="button"
                          className="bk-chip"
                          aria-pressed={doctor === d}
                          onClick={() => {
                            setDoctor(d);
                            setPicking(false);
                          }}
                        >
                          <span>{d}</span>
                          {DOCTORS.find((x) => x.name === d) && (
                            <small>{DOCTORS.find((x) => x.name === d)!.specialty}</small>
                          )}
                        </button>
                      ))}
                  </div>
                )}
              </fieldset>

              <fieldset id="bf-days" className="bk-group">
                <legend className="bk-label">Նախընտրելի օր</legend>
                <div className="bk-days">
                  {days.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      className="bk-day"
                      disabled={d.closed}
                      aria-label={
                        d.closed ? `${d.day}, ${d.date} ${d.month}, կլինիկան փակ է` : undefined
                      }
                      aria-pressed={day === d.key}
                      aria-describedby={errors.day ? "bf-day-error" : undefined}
                      onClick={() => {
                        setDay(d.key);
                        setErrors((x) => ({ ...x, day: false }));
                      }}
                    >
                      <small>{d.day}</small>
                      <strong>{d.date}</strong>
                      <small>{d.closed ? "Փակ" : d.month}</small>
                    </button>
                  ))}
                </div>
                {errors.day && (
                  <span id="bf-day-error" className="bf-error-pill" role="alert">
                    {S.error_day}
                  </span>
                )}
              </fieldset>
              <Chips
                label={S.time_label}
                note={S.time_hint}
                value={time}
                onChange={setTime}
                options={TIMES.map((x) => ({
                  id: x.id,
                  text: x.label,
                  // Evening ends when the clinic closes that day (Saturday: 15–18).
                  hint:
                    x.id === "evening"
                      ? eveningHint(BOOKING.hours, days.find((d) => d.key === day)?.dayIndex ?? 1)
                      : x.hint,
                }))}
              />

              <div className="bk-fields bf-contact-fields">
                <div className="bf-name-row">
                  <label className="bk-field">
                    <span className="bk-label">{S.name_label}</span>
                    <input
                      id="bf-name"
                      autoComplete={preview ? "off" : "given-name"}
                      placeholder={S.name_placeholder}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <label className="bk-field">
                    <span className="bk-label">{S.surname_label}</span>
                    <input
                      id="bf-surname"
                      autoComplete={preview ? "off" : "family-name"}
                      placeholder={S.surname_placeholder}
                      value={surname}
                      onChange={(e) => setSurname(e.target.value)}
                    />
                  </label>
                </div>
                <label className="bk-field">
                  <span className="bk-label">{S.phone_label}</span>
                  <span className="bf-tel">
                    <span className="bf-tel-code" aria-hidden="true">
                      +374
                    </span>
                    <input
                      id="bf-phone"
                      type="tel"
                      autoComplete={preview ? "off" : "tel-national"}
                      inputMode="tel"
                      placeholder="55 123456"
                      value={phone}
                      aria-invalid={errors.phone || undefined}
                      aria-describedby={errors.phone ? "bf-phone-error" : undefined}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setErrors((x) => ({ ...x, phone: false }));
                      }}
                    />
                  </span>
                  {errors.phone && (
                    <span id="bf-phone-error" className="bf-error">
                      {S.error_phone}
                    </span>
                  )}
                </label>
              </div>
              {/* Honeypot for bots: hidden from people and from screen readers. No CAPTCHA. */}
              <input
                id="bf-website"
                name="website"
                className="bf-trap"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
              />

              <div className="bf-submit">
                <button type="submit" className="bf-primary" disabled={busy} aria-busy={busy}>
                  {busy ? S.sending : S.submit}
                  <ArrowUpRight aria-hidden="true" />
                </button>
                <p className="bf-consent">
                  {preview ? (
                    "Օգտագործեք փորձնական տվյալներ։"
                  ) : (
                    <>Այցի օրը և ժամը կհաստատվեն կլինիկայի կողմից։ {S.consent_line}</>
                  )}
                </p>
              </div>
            </form>
          )}

          {step === "choose" && (
            <div className="bf-body bf-body-choose">
              <p className="bf-note">
                {preview
                  ? "Փորձնական քայլ․ ընտրեք կապի եղանակը։"
                  : name.trim()
                    ? fmt(S.choose_named, { name: name.trim() })
                    : S.fallback_text}
              </p>
              <Summary items={summary} />
              <div>
                <p className="bk-label bf-option-label">{S.option_1}</p>
                <button type="button" className="bf-callbtn" disabled={busy} onClick={openCallback}>
                  <Phone className="bf-callbtn-icon" aria-hidden="true" />
                  <span className="bf-callbtn-label">{S.confirm_call}</span>
                  {hoursNext() && <small className="bf-callbtn-hours">{hoursNext()}</small>}
                </button>
              </div>
              {apps.length > 0 && (
                <div>
                  <p className="bk-label bf-option-label">{S.option_2}</p>
                  <div className="bf-msgs">
                    {apps.map((m) => {
                      if (app && app !== m.id) {
                        // The first app not picked turns into the visitor's number; any others step aside.
                        if (apps.find((x) => x.id !== app)!.id !== m.id) return null;
                        return (
                          <label key="number" className="bk-field bf-msg-num">
                            <span className="sr-only">
                              {fmt(S.messenger_number, { app: MESSENGER_NAMES[app] })}
                            </span>
                            <span className="bf-tel">
                              <span className="bf-tel-code" aria-hidden="true">
                                +374
                              </span>
                              <input
                                id="bf-msg-phone"
                                type="tel"
                                inputMode="tel"
                                autoComplete={preview ? "off" : "tel-national"}
                                value={msgPhone}
                                aria-invalid={msgError || undefined}
                                aria-describedby="bf-msg-hint"
                                onChange={(e) => {
                                  setMsgPhone(e.target.value);
                                  setMsgError(false);
                                }}
                              />
                            </span>
                          </label>
                        );
                      }
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className="bf-msg"
                          data-app={m.id}
                          aria-pressed={app === m.id}
                          disabled={busy}
                          onClick={() => pick(m.id)}
                        >
                          <BrandIcon app={m.id} />
                          {MESSENGER_NAMES[m.id]}
                        </button>
                      );
                    })}
                  </div>
                  {(() => {
                    if (!app) return null;
                    const text = msgError
                      ? S.error_phone
                      : fmt(S.check_number, { app: MESSENGER_NAMES[app] });
                    return (
                      <p
                        id="bf-msg-hint"
                        key={text}
                        className={`bf-hint bf-hint-dark bf-swap${app ? " bf-hint-pill" : ""}`}
                        data-error={msgError || undefined}
                      >
                        {text}
                      </p>
                    );
                  })()}
                  <p className="bf-hint bf-hint-dark bf-perks">
                    {preview
                      ? "Փորձնական ռեժիմում հաղորդագրություն չի ուղարկվում։"
                      : S.msg_perks
                          .split(/(այցից առաջ հիշեցումները|արագ, ավտոմատ, 24\/7։)/)
                          .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}
                  </p>
                </div>
              )}
              <div className="bf-reveal bf-reveal-btn" data-open={!!app}>
                <div>
                  <button
                    type="button"
                    className="bf-primary"
                    disabled={busy || !app}
                    aria-busy={busy}
                    tabIndex={app ? 0 : -1}
                    onClick={() => app && choose("message", app)}
                  >
                    {busy ? S.sending : S.send}
                    <ArrowUpRight aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === "callback" && (
            <div className="bf-body">
              <p className="bf-note">
                {preview ? "Ընտրեք փորձնական զանգի ժամը։ Զանգ չի կատարվի։" : S.callback_note}
              </p>
              <Summary items={summary} />
              <fieldset className="bk-group">
                <legend className="bk-label">{S.callback_suggested}</legend>
                {/* Hours only (the confirmation names the day). */}
                <div className="bf-slots">
                  {(windows.length ? windows : [null]).map((w) => {
                    const k = w ? slotKey(w) : "asap";
                    return (
                      <button
                        key={k}
                        type="button"
                        className="bf-slot"
                        aria-pressed={slot === k}
                        onClick={() => setSlot(k)}
                      >
                        {w ? (
                          <span className="bf-slot-time">
                            {w.start}–{w.end}
                          </span>
                        ) : (
                          <span className="bf-slot-day">{S.callback_asap}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {/* Only when the call times are squeezed into one day: always with a single time; with more, only
                    once the last one (closest to the visit) is picked. Two days or more: no note. */}
                {tightDay &&
                  (windows.length <= 1 || slot === slotKey(windows[windows.length - 1]!)) && (
                    <p className="bf-hint bf-hint-dark bf-slots-note">
                      {windows.length <= 1 ? S.callback_one : S.callback_few}
                    </p>
                  )}
              </fieldset>
              <button
                type="button"
                className="bf-primary"
                disabled={busy}
                aria-busy={busy}
                onClick={confirmCall}
              >
                {busy ? S.sending : S.callback_confirm}
                <Check aria-hidden="true" />
              </button>
            </div>
          )}

          {step === "done" && (
            <div className="bf-body">
              <Summary items={summary} />
              {/* Messenger path: the note below says what happens next, so no timing line here. */}
              {!preview && pref === "call" && <p className="bf-reply">{callbackLine()}</p>}
              {preview ? (
                <p role="status" className="bf-reply">
                  {app ? MESSENGER_NAMES[app] : "Հեռախոսազանգ"} · Հայտ չի ուղարկվել։ Տվյալները չեն
                  պահպանվել։ Զանգ կամ հաղորդագրություն չի լինելու։
                </p>
              ) : updateFailed ? (
                <>
                  {/* The update did not reach the clinic: never a dead end. */}
                  <p className="bf-note">{S.update_failed}</p>
                  <CallNow
                    className="bf-secondary"
                    label={fmt(S.or_call_now, { phone: BOOKING.phoneDisplay })}
                  />
                  {BOOKING.messengers.length > 0 && <ChatButtons />}
                </>
              ) : (
                app && (
                  <p className="bf-reply bf-reply-sub">
                    {fmt(S.check_app_note, {
                      app: MESSENGER_NAMES[app],
                      number: msgNumber.replace(/^\+374(\d{2})(\d+)$/, "+374 $1 $2"),
                    })}
                  </p>
                )
              )}
              <button type="button" className="bf-primary" onClick={() => close()}>
                {S.done}
              </button>
            </div>
          )}

          {step === "fallback" && (
            <div className="bf-body">
              <p className="bf-note">{S.fallback_text}</p>
              <CallNow
                className="bf-primary"
                label={fmt(S.or_call_now, { phone: BOOKING.phoneDisplay })}
              />
              <ChatButtons />
              <button
                type="button"
                className="bf-secondary"
                disabled={busy}
                onClick={() => {
                  setStep("form");
                }}
              >
                <RotateCcw aria-hidden="true" />
                {S.retry}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
