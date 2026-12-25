# How to use the Hub: roles, articles, publishing, page layout

Plain notes for the team (and for showing the client). Written 22 Dec 2026; update when a screen changes.

## Who does what

| Role | Does |
|---|---|
| **Writer** | Writes articles, adds photos with caption and credit, submits them to the desk. |
| **Editor** | Reviews and edits articles; sends back to the writer, **rejects**, or **approves and publishes**. Takes articles off the web. Plans and lays out print editions, exports the PDF, marks editions as sent to the printer. |
| **Ad sales** | Campaigns, advertisers, print ad bookings. |
| **Admin** | Everything, and sets the **Publishing rules**. For now one Admin account can run the whole flow; the Team page is out of the menu (still at `/newsroom/team`). Only the Admin can reopen an approved article. |

Four roles since 24 Dec 2026. Earlier Designer and Distributor accounts work as Editors.

Everyone starts on **Home**, which shows what is waiting for them.

## Publishing rules (Admin)

Menu → **Publishing rules**. Every screen that offers a date follows them.
- **Comes out**: every 1 to 4 weeks, counted from **One publication date** (it also sets the weekday).
- **Next editions**: **No paper** for a holiday week, **Put back** to undo, **Add a date** for an edition on another day.
  To move an edition: **No paper** on the old date, then add the new one. Ads and editions already there stay on the old
  date: the page says so.
- **Articles due**, **Ads due**, **File to the printer** (days before, end of day) and **Pages**. Ads, printer and pages are
  used for new editions; for one that exists, the Admin opens **Change the deadlines of this edition only** on its page.
- **Publishing time**: when a dated article goes online (5 a.m., like the client today). Articles already scheduled keep theirs.
- An article dated between two editions goes in the next one.

## An article from start to finish

1. **Writer**: Newsroom → New article. Title, summary, text, category, newspapers, photos (**Add photos** takes several at once,
   up to 20 per article; they show in a grid, and the cross on a photo removes it). **Submit to the desk**.
   Before an editor gives it a date, the writer can withdraw it to change it.
2. **Editor**: opens it from **Waiting for you**, corrects it, ticks **Proofread, and facts checked**, picks the
   newspapers and where to publish (**Website and mobile app** is one choice; **Printed newspaper** is the other), then one of:
   - **Approve and publish**: a window says what goes online and when; confirm. It goes to the chosen websites and app right
     away, or at the publishing time (5 a.m.) on its date if that is later. For print only, the button reads **Approve**.
   - **Send back to the author**: write what to change; the writer fixes it and submits again.
   - **Reject the article**: write why; the writer sees the reason. **Back to the desk** undoes it.
   One editor is enough. An Admin or editor approves their own article straight from the draft; the history then reads "Approved by its writer".
3. **After publishing**: Articles → **Publish** shows what is online and what is not. **Publish on the website
   and app**, **Try again**, or **Take off the web and the app**. The website and the app always go together.
4. **Print**: an approved article marked for the printed paper goes by itself into its paper's issue for
   its publication date (Print → Editions). An editor places it on the pages.
   - The **Editions** list has one line per newspaper, with what to do next. Click one: it opens alone, with its four
     steps (articles, ads, pages, printer); **← All editions** goes back. Open **Articles** and click **Read the article** to
     see its text and photos. **+ New edition** creates one by hand; past editions are folded at the bottom.
   - The next open edition is filled in by itself, on one line: "Edition 2 · Thu, Dec 31 · **Change**". One date for print and
     online. Too late for it: click the date offered. Online: **Same day as the edition** or **As soon as approved**.
     There is no calendar: only edition dates are offered (for Bonjour Ontario alone, which has no edition, the coming days).
   - On an edition's page, **+ Add an article** and **+ Add an ad** (a new one, or one already booked) gather everything there.
   - If no edition can take it, it waits at the top of **Editions**: one click puts it in the next open edition, or
     creates the edition for its date.
   - Opening pages saved earlier shows the Inbox when new articles are not on a page yet.
5. **Finish the edition**: open it from **Editions**. **Finish this edition**, at the top, shows what is done (✓), what is
   missing and the days left: articles approved, ad files received, pages approved, PDF sent. When the pages are done, export
   the PDF, send it to the printing company, then **Mark as sent** there (or in Articles → **Publish**) (the Hub does not send the file; it warns if pages are not approved). The pages are then
   locked (nobody can save changes) until an editor presses **Reopen**.

**See the preview**, at the top of an article, shows it on the website, in the app and in the newspaper's style before it is out.

**Writing an article (writers)**
- Changes save on their own a few seconds after you stop typing ("Saved at …" in the bar at the bottom). Leaving by a
  link in the Hub saves first; closing or reloading the tab with unsaved changes asks first.
- Save, Submit and the other buttons stay in the bar at the bottom of the screen. Submit stays grey until the title,
  text, a newspaper and a category are there; the bar says what is missing.
- Title (200 characters) and summary (600) show a counter. **Full screen** above the text box gives a large writing
  page; Esc closes it.
