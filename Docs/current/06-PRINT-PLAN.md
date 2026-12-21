# Print production: plan and status

Decided (doc 04): the Hub makes the final print file itself, no InDesign step. The owner gives the final "ready to print".
The dashboard's print pages (`public/prod.js`, `public/editor.js`) are a **prototype on invented data**, shown to the chief
editor and owner as "Print production · prototype". The real tool is built step by step at `/print`.

## Roles (four since 2026-12-21; see README "Sign-in and roles")
- **Editor**: plans issues, lays out the pages, adds or replaces ad files (was the Layout role).
- **Ad sales**: book, change and cancel print ads (and see prices); read the issue plans.
- **Admin**: everything. Final sign-off (step 4).
Area `print` = editor, sales, admin (`src/lib/newsroom.ts`). Writers have no access.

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
- From an issue's plan (`/print/[id]`) or from Home, **Lay out pages** (editors and admins) opens the page editor full
  screen at `/print/<id>/pages` (`public/pages.html` + `pagesapp.js`, rewrite in `next.config.ts`); ← goes back to the
  issue. (Before 2026-12-21, evening: `/?issue=<id>#production` inside the figures page; that still loads but is not
  linked. The sample-data prototype is no longer in the figures menu; its code stays.)
- Photos: each article's photos (file, caption, credit) come with its text; the editor shows the first one in the
  story's photo box (grey on black-and-white pages) with its caption and credit. A note in the editor says where text
  and photos come from (the article; to change them, change the article).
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
- Access: planners only (editor, admin); ad sales get 403. Area `board` lets editors load the
  dashboard's files; editors see only the print pages there, and the figures' APIs stay closed to it.
- Issue ids are checked (`<paper>-YYYY-MM-DD`): an odd id is "not found", not a server error (also fixes step 1's
  issue routes).
- Still sample-only on a real issue: "What we learned", the colour-plate cost figures, the photo and font checks in the
  overview, and the "Export printer PDF" button (step 5).

## Paper designs and page templates (built 2026-12-21, local; 24 API checks + screens on the emulator)
- **One design per paper** (`DESIGNS` in `public/prod.js`): masthead, running heads, fixed features. Le Métropolitain's
  is measured from its InDesign issues. Le Régional, Le Rempart and L'Action use it, shown as **Provisional design**,
  until their own InDesign files arrive. **Needs from the client**: one recent issue of each of the three papers as an
  InDesign package (with the .idml: File > Export > InDesign Markup).
- **Built-in templates** from InDesign: `scripts/idml-templates.py` reads an issue's .idml and writes each page's
  arrangement (story blocks, ad slots; no text or pictures) to `src/lib/printTemplates/<paper>.json`. Le Métropolitain:
  20 templates from 3 and 10 Dec 2026 (2 front pages; pages 10 and 11 left out, fixed features). Rules: placed PDF =
  ad, JPEG/TIFF/PNG = photo, EPS = puzzle; headlines, captions and photos join the nearest story; ads take their space
  first. A paper without its own gets Le Métropolitain's, marked as borrowed. To add a paper: run the script, add the
  JSON to `BUILT_IN` in `src/server/printTemplates.ts`, and its furniture to `DESIGNS`.
- **Team templates**: in the page editor, Page template > **Save page as template** (name) keeps the page's story
  blocks and ad slots for that paper (`printTemplates/{id}`). **Remove** hides it (kept in the database). Editors and
  admins only; `GET/POST /api/print/templates`, `PATCH /api/print/templates/<id>`. Built-in ones are read-only.
- **Apply to page**: the page's stories and ads go back to the Inbox, then ads fill ad slots of their rate-card size
  (within 20 lines) and ready stories fill the story slots, longest first (the front story only on page 1). Undo works.
- **Automatic layout from templates** (real issues with templates): each ad goes to the first page whose template has a
  free slot of its size (colour ads on colour pages); other pages take templates without ad slots; the front story
  takes the front page, the longest stories the biggest slots; what is left goes to the Inbox. "Try another version"
  starts from other templates. The prototype on sample data is unchanged.

## Decision 2026-12-21: final layout in InDesign, the Hub delivers a print package
The browser page editor could not set type like InDesign (text fitting, overflow, headline control), and rebuilding
InDesign is not the product. Agreed with the user: the Hub plans each issue and hands the layout team a **print
package**; the page editor stays as **Page plan (preview)** to decide what goes on which page.
- Issue page: **Download print package** (editors, admins). `GET /api/print/issues/<id>/package` gives the texts, captions,
  ads and the saved page plan's page numbers; the browser fetches each photo and ad file (each under the host's 4.5 MB
  limit) and zips them (`src/lib/zip.ts`, stored entries, no dependency; `src/lib/printPackage.ts`).
- Contents: `LISEZ-MOI.txt` (FR/EN, how to place in InDesign), `edition.txt` (dates, what is missing, articles still at
  the desk), `plan-des-pages.csv` (Excel, `;`), `articles/NN - pX - title/` (`article.txt` everything, `texte.txt` body
  one paragraph per line, `legendes.txt`, `photo-N.jpg`), `publicites/pX - advertiser - size.ext` + `liste.csv`.
  Texts UTF-8 with BOM, CRLF; file names plain ASCII (é → e) so every unzip tool opens them.
