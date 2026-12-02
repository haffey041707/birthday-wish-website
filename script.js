(() => {
'use strict';

/* =========================================================
   PERSONALISE HERE
   Or use the link:  index.html?to=Amira&from=Hafeez
   ========================================================= */
const CONFIG = {
  name: 'Areeba',   // the birthday person
  monogram: ['H', 'A'],   // letters pressed into the wax seal
  from: '',   // who it's from, e.g. 'Hafeez'
  traits: ['Grace', 'Courage', 'Kindness', 'Brilliance', 'Warmth', 'Wonder', 'Light'],
  reasons: [
    'Your laugh turns ordinary days into stories worth retelling.',
    'You make people feel seen, and that is its own quiet kind of magic.',
    'You are braver than you give yourself credit for, every single time.',
    'Your kindness never asks for applause. It simply shows up.',
    'Any room grows a little warmer the moment you walk in.',
    'The ideas you haven’t had yet will take you somewhere wonderful.',
    'Above all, you are loved, more than words were ever built to hold.'
  ],
  wishes: [
    { name: 'Joy',       note: 'Laughter that arrives uninvited', icon: 'sun' },
    { name: 'Adventure', note: 'New roads and open skies',        icon: 'compass' },
    { name: 'Love',      note: 'Held close, always',              icon: 'heart' },
    { name: 'Serenity',  note: 'Quiet mornings, easy breaths',    icon: 'moon' },
    { name: 'Success',   note: 'Every dream within reach',        icon: 'crown' },
    { name: 'Health',    note: 'Strength in body and soul',       icon: 'leaf' }
  ],
  friends: [
    { name: 'Snowy', color: '#f3ece2', wish: 'I wish you a year as soft and bright as fresh snow.' },
    { name: 'Cocoa', color: '#5a3826', wish: 'I wish you sweet days and even sweeter surprises.' },
    { name: 'Rosie', color: '#efb7c6', wish: 'I wish you a heart that is always full of love.' },
    { name: 'Honey', color: '#e0ac5f', wish: 'I wish you giggles, warm hugs and lots of cake!' }
  ],
  letter: [
    'On your birthday I wanted to give you something that wouldn’t fit in a box, so here it is: a reminder that you are one of the brightest parts of this world.',
    'The way you care, the way you laugh, the way you keep going even when it’s hard. None of it goes unnoticed.',
    'May this year be generous to you. May it bring rest when you need it, courage when you want it, and joy for no reason at all.',
    'Happy birthday. You deserve every beautiful thing coming your way.'
  ]
};

/* ---------- Helpers ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const wait = ms => new Promise(r => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const debounce = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const T = ms => (reduced ? Math.min(ms, 150) : ms);
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const params = new URLSearchParams(location.search);
const NAME = (params.get('to') || CONFIG.name || '').trim().slice(0, 40);
const FROM = (params.get('from') || CONFIG.from || '').trim().slice(0, 40);
const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
const HEART = new Path2D('M0 5.5C-2.8 3.5-6 1.2-6-1.8A3.2 3.2 0 0 1 0-3.4A3.2 3.2 0 0 1 6-1.8C6 1.2 2.8 3.5 0 5.5Z');
window.BDAY = { name: NAME };
/* Talk to the 3D teddy (teddy.js). Calls made before it loads are queued. */
const bear = (fn, ...a) => {
  const t = window.Teddy;
  if (t && typeof t[fn] === 'function') return t[fn](...a);
  (window.__teddyQ = window.__teddyQ || []).push([fn, a]);
};

function makeSprite(size, stops) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}

/* =========================================================
   Sound — a soft ambient pad, bells, and a music box
   ========================================================= */
const Sound = (() => {
  let ctx = null, master, wet, padBus, enabled = true, songEnds = 0, chordIx = 0;
  try { enabled = localStorage.getItem('bday-sound') !== 'off'; } catch (e) {}
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const ok = () => ctx && enabled;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = enabled ? .9 : 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ctx.destination);
    const verb = ctx.createConvolver(); verb.buffer = impulse(3, 2.6);
    wet = ctx.createGain(); wet.gain.value = .34; wet.connect(verb); verb.connect(master);
    padBus = ctx.createGain(); padBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    padBus.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 5);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1000;
    padBus.connect(lp); lp.connect(master); lp.connect(wet);
    chord(); setInterval(chord, 7000);
  }
  function impulse(sec, decay) {
    const len = ctx.sampleRate * sec, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  function voice(freq, t, dur, { type = 'sine', gain = .2, attack = .005, send = .6, dest } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || master);
    if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(wet); }
    o.start(t); o.stop(t + dur + .05);
  }
  function bell(freq, t, gain = .12) {
    voice(freq, t, 1.9, { gain });
    voice(freq * 2.005, t, .9, { gain: gain * .32 });
    voice(freq * 3.01, t, .35, { gain: gain * .1 });
  }
  function noise(t, dur, { type = 'bandpass', freq = 1200, q = .8, gain = .1, attack = .01 } = {}) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur)), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
    return f;
  }
  const CHORDS = [[48, 55, 64, 71], [45, 52, 60, 67], [41, 48, 57, 64], [43, 50, 59, 65]];
  function chord() {
    if (!ctx || document.hidden) return;
    const t = ctx.currentTime;
    CHORDS[chordIx++ % CHORDS.length].forEach(m => {
      [0, 6].forEach(det => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = det ? 'sine' : 'triangle'; o.frequency.value = hz(m); o.detune.value = det;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(.022, t + 2.6);
        g.gain.setValueAtTime(.022, t + 6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 9);
        o.connect(g); g.connect(padBus); o.start(t); o.stop(t + 9.1);
      });
    });
  }
  function duck(on) { if (ctx) padBus.gain.setTargetAtTime(on ? .2 : 1, ctx.currentTime, .5); }
  const now = () => ctx.currentTime;

  const SONG = [[67,.75],[67,.25],[69,1],[67,1],[72,1],[71,2],[67,.75],[67,.25],[69,1],[67,1],[74,1],[72,2],
                [67,.75],[67,.25],[79,1],[76,1],[72,1],[71,1],[69,2],[77,.75],[77,.25],[76,1],[72,1],[74,1],[72,3]];

  return {
    init,
    get on() { return enabled; },
    toggle() {
      enabled = !enabled;
      try { localStorage.setItem('bday-sound', enabled ? 'on' : 'off'); } catch (e) {}
      if (enabled) init();
      if (ctx) master.gain.setTargetAtTime(enabled ? .9 : 0, ctx.currentTime, .15);
      return enabled;
    },
    star(i) { if (!ok()) return; const n = [72, 74, 76, 79, 81, 84, 86][i % 7], t = now(); bell(hz(n), t, .11); bell(hz(n + 12), t + .09, .035); },
    chime() { if (!ok()) return; const t = now(); [72, 76, 79, 84, 88].forEach((m, k) => bell(hz(m), t + k * .11, .08)); },
    paper() { if (!ok()) return; noise(now(), .3, { freq: 2400, q: .5, gain: .06, attack: .03 }); },
    select(on) { if (!ok()) return; const t = now(); bell(hz(on ? 79 : 72), t, .08); if (on) bell(hz(84), t + .08, .05); },
    gather(i) { if (!ok()) return; const t = now(); bell(hz([67, 69, 72, 74, 76, 79, 84][i % 7]), t, .1); noise(t, .14, { type: 'highpass', freq: 5000, gain: .03 }); },
    light(i) { if (!ok()) return; const t = now(); noise(t, .3, { freq: 900, q: .4, gain: .045, attack: .05 }); bell(hz([72, 76, 79, 84, 88, 91, 96][i % 7]), t + .03, .045); },
    blow() { if (!ok()) return; const t = now(), f = noise(t, 1.4, { type: 'lowpass', freq: 800, q: .3, gain: .15, attack: .25 }); f.frequency.exponentialRampToValueAtTime(220, t + 1.4); },
    unwrap() { if (!ok()) return; const t = now(); for (let k = 0; k < 5; k++) noise(t + k * .09, .2, { freq: 1600 + k * 450, q: .6, gain: .045 }); [72, 76, 79, 84].forEach((m, k) => bell(hz(m), t + .6 + k * .12, .07)); },
    squeak() {
      if (!ok()) return;
      const t = now(), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(720, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.09); o.frequency.exponentialRampToValueAtTime(1080, t + 0.2);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.26);
    },
    pop() { if (!ok()) return; const t = now(); voice(85, t, .45, { gain: .16, send: .4 }); noise(t + .03, .7, { type: 'highpass', freq: 3200, gain: .04, attack: .004 }); },
    song() {
      if (!ok() || now() < songEnds) return;
      const beat = .48; let t = now() + .2; const t0 = t;
      duck(true);
      SONG.forEach(([m, b]) => { bell(hz(m), t, .14); bell(hz(m - 12), t, .035); t += b * beat; });
      songEnds = t;
      setTimeout(() => duck(false), (t - t0 + 1.5) * 1000);
    }
  };
})();

