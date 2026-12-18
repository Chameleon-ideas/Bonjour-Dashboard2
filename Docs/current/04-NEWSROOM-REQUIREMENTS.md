# Newsroom, print and ads portal: requirements

**Status 2026-12-18: approved by Saad (per Faiz). Step 1 and 2 built locally; nothing live.**
Answers: our portal makes the final print file (no InDesign step for the client); "billboards" are website ad spaces.
Faiz and Saad researched how newspapers and printers work; the aim is a simpler, faster process, not a copy of it.

Related: the dashboard demo's print pages (`public/prod.js`, `public/editor.js`) were built from Le Métropolitain's printer
PDFs of 3 and 10 Dec 2026. They list "how the InDesign files are set up (needs IDML files)" as still to confirm; the client
has since sent both issues as InDesign packages with IDML (Downloads/wetransfer_packages_2026-12-17_1913, not in git:
licensed fonts). The demo reads stories from a Google Sheet planner; the newsroom replaces that with approved articles.

## Built (step 1 and 2, local emulator)
- Staff accounts and roles: `src/server/staff.ts`. scrypt passwords, server-side sessions (12 h, httpOnly cookie), 8 wrong
  passwords lock 15 min, switching someone off ends their access at once. Chief editor and owner manage the team.
- Articles: `src/lib/newsroom.ts` (rules, shared with the browser), `src/server/newsroom.ts`, `/api/newsroom/*`, pages
  under `/newsroom`. Steps: draft → submitted → selected (needs a date) → checked (needs proofread + facts) → approved
  (needs channels). Sent back needs a comment. Nobody checks or approves their own article. Changing checked text or
  photos sends it back to be checked. Approved is locked; the chief can reopen. Every save carries `rev`: a stale page is
  refused, never silently overwritten. Writers see only their own articles. Photos: JPG/PNG/WebP by content, 10 MB, private.
- Test people (emulator only): writer, writer2, subeditor, editor, chief, owner `@test.example`, password `journal-test`.
- Checked: 48 API checks (`flow.mjs` in the session scratchpad), screens in Chrome, `next build`.

## Corrected 2026-12-18: the writer's side
- Withdraw: until an editor selects it, the writer can take a submitted article back to draft, change it and submit again.
  After that, they ask for changes in a comment.
- Sent back: the reason is shown at the top of the article and in a "For you to correct" box on the list (`lastReturn`).
  The button then reads "Submit again".
- Plain status on the writer's own articles ("Submitted, waiting for the editors", "Selected… for 8 Jan").
- The desk changing the writer's words shows in the history ("Text changed by the editors", once per run of edits).
- Delete draft: only the writer's own, only while a draft. Hidden (`deletedAt`), not deleted from the database.
- Checked: 20 API checks (`writer-flow.mjs`, session scratchpad), screens in headless Chrome, `next build`.

## Corrected 2026-12-18: the desk, chief editor and owner
- Desk (sub-editor, editor, chief): a "Waiting for you" box on the list (to select, to check, to approve; oldest first),
  a "Before …" hint saying what is still missing for the next move, and on an article submitted again after
  corrections, what had been asked for, to check it was fixed.
- Team: the chief editor manages writers, sub-editors, editors and chief editors only; ad sales and owner accounts are
  managed by the owner (`rolesToGive`, `canManagePerson`). A manager can set a new password for someone; that signs
  them out everywhere. Changing one's own password signs out one's other sessions (`since` on the person, `created`
  on each session).
- Checked: 34 API checks (`desk.mjs`, session scratchpad), plus the role and writer checks again, screens, `next build`.

## Built (step 3, local test WordPress): approval releases to the websites
Decided 2026-12-18 (Faiz, "go ahead"; to confirm with Saad): editors and the chief editor approve and so release to the
website and app; the owner approves the whole print issue (not built yet); nobody approves their own article.
- Approve shows a confirmation listing each paper, and when ("right away", or the publication date at 6 a.m.), then
  publishes. `src/server/release.ts`: WordPress's own REST API with an Application Password for an **Author** account per
  site (can only publish and change its own posts and upload images; the client's admin can revoke it). Nothing to install
  on the sites. Config `HUB_WP_NEWS` (see the file); a paper not listed shows "Site not connected".
- The post: title, summary as excerpt, writer's name as the first paragraph (how the papers' posts carry a byline and how
  the app reads it), text escaped (no HTML from writers), first photo as main image, others in the text with captions,
  category matched by name (left out, with a note, if the site has none of that name). Each photo uploaded once per site.
- "Take off the websites" (editor, chief, owner) turns the posts into drafts, never deletes. "Put back online" (editor,
  chief). "Try again" where a site failed. Every result is kept per paper on the article (`releases`).
