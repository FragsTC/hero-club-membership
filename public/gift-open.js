// The gift reveal: an addressed envelope lands, and on a tap it flips over, the wax seal
// breaks, the flap lifts and the certificate slides out and is presented. Once presented,
// the certificate tilts toward the pointer.
(function () {
  function $(id) { return document.getElementById(id); }

  // The gift comes from its own link, /g/<code>, looked up in Hero HQ. Nothing about a customer is in this
  // repository. Opened without a code (/gift-open.html), the page plays with made-up names as a demo.
  var IN_LINK = /^\/g(\/|$)/.test(location.pathname);
  var CODE = (location.pathname.match(/^\/g\/([A-Za-z0-9]{10})\/?$/) || [])[1] || null;
  if (CODE) CODE = CODE.toUpperCase();
  var HUB = 'https://nppnaqupnfxxfbnihcoy.supabase.co/rest/v1/rpc/';
  var HUB_KEY = 'sb_publishable_peAHpAh9Hcb-6A6jwkc9zQ_tgk7gVAL';
  var PLANS = { bronze: 1, silver: 1, gold: 1 };
  var gift = { to: 'Jamie Carter', from: 'Alex Carter', plan: 'silver', message: 'Merry Christmas!' };
  function loadGift() {
    if (!IN_LINK) return Promise.resolve(gift);
    if (!CODE) return Promise.reject(new Error('gone'));
    return fetch(HUB + 'hero_club_gift_get', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: HUB_KEY }, body: JSON.stringify({ p_code: CODE }) })
      .then(function (r) { if (!r.ok) throw new Error('offline'); return r.json(); }, function () { throw new Error('offline'); })
      .then(function (g) {
        if (!g || !g.to || !PLANS[g.plan]) throw new Error('gone');
        return { to: String(g.to), from: g.from ? String(g.from) : '', plan: g.plan, message: g.message ? String(g.message) : '' };
      });
  }

  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var K = reduced ? 0.001 : 1; // every duration is multiplied by this
  var SPRING = (window.CSS && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)'))
    ? 'linear(0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)'
    : 'cubic-bezier(.34, 1.56, .64, 1)';
  var SOFT = 'cubic-bezier(.2, .8, .2, 1)';

  var scene = $('scene'), rig = $('rig'), floaty = $('floaty'), hov = $('hov'), env = $('env'), ground = $('ground');
  var cert = $('cert'), tilt = $('tilt'), flap = $('flap'), flapShade = $('flapShade'), pocket = $('pocket'), seal = $('seal');
  var liner = env.querySelector('.liner'), front = env.querySelector('.front'), back = env.querySelector('.back'), hint = $('hint'), after = $('after');
  var G = {}, RATIO = 6.5 / 4.75; // sizes, set by layout(); the envelope's width over its height
  var state = 'idle'; // idle -> ready -> opening -> shown

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms * K); }); }
  function play(el, frames, opts) {
    opts.duration = Math.max(1, opts.duration * K); opts.delay = (opts.delay || 0) * K; opts.fill = 'forwards';
    return el.animate(frames, opts).finished.catch(function () {});
  }
  function clear(el) { el.getAnimations().forEach(function (a) { a.cancel(); }); }

  // ---------- content ----------
  function fill() {
    $('envTo').textContent = gift.to;
    $('envFrom').textContent = gift.from;
    $('envFrom').parentNode.hidden = !gift.from;
    $('giver').textContent = gift.from ? 'With love from ' + gift.from : '';
    document.title = 'A gift for ' + gift.to;
    draw($('certificate'));
    lights();
  }
  function draw(target) {
    HeroGift.render(target, { to: gift.to, from: gift.from, plan: gift.plan, message: gift.message, kind: 'certificate', theme: 'holiday', size: 'tall' });
    // A gift with no giver's name leaves the From line off, where the office's maker leaves it blank to write in.
    if (!gift.from) Array.prototype.forEach.call(target.querySelectorAll('dt'), function (dt) { if (dt.textContent === 'From') dt.parentNode.remove(); });
  }
  // Swap the lights picture for the drawing itself, so each bulb can be switched on and twinkle.
  function lights() {
  fetch('/email/gift-holiday-lights.svg').then(function (r) { return r.ok ? r.text() : Promise.reject(); }).then(function (text) {
    var svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement, img = tilt.querySelector('img.gc-lights');
    if (!img || svg.nodeName !== 'svg') return;
    svg.setAttribute('class', 'gc-lights'); svg.removeAttribute('width'); svg.removeAttribute('height'); svg.setAttribute('aria-hidden', 'true');
    img.replaceWith(document.importNode(svg, true));
  }).catch(function () { tilt.classList.add('lit'); });
  }

  // ---------- sizes ----------
  function layout() {
    var vw = window.innerWidth, vh = window.innerHeight;
    // The certificate is a 4 x 6 portrait: as big as fits the screen, so it reads on a phone held upright.
    // On a phone it takes the full width, even if that means scrolling a little: bigger text matters more there.
    var cw = vw < 600 ? Math.min(vw * 0.95, 460) : Math.max(250, Math.min(460, (vh - 200) * 4 / 6)), ch = cw * 6 / 4;
    // The envelope is a card envelope (6.5 x 4.75), the kind a 4 x 6 card is posted in.
    var ew = Math.min(vw * 0.86, 520, vh * 0.42 * RATIO), eh = ew / RATIO;
    var yc = Math.max(ch / 2 + (vw < 600 ? 14 : 28), vh * 0.4);
    // Inside the envelope it lies on its side, as a tall card does in a wide envelope.
    var s0 = Math.min(ew * 0.92 / ch, eh * 0.9 / cw), y0 = eh * 0.03, y1 = -(eh * 0.5 + cw * s0 * 0.5 + 14), g = -y1 * 0.5;
    G = { cw: cw, ch: ch, ew: ew, eh: eh, yc: yc, s0: s0, y0: y0, y1: y1, g: g };
    var st = document.documentElement.style;
    st.setProperty('--cw', cw + 'px'); st.setProperty('--ch', ch + 'px'); st.setProperty('--ew', ew + 'px'); st.setProperty('--eh', eh + 'px'); st.setProperty('--yc', yc + 'px');
    scene.style.minHeight = Math.max(vh, yc + ch / 2 + 250) + 'px';
    if (state === 'shown') { clear(cert); cert.style.transform = 'none'; clear(rig); rig.style.transform = 'none'; }
    else if (state !== 'opening') cert.style.transform = tucked();
    sizeCanvas(snow); sizeCanvas(sparks);
  }
  function tucked() { return 'translateY(' + G.y0 + 'px) rotate(-90deg) scale(' + G.s0 + ')'; }

  // ---------- snow and sparkles ----------
  var snow = $('snow'), sparks = $('sparks'), flakes = [], bits = [], dpr = Math.min(2, window.devicePixelRatio || 1);
  function sizeCanvas(c) { var r = scene.getBoundingClientRect(); c.width = r.width * dpr; c.height = r.height * dpr; c.w = r.width; c.h = r.height; }
  function seedSnow() {
    flakes = [];
    var n = Math.round(Math.min(140, snow.w * snow.h / 9000));
    for (var i = 0; i < n; i++) { var d = Math.random(); flakes.push({ x: Math.random() * snow.w, y: Math.random() * snow.h, r: 0.6 + d * 2.2, v: 10 + d * 34, a: 0.18 + d * 0.55, p: Math.random() * 6.3, s: 6 + Math.random() * 16 }); }
  }
  function burst(x, y, n, power, up) {
    var colors = ['#fcaf17', '#ffd97a', '#fff3c4', '#ffffff', '#f3cf7a'];
    for (var i = 0; i < n; i++) {
      var ang = -Math.PI / 2 + (Math.random() - 0.5) * (up ? 1.9 : 6.3), sp = power * (0.35 + Math.random());
      bits.push({ x: x + (Math.random() - 0.5) * 30, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 520, life: 0, max: 0.9 + Math.random() * 1.1,
        size: 2 + Math.random() * 5.5, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 9, c: colors[i % colors.length], star: Math.random() < 0.55 });
    }
  }
  function star(ctx, r) { ctx.beginPath(); for (var i = 0; i < 8; i++) { var rr = i % 2 ? r * 0.36 : r, a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    var c = snow.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, snow.w, snow.h); c.fillStyle = '#fff';
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      if (!reduced) { f.y += f.v * dt; f.p += dt; f.x += Math.sin(f.p) * f.s * dt; }
      if (f.y > snow.h + 4) { f.y = -4; f.x = Math.random() * snow.w; }
      c.globalAlpha = f.a; c.beginPath(); c.arc(f.x, f.y, f.r, 0, 6.3); c.fill();
    }
    var s = sparks.getContext('2d'); s.setTransform(dpr, 0, 0, dpr, 0, 0); s.clearRect(0, 0, sparks.w, sparks.h);
    for (var j = bits.length - 1; j >= 0; j--) {
      var b = bits[j]; b.life += dt;
      if (b.life > b.max) { bits.splice(j, 1); continue; }
      b.vy += b.g * dt; b.vx *= 0.985; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
      var k = b.life / b.max; s.globalAlpha = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85; s.fillStyle = b.c;
      s.save(); s.translate(b.x, b.y); s.rotate(b.rot);
      if (b.star) star(s, b.size); else { s.beginPath(); s.arc(0, 0, b.size * 0.4, 0, 6.3); s.fill(); }
      s.restore();
    }
    tiltStep(now);
    requestAnimationFrame(frame);
  }

  // ---------- pointer: the envelope leans before it is opened, the certificate tilts after ----------
  var want = { rx: 0, ry: 0, gx: 50, gy: 50, go: 0 }, have = { rx: 0, ry: 0, gx: 50, gy: 50, go: 0 }, lastMove = 0;
  function onMove(e) {
    if (state === 'ready') {
      var r = env.getBoundingClientRect(), nx = (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2), ny = (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2);
      hov.style.setProperty('--hy', (Math.max(-1, Math.min(1, nx)) * 9).toFixed(2) + 'deg'); hov.style.setProperty('--hx', (Math.max(-1, Math.min(1, ny)) * -7).toFixed(2) + 'deg');
    } else if (state === 'shown') {
      var c = tilt.getBoundingClientRect(), x = (e.clientX - c.left) / c.width, y = (e.clientY - c.top) / c.height;
      var cx = Math.max(-0.25, Math.min(1.25, x)), cy = Math.max(-0.4, Math.min(1.4, y));
      want.ry = (cx - 0.5) * 16; want.rx = (cy - 0.5) * -12; want.gx = cx * 100; want.gy = cy * 100; want.go = 1; lastMove = performance.now();
    }
  }
  function tiltStep(now) {
    if (state !== 'shown') return;
    if (reduced) return;
    if (now - lastMove > 2200) { // nobody is steering: a slow, small sway so it never looks frozen
      var t = now / 1000; want.ry = Math.sin(t * 0.7) * 3.2; want.rx = Math.cos(t * 0.5) * 1.6; want.gx = 50 + Math.sin(t * 0.7) * 34; want.gy = 40; want.go = 0.55;
    }
    for (var k in want) have[k] += (want[k] - have[k]) * 0.09;
    var st = tilt.style;
    st.setProperty('--rx', have.rx.toFixed(3) + 'deg'); st.setProperty('--ry', have.ry.toFixed(3) + 'deg');
    st.setProperty('--gx', have.gx.toFixed(2) + '%'); st.setProperty('--gy', have.gy.toFixed(2) + '%'); st.setProperty('--go', have.go.toFixed(3));
  }
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onMove, { passive: true });

  // ---------- the sequence ----------
  function reset() {
    [rig, env, front, back, cert, flap, flapShade, pocket, liner, seal].concat([].slice.call(flap.children)).forEach(clear);
    state = 'idle'; bits.length = 0;
    env.classList.remove('open'); env.style.opacity = ''; flap.style.zIndex = ''; cert.style.zIndex = ''; cert.style.transform = tucked(); rig.style.transform = '';
    tilt.classList.remove('lit', 'twinkle'); ['--rx', '--ry', '--go'].forEach(function (p) { tilt.style.removeProperty(p); });
    have = { rx: 0, ry: 0, gx: 50, gy: 50, go: 0 }; want = { rx: 0, ry: 0, gx: 50, gy: 50, go: 0 };
    after.classList.remove('on'); hint.classList.remove('on'); ground.classList.remove('on'); floaty.classList.remove('on');
    hov.style.removeProperty('--hx'); hov.style.removeProperty('--hy');
    $('saveNote').hidden = true;
  }

  function arrive() {
    reset();
    return sleep(350).then(function () {
      ground.classList.add('on');
      return play(env, [
        { transform: 'perspective(1500px) translateY(-70vh) translateZ(260px) rotateZ(-16deg) rotateX(42deg) rotateY(-24deg)', opacity: 0 },
        { opacity: 1, offset: 0.18 },
        { transform: 'perspective(1500px) translateY(0vh) translateZ(0px) rotateZ(0deg) rotateX(0deg) rotateY(0deg)', opacity: 1 }
      ], { duration: 1500, easing: SPRING });
    }).then(function () {
      if (state !== 'idle') return;
      state = 'ready'; floaty.classList.add('on'); hint.classList.add('on');
    });
  }

  function open() {
    if (state !== 'ready') return;
    state = 'opening'; env.classList.add('open'); hint.classList.remove('on'); floaty.classList.remove('on');
    hov.style.setProperty('--hx', '0deg'); hov.style.setProperty('--hy', '0deg');
    var g = G.g, eh = G.eh;

    // 1. Lift, turn over, and settle a little lower to leave room above for the certificate.
    play(rig, [{ transform: 'none' }, { transform: 'translateY(' + g + 'px)' }], { duration: 1150, easing: 'cubic-bezier(.6, 0, .2, 1)' });
    ground.classList.remove('on');
    // The turn is drawn in 2D, sampled from a real spin: width follows cos(angle), it lifts and swells toward you at the
    // halfway point, and the two sides swap while it is edge-on. Nothing here depends on 3D layers.
    var TD = 1250, TN = 30, tk = [], ti, tt, te, tth, sn;
    for (ti = 0; ti <= TN; ti++) {
      tt = ti / TN; te = tt < 0.5 ? 4 * tt * tt * tt : 1 - Math.pow(-2 * tt + 2, 3) / 2; tth = te * Math.PI; sn = Math.sin(tth);
      tk.push({ offset: tt, transform: 'translateY(' + (-eh * 0.12 * sn).toFixed(2) + 'px) rotate(' + (-3 * sn).toFixed(2) + 'deg) scale(' + (1 + 0.13 * sn).toFixed(4) + ') skewY(' + (5 * Math.sin(2 * tth)).toFixed(2) + 'deg) scaleX(' + Math.max(0.004, Math.abs(Math.cos(tth))).toFixed(4) + ')' });
    }
    play(front, [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: TD });
    play(back, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], { duration: TD });
    play(env, tk, { duration: TD })
    // 2. The wax seal is one piece: it is pressed, peels up off the paper from one edge, and drops away whole.
    .then(function () { return sleep(260); })
    .then(function () {
      play(seal, [{ transform: 'scale(1)' }, { transform: 'scale(.93)', offset: 0.45 }, { transform: 'scale(1)' }], { duration: 360, easing: 'ease-out' });
      return sleep(380);
    })
    .then(function () {
      play(seal, [
        { transform: 'perspective(600px) rotateX(0deg) scale(1)', opacity: 1, easing: 'cubic-bezier(.3, 0, .3, 1)' },
        { transform: 'perspective(600px) translateY(' + -eh * 0.05 + 'px) rotateX(38deg) scale(1.1)', opacity: 1, offset: 0.34, easing: 'cubic-bezier(.5, 0, .9, .5)' },
        { transform: 'perspective(600px) translate(' + eh * 0.16 + 'px, ' + eh * 1.25 + 'px) rotateX(64deg) rotate(38deg) scale(.96)', opacity: 1, offset: 0.9 },
        { transform: 'perspective(600px) translate(' + eh * 0.18 + 'px, ' + eh * 1.45 + 'px) rotateX(64deg) rotate(44deg) scale(.96)', opacity: 0 }
      ], { duration: 1050 });
      return sleep(430);
    })
    // 3. The flap swings up and over. Past upright it is behind the certificate.
    .then(function () {
      play(flapShade, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
      // The turn is sampled from a real hinge: height follows cos(angle).
      var D = 1150, N = 24, kf = [], sh = [], i, t, e, th;
      for (i = 0; i <= N; i++) {
        t = i / N; e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; th = e * Math.PI;
        kf.push({ transform: 'scaleY(' + Math.cos(th).toFixed(4) + ')', offset: t }); // the hinge never changes width, so the flap stays on the envelope's corners
        sh.push({ opacity: (0.34 * Math.sin(th)).toFixed(3), offset: t });
      }
      var fo = flap.querySelector('.out'), fi = flap.querySelector('.in'), fs = flap.querySelector('.shade');
      play(fo, [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: D });
      play(fi, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], { duration: D });
      play(fs, sh, { duration: D });
      setTimeout(function () { flap.style.zIndex = 1; }, D * 0.5 * K);
      return play(flap, kf, { duration: D });
    })
    .then(function () { return sleep(140); })
    // 4. The certificate slides up and out, with a burst of gold from the mouth of the envelope.
    .then(function () {
      var r = pocket.getBoundingClientRect(), s = scene.getBoundingClientRect();
      burst(r.left + r.width / 2 - s.left, r.top + r.height * 0.2 - s.top, 70, 620, true);
      return play(cert, [{ transform: tucked() }, { transform: 'translateY(' + G.y1 + 'px) rotate(-88deg) scale(' + G.s0 + ')' }], { duration: 950, easing: 'cubic-bezier(.3, 1.25, .5, 1)' });
    })
    // 5. The envelope falls away and the certificate grows into place.
    .then(function () {
      cert.style.zIndex = 10;
      var fall = { duration: 800, easing: 'cubic-bezier(.5, 0, .9, .4)' };
      [liner, pocket].forEach(function (el) { play(el, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(' + eh * 2.2 + 'px) rotate(7deg)', opacity: 0 }], fall); });
      play(flap, [{ transform: 'scaleY(-1)', opacity: 1 }, { transform: 'translateY(' + eh * 2.2 + 'px) rotate(7deg) scaleY(-1)', opacity: 0 }], fall);
      return play(cert, [{ transform: 'translateY(' + G.y1 + 'px) rotate(-88deg) scale(' + G.s0 + ')' }, { transform: 'translateY(' + -g + 'px) rotate(0deg) scale(1)' }], { duration: 1300, easing: SPRING, delay: 120 });
    })
    // 6. Lights on, a last sparkle, and it is theirs to look at.
    .then(function () {
      tilt.classList.add('lit');
      var r = tilt.getBoundingClientRect(), s = scene.getBoundingClientRect();
      burst(r.left + r.width * 0.2 - s.left, r.top - s.top + 10, 16, 300, true); burst(r.left + r.width * 0.8 - s.left, r.top - s.top + 10, 16, 300, true);
      state = 'shown'; lastMove = 0; after.classList.add('on');
      return sleep(1500);
    })
    .then(function () { if (state === 'shown' && !reduced) tilt.classList.add('twinkle'); });
  }

  env.addEventListener('click', open);
  env.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  $('btnAgain').addEventListener('click', function () { window.scrollTo(0, 0); arrive(); });
  if (window.matchMedia && matchMedia('(hover: hover)').matches) hint.textContent = 'Click to open';

  // ---------- save as a picture (the same 1200 x 1800 picture the office maker makes) ----------
  $('btnSave').addEventListener('click', function () {
    var btn = $('btnSave'), note = $('saveNote'), stage = $('pngStage');
    draw(stage);
    var card = stage.querySelector('.gift-card'), slug = gift.to.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    var name = 'hero-club-gift-certificate' + (slug ? '-' + slug : '') + '.png';
    var opts = { pixelRatio: 3, width: 400, height: 600, backgroundColor: '#fffdf8', style: { margin: '0', boxShadow: 'none', borderRadius: '0' } };
    btn.disabled = true; note.hidden = true;
    Promise.resolve(document.fonts && document.fonts.ready)
      .then(function () { return Promise.all(Array.prototype.map.call(card.querySelectorAll('img'), function (i) { return i.complete ? null : new Promise(function (d) { i.addEventListener('load', d); i.addEventListener('error', d); }); })); })
      .then(function () { return htmlToImage.toPng(card, opts); })
      .then(function () { return htmlToImage.toPng(card, opts); })
      .then(function (url) { var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); note.textContent = 'Saved to your downloads.'; note.hidden = false; })
      .catch(function (e) { console.warn('save failed', e && (e.message || e.type || e)); note.textContent = 'The picture could not be saved in this browser. A screenshot works too.'; note.hidden = false; })
      .then(function () { stage.textContent = ''; btn.disabled = false; });
  });

  // ---------- go ----------
  function fail(err) {
    var offline = err && err.message === 'offline';
    $('wait').hidden = true; scene.classList.add('is-gone'); $('gone').hidden = false;
    $('goneTitle').textContent = offline ? 'We could not open your gift just now' : 'This gift link is not available';
    $('goneText').textContent = offline ? 'Check your connection and try again.' : 'It may have been turned off or the link may be incomplete. We can sort it out quickly.';
    $('btnRetry').hidden = !offline;
  }
  function begin() {
    $('gone').hidden = true; scene.classList.remove('is-gone'); $('wait').hidden = !IN_LINK;
    loadGift().then(function (g) {
      gift = g; $('wait').hidden = true; fill(); layout();
      return (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(arrive);
    }).catch(function (e) { if (e && e.message !== "gone" && e.message !== "offline") console.error(e); fail(e); });
  }
  $('btnRetry').addEventListener('click', begin);
  layout(); seedSnow();
  window.addEventListener('resize', function () { layout(); seedSnow(); });
  requestAnimationFrame(frame);
  begin();
})();
