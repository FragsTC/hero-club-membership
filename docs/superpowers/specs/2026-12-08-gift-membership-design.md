# Hero Club gift memberships: design

Date: 2026-12-08

## Intent

Window Hero wants more Hero Club members before the end of December and
wants to do it without discounting. A membership bought as a gift does that:
a past customer buys a year of home care for someone else's home, typically
a parent's. It is also a gift that can be bought on December 23 and
delivered by email, which is what the Christmas email campaign will push.

## Goals

- A buyer can order a gift membership from an email in a few minutes.
- The office has everything it needs from that one order: who is buying, who
  it is for, which home, which plan, and when to deliver it.
- The buyer receives a certificate they can print or forward.
- The first email goes out by Saturday December 12, 2026.

## Non-goals

- No card payment on the website. Payment is a ServiceMinder invoice.
- No change to the existing signup page or its flow.
- No automatic renewal of a gift.
- Not a discount. A gift costs the same as a year of that plan.

## Anti-goals

- The recipient must never be contacted before the delivery date the buyer
  chose. Spoiling the surprise would be worse than losing the sale.
- The recipient must never be billed for the gift, and never find
  themselves in an auto-renewing agreement they did not sign.
- A buyer must never lose money because the recipient did not use the gift.

## Constraints

- Today is December 8. Three campaign emails fit before Christmas.
- The site is plain HTML with no build step, served by Netlify from
  `public/`. Forms post to Netlify Forms; `netlify/functions/submission-created.js`
  copies each submission to the Hero Club Requests board on monday.com.
- Billing and scheduling are in ServiceMinder. The membership proposal and
  payment-plan setup described in `docs/agreement/` may not be finished; the
  gift must not depend on it. A gift needs only an ordinary invoice.
- The live site is deployed from the working branch, not from `main`.
- Emails are ServiceMinder templates built by `email-templates/build_emails.py`.
- Nothing here has had legal review. Federal and North Carolina rules on
  gift certificates (expiry and fees) may apply; the terms avoid any expiry
  or forfeiture for that reason and are flagged for the lawyer.

## Approaches

1. **A gift page on the site (chosen by the owner).** A new page, separate
   from the signup flow, collects the order and sends it to the board. The
   office invoices the buyer in ServiceMinder and emails a certificate once
   paid. Trade-off: a few days of building, and payment is a second step.
2. **Email and phone only.** Nothing to build but the emails. Every sale
   needs a back-and-forth to collect the recipient's details.
3. **Pay on the page.** Best for last-minute buyers, but needs card
   processing on the site, which ServiceMinder does not offer and which was
   ruled out when billing was designed.

## Decided by the owner

- The gift is prepaid: the buyer pays the full year once.
- It is pushed by an email campaign before Christmas.
- A gift page on the site, as in approach 1.

## The gift (builder's proposal unless marked)

**Price.** The same as a year of the plan: the down payment plus 12 monthly
charges, read from `TIERS` in `public/index.html`.

| Plan | Home up to 2,500 sq ft | Home 2,501 to 3,500 sq ft |
|---|---|---|
| Bronze | $718 | $948 |
| Silver | $1,068 | $1,428 |
| Gold | $1,668 | $2,268 |

Homes over 3,500 sq ft: the page takes the order and says Window Hero will
call with a price.

**What the recipient gets.** The same services, member discount on extras,
guarantee and scheduling as any member on that plan, for 12 months.

**When the year starts.** On the day the recipient accepts the gift and
confirms their home, not on the day it was bought. This is so a gift opened
in January is not already a month old.

**No renewal.** The gift ends after 12 months. About 45 days before, Window
Hero invites the recipient to continue as a regular member and tells the
buyer they can give it again. Nobody is charged unless they say yes.

**If the home size was guessed wrong.** Window Hero confirms the size with
the recipient. If it is in a different band, Window Hero contacts the buyer,
who pays the difference or is refunded it.

**Refunds.** A full refund to the buyer at any time before the first visit,
including when the recipient declines or cannot be reached. After the first
visit, the buyer is refunded what they paid less the regular one-time price
of the services performed. There is no expiry and no fee.

**Extras.** Add-ons the recipient asks for are billed to the recipient at
the member discount.