- Under the text: word count and the print target (150 to 1,200 words; set per paper in `src/lib/newsroom.ts`,
  `PRINT_WORDS_BY_PAPER`). Too long, too short or no photo shows a warning. It never blocks; the editor sees the same
  warnings before approving. Over 3,000 words (`PRINT_HARD_MAX`) an article cannot be approved for print: shorten it,
  or untick Printed newspaper to approve it for the website only. Articles approved before 22 Dec are not affected.
- An open article follows changes made elsewhere (every 20 seconds and when you come back to the window): "Updated: this
  article is now Approved".
- Home shows your drafts, what is with the desk, approved and rejected articles of the last 14 days, what was sent
  back with the reason, and the publication dates coming up.
- Articles list: search box (title, summary, writer, category); "This week" also shows articles with no date yet.

- A short line on its own inside the text (9 words at most, no full stop) becomes a **subheading** in print: bold,
  a blank line above, never left alone at the foot of a column.
- Text that appears twice (a paragraph pasted twice, or a sentence three times) shows a warning, for the writer, the
  editor before approving, and on the page in the page editor.

## Page layout (Print → Editions → an issue → Lay out pages)

The page editor works like a simple InDesign. Everything on a page can be selected, moved and resized.

**Pages and saving**
- Pages are on the left; the selected thing's settings are on the right.
- **Save pages** (⌘S) saves for everyone; **History** opens an earlier save. **Undo** ↶ / **Redo** ↷.
- **Export PDF**: every page at newspaper size (11 × 15 in) for the printer.
  - When pages are empty, words don't fit or an article is on no page, a window says so first: **All pages** (what the
    printer needs), **Only pages with content** (a proof), or **Continue on next pages** for words that don't fit.
  - An edition has 4, 8, 12… pages (a folded sheet makes 4): single pages cannot be removed.
  - Too many or too few pages for the content: a note above the page list says so, for example "6 of 8 pages are mostly empty. Your
    articles and ads fit in 4 pages", with a **Use 4 pages** button. The pages are then laid out again. If pages were already
    saved or changed, it asks first, because moves, boxes and approvals are not carried over.
- **Approve page** marks a page as finished.

**A story (article) on the page**
- Click a story's text to select the whole story; drag it to move it; pull its square handles to change its size
  (it snaps to the columns).
- Each part can be grabbed on its own, directly: **headline, summary line (standfirst), byline, photo, caption**.
  - Drag the part to move it. The text flows around it.
  - **Square side handles**: change its width.
  - **Round corner handles**: make its type bigger or smaller (headline, summary, byline, caption).
  - **Double-click** a headline, summary, byline or caption to change its words for print (the article itself is
    not changed). Enter keeps, Esc cancels.
  - The **Parts** bar on the right selects a part too; **Back to its automatic place** undoes a move.
- **Text for print**: select the text to shorten or change the body for print only.

