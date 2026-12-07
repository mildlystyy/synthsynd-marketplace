# Synthsynd World Marketplace

An independent Next.js application for the new, free-first Synthsynd World AI resource marketplace. It lives in this folder so it can be run and deployed separately from the existing Solana application.

## Local run

1. Create `.env.local` and fill the four Marketplace-specific variables listed below. This repository does not currently include an environment template. Do not copy credentials from another Supabase project.
2. The app checks that the configured URL hostname is exactly `laxwqmyueoimfiboakok.supabase.co`.
3. Run `npm install`, then `npm run dev` from this folder. The default local port is `3100`.

Without the required database migrations, the public pages render truthful empty/configuration states. Authenticated database operations require the migrations and the private server key.

## Environment variables

| Variable | Where it is used | Required value |
| --- | --- | --- |
| `NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL` | Browser and server clients | URL for the dedicated Marketplace Supabase project. |
| `NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY` | Browser and server clients | Supabase publishable key; intended to be browser-visible. |
| `MARKETPLACE_SUPABASE_SECRET_KEY` | Server only | Marketplace project's secret/service-role key. Never prefix it with `NEXT_PUBLIC_` or expose it to browser code. |
| `MARKETPLACE_APP_ORIGIN` | Server-side Origin/CSRF checks | The canonical application origin only (scheme and host, with optional port); do not guess or use a forwarded host. |

The private media staging feature adds no environment variable. It uses the existing Marketplace URL and server-only secret key. The staging bucket and service-role-only publication function are created by `supabase/migrations/202612070003_private_media_staging.sql`.

## Database

The owner reports that `supabase/migrations/202612070001_initial_marketplace.sql` was manually applied to the dedicated Marketplace database. Do not rerun it. The private-media change in `supabase/migrations/202612070003_private_media_staging.sql` is incremental and has not been applied by this agent. Supabase configuration and database changes are intentionally a manual, user-operated workflow; do not use `supabase db push`, SQL editor execution, or remote dashboard changes without the user doing those steps.

The schema has 23 marketplace tables, RLS on every table, private package storage, public image storage, authenticated notifications Realtime and a database-backed rate-limit function. It includes no pricing or payment tables.

## Build

From this folder run:

```sh
npm run typecheck
npm run build
```

Set this folder as the deployment root. Configure all four Marketplace-specific variables in the deployment environment. Keep `MARKETPLACE_SUPABASE_SECRET_KEY` server-only; only the URL and publishable key use the `NEXT_PUBLIC_` prefix. Set `MARKETPLACE_APP_ORIGIN` to the final canonical deployed origin before enabling cookie-authenticated mutations.
