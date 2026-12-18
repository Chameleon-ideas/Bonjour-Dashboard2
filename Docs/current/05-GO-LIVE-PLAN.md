# Go-live plan: from local to live

Written 2026-12-18. Tick items here as they are done. "Ask twice" = production step: explain, then two yeses.

Where things live (decided 2026-12-18):
- Hub database and files: Firebase on the Google Cloud project `altomedia-hub` (owners: the Altomedia developer Gmail account
  and the Chameleon developers account). Never the reader app's `alto-media-9ba4f`.
- Articles and ads for readers: each paper's existing WordPress site. The app reads from those sites.
- Hosting: Vercel (project not created yet).

## Phase A: finish the development (Claude, local only, no risk)
- [x] A1. One personal sign-in with roles for the whole Hub, replacing the shared `HUB_PASSWORD`; add the ad sales role.
      Who sees what: writer (own articles), sub-editor and editor (newsroom), chief (newsroom, team, dashboard),
      ad sales (ads, advertisers, dashboard), owner (everything; can take articles offline). Built 2026-12-18; table in README.
      Also built: everyone changes their own password at `/account`.
- [x] A2. One-time setup command that creates the first chief editor's account: `scripts/create-first-chief.mjs`.
- [x] A3. Sub-editor, editor, chief editor and owner flows reviewed (2026-12-18). Fixed: chief could make owners and
      switch the owner off (now newsroom roles only; ad sales and owners are the owner's); password reset for others;
      a changed or reset password signs out old sessions; desk "Waiting for you" list; "Before …" hints; desk sees the
      earlier request on a corrected article.
- [x] A4. Campaign-end reminder: kept at 7 days (`REMIND_DAYS` in `src/server/email.ts`); 14 is a one-line change.
- [x] A5. Final test on the production build (`next start`, local emulator), 2026-12-18: roles 21, writer 20, desk and
      team 34, ad side and public links 21, all passing. Found and fixed: the chief editor's report downloads on the
      dashboard were refused; advertiser settings there are now read-only for roles without the ad pages.

## Phase B: accounts and consoles (Faiz, in the browser, guided)
- [x] B1. the Chameleon developers account added as Owner of `altomedia-hub`.
- [x] B2. Firebase added to `altomedia-hub` (2026-12-18). Google Analytics not linked.
- [x] B3. Firestore `(default)`, Standard, `northamerica-northeast1`, production rules, daily backups kept 7 days
      (checked from the CLI, 2026-12-18). Delete protection: off, to turn on.
- [ ] B4. Billing: Blaze is on (2026-12-18). Budget alert ($25/month) still to set.
- [ ] B5. Storage: same location.
- [ ] B6. Vercel project linked to the GitHub repo, `main` = live. Team account: to decide.

## Phase C: deploy (Claude, ask twice for each)
- [ ] C1. Deploy the Hub's security rules to `altomedia-hub` only (they block all direct access).
- [ ] C2. Create the Hub's server key; put it in Vercel with the bucket name and `HUB_PUBLIC_URL`. Never in git.
- [ ] C3. Merge `feature/newsroom` into `main`: Vercel builds and the Hub is online. Rollback possible.
- [ ] C4. Run the setup command with `--role owner`: the first account is the owner, who adds the chief editor and
      ad sales; the chief editor adds the newsroom.
- [ ] C5. Check on the live Hub: sign in, write, submit, send back, approve (no website connected yet).

## Phase D: connect to readers (later, one at a time, ask twice each)
- [ ] D1. Each paper's WordPress: Author account + Application Password (client's admin). Approving then publishes.
- [ ] D2. Ad plugin `alto-hub-ads.php` on each site.
- [ ] D3. Real email sending (cannot be undone once sent).
- [ ] D4. App privacy policy updated before app ad views are counted.

## Phase E: features not built yet
Print issue planning and the printer PDF, owner's "ready to print", Word file import, audio sponsor booking,
app side of targeted ads and the sponsor line, remaining dashboard pages (need the client's access, doc 03).