/* =========================================================
   Floating hearts & warm sparkles (background)
   ========================================================= */
(function dust() {
  const cv = $('#dust'), cx = cv.getContext('2d');
  const COLS = ['#f2a7bd', '#e98aa4', '#f6c9a8', '#e8b86b', '#f9d3dd'];
  const sprites = COLS.map(c => makeSprite(64, [[0, c], [.25, c + 'cc'], [.6, c + '33'], [1, c + '00']]));
  let W, H, parts = [], raf = 0;
  const spawn = any => {
    const heart = Math.random() < .35;
    return { x: Math.random() * W, y: any ? Math.random() * H : H + 20, heart, r: heart ? rand(1.1, 2.4) : rand(.6, 2.2), vy: -rand(.08, .32), sw: rand(0, 6.28), ss: rand(.004, .012), tw: rand(0, 6.28), ts: rand(.01, .03), a: rand(.3, .8), ci: (Math.random() * COLS.length) | 0 };
  };
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    parts = Array.from({ length: Math.round(Math.min(110, W * H / 11000)) }, () => spawn(true));
    if (reduced) draw();
  }
  function draw() {
    cx.clearRect(0, 0, W, H); cx.globalCompositeOperation = 'source-over';
    for (const p of parts) {
      if (!reduced) { p.y += p.vy; p.sw += p.ss; p.tw += p.ts; p.x += Math.sin(p.sw) * .3; if (p.y < -24) Object.assign(p, spawn(false)); }
      const a = p.a * (.45 + .55 * (Math.sin(p.tw) * .5 + .5));
      if (p.heart) {
        cx.save(); cx.globalAlpha = a * .6; cx.translate(p.x, p.y); cx.rotate(Math.sin(p.sw) * .35);
        cx.scale(p.r, p.r); cx.fillStyle = COLS[p.ci]; cx.fill(HEART); cx.restore();
      } else {
        const sz = p.r * 6; cx.globalAlpha = a;
        cx.drawImage(sprites[p.ci], p.x - sz / 2, p.y - sz / 2, sz, sz);
      }
    }
    cx.globalAlpha = 1;
  }
  const loop = () => { draw(); raf = requestAnimationFrame(loop); };
  resize(); addEventListener('resize', debounce(resize, 150));
  if (!reduced) loop();
  document.addEventListener('visibilitychange', () => {
    if (reduced) return;
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) loop();
  });
})();

