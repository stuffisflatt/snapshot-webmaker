/**
 * Sending a booking request (a "lead") to the clinic's webhook, and the privacy-safe analytics
 * events around it. Nothing personal ever goes into a URL or an analytics event: name and phone
 * travel only in the POST body to the webhook.
 */

export type ContactPreference = "call" | "message";
export type Messenger = "viber" | "whatsapp" | "telegram";

/** Armenian mobile and landline numbers as +374XXXXXXXX (8 digits after the country code), or null. */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00374")) d = d.slice(5);
  else if (d.startsWith("374") && d.length === 11) d = d.slice(3);
  else if (d.startsWith("0") && d.length === 9) d = d.slice(1);
  return /^\d{8}$/.test(d) ? `+374${d}` : null;
}

export const newLeadId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });

/** Where the visitor came from: the page path (no query string) and the three UTM tags, if any. */
export function visitSource(location: Pick<Location, "pathname" | "search">) {
  const q = new URLSearchParams(location.search);
  return {
    source_page: location.pathname,
    utm_source: q.get("utm_source") ?? "",
    utm_medium: q.get("utm_medium") ?? "",
    utm_campaign: q.get("utm_campaign") ?? "",
  };
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export type LeadOutcome = "saved" | "not_saved" | "unknown";

/** Retry the same payload once. A rejection cannot resolve an earlier missing response. */
export async function sendLead(
  url: string,
  payload: Record<string, unknown>,
  { retryDelay = 2000, timeout = 8000, fetchImpl = globalThis.fetch }: { retryDelay?: number; timeout?: number; fetchImpl?: typeof fetch } = {},
): Promise<LeadOutcome> {
  if (!url) return "not_saved";
  let outcome: LeadOutcome = "not_saved";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await wait(retryDelay);
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeout);
    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
        signal: abort.signal,
      });
      // Only the booking API can confirm that this attempt was saved or rejected.
      const result = await res.json().catch(() => null);
      if (res.ok && result?.ok === true) return "saved";
      if (res.ok || result?.outcome !== "not_saved") outcome = "unknown";
    } catch {
      outcome = "unknown";
    } finally {
      clearTimeout(timer);
    }
  }
  return outcome;
}

export type BookingEvent =
  | "form_started" | "lead_submitted" | "step2_shown" | "pref_call" | `pref_message_${Messenger}`
  | "fallback_shown" | `direct_chat_click_${Messenger}` | "call_now_click";

/**
 * One analytics event, by name only: pushed to `window.dataLayer` (Google Tag Manager and most tag
 * managers read it) and dispatched as a `clinic:analytics` DOM event for any other tool.
 * It never carries a name, phone number or reason.
 */
export function track(event: BookingEvent) {
  if (typeof window === "undefined") return;
  const w = window as unknown as { dataLayer?: unknown[] };
  (w.dataLayer ??= []).push({ event });
  window.dispatchEvent(new CustomEvent("clinic:analytics", { detail: { event } }));
}
