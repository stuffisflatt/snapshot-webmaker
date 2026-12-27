import { describe, expect, it, vi } from "vitest";
import { hoursLine, localTime, replyTiming, type WeekHours } from "./booking-time";
import { normalizePhone, sendLead, visitSource } from "./lead";
import { DAYS_SHORT } from "./booking-strings";

// Fake clock: Asia/Yerevan is UTC+4 all year. 2026-12-14 is a Monday.
const yerevan = (day: number, hh: number, mm = 0) =>
  new Date(Date.UTC(2026, 11, 14 + day, hh - 4, mm));
const HOURS: WeekHours = {
  mon: ["10:00", "20:00"],
  tue: ["10:00", "20:00"],
  wed: ["10:00", "20:00"],
  thu: ["10:00", "20:00"],
  fri: ["10:00", "20:00"],
  sat: ["10:00", "18:00"],
  sun: null,
};
const TZ = "Asia/Yerevan";

describe("replyTiming", () => {
  it("reads the clinic's own clock, not the visitor's", () => {
    expect(localTime(yerevan(0, 12, 30), TZ)).toEqual({ day: 1, minutes: 12 * 60 + 30 });
  });
  it("answers within the response time while open", () => {
    expect(replyTiming(yerevan(0, 12), HOURS, TZ, 15)).toEqual({ kind: "soon" });
  });
  it("before opening: today at the opening time", () => {
    expect(replyTiming(yerevan(0, 8), HOURS, TZ, 15)).toEqual({
      kind: "later",
      when: "today",
      weekday: 1,
      time: "10:00",
    });
  });
  it("after closing: tomorrow at the opening time", () => {
    expect(replyTiming(yerevan(0, 21), HOURS, TZ, 15)).toEqual({
      kind: "later",
      when: "tomorrow",
      weekday: 2,
      time: "10:00",
    });
  });
  it("closing within the response time counts as closed", () => {
    expect(replyTiming(yerevan(0, 19, 50), HOURS, TZ, 15)).toMatchObject({
      kind: "later",
      when: "tomorrow",
    });
  });
  it("skips a closed day: Saturday night answers on Monday", () => {
    expect(replyTiming(yerevan(5, 19), HOURS, TZ, 15)).toEqual({
      kind: "later",
      when: "weekday",
      weekday: 1,
      time: "10:00",
    });
  });
  it("Saturday after closing, Sunday closed: Monday", () => {
    expect(replyTiming(yerevan(6, 12), HOURS, TZ, 15)).toMatchObject({
      when: "tomorrow",
      weekday: 1,
    });
  });
  it("no hours in the config: unknown", () => {
    expect(replyTiming(yerevan(0, 12), undefined, TZ, 15)).toEqual({ kind: "unknown" });
  });
});

describe("hoursLine", () => {
  it("groups days with the same hours, Monday first", () => {
    expect(hoursLine(HOURS, DAYS_SHORT)).toBe("Երկ–Ուրբ 10:00–20:00, Շբթ 10:00–18:00");
  });
});

describe("normalizePhone", () => {
  it.each([
    ["055 279227", "+37455279227"],
    ["+374 55 279227", "+37455279227"],
    ["37455279227", "+37455279227"],
    ["0037455279227", "+37455279227"],
    ["55-27-92-27", "+37455279227"],
    ["(010) 27-92-27", "+37410279227"],
  ])("%s → %s", (raw, out) => expect(normalizePhone(raw)).toBe(out));
  it.each(["", "12345", "+7 912 345 67 89", "0552792271"])("rejects %s", (raw) =>
    expect(normalizePhone(raw)).toBeNull(),
  );
});

describe("visitSource", () => {
  it("keeps the path and UTM tags, never the rest of the query", () => {
    expect(
      visitSource({
        pathname: "/",
        search: "?utm_source=ig&utm_medium=story&phone=1&utm_campaign=dec",
      }),
    ).toEqual({ source_page: "/", utm_source: "ig", utm_medium: "story", utm_campaign: "dec" });
  });
});

