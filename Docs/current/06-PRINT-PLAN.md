# Print production: plan and status

Decided (doc 04): the Hub makes the final print file itself, no InDesign step. The owner gives the final "ready to print".
The dashboard's print pages (`public/prod.js`, `public/editor.js`) are a **prototype on invented data**, shown to the chief
editor and owner as "Print production · prototype". The real tool is built step by step at `/print`.

## Roles
- **Layout** (`layout`, new 2026-12-19): plans issues, adds or replaces ad files. Given by the chief editor or owner.
- **Ad sales**: book, change and cancel print ads (and see prices); read the issue plans.
- **Chief editor**: plans issues, reads everything (no prices).
- **Owner**: everything. Final sign-off (step 4).
Area `print` = layout, sales, chief, owner (`src/lib/newsroom.ts`). Writers, sub-editors and editors have no access.

## Step 1: issue plan (built 2026-12-19, local; tested 33/33 on the emulator)
- `printIssues/{paper-date}`: paper (Le Métropolitain, Le Régional, Le Rempart, L'Action), publication date, pages
  (4–24; default 12, L'Action 8), ad deadline (default 6 days before), printer deadline (default the day before), notes.
- An issue holds the newsroom's **approved articles with Print ticked** for that paper, planned in the week ending on the
  issue date, plus articles still at the desk (selected or checked) for that week, marked "At the desk".
- `printAds/{id}`: advertiser, paper, issue dates, rate-card size, colour, price, notes, file. Cancel = hidden, kept.
- Ad files: PDF, JPEG, PNG or TIFF, recognised by content, stored privately in Storage `print/`. **4 MB for now**: Vercel
  accepts at most 4.5 MB per request. Bigger files need a direct upload to Storage (step 3). The newsroom's 10 MB photo
  limit has the same 4.5 MB ceiling on Vercel.
- Space meter: an estimate (text on one column at 5.2 words a line, 12 pt leading, headline, up to 3 photos; ads at
  rate-card size; 12% of each page for masthead, headers and fixed features). The real layout (step 2) is in the page editor.
- Code: `src/lib/print.ts`, `src/server/print.ts`, `/api/print/*`, pages `/print`, `/print/[id]`, `/print/ads`.

## Step 2: layout on a real issue (built 2026-12-21, local; 37 API checks + screens on the emulator)
- From an issue's plan (`/print/[id]`), **Open the pages** (layout, chief editor, owner) opens the dashboard's print
  pages on that issue: `/?issue=<paper-date>#production`. Without `?issue=` the prototype is unchanged.
- `public/printlive.js` loads `GET /api/print/issues/<id>/layout`: the issue plan, each article's summary and body, the
  saved pages and the list of saves. The prototype's engine (`prod.js`) drafts the pages from the real articles and
  booked ads; an ad without its file still holds its space and is flagged. The page editor (`editor.js`) sets the
  article's own text, and the running heads and masthead carry the issue's date.
- **Save pages** (or ⌘S): `PUT …/layout` with `{ doc, rev }`. `printLayouts/{id}` holds the current pages (JSON text,
  at most 800 kB), who saved and when. A save carrying an old `rev` is refused (409: someone else saved).
- **Versions**: every save is also kept in `printLayouts/{id}/versions/{rev}`. The editor's **History** menu (last 30)
  opens an earlier save as an unsaved draft (undo goes back); saving it makes it the next version.
- On reopening, saved pages are matched to the issue as it is now: articles or ads that left the issue are removed from
  the pages, new ones wait in the Inbox. If the page count changed, a fresh draft is made (the saves stay in History,
  but one with another page count cannot be opened).
- Access: planners only (layout, chief, owner); ad sales get 403. New area `board` lets the Layout role load the
  dashboard's files; Layout sees only the print pages there, and the figures' APIs stay closed to it.
- Issue ids are checked (`<paper>-YYYY-MM-DD`): an odd id is "not found", not a server error (also fixes step 1's
  issue routes).
- Still sample-only on a real issue: "What we learned", the colour-plate cost figures, the photo and font checks in the
  overview, and the "Export printer PDF" button (step 5).

## Next
3. Checks on arrival: ad size and colour against the rate card, photo resolution; direct upload for large files.
4. Owner sign-off: "Ready to print" locks the issue.
5. Printer PDF. **Needs from the client**: the printer's file spec (PDF version, CMYK, bleed, marks) and whether the
   licensed fonts (Calisto MT and others) may be embedded by our server, or open look-alikes instead.
Source files: Le Métropolitain printer PDFs (3, 10 Dec 2026) and the InDesign packages with IDML (Downloads, not in git).
