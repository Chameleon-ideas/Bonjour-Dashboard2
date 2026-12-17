# Dashboard data plan (scope 2.1)

Design: `bonjour-ontario-dashboard-demo` (every number invented). Base for the real build: this repo.

## Working decisions
| Topic | Decision | Status |
|---|---|---|
| App analytics | GA4 / Firebase Analytics, replacing the unused PostHog wiring | Recommended; Faiz agreed 2026-12-16. Confirm with Saad |
| Business records | Firestore, separate Firebase project | Built on `feature/firebase-database` |
| Analytics numbers | BigQuery, refreshed daily | Planned |
| Advertiser counts | Our own counter, never GA4 | Website built; app views missing |

## Blocker before any app release with analytics
The live policy at bonjourontario.ca/privacy-app/ says the app measures nothing. App Store and Play
declarations match it (app repo, docs 14 and 15). Before analytics ships, all of these change together:
1. Privacy policy text, approved by Denis, including where data is held.
2. App Store privacy answers: Usage Data → Product Interaction becomes "collected".
3. Play Data safety: App activity becomes "collected".
4. A decision on reader consent (legal question for Altomédia; Law 25 may matter for Quebec readers).

## Where each demo number comes from
| Page | Number | Source | Ready? |
|---|---|---|---|
| Overview | Downloads Android | Play Console report files (`src/server/playReports.ts`) | Built 2026-12-17; whole app only, about 5 days behind |
| Overview | Downloads iOS | App Store Connect | Needs access (Admin or Account Holder creates the key) |
| Overview | Monthly active readers | GA4 | Needs app release |
| Overview | Listens, most-listened articles | `narration_started`; titles looked up in WordPress | Needs app release |
| Overview | Ad impressions, websites | Our counter (`/api/ads`) | Built 2026-12-17 |
| Overview | Ad impressions, app | Our counter | Needs app release |
| Overview | Ad revenue | Price entered on each campaign | Built, on Overview since 2026-12-17 (all revenue, not app only) |
| Acquisition | Installs by channel | Apple campaign links + Play install referrer | Needs links and access |
| Search | Clicks, impressions, CTR, position, queries | Search Console | Needs access |
| Engagement | Completion, listening time | `narration_progress`, `narration_completed` | New event + app release |
| Engagement | Retention day 1 / 7 / 30 | GA4 raw events in BigQuery | Needs app release |
| Engagement | Top sections | `section` on article and narration events | New parameter + app release |
| Inventory | Sold / unsold, campaigns, ending soon | Hub (Firestore) | Built 2026-12-16 on `/inventory` |
| Reports | Advertiser reports | Hub | Ready; app CTR is wrong until app views count |

## Demo numbers we cannot deliver as shown
Tell the client before they are expected:
- **App installs per search query.** Search Console does not say who searched, so a query cannot be
  tied to an install. Realistic version: clicks per query, and banner taps per landing page.
- **Day-7 listening by channel, on iPhone.** Apple reports campaign installs as totals only, so they cannot
  be followed to a later listen. Possible on Android, where the install referrer reaches the app.
- **"Every install is counted once" by channel.** Apple hides small campaign totals, and readers who
  search the store after seeing a QR code count as store search. Show an "unattributed" row.

## Order of work
1. Client access + privacy approval (`03-CLIENT-ACCESS-REQUEST.md`)
2. Baseline report, from the first export of each service
3. App: GA4 events, `section`, listening progress, ad views; then a store release
4. Nightly imports to BigQuery; add Overview, Acquisition, Search and Engagement pages to the Hub
5. QR codes and tracked links, one per paper and channel
