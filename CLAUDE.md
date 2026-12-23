# DJ KUK REQUEST — notes for working on this project

Live song requests for DJ events. Guests scan a QR code, pick or suggest songs, pay with Stripe, and follow the status. The DJ manages everything at `/admin`.

## Where things live
- **Production:** https://dj-kuk-request.vercel.app (Vercel project `dj-kuk-request`, team `kuk-dj`)
- **GitHub:** https://github.com/kukdj/dj-kuk-request (branch `main`)
- **Supabase:** project `pfrkwgussmcayaojfbfr` (West EU / Ireland), already linked in `supabase/`
- **Stripe:** sandbox account `acct_1Un37hAWeuDFJYx4` (test mode). Webhook `we_1Uo5fmAWeuDFJYx4XNPSGopM` → `/api/stripe/webhook`
- **Secrets:** only in `.env.local` (git-ignored) and in Vercel env vars. Never commit or print them.

## Tools on this Mac
They're installed in `~/.local` and aren't on the PATH by default. Run this first in each new terminal:

```bash
export PATH="$HOME/.local/node/bin:$HOME/.local/gh/bin:$HOME/.local/supabase-cli:$HOME/.local/stripe-cli:$PATH"
```

| Tool | Use |
| --- | --- |
| `node` / `npm` (22.x) | `npm run dev`, `npm run build`, `npm run lint` |
| `gh` | GitHub (logged in as `kukdj`) |
| `supabase` | `supabase db push --remote --yes`, `supabase db query --remote --read-only "…"` (add `--agent no` when output is wrong) |
| `stripe` | `stripe listen --forward-to localhost:3000/api/stripe/webhook` for local webhooks |
| `vercel` | `vercel deploy --prod --yes` deploys to production; `vercel env add NAME production` |

## Everyday commands
```bash
npm run dev                          # http://localhost:3000
npx tsc --noEmit && npm run lint     # checks
vercel deploy --prod --yes           # publish
supabase db push --remote --yes      # apply new files in supabase/migrations/
```

## Architecture (short)
- Next.js 15 App Router, TypeScript, Tailwind 3, shadcn-style components, Zod 4, React Hook Form.
- **Public pages** (`/e/[slug]`, `/orders/[id]`) and `/api/checkout` read through the service-role client with explicit filters. Guests never query Supabase directly. All tables have RLS for the DJ.
- **Checkout:** prices always come from the DB. Stripe Checkout with `managed_payments: { enabled: false }` (required on this account).
- **Decisions:** `src/lib/requests/decide.ts`. Declining a paid request refunds that request's amount through Stripe (idempotent), and refunded requests can't be reopened.
- **Notifications:** web push (VAPID keys in env), `public/sw.js` with "Aceitar" / "Recusar e reembolsar" actions → `/api/admin/requests/[id]`.
- **Import:** `/admin/playlists/import` reads audio tags in the browser (`music-metadata`). Audio files are never uploaded. Genre mapping is in `src/lib/import/genre-map.ts`.
- **Opening requests:** new events start closed. The DJ taps "Começar pedidos" (`src/components/admin/accepting-toggle.tsx`) on the dashboard, the event list or the event page. Guests see a welcome screen with "Pedir música" (`src/components/public/welcome.tsx`); while requests are closed they can tap "Avisa-me quando abrir" (web push, stored in `event_watchers`, sent once and then deleted) and the open page checks `/api/events/[slug]` and shows an alert as soon as requests open.
- **Event songs:** an event offers either one playlist (`playlist_id`) or the whole library (`all_songs = true`, "Todas as músicas da biblioteca" in the form). `getEventSongs` and `/api/checkout` both respect this.
- **Guests have no account:** each phone gets an anonymous id (`getGuestToken`, `src/lib/guest-client.ts`) sent with checkout, votes and gift codes. It drives the per-person limit (`events.max_songs_per_guest`, default 3; declined requests don't count; checked in `/api/checkout` via `getGuestUsage`).
- **Party features:** priority requests (`priority_price_cents`, 0 = off; queue shows them first), gift codes (`promo_codes`, claimed atomically by the `redeem_promo` SQL function, given back by `release_promo` when a checkout expires/fails), free ❤️ votes (`song_votes`), hidden genres and no repeats per event, "a tocar agora" = latest `played_at` (set by a trigger).
- **Guest notifications for their own order:** `/api/orders/[id]/watch` stores `order_watchers`; `decideRequest` calls `notifyGuestRequest` on accept / play / decline.
- **Projector screen:** `/e/[slug]/ecra` (public). **Printable A4 flyer:** `/e/[slug]/flyer` (QR + real prices, print CSS; "Flyer" button on each event). **Event summary + CSV:** `/admin/events/[id]/resumo`.
- **Guest language:** pt / en dictionary in `src/lib/i18n.ts`; `guestLang()` picks ?lang=, the PT/EN cookie, then the phone language. The DJ dashboard stays Portuguese.
- Supabase returns at most 1000 rows per query: use `fetchAll` from `src/lib/supabase/paginate.ts` for lists.

## Language
- The DJ dashboard is European Portuguese (pt-PT). Guest pages are pt-PT or English (`src/lib/i18n.ts`): every new guest text needs both. Genre values stay in English in the DB; show them with `genreLabel()` from `src/lib/genres.ts`. Adding a genre = new `alter type public.genre add value` migration + `GENRES`/labels in `src/lib/genres.ts` + a rule in `src/lib/import/genre-map.ts`.
- Talk to the owner in Portuguese, including questions and command descriptions.

## Ideas not done yet
- Supabase Realtime instead of polling, drag-and-drop playlist ordering
- Switch Stripe to live keys once the account is activated (same flow: new key in `.env.local` + `vercel env add`)
