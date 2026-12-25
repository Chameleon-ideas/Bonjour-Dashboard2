# Altomédia Advertiser Hub — prototype

Front-end prototype of the Advertiser Hub described in the *Bonjour Ontario — App Growth Plan*
(Nov 2026, pages 10–13). For the Altomédia team only; advertisers receive reports, not a login.

Records live in **Firestore**; ad images and outbox emails in **Firebase Storage**. On your machine
that is the Firebase emulator, filled with invented sample data on first run and kept in
`data/emulator/` (gitignored). No Firebase account is needed.

## Run

Needs Node 22.13+, Java, and the Firebase CLI (`npm install -g firebase-tools`).

```bash
npm install
npm run emulator   # terminal 1: local Firestore + Storage; stop with Ctrl+C so it saves
npm run dev        # terminal 2: http://localhost:3000
```

### Connecting a real Firebase project

Use a **separate** project from the reader app's. The Hub refuses to start on `alto-media-9ba4f`.

| Variable | Value |
|---|---|
| `HUB_FIREBASE_SERVICE_ACCOUNT` | The service-account key, as one line of JSON (secret) |
| `HUB_FIREBASE_BUCKET` | The project's Storage bucket name |

A real project starts with the five ad slots and no sample advertisers. With neither variable set,
a hosted deploy returns an error, so **do not deploy this before the project exists**.
Security rules (`firestore.rules`, `storage.rules`) deny all browser access; only the server reads and writes.

Deleting a record in the Hub hides it (`deletedAt`); the data stays in Firestore.

## What works

Everything you add, edit or delete is saved: advertisers, campaigns (with real image upload),
slots and sizes, report language, the monthly-email setting. Numbers on every screen are calculated
from daily impression and click rows in the database.

| Endpoint | Purpose |
|---|---|
| `GET /api/hub` | Everything the screens need, in one call |
| `POST/PATCH/DELETE /api/advertisers…`, `/api/campaigns…`, `/api/slots…` | Create, edit, delete |
| `GET /api/serve?surface=regional&slot=sidebar` | Which ad runs in that slot today: stand-in for "book once, run everywhere" |
| `POST /api/track` `{campaignId, surface, type}` | Count one impression or click, per campaign and surface only, no device ID |
| `POST /api/report-links` | Secure link to one campaign-month, expires in 30 days; opens at `/r/<token>` with no login |
| `POST /api/simulate` | Demo: adds a burst of today's traffic to running campaigns |


## Sign-in and roles

One sign-in for the whole Hub at `/signin`; the shared `HUB_PASSWORD` is gone. `src/proxy.ts` checks every request and
the role decides what opens (`AREAS` in `src/lib/newsroom.ts`):

Four roles since 2026-12-24 (designer and distributor, added 2026-12-22, are now editors):

| Role | Newsroom | Publishing (`/publish`) | Ad pages (`/campaigns`, `/place`, `/reports`...) | Figures (`/`) | Print (`/print`) |
|---|---|---|---|---|---|
| Writer | own articles | no | no | no | no |
| Editor | the whole desk: edit, send back, reject, approve (which publishes) | yes | no | no | plans issues, lays out pages, ad files, marks issues as sent |
| Ad sales | no | no | yes | yes | books print ads (with prices) |
| Admin (id `owner`) | everything, manages the team, reopens approved articles | yes | yes | yes | everything |

Approving publishes (2026-12-24): one editor approves, and the article goes to the chosen websites and app at once or on its
date (`moveArticle` in `src/server/newsroom.ts`, `distributed` on the article). The steps "selected" and "checked" are gone;
articles still stored with them are read as submitted (`stageOf`). Print takes approved articles into their week's issue.
Rejecting (`reject`, with a reason for the writer) ends an article: it is kept, never published, and an editor can put it
back on the desk (`restore`).

Edition dates, deadlines and the time articles go online are the **publishing rules** (`/rules`, Admin only;
`src/lib/rules.ts`, `meta/publishing_rules`). The Team page is out of the menu for now (`SHOW_TEAM` in `src/lib/newsroom.ts`).

Everyone lands on **Home** (`/home`): what is waiting for them (articles to correct or approve; next
issues; print ads without their file; campaigns to renew) and their usual first action. Every screen has the same left
menu, built for the role by `navFor` in `src/lib/nav.ts` (`src/components/Sidebar.tsx`; the screens of an entry are tabs, `HubTabs.tsx`; the static figures page draws it
from `/api/staff/me`). An issue's pages open full screen at `/print/<id>/pages` (`public/pages.html`), with ← back to
the issue.

