# DJ KUK REQUEST

A live song-request platform for DJ events. Guests scan a QR code, browse the DJ's set, request songs or suggest new tracks, pay with Stripe, and follow their request from review to played. No app or account needed. The DJ runs everything from a protected dashboard.

## Features

**Guests (public, no account)**
- Event page reached through a QR code: `/e/<event-slug>`
- Event name, DJ branding, venue and time
- Search by title or artist, filter by genre
- Song artwork, artist, title, genre, BPM
- Request queue kept in the browser (up to 10 songs per checkout)
- Suggest tracks that aren't in the playlist (up to 5 per checkout)
- Request and suggestion prices shown up front
- Stripe Checkout (free events skip payment)
- Live status page per order: payment status plus each request's status (in review, approved, declined, played)

**DJ (protected admin at `/admin`)**
- Email and password login (Supabase Auth)
- Events: create, edit, delete, pause or open requests, set prices and currency, attach a playlist
- QR code per event: download as PNG, copy the link, open the page
- Live queue: approve, decline, mark as played, reopen
- Playlists: create, rename, delete, add songs from the library, reorder, remove
- Song library: add, edit, delete, upload artwork, search, filter by genre, sort
- Overview: pending requests, library size, events and paid revenue

**Genres:** House, Tech House, Afro House, Melodic House, Progressive House, Techno, Commercial, 80s, 90s, 2000s, Latin, Other.

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 3, shadcn/ui-style components (Radix primitives), Lucide icons |
| Data, auth and storage | Supabase (PostgreSQL with Row Level Security, Auth, Storage) |
| Payments | Stripe Checkout and webhooks |
| Validation and forms | Zod 4, React Hook Form |
| QR codes | qrcode.react |

## Architecture

```
src/
  app/
    page.tsx                    Landing page
    e/[slug]/                   Public event page (QR target)
    orders/[id]/                Public order status page (auto-refreshes)
    api/checkout/               Validates the queue, creates the order and requests, opens Stripe Checkout
    api/stripe/webhook/         Marks orders paid, failed, expired or refunded
    admin/login/                DJ login
    admin/(dashboard)/          Protected dashboard: overview, events, playlists, songs
  components/
    ui/                         Buttons, inputs, sheets, cards, badges
    public/                     Guest experience (search, queue, suggestions, checkout)
    admin/                      Dashboard components (forms, queue, QR, editors)
  lib/
    supabase/                   Browser, server, service-role and middleware clients
    actions/                    Server actions for admin changes (validated with Zod)
    queries/                    Public read queries (server-only)
    validations.ts              Shared Zod schemas
supabase/
  migrations/                   SQL schema, RLS policies, storage bucket
  seed.sql                      Optional demo playlist and event
```

**Security model**
- Every table has RLS enabled. A DJ can only read and write their own events, playlists, songs and requests. On requests, they can only change the `status` column.
- Guests never query the database directly. Public pages and checkout run on the server, select only the columns they need, and filter explicitly (active events only).
- Prices are always read from the database on the server. The client can't set an amount.
- Requested songs must belong to the event's playlist.
- The Stripe webhook verifies the signature and never downgrades a paid order.
- The service-role key and Stripe secret are server-only (`server-only` guard). No secrets are committed.
- Middleware protects `/admin/*`, and the dashboard layout checks the user again.

## Getting started

### 1. Prerequisites
- Node.js 20 or later (22 LTS recommended)
- A Supabase project (free tier works)
- A Stripe account (test mode)
- Optional: [Stripe CLI](https://stripe.com/docs/stripe-cli) for local webhooks

### 2. Install
```bash
git clone https://github.com/<your-user>/dj-kuk-request.git
cd dj-kuk-request
npm install
cp .env.example .env.local
```

### 3. Configure Supabase
1. Create a project at supabase.com.
2. In the **SQL Editor**, run `supabase/migrations/20261218000000_init.sql`. You can also use the Supabase CLI: `supabase link` and then `supabase db push`.
3. Under **Authentication > Users**, add the DJ user (email and password). Turn off public sign-ups under **Authentication > Providers > Email** if only you should have access.
4. Optional: edit the email in `supabase/seed.sql` and run it to get a demo playlist and the `friday-night` event.
5. Copy the project URL, the anon key and the service-role key into `.env.local`.

### 4. Configure Stripe
1. Put your test secret key (`sk_test_…`) in `STRIPE_SECRET_KEY`.
2. For local webhooks, run:
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   Copy the `whsec_…` secret it prints into `STRIPE_WEBHOOK_SECRET`.
3. In production, add a webhook endpoint at `https://<your-domain>/api/stripe/webhook` for these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired` and `charge.refunded`.

### 5. Run
```bash
npm run dev       # http://localhost:3000
npm run build     # production build
npm run lint
```

Open `/admin` to sign in, create a playlist, add songs, create an event and download its QR code.

## Deployment
The app runs well on Vercel. Add every variable from `.env.example` to the project settings, set `NEXT_PUBLIC_SITE_URL` to your production URL (it's used in QR codes and Stripe redirects), and register the production Stripe webhook.

## Roadmap

- [x] Project setup: Next.js, TypeScript, Tailwind, shadcn/ui-style components
- [x] Supabase schema, RLS and artwork storage
- [x] Public event page: search, genres, queue, suggestions
- [x] Stripe Checkout, webhooks and order status page
- [x] DJ dashboard: auth, events, playlists, songs, QR codes, live queue
- [ ] Realtime queue updates with Supabase Realtime (polling for now)
- [ ] Drag-and-drop playlist ordering
- [ ] Automatic Stripe refund when a paid request is declined
- [ ] CSV / Rekordbox / Serato playlist import
- [ ] Rate limiting on `/api/checkout` (for example, Upstash)
- [ ] "Now playing" screen for the venue projector
- [ ] Tips and priority ("play next") pricing
- [ ] Analytics: top requests, revenue per event
- [ ] Multi-DJ accounts and roles
- [ ] i18n (EN / PT)
- [ ] Tests (Vitest and Playwright) and CI

## License
MIT
