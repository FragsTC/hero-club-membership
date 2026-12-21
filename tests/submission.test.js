const test = require('node:test');
const assert = require('node:assert');
const fn = require('../netlify/functions/submission-created.js');

const SIGNUP = {
  name: 'Pat Example', tier: 'Silver (3 visits/year)', 'home-size': 'up to 2,500 sq ft', price: '$80/month after $108 down payment',
  addons: 'Skylight Cleaning, Sill Detailing', phone: '919 555 0100', email: 'pat@example.com',
  address: '1 Test Lane', city: 'Raleigh', state: 'nc', zip: '27601', notes: 'Gate code 12',
};
const GIFT = {
  plan: 'Silver', 'home-size': 'up to 2,500 sq ft', price: '$1,068 one-time',
  'buyer-name': 'Pat Buyer', 'buyer-phone': '(919) 555-0100', 'buyer-email': 'pat@example.com',
  'recipient-name': 'Sam Parent', 'recipient-contact': '919-555-0199',
  address: '9 Oak Hollow Ct', city: 'Durham', state: 'nc', zip: '27701',
  'deliver-on': '2026-12-25', 'gift-message': 'Merry Christmas, Mom!', notes: 'Call me first',
};
const TUESDAY = new Date('2026-12-08T15:00:00Z');   // Tuesday morning in North Carolina

test('a signup request becomes a Hero Hub item', () => {
  const it = fn.buildLeadItem(SIGNUP, TUESDAY);
  assert.strictEqual(it.title, 'Hero Club: Silver, Pat Example');
  assert.strictEqual(it.contact, 'Pat Example, 919 555 0100, pat@example.com');
  assert.strictEqual(it.due, '2026-12-09');
  const lines = it.details.split('\n');
  assert.match(lines[0], /^HERO CLUB SIGNUP REQUEST\./);
  for (const want of ['Plan: Silver (3 visits/year)', 'Home size: up to 2,500 sq ft', 'Price: $80/month after $108 down payment',
    'Add-ons: Skylight Cleaning, Sill Detailing', 'Home: 1 Test Lane, Raleigh, NC 27601', 'Customer notes: Gate code 12']) {
    assert.ok(lines.includes(want), 'missing line: ' + want + '\n' + it.details);
  }
});

test('a signup with gaps still makes a usable item', () => {
  const it = fn.buildLeadItem({ name: '', tier: 'Bronze (2 visits/year)', phone: '919 555 0100' }, TUESDAY);
  assert.strictEqual(it.title, 'Hero Club: Bronze, name not given');
  assert.strictEqual(it.contact, '919 555 0100');
  assert.ok(it.details.includes('Add-ons: None'));
  assert.ok(!it.details.includes('Customer notes'));
  assert.strictEqual(fn.buildLeadItem({}, TUESDAY).title, 'Hero Club request');
});

test('a gift order becomes a Hero Hub item with the surprise warning first', () => {
  const it = fn.buildGiftItem(GIFT, TUESDAY);
  assert.strictEqual(it.title, 'Gift: Silver for Sam Parent (from Pat Buyer)');
  assert.strictEqual(it.contact, 'Pat Buyer, (919) 555-0100, pat@example.com');
  assert.strictEqual(it.due, '2026-12-09');
  const lines = it.details.split('\n');
  assert.strictEqual(lines[0], 'GIFT ORDER. Do not contact the recipient before 2026-12-25.');
  for (const want of ['Next: confirm we can service the home, then send the buyer an invoice for $1,068 one-time.',
    'For: Sam Parent (919-555-0199)', 'Their home: 9 Oak Hollow Ct, Durham, NC 27701', 'Plan: Silver, home up to 2,500 sq ft',
    'Deliver on: 2026-12-25', 'Gift message: Merry Christmas, Mom!', 'Buyer notes: Call me first']) {
    assert.ok(lines.includes(want), 'missing line: ' + want + '\n' + it.details);
  }
});

test('an order for the buyer\'s own home is not treated as a gift', () => {
  const it = fn.buildGiftItem({ ...GIFT, 'order-for': 'For me', 'recipient-name': 'Pat Buyer', 'recipient-contact': '', 'gift-message': '' }, TUESDAY);
  assert.strictEqual(it.title, 'Holiday plan: Silver for Pat Buyer (own home)');
  assert.strictEqual(it.contact, 'Pat Buyer, (919) 555-0100, pat@example.com');
  const lines = it.details.split('\n');
  assert.match(lines[0], /OWN HOME\. Not a gift/);
  assert.ok(lines.includes('Home: 9 Oak Hollow Ct, Durham, NC 27701'));
  assert.ok(lines.includes('Start on or after: 2026-12-25'));
  assert.ok(!it.details.includes('Do not contact the recipient'));
});

