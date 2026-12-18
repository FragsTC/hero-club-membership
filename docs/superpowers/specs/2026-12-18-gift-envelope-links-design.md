# Gift envelope links: design

Status: draft, waiting on Tim's approval. Nothing here is built except the demo page.

## Intent

When someone buys a Hero Club membership as a gift, the recipient should get to open it. A private link
shows an envelope addressed to them by name. They tap it, it turns over, the wax seal peels off, the flap
lifts, and the gift certificate slides out and is presented. The certificate tilts toward the pointer.
This is an expensive gift, so the reveal has to feel like one.

## Goals

- One private link per gift that the buyer can forward or show on their phone.
- The envelope shows the recipient's name. The certificate at the end is the same one the office maker makes.
- Works on iPhone, Android and desktop, including with motion reduced.
- The recipient can save the certificate as a picture and call or text to book.

## Not goals

- Sending the link for the buyer. Tim sends it himself.
- Payment, invoicing or square footage checks. Those stay as they are.
- Sound.

## What would make it a failure

- A customer's name, address or message in this public repository or in the page's code.
- A link that someone could edit to make their own certificate.
- An animation that breaks or goes blank on a phone.

## Approaches considered

1. **A private code that looks the gift up in Hero HQ (chosen).** The link is `/g/CODE`. The page asks
   Hero HQ for that gift and gets back only the two names, the plan and the message. This is how the
   personal quote pages at `/q/CODE` already work, so it reuses a proven setup. Nothing about the customer
   is in the link or the repository, and a link cannot be forged.
2. **Put the details in the link itself.** No database change, but the names and message sit in the address
   bar, and anyone could change the plan in the link and get a real-looking certificate. Rejected.
3. **A page per gift saved in this repository.** The repository is public. Rejected.

## How it works

- **Stored in Hero HQ:** a new private table of gifts: code, recipient name, giver name, plan, message,
  give-on date, who made it, when, active or not, and when it was first opened. No address or contact details.
- **Read by the page:** one public lookup by code that returns recipient name, giver name, plan and message,
  and records the first open. Inactive or unknown codes show a plain "this gift link is not available" page
  with the office number.
- **The link:** `heroclub-membership.netlify.app/g/CODE`, a 10-character code like the quote pages. It works
  before the give-on date so the buyer can preview it. It stays live for one year after the give-on date.
- **The page:** the demo page (`public/gift-open.html`), made real. Search engines are told to skip it.
- **Making a gift link, first version:** Tim gives Claude the order (recipient, giver, plan, message, date)
  and Claude creates the link, the same way personal quote links are made today. A "Send a gift" card in
  Hero HQ comes after, as its own piece of work.

## Decided by Tim

- The recipient opens the envelope.
- Built in the page with real motion, not a video and not a 3D engine.
- The certificate tilts toward the pointer.
- The wax seal comes off in one piece. The envelope must read as one simple envelope, corners included.

## Claude's calls, open to change

- No sound. A "watch again" button. A plain fade when the device asks for reduced motion.
- The envelope turn and flap lift are drawn in 2D. iPhone Safari dropped the 3D version.
- One-year life for a link. No address stored.
- The demo's made-up names stay as the fallback when the page is opened with no code.

## Left to the builder

- Table and function names, following the quote pages' naming.
- Tests: the lookup returns only the four fields, a bad code shows the fallback, and the page runs start to
  finish at phone and desktop sizes with no errors.
- Tidying the demo code into its final shape.
