# Guestpass

Discover and share events, communities and places near you, and get in with a free pass.
Guestpass is a mobile-first web app (installable PWA) built as an alternative to ad-funded
social platforms: hosts and guests keep their data, and it is used only to make their own
experience better.

This folder holds the thin-slice MVP: browse, search, nearby, create a public event,
get a free pass with a QR code, and check guests in at the door.

## Run it

```bash
cd guestpass
npm install
npm run dev        # http://localhost:5173
```

With no environment variables the app runs on a built-in demo backend that stores data in
`localStorage` and enforces the same permission rules as the database. It comes with sample
events around Toronto; sign up with any email to host your own.

Test accounts (demo backend only; the sign-in screen has buttons that fill them in):

| Role | Email | Password | What's set up |
| --- | --- | --- | --- |
| Host | `host@guestpass.test` | `guestpass-demo` | Signs in as Oishi and hosts its events |
| Guest | `guest@guestpass.test` | `guestpass-demo` | Holds a pass to Oishi's first event, code `DEMXP-ASS01` |

They live only in the browser's local demo data, are never created in Supabase, and a deleted
one stays deleted until that browser's site data is cleared.

To use Supabase, copy `.env.example` to `.env.local` and fill in your project URL and anon key,
then apply the schema:

```bash
supabase link --project-ref <your-project>
supabase db push                 # runs supabase/migrations/0001_init.sql
psql "$DATABASE_URL" -f supabase/seed.sql   # optional demo events
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check and build the PWA into `dist/` |
| `npm run typecheck` | TypeScript only |
| `npm test` | Unit tests (Vitest): dates, distance, ticket codes, demo backend rules, cards |
| `npm run e2e` | After `build`: end-to-end run at 393×852 with axe accessibility checks, screenshots in `e2e/screenshots/` |
| `npm run icons` | Regenerate the icon set from Iconify packages |
| `supabase/tests/run.sh` | Apply the migration to a local Postgres + PostGIS with a Supabase stub and check the RLS rules |

## How it is built

- **Vite + React + TypeScript**, React Router, TanStack Query, CSS Modules on design tokens
  (`src/styles/tokens.css`), self-hosted fonts.
- **Data layer** (`src/data`): one `GuestpassApi` interface with two adapters, Supabase and the
  local demo. The app picks Supabase when its keys are set.
- **Supabase** (`supabase/migrations`): profiles, events, tickets, first-party analytics;
  PostGIS for the 50-mile Nearby radius; Postgres full-text search; row-level security on every
  table; ticket issue and check-in go through security-definer functions so codes cannot be forged.
- **Tickets**: free RSVP passes with a 10-character code (`XXXXX-XXXXX`) and QR. Hosts check in by
  camera (where the browser supports `BarcodeDetector`) or by typing the code.

## Privacy by design

- No third-party trackers, ad SDKs or social logins. Analytics are a handful of first-party events
  (sign-up, event created, RSVP, check-in) in our own table, readable only by their owner.
- Location is asked for only when you tap Nearby, rounded to about 1 km on the device, and never saved.
- Uploaded photos are re-encoded on the device, which strips EXIF data such as GPS position.
- Profile settings offer a full data download and account deletion.

## Accessibility

WCAG 2.1 AA is checked with axe in the e2e run. Two Figma colours carry small white text below
4.5:1, so text surfaces use slightly darker variants (`--primary-auburn-aa`, `--primary-green-aa`);
the Figma values remain for large shapes. Motion is removed under `prefers-reduced-motion`.

## Not in this slice

Private events with a Guestcode, invitations, follows and repasses, chat, paid tickets (Stripe),
admin tools and the native iOS wrap (Capacitor) are on the roadmap.

## Sources and credits

- Design: Guestpass Figma file "MVP", page "Guestpass - Apr 2026" (Splash 283:24, Home v3 301:868,
  Large/Small/Micro cards 334:204/334:203/334:202, Badge 377:382, logos 377:390/377:391).
- Product scope: Guestpass Teamspace in Notion (PRD v1, "MVP questions & recommendations",
  Product Roadmap).
- Icons: Material Symbols and Material Design Icons (Apache-2.0), Mono Icons (MIT), via Iconify.
- Fonts: Inter and Intel One Mono (SIL Open Font License), via Fontsource.