/* =========================================================
   FX — sparkles, confetti, fireworks
   ========================================================= */
const FX = (() => {
  const cv = $('#fx'), cx = cv.getContext('2d');
  const GLOW = ['#e98aa4', '#f2a7bd', '#e8b86b', '#f6c9a8', '#d9677f'];
  const CONF = ['#f2a7bd', '#e8b86b', '#fbf3ea', '#c98a63', '#e98aa4', '#7a4a33'];
  const HEARTS = ['#e8899f', '#f2a7bd', '#d9677f', '#f6c1cf'];
  const sprites = {};
  GLOW.forEach(c => { sprites[c] = makeSprite(48, [[0, c], [.3, c + 'dd'], [.6, c + '44'], [1, c + '00']]); });
  let W, H, parts = [], rockets = [], raf = 0, lastPop = 0;
  function resize() { const dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  resize(); addEventListener('resize', debounce(resize, 150));
  const run = () => { if (!raf) raf = requestAnimationFrame(tick); };
  const room = () => parts.length < 1800;

  function sparkle(x, y, n = 28, power = 4.5) {
    for (let i = 0; i < n && room(); i++) {
      const a = rand(0, 6.28), s = rand(.8, power);
      parts.push({ k: 's', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: .035, drag: .95, size: rand(6, 16), col: pick(GLOW), life: 1, decay: rand(.016, .035) });
    }
    run();
  }
  function confetti(x, y, n = 140, spread = 1) {
    for (let i = 0; i < n && room(); i++) {
      parts.push({ k: 'c', x, y, vx: rand(-1, 1) * 11 * spread, vy: -rand(4, 15), g: .3, drag: .982, w: rand(4, 9), h: rand(7, 15), rot: rand(0, 6.28), vr: rand(-.3, .3), flip: rand(0, 6.28), vf: rand(.08, .25), col: pick(CONF), life: 1, decay: rand(.004, .008) });
    }
    run();
  }
  function hearts(x, y, n = 14) {
    for (let i = 0; i < n && room(); i++) {
      parts.push({ k: 'h', x: x + rand(-20, 20), y: y + rand(-10, 10), vx: rand(-2.2, 2.2), vy: -rand(2, 5.5), g: -.015, drag: .97, size: rand(12, 24), rot: rand(-.4, .4), col: pick(HEARTS), life: 1, decay: rand(.008, .014) });
    }
    run();
  }
  function firework(x = W * rand(.18, .82), y = H * rand(.14, .42)) {
    rockets.push({ x, y: H + 10, ty: y, col: pick(GLOW) });
    run();
  }
  function explode(r) {
    const n = 70 + (Math.random() * 40 | 0), base = rand(2.2, 5.2);
    for (let i = 0; i < n && room(); i++) {
      const a = (i / n) * 6.28 + rand(-.05, .05), s = base * rand(.55, 1);
      parts.push({ k: 's', x: r.x, y: r.ty, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: .045, drag: .975, size: rand(7, 14), col: Math.random() < .25 ? '#f6c9a8' : r.col, life: 1, decay: rand(.008, .015), tw: Math.random() < .3 });
    }
    sparkle(r.x, r.ty, 18, 1.6);
    const t = performance.now(); if (t - lastPop > 120) { Sound.pop(); lastPop = t; }
  }
  function tick() {
    cx.clearRect(0, 0, W, H);
    cx.globalCompositeOperation = 'source-over';
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.y += (r.ty - r.y) * .07 - 1.4;
      if (room()) parts.push({ k: 's', x: r.x + rand(-1, 1), y: r.y + 6, vx: rand(-.3, .3), vy: rand(.4, 1.2), g: .02, drag: .96, size: rand(4, 8), col: '#f2a7bd', life: .8, decay: .04 });
      cx.globalAlpha = 1; cx.drawImage(sprites['#e8b86b'], r.x - 8, r.y - 8, 16, 16);
      if (r.y <= r.ty + 5) { explode(r); rockets.splice(i, 1); }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g; p.x += p.vx; p.y += p.vy; p.life -= p.decay;
      if (p.life <= 0 || p.y > H + 40) { parts.splice(i, 1); continue; }
      if (p.k === 's') {
        const a = p.tw ? p.life * (.5 + .5 * Math.sin(p.life * 60)) : p.life;
        cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = Math.max(0, a);
        const s = p.size * (.6 + p.life * .4);
        cx.drawImage(sprites[p.col] || sprites['#f2a7bd'], p.x - s / 2, p.y - s / 2, s, s);
      } else if (p.k === 'h') {
        cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = Math.min(1, p.life * 1.6);
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); const hs = p.size / 12; cx.scale(hs, hs);
        cx.fillStyle = p.col; cx.fill(HEART); cx.restore();
      } else {
        p.rot += p.vr; p.flip += p.vf;
        cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = Math.min(1, p.life * 2.5);
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.scale(1, Math.cos(p.flip));
        cx.fillStyle = p.col; cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); cx.restore();
      }
    }
    cx.globalAlpha = 1;
    raf = (parts.length || rockets.length) ? requestAnimationFrame(tick) : 0;
    if (!raf) cx.clearRect(0, 0, W, H);
  }
  return { sparkle, confetti, hearts, firework, get W() { return W; }, get H() { return H; } };
})();

/* =========================================================
   Chapters & navigation
   ========================================================= */
const pages = $$('.page'), N = pages.length;
const done = Array(N).fill(false);
const enter = {}, leave = {};
let current = -1;
const K = {};
pages.forEach((p, i) => { K[p.dataset.key] = i; });
const WIDE = new Set(['friends', 'hug', 'photo', 'finale']);