describe("sendLead", () => {
  const ok = () => Promise.resolve(new Response("{}", { status: 200 }));
  const fail = () => Promise.resolve(new Response("", { status: 500 }));
  it("posts JSON once when the webhook answers", async () => {
    const fetchImpl = vi.fn(ok);
    expect(
      await sendLead("https://hook.test", { lead_id: "1" }, { fetchImpl, retryDelay: 0 }),
    ).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]! as unknown as [string, RequestInit];
    expect(url).toBe("https://hook.test");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ lead_id: "1" });
  });
  it("retries once, then succeeds", async () => {
    const fetchImpl = vi.fn().mockImplementationOnce(fail).mockImplementationOnce(ok);
    expect(await sendLead("https://hook.test", {}, { fetchImpl, retryDelay: 0 })).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
  it("gives up after the retry (network errors included)", async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new TypeError("offline")));
    expect(await sendLead("https://hook.test", {}, { fetchImpl, retryDelay: 0 })).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
  it("waits before the retry", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(fail);
    const done = sendLead("https://hook.test", {}, { fetchImpl });
    await vi.advanceTimersByTimeAsync(1999);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await done).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
  it("no webhook configured: falls back at once", async () => {
    expect(await sendLead("", {})).toBe(false);
  });
});

describe("/api/lead checks", async () => {
  const { cleanLead, leadMessage } = await import("@/routes/api.lead");
  const base = {
    event: "lead_created",
    lead_id: "4dba1126-6f41-4d3c-9224-b4ce235cb183",
    name: "Anun",
    phone: "+37455111222",
  };

  it("keeps known fields only and trims them", () => {
    expect(cleanLead({ ...base, name: "  Anun ", extra: "x" })).toEqual({ ...base, name: "Anun" });
  });
  it("rejects bad phones, unknown events and the honeypot", () => {
    expect(cleanLead({ ...base, phone: "055111222" })).toBeNull();
    expect(cleanLead({ ...base, event: "other" })).toBeNull();
    expect(cleanLead({ ...base, website: "spam" })).toBeNull();
    expect(cleanLead({ ...base, messenger_phone: "123" })).toBeNull();
  });
  it("writes the clinic alert with the messenger number", () => {
    const text = leadMessage({
      ...base,
      event: "lead_updated",
      contact_preference: "message",
      messenger: "viber",
      messenger_phone: "+37498765432",
    });
    expect(text).toContain("Հայտի թարմացում");
    expect(text).toContain("Viber-ով՝ +37498765432");
  });
});

describe("callbackWindows", async () => {
  const { callbackWindows } = await import("@/lib/booking-time");
  const H = {
    mon: ["10:00", "20:00"],
    tue: ["10:00", "20:00"],
    wed: ["10:00", "20:00"],
    thu: ["10:00", "20:00"],
    fri: ["10:00", "20:00"],
    sat: ["10:00", "18:00"],
    sun: null,
  } as const;
  const tz = "Asia/Yerevan";
  // Wednesday 16 Dec 2026, 13:10 in Yerevan (UTC+4)
  const wed = new Date("2026-12-16T09:10:00Z");

  it("cuts open days into windows, today starting after the lead time", () => {
    const w = callbackWindows(wed, H, tz, { untilOffset: 1, untilMinutes: 12 * 60 });
    expect(w.map((x) => `${x.offset} ${x.start}-${x.end}`)).toEqual([
      "0 14:00-15:00",
      "0 15:00-20:00",
      "1 10:00-12:00",
    ]);
  });
  it("skips closed days and stops at the visit window", () => {
    // Saturday 19 Dec, 19:00: Sunday closed, visit Monday morning (09:00) leaves nothing on Monday
    const sat = new Date("2026-12-19T15:00:00Z");
    expect(callbackWindows(sat, H, tz, { untilOffset: 2, untilMinutes: 9 * 60 })).toEqual([]);
    // visit Monday evening: Monday morning and midday are fine
    expect(
      callbackWindows(sat, H, tz, { untilOffset: 2, untilMinutes: 15 * 60 }).map((x) => x.start),
    ).toEqual(["10:00", "12:00"]);
  });
});

describe("closed days and the evening hint", () => {
  const hours = {
    mon: ["09:00", "20:00"],
    fri: ["09:00", "20:00"],
    sat: ["09:00", "18:00"],
    sun: null,
  } as const;

  it("marks a day without hours as closed, and only when hours are known", async () => {
    const { isClosedDay } = await import("./booking-time");
    expect(isClosedDay(hours, 0)).toBe(true);
    expect(isClosedDay(hours, 6)).toBe(false);
    expect(isClosedDay(undefined, 0)).toBe(false);
  });

  it("ends the evening at the clinic's closing hour when that comes first", async () => {
    const { eveningHint } = await import("./booking-time");
    expect(eveningHint(hours, 6)).toBe("15–18");
    expect(eveningHint(hours, 1)).toBe("15–19");
    expect(eveningHint(hours, 0)).toBe("15–19");
  });
});
