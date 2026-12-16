# Event dictionary (draft)

No build sends analytics today. "In code" means the app already raises the event, with nowhere to send it.
Source: `bonjour-ontario-app/lib/data/analytics.dart`. Never rename an event once it is live.

## Rules
- No names, emails, article titles or search text. Ids and counts only.
- `publication` is on every reader event. Region is derived from it, not from the reader's location.
- `article_id` is unique only within one paper: always pair it with `publication`.

| Paper | Region |
|---|---|
| L'Action | Tilbury, Lakeshore |
| Le Métropolitain | Greater Toronto |
| Le Régional | Hamilton, Niagara |
| Le Rempart | Windsor |
| Bonjour Ontario | Ontario-wide |

## Reader events (GA4)
| Event | When | Parameters | Status |
|---|---|---|---|
| `first_open` | First launch after install | automatic | Comes with GA4 |
| `session_start` | App opened | automatic | Comes with GA4 |
| `article_opened` | Article opened | article_id, publication, audio_available, **section** | In code; section to add |
| `narration_started` | Listen starts | article_id, publication, resumed, **section** | In code; section to add |
| `narration_progress` | 25, 50, 75% heard | article_id, publication, percent, seconds_listened | **New** |
| `narration_completed` | Reached the end | article_id, publication, **section**, **seconds_listened** | In code; two to add |
| `narration_unavailable` | No audio for the article | article_id, publication | In code |
| `article_saved` | Saved for offline | article_id, publication | In code |
| `publication_switched` | Changed paper | from, to | In code |
| `search_performed` | Search run | publication, query_length, result_count, has_results | In code |
| `onboarding_completed` | Finished onboarding | none | In code |
| `problem_reported` | Reported a problem | article_id, publication, reason, had_audio | In code |

Known gap: `problem_reported` sends a different form of `article_id` (`audioDocId`) from the other events.
Resuming a listen raises `narration_started` again, so count listens where `resumed` is false.

## Ad events (our own counter, not GA4)
Daily totals per campaign and surface. No device id.

| Event | Website | App |
|---|---|---|
| Ad view | Built | **New** |
| Ad click | Built | Built |
| Sponsor view | n/a | **New** |
| Sponsored audio play | n/a | **New** |

To define before launch: what counts as a view (proposed: at least half the ad visible for one second).

## Links and banner
| Event | Where | Status |
|---|---|---|
| Banner view, banner click | Five websites, by paper | **New** |
| Link scan | Redirect, by paper and channel | **New** |