const chapterList = $('#chapters'), prevBtn = $('#prevBtn'), nextBtn = $('#nextBtn');
const chapterBtns = ROMAN.slice(0, N).map((r, i) => {
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button'; b.textContent = r;
  b.setAttribute('aria-label', `Chapter ${r}: ${pages[i].dataset.title}`);
  b.addEventListener('click', () => go(i));
  li.append(b); chapterList.append(li);
  return b;
});

const canVisit = i => done.slice(0, i).every(Boolean);

function go(i) {
  if (i < 0 || i >= N || i === current) return;
  if (!canVisit(i)) return nudge();
  const prev = current;
  if (prev >= 0) { pages[prev].classList.remove('is-active'); pages[prev].setAttribute('aria-hidden', 'true'); leave[prev] && leave[prev](); }
  current = i;
  const p = pages[i];
  p.classList.add('is-active'); p.removeAttribute('aria-hidden'); p.scrollTop = 0;
  const label = $('#chapterLabel'); label.textContent = '';
  label.textContent = p.dataset.title;
  updateNav();
  const key = p.dataset.key;
  document.body.classList.toggle('stage-wide', WIDE.has(key));
  bear('chapter', key);
  fitAll(); setTimeout(fitAll, 950);
  enter[i] && enter[i]();
}
function complete(i) {
  if (done[i]) return;
  done[i] = true;
  pages[i].querySelectorAll('[data-cta]').forEach(b => { b.hidden = false; });
  updateNav();
}
function updateNav() {
  prevBtn.disabled = current <= 0;
  nextBtn.disabled = current >= N - 1 || !done[current];
  nextBtn.classList.toggle('ready', !nextBtn.disabled);
  chapterBtns.forEach((b, k) => {
    b.classList.toggle('current', k === current);
    b.classList.toggle('done', done[k]);
    b.disabled = !canVisit(k);
    if (k === current) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
}
function nudge() { nextBtn.classList.remove('nope'); void nextBtn.offsetWidth; nextBtn.classList.add('nope'); }
const next = () => (done[current] ? go(current + 1) : nudge());
const prev = () => go(current - 1);

prevBtn.addEventListener('click', prev);
nextBtn.addEventListener('click', next);
$$('[data-cta]').forEach(b => b.addEventListener('click', next));
nextBtn.addEventListener('animationend', () => nextBtn.classList.remove('nope'));

addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('.hold')) return;
  if (e.key === 'ArrowRight') next();
  else if (e.key === 'ArrowLeft') prev();
});
let tx = 0, ty = 0;
const stage = $('#stage');
stage.addEventListener('touchstart', e => { const t = e.changedTouches[0]; tx = t.clientX; ty = t.clientY; }, { passive: true });
stage.addEventListener('touchend', e => {
  if (e.target.closest('.no-swipe, .drop')) return;
  const t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) (dx < 0 ? next() : prev());
}, { passive: true });

/* Phones: shrink each chapter to fit the screen, never scroll */
const phone = matchMedia('(max-width: 760px)');
function fit(page) {
  const inner = page && page.querySelector('.inner');
  if (!inner) return;
  const cs = getComputedStyle(page);
  const avail = page.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const h = inner.offsetHeight;
  if (h <= avail) { inner.style.transform = ''; return; }
  const s = Math.max(.5, avail / h);
  inner.style.transformOrigin = '50% 0';
  inner.style.transform = `translateY(${Math.max(0, (avail - h * s) / 2)}px) scale(${s})`;
}
const fitAll = () => pages.forEach(fit);
if ('ResizeObserver' in window) {
  const ro = new ResizeObserver(es => es.forEach(e => fit(e.target.closest('.page'))));
  pages.forEach(p => { const i = p.querySelector('.inner'); if (i) ro.observe(i); });
}
addEventListener('resize', debounce(fitAll, 100));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);

/* Sound button + first-gesture unlock */
const soundBtn = $('#soundBtn');
function paintSound() {
  soundBtn.setAttribute('aria-pressed', String(Sound.on));
  soundBtn.setAttribute('aria-label', Sound.on ? 'Sound on' : 'Sound off');
}
soundBtn.addEventListener('click', () => { Sound.toggle(); paintSound(); });
paintSound();
const unlock = () => { Sound.init(); removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);

/* =========================================================
   Personalisation
   ========================================================= */
(function personalise() {
  const initial = NAME ? NAME[0].toUpperCase() : '✦';
  document.title = NAME ? `Happy Birthday, ${NAME}` : 'Happy Birthday';
  if (NAME) {
    const t = $('#inviteTitle'), em = document.createElement('em');
    em.textContent = 'my beloved.';
    t.textContent = 'Open your envelope,';
    t.append(document.createElement('br'), em);
  }
  if (NAME) $$('[data-tpl]').forEach(el => { el.textContent = el.dataset.tpl.replaceAll('{name}', NAME); });
  const inv = $('#inviteName');
  inv.textContent = NAME || 'someone wonderful';
  if (inv.textContent.length > 12) inv.classList.add('long');
  const seal = $('#sealLetter');
  if (CONFIG.monogram && CONFIG.monogram.length === 2) {
    seal.textContent = '';
    const [l, r] = CONFIG.monogram, mk = (tag, t) => { const e = document.createElement(tag); e.textContent = t; return e; };
    seal.append(mk('b', l), mk('i', '&'), mk('b', r));
    seal.classList.add('mono');
  } else seal.textContent = initial;
  $('#cakeMonogram').textContent = initial;
  $('#skyCaption').textContent = NAME ? `Your crown, ${NAME}` : 'A crown, made for you';
  $('#finaleName').textContent = NAME ? `dear ${NAME}` : 'to you';
  $('#letterGreet').textContent = NAME ? `Dearest ${NAME},` : 'Dearest you,';
  $('#letterFrom').textContent = FROM || 'always';
})();

