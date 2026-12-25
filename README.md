# Hero Club membership page

A customer-facing page for choosing a Hero Club tier and sending a request to
Window Hero. Plain HTML, CSS and JavaScript with no build step:
`public/index.html` is the whole app.

Live at https://heroclub-membership.netlify.app (Netlify site
`heroclub-membership`).

## Files

| Path | What it is |
|---|---|
| `public/index.html` | The page: styles, markup and script in one file |
| `public/sw.js` | Offline support. Pages load fresh when online, from cache when not |
| `public/manifest.webmanifest`, `public/icons/` | Home-screen name and icons |
| `public/fonts/` | Barlow and Noto Sans (SIL Open Font License) |
| `public/photos/` | Numbered files are landing tiles (480px squares). `plan-*.jpg` are the plan card photos and `bg-*.jpg` the page backgrounds |
| `netlify/functions/submission-created.js` | Adds each request and gift order to the Hero Hub |
| `netlify.toml` | Tells Netlify to serve `public/` and where the function is |

## Flow

Landing → home size → plan → add-ons → details → request received.

Requests are posted to Netlify Forms (form name `hero-club-lead`). If that
fails or the phone is offline, a dialog offers to send the same details by
email instead.

## Where requests go

Each accepted request goes to three places:

1. **Netlify Forms**, under the `heroclub-membership` project. Signup
   requests are the form `hero-club-lead`; gift orders are `hero-club-gift`.
2. **Email**, if a notification is set up on the form in Netlify. Each form
   needs its own.
3. **The Hero Hub**, as an item in **New leads** on Tim's board. The function
   `submission-created.js` runs on every accepted submission and calls the
   Hub's database function `hero_club_intake`.

The Hero Hub step needs an environment variable on the Netlify project,
`HERO_HUB_INTAKE_KEY`, a secret the Hub checks. Without it the function logs
a message and does nothing; the request is still in Netlify Forms and the
email still goes out. The Hub side is in `docs/hero-hub/`, including how to
change the key.

Requests used to go to a monday.com board. That step was removed on
2026-12-08. Some documents in `docs/agreement/` and `docs/referrals/` still
describe tracking columns on that board (Signed on, Renewal date, Referred
by); those need a home in the Hero Hub.

## Personal quote pages

`/q/<code>` is the signup page showing one customer's own prices. Tim makes
the quote in Hero HQ (Hero Club page, "Send as a Personal Page" under the
plan calculator); it is saved in the Hero Hub database (`hub_hc_quotes`) with
a random 10-character code, and `index.html` loads it with the public RPC
`hero_club_quote_get`. The home size step is skipped, anything Tim filled in
is prefilled, and the request goes to `hero-club-lead` with a `quote` field,
so the board item reads "Hero Club: Silver, Name (personal quote)".
`netlify.toml` serves `/q/*` from `index.html` and keeps it out of search.
**Never put customer details in this repository**: it is public. Links stop
working after 30 days or when turned off in Hero HQ. The database side is in
FragsTC/Hero-HubV2, `docs/migrations/20261217190000_hero_club_quotes.sql`.

## Gift memberships

`public/gift.html` takes an order for a prepaid Hero Club year given as a
gift. `public/gift-certificate.html` is the office's certificate maker (not
linked from anywhere); it makes a 4 x 6 inch portrait certificate (the default, made to be read on a
phone) or an 8.5 x 3.5 inch landscape one, and saves it as a PNG (with
`public/vendor/html-to-image.js`, MIT) or prints it to PDF. Both draw the card with `gift-cert.js` and
`gift-cert.css`. The terms and office steps are in `docs/gift/`; the terms page
customers see, `public/gift-terms.html`, is made from the document with
`python3 scripts/make-gift-terms.py`, so run that after changing the terms. Gift prices
on the page must be each plan's year total; `scripts/check-agreement.js`
checks them.

### Gift links

