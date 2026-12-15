import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, ChevronDown, MessageCircle, Phone, RotateCcw, X } from "lucide-react";
import { BOOKING, CONFIG, DOCTORS, FIRST_AVAILABLE, MESSENGER_NAMES, SERVICES } from "@/lib/clinic";
import { useSheet } from "@/components/useSheet";
import { DAYS_FULL, fmt, S } from "@/lib/booking-strings";
import { replyTiming } from "@/lib/booking-time";
import { newLeadId, normalizePhone, sendLead, track, visitSource, type ContactPreference, type Messenger } from "@/lib/lead";

const BOOKING_RATING = CONFIG.rating.count;

/** Optional context from the button that opened the form (a service card, a doctor). */
export type BookingPreset = { service?: string; doctor?: string };

type Step = "form" | "choose" | "done" | "fallback";

const CONSULT = "Խորհրդատվություն";
const TIMES = [{ id: "morning", label: "Առավոտ", hint: "09–12" }, { id: "midday", label: "Կեսօր", hint: "12–15" }, { id: "evening", label: "Երեկո", hint: "15–19" }];

// Our own Armenian names: browsers' built-in Armenian date formatting is missing in several engines.
const WEEKDAYS = ["Կիր", "Երկ", "Երք", "Չրք", "Հնգ", "Ուրբ", "Շբթ"];
const MONTHS = ["հունվ", "փետր", "մարտ", "ապր", "մայիս", "հունիս", "հուլիս", "օգոստ", "սեպտ", "հոկտ", "նոյ", "դեկ"];

/** The next seven days, starting today, labelled in Armenian. */
function nextDays() {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    return { key, day: i === 0 ? "Այսօր" : i === 1 ? "Վաղը" : WEEKDAYS[d.getDay()]!, date: d.getDate(), month: MONTHS[d.getMonth()]! };
  });
}

