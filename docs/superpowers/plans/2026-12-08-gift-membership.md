# Hero Club Gift Membership Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A past customer can order a prepaid Hero Club year as a gift from an email, and the office has what it needs to invoice, deliver and activate it.

**Architecture:** One new static page takes the order and posts a second Netlify form; the existing function copies it to the monday.com board with three new columns. A second static page lets the office make a certificate. Emails come from the existing template generator. Payment is a ServiceMinder invoice, outside this code.

**Tech Stack:** Plain HTML/CSS/JS with no build step, Netlify Forms and one function, `node:test`, Playwright, the email kit's Python generator.

**Spec:** `docs/superpowers/specs/2026-12-08-gift-membership-design.md`

## Global Constraints

- Gift price = down payment + 12 monthly charges from `TIERS`: $718, $948, $1,068, $1,428, $1,668, $2,268. No other dollar figure appears on the gift pages or in the gift emails and documents.
- Gift memberships are non-refundable, never expire, and can be transferred to another home Window Hero services. This wording appears beside the order button with a required tick box.
- Order-by date for a certificate before Christmas: December 22, 2026. Office days: December 21, 22, 23.
- The existing signup page and an ordinary signup's path to monday.com must not change.
- Design follows `DESIGN.md`: brave-navy, perfect-day-yellow, Barlow and Noto Sans from `public/fonts/`.
- Anything typed by a visitor reaches the page only through `textContent` or form values.
- Every email shortcode must be on the list in `email-templates/SHORTCODES.md`.
- Gift page address: `https://heroclub-membership.netlify.app/gift.html`. Phone shown: 919-746-4485.

## Review Focus

- A buyer picks "over 3,500 sq ft": no price is shown, the order still goes through, and the office is told to quote.
- A buyer leaves the tick box unticked or a required field empty: the order is not sent and the first problem is shown.
- The order cannot be sent (offline or server error): the buyer is told, keeps what they typed, and is given the phone number.
- A gift message or name containing markup or very long text: shown as text, never run, and does not break the certificate layout.
- An ordinary signup submitted after this change: reaches monday.com exactly as before, with no gift columns.

---

### Task 1: Order handling
**Files:** Modify `netlify/functions/submission-created.js`. Create `tests/submission.test.js`.
**Interfaces:** Produces `buildGiftColumnValues(d)` and `giftItemName(d)`, exported beside `buildColumnValues`. Form name `hero-club-gift`; fields `plan`, `home-size`, `price`, `buyer-name`, `buyer-phone`, `buyer-email`, `recipient-name`, `recipient-contact`, `address`, `city`, `state`, `zip`, `deliver-on` (YYYY-MM-DD), `gift-message`, `notes`.
- [ ] Add columns `Type`, `Gift recipient` (text) and `Deliver on` (date) to board `18440849405` with the monday.com connector; record the ids.
- [ ] Write tests: a full gift order maps plan to `Gift: Silver`, the address columns to the recipient's home, phone and email to the buyer's, `Type` to `Gift`, `Deliver on` to `{date: '2026-12-25'}`, and the message and notes to the notes column; a bad date is left out; `giftItemName` is `Pat Buyer (gift for Sam Parent)`; `buildColumnValues` output for an ordinary signup is unchanged and has no gift keys. Run: fail.
- [ ] Implement; route on `payload.form_name`. Run: pass. Commit.

### Task 2: Gift page
**Files:** Create `public/gift.html`, `public/gift-cert.js`, `public/gift-cert.css`, `public/icons/window-hero-logo-white.png`, `tests/serve.js`, `tests/gift.e2e.js`.
**Interfaces:** Produces `HeroGift.render(el, {to, from, plan, message, kind})` in `gift-cert.js`, where `kind` is `'announcement'` or `'certificate'`; consumed by Task 3.
- [ ] Write the Playwright test for each Review Focus line plus: prices shown per size match the six figures; the POST carries every field in Task 1's list; the confirmation shows an announcement with the typed names. Run: fail.
- [ ] Build the page. Run: pass. Extend `scripts/check-agreement.js` so every dollar figure in `public/gift*.html` must be a plan total. Commit.

### Task 3: Certificate maker
**Files:** Create `public/gift-certificate.html`; extend `tests/gift.e2e.js`.
- [ ] Test: typing names, plan and message updates the certificate; markup in a name shows as text; the page has `noindex`. Run: fail. Build. Run: pass. Commit.

### Task 4: Emails
**Files:** Modify `email-templates/build_emails.py`, `index.html`, `HERO-CLUB-EMAILS.md`, `HANDOFF.md`.
- [ ] Add `hero-club-gift-campaign-1/2/3`, `hero-club-gift-order-confirmed` and `hero-club-gift-welcome-bronze/silver/gold`. Build; check every shortcode against `SHORTCODES.md`; check no dollar figure other than a plan total. Rebuild the preview page. Commit.

### Task 5: Documents and release
**Files:** Create `docs/gift/gift-terms.md`, `docs/gift/office-steps.md`; modify `scripts/make-word-copies.sh`, `README.md`.
- [ ] Write them; remake Word copies; run every test and check. Commit, push, deploy the branch to Netlify, republish the previews.