/* =========================================================
   I · The Invitation
   ========================================================= */
(function invitation() {
  const env = $('#envelope'), seal = $('#seal');
  seal.addEventListener('click', async () => {
    if (env.classList.contains('open')) return;
    Sound.init();
    const [x, y] = center(seal);
    env.classList.add('open');
    FX.sparkle(x, y, 46, 5);
    Sound.chime();
    await wait(T(800));
    env.classList.add('out'); Sound.paper();
    await wait(T(1100));
    env.classList.add('front');
    $('#inviteHint').textContent = 'Your birthday surprise awaits';
    bear('celebrate');
    complete(K.invite);
  });
})();

/* =========================================================
   II · The Constellation
   ========================================================= */
(function constellation() {
  const CROWN = [[14, 78], [13, 33], [31, 55], [50, 19], [69, 55], [87, 33], [86, 78]];
  const sky = $('#sky'), svg = $('#skyLines'), count = $('#starCount'), word = $('#starWord');
  const NS = 'http://www.w3.org/2000/svg', STAR = 'M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z';
  const found = new Set();
  const lines = CROWN.map((a, k) => {
    const b = CROWN[(k + 1) % CROWN.length], l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]);
    l.style.setProperty('--len', Math.hypot(b[0] - a[0], b[1] - a[1]).toFixed(2));
    svg.append(l);
    return l;
  });
  CROWN.forEach(([x, y], k) => {
    const s = document.createElement('button');
    s.type = 'button'; s.className = 'star';
    s.style.left = x + '%'; s.style.top = y + '%'; s.style.setProperty('--tw', `${-k * .4}s`);
    s.setAttribute('aria-label', 'A hidden star');
    s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg><span class="star-label"></span>`;
    s.querySelector('.star-label').textContent = CONFIG.traits[k];
    s.addEventListener('click', () => {
      if (found.has(k)) return;
      found.add(k); s.classList.add('found');
      s.setAttribute('aria-label', CONFIG.traits[k]);
      Sound.star(found.size - 1);
      bear('nod');
      FX.sparkle(...center(s), 24, 3.5);
      count.textContent = found.size;
      word.textContent = CONFIG.traits[k];
      lines.forEach((l, j) => { if (found.has(j) && found.has((j + 1) % CROWN.length)) l.classList.add('on'); });
      if (found.size === CROWN.length) {
        setTimeout(() => {
          sky.classList.add('complete');
          word.textContent = 'Every star, found.';
          Sound.chime();
          bear('celebrate');
          const r = sky.getBoundingClientRect();
          CROWN.forEach(([px, py], j) => setTimeout(() => FX.sparkle(r.left + r.width * px / 100, r.top + r.height * py / 100, 16, 2.5), j * 90));
          complete(K.stars);
        }, T(700));
      }
    });
    sky.append(s);
  });
})();

/* =========================================================
   III · Seven Reasons
   ========================================================= */
(function reasons() {
  const deck = $('#deck'), count = $('#readCount');
  const OFFS = [[0, 0], [4, -2.2], [8, 1.8], [12, -1.4], [16, 2.3], [19, -1], [22, 1.3]];
  const cards = CONFIG.reasons.map((text, i) => {
    const c = document.createElement('button');
    c.type = 'button'; c.className = 'card';
    c.innerHTML = `<span class="card-head"><span class="card-no">Reason No.</span><span class="card-num">${ROMAN[i]}</span></span><span class="card-text"></span><span class="card-foot"><span>Turn the card</span><span>✦</span></span>`;
    c.querySelector('.card-text').textContent = text;
    c.setAttribute('aria-label', `Reason ${i + 1}: ${text}. Turn the card.`);
    return c;
  });
  [...cards].reverse().forEach(c => deck.append(c));
  let read = 0;
  function layout() {
    cards.slice(read).forEach((c, k) => {
      const [y, r] = OFFS[Math.min(k, OFFS.length - 1)];
      c.style.setProperty('--y', `${y}px`); c.style.setProperty('--r', `${r}deg`);
      c.classList.toggle('is-top', k === 0);
      c.tabIndex = k === 0 ? 0 : -1;
    });
  }
  cards.forEach((c, i) => c.addEventListener('click', () => {
    if (i !== read) return;
    const dir = i % 2 ? 1 : -1;
    c.style.setProperty('--gx', `${dir * 125}%`); c.style.setProperty('--gr', `${dir * 14}deg`);
    c.classList.add('gone'); c.classList.remove('is-top'); c.tabIndex = -1;
    Sound.paper();
    read++; count.textContent = read;
    layout();
    if (read < cards.length) { if (document.activeElement === c) cards[read].focus({ preventScroll: true }); }
    else { deck.classList.add('empty'); Sound.chime(); bear('celebrate'); complete(K.reasons); }
  }));
  layout();
})();

/* =========================================================
   IV · The Year Ahead
   ========================================================= */
const chosen = [];
(function yearAhead() {
  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
    compass: '<circle cx="12" cy="12" r="9.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
    moon: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z"/>',
    crown: '<path d="M3.5 17.5h17M4.5 15l-1.5-8 5 4 4-6 4 6 5-4-1.5 8z"/>',
    leaf: '<path d="M5 19c0-8.5 5.5-14 14-14 0 8.5-5.5 14-14 14zM5 19l7.5-7.5"/>'
  };
  const wrap = $('#medals'), line = $('#chosenLine');
  const medals = CONFIG.wishes.map(w => {
    const m = document.createElement('button');
    m.type = 'button'; m.className = 'medal'; m.setAttribute('aria-pressed', 'false');
    m.innerHTML = `<span class="pick" aria-hidden="true"></span><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[w.icon]}</svg><h3></h3><small></small>`;
    m.querySelector('h3').textContent = w.name;
    m.querySelector('small').textContent = w.note;
    m.addEventListener('click', () => {
      const at = chosen.indexOf(w.name);
      if (at >= 0) { chosen.splice(at, 1); Sound.select(false); }
      else if (chosen.length >= 3) { m.classList.remove('nope'); void m.offsetWidth; m.classList.add('nope'); return; }
      else { chosen.push(w.name); Sound.select(true); FX.sparkle(...center(m), 18, 3); bear('nod'); }
      paint();
    });
    m.addEventListener('animationend', () => m.classList.remove('nope'));
    wrap.append(m);
    return { m, w };
  });
  function paint() {
    medals.forEach(({ m, w }) => {
      const at = chosen.indexOf(w.name);
      m.classList.toggle('on', at >= 0);
      m.setAttribute('aria-pressed', String(at >= 0));
      m.querySelector('.pick').textContent = at >= 0 ? ROMAN[at] : '';
    });
    wrap.classList.toggle('full', chosen.length === 3);
    line.textContent = chosen.length === 0 ? 'None chosen yet'
      : chosen.length < 3 ? `${chosen.join(' · ')} — ${3 - chosen.length} more to go`
      : `${chosen.join(' · ')}`;
    if (chosen.length === 3) { if (!done[K.wishes]) bear('celebrate'); complete(K.wishes); }
  }
})();

/* =========================================================
   V · The Candles
   ========================================================= */
let gathered = 0;
(function candles() {
  const rain = $('#rain'), tray = $('#tray'), count = $('#candleCount'), TOTAL = 7;
  const slots = Array.from({ length: TOTAL }, () => { const s = document.createElement('div'); s.className = 'slot'; tray.append(s); return s; });
  let timer = 0;
  function spawn() {
    if (gathered >= TOTAL) return stop();
    if (rain.querySelectorAll('.drop').length >= 4) return;
    const d = document.createElement('button');
    d.type = 'button'; d.className = 'drop'; d.setAttribute('aria-label', 'Catch this candle');
    d.innerHTML = '<span class="sway"><i class="flame"></i><i class="stick"></i></span>';
    d.style.left = rand(12, 88) + '%';
    d.style.setProperty('--fall', (rain.clientHeight + 30) + 'px');
    d.style.setProperty('--dur', (reduced ? 8 : rand(4.4, 6)) + 's');
    d.addEventListener('pointerdown', e => { e.preventDefault(); gather(d); });
    d.addEventListener('click', () => gather(d));
    d.addEventListener('animationend', e => { if (e.animationName === 'fall') d.remove(); });
    rain.append(d);
  }
  function gather(d) {
    if (!d.isConnected || gathered >= TOTAL) return;
    const [x, y] = center(d);
    FX.sparkle(x, y - 30, 30, 4);
    d.remove();
    Sound.gather(gathered);
    bear('nod');
    slots[gathered].classList.add('filled');
    slots[gathered].innerHTML = '<i class="flame"></i><i class="stick"></i>';
    gathered++; count.textContent = gathered;
    if (gathered === TOTAL) {
      stop();
      rain.querySelectorAll('.drop').forEach(x => x.remove());
      Sound.chime();
      FX.sparkle(...center(tray), 60, 6);
      bear('celebrate');
      complete(K.candles);
    }
  }
  function start() { if (gathered >= TOTAL || timer) return; spawn(); timer = setInterval(spawn, 850); }
  function stop() { clearInterval(timer); timer = 0; }
  enter[K.candles] = start;
  leave[K.candles] = () => { stop(); rain.innerHTML = ''; };
  document.addEventListener('visibilitychange', () => { if (current !== K.candles) return; document.hidden ? stop() : start(); });
})();

/* =========================================================
   VI · The Cake
   ========================================================= */
(function cake() {
  const cakeEl = $('#cake'), row = $('#cakeCandles'), lightBtn = $('#lightBtn'), blowBtn = $('#blowBtn'), bar = $('#holdBar'), hint = $('#cakeHint');
  const C = 339.3, HOLD = 1500;
  const cks = Array.from({ length: 7 }, (_, i) => {
    const k = document.createElement('div');
    k.className = 'ck'; k.style.setProperty('--i', i);
    k.innerHTML = '<span class="fw"><i class="flame"></i></span><i class="stick"></i><span class="smoke"></span>';
    row.append(k); return k;
  });
  lightBtn.addEventListener('click', async () => {
    lightBtn.hidden = true;
    hint.textContent = 'Lighting…';
    for (let i = 0; i < cks.length; i++) { cks[i].classList.add('on'); Sound.light(i); await wait(T(230)); }
    cakeEl.classList.add('lit');
    await wait(T(400));
    hint.textContent = 'Close your eyes. Make your wish.';
    bear('say', 'Close your eyes and make a wish…', 3800);
    blowBtn.hidden = false;
  });
  let t0 = 0, raf = 0, blown = false;
  function step() {
    const p = Math.min(1, (performance.now() - t0) / HOLD);
    bar.style.strokeDashoffset = C * (1 - p);
    row.style.setProperty('--wind', p.toFixed(3));
    if (p >= 1) return finish();
    raf = requestAnimationFrame(step);
  }
  function startHold(e) {
    if (blown || t0) return;
    if (e && e.cancelable) e.preventDefault();
    t0 = performance.now(); bar.style.transition = '';
    blowBtn.classList.add('pressing'); step();
  }
  function endHold() {
    if (blown || !t0) return;
    if (performance.now() - t0 >= HOLD) { cancelAnimationFrame(raf); return finish(); }
    cancelAnimationFrame(raf); t0 = 0;
    blowBtn.classList.remove('pressing');
    bar.style.transition = 'stroke-dashoffset .45s'; bar.style.strokeDashoffset = C;
    row.style.setProperty('--wind', 0);
  }
  async function finish() {
    blown = true; t0 = 0;
    Sound.blow();
    cks.forEach(k => k.classList.add('out'));
    row.style.setProperty('--wind', 0);
    cakeEl.classList.remove('lit');
    blowBtn.hidden = true;
    hint.textContent = 'Your wish is on its way.';
    await wait(T(550));
    const r = cakeEl.getBoundingClientRect();
    FX.confetti(r.left + r.width / 2, r.top + r.height * .3, 170, 1.1);
    Sound.chime();
    bear('celebrate');
    bear('say', 'Your wish is on its way!', 3200);
    complete(K.cake);
  }
  blowBtn.addEventListener('pointerdown', startHold);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => blowBtn.addEventListener(ev, endHold));
  blowBtn.addEventListener('contextmenu', e => e.preventDefault());
  blowBtn.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold(e); });
  blowBtn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') endHold(); });
})();

/* =========================================================
   VII · The Gift
   ========================================================= */
(function gift() {
  const stage = $('#giftStage'), giftBtn = $('#gift'), body = $('#letterBody'), openBtn = $('#giftOpen'), page = stage.closest('.page');
  CONFIG.letter.forEach((t, i) => { const p = document.createElement('p'); p.textContent = t; p.style.setProperty('--i', i); body.append(p); });
  async function open(at) {
    if (stage.classList.contains('open')) return;
    stage.classList.add('open');
    if (openBtn) openBtn.hidden = true;
    Sound.unwrap();
    $('#giftHint').textContent = 'For you';
    const teddy = document.body.classList.contains('has-bear');
    const p = teddy ? bear('openGift') : null;
    if (p && p.then) await Promise.race([p, wait(2200)]); else await wait(T(900));
    let x, y;
    if (at && at.x != null) ({ x, y } = at);
    else if (teddy && window.Teddy && window.Teddy.giftScreen) ({ x, y } = window.Teddy.giftScreen());
    else [x, y] = center(giftBtn);
    FX.sparkle(x, y - 40, 60, 6);
    FX.confetti(x, y - 20, 60, .6);
    FX.hearts(x, y - 20, 16);
    await wait(T(400));
    page.classList.add('is-reading');
    stage.classList.add('reading');
    await wait(T(1600));
    complete(K.gift);
  }
  giftBtn.addEventListener('click', () => open());
  if (openBtn) openBtn.addEventListener('click', () => open());
  document.addEventListener('teddy:gift', e => { if (current === K.gift) open(e.detail); });
})();

/* Tapping the teddy: a squeak and a little burst of hearts */
document.addEventListener('teddy:poke', e => {
  Sound.init(); Sound.squeak();
  FX.hearts(e.detail.x, e.detail.y, 10);
  FX.sparkle(e.detail.x, e.detail.y, 14, 3);
});

/* Fairy-light garland along the top */
(function garland() {
  const g = $('#garland');
  if (!g) return;
  const path = g.querySelector('path'), L = path.getTotalLength(), N = 26;
  for (let i = 0; i <= N; i++) {
    const p = path.getPointAtLength(L * i / N), b = document.createElement('span');
    b.style.left = (p.x / 10) + '%'; b.style.top = p.y + 'px';
    b.style.setProperty('--d', `${-(i % 6) * 0.45}s`);
    g.append(b);
  }
})();

/* =========================================================
   The Teddy Family — four friends, four birthday wishes
   ========================================================= */
(function teddyFamily() {
  const wrap = $('#friendChips'), count = $('#friendCount'), line = $('#friendWish');
  const heard = new Set();
  const chips = CONFIG.friends.map((f, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'friend-chip';
    b.innerHTML = '<i></i><span></span>';
    b.querySelector('i').style.setProperty('--c', f.color);
    b.querySelector('span').textContent = f.name;
    b.setAttribute('aria-label', `Hear ${f.name}’s birthday wish`);
    b.addEventListener('click', () => meetFriend(i));
    wrap.append(b);
    return b;
  });
  function meetFriend(i, at) {
    const f = CONFIG.friends[i];
    if (!f) return;
    Sound.init(); Sound.select(true);
    bear('meet', i, f.wish);
    const [x, y] = at ? [at.x, at.y] : center(chips[i]);
    FX.hearts(x, y, 8);
    line.textContent = `“${f.wish}” — ${f.name}`;
    if (heard.has(i)) return;
    heard.add(i); chips[i].classList.add('heard'); count.textContent = heard.size;
    if (heard.size === CONFIG.friends.length) setTimeout(() => { bear('celebrateAll'); Sound.chime(); complete(K.friends); }, T(900));
  }
  document.addEventListener('teddy:friend', e => {
    if (current === K.friends) meetFriend(e.detail.i, e.detail);
    else { Sound.init(); Sound.squeak(); FX.hearts(e.detail.x, e.detail.y, 8); }
  });
})();

/* =========================================================
   One Big Hug — hold to hug, every teddy squeezes in
   ========================================================= */
(function bigHug() {
  const btn = $('#hugBtn'), bar = $('#hugBar'), count = $('#hugCount'), line = $('#hugLine');
  const C = 339.3, HOLD = 1800;
  let t0 = 0, raf = 0, hugs = 0, lastHeart = 0;
  function step(now) {
    const p = Math.min(1, (now - t0) / HOLD);
    bar.style.strokeDashoffset = C * (1 - p);
    if (now - lastHeart > 260) { lastHeart = now; const [x, y] = center(btn); FX.hearts(x, y - 30, 2); }
    if (p >= 1) return finish();
    raf = requestAnimationFrame(step);
  }
  function start(e) {
    if (t0) return;
    if (e && e.cancelable) e.preventDefault();
    Sound.init();
    t0 = performance.now(); bar.style.transition = '';
    btn.classList.add('pressing');
    bear('hugAll', true);
    raf = requestAnimationFrame(step);
  }
  function stop() {
    if (!t0) return;
    if (performance.now() - t0 >= HOLD) return finish();
    cancelAnimationFrame(raf); t0 = 0;
    btn.classList.remove('pressing');
    bar.style.transition = 'stroke-dashoffset .45s'; bar.style.strokeDashoffset = C;
    bear('hugAll', false);
  }
  function finish() {
    cancelAnimationFrame(raf); t0 = 0;
    btn.classList.remove('pressing');
    hugs++; count.textContent = hugs;
    bar.style.transition = 'stroke-dashoffset .6s'; bar.style.strokeDashoffset = C;
    bear('hugAll', false); bear('celebrateAll');
    Sound.chime();
    const [x, y] = center(btn);
    FX.hearts(x, y - 30, 26); FX.sparkle(x, y, 30, 4);
    line.textContent = hugs === 1 ? 'Hug delivered. Five teddies, all hugging you.' : 'Another one! You can never have too many.';
    bear('say', hugs === 1 ? 'That was the biggest hug ever!' : 'More hugs! Yay!', 3200);
    complete(K.hug);
  }
  btn.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
  btn.addEventListener('contextmenu', e => e.preventDefault());
  btn.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); });
  btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') stop(); });
})();

/* =========================================================
   The Birthday Photo — a polaroid with the whole teddy family
   ========================================================= */
(function birthdayPhoto() {
  const snap = $('#snapBtn'), fig = $('#polaroid'), img = $('#photoImg'), cap = $('#photoCap'), save = $('#photoSave'), flash = $('#flash');
  const page = snap.closest('.page');
  const dateText = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const title = NAME ? `Happy Birthday, ${NAME}` : 'Happy Birthday';
  function compose(src) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => {
        const W = 900, P = 40, ar = Math.min(1.45, Math.max(0.72, im.width / im.height));
        const IW = W - P * 2, IH = Math.round(IW / ar), H = P + IH + 190;
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const g = c.getContext('2d');
        g.fillStyle = '#fffdf9'; g.fillRect(0, 0, W, H);
        const gr = g.createLinearGradient(0, P, 0, P + IH); gr.addColorStop(0, '#fbeee6'); gr.addColorStop(1, '#f1d9cf');
        g.fillStyle = gr; g.fillRect(P, P, IW, IH);
        const sc = Math.max(IW / im.width, IH / im.height), dw = im.width * sc, dh = im.height * sc;
        g.save(); g.beginPath(); g.rect(P, P, IW, IH); g.clip(); g.drawImage(im, P + (IW - dw) / 2, P + (IH - dh) / 2, dw, dh); g.restore();
        g.textAlign = 'center';
        g.fillStyle = '#3e2618'; g.font = '64px "Pinyon Script", cursive'; g.fillText(title, W / 2, P + IH + 100);
        g.fillStyle = '#a8506a'; g.font = '500 20px Jost, sans-serif'; g.fillText(dateText.toUpperCase(), W / 2, P + IH + 148);
        res(c.toDataURL('image/jpeg', 0.92));
      };
      im.onerror = () => res(null);
      im.src = src;
    });
  }
  snap.addEventListener('click', async () => {
    if (snap.disabled) return;
    snap.disabled = true;
    Sound.init();
    bear('photoPose');
    for (const n of ['3', '2', '1']) { bear('say', n + '…', 900); Sound.select(true); await wait(T(800)); }
    bear('say', 'Say “cheese”!', 1600);
    await wait(T(300));
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    Sound.paper();
    const raw = window.Teddy && window.Teddy.snapshot ? window.Teddy.snapshot() : null;
    const out = raw ? await compose(raw) : null;
    bear('photoRelax'); bear('celebrateAll');
    cap.textContent = `${title} · ${dateText}`;
    if (out) { img.src = out; save.href = out; save.hidden = false; cap.hidden = true; }
    else { img.removeAttribute('src'); cap.hidden = false; }
    fig.hidden = false; page.classList.add('has-photo');
    snap.textContent = 'Take another';
    snap.disabled = false;
    complete(K.photo);
  });
})();

/* =========================================================
   VIII · The Celebration
   ========================================================= */
(function finale() {
  const chips = $('#finalWishes');
  let show = [];
  const clear = () => { show.forEach(clearTimeout); show = []; };
  function volley(n, gap) { for (let i = 0; i < n; i++) show.push(setTimeout(() => FX.firework(), i * gap + rand(0, gap * .5))); }
  enter[K.finale] = () => {
    chips.textContent = '';
    (chosen.length ? chosen : ['Joy', 'Love', 'Wonder']).forEach(w => { const s = document.createElement('span'); s.className = 'chip'; s.textContent = w; chips.append(s); });
    complete(K.finale);
    clear();
    if (!reduced) volley(9, 650);
    show.push(setTimeout(() => FX.confetti(FX.W / 2, FX.H * .35, 200, 1.4), 400));
    show.push(setTimeout(() => FX.hearts(FX.W / 2, FX.H * .5, 24), 1200));
    show.push(setTimeout(() => Sound.song(), 900));
  };
  leave[K.finale] = clear;
  $('#fireBtn').addEventListener('click', () => volley(6, 260));
  $('#songBtn').addEventListener('click', () => { if (!Sound.on) { Sound.toggle(); paintSound(); } Sound.init(); Sound.song(); });
  $('#replayBtn').addEventListener('click', () => go(0));
})();

/* ---------- Start ---------- */
go(0);
const reveal = () => document.body.classList.add('ready');
(document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, wait(1800)]) : wait(300)).then(reveal);
})();