Approving one's own article is allowed and named in the history. Accounts still stored with an old role are read as the new one
(`roleOf` in `src/lib/newsroom.ts`: sub-editor, layout, designer and distributor are editors, chief editor is admin); no database change.
An admin can re-save them from the Team page.

Still public: advertiser report links (`/r/...`) and ad delivery and counting (`/api/serve`, `/api/track`, `/api/creatives`).
Everyone changes their own password at `/account`. The first account on a new database is an admin:
`node scripts/create-first-chief.mjs --key <service-account.json> --name "..." --email ...` (prints a
temporary password once; refuses if an admin already exists, and refuses the reader app's project).
After that, people are added from the newsroom's Team page.

## Newsroom

`/newsroom`: writers submit articles with photos; editors select, check and approve them, and choose print, website and app.
On the emulator, test accounts are `writer|subeditor|editor|chief|owner|sales@test.example`, password
`journal-test` (invented people). Approving publishes to the papers' websites listed in `HUB_WP_NEWS`; locally that is the
test WordPress (run `tool/local_wp_news_user.sh` in the app repo once, then put its line in `.env.development.local`).
See `Docs/current/04-NEWSROOM-REQUIREMENTS.md`.

## Screens

| Route | What it shows | Source |
|---|---|---|
| `/` | The dashboard, in the design of `bonjour-ontario-dashboard-demo` (static files in `public/`). **Inventory & ads** and **Advertiser reports** show the Hub's own records (`public/live.js`, `/api/dashboard`). **Android downloads** on Overview come from Google Play (`/api/downloads`); **ad revenue** and **website ad impressions** from the Hub's records (`/api/ads`), tagged "Test data" while the database holds the sample advertisers. **Everything else still shows invented figures** | Dashboard demo |
| `/campaigns` | Monthly impressions, clicks, CTR, live campaigns; impressions by week (web vs app); campaign table | Deck p. 11 |
| `/place` | Book an ad: image or ad tag, papers + app, slot, dates, fit check with suggested slot, availability | Deck p. 13 |
| `/reports` | Branded campaign report in the advertiser's language; PDF (print), Excel (CSV), secure link, monthly email | Deck p. 12 |
| `/placements` | Slots per paper with sizes and live campaign counts | Not in the deck |
| `/inventory` | Space sold and open, revenue this month, booked campaigns, week-by-week bookings | Dashboard demo |
| `/advertisers` | Contacts, report language, monthly email setting | Not in the deck |
| `/outbox` | Every monthly report and end-of-campaign reminder written; local `.eml` unless live sending is on | Deck p. 10 |

Placements also holds the **Google Ad Manager** setting (websites only, empty spots only).

The layout follows `bonjour-ontario-dashboard-demo`: menu on the left, FR/EN at the bottom of it. The paper filter
sits under the title on the pages whose numbers follow it (Campaigns, Inventory & ads).

## Rules the prototype already enforces

- **The app accepts images only.** Pasting an ad tag removes the App placement. An ad tag in the
  app would load an ad network, which the app's contract excludes (SOW §9).
- **Slot sizes are placeholders** until Altomédia confirms each site's real sizes.

## Real numbers, files and email (2026-11-24, local)

With `HUB_WP_SITES` set, the Hub publishes to WordPress and reads each site's anonymous counts into
`stats` (hourly, or "Update now"). Reports download as a real PDF and .xlsx. Monthly reports and
end reminders are kept in Storage under `outbox/`; **nothing is emailed unless both `HUB_SMTP_URL` and
`HUB_EMAIL_LIVE=1` are set**. Optional: `HUB_STAFF_EMAIL`, `HUB_EMAIL_FROM`, `HUB_PUBLIC_URL`.
Details and the go-live checklist: `bonjour-ontario-app/Docs/current/11-ADVERTISING.md`.

## Android downloads from Google Play (2026-12-17, local)

`src/server/playReports.ts` reads Google Play's monthly report files, read-only, and keeps them in memory for 6 hours.
In development it uses the key at `~/.altomedia-keys/play-reports.json`. Elsewhere set `HUB_PLAY_KEY_FILE` (a path) or
`HUB_PLAY_SERVICE_ACCOUNT` (the JSON, secret). With no key the page says "Not connected yet".

## Not built yet (needs the backend and a signed change request)

The real Firebase project (see `Docs/current/05-GO-LIVE-PLAN.md`), counting ad views in the app (needs an app release), reading Ad Manager's own numbers.

Fonts are the app's bundled Archivo and Libre Caslon Display (OFL, licences in `src/fonts/`).