test('a gift order with gaps warns about the missing date', () => {
  const it = fn.buildGiftItem({ ...GIFT, 'deliver-on': 'soon', 'gift-message': '', notes: '', 'recipient-contact': '' }, TUESDAY);
  assert.strictEqual(it.details.split('\n')[0], 'GIFT ORDER. Delivery date not given: ask the buyer before contacting the recipient.');
  assert.ok(it.details.includes('For: Sam Parent'));
  assert.ok(!it.details.includes('Gift message'));
  assert.strictEqual(fn.buildGiftItem({}, TUESDAY).title, 'Hero Club gift order');
});

test('long text is cut to what the Hub accepts', () => {
  const it = fn.buildGiftItem({ ...GIFT, 'gift-message': 'x'.repeat(9000), 'recipient-name': 'y'.repeat(900), 'buyer-name': 'z'.repeat(900) }, TUESDAY);
  assert.ok(it.title.length <= 200);
  assert.ok(it.contact.length <= 300);
  assert.ok(it.details.length <= 4000);
});

test('the due date is the next working day in North Carolina', () => {
  assert.strictEqual(fn.nextBusinessDay(new Date('2026-12-08T15:00:00Z')), '2026-12-09');  // Tue -> Wed
  assert.strictEqual(fn.nextBusinessDay(new Date('2026-12-11T20:00:00Z')), '2026-12-14');  // Fri -> Mon
  assert.strictEqual(fn.nextBusinessDay(new Date('2026-12-12T20:00:00Z')), '2026-12-14');  // Sat -> Mon
  assert.strictEqual(fn.nextBusinessDay(new Date('2026-12-13T20:00:00Z')), '2026-12-14');  // Sun -> Mon
  assert.strictEqual(fn.nextBusinessDay(new Date('2026-12-09T03:30:00Z')), '2026-12-09');  // still Tue evening in NC -> Wed
});

function withEnv(key, run) {
  const old = { key: process.env.HERO_HUB_INTAKE_KEY, fetch: global.fetch, err: console.error, log: console.log };
  if (key === null) delete process.env.HERO_HUB_INTAKE_KEY; else process.env.HERO_HUB_INTAKE_KEY = key;
  console.error = () => {}; console.log = () => {};
  return Promise.resolve(run()).finally(() => {
    if (old.key === undefined) delete process.env.HERO_HUB_INTAKE_KEY; else process.env.HERO_HUB_INTAKE_KEY = old.key;
    global.fetch = old.fetch; console.error = old.err; console.log = old.log;
  });
}
const event = (form, data) => ({ body: JSON.stringify({ payload: { form_name: form, data } }) });

test('the handler posts a signup to the Hero Hub', () => withEnv('k'.repeat(40), async () => {
  const calls = [];
  global.fetch = async (url, opts) => { calls.push({ url, opts }); return { ok: true, status: 200, json: async () => 'abc-123' }; };
  const res = await fn.handler(event('hero-club-lead', SIGNUP));
  assert.deepStrictEqual(res, { statusCode: 200, body: 'ok' });
  assert.strictEqual(calls.length, 2);
  const call = calls.find((c) => c.url.endsWith('/hero_club_intake')), member = calls.find((c) => c.url.endsWith('/hero_club_member_request'));
  assert.strictEqual(call.url, 'https://nppnaqupnfxxfbnihcoy.supabase.co/rest/v1/rpc/hero_club_intake');
  assert.deepStrictEqual(JSON.parse(member.opts.body), { p_key: 'k'.repeat(40), p: fn.buildMemberRequest('hero-club-lead', SIGNUP) });
  assert.strictEqual(call.opts.method, 'POST');
  assert.ok(call.opts.headers.apikey.startsWith('sb_publishable_'));
  const body = JSON.parse(call.opts.body);
  assert.strictEqual(body.p_key, 'k'.repeat(40));
  assert.strictEqual(body.p_title, 'Hero Club: Silver, Pat Example');
  assert.ok(body.p_details.startsWith('HERO CLUB SIGNUP REQUEST.'));
  assert.match(body.p_due, /^\d{4}-\d{2}-\d{2}$/);
}));

test('the handler posts a gift order to the Hero Hub', () => withEnv('k'.repeat(40), async () => {
  let body = null;
  global.fetch = async (url, opts) => { if (url.endsWith('/hero_club_intake')) body = JSON.parse(opts.body); return { ok: true, status: 200, json: async () => 'abc-123' }; };
  assert.strictEqual((await fn.handler(event('hero-club-gift', GIFT))).body, 'ok');
  assert.strictEqual(body.p_title, 'Gift: Silver for Sam Parent (from Pat Buyer)');
}));

