/* Crema promo — scroll-told scenes.
   Each pinned scene reports a progress value from 0 to 1 while it is on
   screen; the scene functions turn that into state. With reduced motion,
   every scene is drawn once in its finished state. */
(() => {
  const root = document.documentElement;
  const motion = root.classList.contains('motion');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  let ticking = false;
  function request() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ramp = (p, a, b) => clamp((p - a) / (b - a));
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  // visible between a..b, fading in over `f` before a and out over `f` after b
  const window_ = (p, a, b, f = .04) => Math.min(ramp(p, a - f, a), 1 - ramp(p, b, b + f));
  const show = (el, a, dy = 16) => {
    el.style.opacity = a.toFixed(3);
    el.style.setProperty('--y', ((1 - a) * dy).toFixed(1) + 'px');
    el.style.visibility = a < .01 ? 'hidden' : 'visible';
  };

  /* ---------------- The cup ----------------
     Drawn by the app's own rules (cup.js), only when something about it
     changes: a page at rest costs nothing. */
  const SHOT = { dose: 18, out: 34, time: 22.4, target: 30 };   // a fast, sour shot at grind 16
  const cups = [];
  function makeCup(canvas, first) {
    try {
      const cup = new window.CremaCup(canvas);
      const c = { shot: { ...first }, set(change) { Object.assign(c.shot, change); c.dirty = true; request(); }, paint() { if (c.dirty) { c.dirty = false; cup.draw(c.shot); } }, dirty: true };
      cups.push(c); return c;
    } catch (e) { return null; }            // no WebGL 2: the still picture stays
  }
  const live = makeCup($('#cup'), { roast: .25, seed: [.31, .72, .18, .44], balance: -1, body: -1, rating: 6 });
  if (live) root.classList.add('has-cup');

  /* ---------------- Scene: the pull ---------------- */
  const pull = $('.pull');
  const beats = $$('.beat', pull);
  const readout = $('.readout', pull), coach = $('.coach-card', pull);
  const marker = $('.marker', pull), score = $('#r-score'), wrap = $('.cup-wrap', pull);
  const rTime = $('#r-time'), rYield = $('#r-yield'), rRatio = $('#r-ratio'), rFlow = $('#r-flow');
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  function pullScene(p) {
    pull.classList.toggle('moved', p > .015);
    const a = [
      1 - ramp(p, .03, .075),
      window_(p, .18, .5),
      window_(p, .58, .74),
      ramp(p, .78, .82),
    ];
    beats.forEach((b, i) => show(b, a[i]));

    // From the whole shelf into one cup.
    const near = easeInOut(ramp(p, .04, .16));
    wrap.style.setProperty('--z', (.3 + .7 * near).toFixed(4));
    wrap.style.setProperty('--shelf', (1 - ramp(p, .08, .145)).toFixed(3));

    // The clock. The cup runs back to empty first, then fills with it.
    const s = ramp(p, .17, .46), t = SHOT.time * s, done = s >= 1;
    put(rTime, t.toFixed(1));
    // Crema has no scale: yield, ratio and flow exist only once the shot is
    // stopped and the yield is typed in, so nothing is shown while it runs.
    put(rYield, done ? SHOT.out.toFixed(1) + ' g' : '–');
    put(rRatio, done ? '1:' + (SHOT.out / SHOT.dose).toFixed(1) : '–');
    put(rFlow, done ? (SHOT.out / SHOT.time).toFixed(1) + ' g/s' : '–');
    show(readout, window_(p, .19, .54), -10);
    wrap.style.setProperty('--ring', window_(p, .165, .53).toFixed(3));
    wrap.style.setProperty('--done', (t / SHOT.target).toFixed(4));

    // The taste, one thumb across the pad.
    const k = easeInOut(ramp(p, .6, .7)), r = Math.round(ramp(p, .66, .73) * 6);
    show($('.taste', pull), ramp(p, .57, .61));
    marker.style.setProperty('--mx', (50 - 20 * k).toFixed(1) + '%');
    marker.style.setProperty('--my', (50 + 14 * k).toFixed(1) + '%');
    put(score, r ? String(r) : '–');
    show(coach, ramp(p, .77, .83), 24);
    pull.classList.toggle('coach-on', p > .83);

    if (!live) return;
    const back = 1 - ramp(p, .08, .16), filling = p >= .16;
    let ripple = 0;
    if (filling && !done) for (const m of [.25, .5, .75]) { const since = (t - m * SHOT.time) / 1.6; if (since > 0 && since < 1) ripple = since; }
    const rated = ramp(p, .66, .73);
    live.set(filling
      ? { bloom: s, time: (s - 1) * SHOT.time, ripple, balance: -1 * k, body: -.6 * k, rating: rated ? 8 - 2 * rated : null, rim: rated }
      : { bloom: back, time: 0, ripple: 0, balance: 0, body: .8, rating: 9, rim: back });
  }

  /* ---------------- Scene: the path ---------------- */
  const path = $('.path');
  const steps = $$('.steps li', path), pts = $$('.pt', path), best = $('.best', path);
  const trail = $('.trail', path);
  function pathScene(p) {
    const at = [.12, .34, .56, .76];
    steps.forEach((s, i) => s.classList.toggle('on', p >= at[i]));
    pts.forEach((s, i) => s.classList.toggle('on', p >= at[i]));
    best.classList.toggle('on', p >= at[3]);
    trail.style.setProperty('--trail', (1 - ramp(p, at[0] + .02, at[2])).toFixed(3));
  }

  /* ---------------- Scene: the fold ---------------- */
  const fold = $('.fold');
  const duo = $('.duo', fold), chip = $('.drag-chip', fold);
  const src = $('.shot-src', fold), dst = $('.drop', fold);
  function foldScene(p) {
    const open = easeInOut(ramp(p, .06, .5));
    duo.style.setProperty('--open', open.toFixed(4));
    const c = ramp(p, .6, .82);
    fold.classList.toggle('dropped', c >= 1);
    if (c <= 0 || c >= 1) { chip.style.opacity = 0; return; }
    const d = duo.getBoundingClientRect(), a = src.getBoundingClientRect(), b = dst.getBoundingClientRect();
    const k = easeInOut(c);
    const x = (a.left - d.left) + ((b.left + (b.width - a.width) / 2) - a.left) * k;
    const y = (a.top - d.top) + ((b.top + (b.height - a.height) / 2) - a.top) * k - Math.sin(k * Math.PI) * 30;
    chip.style.left = x + 'px';
    chip.style.top = y + 'px';
    chip.style.width = a.width + 'px';
    chip.style.opacity = Math.min(ramp(c, 0, .08), 1 - ramp(c, .92, 1));
    chip.style.transform = `translateZ(40px) rotate(${(Math.sin(k * Math.PI) * -4).toFixed(2)}deg) scale(${1 + Math.sin(k * Math.PI) * .06})`;
  }

  /* ---------------- Draw one yourself ---------------- */
  const draw = $('.draw');
  const mine = live && makeCup($('#draw-cup'), { roast: .25, seed: [.42, .13, .77, .61], balance: 0, body: 1, rating: 9 });
  if (mine) {
    $('.draw-tools', draw).hidden = false;
    $('.draw-intro span', draw).hidden = false; $('#draw-h').textContent = 'Draw one yourself.';     // without WebGL it stays a picture
    const pad = $('#pad'), dot = $('.marker', pad), x = $('#t-balance'), y = $('#t-body');
    const out = $('#rating-out'), milk = $('#t-milk');
    const runs = {};
    // One value at a time glides to where it was put; without motion it jumps.
    const glide = (key, to, ms, curve = ease) => {
      const from = mine.shot[key] ?? 0, id = runs[key] = {};
      if (!motion || !ms) { mine.set({ [key]: to }); return; }
      const t0 = performance.now();
      const step = (now) => {
        if (runs[key] !== id) return;
        const k = clamp((now - t0) / ms); mine.set({ [key]: from + (to - from) * curve(k) });
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const place = () => {
      dot.style.setProperty('--mx', (8 + 84 * (+x.value + 2) / 4) + '%');
      dot.style.setProperty('--my', (90 - 80 * (+y.value + 2) / 4) + '%');
      x.setAttribute('aria-valuetext', word(+x.value, 'sour', 'balanced', 'bitter'));
      y.setAttribute('aria-valuetext', word(+y.value, 'thin', 'medium', 'heavy'));
      runs.balance = runs.body = null; mine.set({ balance: +x.value, body: +y.value });
    };
    const word = (v, low, mid, high) => (Math.abs(v) < .4 ? mid : (Math.abs(v) < 1.3 ? 'a little ' : 'very ') + (v < 0 ? low : high));
    const follow = (e) => {
      const b = pad.getBoundingClientRect();
      x.value = clamp((e.clientX - b.left) / b.width - .08, 0, .84) / .84 * 4 - 2;
      y.value = 2 - clamp((e.clientY - b.top) / b.height - .1, 0, .8) / .8 * 4;
      place();
    };
    pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); follow(e); });
    pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) follow(e); });
    x.addEventListener('input', place); y.addEventListener('input', place);
    $('.bars', draw).addEventListener('change', (e) => { put(out, e.target.value + '/10'); glide('rating', +e.target.value, 350); });
    milk.addEventListener('click', () => {
      const on = milk.getAttribute('aria-pressed') !== 'true';
      milk.setAttribute('aria-pressed', on);
      put(milk, on ? 'Take the milk out' : 'Add milk');
      if (on) mine.set({ milk: 0, art: Math.floor(mine.shot.seed[0] * 3) });
      glide('milk', on ? 1 : 0, on ? 2200 : 300, (k) => k);
    });
    $('#t-new').addEventListener('click', () => {
      const seed = Array.from({ length: 4 }, () => Math.random());
      mine.set({ seed, art: Math.floor(seed[0] * 3), time: -22 });
      if (motion) { mine.set({ bloom: 0 }); glide('bloom', 1, 1800, (k) => k); glide('time', 0, 1800, (k) => k); if (mine.shot.milk) { mine.set({ milk: 0 }); setTimeout(() => glide('milk', 1, 2200, (k) => k), 1900); } }
      else mine.set({ bloom: 1, time: 0 });
    });
    place();
  }

  /* ---------------- Driver ---------------- */
  const scenes = [
    { el: pull, fn: pullScene, p: -1 },
    { el: path, fn: pathScene, p: -1 },
    { el: fold, fn: foldScene, p: -1 },
  ];
  const progress = (el) => {
    const r = el.getBoundingClientRect();
    const span = r.height - innerHeight;
    return span > 0 ? clamp(-r.top / span) : 1;
  };

  function frame() {
    ticking = false;
    if (motion) for (const s of scenes) {
      const r = s.el.getBoundingClientRect();
      if (r.bottom < -50 || r.top > innerHeight + 50) continue;
      const p = progress(s.el);
      if (p !== s.p) { s.p = p; s.fn(p); }
    }
    cups.forEach((c) => c.paint());
  }

  addEventListener('resize', () => {
    scenes.forEach((s) => (s.p = -1));
    cups.forEach((c) => (c.dirty = true));
    request();
  });

  if (motion) addEventListener('scroll', request, { passive: true });
  else fold.classList.add('dropped');       // every scene stands in its finished state
  request();
})();