- Reopening leaves posts online until approved again; unticking Website then approving takes them down.
- App: shows whatever is on the website. "Website without app" is not possible yet (needs an app change).
- Local setup (app repo): `wordpress/dev/alto-dev-news.php` (local only: Application Passwords over http, the 8
  categories) and `tool/local_wp_news_user.sh` (makes the Author account, writes `wordpress/dev/.hub-news`, gitignored).
  The Hub reads it from `.env.development.local` (gitignored, local only).
- **Connecting a live site publishes to real readers: ask-twice (doc 03).** The client's admin makes the Author account
  and Application Password; check the category names match first.
- Known: "today" uses the Hub server's date; the sites are on Toronto time.
- Checked: 17 publishing checks (`release.mjs` in the session scratchpad) against the local test site.

## Built (step 4, local test WordPress): ads take turns, category and article ads, "Présenté par"
- Category names in the newsroom and for ads now match the five live sites exactly (read from their public category
  lists 2026-12-18: e.g. "Sports & Loisirs", "Actualités", "Ontario & Canada"); before, "Sports et loisirs" would have
  posted without a category.
- **Several ads in one space take turns** on the website: one per visit, picked in the reader's browser (the sites cache
  pages), only the shown one counted. Inventory shows "2 × A · B"; booking a taken space warns "shared, the ads take turns".
  App: the order changes every 5 minutes (its cache); the app still shows the first one it gets.
- **Campaign → "Which pages"**: categories and/or specific newsroom articles. On those pages the ad takes the space from
  the general ads; it also shows on that category's page. **"Présenté par <advertiser>"** line above the article, optional,
  only for targeted ads. Website only for now: the app does not tell the site which article is being read.
- When a targeted article is published (or taken down), its ads are re-sent automatically with the new post id.
- Plugin change: `bonjour-ontario-app/wordpress/alto-hub-ads.php` (uncommitted there). **Installing it on a live site is
  ask-twice (doc 03).**
- Checked: 12 ad checks (`check.mjs`), 8 visits in Chrome (ads alternated, one view counted per visit), newsroom and
  publishing checks rerun, `next build`.
- Known: a campaign's start date is compared with the site's own date (the local test site runs on UTC).
- Still open: app side (targeted ads, sponsor line, the spoken "presented by" for audio, rotation in the app); weights
  (e.g. one ad shown twice as often); named sizes (square, side panel); what the client means by "ad tags" (the Hub already
  takes third-party ad code for websites).

## Not built yet
Print issue planning, layout and the printer PDF; owner sign-off;
Word file import; audio sponsor booking; the ad pages
now use the same staff sign-in (2026-12-18, see README "Sign-in and roles").
A real (non-emulator) project starts with no staff: a way to create the first chief editor is still needed.

## Flow
1. **Writers** (example: 10) write anywhere, then submit here: text, photos and other media, newspaper, category.
2. **Selection**: an editor or the chief editor sorts submissions and picks what runs this week.
3. **Review**: sub-editors and editors re-check, proofread and fact-check.
4. **Approved** articles appear in their own list.
5. **Channels**: for each article, choose print, website, mobile app, or several.
6. **Print**: approved articles and ads are arranged per issue, checked, then sent to the owner.
7. **Owner** confirms after proofreading: "ready to submit". The file goes to the printer, outside this portal.

## Modules
| Module | Contents |
|---|---|
| Writers | Submit and edit articles with media; see status and comments |
| Editorial desk | Sort, select, assign, review, fact-check, approve or send back |
| Distribution and printing | Channels per article; issue plan; layout; owner approval; print file |
| Ads inventory | Spaces: banner, square, side panel, billboard. Same or different ads per space, managed from here |
| Ads | Image or ad tag; target all, a category or one article; sponsor name on top; insights |
| Audio sponsor | Mobile app says "this article is presented by ..." before the narration |

## Exists today (local test only)
Ad image or tag, slots, dates, website and app publishing, views and clicks, reports, revenue. App: audio ad player with a test ad.

## Missing
Writers, editorial desk, channels, print, category and article targeting, several ads sharing a space, audio booking.
Staff accounts with roles are needed first: writer, sub-editor, editor, chief editor, owner, ad sales.

## Open questions
1. Is this approved, and is it for all five papers?
2. Print: keep the designer and InDesign (portal prepares the content), or must the portal produce the final print PDF?
3. "Align in minimum time": pre-made page templates the editor picks from?
4. Who may approve: one editor, or editor then chief editor then owner?
5. "4 billboards": website ad spaces, or physical billboards / screens?
6. Do approved articles publish to the live websites at once, or at a scheduled time?

## Build order (proposed)
1. Accounts and roles. 2. Writers and editorial desk. 3. Website and app distribution (test WordPress).
4. Ad inventory, category and article ads. 5. Audio sponsor booking. 6. Print issue plan, then InDesign or PDF output.
