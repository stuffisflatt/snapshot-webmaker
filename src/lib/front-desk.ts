/**
 * Sends a booking to the receptionist app (Dental front desk, shared Supabase project).
 * Same request as dental-front-desk/website/booking-connect.js, adapted to this site's two-step
 * React form instead of a plain <form data-dental-booking>.
 *
 * The publishable key is public by design: the database lets it only ADD a brand-new booking.
 * It can't read, change or delete anything, so: one insert per booking, no `status`, no staff-only
 * fields, and never ask for the row back (`Prefer: return=minimal`).
 */

const SUPABASE_URL = import.meta.env["VITE_FRONT_DESK_URL"];
const SUPABASE_KEY = import.meta.env["VITE_FRONT_DESK_PUBLIC_KEY"];

export type FrontDeskChannel = "whatsapp" | "viber" | "call";
export type FrontDeskBooking = {
  clinic_id: string;
  name: string;
  phone: string;
  lang: "hy" | "ru" | "en";
  channel: FrontDeskChannel;
  call_day?: string;
  call_window?: "morning" | "midday" | "evening";
  service?: string;
};

const WINDOWS = ["morning", "midday", "evening"];

/** The form's day key ("2026-12-8") as the database's date ("2026-12-08"); undefined if not a date. */
export function isoDay(key: string): string | undefined {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(key);
  return m ? `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}` : undefined;
}

/** The page language if the app knows it, else Armenian. */
export function pageLang(): FrontDeskBooking["lang"] {
  const l = (typeof document !== "undefined" ? document.documentElement.lang : "hy")
    .slice(0, 2)
    .toLowerCase();
  return l === "ru" || l === "en" ? l : "hy";
}

/** Builds the row within the database's limits (name 1–80, phone 6–25, service ≤ 60). */
export function frontDeskBooking(input: {
  clinicId: string;
  name: string;
  phone: string;
  channel: FrontDeskChannel;
  dayKey?: string;
  window?: string;
  service?: string;
}): FrontDeskBooking {
  const body: FrontDeskBooking = {
    clinic_id: input.clinicId,
    // The site doesn't require a name; the database does, so an unnamed booking still gets through.
    name: (input.name.trim() || "—").slice(0, 80),
    phone: input.phone.slice(0, 25),
    lang: pageLang(),
    channel: input.channel,
  };
  const day = input.dayKey ? isoDay(input.dayKey) : undefined;
  if (day) body.call_day = day;
  if (input.window && WINDOWS.includes(input.window))
    body.call_window = input.window as "morning" | "midday" | "evening";
  if (input.service?.trim()) body.service = input.service.trim().slice(0, 60);
  return body;
}

/**
 * One POST, then one retry after `retryDelay`. `keepalive` lets it finish while the page closes.
 * Returns true once the database has accepted the booking.
 */
export async function sendToFrontDesk(
  body: FrontDeskBooking,
  {
    retryDelay = 1500,
    fetchImpl = globalThis.fetch,
  }: { retryDelay?: number; fetchImpl?: typeof fetch } = {},
): Promise<boolean> {
  if (import.meta.env["VITE_BOOKING_ENABLED"] !== "true") return false;
  if (!SUPABASE_URL && !SUPABASE_KEY) return true; // Optional mirror disabled.
  if (!SUPABASE_URL || !SUPABASE_KEY) return false;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, retryDelay));
    try {
      const res = await fetchImpl(`${SUPABASE_URL}/rest/v1/requests`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify(body),
        keepalive: true,
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) return true;
      // 4xx: the database refused this booking; sending it again won't help.
      if (res.status >= 400 && res.status < 500) {
        console.error("front-desk:", res.status, await res.text());
        return false;
      }
    } catch (err) {
      console.error("front-desk:", err);
    }
  }
  return false;
}
