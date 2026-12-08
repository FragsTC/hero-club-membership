# Gift memberships: office steps

How the office handles a Hero Club gift order, from the gift page to the
first visit. The rules customers see are in `gift-terms.md`.

Office days before Christmas 2026: December 21, 22 and 23. The gift page
promises a certificate before Christmas for orders placed by December 22
**and paid by December 23**.

**December 23, before closing:** open every gift item in the Hub, check
ServiceMinder for paid gift invoices, and send every certificate that is
owed. Anything paid after that waits until the office reopens; the buyer
already has a printable announcement from the gift page.

**Holiday offer.** Gifts ordered by December 31, 2026 are 10% off the
regular year price. The order in the Hub already shows the discounted price
and the regular one, for example `$1,116 one-time (10% holiday offer,
regularly $1,240)`. Invoice the discounted price. For a quoted home, take
10% off your quote. From January 1 the gift page charges the regular price
by itself.

## 1. An order arrives

A gift order appears in the Hero Hub, on Tim's board, in **New leads**:

- **Title:** `Gift: Silver for Sam Parent (from Pat Buyer)`
- **Customer / contact:** the buyer's name, phone and email
- **Next step:** the whole order. The first line is the delivery date and a
  warning not to contact the recipient before it.
- **Due date:** the next working day
- **Source:** Hero Club site

Every order is also kept in the Netlify forms inbox for the
`heroclub-membership` project, under the form `hero-club-gift`. Check it if
an order seems to be missing.

**Do not contact the recipient yet.** The buyer is the only person you talk
to until the delivery date.

## 2. Check the home, then invoice the buyer

1. Look at the recipient's address. Is it somewhere you service, and a home
   you can do? If not, call the buyer before anything else. Offer to move
   the gift to another home, or cancel the order. Nothing has been paid.
2. For a home over 3,500 sq ft, call the buyer with a price first.
3. In ServiceMinder, create the buyer as a contact if they are not one. Send
   them an invoice for the gift price shown on the order, for a service named
   `Hero Club Gift` with the plan in the description. Put the recipient's
   name and address in the invoice notes.
4. On the invoice or in the email with it, include: "Gift memberships are
   non-refundable."
5. Move the Hub item to **Waiting** and set **Ball is with** to Customer.

How ServiceMinder best handles someone paying for work at another address
has not been confirmed. The simple way, above, is two contacts: the buyer,
who is invoiced, and later the recipient, whose visits are scheduled at no
charge. If ServiceMinder lets one contact have a separate billing name, that
also works.

## 3. When the invoice is paid

1. Open the certificate maker:
   `https://heroclub-membership.netlify.app/gift-certificate.html`
2. Type the recipient's name, the buyer's name, the plan and the gift
   message from the order. Choose **Print or save as PDF** and save the file.
3. Email the buyer using the template `hero-club-gift-order-confirmed`, with
   the certificate attached. Fill in the plan, the recipient's name and the
   delivery date.
4. On the Hub item, set the **Due date** to the delivery date and note
   "paid, certificate sent" in **Next step**. Move it to **Needs a date**.

Orders that arrive after December 23 are invoiced when the office reopens.
The buyer already has a printable announcement from the gift page.

## 4. On or after the delivery date

1. Create the recipient as a contact in ServiceMinder, at the gift address.
2. Send them the welcome email for their plan: `hero-club-gift-welcome-bronze`,
   `-silver` or `-gold`. Fill in the giver's name.
3. Call them. Confirm they are happy to accept, confirm the size of the
   home, and book the first visit. Their 12 months start today: note the
   date on the Hub item.
4. Schedule the year's visits on the recipient's contact at no charge.

If the home is in a different size band from the one bought:

- **Larger:** call the buyer, not the recipient. The buyer pays the
  difference before the first visit. If they would rather not, offer the
  plan their payment does cover at the larger size, with any amount left
  over as a credit toward extras, or offer to move the gift to another
  home.
- **Smaller:** the difference is a credit toward extra services at that
  home. Note it on the recipient's contact.

If the recipient does not want it or cannot be reached: tell the buyer. The
gift can be moved to another home, including the buyer's own. It is not
refunded, and there is no deadline to start it.

If the buyer gave no phone or email for the recipient, ask the buyer for one
on the delivery date, or post the welcome letter to the gift address.

If the delivery date arrives and the invoice is still unpaid: do not contact
the recipient. Remind the buyer once. An unpaid order is not a gift yet.

## 5. During the year

- Visits are at no charge. Extras the recipient asks for are invoiced to the
  recipient at the member discount.
- The reminder and visit-complete emails for members can be used as they
  are.

## 6. Forty-five days before the year ends

1. Email or call the recipient: their gift year ends on [date]; would they
   like to continue as a regular Hero Club member?
2. Tell the buyer the gift is ending and that they can give it again.
3. Nobody is charged unless they say yes. A recipient who continues signs
   the normal membership agreement.

Put the end date on the Hub item's **Due date** when the year starts, less
45 days, so this is not missed.

## Refund requests

Gift memberships are non-refundable, and the buyer ticked a box saying so
before ordering. Offer to move the gift to another home, or to hold it until
they are ready: there is no deadline to start it.

The terms name one case where money is returned: Window Hero is unable to
provide the service at all. That should not arise, because the home is
checked before the invoice is sent. If it does, it is Tim's decision, not a
routine refund.
