// Runs each time Netlify accepts a form submission and adds it to the Hero
// Hub: one item in the "New leads" section of Tim's board.
//
// Two forms are handled:
//   hero-club-lead   a membership request from the signup page (index.html)
//   hero-club-gift   a gift membership order from the gift page (gift.html)
//
// Needs one environment variable on the Netlify project:
//   HERO_HUB_INTAKE_KEY   the secret the Hero Hub checks before it adds an item
//
// The Hub side is the database function public.hero_club_intake; see
// docs/hero-hub/ in this repository. The address and publishable key below
// are public values, the same ones the Hero Hub app itself ships with.
//
// If the key is missing or the Hub rejects the item, the request is still
// safe: it stays in Netlify Forms and the email notification still goes out.

const HUB_URL = 'https://nppnaqupnfxxfbnihcoy.supabase.co/rest/v1/rpc/hero_club_intake';
const HUB_PUBLISHABLE_KEY = 'sb_publishable_peAHpAh9Hcb-6A6jwkc9zQ_tgk7gVAL';
const LEAD_FORM = 'hero-club-lead';
const GIFT_FORM = 'hero-club-gift';
const TIMEOUT_MS = 8000;

// The Hub's own limits (hero_club_intake cuts at these too).
const MAX_TITLE = 200, MAX_CONTACT = 300, MAX_DETAILS = 4000;

const clean = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const cut = (v, n) => clean(v).slice(0, n);
const joined = (parts, sep) => parts.filter(Boolean).join(sep);

function homeLine(d) {
  const cityState = joined([cut(d.city, 80), joined([cut(d.state, 2).toUpperCase(), cut(d.zip, 10)], ' ')], ', ');
  return joined([cut(d.address, 150), cityState], ', ');
}

