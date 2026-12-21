# Alphastom

Standalone TanStack Start application using React, Vite, Tailwind and Nitro. Use Node 24 and Bun.

1. Run `bun install --frozen-lockfile`.
2. Run `bun run dev` for local development.
3. Run `bun run test`, `bunx tsc --noEmit` and `bun run lint`.
4. Run `bun run build`, then `npm start` for the Node production server. Vercel uses vercel.json.

Preview is the default. The booking demo validates entries and simulates callback and messenger confirmations in memory. Closing it discards entries. No booking is submitted, the API returns 503 and no booking records are written to disk. Phone and external contact links remain active. Use synthetic information for testing.

Set VITE_SITE_URL to the final HTTPS origin before building for canonical and social preview URLs. Verify clinic hours, prices, ratings, contact links and rights to all sample media. Only verified reviews should have the sample flag removed in src/clinics/alphastom.json.

For a future live deployment, configure a server-side LEAD_FORWARD_URL or TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID, then explicitly set VITE_BOOKING_ENABLED=true at build time. Leave VITE_LEAD_WEBHOOK_URL unset to use the same-origin API. The optional front desk mirror requires both VITE_FRONT_DESK_URL and VITE_FRONT_DESK_PUBLIC_KEY. All VITE_ settings are public. Never place secrets there. Verify delivery, access controls and duplicate handling in staging before launch.
