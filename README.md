# DreamGalaxyEST

DreamGalaxyEST is a competitive gaming, tournament, and live-entertainment platform. It is a Next.js (App Router) application backed by **Firebase Authentication** and **Cloud Firestore**, with **PayPal** for memberships, event passes, and voluntary community donations.

## Contents

- [Product boundary](#product-boundary)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- [Authentication](#authentication)
- [Firestore data model](#firestore-data-model)
- [Security rules and indexes](#security-rules-and-indexes)
- [Realtime features](#realtime-features)
- [API surface](#api-surface)
- [Webhooks and payments](#webhooks-and-payments)
- [Competitive result policy](#competitive-result-policy)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Production checklist](#production-checklist)

## Product boundary

The platform is strictly non-gambling. It supports skill-based matchmaking, tournament registration, verified match outcomes, platform points, rankings, streaming, clips, standard memberships, event access passes, and voluntary donations for production costs. Donations do not fund prizes or buy tournament entry. The platform does **not** implement wagering, betting odds, cash-entry contests, pooled stakes, casino mechanics, or cash prizes. Leaderboard points are non-redeemable platform reputation.

## Tech stack

| Area | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| Auth | Firebase Authentication (email/password) + server-verified session cookies |
| Database | Cloud Firestore (Admin SDK on the server, client SDK for read-only realtime listeners) |
| Payments | PayPal subscriptions, orders, and webhooks |
| Gaming platforms | PSN, Xbox (OpenXBL), Steam adapters for stat evidence |
| Styling | Tailwind CSS 4, shadcn/ui, Base UI |
| Package manager | pnpm 12 (Node 22+) |

## Quick start

1. **Create a Firebase project.** Enable **Authentication → Sign-in method → Email/Password** and create a **Firestore** database in Native mode.
2. **Register a Web app** (Project settings → General → Your apps) and copy its config into the `NEXT_PUBLIC_FIREBASE_*` variables.
3. **Create a service account key** (Project settings → Service accounts → Generate new private key) and set `FIREBASE_SERVICE_ACCOUNT_JSON` (or the three `FIREBASE_*` fields).
4. **Create `.env.local`** from `.env.example` and fill it in.
5. **Deploy rules and indexes:**
   ```bash
   npx firebase-tools login
   npx firebase-tools use <your-project-id>
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```
   Wait for the indexes to finish building (Firebase console → Firestore → Indexes) before using leaderboards, clips, matchmaking, or stat history.
6. **Authorize your domain:** Authentication → Settings → Authorized domains (`localhost` is included by default).
7. **Install and run:**
   ```bash
   pnpm install
   pnpm dev          # http://localhost:3000
   ```

Other scripts: `pnpm typecheck`, `pnpm build`, `pnpm start`.

> Firestore starts empty. Create tournaments and matches through the admin API (`POST /api/tournaments`, `POST /api/matches`) as an administrator, or add documents in the Firebase console following the schema in `lib/db/schema.ts`.

## Environment variables

See `.env.example` for the full annotated list. Never commit `.env.local`.

| Variable | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID` | Browser | Firebase web config. These are public identifiers, not secrets. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Server | Full service-account JSON on one line (simplest on Vercel). |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Server | Alternative to the JSON variable. Keep the `\n` escapes in the key. |
| *(none of the above)* | Server | Falls back to Application Default Credentials (`GOOGLE_APPLICATION_CREDENTIALS`, Cloud Run, GCE). |
| `APP_URL` | Server | Public base URL used for PayPal return links. |
| `ADMIN_EMAILS` | Server | Comma-separated **verified** emails granted admin access. |
| `MATCH_VERIFICATION_SECRET` | Server | Shared secret for server-to-server match verification calls. |
| `LEADERBOARD_RECALC_SECRET` | Server | Shared secret for scheduled leaderboard recalculation. |
| `STREAM_WEBHOOK_SECRET` | Server | HMAC secret for stream-provider webhooks. |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_MODE`, `PAYPAL_WEBHOOK_ID` | Server | PayPal API credentials; `PAYPAL_MODE` is `sandbox` (default) or `live`. |
| `PAYPAL_SUBSCRIPTION_PLAN_IDS`, `PAYPAL_EVENT_PASS_PRICES`, `PAYPAL_CURRENCY` | Server | Recurring plans, fixed event-pass prices (`key:amount`), and currency. |
| `CREDENTIALS_ENCRYPTION_KEY` | Server | 32-byte base64 key that encrypts linked-account credentials at rest. |
| `PSN_NPSSO`, `OPENXBL_API_KEY`, `STEAM_APP_ID`, `STEAM_WEB_API_KEY` | Server | Optional gaming-platform integrations. |
| `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` | Server | Optional TURN relay for WebRTC streaming behind strict NATs. |

## Project structure

```
app/
  api/                    Route handlers (all writes happen here)
    auth/session/         Firebase session cookie: GET / POST / DELETE
    accounts/ checkout/ clips/ leaderboards/ live/ matches/
    matchmaking/ profile/ tournaments/ webhooks/ health/ community-support/
  login/ signup/ profile/ tournaments/ matchmaking/ crowdfund/ news/   Pages
components/               UI, AuthProvider, realtime (onSnapshot) components
lib/
  firebase/
    config.ts             Public web config from NEXT_PUBLIC_* variables
    client.ts             Browser app / Auth / Firestore (lazy)
    admin.ts              Server Admin SDK init (lazy, env-driven)
  db/
    index.ts              getDb(), fromDoc(), toPlain(), helpers
    schema.ts             Collection names + document types (data model reference)
    queries.ts            Shared reads: profiles, stats, tournaments, leaderboard, matches
  session.ts              getSessionUser(), requireUser(), isAdmin(), error helpers
  auth-client.ts          Browser sign-in / sign-up / sign-out
  verification.ts         Match verification, Elo, bracket advancement (transactions)
  linked-accounts.ts      Linked gaming accounts and stat snapshots
  bracket.ts live.ts      Bracket reads; signaling cleanup helpers
  platforms/              PSN / Xbox / Steam adapters
proxy.ts                  Redirects cookie-less visits to /profile to /login
firestore.rules           Security rules
firestore.indexes.json    Composite indexes
firebase.json             Firebase CLI config
```

## Authentication

Firebase Auth owns identities (uid, email, password hashes). The app adds an httpOnly session cookie so server components and API routes can authenticate every request.

1. `/login` and `/signup` call the Firebase JS SDK (`lib/auth-client.ts`). Sign-up also sets the display name and sends a verification email.
2. The fresh ID token is posted to `POST /api/auth/session`. The server verifies it, requires a sign-in within the last 5 minutes, and sets an **httpOnly, SameSite=Lax** cookie named `__session` (5 days, `Secure` in production). `DELETE` signs out.
3. Server code calls `getSessionUser()` or `requireUser()` (`lib/session.ts`), which verify the cookie, including revocation, with the Admin SDK.
4. `app/layout.tsx` passes the verified user to `AuthProvider`, so the first paint already reflects the real state. The cookie is authoritative: if the browser still holds a Firebase user but the server session is gone, the client SDK is signed out too.
5. **Protected routes:** `proxy.ts` redirects cookie-less visits to `/profile` to `/login?next=…`. The page and every API route re-verify independently, so the proxy is a convenience, not the only guard.

User ids everywhere (`profiles/{uid}`, `player_stats/{uid}`, `playerAUserId`, …) are Firebase uids.

### Admin users

- **Preferred:** set the custom claim `admin: true`, for example with a one-off Admin SDK script: `getAuth().setCustomUserClaims(uid, { admin: true })`. The user must sign in again to receive it.
- **Alternative:** list a **verified** email in `ADMIN_EMAILS`. Unverified emails never grant admin, because Firebase lets anyone register any address.
- In `NODE_ENV=development`, every signed-in user is treated as an admin so seeded matches can be streamed and concluded. This never applies in production builds.

## Firestore data model

All writes go through API routes using the Admin SDK (which bypasses security rules). The full, authoritative map is documented at the top of `lib/db/schema.ts`.

| Collection | Document id | Visibility | Purpose |
|---|---|---|---|
| `profiles` | uid | Public read | Player card (no email or PII) |
| `usernames` | lowercased username | Server only | Reservation that enforces unique usernames |
| `player_stats` | uid | Owner read | Verified W/L and skill rating |
| `leaderboards` | uid | Public read | Points and rank tier |
| `tournaments` | uuid | Public read | Events |
| `tournament_participants` | `{tournamentId}_{uid}` | Server only | One registration per player per event |
| `matches` | uuid | Public read | Bracket matches (contain no verification evidence) |
| `match_verifications` | matchId | Server only | Verification report and adjudication evidence |
| `linked_accounts` | `{uid}_{platform}` | Server only | Linked PSN/Xbox/Steam accounts (encrypted credentials) |
| `linked_account_claims` | `{platform}_{platformUserId}` | Server only | Stops one platform identity being linked by two users |
| `stat_snapshots` | auto | Server only | Platform stat history used as verification evidence |
| `matchmaking_queue` | uid | Owner read | Skill-based queue |
| `stream_peers`, `stream_peer_heartbeats`, `signaling_messages` | peerId / auto | Server only | WebRTC room presence and signaling relay |
| `subscriptions`, `event_pass_purchases`, `community_donations` | PayPal id | Server only | Payments |
| `payment_webhook_events`, `stream_events` | provider event id | Server only | Webhook idempotency logs |
| `clips` | uuid | Public clips only | Published clips |

Design notes:

- **Uniqueness** comes from deterministic document ids (`usernames`, `tournament_participants`, `linked_accounts`).
- **Multi-step operations** (match verification, bracket advancement, matchmaking, registration, PayPal webhooks) run in Firestore transactions, with idempotency documents for webhooks.
- **Dates** are stored as Firestore Timestamps and converted to ISO strings when read (`fromDoc` / `toPlain`), so values are safe to pass from server to client components.

## Security rules and indexes

- `firestore.rules` denies everything by default. The browser may only **read** public competitive data (`tournaments`, `matches`, `leaderboards`, `profiles`, public `clips`) for realtime updates, plus a player's own `player_stats` and `matchmaking_queue` entry. Client writes are always denied.
- `firestore.indexes.json` defines the composite indexes used by the leaderboard, clips, stat history, matchmaking, and signaling heartbeat queries. Missing indexes surface as a `FAILED_PRECONDITION` error that includes a link to create the index.
- Match `playerAUserId`/`playerBUserId` are readable because brackets are public; they are Firebase uids and carry no personal data.

## Realtime features

- **Brackets, match status, stream embed, leaderboard:** client components use Firestore `onSnapshot` listeners and update without polling. If the `NEXT_PUBLIC_FIREBASE_*` variables are missing, they fall back to the server-rendered data.
- **WebRTC live streaming:** `/api/live/[matchId]/events` is a Server-Sent Events stream backed by server-side Firestore listeners, so an idle room costs no reads and signals arrive immediately. Heartbeats live in their own collection so they never fan out to presence listeners. Streams close after about 270 seconds and the browser reconnects automatically.
- Signaling is a peer-to-peer mesh, intended for small rooms (competitors plus a modest number of spectators). Presence reads grow with room size.

## API surface

| Route | Purpose | Access |
|---|---|---|
| `GET/POST/DELETE /api/auth/session` | Read / start / end the Firebase session cookie | Public (POST needs a fresh Firebase ID token) |
| `GET/PATCH /api/profile` | Read or update the signed-in player profile | Session |
| `GET/POST /api/accounts` | List or link PSN, Xbox, and Steam accounts | Session |
| `DELETE /api/accounts/[id]` | Unlink a gaming account | Session |
| `POST /api/accounts/[id]/sync` | Refresh linked-account profile/stat snapshot | Session |
| `GET /api/accounts/[id]/history` | Read linked-account stat history | Session |
| `GET /api/tournaments` | List events and participant counts | Public |
| `POST /api/tournaments` | Register for an event; administrators can create events | Session / admin |
| `GET /api/tournaments/[id]/bracket` | Read one event's bracket | Public |
| `GET /api/matches` | List match records | Public |
| `POST /api/matches` | Create bracket matches | Admin |
| `POST /api/matches/verify` | Report a result for platform verification | Participant/admin or service secret |
| `POST /api/matches/[matchId]/conclude` | Submit a match result | Participant/admin or service secret |
| `POST /api/matches/[matchId]/adjudicate` | Approve or reject a reported result; approval updates stats and advances the bracket atomically | Admin |
| `GET /api/leaderboards` | Read global standings | Public |
| `POST /api/leaderboards/recalculate` | Recalculate points/rank tiers from server stats | Admin or recalculation secret |
| `GET/POST /api/matchmaking` | Join, poll, or leave server-side skill queues | Session |
| `GET/POST/PATCH/DELETE /api/live/[matchId]/peers` | Join, update, or leave a live-stream room | Session for broadcasters; peer token |
| `POST /api/live/[matchId]/signal` | Relay SDP/ICE messages between peers | Peer token |
| `GET /api/live/[matchId]/events` | SSE stream of signals and room presence | Peer token |
| `GET /api/live/ice` | ICE/TURN server configuration | Public |
| `GET/POST /api/clips` | Read public clips / publish a clip | Public / admin |
| `POST /api/checkout` | Create PayPal membership, event-pass, or community donation checkout | Session |
| `GET /api/checkout/return` | Capture an approved PayPal order and confirm checkout | Session |
| `GET /api/community-support` | Read aggregate paid donation totals | Public |
| `POST /api/webhooks/stream` | Receive signed stream lifecycle events | Signed provider webhook |
| `POST /api/webhooks/paypal` | Apply verified subscription, event-pass, donation, and refund events | Verified PayPal webhook |
| `GET /api/health` | Check Firestore connectivity | Public (non-sensitive status only) |

## Webhooks and payments

- **Stream provider:** send raw JSON with `id`, `type`, optional `matchId`, `playbackUrl`, and `provider`. Sign the raw body as HMAC-SHA256 using `STREAM_WEBHOOK_SECRET`, passed in `x-stream-signature` as a hex digest (or `sha256=<hex>`).
- **PayPal:** set `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET`. `PAYPAL_MODE` defaults to sandbox and must be `live` for live transactions. Configure `/api/webhooks/paypal` in PayPal and set its ID as `PAYPAL_WEBHOOK_ID`. Subscribe to subscription lifecycle events, `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, and `PAYMENT.CAPTURE.REFUNDED`. Set recurring plan IDs in `PAYPAL_SUBSCRIPTION_PLAN_IDS`, event pass keys and fixed prices as comma-separated `key:amount` entries in `PAYPAL_EVENT_PASS_PRICES`, and the currency in `PAYPAL_CURRENCY`.
- Event passes grant access only; they are not tournament entry stakes or prize eligibility. Donations use fixed amounts; public totals include only confirmed contributions and subtract refunds.
- **Server-to-server jobs:** match verification and leaderboard requests must include `x-verification-secret` or `x-recalculation-secret` respectively. Run leaderboard recalculation on a schedule (for example a Vercel Cron or Cloud Scheduler job).

## Competitive result policy

A reported score alone does not award points, change player ratings, or advance a bracket. Platform-account adapters provide external evidence; only a result judged `verified` changes stats or advances the bracket. Results judged `unverified` or `disputed` wait for administrator adjudication. Integrations that require provider-specific match IDs, signed game-server callbacks, or official tournament APIs must be configured per game/platform before launch.

## Deployment

- **Vercel (or any Node host):** set every variable from the table above in the host's environment settings. Use `FIREBASE_SERVICE_ACCOUNT_JSON` for the Admin credentials. The live-streaming SSE route needs the Node.js runtime and a function duration of up to 300 seconds.
- **Firebase Hosting / Cloud Run:** the `__session` cookie name is the one Firebase Hosting forwards to the backend. Application Default Credentials work without any key variables.
- Deploy `firestore.rules` and `firestore.indexes.json` with the Firebase CLI whenever they change.
- `next build` does not need Firebase credentials; Admin initialization happens lazily at request time.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `Firebase is not configured` in the browser | The `NEXT_PUBLIC_FIREBASE_*` variables are missing. Restart `pnpm dev` after editing `.env.local`. |
| `/api/health` returns 503 | Admin credentials are missing or invalid, or Firestore is not created. |
| `FAILED_PRECONDITION: The query requires an index` | Indexes are not deployed or are still building. Run the deploy command and wait. |
| Sign-in works but you are bounced back to `/login` | The session cookie was not set: check that the domain is authorized and, in production, that the site is served over HTTPS. |
| `Recent sign-in required` | The ID token was older than 5 minutes when posted to `/api/auth/session`. Sign in again. |
| Admin actions return 403 | Set the `admin` custom claim (then sign in again), or verify the email listed in `ADMIN_EMAILS`. |
| Stale or missing live data | Check the browser console for Firestore permission errors and confirm the rules are deployed. |

## Production checklist

- Configure real provider API credentials and validate each game's match-result API against test accounts.
- Configure PayPal subscription plans and the webhook endpoint in sandbox before enabling live mode. Donation totals are recorded only after PayPal payment confirmation.
- Configure the stream provider's signed webhook format and embed-domain allowlist.
- Deploy `firestore.rules` and `firestore.indexes.json` and verify them in staging; enable Firebase App Check and email-enumeration protection.
- Add operational alerting, distributed rate limits/WAF, Firestore backups (scheduled exports or point-in-time recovery), log retention, and incident response.
- Review Firestore read/write costs for the live-streaming rooms and the community-support endpoint under expected load.
- Run end-to-end tests in staging before deployment. This repository currently has no automated test suite.
