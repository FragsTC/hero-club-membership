// Draws the Hero Club gift card into an element.
//
//   HeroGift.render(el, { to, from, plan, message, kind, theme })
//
// kind is 'announcement' (shown to the buyer the moment they order) or
// 'certificate' (made by the office once the gift is paid for). Everything
// typed by a person is set as text, never as markup. theme 'holiday' adds
// the string of lights, pine sprig, gold frame and script sign-off.
(function (root) {
  var PLANS = {
    bronze: { name: 'Bronze', includes: '2 gutter cleanings, an exterior window cleaning and a house washing' },
    silver: { name: 'Silver', includes: '3 gutter cleanings, 2 exterior window cleanings, an interior window cleaning and a house washing' },
    gold: { name: 'Gold', includes: '4 gutter cleanings, 4 exterior window cleanings, 2 interior window cleanings and 2 house washings' }
  };
  var PHONE = '919-746-4485';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function pic(src, cls, w, h) {
    var i = el('img', cls); i.src = src; i.alt = ''; i.width = w; i.height = h; return i;
  }
  function tidy(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }

  function render(target, data) {
    var d = data || {}, plan = PLANS[d.plan] || null, isCert = d.kind === 'certificate', holiday = d.theme === 'holiday';
    target.textContent = '';
    var card = el('div', holiday ? 'gift-card gc-holiday' : 'gift-card');

    var top = el('div', 'gc-top');
    if (holiday) top.appendChild(pic('email/gift-holiday-lights.png', 'gc-lights', 600, 52));
    var logo = el('img'); logo.src = 'icons/window-hero-logo-white.png'; logo.alt = 'Window Hero'; logo.width = 190;
    top.appendChild(logo);
    if (holiday) top.appendChild(pic('email/gift-holiday-sprig.png', 'gc-sprig', 180, 39));
    top.appendChild(el('p', 'gc-kind', isCert ? 'Gift Certificate' : 'A gift is on its way'));
    card.appendChild(top);

    var body = el('div', 'gc-body');
    body.appendChild(el('p', 'gc-lead', 'A year of the'));
    var title = el('p', 'gc-plan');
    title.appendChild(document.createTextNode('Hero Club'));
    if (plan) { title.appendChild(document.createTextNode(' ')); title.appendChild(el('span', null, plan.name)); }
    body.appendChild(title);

    var who = el('dl', 'gc-who');
    who.appendChild(el('dt', null, 'For')); who.appendChild(el('dd', null, tidy(d.to, 80) || ' '));
    who.appendChild(el('dt', null, 'From')); who.appendChild(el('dd', null, tidy(d.from, 80) || ' '));
    body.appendChild(who);

    var message = tidy(d.message, 300);
    if (message) body.appendChild(el('p', 'gc-message', '“' + message + '”'));
    if (plan) body.appendChild(el('p', 'gc-includes', 'Twelve months of home care from Window Hero: ' + plan.includes + ', all scheduled for you.'));
    if (holiday) { var so = pic('email/gift-holiday-signoff.png', 'gc-signoff', 300, 93); so.alt = 'From our family to yours, Happy Holidays!'; body.appendChild(so); }
    card.appendChild(body);

    // non-breaking hyphens, so the phone number never splits across two lines
    var NB_PHONE = PHONE.replace(/-/g, '\u2011');
    card.appendChild(el('div', 'gc-foot', isCert
      ? 'To set up your first visit, call or text Window Hero at ' + NB_PHONE + '. There is no deadline to start.'
      : 'Your official certificate follows by email. Questions? Call or text Window Hero at ' + NB_PHONE + '.'));
    target.appendChild(card);
  }

  root.HeroGift = { render: render, PLANS: PLANS, PHONE: PHONE };
})(window);
