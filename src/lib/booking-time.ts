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
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { day: Math.max(0, day), minutes: (Number(get("hour")) % 24) * 60 + Number(get("minute")) };
}

export function replyTiming(now: Date, hours: WeekHours | undefined, tz: string, responseMinutes: number): ReplyTiming {
  if (!hours || !WEEKDAYS.some(d => hours[d])) return { kind: "unknown" };
  const { day, minutes } = localTime(now, tz);
  const today = hours[WEEKDAYS[day]!];
  if (today && minutes >= toMinutes(today[0]) && minutes + responseMinutes <= toMinutes(today[1])) return { kind: "soon" };
  for (let i = 0; i <= 7; i++) {
    const d = (day + i) % 7;
    const h = hours[WEEKDAYS[d]!];
    if (!h) continue;
    if (i === 0 && minutes >= toMinutes(h[0])) continue; // already opened today (and closing soon)
    return { kind: "later", when: i === 0 ? "today" : i === 1 ? "tomorrow" : "weekday", weekday: d, time: h[0] };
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
  return groups.map(g => `${shortDays[g.from]}${g.to !== g.from ? `–${shortDays[g.to]}` : ""} ${g.span}`).join(", ");
}
