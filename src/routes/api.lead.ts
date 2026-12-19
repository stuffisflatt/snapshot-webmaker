import { createFileRoute } from "@tanstack/react-router";
import { BOOKING } from "@/lib/clinic";
import { appendFile, mkdir } from "node:fs/promises";

/**
 * POST /api/lead: the booking form's requests land on the site's own server (no WhatsApp, no
 * third-party page in between). Each request is checked, trimmed to the known fields, then passed
 * to every destination that is set up in the server's environment (never in the browser):
 *   - LEAD_FORWARD_URL                     JSON POST to a sheet, CRM or automation (Make, Zapier…)
 *   - TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID a message to the clinic's Telegram chat
 * The Supabase desk write is required. Development can log supplementary lead events locally.
 */

const FIELDS = [
  "event", "lead_id", "created_at", "updated_at", "clinic_id", "clinic_name", "clinic_phone", "name", "phone",
  "service", "doctor", "preferred_day", "preferred_time", "preferred_visit_range", "contact_preference", "messenger", "messenger_phone", "callback_slot",
  "call_day", "call_window", "lang", "consent", "source_page", "utm_source", "utm_medium", "utm_campaign", "status",
] as const;
type Lead = Partial<Record<(typeof FIELDS)[number], string | boolean>>;

const PHONE = /^\+374\d{8}$/;
const VISIT_RANGE = /^([01]\d|2[0-3]):[0-5]\d–([01]\d|2[0-3]):[0-5]\d$/;
const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** Only known fields, strings cut to a sane length. Null when the request is not a real booking. */
export function cleanLead(input: unknown): Lead | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  if (raw["website"]) return null; // honeypot
  const lead: Lead = {};
  for (const key of FIELDS) {
    const v = raw[key];
    if (typeof v === "string") lead[key] = v.trim().slice(0, 200);
    else if (typeof v === "boolean") lead[key] = v;
  }
  const ok =
    (lead.event === "lead_created" || lead.event === "lead_updated") &&
    typeof lead.lead_id === "string" && ID.test(lead.lead_id) &&
    (lead.name === undefined || (typeof lead.name === "string" && lead.name.length <= 80)) &&
    typeof lead.phone === "string" && PHONE.test(lead.phone) &&
    (!lead.messenger_phone || PHONE.test(String(lead.messenger_phone))) &&
    (lead.preferred_visit_range === undefined || (typeof lead.preferred_visit_range === "string"
      && VISIT_RANGE.test(lead.preferred_visit_range)
      && lead.preferred_visit_range.slice(0, 5) < lead.preferred_visit_range.slice(-5)));
  return ok ? lead : null;
}

/** The clinic's alert: everything staff need to call or write back, in one short message. */
export function leadMessage(lead: Lead): string {
  const contact = lead.contact_preference === "message" && lead.messenger
    ? `Գրել ${lead.messenger === "viber" ? "Viber" : lead.messenger === "whatsapp" ? "WhatsApp" : "Telegram"}-ով՝ ${lead.messenger_phone || lead.phone}`
    : `Զանգով հաստատում${lead.callback_slot ? `՝ ${lead.callback_slot}` : ""}`;
  return [
    lead.event === "lead_updated" ? "Հայտի թարմացում" : "Նոր հայտ",
    `${lead.name} · ${lead.phone}`,
    [lead.service, lead.doctor].filter(Boolean).join(" · "),
    [lead.preferred_day, lead.preferred_time].filter(Boolean).join(", "),
    contact,
    `#${String(lead.lead_id).slice(0, 8)}`,
  ].filter(Boolean).join("\n");
}