**Fitting a story or text box to its text**
- A red **+number** at the bottom of a frame means that many words do not fit; a grey **−number** means empty space.
- **Fit frame to text** (right panel, under Copy fit, or **double-click the frame's bottom handle**): the frame
  becomes exactly as tall as its text, nothing cut, no empty space.
- **Always fit**: the frame keeps growing and shrinking with its text (when the text, the headline size or the photo
  changes). Resizing the frame by hand turns it off.
- If the page has no more room below, it says so: make the frame wider, the type smaller, or continue the story on
  another page.
- **Long story, more words than one page holds** (a page takes about 1,000 to 1,500 words): click the story's body
  text, then **Continue on next pages** (under Copy fit, or under Text flow). The words that do not fit flow into the
  empty space of the next pages, frame after frame (then earlier pages, never page 1), until nothing is overset; the
  last frame is made as short as its text. To choose one page yourself: **Text flow → Continue on**. ⌘Z undoes it.
  No "Suite en page …" line is printed yet: add a text box if one is needed.
- **Trim to fit** (next to Continue on next pages): keeps the whole paragraphs that fit and ends the printed text with
  "Lire la suite sur notre site web." It changes only the story's Text for print; the article online is unchanged.
  ⌘Z or "Back to the article's text" undoes it.
- **Body text panel** (the orange columns): Copy fit, **Columns inside** (how many text columns the frame holds),
  **Text flow**, then the body type and the frame. One column cannot be sized alone: the columns share the frame.

**Photos**
- Drag the photo to move it; its handles size it.
- **Move the picture inside its frame**: double-click the photo (or **Move inside frame** in the panel). The frame
  turns blue: drag the picture to choose what shows. **Zoom** − / + enlarges it inside the frame. Esc or **Done**
  to finish. Works for story photos and photo boxes.
- A new photo takes the picture's own shape and gets smaller when the words need room; tall ones are cropped.
- **Fit**: *Fill frame* (cropped) or *Whole photo*. **Crop**: top, centre, bottom.

**Approving a page**
- **Approve page** is refused while the page has an error: words that don't fit, a colour ad on a black & white page,
  or a page more than 25% empty (`EMPTY_MAX` in `public/editor.js`). The message says what to fix.
- A page that gets an error after it was approved loses its approval (a message says so). Approved pages keep their
  warning count in the page list.
- **N to fix** walks through every issue of every page in turn.
- Stories placed by the automatic layout, a template or Add to this page get a frame as tall as their text.
- French spacing is automatic in print: no line break in "21 h", "15 %", "1 500", "M. Tremblay", inside « », or
  before ; : ! ?

**Boxes, ads and more on a page**
- **Fill an empty space with clicks:** click any space marked **+ Click to fill**, then choose on the right: *Write text
  here*, *Add a photo*, an article or an ad. No dragging needed (it still works).
- A **template**'s empty boxes stay on the page until they are filled, also after saving.
- **Text box**: click it and type on the page. A click elsewhere or Esc keeps the words; ⌘Z undoes. Hold and drag moves
  the box. To delete it: Esc, then Delete.
- **Inbox**: click an article or ad to place it on the page shown.
  - A full-page ad needs a page to itself (never page 1). If the page only has weekly features, **Clear this page and
    place the ad** removes them. Articles, other ads and boxes are never removed.
- **Add to this page**: another article, an ad, a **text box**, a **photo box** or an empty box. Several articles and
  ads can share a page.
- Text boxes have columns, a title, a border or shading; photo boxes take a photo from the articles or an upload.
- The **masthead** (paper name and date) and the **page headers** can be selected and changed; the masthead moves and
  resizes.
- **Grid**: columns, gutter and margins per page (or for all pages).
- **Paper styles**: fonts and sizes for body, headline, summary, byline and caption, for the whole paper.
  A story can have its own type (right panel, *This story only*).
- **Templates**: apply a saved page arrangement, or save the current page as a template for the team.

**View only**
- An edition marked as sent shows a **View only** badge: you can look, zoom and export the PDF.
- After **Mark as sent to the printer**, everyone sees **Sent to the printer · locked** until it is reopened.

## Test accounts (local emulator only)

`writer`, `editor`, `sales`, `owner` @test.example, password `journal-test`. They exist only
on the local test database, never on the live site. Live accounts are created by the admin on the Team page.

## Booking an ad (website, app, printed newspaper)
Advertising → **All ads** shows every ad as a card with its picture, newspapers and dates. The boxes on top count the ads running
now, coming up, ending soon and ended; click one to see only those. The same print ad in several newspapers is one card.

Advertising → **Place an ad**. One form, in the order of an article; only what the ticked places need is shown.
1. **Advertiser**: choose from the list, or type a new name (it is added). **Newspapers**, then **Where to publish**:
   **Website and mobile app** (one choice) and **Printed newspaper**.
2. **The ad**: a picture, or **I have code from an ad agency** (shows on the websites only: the app takes pictures only). The Hub picks the place
   closest to its size. For print, a separate good quality file, now or later.
   - **How the ad will look**, on the right (below the ad on a phone), shows it on a website page, in the app and on a printed
     page, with your own picture. The pixels each space needs are written beside it; for print they change with the size.
3. **When**: online from and to; in print the next open edition is filled in, **Change** ticks other or several editions.
   Pictures: one for the website and one for the app, each adjusted to its space (**Whole picture**, or **Fill** with the
   edges cut). With only one picture, the other place uses it, adjusted. Too small a picture, or a GIF of another size, is
   refused. The print file is separate: under 150 dots per inch for its size it is refused (a PDF always passes).
4. Read the summary, then **Book the ad**.

## Selling a premium place in print (front strip, page 3, back page)
1. In **Place an ad**, tick **Printed newspaper** and choose the **Position**: Anywhere, Front page (bottom strip), Page 3 or Back page.
2. The automatic layout puts the ad on that page. In the page editor, page 1 is marked "Front" and the last page "Back".
3. If the ad is taken off its page or moved, the page it was sold on shows "… was sold for this page", and the page
   cannot be approved until it is back.
4. **Print ads** shows where each ad stands for each date: waiting for its edition, not on a page yet, on page N, sent to
   the printer, or the edition was sent without it. It follows the last **saved** pages.
5. Editors can upload or replace the ad's file from the Print ads list; only ad sales and admins book, edit or cancel.

## Importing an article from Word
1. Open the article (Articles → the article, or + New article).
2. Click **Import a Word file** above the text box and choose the .docx file.
3. Check the preview: title, standfirst, number of paragraphs and words. Click **Use this text** (or **Cancel**).
   - The title comes from Word's "Title" style (or the first short line), the standfirst from "Subtitle".
   - Headings in the text become subheadings in print.
   - Pictures are not imported: add them under Photos with their caption and credit.
   - An old .doc file is refused: in Word, File → Save As → Word Document (.docx).

## Seeing what the editors changed (tracked changes)
1. Open the article. Once an editor has changed it, **Show changes (N)** appears above the text.
2. Click it: removed words are struck through in red, added words highlighted in green, in the title, standfirst
   and text. The line on top says since when (the writer's last submission).
3. **Hide changes** goes back to the text box. Writers see the same view when the article comes back or is approved.
