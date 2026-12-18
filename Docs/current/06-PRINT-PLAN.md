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
  rate-card size; 12% of each page for masthead, headers and fixed features). The real layout replaces it in step 2.
- Code: `src/lib/print.ts`, `src/server/print.ts`, `/api/print/*`, pages `/print`, `/print/[id]`, `/print/ads`.

## Next
2. Layout: the prototype's engine on real articles and ads; pages saved in the database; versions.
3. Checks on arrival: ad size and colour against the rate card, photo resolution; direct upload for large files.
4. Owner sign-off: "Ready to print" locks the issue.
5. Printer PDF. **Needs from the client**: the printer's file spec (PDF version, CMYK, bleed, marks) and whether the
   licensed fonts (Calisto MT and others) may be embedded by our server, or open look-alikes instead.
Source files: Le Métropolitain printer PDFs (3, 10 Dec 2026) and the InDesign packages with IDML (Downloads, not in git).