- Also: approved print articles with no issue are listed on Issues and Home with one-click (or "Create all") issues;
  "+ Add an article" in the page plan takes approved articles of any paper.

## Decision 2026-12-21, later: the Hub lays out the pages itself (basic InDesign); the package stays as a backup
The user wants the layout inside the Hub, basic first, enhanced later. The package above is kept ("Package for InDesign"
on the issue page); **Lay out pages →** is the main button again, and Home's issue links open the pages.
Built (local, phase 1):
- **Text that fits.** `public/typeset.js` (BOType) measures text in the browser with the real fonts and flows the body
  through every column of every frame of a story: whole lines only, paragraph by paragraph (indents, splits justified),
  French hyphenation. What does not fit is counted as overset (+N words on the frame), space left as −N. Fonts are
  preloaded and text is measured again when a font finishes loading. Headline, standfirst (the article's summary), byline
  and caption heights are measured too. The prototype board keeps the old estimate (`fitSample`).
- **Story controls** (stored per story in the saved layout, `params`): headline text for print, size ±2 pt, align
  left/centre/right; standfirst and byline on/off; photo: which photo, width in columns, height, fill or whole photo,
  crop top/centre/bottom, above or below the headline, caption on/off and caption text for print.
- **One part at a time** (2026-12-22): a click on a story's headline, standfirst, byline, photo, caption or body text
  outlines that part in orange and the panel shows only its controls, with its own type for this story (font, size,
  leading, bold, italic; "Back to the paper style"), saved in `params[sid].sty`. A selected photo has a blue bar to drag
  its height. "← Whole story" or Esc goes back to all controls; dragging still moves the whole frame.
- **Every box editable** (2026-12-22, later): a "Parts of this story" bar in the story panel; size controls in every
  part panel. **Columns inside** a story frame or text box (InDesign frame columns, `cols` on the item, 1–8). Weekly
  features move, resize (ad columns), rename and delete. **Add to this page**: an article or an ad from the inbox into
  the empty space (ads from the bottom up), and new boxes (`kind: "box"`, text grid): **text box** (title, text, its own
  type, columns, overset count), **photo box** (a photo of the issue's articles or an upload: `POST /api/print/images`,
  planners, JPG/PNG ≤ 4 MB, shrunk in the browser; stored `print/img-<16 hex>.<ext>`, read by `GET /api/print/images/<file>`),
  **box** (a placeholder). Border and grey background. Delete with the panel or the Delete key; undo ⌘Z.
  Page 1's big headline is for its main story (4+ columns); narrower stories get smaller headlines.
- **Free parts, words on the page, masthead, page grid** (2026-12-22, night): a selected part (headline, standfirst,
  byline, photo, caption) is dragged to move it inside its frame and resized by its handles (snap to column edges);
  saved in `params[sid].pos[part]` = {x, y, w(, h)} in pt from the frame's corner. The body text runs, in whole lines,
  through what each column has left between the parts, top to bottom (text wrap), then the other frames.
  Double-click a part to type over it (Enter keeps, Esc cancels): `headText`, `deckText`, `byText`, `capText`; the body
  has "Text for print" in the panel (`bodyText`); the article online is unchanged. Masthead (page 1) and page headers
  are selectable: logo size and place, date line (`text`), header text, page number, hide, "use on every page".
  **Page grid** per page (`pg.grid` = cols 2–8, gutter, left/right margins ≥ 0.25 in): stories and boxes follow it,
  ads keep the rate-card grid (collisions are checked on the 10 ad columns); "Use on every page".
- **Paper styles** (like InDesign paragraph styles): body, headline (inside pages and page 1), standfirst, byline, caption:
  font (Source Serif 4, Libre Caslon Display, Bookman, Georgia, Archivo), size, leading, bold, italic. Changes show at once;
  Save keeps them for the paper (`printStyles/{paper}`, `GET/PUT /api/print/styles?paper=`, planners save). Page setup is
  shown read-only (11 × 15 in, 5 columns); editing the grid comes later.
- **Export PDF** (top bar): every page at 11 × 15 in (792 × 1080 pt) in a print window; images and fonts load first, then
  the browser's print dialog ("Save as PDF"). Ads sent as JPG/PNG are shown and printed; PDF/TIFF ads stay a box.
  Limits: the PDF is RGB from the browser, no bleed or crop marks, fonts as the browser embeds them.
Tested on the emulator with a real multi-paragraph article and photo: no column overflows (0 of 5) before and after the
controls and a 12/14 body style; PDF 12 pages at 792 × 1080 pt, no editor labels.

## Next
3. Checks on arrival: ad size and colour against the rate card, photo resolution; direct upload for large files.
4. Owner sign-off: "Ready to print" locks the issue.
5. Printer PDF. **Needs from the client**: the printer's file spec (PDF version, CMYK, bleed, marks) and whether the
   licensed fonts (Calisto MT and others) may be embedded by our server, or open look-alikes instead.
Source files: Le Métropolitain printer PDFs (3, 10 Dec 2026) and the InDesign packages with IDML (Downloads,
`wetransfer_packages_2026-12-17_1913`, not in git; only the page geometry is kept, in `src/lib/printTemplates/`).
