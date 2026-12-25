// Page test: the gift page takes an order, and the certificate maker makes a certificate.
// Run: node tests/gift.e2e.js
const assert = require('node:assert');
const { chromium } = require('playwright');
const { serve } = require('./serve');

async function open(browser, origin, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 850 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const state = { posts: [], errors: [] };
  page.on('pageerror', (e) => state.errors.push(e.message));
  await page.route('**/*', (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.continue();
    state.posts.push(new URLSearchParams(req.postData()));
    return opts.failPost ? route.abort() : route.fulfill({ status: 200, body: 'ok' });
  });
  await page.goto(origin + '/gift.html');
  return { ctx, page, state };
}

// True when any part of the element is inside the window.
const onScreen = (page, sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
}, sel);

// Resolves when the form is showing step n.
const onStep = (page, n) => page.waitForSelector('#giftForm .card.current[data-step="' + n + '"]');

// Walks the six steps, filling each and pressing Next. With stopAt, it fills
// that step and returns without pressing Next.
async function fill(page, over = {}, stopAt = 6) {
  const v = Object.assign({ size: 's', plan: 'silver', recName: 'Sam Parent', recAddress: '9 Oak Hollow Ct', recCity: 'Durham', recState: 'nc',
    recZip: '27701', recContact: '919-555-0199', buyName: 'Pat Buyer', buyPhone: '(919) 555-0100', buyEmail: 'pat@example.com',
    giftMessage: 'Merry Christmas, Mom!', giftNotes: 'Call me first', agree: true }, over);
  const type = async (ids) => { for (const id of ids) await page.fill('#' + id, v[id]); };
  const steps = [
    async () => { if (v.size) await page.check('input[name="size-choice"][value="' + v.size + '"]', { force: true }); },
    async () => { if (v.plan) await page.check('input[name="plan-choice"][value="' + v.plan + '"]', { force: true }); },
    () => type(['recName', 'recAddress', 'recCity', 'recState', 'recZip', 'recContact']),
    () => type(['buyName', 'buyPhone', 'buyEmail']),
    () => type(['giftMessage', 'giftNotes']),
    async () => { if (v.agree) await page.check('#agree', { force: true }); },
  ];
  for (let n = 1; n <= 6; n++) {
    await onStep(page, n);
    await steps[n - 1]();
    if (n === stopAt || n === 6) return;
    await page.click('#btnNext');
  }
}

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    // Prices follow the home size.
    let { ctx, page, state } = await open(browser, server.origin);
    const prices = async () => (await page.locator('.plan-price').allInnerTexts()).map((t) => t.trim());
    // Until December 31, 2026 the gift is 10% off and the saving is shown.
    const offer = (await page.evaluate(() => { const d = new Date(), p = (n) => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })) <= '2026-12-31';
    const was = async () => (await page.locator('.plan-was').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    await page.check('input[name="size-choice"][value="s"]', { force: true });
    assert.deepStrictEqual(await prices(), offer ? ['$733.50', '$1,116', '$1,917'] : ['$815', '$1,240', '$2,130']);
    if (offer) assert.deepStrictEqual(await was(), ['Regularly $815 · Save $81.50', 'Regularly $1,240 · Save $124', 'Regularly $2,130 · Save $213']);
    await page.check('input[name="size-choice"][value="m"]', { force: true });
    assert.deepStrictEqual(await prices(), offer ? ['$900', '$1,485', '$2,610'] : ['$1,000', '$1,650', '$2,900']);
    if (offer) assert.deepStrictEqual(await was(), ['Regularly $1,000 · Save $100', 'Regularly $1,650 · Save $165', 'Regularly $2,900 · Save $290']);
    assert.strictEqual(await page.locator('#offer').isVisible(), offer, 'the offer banner shows only while the offer runs');
    if (offer) assert.match(await page.locator('#offer').innerText(), /10% off/i);
    await page.check('input[name="size-choice"][value="l"]', { force: true });
    for (const t of await prices()) assert.doesNotMatch(t, /\$/, 'no price is shown for a home over 3,500 sq ft');
    assert.strictEqual(await page.locator('.plan-was:visible').count(), 0, 'and no saving, since there is no price yet');
    assert.match(await page.locator('#sizeNote').innerText(), /call you with a price/i);
    const today = await page.evaluate(() => { const d = new Date(), p = (n) => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); });
    const expectedDate = today <= '2026-12-25' ? '2026-12-25' : today;
    assert.strictEqual(await page.inputValue('#deliverOn'), expectedDate, 'delivery defaults to Christmas Day while it is ahead');
    // The page says how it works up front and numbers each step of the form.
    const how = await page.locator('#how li').allInnerTexts();
    assert.strictEqual(how.length, 3);
    assert.match(how[0], /three minutes/i); assert.doesNotMatch(how[0], /charged/i);
    assert.match(how[1], /invoice/i); assert.match(how[1], /within one business day/i); assert.match(how[1], /certificate/i);
    assert.match(how[2], /have us email it to them on the date you choose/i);
    await page.click('#howNext');
    assert.strictEqual(await page.locator('#howTrack li.on').count(), 1);
    assert.match(await page.locator('#howTrack li.on').innerText(), /invoice/i, 'the next arrow shows the invoice step');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the carousel does not widen the page');
    assert.match(await page.locator('#afterSend').innerText(), /invoice within one business day/i);
    assert.deepStrictEqual((await page.locator('#giftForm .step').allInnerTexts()).map((s) => s.toUpperCase()), [1, 2, 3, 4, 5, 6].map((n) => 'STEP ' + n + ' OF 6'));
    // One step shows at a time, and Back returns to the step before.
    assert.strictEqual(await page.locator('#giftForm .card:visible').count(), 1);
    assert.strictEqual(await page.locator('#btnBack').isVisible(), false, 'no Back on the first step');
    await page.check('input[name="size-choice"][value="s"]', { force: true });
    await page.click('#btnNext'); await onStep(page, 2);
    assert.strictEqual(await page.locator('#giftForm .card:visible').count(), 1);
    assert.strictEqual(await page.locator('#planCard').isVisible(), true);
    await page.click('#btnBack'); await onStep(page, 1);
    assert.strictEqual(await page.locator('input[name="size-choice"][value="s"]').isChecked(), true, 'Back keeps the answer');
    console.log('ok   prices follow the home size');
    await ctx.close();

    // A complete order is posted with every field. Nothing is offered to print: the certificate follows by email.
    ({ ctx, page, state } = await open(browser, server.origin));
    await fill(page);
    await page.click('#btnSend');
    await page.waitForSelector('#done:not([hidden])');
    assert.strictEqual(state.posts.length, 1);
    const p = state.posts[0];
    const offerNow = (await page.evaluate(() => { const d = new Date(), p = (n) => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })) <= '2026-12-31';
    const want = { 'form-name': 'hero-club-gift', plan: 'Silver', 'home-size': 'up to 2,500 sq ft',
      price: offerNow ? '$1,116 one-time (10% holiday offer, regularly $1,240)' : '$1,240 one-time',
      'buyer-name': 'Pat Buyer', 'buyer-phone': '(919) 555-0100', 'buyer-email': 'pat@example.com', 'recipient-name': 'Sam Parent',
      'recipient-contact': '919-555-0199', address: '9 Oak Hollow Ct', city: 'Durham', state: 'NC', zip: '27701',
      'deliver-on': await page.inputValue('#deliverOn'), 'gift-message': 'Merry Christmas, Mom!', notes: 'Call me first' };
    for (const k of Object.keys(want)) assert.strictEqual(p.get(k), want[k], k);
    assert.strictEqual(await page.locator('#giftForm').isHidden(), true);
    assert.strictEqual(await page.locator('#announcement, #btnPrint').count(), 0, 'no announcement to print');
    assert.doesNotMatch(await page.locator('body').innerText(), /nothing is charged|print this announcement/i);
    assert.match(await page.locator('#done').innerText(), /invoice/i);
    assert.match(await page.locator('#done').innerText(), /Your part is done\. We will email your invoice within one business day/);
    assert.strictEqual(await page.locator('#how').isHidden(), true, 'the how-it-works list is replaced by the next steps');
    assert.deepStrictEqual(state.errors, []);
    console.log('ok   a complete order is sent and announced');
    await ctx.close();

    // The non-refundable box must be ticked.
    ({ ctx, page, state } = await open(browser, server.origin));
    await fill(page, { agree: false });
    await page.click('#btnSend');
    await page.waitForSelector('#formError:not([hidden])');
    assert.strictEqual(state.posts.length, 0, 'nothing is sent without the tick');
    assert.match(await page.locator('#formError').innerText(), /non-refundable/i);
    assert.ok(await onScreen(page, '#formError'), 'the message is on screen');
    assert.ok(await onScreen(page, '#agree'), 'and so is the box to tick');
    assert.match(await page.locator('#terms').innerText(), /non-refundable/i);
    console.log('ok   the non-refundable box is required');
    await ctx.close();

    // A missing field stops Next and is pointed out.
    ({ ctx, page, state } = await open(browser, server.origin));
    await fill(page, { recAddress: '' }, 3);
    await page.click('#btnNext');
    await page.waitForSelector('#formError:not([hidden])');
    assert.strictEqual(await page.getAttribute('#recAddress', 'aria-invalid'), 'true');
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'recAddress', 'focus goes to the first problem');
    assert.ok(await onScreen(page, '#formError'), 'the message is on screen');
    assert.ok(await onScreen(page, '#recAddress'), 'and so is the first problem');
    assert.strictEqual(await page.locator('#giftForm .card.current').getAttribute('data-step'), '3', 'it stays on the step');
    await page.fill('#recAddress', '9 Oak Hollow Ct');
    await page.click('#btnNext'); await onStep(page, 4);
    await page.fill('#buyName', 'Pat Buyer'); await page.fill('#buyPhone', '(919) 555-0100'); await page.fill('#buyEmail', 'not-an-email');
    await page.click('#btnNext');
    await page.waitForSelector('#formError:not([hidden])');
    assert.strictEqual(await page.getAttribute('#buyEmail', 'aria-invalid'), 'true');
    await page.fill('#buyEmail', 'pat@example.com');
    await page.press('#buyEmail', 'Enter'); await onStep(page, 5);
    assert.strictEqual(state.posts.length, 0, 'Enter moves on a step and does not send');
    await page.click('#btnNext'); await onStep(page, 6);
    await page.check('#agree', { force: true });
    await page.click('#btnSend');
    await page.waitForSelector('#done:not([hidden])');
    assert.strictEqual(state.posts.length, 1, 'it sends once the problems are fixed');
    console.log('ok   missing details stop the order');
    await ctx.close();

    // No plan or size chosen.
    ({ ctx, page, state } = await open(browser, server.origin));
    await page.click('#btnNext');
    await page.waitForSelector('#formError:not([hidden])');
    assert.ok(await onScreen(page, '#formError'), 'the message is on screen');
    assert.ok(await onScreen(page, '#sizeCard'), 'the home size card is on screen');
    assert.strictEqual(await page.getAttribute('#sizeCard', 'data-invalid'), 'true');
    await page.check('input[name="size-choice"][value="m"]', { force: true });
    await page.click('#btnNext'); await onStep(page, 2);
    await page.click('#btnNext');
    await page.waitForSelector('#formError:not([hidden])');
    assert.strictEqual(await page.getAttribute('#planCard', 'data-invalid'), 'true');
    assert.strictEqual(await page.locator('#giftForm .card.current').getAttribute('data-step'), '2');
    assert.strictEqual(state.posts.length, 0);
    console.log('ok   a plan and home size are required');
    await ctx.close();

    // A delivery date in the past is refused.
    ({ ctx, page, state } = await open(browser, server.origin));
    await fill(page, {}, 5);
    await page.evaluate(() => { document.getElementById('deliverOn').value = '2020-01-01'; });
    await page.click('#btnNext');
    await page.waitForSelector('#formError:not([hidden])');
    assert.strictEqual(state.posts.length, 0);
    assert.strictEqual(await page.getAttribute('#deliverOn', 'aria-invalid'), 'true');
    console.log('ok   a past delivery date is refused');
    await ctx.close();

    // "This one is for me": the buyer orders for their own home.
    ({ ctx, page, state } = await open(browser, server.origin));
    await page.check('input[name="order-for"][value="For me"]', { force: true });
    assert.match(await page.locator('#hSize').innerText(), /How big is your home\?/i);
    await page.check('input[name="size-choice"][value="s"]', { force: true });
    await page.click('#btnNext'); await onStep(page, 2);
    await page.check('input[name="plan-choice"][value="gold"]', { force: true });
    await page.click('#btnNext'); await onStep(page, 3);
    assert.ok(!(await page.isVisible('#recContact')), 'no recipient contact when it is for the buyer');
    await page.fill('#recName', 'Pat Buyer'); await page.fill('#recAddress', '9 Oak Hollow Ct'); await page.fill('#recCity', 'Durham');
    await page.click('#btnNext'); await onStep(page, 4);
    assert.ok(!(await page.isVisible('#buyName')), 'the name is asked once');
    await page.fill('#buyPhone', '(919) 555-0100'); await page.fill('#buyEmail', 'pat@example.com');
    await page.click('#btnNext'); await onStep(page, 5);
    assert.ok(!(await page.isVisible('#giftMessage')), 'no card message');
    await page.click('#btnNext'); await onStep(page, 6);
    assert.match(await page.locator('#terms').innerText(), /This plan is prepaid/);
    assert.doesNotMatch(await page.locator('#terms').innerText(), /A gift is for the home/);
    await page.check('#agree', { force: true });
    await page.click('#btnSend');
    await page.waitForSelector('#done:not([hidden])');
    assert.strictEqual(state.posts.length, 1);
    assert.strictEqual(state.posts[0].get('order-for'), 'For me');
    assert.strictEqual(state.posts[0].get('buyer-name'), 'Pat Buyer');
    assert.strictEqual(state.posts[0].get('recipient-name'), 'Pat Buyer');
    assert.strictEqual(state.posts[0].get('gift-message'), '');
    assert.match(state.posts[0].get('subject'), /their own home/);
    assert.match(await page.locator('#hDone').innerText(), /^Your order is in$/i);
    assert.deepStrictEqual(state.errors, []);
    console.log('ok   this one is for me');
    await ctx.close();

    // The terms a buyer agrees to are on the page and on their own page.
    ({ ctx, page, state } = await open(browser, server.origin));
    const onPage = await page.locator('#terms').innerText();
    for (const need of [/non-refundable/i, /no deadline to start/i, /verify the home[’']s square footage/i, /12 months/i]) assert.match(onPage, need);
    assert.doesNotMatch(await page.locator('body').innerText(), /never expires?/i, 'no unqualified "never expires"');
    assert.strictEqual(await page.getAttribute('#terms a', 'href'), 'gift-terms.html');
    await page.goto(server.origin + '/gift-terms.html');
    const md = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'docs', 'gift', 'gift-terms.md'), 'utf8');
    const flat = (t) => t.replace(/\*\*/g, '').replace(/\s+/g, ' ').toLowerCase();
    const items = await page.locator('main li').allInnerTexts();
    assert.ok(items.length >= 14, 'the terms page lists every term (' + items.length + ')');
    for (const li of items) assert.ok(flat(md).includes(flat(li)), 'docs/gift/gift-terms.md does not have: ' + li.slice(0, 70));
    console.log('ok   the terms are shown and match the document');
    await ctx.close();

    // A home over 3,500 sq ft still orders, with the price to be quoted.
    ({ ctx, page, state } = await open(browser, server.origin));
    await fill(page, { size: 'l', plan: 'gold' });
    await page.click('#btnSend');
    await page.waitForSelector('#done:not([hidden])');
    assert.strictEqual(state.posts[0].get('home-size'), 'over 3,500 sq ft');
    assert.match(state.posts[0].get('price'), /^To be quoted/);
    assert.strictEqual(state.posts[0].get('plan'), 'Gold');
    console.log('ok   a large home orders with the price to be quoted');
    await ctx.close();

    // The order cannot be sent: the buyer is told and keeps what they typed.
    ({ ctx, page, state } = await open(browser, server.origin, { failPost: true }));
    await fill(page);
    await page.click('#btnSend');
    await page.waitForSelector('#formError:not([hidden])');
    assert.match(await page.locator('#formError').innerText(), /919-746-4485/);
    assert.strictEqual(await page.locator('#done').isHidden(), true);
    assert.strictEqual(await page.inputValue('#recName'), 'Sam Parent');
    assert.strictEqual(await page.locator('#btnSend').isDisabled(), false, 'the button works again');
    console.log('ok   a failed send keeps the order and says what to do');
    await ctx.close();

    // Markup and very long text are shown as text and do not break the card.
    ({ ctx, page, state } = await open(browser, server.origin));
    await fill(page, { recName: '<img src=x onerror=alert(1)>', giftMessage: 'W'.repeat(300) });
    await page.click('#btnSend');
    await page.waitForSelector('#done:not([hidden])');
    assert.strictEqual(await page.locator('img[src="x"]').count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scrolling');
    assert.deepStrictEqual(state.errors, []);
    console.log('ok   typed text is never treated as markup');
    await ctx.close();

    // Certificate maker.
    const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 900 }, serviceWorkers: 'block' });
    const cert = await ctx2.newPage();
    const errs = []; cert.on('pageerror', (e) => errs.push(e.message));
    await cert.goto(server.origin + '/gift-certificate.html');
    assert.strictEqual(await cert.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
    await cert.fill('#certTo', 'Sam Parent'); await cert.fill('#certFrom', 'Pat <b>Buyer</b>');
    await cert.selectOption('#certPlan', 'gold'); await cert.fill('#certMessage', 'Enjoy a year of a cared-for home.');
    const text = await cert.locator('#certificate').innerText();
    for (const t of ['Sam Parent', 'Pat <b>Buyer</b>', 'Gold', 'Enjoy a year of a cared-for home.', 'Gift Certificate']) assert.ok(text.toLowerCase().includes(t.toLowerCase()), 'certificate shows ' + t);
    assert.strictEqual(await cert.locator('#certificate b').count(), 0, 'typed markup stays text');
    // Portrait (4 x 6) is the default shape and landscape (8.5 x 3.5) is the other. Nothing spills out of either,
    // and Save as PNG downloads a picture of that shape at 300 dpi, named for the recipient.
    const fits = () => cert.evaluate(() => { const c = document.querySelector('#certificate .gift-card'); return [c, ...c.querySelectorAll('.gc-body, .gc-col')].every((n) => n.scrollHeight <= n.clientHeight + 1 && n.scrollWidth <= n.clientWidth + 1); });
    for (const [shape, ratio, size] of [['tall', 4 / 6, [1200, 1800]], ['wide', 8.5 / 3.5, [2550, 1050]]]) {
      if (shape === 'tall') assert.strictEqual(await cert.locator('#certShape').inputValue(), 'tall', 'portrait is the default');
      else await cert.selectOption('#certShape', shape);
      const box = await cert.locator('#certificate .gift-card').boundingBox();
      assert.ok(Math.abs(box.width / box.height - ratio) < 0.02, shape + ' certificate has the right shape');
      assert.ok(await fits(), shape + ' certificate text fits');
      const [dl] = await Promise.all([cert.waitForEvent('download'), cert.click('#btnPng')]);
      assert.strictEqual(dl.suggestedFilename(), 'hero-club-gift-certificate-sam-parent.png');
      const png = require('node:fs').readFileSync(await dl.path());
      assert.strictEqual(png.subarray(1, 4).toString(), 'PNG');
      assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], size, shape + ' picture is 300 dpi');
      assert.ok(png.length > 100000, 'picture has the artwork in it');
      await cert.waitForSelector('#btnPng:not([disabled])');
    }
    // The longest names and message a person can type still fit the portrait shape.
    await cert.selectOption('#certShape', 'tall');
    await cert.fill('#certTo', 'Christopher Vandenberghe-Williamson and the whole Vandenberghe-Williamson family');
    await cert.fill('#certFrom', 'Grandma and Grandpa Montgomery, with Aunt Josephine and Uncle Bartholomew too');
    await cert.fill('#certMessage', 'W'.repeat(40) + ' ' + 'Wishing you a wonderful year. '.repeat(6));
    assert.ok(await fits(), 'the longest text fits the portrait certificate');
    await cert.waitForSelector('#pngNote:not([hidden])');
    assert.ok(await cert.locator('#btnPng').isEnabled());
    assert.deepStrictEqual(errs, []);
    console.log('ok   certificate maker');
    await ctx2.close();

    // A gift link, /g/<code>: the envelope page asks Hero HQ for that gift and opens it.
    const openGift = async (url, reply) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      const st = { calls: [], errs: [], reply };
      page.on('pageerror', (e) => st.errs.push(e.message));
      await page.route('**/rest/v1/rpc/**', (route) => {
        st.calls.push([new URL(route.request().url()).pathname, route.request().postData()]);
        return st.reply === 'offline' ? route.abort() : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(st.reply) });
      });
      await page.goto(server.origin + url);
      return { ctx, page, st };
    };
    {
      const { ctx, page, st } = await openGift('/g/8t3ptmz2gx', { to: 'Robin <i>Sample</i>', from: 'Casey Sample', plan: 'bronze', message: 'Enjoy!' });
      await page.waitForSelector('#hint.on');
      assert.deepStrictEqual(st.calls, [['/rest/v1/rpc/hero_club_gift_get', '{"p_code":"8T3PTMZ2GX"}']], 'asks once, with the code in capitals');
      assert.strictEqual(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
      assert.strictEqual(await page.locator('#envTo').innerText(), 'Robin <i>Sample</i>', 'the envelope is addressed to the recipient, as text');
      assert.strictEqual(await page.locator('#envFrom').innerText(), 'Casey Sample');
      assert.strictEqual(await page.locator('#envTo i').count(), 0, 'typed markup stays text');
      const cert = (await page.locator('#certificate').innerText()).toLowerCase();
      for (const t of ['robin <i>sample</i>', 'casey sample', 'bronze', 'enjoy!']) assert.ok(cert.includes(t), 'the certificate shows ' + t);
      assert.deepStrictEqual(await page.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src)), [], 'every picture loads from a /g/ address');
      await page.mouse.click(195, 338);
      await page.waitForSelector('#after.on', { timeout: 20000 });
      assert.strictEqual(await page.locator('#giver').innerText(), 'With love from Casey Sample');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btnSave')]);
      assert.strictEqual(dl.suggestedFilename(), 'hero-club-gift-certificate-robin-i-sample-i.png');
      const png = require('node:fs').readFileSync(await dl.path());
      assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 1800], 'the saved picture is the 4 x 6 portrait');
      // The certificate is a 4 x 6 portrait that fits the phone's width, with nothing spilling out.
      const card = await page.locator('#certificate .gift-card').boundingBox();
      assert.ok(Math.abs(card.width / card.height - 4 / 6) < 0.02 && card.x >= 0 && card.x + card.width <= 390 && card.width > 300, 'portrait, and as wide as the phone allows');
      assert.ok(await page.evaluate(() => { const b = document.querySelector('#certificate .gc-body'); return b.scrollHeight <= b.clientHeight + 1; }), 'the text fits');
      assert.deepStrictEqual(st.errs, []);
      await ctx.close();
    }
    {
      // No giver's name: no From on the envelope or the certificate.
      const { ctx, page, st } = await openGift('/g/8T3PTMZ2GX', { to: 'Robin Sample', from: null, plan: 'gold', message: null });
      await page.waitForSelector('#hint.on');
      assert.ok(!(await page.locator('#envFrom').isVisible()), 'no From on the envelope');
      assert.ok(!(await page.locator('#certificate').innerText()).toLowerCase().includes('from'), 'no From on the certificate');
      assert.deepStrictEqual(st.errs, []);
      await ctx.close();
    }
    for (const [url, reply, asked] of [['/g/ZZZZZZZZZZ', null, 1], ['/g/ZZZZZZZZZZ', { to: '', plan: 'silver' }, 1], ['/g/short', null, 0], ['/g/', null, 0]]) {
      const { ctx, page, st } = await openGift(url, reply);
      await page.waitForSelector('#gone', { state: 'visible' });
      assert.strictEqual(await page.locator('#goneTitle').innerText(), 'This gift link is not available', url);
      assert.strictEqual(st.calls.length, asked, url + ' asks Hero HQ ' + asked + ' time(s)');
      assert.ok(!(await page.locator('#env').isVisible()) && !(await page.locator('#btnRetry').isVisible()), 'no envelope and nothing to retry');
      assert.ok((await page.locator('#gone a').getAttribute('href')).startsWith('tel:'), 'a way to reach the office');
      assert.deepStrictEqual(st.errs, []);
      await ctx.close();
    }
    {
      // Hero HQ cannot be reached: say so, and Try again opens the gift once it can.
      const { ctx, page, st } = await openGift('/g/8T3PTMZ2GX', 'offline');
      await page.waitForSelector('#btnRetry', { state: 'visible' });
      assert.strictEqual(await page.locator('#goneTitle').innerText(), 'We could not open your gift just now');
      st.reply = { to: 'Robin Sample', from: 'Casey Sample', plan: 'silver', message: '' };
      await page.click('#btnRetry');
      await page.waitForSelector('#hint.on');
      assert.ok(!(await page.locator('#gone').isVisible()));
      assert.strictEqual(await page.locator('#envTo').innerText(), 'Robin Sample');
      assert.deepStrictEqual(st.errs, []);
      await ctx.close();
    }
    {
      // The page on its own address is the sample, and asks Hero HQ nothing.
      const { ctx, page, st } = await openGift('/gift-open.html', null);
      await page.waitForSelector('#hint.on');
      assert.strictEqual(await page.locator('#envTo').innerText(), 'Jamie Carter');
      assert.strictEqual(st.calls.length, 0);
      assert.deepStrictEqual(st.errs, []);
      await ctx.close();
    }
    console.log('ok   gift link opens the envelope');

    {
      // A browser that used the site before may hold old copies of the certificate files.
      // The gift link must still open with today's.
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await ctx.route('**/rest/v1/rpc/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ to: 'Robin Sample', from: 'Casey Sample', plan: 'silver', message: '' }) }));
      const page = await ctx.newPage();
      await page.goto(server.origin + '/');
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        const html = await (await fetch('/gift-open.html')).text();
        const c = await caches.open((await caches.keys())[0]);
        for (const m of html.matchAll(/(?:src|href)="(\/gift-[^"]+\.(?:js|css)[^"]*)"/g)) {
          for (const u of [m[1], m[1].split('?')[0]]) await c.put(u, new Response('', { headers: { 'Content-Type': u.includes('.css') ? 'text/css' : 'text/javascript' } }));
        }
      });
      await page.waitForFunction(() => navigator.serviceWorker.controller);
      await page.goto(server.origin + '/g/8T3PTMZ2GX');
      await page.waitForSelector('#hint.on');
      assert.strictEqual(await page.locator('#envTo').innerText(), 'Robin Sample');
      assert.strictEqual(await page.locator('#certificate .gc-tall').count(), 1, 'today\'s portrait certificate');
      await ctx.close();
      console.log('ok   gift link ignores old saved files');
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => { console.error('FAILED: ' + err.message); process.exit(1); });
