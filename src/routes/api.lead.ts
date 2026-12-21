import { createFileRoute } from "@tanstack/react-router";

/**
 * POST /api/lead: the booking form's requests land on the site's own server (no WhatsApp, no
 * third-party page in between). Each request is checked, trimmed to the known fields, then passed
 * to every destination that is set up in the server's environment (never in the browser):
 *   - LEAD_FORWARD_URL                     JSON POST to a sheet, CRM or automation (Make, Zapier…)
 *   - TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID a message to the clinic's Telegram chat
 * No local booking data is stored.
 */

const FIELDS = [
  "event",
  "lead_id",
  "created_at",
  "updated_at",
  "clinic_id",
  "clinic_name",
  "clinic_phone",
  "name",
  "phone",
  "service",
  "doctor",
  "preferred_day",
  "preferred_time",
  "contact_preference",
  "messenger",
  "messenger_phone",
  "callback_slot",
  "consent",
  "source_page",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "status",
] as const;
type Lead = Partial<Record<(typeof FIELDS)[number], string | boolean>>;

const PHONE = /^\+374\d{8}$/;
const ID = /^[0-9a-f-]{16,40}$/i;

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
    typeof lead.lead_id === "string" &&
    ID.test(lead.lead_id) &&
    (lead.name === undefined || (typeof lead.name === "string" && lead.name.length <= 80)) &&
    typeof lead.phone === "string" &&
    PHONE.test(lead.phone) &&
    (!lead.messenger_phone || PHONE.test(String(lead.messenger_phone)));
  return ok ? lead : null;
}

/** The clinic's alert: everything staff need to call or write back, in one short message. */
export function leadMessage(lead: Lead): string {
  const contact =
    lead.contact_preference === "message" && lead.messenger
      ? `Գրել ${lead.messenger === "viber" ? "Viber" : lead.messenger === "whatsapp" ? "WhatsApp" : "Telegram"}-ով՝ ${lead.messenger_phone || lead.phone}`
      : `Զանգով հաստատում${lead.callback_slot ? `՝ ${lead.callback_slot}` : ""}`;
  return [
    lead.event === "lead_updated" ? "Հայտի թարմացում" : "Նոր հայտ",
    `${lead.name} · ${lead.phone}`,
    [lead.service, lead.doctor].filter(Boolean).join(" · "),
    [lead.preferred_day, lead.preferred_time].filter(Boolean).join(", "),
    contact,
    `#${String(lead.lead_id).slice(0, 8)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function deliver(lead: Lead): Promise<boolean> {
  const env = process.env;
  const jobs: Promise<boolean>[] = [];
  const post = (url: string, body: unknown) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(7000),
    }).then(
      (r) => r.ok,
      () => false,
    );

  if (env["LEAD_FORWARD_URL"]) jobs.push(post(env["LEAD_FORWARD_URL"], lead));
  if (env["TELEGRAM_BOT_TOKEN"] && env["TELEGRAM_CHAT_ID"]) {
    jobs.push(
      post(`https://api.telegram.org/bot${env["TELEGRAM_BOT_TOKEN"]}/sendMessage`, {
        chat_id: env["TELEGRAM_CHAT_ID"],
        text: leadMessage(lead),
      }),
    );
  }
  if (jobs.length) return (await Promise.all(jobs)).some(Boolean);

  return false;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const Route = createFileRoute("/api/lead")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (import.meta.env["VITE_BOOKING_ENABLED"] !== "true") return json(503, { ok: false });
        if (Number(request.headers.get("content-length") ?? 0) > 10_000)
          return json(413, { ok: false });
        // The header can be missing (chunked upload), so the body itself is measured too.
        let body: unknown;
        try {
          const text = await request.text();
          if (text.length > 10_000) return json(413, { ok: false });
          body = JSON.parse(text);
        } catch {
          return json(400, { ok: false });
        }
        const lead = cleanLead(body);
        if (!lead) return json(400, { ok: false });
        try {
          return (await deliver(lead)) ? json(200, { ok: true }) : json(502, { ok: false });
        } catch {
          console.error("[lead] delivery failed");
          return json(500, { ok: false });
        }
      },
    },
  },
});
