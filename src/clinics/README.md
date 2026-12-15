# Clinic configs

Everything that changes from one clinic to the next lives in one JSON file here. The template's
interface wording (button labels, form labels, section titles) stays in the components.

- `alphastom.json` is the default and the live site.
- To make a new clinic, copy `alphastom.json` to `<slug>.json` and edit it.
- To build or run another clinic, set `CLINIC=<slug>`:
  - `CLINIC=smilepro npm run dev`
  - `CLINIC=smilepro npm run build`
- The file is checked when the site starts (`src/lib/clinic.ts`). A missing or empty field stops the
  build and names the field.

## Placeholders

These work in `seo.*`, `hero.locationNote` and `faq[].a`: `{name}`, `{brand}`, `{address}`,
`{mobile}`, `{hours}`, `{founded}`, `{rating}` and `{ratingCount}`.

## Media

Paths are site URLs under `public/`. Put a new clinic's files in `public/clinics/<slug>/` and point
the config at them, for example `"video": "/clinics/smilepro/hero.mp4"`.

- `story.frames` must hold `001.webp`–`074.webp`, cut from the story video.
- `story.stills` must hold `001.webp`–`107.webp`, cut from the story video.
- If the clinic has no new story footage, keep Alphastom's paths.

## Key fields

| Field | What it controls |
| --- | --- |
| `headline` | The big hero name: `swash` (decorative initial) + `left` / `right` halves + `sub` line |
| `brandLocal` | The name in Armenian in the phone menu: plain part and serif part |
| `doctors[].short` | The specialty shown in the booking sheet |
| `doctors[].role` | The specialty shown in the doctors section |
| `doctorShowcaseOrder` | Order of the doctors section, as indexes into `doctors` (optional) |
| `story.sample` | Shows the "Նմուշ տեսանյութ" (sample video) tag on the story footage |
| `results.sample` / `reviews[].sample` | Show the "Նմուշ" (sample) tag until real photos and reviews replace them |
| `contact.bookingWhatsApp` | Receives booking requests. It is never shown on the page |
| `services[]` | The six cards in the services section; each opens `/services/<id>` with its `items` (name + price in ֏). `from` is the lowest price |

## Booking form (`booking`)

The appointment form (service, doctor, day, time, name, phone); its send button saves the request
and then asks "How should we reach you?".
All of it is optional per clinic; without a `booking` block the form uses `contact.mobile`,
WhatsApp `contact.bookingWhatsApp`, Viber on the mobile number, and a general "during working
hours" reply line. Wording lives in `src/lib/booking-strings.ts` (Armenian drafts, to be checked by
a native speaker).

| Field | What it controls |
| --- | --- |
| `clinic_id`, `clinic_name` | Sent with every request so the clinic's alert knows who it is for |
| `phone_display`, `phone_tel` | The phone shown on every step, and the number it dials |
| `timezone` | The clinic's clock for "in hours" (default `Asia/Yerevan`) |
| `hours` | `"mon"`…`"sun"`: `["09:00", "20:00"]`, or `null` when closed (`"24:00"` for midnight) |
| `response_minutes` | "We'll call you within N minutes" while open (and still open N minutes from now) |
| `after_hours_text_mode` | `next_opening`: "tomorrow at 10:00"; `general`: "during working hours: …" |
| `viber_number`, `whatsapp_number`, `telegram_username` | Direct chat buttons; leave one empty to hide it |
| `webhook_url` | Where the form posts. Empty means the site's own `/api/lead` (recommended). `VITE_LEAD_WEBHOOK_URL` overrides it |

### Where requests go

The form posts to the site's own server at `/api/lead`, which checks each request and passes it to
whatever is set in the server's environment (Vercel → Settings → Environment Variables):

- `LEAD_FORWARD_URL`: the request as JSON to a sheet, CRM or automation (Make, Zapier, n8n…)
- `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`: a short message to the clinic's Telegram chat

With neither set, local development saves to `.leads/leads.jsonl` (not committed) and the live
site writes each request to its server log.

### What the server receives

JSON POSTs. Step 1 sends `event: "lead_created"`
before step 2 appears; step 2 sends `event: "lead_updated"` with the same `lead_id`. Closing the
form at step 2 sends nothing more, so the request stays "call".

`lead_id`, `created_at`, `clinic_id`, `clinic_name`, `clinic_phone`, `name`, `phone` (+374…),
`service`, `doctor`, `preferred_day`, `preferred_time`, `contact_preference`
(`call` | `message`), `messenger` (`viber` | `whatsapp` | `telegram` | empty), `messenger_phone` (the number the visitor confirmed), `consent`,
`source_page`, `utm_source`, `utm_medium`, `utm_campaign`, `status` (`new`), and on updates
`updated_at`.

If the webhook fails, the form retries once after 2 seconds, then shows the phone and messenger
buttons. A hidden honeypot field filters bots (no CAPTCHA).

### Analytics

Event names only, pushed to `window.dataLayer` and dispatched as a `clinic:analytics` DOM event;
never a name, phone or reason: `form_started`, `lead_submitted`, `step2_shown`, `pref_call`,
`pref_message_{app}`, `fallback_shown`, `direct_chat_click_{app}`, `call_now_click`.
