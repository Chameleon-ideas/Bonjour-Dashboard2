# The complete flow, from article to newspaper, website and app

For anyone, no technical knowledge needed. Details of each screen: `07-HOW-TO-GUIDE.md`.

```
Write ──> Check and approve ──┬──> Website and app: online on the edition's date, 5 a.m.
  ^            │              │
  └─ sent back ┘              └──> Printed edition <── Ads
                                        │
                                   Lay out pages ──> Approve pages ──> Export PDF ──> Printer
```

| Step | Who | Where in the Hub | What happens |
|---|---|---|---|
| 1. Write | Writer | Articles | Title, text, photos, category. Submit. |
| 2. Check | Editor | the article | Correct it, tick **Proofread, and facts checked**. Or send it back with a comment. |
| 3. Choose | Editor | the article | Newspapers, then **Which edition?**, then where to publish: website, mobile app, printed newspaper. |
| 4. Approve | Editor | the article | One click. Online articles go live on the edition's date; printed ones join their edition. |
| 5. Gather | Editor, ad sales | Editions, the edition | All its articles and ads in one place. Add an article or an ad there. |
| 6. Lay out | Designer | Lay out pages | Place articles and ads, approve each page, export the PDF. |
| 7. Send | Designer | the edition | Email the PDF to the printer, then **Mark as sent**: the pages are locked. |

Today one Admin account does every step; separate accounts come later. There is no Designer role yet: an Editor or the Admin
does that part.

## What an edition is
One newspaper on one date: "Le Métropolitain, Thursday December 31". Its page (Print → Editions) holds that day's articles, ads,
number of pages, deadlines and progress.
- Each newspaper numbers its own editions: "Le Métropolitain · Edition 3". The number is counted from the one the Admin gives in
  **Publishing rules** (**Number of that edition**); a skipped date is not counted, an added one is. A special day outside the
  rules has no number.
- An editor creates it: **New edition**, the newspaper, one of its coming editions. **Create all** makes one edition per
  newspaper and puts the waiting articles in.
- Everything for print is on the Editions page: click a newspaper to open its checklist, articles, ads and ad files below it.
- A shared article is written once, but each newspaper has its own pages, ads and PDF. **Editions** groups them by date, with
  "1 of 4 sent to the printer" and the next thing to do for each.
- Articles join it by themselves once it exists: **Which edition?** + **Printed newspaper** on the article.
  ✓ ready · ○ the edition is still to create, the article waits · ✕ already at the printer, click the next date offered.
- For several newspapers, each prints it in its own next edition on or after the date chosen.
- Marked as sent, its pages are locked; **Reopen** unlocks them, and the printer needs a new PDF.

## Before an article can be approved
Title, text, category; **Proofread, and facts checked**; a newspaper; the edition; a place to appear. The Hub names what is
missing beside the button. A date ahead: online that day at 5 a.m. Today or past: online at once.

## Dates (Publishing rules, Admin only)
- Each newspaper has its own rhythm. Starting values, seen on the papers' websites and to confirm with the client: Le Métropolitain
  every Thursday; Le Régional, Le Rempart and L'Action every second Thursday.
- Before each edition, end of day: ads 6 days, articles 2 days, PDF to the printer 1 day. Reminders: nothing is blocked.
- Print and online share one date, the edition's. An editor can choose another day for the website.

## Ads
- **All ads** lists every ad and where it appears: website, app, printed newspaper.
- **Place an ad** books the website, the app and the printed newspaper in one form. Online, the Hub's own WordPress plugin shows it on the sites (`alto-hub-ads.php`).
- **+ Add an ad** on an edition opens the same form, filled in. **Print ads** lists the printed ones: change, cancel, files.
- **Inventory** shows what is sold and what is free, week by week.

## Not done yet
- Ads in the narration ("presented by…" before an article is read aloud): needs a new version of the mobile app.
- The websites must each be connected, with the ad plugin installed, before anything appears there (`05-GO-LIVE-PLAN.md`).
- The Hub does not email the PDF to the printer.
