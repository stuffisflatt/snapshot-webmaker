/**
 * When the clinic will answer a new request, worked out in the clinic's own time zone. Pure: the
 * current time is always passed in, so the tests run with a fake clock.
 */

export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
/** Opening and closing time per weekday ("09:00", "20:00"; "24:00" for midnight), or null when closed. */
export type WeekHours = Partial<Record<Weekday, readonly [string, string] | null>>;

export type ReplyTiming =
  /** Open now, and still open once the response time has passed. */
  | { kind: "soon" }
  /** Closed now (or closing within the response time): first answer at the next opening. */
  | { kind: "later"; when: "today" | "tomorrow" | "weekday"; weekday: number; time: string }
  /** No usable opening hours in the config. */
  | { kind: "unknown" };

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** Weekday (0 = Sunday) and minutes since midnight at `now` in time zone `tz`. */
export function localTime(now: Date, tz: string): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return {
    day: Math.max(0, day),
    minutes: (Number(get("hour")) % 24) * 60 + Number(get("minute")),
  };
}

export function replyTiming(
  now: Date,
  hours: WeekHours | undefined,
  tz: string,
  responseMinutes: number,
): ReplyTiming {
  if (!hours || !WEEKDAYS.some((d) => hours[d])) return { kind: "unknown" };
  const { day, minutes } = localTime(now, tz);
  const today = hours[WEEKDAYS[day]!];
  if (today && minutes >= toMinutes(today[0]) && minutes + responseMinutes <= toMinutes(today[1]))
    return { kind: "soon" };
  for (let i = 0; i <= 7; i++) {
    const d = (day + i) % 7;
    const h = hours[WEEKDAYS[d]!];
    if (!h) continue;
    if (i === 0 && minutes >= toMinutes(h[0])) continue; // already opened today (and closing soon)
    return {
      kind: "later",
      when: i === 0 ? "today" : i === 1 ? "tomorrow" : "weekday",
      weekday: d,
      time: h[0],
    };
  }
  return { kind: "unknown" };
}

/** Opening hours as one short line, consecutive days with the same hours grouped: "Երկ–Ուրբ 09:00–20:00, Շբթ 10:00–16:00". */
export function hoursLine(hours: WeekHours | undefined, shortDays: readonly string[]): string {
  if (!hours) return "";
  const order = [1, 2, 3, 4, 5, 6, 0]; // Monday first
  const groups: { from: number; to: number; span: string }[] = [];
  for (const d of order) {
    const h = hours[WEEKDAYS[d]!];
    if (!h) continue;
    const span = `${h[0]}–${h[1]}`;
    const last = groups.at(-1);
    if (last && last.span === span && order.indexOf(last.to) === order.indexOf(d) - 1) last.to = d;
    else groups.push({ from: d, to: d, span });
  }
  return groups
    .map((g) => `${shortDays[g.from]}${g.to !== g.from ? `–${shortDays[g.to]}` : ""} ${g.span}`)
    .join(", ");
}

export type CallWindow = { offset: number; weekday: number; start: string; end: string };

const hhmmOf = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * Times the clinic can call back before the visit, in the clinic's own clock. Each open day is cut
 * into morning / midday / evening windows (at 12:00 and 15:00), clipped to opening hours. Today
 * starts no sooner than `leadMinutes` from now (rounded up to the half hour); the visit day only
 * keeps time before `untilMinutes` (the start of the visit window). Windows under an hour are dropped.
 * `untilOffset` is the visit day, counted in days from today.
 */
export function callbackWindows(
  now: Date,
  hours: WeekHours | undefined,
  tz: string,
  {
    untilOffset,
    untilMinutes,
    leadMinutes = 30,
    splits = [720, 900],
  }: {
    untilOffset: number;
    untilMinutes?: number | undefined;
    leadMinutes?: number;
    splits?: number[];
  },
): CallWindow[] {
  if (!hours) return [];
  const out: CallWindow[] = [];
  const nowMin = localTime(now, tz).minutes;
  for (let i = 0; i <= untilOffset; i++) {
    const day = localTime(new Date(now.getTime() + i * 86_400_000), tz).day;
    const h = hours[WEEKDAYS[day]!];
    if (!h) continue;
    const open = toMinutes(h[0]),
      close = toMinutes(h[1]);
    const cuts = [open, ...splits.filter((s) => s > open && s < close), close];
    for (let k = 0; k < cuts.length - 1; k++) {
      let start = cuts[k]!,
        end = cuts[k + 1]!;
      if (i === 0) start = Math.max(start, Math.ceil((nowMin + leadMinutes) / 30) * 30);
      if (i === untilOffset && untilMinutes !== undefined) end = Math.min(end, untilMinutes);
      if (end - start >= 60)
        out.push({ offset: i, weekday: day, start: hhmmOf(start), end: hhmmOf(end) });
    }
  }
  return out;
}

/**
 * The evening callback hint for a day ("15–19"), ending at the clinic's closing hour that day if
 * it closes earlier (Saturday 18:00 gives "15–18"). Days without hours keep the usual hint.
 */
export function eveningHint(hours: WeekHours | undefined, weekday: number, usual = 19): string {
  const h = hours?.[WEEKDAYS[weekday]!];
  if (!h) return `15–${usual}`;
  const close = Math.floor(toMinutes(h[1]) / 60);
  return `15–${Math.min(usual, close)}`;
}

/** True when the clinic has no opening hours on that weekday (0 = Sunday). */
export function isClosedDay(hours: WeekHours | undefined, weekday: number): boolean {
  return !!hours && !hours[WEEKDAYS[weekday]!];
}
