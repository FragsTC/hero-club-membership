// Draws the Hero Club gift card into an element.
//
//   HeroGift.render(el, { to, from, plan, message, kind, theme, size })
//
// kind is 'announcement' (shown to the buyer the moment they order) or
// 'certificate' (made by the office once the gift is paid for). Everything
// typed by a person is set as text, never as markup. theme 'holiday' adds
// the string of lights, pine sprig, gold frame and script sign-off. size
// 'wide' lays it out as a standard 8.5 x 3.5 inch landscape certificate,
// 'tall' as a 4 x 6 inch portrait one that reads well on a phone.
(function (root) {
  var PLANS = {
    bronze: { name: 'Bronze', perks: ['First-in-line scheduling', '5% off add-ons'], items: [[2, 'Gutter cleanings'], [1, 'Exterior window cleaning'], [1, 'House washing']], includes: '2 gutter cleanings, an exterior window cleaning and a house washing' },
    silver: { name: 'Silver', perks: ['Free gutter inspection', 'Free screen detailing', '$100 gift certificate to give a friend or family member', 'First-in-line scheduling', '10% off add-ons'], items: [[3, 'Gutter cleanings'], [2, 'Exterior window cleanings'], [1, 'Interior window cleaning'], [1, 'House washing']], includes: '3 gutter cleanings, 2 exterior window cleanings, an interior window cleaning and a house washing' },
    gold: { name: 'Gold', perks: ['Free gutter inspection', 'Free screen detailing', '$100 gift certificate to give a friend or family member', 'First-in-line scheduling', '15% off add-ons'], items: [[4, 'Gutter cleanings'], [4, 'Exterior window cleanings'], [2, 'Interior window cleanings'], [2, 'House washings']], includes: '4 gutter cleanings, 4 exterior window cleanings, 2 interior window cleanings and 2 house washings' }
  };
  var PHONE = '919-746-4485';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // Pages that are not served from the site root (the gift link, /g/<code>) set HERO_GIFT_ROOT = '/'.
  function base() { return window.HERO_GIFT_ROOT || ''; }
  function pic(src, cls, w, h) {
    var i = el('img', cls); i.src = base() + src; i.alt = ''; i.width = w; i.height = h; return i;
  }
  function tidy(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }

  function render(target, data) {
    var d = data || {}, plan = PLANS[d.plan] || null, isCert = d.kind === 'certificate', holiday = d.theme === 'holiday', wide = d.size === 'wide', tall = d.size === 'tall', fixed = wide || tall;
    target.textContent = '';
    var card = el('div', 'gift-card' + (holiday ? ' gc-holiday' : '') + (wide ? ' gc-wide' : '') + (tall ? ' gc-tall' : ''));

    var top = el('div', 'gc-top');
    // Wide and tall use the vector lights, so they stay sharp at print size.
    if (holiday) top.appendChild(pic(fixed ? 'email/gift-holiday-lights.svg' : 'email/gift-holiday-lights.png', 'gc-lights', 600, 52));
    var brand = el('div', 'gc-brand');
    var logo = el('img'); logo.src = base() + 'icons/window-hero-logo-white.png'; logo.alt = 'Window Hero'; logo.width = 190;
    brand.appendChild(logo);
    top.appendChild(brand);
    top.appendChild(el('p', 'gc-kind', isCert ? 'Gift Certificate' : 'A gift is on its way'));
    if (holiday && !fixed) top.appendChild(pic('email/gift-holiday-sprig.png', 'gc-sprig', 180, 39));
    // Wide: the greeting sits in the header, and a ribbon tied in a bow runs across the whole card.
    if (holiday && fixed) { var hi = pic('email/gift-holiday-happy-white.png', 'gc-greet', 380, 75); hi.alt = 'Happy Holidays!'; top.appendChild(hi); }
    card.appendChild(top);
    if (holiday && fixed) card.appendChild(el('div', 'gc-ribbon'));

    // Wide splits the body in two: who it is for on the left, what is in it on the right.
    var body = el('div', 'gc-body'), colA = body, colB = body;
    if (wide) { colA = el('div', 'gc-col gc-col-a'); colB = el('div', 'gc-col gc-col-b'); body.appendChild(colA); body.appendChild(colB); }
    colA.appendChild(el('p', 'gc-lead', 'A year of the'));
    var title = el('p', 'gc-plan');
    title.appendChild(document.createTextNode('Hero Club'));
    if (plan) { title.appendChild(document.createTextNode(' ')); title.appendChild(el('span', null, plan.name)); }
    colA.appendChild(title);

    var who = el('dl', 'gc-who');
    var a = el('div'); a.appendChild(el('dt', null, 'For')); a.appendChild(el('dd', null, tidy(d.to, 80) || '\u00a0')); who.appendChild(a);
    var f = el('div'); f.appendChild(el('dt', null, 'From')); f.appendChild(el('dd', null, tidy(d.from, 80) || '\u00a0')); who.appendChild(f);
    colA.appendChild(who);

    var message = tidy(d.message, 300);
    if (message) colA.appendChild(el('p', 'gc-message', '\u201c' + message + '\u201d'));
    if (plan) {
      colB.appendChild(el('p', 'gc-includes', 'Twelve months of home care, all scheduled for you'));
      var list = el('ul', 'gc-items');
      plan.items.forEach(function (it) { var li = el('li'); li.appendChild(el('span', 'gc-n', String(it[0]))); li.appendChild(el('span', 'gc-l', it[1])); list.appendChild(li); });
      colB.appendChild(list);
      var perks = el('ul', 'gc-perks');
      perks.appendChild(el('li', 'gc-plus', 'Plus'));
      plan.perks.forEach(function (t) { perks.appendChild(el('li', null, t)); });
      colB.appendChild(perks);
    }
    if (holiday && !fixed) { var so = pic('email/gift-holiday-happy.png', 'gc-signoff', 380, 75); so.alt = 'Happy Holidays!'; body.appendChild(so); }
    card.appendChild(body);

    // non-breaking hyphens, so the phone number never splits across two lines
    var NB_PHONE = PHONE.replace(/-/g, '\u2011');
    var foot = el('div', 'gc-foot'), footText = isCert
      ? 'To set up your first visit, call or text Window Hero at ' + NB_PHONE + '. There is no deadline to start.'
      : 'Your official certificate follows by email. Questions? Call or text Window Hero at ' + NB_PHONE + '.';
    if (holiday && fixed) {
      foot.appendChild(pic('email/gift-holiday-sprig.png', 'gc-sprig', 180, 39));
      foot.appendChild(el('span', null, footText));
      foot.appendChild(pic('email/gift-holiday-sprig.png', 'gc-sprig', 180, 39));
    } else foot.textContent = footText;
    card.appendChild(foot);
    target.appendChild(card);
    // Tall has a fixed height, so text that does not fit steps the body down a size, then one more.
    // Measured on the page, and again once the fonts have loaded, since they change how lines wrap.
    if (tall) {
      var fit = function () {
        if (!card.isConnected) return;
        card.classList.remove('gc-dense', 'gc-dense2');
        if (body.scrollHeight > body.clientHeight + 1) card.classList.add('gc-dense');
        if (body.scrollHeight > body.clientHeight + 1) card.classList.add('gc-dense2');
      };
      fit();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    }
  }

  root.HeroGift = { render: render, PLANS: PLANS, PHONE: PHONE };
})(window);