test('the handler never fails the form, whatever goes wrong', () => withEnv('k'.repeat(40), async () => {
  let called = 0;
  global.fetch = async () => { called += 1; throw new Error('network down'); };
  assert.deepStrictEqual(await fn.handler(event('hero-club-lead', SIGNUP)), { statusCode: 200, body: 'hub unreachable' });
  global.fetch = async () => { called += 1; return { ok: false, status: 400, json: async () => ({ message: 'Not allowed.' }) }; };
  assert.deepStrictEqual(await fn.handler(event('hero-club-gift', GIFT)), { statusCode: 200, body: 'hub error' });
  assert.deepStrictEqual(await fn.handler(event('some-other-form', {})), { statusCode: 200, body: 'ignored' });
  assert.deepStrictEqual(await fn.handler({ body: 'not json' }), { statusCode: 200, body: 'ignored' });
  assert.strictEqual(called, 4);   // two submissions, two calls each
  // The member list being down does not change the answer: the board item is what counts.
  global.fetch = async (url) => { if (url.endsWith('/hero_club_member_request')) throw new Error('down'); return { ok: true, status: 200, json: async () => 'abc-123' }; };
  assert.deepStrictEqual(await fn.handler(event('hero-club-lead', SIGNUP)), { statusCode: 200, body: 'ok' });
}));

test('without the key the handler does nothing and says so', () => withEnv(null, async () => {
  let called = 0; global.fetch = async () => { called += 1; };
  assert.deepStrictEqual(await fn.handler(event('hero-club-lead', SIGNUP)), { statusCode: 200, body: 'no key' });
  assert.strictEqual(called, 0);
}));

test('a signup from a personal quote page says so', () => {
  const it = fn.buildLeadItem({ ...SIGNUP, tier: 'Gold (4 visits/year)', quote: 'k7x2q9mnpr' }, TUESDAY);
  assert.strictEqual(it.title, 'Hero Club: Gold, Pat Example (personal quote)');
  const lines = it.details.split('\n');
  assert.match(lines[0], /^HERO CLUB SIGNUP FROM A PERSONAL QUOTE PAGE\./);
  assert.ok(lines.includes('Personal quote: K7X2Q9MNPR (Hero HQ > Hero Club > Sent Pages)'));
  assert.strictEqual(fn.buildLeadItem({ ...SIGNUP, quote: 'bad code!' }, TUESDAY).title, 'Hero Club: Silver, Pat Example');
});

test('a signup becomes a request for the member list', () => {
  const r = fn.buildMemberRequest('hero-club-lead', Object.assign({ 'size-choice': 's', quote: 'abcdefgh23' }, SIGNUP));
  assert.deepStrictEqual(r, {
    address: '1 Test Lane', city: 'Raleigh', state: 'NC', zip: '27601', size: 's', price: '$80/month after $108 down payment',
    form: 'lead', plan: 'Silver', name: 'Pat Example', phone: '919 555 0100', email: 'pat@example.com', quote: 'ABCDEFGH23',
    note: 'Add-ons: Skylight Cleaning, Sill Detailing / Gate code 12',
  });
  // No size radio sent: the size comes from the home-size words.
  assert.strictEqual(fn.buildMemberRequest('hero-club-lead', SIGNUP).size, 's');
  assert.strictEqual(fn.buildMemberRequest('hero-club-lead', { 'home-size': '2,501 to 3,500 sq ft' }).size, 'm');
  assert.strictEqual(fn.buildMemberRequest('hero-club-lead', { 'home-size': 'over 3,500 sq ft' }).size, 'l');
});

test('a gift order names the recipient as the member and holds until the gift day', () => {
  const r = fn.buildMemberRequest('hero-club-gift', GIFT);
  assert.strictEqual(r.form, 'gift'); assert.strictEqual(r.own_home, false);
  assert.strictEqual(r.name, 'Sam Parent'); assert.strictEqual(r.phone, '919-555-0199'); assert.strictEqual(r.email, '');
  assert.strictEqual(r.gift_from, 'Pat Buyer'); assert.strictEqual(r.gift_contact, '(919) 555-0100, pat@example.com');
  assert.strictEqual(r.hold_until, '2026-12-25'); assert.strictEqual(r.plan, 'Silver'); assert.strictEqual(r.size, 's');
  assert.strictEqual(r.note, 'Card message: Merry Christmas, Mom! / Call me first');
  assert.strictEqual(fn.buildMemberRequest('hero-club-gift', Object.assign({}, GIFT, { 'recipient-contact': 'sam@example.com' })).email, 'sam@example.com');
});

test('an order for the buyer\'s own home is the buyer, with no hold', () => {
  const r = fn.buildMemberRequest('hero-club-gift', Object.assign({}, GIFT, { 'order-for': 'For me', 'recipient-name': 'Pat Buyer' }));
  assert.strictEqual(r.own_home, true); assert.strictEqual(r.name, 'Pat Buyer');
  assert.strictEqual(r.phone, '(919) 555-0100'); assert.strictEqual(r.email, 'pat@example.com');
  assert.strictEqual(r.gift_from, ''); assert.strictEqual(r.hold_until, ''); assert.strictEqual(r.note, 'Call me first');
});