// The next working day in North Carolina, as YYYY-MM-DD. This is the Due
// date on the Hub item: requests are called back, and gift invoices sent,
// within one business day.
function nextBusinessDay(now) {
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(now || new Date());
  const d = new Date(local + 'T12:00:00Z');
  do { d.setUTCDate(d.getUTCDate() + 1); } while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

// A membership request from the signup page.
function buildLeadItem(d, now) {
  const name = cut(d.name, 80);
  const plan = clean(d.tier).split(' (')[0].slice(0, 40);
  const lines = [
    'HERO CLUB SIGNUP REQUEST. Call to confirm the plan and price, then send the membership proposal.',
    'Plan: ' + (cut(d.tier, 60) || 'not chosen'),
    'Home size: ' + (cut(d['home-size'], 60) || 'not given'),
    'Price: ' + (cut(d.price, 80) || 'not given'),
    'Add-ons: ' + (cut(d.addons, 300) || 'None'),
    'Home: ' + (homeLine(d) || 'not given'),
  ];
  const notes = String(d.notes == null ? '' : d.notes).trim().slice(0, 600);
  if (notes) lines.push('Customer notes: ' + notes.replace(/\s*\n\s*/g, ' / '));
  // Sent from a personal quote page (/q/<code>) that Tim made in Hero HQ.
  const quote = /^[A-Z0-9]{10}$/i.test(clean(d.quote)) ? clean(d.quote).toUpperCase() : '';
  if (quote) {
    lines[0] = 'HERO CLUB SIGNUP FROM A PERSONAL QUOTE PAGE. Call to confirm the plan, then send the membership proposal at the quoted price.';
    lines.push('Personal quote: ' + quote + ' (Hero HQ > Hero Club > Sent Pages)');
  }
  return {
    title: ((plan || name ? 'Hero Club: ' + joined([plan, name || 'name not given'], ', ') : 'Hero Club request') + (quote ? ' (personal quote)' : '')).slice(0, MAX_TITLE),
    contact: joined([name, cut(d.phone, 30), cut(d.email, 120)], ', ').slice(0, MAX_CONTACT),
    details: lines.join('\n').slice(0, MAX_DETAILS),
    due: nextBusinessDay(now),
  };
}

// A gift order. The buyer is the person to contact and invoice; the home is
// the recipient's. The recipient must not hear about it before the delivery
// date, so that warning is always the first line.
function buildGiftItem(d, now) {
  const buyer = cut(d['buyer-name'], 70), recipient = cut(d['recipient-name'], 70);
  const plan = cut(d.plan, 40), price = cut(d.price, 80);
  const date = clean(d['deliver-on']);
  const dated = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const contact = cut(d['recipient-contact'], 120);
  const size = cut(d['home-size'], 60);
  // "This one is for me" on the gift page: the buyer's own home, so there is
  // no recipient, no surprise and no certificate.
  if (clean(d['order-for']) === 'For me') {
    const own = [
      'HOLIDAY OFFER ORDER FOR THE BUYER\'S OWN HOME. Not a gift: no certificate and no surprise.',
      'Next: confirm we can service the home, then send the buyer an invoice' + (price ? ' for ' + price : '') + '.',
      'Home: ' + (homeLine(d) || 'not given'),
      'Plan: ' + joined([plan || 'not chosen', size && 'home ' + size], ', '),
    ];
    if (dated) own.push('Start on or after: ' + date);
    const ownNotes = cut(d.notes, 500);
    if (ownNotes) own.push('Buyer notes: ' + ownNotes);
    const who = buyer || recipient;
    return {
      title: ('Holiday plan: ' + (plan || 'plan not chosen') + (who ? ' for ' + who : '') + ' (own home)').slice(0, MAX_TITLE),
      contact: joined([who, cut(d['buyer-phone'], 30), cut(d['buyer-email'], 120)], ', ').slice(0, MAX_CONTACT),
      details: own.join('\n').slice(0, MAX_DETAILS),
      due: nextBusinessDay(now),
    };
  }
  const lines = [
    dated ? 'GIFT ORDER. Do not contact the recipient before ' + date + '.'
          : 'GIFT ORDER. Delivery date not given: ask the buyer before contacting the recipient.',
    'Next: confirm we can service the home, then send the buyer an invoice' + (price ? ' for ' + price : '') + '.',
    'For: ' + (recipient || 'name not given') + (contact ? ' (' + contact + ')' : ''),
    'Their home: ' + (homeLine(d) || 'not given'),
    'Plan: ' + joined([plan || 'not chosen', size && 'home ' + size], ', '),
  ];
  if (dated) lines.push('Deliver on: ' + date);
  const message = cut(d['gift-message'], 300);
  if (message) lines.push('Gift message: ' + message);
  const notes = cut(d.notes, 500);
  if (notes) lines.push('Buyer notes: ' + notes);

  let title = 'Hero Club gift order';
  if (buyer || recipient || plan) {
    title = 'Gift: ' + (plan || 'plan not chosen') + (recipient ? ' for ' + recipient : '') + (buyer ? ' (from ' + buyer + ')' : '');
  }
  return {
    title: title.slice(0, MAX_TITLE),
    contact: joined([buyer, cut(d['buyer-phone'], 30), cut(d['buyer-email'], 120)], ', ').slice(0, MAX_CONTACT),
    details: lines.join('\n').slice(0, MAX_DETAILS),
    due: nextBusinessDay(now),
  };
}

exports.buildLeadItem = buildLeadItem;
exports.buildGiftItem = buildGiftItem;
exports.nextBusinessDay = nextBusinessDay;

exports.handler = async (event) => {
  let payload;
  try {
    payload = JSON.parse(event.body).payload;
  } catch (err) {
    console.error('Could not read the submission:', err.message);
    return { statusCode: 200, body: 'ignored' };
  }
  const form = payload && payload.form_name;
  if (form !== LEAD_FORM && form !== GIFT_FORM) return { statusCode: 200, body: 'ignored' };

  const key = (process.env.HERO_HUB_INTAKE_KEY || '').trim();
  if (!key) {
    console.error('HERO_HUB_INTAKE_KEY is not set, so this ' + form + ' submission was not added to the Hero Hub.');
    return { statusCode: 200, body: 'no key' };
  }

  const d = payload.data || {};
  const item = form === GIFT_FORM ? buildGiftItem(d) : buildLeadItem(d);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(HUB_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: HUB_PUBLISHABLE_KEY },
      body: JSON.stringify({ p_key: key, p_title: item.title, p_contact: item.contact, p_details: item.details, p_due: item.due }),
      signal: ctrl.signal,
    });
    const out = await res.json().catch(() => null);
    if (!res.ok) {
      console.error('The Hero Hub did not accept the ' + form + ' submission:', res.status, JSON.stringify(out && (out.message || out)));
      return { statusCode: 200, body: 'hub error' };
    }
    console.log('Added to the Hero Hub as item', out);
    return { statusCode: 200, body: 'ok' };
  } catch (err) {
    console.error('Could not reach the Hero Hub:', err.message);
    return { statusCode: 200, body: 'hub unreachable' };
  } finally {
    clearTimeout(timer);
  }
};