`/g/<code>` is the gift as the recipient opens it: an envelope addressed to
them, which turns over, opens and presents the portrait certificate (`gift-open.html`,
`gift-open.js`). The gift is saved in the Hero Hub database (`hub_hc_gifts`)
with a random 10-character code and holds only the recipient's name, the
giver's name, the plan and the message. The page loads it with the public RPC
`hero_club_gift_get`, which also records the first time it was opened. A code
that is wrong, turned off or past its date shows "This gift link is not
available" with the office number. Links work as soon as they are made and for
one year after the give date. `netlify.toml` serves `/g/*` from
`gift-open.html` and keeps it out of search. `gift-open.html` on its own
address is a sample with made-up names. The envelope and flap turn in 2D on
purpose: iPhone Safari drops 3D layers mid-turn. Raise the `?v=` on the `gift-*.js` and `gift-cert.css`
links when those files change, so no browser opens a gift with an old copy.
**No customer names in this repository**; gifts are made in the database (`hero_club_gift_create`). The
database side is in FragsTC/Hero-HubV2,
`docs/migrations/20261218190000_hero_club_gifts.sql`. The design is in
`docs/superpowers/specs/2026-12-18-gift-envelope-links-design.md`.

## Membership agreement

Signing and billing happen in ServiceMinder, not on this page. The documents
are in `docs/agreement/`:

| File | What it is |
|---|---|
| `hero-club-membership-agreement.md` | The agreement members sign. A draft until a lawyer has reviewed it |
| `lawyer-review-notes.md` | What to ask the lawyer, and the blanks to fill in |
| `serviceminder-setup.md` | Setting up the services, payment plans and proposals, with a test to run first |
| `office-routine.md` | Renewals, failed payments and cancellations |

Word copies of every document (agreement, referrals and the technician
scripts in `docs/sales/`) are together in `docs/hero-club-documents/`. The
`.md` files are the originals: after changing one, run
`sh scripts/make-word-copies.sh` to remake the Word copies.

The prices in those documents must match `TIERS` in `public/index.html`.
After changing a price, run `node scripts/check-agreement.js`; it fails and
names the figure if a document is out of step.

## Email templates

`email-templates/` holds the ServiceMinder email templates: the general
Window Hero set and fourteen for the Hero Club. `HERO-CLUB-EMAILS.md` there
says when to send each one and what to type in by hand; `HANDOFF.md` covers
the whole kit. Build with `python3 email-templates/build_emails.py`.

## Referrals

Referrals (a member who refers a neighbor gets a credit equal to the
neighbor's first monthly charge) are run by the office and is not part of this
page yet. A new customer tells Window Hero the name and street address of
the member who referred them, and the office matches the address in
ServiceMinder. The terms, messages and office steps are in
`docs/referrals/`.

The one-page handout for members is `docs/hero-club-documents/10-referral-handout.pdf`.
Rebuild it with `node scripts/make-referral-handout.js` (needs Playwright);
it reads the credit amounts from the signup page.

An earlier version with referral links, a banner on this page and a link
maker page was built and then removed. It is in the git history at commit
`847dd6b` if it is wanted later.

## Tests

```
node --test tests/*.test.js
node tests/gift.e2e.js
node scripts/check-agreement.js
```

`gift.e2e.js` opens the gift pages in a browser and needs Playwright.

## Common changes

All of these are near the top of the `<script>` in `public/index.html`.

- **Prices, services, discounts, add-ons:** the `TIERS` object. `price` holds
  `[monthly, down payment]` for each home size. The page and the agreement
  say "down payment"; the door hanger says "deposit" for the same amount. These must match the Hero Club door
  hanger.
- **Home sizes:** `HOME_SIZES`.
- **Landing photos:** add square images to `public/photos/` and list them in `PHOTOS`.
  With the list empty, drawn service icons show instead. Also add new files to
  the `SHELL` list in `sw.js` so they work offline.
- **Fallback email address:** `CONTACT_EMAIL`.

When replacing a photo, give the new file a new name (for example
`plan-gold-v3.jpg`) and update the reference. Phones keep photos they have
already downloaded, so a new file under an old name can go on showing the old
picture.

After changing anything, bump the `CACHE` name in `sw.js` (for example
`hero-club-v43` to `hero-club-v44`) so returning visitors get the new files.

## Deploying

Deploy this repository with the Netlify CLI, or connect it to the
`heroclub-membership` project in Netlify so every push to `main` deploys.
Dragging a folder onto the Deploys tab publishes the page but does not deploy
the monday.com function.

Form detection must stay enabled on the Netlify project, and the form needs an
email notification set up in Netlify for requests to reach an inbox.

## Design

See `DESIGN.md` for the Window Hero brand tokens and the design decisions
behind this page.