async function saveBooking(lead: Lead): Promise<"applied" | "duplicate" | "not_saved" | null> {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return "not_saved";
  const messenger = lead.messenger === "whatsapp" || lead.messenger === "viber" ? lead.messenger : null;
  const booking = {
    clinic_id: BOOKING.clinicId,
    lead_id: lead.lead_id,
    name: String(lead.name || "—"),
    phone: lead.phone,
    lang: lead.lang === "en" || lead.lang === "ru" ? lead.lang : "hy",
    channel: messenger || "call",
    call_day: lead.call_day,
    call_window: lead.call_window,
    preferred_visit_range: lead.preferred_visit_range,
    service: String(lead.service || "").slice(0, 60) || null,
    doctor: lead.doctor || null,
    callback_slot: lead.callback_slot || null,
    messenger_phone: messenger ? lead.messenger_phone || null : null,
    contact_chosen: Boolean(messenger || lead.callback_slot),
    lead_updated_at: lead.updated_at,
    create_if_missing: lead.event === "lead_created",
  };
  const rpc = lead.preferred_visit_range ? "save_website_booking_with_range" : "save_website_booking";
  const response = await fetch(new URL("/rest/v1/rpc/" + rpc, SUPABASE_URL), {
    method: "POST",
    headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json",
      ...(SUPABASE_SERVICE_ROLE_KEY.startsWith("eyJ") ? { Authorization: "Bearer " + SUPABASE_SERVICE_ROLE_KEY } : {}), },
    body: JSON.stringify({ booking }),
    signal: AbortSignal.timeout(5000),
  });
  if ([400, 401, 403, 404, 429].includes(response.status)) return "not_saved";
  if (!response.ok) return null;
  const result = await response.json();
  return result === "applied" || result === "duplicate" ? result : null;
}

async function deliver(lead: Lead): Promise<boolean> {
  const env = process.env;
  const jobs: Promise<boolean>[] = [];
  const post = (url: string, body: unknown) =>
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(1800) })
      .then(r => r.ok, () => false);

  if (env["LEAD_FORWARD_URL"]) jobs.push(post(env["LEAD_FORWARD_URL"], lead));
  if (env["TELEGRAM_BOT_TOKEN"] && env["TELEGRAM_CHAT_ID"]) {
    jobs.push(post(`https://api.telegram.org/bot${env["TELEGRAM_BOT_TOKEN"]}/sendMessage`, { chat_id: env["TELEGRAM_CHAT_ID"], text: leadMessage(lead) }));
  }
  if (jobs.length) return (await Promise.all(jobs)).some(Boolean);

  const line = JSON.stringify({ ...lead, received_at: new Date().toISOString() });
  if (!env["VERCEL"]) {
    await mkdir(".leads", { recursive: true });
    await appendFile(".leads/leads.jsonl", line + "\n");
  }
  return true;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/lead")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (Number(request.headers.get("content-length") ?? 0) > 10_000) return json(413, { ok: false });
        // The header can be missing (chunked upload), so the body itself is measured too.
        let body: unknown;
        try {
          const text = await request.text();
          if (text.length > 10_000) return json(413, { ok: false });
          body = JSON.parse(text);
        } catch { return json(400, { ok: false }); }
        const lead = cleanLead(body);
        if (!lead || lead.clinic_id !== BOOKING.clinicId || lead.consent !== true
          || !/^\d{4}-\d{2}-\d{2}$/.test(String(lead.call_day))
          || !["morning", "midday", "evening"].includes(String(lead.call_window))
          || !Number.isFinite(Date.parse(String(lead.updated_at)))) {
          return json(400, { ok: false, outcome: "not_saved" });
        }
        try {
          const saved = await saveBooking(lead);
          if (!saved) return json(502, { ok: false });
          if (saved === "not_saved") return json(503, { ok: false, outcome: "not_saved" });
          if (saved === "duplicate") return json(200, { ok: true });
          // Forwarding is supplementary. A confirmed desk save determines the response.
          try {
            if (!(await deliver(lead))) console.warn("[lead] supplementary forwarding failed");
          } catch { console.warn("[lead] supplementary forwarding failed"); }
          return json(200, { ok: true });
        } catch (error) {
          console.error("[lead] delivery failed", error);
          return json(500, { ok: false });
        }
      },
    },
  },
});