**Surprise.** The buyer chooses a delivery date. Window Hero does not
contact the recipient before it. The certificate goes to the buyer, who
prints or forwards it. On or after the delivery date, Window Hero sends the
recipient a welcome email and calls to confirm the home and book the first
visit.

**Authority.** The recipient must own the home or be able to authorize work
on it.

## What gets built

1. **Gift page**, `public/gift.html`, in the site's existing design
   language. One screen: what a gift membership is, the three plans with the
   one-time price for each home size, and a form. Form fields: plan, home
   size, buyer's name, phone and email, recipient's name and home address,
   recipient's phone or email (optional), delivery date (defaults to
   December 25), a short gift message (optional), and a note field. On
   submit it shows what happens next: "We will email your invoice within one
   business day. Your certificate follows as soon as it is paid." Same
   offline email fallback as the signup page is not required.
2. **Order handling.** A second Netlify form, `hero-club-gift`. The existing
   function sends it to the same board with new columns: `Type` (Gift),
   `Gift recipient` and `Deliver on`. Ordinary signups are unaffected.
3. **Certificate maker**, `public/gift-certificate.html`, an office tool not
   linked from anywhere: type the recipient's name, the giver's name, the
   plan and an optional message, and get a designed one-page certificate to
   print or save as a PDF from the browser.
4. **Five email templates**, added to the kit:
   - Campaign 1, send about December 11: give a year of a cared-for home.
   - Campaign 2, send about December 16: for parents and people who are
     hard to buy for.
   - Campaign 3, send December 21 to 23: the last-minute gift that needs no
     shipping.
   - To the buyer, on payment: thank you, certificate attached, what happens
     on the delivery date.
   - To the recipient, on the delivery date: someone gave you a Hero Club
     year; what it includes; we will call to set it up.
5. **Gift terms**, one page, and **office steps**: taking the order from the
   board, invoicing the buyer in ServiceMinder, making and sending the
   certificate, holding the surprise, activating with the recipient,
   scheduling visits at no charge, the 45-day end-of-gift invitation, and
   refunds. With Word copies alongside the other documents.

## Settled after review (builder's calls)

- **Deploying and the board.** The builder deploys the working branch
  `claude/ecstatic-mayer-vjyylt` to the live Netlify site and adds the three
  board columns through the monday.com connector. The owner adds one
  reminder on the board by hand: notify the board owner when `Deliver on`
  arrives.
- **Last-minute orders.** The confirmation screen gives the buyer a
  printable gift announcement straight away ("A year of the Hero Club is on
  its way to you, from ..."), so there is something to hand over on
  Christmas morning even if the invoice is paid later. It says the official
  certificate follows. The page states an order-by date for a certificate
  before Christmas; the date is the owner's to set.
- **One-time prices.** The gift terms refer to "our regular one-time prices"
  without listing them. The office needs the same eight prices that Schedule
  A of the membership agreement is still waiting for.

## Answered by the owner, 2026-12-08

- **Email:** the campaign goes out through ServiceMinder, so all five emails
  are ServiceMinder templates.
- **Office days:** December 21, 22 and 23. The order-by date for a
  certificate before Christmas is therefore Tuesday December 22.
- **Legal review:** the owner is comfortable going public before a lawyer
  has seen the gift rules.
- **No refunds.** Gift memberships are not refundable. This replaces the
  "Refunds" paragraph above and the anti-goal about a buyer losing money.
  To keep that fair and defensible, the builder has added:
  - the office confirms the home is one Window Hero can service **before**
    sending the invoice, so nobody pays for a home that cannot be done;
  - a gift never expires and can be transferred to another home Window Hero
    services, including the buyer's own;
  - if the home is in a smaller size band than was bought, the difference
    becomes a credit toward extra services, not a refund; if larger, the
    buyer pays the difference;
  - "non-refundable" is stated on the gift page beside the order button,
    with a box the buyer must tick, and on the terms.
- The design was approved with that change.

## Left to the builder

- Page layout and copy, certificate design, email wording.
- How the function tells the two forms apart and how it is tested.
- Whether the certificate maker reuses the plan data from the signup page.

## Not confirmed

- How ServiceMinder handles a buyer who pays for work at someone else's
  address (two contacts, or one contact with a separate billing name). The
  office steps will describe both and say which to try first.
- Whether the Hero Club membership setup in ServiceMinder is finished. The
  gift does not need it.