function Chips<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; text: string; hint?: string | undefined }[]; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset className="bk-group">
      <legend className="bk-label">{label}</legend>
      <div className="bk-chips">
        {options.map(o => (
          <button key={o.id} type="button" className="bk-chip" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
            <span>{o.text}</span>{o.hint && <small>{o.hint}</small>}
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
      <Phone aria-hidden="true" />{label ?? BOOKING.phoneDisplay}
    </a>
  );
}

/** Direct chat buttons for the messengers the clinic has (Viber, WhatsApp, Telegram). Same tab. */
export function ChatButtons({ className = "" }: { className?: string }) {
  if (!BOOKING.messengers.length) return null;
  return (
    <div className={`bf-apps ${className}`}>
      {BOOKING.messengers.map(m => (
        <a key={m.id} className="bf-app" data-app={m.id} href={m.href} onClick={() => track(`direct_chat_click_${m.id}`)}>
          <MessageCircle aria-hidden="true" />{MESSENGER_NAMES[m.id]}
        </a>
      ))}
    </div>
  );
}

/** When the clinic will answer, honest about opening hours (clinic time zone). */
function replyLine(pref: ContactPreference, app: Messenger | null, now = new Date()) {
  const appName = app ? MESSENGER_NAMES[app] : "";
  const t = replyTiming(now, BOOKING.hours, BOOKING.timezone, BOOKING.responseMinutes);
  const message = pref === "message" && app;
  if (t.kind === "soon") return fmt(message ? S.soon_message : S.soon_call, { app: appName, minutes: BOOKING.responseMinutes });
  if (t.kind === "later" && BOOKING.afterHoursMode === "next_opening") {
    const day = t.when === "today" ? S.day_today : t.when === "tomorrow" ? S.day_tomorrow : DAYS_FULL[t.weekday]!;
    return fmt(message ? S.later_message : S.later_call, { app: appName, day, time: t.time });
  }
  return fmt(message ? S.general_message : S.general_call, { app: appName, hours: BOOKING.hoursText });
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
export function BookingSheet({ open, preset, onClose }: { open: boolean; preset: BookingPreset; onClose: () => void }) {
  const [step, setStep] = useState<Step>("form");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState(CONSULT);
  const [doctor, setDoctor] = useState(FIRST_AVAILABLE);
  const [picking, setPicking] = useState(false);
  const [pickingService, setPickingService] = useState(false);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("morning");
  const [errors, setErrors] = useState<{ name?: boolean; phone?: boolean }>({});
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const [pref, setPref] = useState<ContactPreference>("call");
  const [app, setApp] = useState<Messenger | null>(null);
  const [updateFailed, setUpdateFailed] = useState(false);
  const lead = useRef<Record<string, unknown> | null>(null);
  const started = useRef(false);
  const bot = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { ref, closing, close, reopen } = useSheet(open, onClose);
  const days = useMemo(() => (open ? nextDays() : []), [open]);

  // Every opening starts a fresh request (a service card or doctor may preset the choices).
  useEffect(() => {
    if (!open) return;
    setStep("form"); setName(""); setPhone(""); setErrors({}); setBusy(false);
    setService(preset.service ?? CONSULT); setDoctor(preset.doctor ?? FIRST_AVAILABLE); setPicking(false); setPickingService(false); setDay(""); setTime("morning");
    setWriting(false); setPref("call"); setApp(null); setUpdateFailed(false);
    lead.current = null; started.current = false; bot.current = false;
    reopen();
  }, [open, preset, reopen]);

  // Each new step is announced: focus moves to its title.
  useEffect(() => { if (open && step !== "form") heading.current?.focus(); }, [open, step]);

  if (!open) return null;
  const doctors = [FIRST_AVAILABLE, ...DOCTORS.map(d => d.name), ...(preset.doctor && !DOCTORS.some(d => d.name === preset.doctor) ? [preset.doctor] : [])];

  const begin = () => { if (!started.current) { started.current = true; track("form_started"); } };

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (busy) return;
    const normalized = normalizePhone(phone);
    const next = { name: !name.trim(), phone: !normalized };
    setErrors(next);
    if (next.name || next.phone) {
      ref.current?.querySelector<HTMLInputElement>(next.name ? "#bf-name" : "#bf-phone")?.focus();
      return;
    }
    // Honeypot: a hidden field only bots fill. They see the normal next step; nothing is sent.
    const trap = ref.current?.querySelector<HTMLInputElement>("#bf-website")?.value;
    if (trap) { bot.current = true; setStep("choose"); return; }

    lead.current ??= {
      event: "lead_created",
      lead_id: newLeadId(),
      created_at: new Date().toISOString(),
      clinic_id: BOOKING.clinicId,
      clinic_name: BOOKING.clinicName,
      clinic_phone: BOOKING.phoneDisplay,
      name: name.trim(),
      phone: normalized,
      service,
      doctor,
      preferred_day: (() => { const d = days.find(x => x.key === day); return d ? `${d.day}, ${d.date} ${d.month}` : "ցանկացած"; })(),
      preferred_time: (() => { const x = TIMES.find(v => v.id === time)!; return `${x.label} (${x.hint})`; })(),
      contact_preference: "call",
      messenger: "",
      consent: true,
      ...visitSource(window.location),
      status: "new",
    };
    setBusy(true);
    const saved = await sendLead(BOOKING.webhookUrl, lead.current);
    setBusy(false);
    if (saved) { track("lead_submitted"); setStep("choose"); track("step2_shown"); }
    else { setStep("fallback"); track("fallback_shown"); }
  };

  const choose = async (preference: ContactPreference, messenger: Messenger | null = null) => {
    if (busy) return;
    track(preference === "call" ? "pref_call" : `pref_message_${messenger!}`);
    setPref(preference); setApp(messenger);
    if (!bot.current && lead.current) {
      setBusy(true);
      const saved = await sendLead(BOOKING.webhookUrl, {
        ...lead.current, event: "lead_updated", contact_preference: preference, messenger: messenger ?? "", updated_at: new Date().toISOString(),
      });
      setBusy(false);
      if (!saved) { setUpdateFailed(true); track("fallback_shown"); }
    }
    setStep("done");
  };

  const title = { form: S.form_title, choose: S.choose_title, done: S.received_title, fallback: S.fallback_title }[step];

  return (
    <div className="bk bf" data-state={closing ? "closing" : "open"} role="dialog" aria-modal="true" aria-labelledby="booking-title">
      <button className="bk-scrim" aria-label={S.close} tabIndex={-1} onClick={() => close()} />
      <div ref={ref} className="bk-sheet bf-sheet" data-lenis-prevent>
        <span className="bk-grabber" aria-hidden="true" />
        <header className="bk-head">
          <div>
            {step === "form"
              ? <p className="bk-caption bk-rating"><span aria-hidden="true">★</span> {CONFIG.rating.value} · {BOOKING_RATING} կարծիք Google-ում</p>
              : <p className="bk-caption">{step === "choose" ? S.choose_caption : " "}</p>}
            <h2 id="booking-title" ref={heading} tabIndex={-1} className="bk-title">
              {step === "form" ? <>{title} <span className="bk-serif">{S.form_title_serif}</span></> : title}
            </h2>
          </div>
          <button type="button" className="bk-close" aria-label={S.close} onClick={() => close()}><X /></button>
        </header>
        {/* The clinic's number stays in view on every step. */}
        <CallNow className="bf-phone" />

        <div key={step} className="bf-step" aria-live="polite">
          {step === "form" && (
            <form className="bk-form" noValidate onSubmit={submit} onFocus={begin} onInput={begin}>
              {/* Service: like the doctor, two buttons; the second unfolds the services only when asked for. */}
              <fieldset className="bk-group">
                <legend className="bk-label">Ծառայություն</legend>
                <div className="bk-chips">
                  <button type="button" className="bk-chip" aria-pressed={service === CONSULT} onClick={() => { setService(CONSULT); setPickingService(false); }}>
                    <span>{CONSULT}</span>
                  </button>
                  <button type="button" className="bk-chip" aria-pressed={service !== CONSULT} aria-expanded={pickingService} aria-controls="bk-service-list" onClick={() => setPickingService(p => !p)}>
                    <span>{service !== CONSULT ? service : S.pick_service}</span><ChevronDown className="bk-chip-chevron" data-open={pickingService} aria-hidden="true" />
                  </button>
                </div>
                {pickingService && (
                  <>
                    <div id="bk-service-list" className="bk-chips bk-doctor-list">
                      {SERVICES.map(s => (
                        <button key={s.id} type="button" className="bk-chip" aria-pressed={service === s.title} onClick={() => { setService(s.title); setPickingService(false); }}>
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
                  <button type="button" className="bk-chip" aria-pressed={doctor === FIRST_AVAILABLE} onClick={() => { setDoctor(FIRST_AVAILABLE); setPicking(false); }}>
                    <span>{FIRST_AVAILABLE}</span>
                  </button>
                  <button type="button" className="bk-chip" aria-pressed={doctor !== FIRST_AVAILABLE} aria-expanded={picking} aria-controls="bk-doctor-list" onClick={() => setPicking(p => !p)}>
                    <span>{doctor !== FIRST_AVAILABLE ? doctor : "Ընտրել բժշկին"}</span><ChevronDown className="bk-chip-chevron" data-open={picking} aria-hidden="true" />
                  </button>
                </div>
                {picking && (
                  <div id="bk-doctor-list" className="bk-chips bk-doctor-list">
                    {doctors.filter(d => d !== FIRST_AVAILABLE).map(d => (
                      <button key={d} type="button" className="bk-chip" aria-pressed={doctor === d} onClick={() => { setDoctor(d); setPicking(false); }}>
                        <span>{d}</span>{DOCTORS.find(x => x.name === d) && <small>{DOCTORS.find(x => x.name === d)!.specialty}</small>}
                      </button>
                    ))}
                  </div>
                )}
              </fieldset>

              <fieldset className="bk-group">
                <legend className="bk-label">Նախընտրելի օր</legend>
                <div className="bk-days">
                  {days.map(d => (
                    <button key={d.key} type="button" className="bk-day" aria-pressed={day === d.key} onClick={() => setDay(d.key)}>
                      <small>{d.day}</small><strong>{d.date}</strong><small>{d.month}</small>
                    </button>
                  ))}
                </div>
              </fieldset>
              <Chips label="Ժամ" value={time} onChange={setTime} options={TIMES.map(x => ({ id: x.id, text: x.label, hint: x.hint }))} />

              <div className="bk-fields">
                <label className="bk-field">
                  <span className="bk-label">{S.name_label}</span>
                  <input id="bf-name" autoComplete="name" placeholder={S.name_placeholder} value={name} aria-invalid={errors.name || undefined}
                    aria-describedby={errors.name ? "bf-name-error" : undefined} onChange={e => { setName(e.target.value); setErrors(x => ({ ...x, name: false })); }} />
                  {errors.name && <span id="bf-name-error" className="bf-error">{S.error_name}</span>}
                </label>
                <label className="bk-field">
                  <span className="bk-label">{S.phone_label}</span>
                  <span className="bf-tel">
                    <span className="bf-tel-code" aria-hidden="true">+374</span>
                    <input id="bf-phone" type="tel" autoComplete="tel-national" inputMode="tel" placeholder="55 123456" value={phone} aria-invalid={errors.phone || undefined}
                      aria-describedby={errors.phone ? "bf-phone-error" : undefined} onChange={e => { setPhone(e.target.value); setErrors(x => ({ ...x, phone: false })); }} />
                  </span>
                  {errors.phone && <span id="bf-phone-error" className="bf-error">{S.error_phone}</span>}
                </label>
              </div>
              {/* Honeypot for bots: hidden from people and from screen readers. No CAPTCHA. */}
              <input id="bf-website" name="website" className="bf-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" />

              <div className="bf-submit">
                <button type="submit" className="bf-primary" disabled={busy} aria-busy={busy}>{busy ? S.sending : S.submit}<ArrowUpRight aria-hidden="true" /></button>
                <p className="bf-consent">{S.consent_line}</p>
                <p className="bf-247">{line247()}</p>
              </div>
            </form>
          )}

          {step === "choose" && (
            <div className="bf-body">
              <div className="bf-choice">
                <button type="button" className="bf-option" aria-pressed={!writing} disabled={busy} onClick={() => choose("call")}>
                  <Phone aria-hidden="true" /><span>{S.btn_call}</span>
                </button>
                {BOOKING.messengers.length > 0 && (
                  <button type="button" className="bf-option" aria-pressed={writing} aria-expanded={writing} aria-controls="bf-app-list" disabled={busy} onClick={() => setWriting(w => !w)}>
                    <MessageCircle aria-hidden="true" /><span>{S.btn_write}</span>
                  </button>
                )}
              </div>
              {writing && (
                <fieldset id="bf-app-list" className="bk-group">
                  <legend className="bk-label">{S.choose_app}</legend>
                  <div className="bf-apps">
                    {BOOKING.messengers.map(m => (
                      <button key={m.id} type="button" className="bf-app" data-app={m.id} disabled={busy} onClick={() => choose("message", m.id)}>
                        <MessageCircle aria-hidden="true" />{MESSENGER_NAMES[m.id]}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              {busy && <p className="bf-note" role="status">{S.saving}</p>}
              <p className="bf-247">{line247()}</p>
            </div>
          )}

          {step === "done" && (
            <div className="bf-body">
              <p className="bf-reply">{replyLine(pref, app)}</p>
              {updateFailed && <p className="bf-note">{S.update_failed}</p>}
              <CallNow className="bf-secondary" label={fmt(S.or_call_now, { phone: BOOKING.phoneDisplay })} />
              {BOOKING.messengers.length > 0 && <><p className="bk-label bf-or">{S.or_write_first}</p><ChatButtons /></>}
              <p className="bf-247">{line247()}</p>
              <button type="button" className="bf-primary" onClick={() => close()}>{S.done}</button>
            </div>
          )}

          {step === "fallback" && (
            <div className="bf-body">
              <p className="bf-note">{S.fallback_text}</p>
              <CallNow className="bf-primary" label={fmt(S.or_call_now, { phone: BOOKING.phoneDisplay })} />
              <ChatButtons />
              <button type="button" className="bf-secondary" disabled={busy} onClick={() => { setStep("form"); }}><RotateCcw aria-hidden="true" />{S.retry}</button>
              <p className="bf-247">{line247()}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
