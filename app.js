'use strict';
/* =========================================================
   Pianista — esercizi di pianoforte da spartiti
   Vanilla JS, nessuna dipendenza (tranne pdf.js, caricato solo
   quando importi un PDF).
   ========================================================= */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const fmt = sec => { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
const fmtMin = sec => sec < 60 ? `${Math.round(sec)} s` : sec < 3600 ? `${Math.round(sec / 60)} min` : `${Math.floor(sec / 3600)} h ${Math.round(sec % 3600 / 60)} min`;
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const VERSION = '0.8'; // aumentare a ogni modifica
const root = $('#app');

/* ---------- icone ---------- */
const P = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path class="f" d="M8 5l11 7-11 7z"/>',
  pause: '<path d="M9 5v14M15 5v14" stroke-width="3.2"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  reset: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M4 17l5-4 4 3 3-2 4 3"/>',
  crop: '<path d="M7 3v14h14M3 7h14v14"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5"/>',
  vol: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',
  keys: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M10.64 5v14M5.21 13v6M7.93 13v6M13.36 13v6M16.07 13v6M18.79 13v6" stroke-width="1.3"/><g fill="currentColor" stroke="none"><rect x="4.3" y="5" width="1.8" height="8" rx=".5"/><rect x="7" y="5" width="1.8" height="8" rx=".5"/><rect x="12.45" y="5" width="1.8" height="8" rx=".5"/><rect x="15.15" y="5" width="1.8" height="8" rx=".5"/><rect x="17.9" y="5" width="1.8" height="8" rx=".5"/></g>',
  fwd: '<path d="M9 18l6-6-6-6"/>',
  chev: '<path d="M6 9l6 6 6-6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n].replace('class="f" ', 'fill="currentColor" stroke="none" ')}</svg>`;

/* ---------- toast ---------- */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
}

/* =========================================================
   Database (IndexedDB, con ripiego in memoria)
   ========================================================= */
const DB = (() => {
  const mem = { ex: new Map(), blobs: new Map(), sessions: new Map(), kv: new Map() };
  let memSeq = 1, dbp = null, useMem = false;
  function open() {
    if (useMem) return Promise.reject(new Error('mem'));
    return dbp || (dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open('pianista', 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          d.createObjectStore('ex', { keyPath: 'id' });
          d.createObjectStore('blobs');
          d.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
          d.createObjectStore('kv');
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.onblocked = () => rej(new Error('blocked'));
      } catch (e) { rej(e); }
    }).catch(e => { useMem = true; console.warn('IndexedDB non disponibile, uso la memoria', e); throw e; }));
  }
  async function run(store, mode, fn, memFn) {
    try {
      const d = await open();
      return await new Promise((res, rej) => {
        const t = d.transaction(store, mode);
        const rq = fn(t.objectStore(store));
        t.oncomplete = () => res(rq ? rq.result : undefined);
        t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
      });
    } catch (e) { if (useMem) return memFn(); throw e; }
  }
  return {
    all: s => run(s, 'readonly', st => st.getAll(), () => [...mem[s].values()]),
    get: (s, k) => run(s, 'readonly', st => st.get(k), () => mem[s].get(k)),
    put: (s, v, k) => run(s, 'readwrite', st => (k === undefined ? st.put(v) : st.put(v, k)), () => {
      if (s === 'sessions') { v.id = v.id || memSeq++; mem[s].set(v.id, v); return v.id; }
      if (s === 'ex') { mem[s].set(v.id, v); return v.id; }
      mem[s].set(k, v); return k;
    }),
    del: (s, k) => run(s, 'readwrite', st => st.delete(k), () => mem[s].delete(k)),
  };
})();

/* =========================================================
   Stato
   ========================================================= */
const S = {
  cats: [], exs: [], sessions: [], catalog: null,
  settings: { bpm: 80, meter: '4/4', vol: 0.8, mode: 'down', minutes: 5, zoom: 100 },
  filter: 'all', q: '', view: 'library', cur: null,
};
const saveSettings = debounce(() => DB.put('kv', S.settings, 'settings').catch(() => {}), 400);
const saveCats = () => DB.put('kv', S.cats, 'cats').catch(() => {});
const saveEx = ex => DB.put('ex', ex).catch(() => {});
const saveExSoon = debounce(ex => saveEx(ex), 500);

async function load() {
  Object.assign(S.settings, (await DB.get('kv', 'settings').catch(() => null)) || {});
  delete S.settings.beats; delete S.settings.accent; // vecchie opzioni, sostituite da "meter"
  if (!METERS[S.settings.meter]) S.settings.meter = '4/4';
  let cats = await DB.get('kv', 'cats').catch(() => null);
  let catalog = null;
  try { const r = await fetch('catalog.json'); if (r.ok) catalog = await r.json(); } catch (e) { /* offline alla prima apertura */ }
  S.catalog = catalog;
  if (!cats) {
    cats = catalog ? catalog.categories.map(c => ({ ...c })) : [{ id: 'altro', name: 'Altro' }];
    await DB.put('kv', cats, 'cats');
  }
  if (catalog) {
    const seeded = (await DB.get('kv', 'seeded').catch(() => null)) || [];
    const [W, H] = catalog.pageSize;
    for (const e of catalog.exercises) {
      if (seeded.includes(e.id)) continue;
      await DB.put('ex', {
        id: e.id, title: e.title, cat: e.cat, num: e.num, builtin: true, fav: false, bpm: null, notes: '',
        order: e.num, created: 0,
        pages: e.pages.map(([o, l]) => ({ t: 'pack', o, l, w: W, h: H })),
        thumb: { t: 'pack', o: e.thumb[0], l: e.thumb[1] },
        sections: e.sections || [],
      });
      seeded.push(e.id);
    }
    await DB.put('kv', seeded, 'seeded');
  }
  // migrazione v2: nuove categorie (vale anche per i dati già salvati sul dispositivo)
  if (((await DB.get('kv', 'migrated').catch(() => 0)) || 0) < 2) {
    const rename = (id, from, to) => { const c = cats.find(x => x.id === id); if (c && c.name === from) c.name = to; };
    rename('triadi', 'Triadi e arpeggi', 'Accordi e arpeggi');
    rename('armoniz', 'Armonizzazione', 'Armonizzazione scale');
    const hasT = cats.some(c => c.id === 'triadi'), hasS = cats.some(c => c.id === 'scale');
    for (const ex of await DB.all('ex')) {
      let ch = false;
      if (hasT && ex.cat === 'quarte') { ex.cat = 'triadi'; ch = true; }
      if (hasS && ex.id === 'b21' && ex.cat !== 'scale') { ex.cat = 'scale'; ch = true; }
      if (ch) await DB.put('ex', ex);
    }
    if (hasT) cats = cats.filter(c => c.id !== 'quarte');
    await DB.put('kv', cats, 'cats'); await DB.put('kv', 2, 'migrated');
  }
  // migrazione v3: tonalità/varianti per gli esercizi del libro già salvati sul dispositivo
  const catVer = catalog ? (catalog.version || 1) : 0;
  if (catalog && ((await DB.get('kv', 'catver').catch(() => 0)) || 0) < catVer) {
    for (const e of catalog.exercises) {
      const ex = await DB.get('ex', e.id);
      if (ex) {
        ex.sections = e.sections || [];
        if (ex.builtin) { const [pw, ph] = catalog.pageSize; ex.pages = e.pages.map(([o, l]) => ({ t: 'pack', o, l, w: pw, h: ph })); }
        await DB.put('ex', ex);
      }
    }
    await DB.put('kv', catVer, 'catver');
  }
  S.cats = cats;
  S.exs = await DB.all('ex');
  S.sessions = await DB.all('sessions');
}

/* ---------- immagini: pacchetto degli spartiti + blob dell'utente ---------- */
let packP = null;
const getPack = () => packP || (packP = fetch('spartiti.pack').then(r => {
  if (!r.ok) throw new Error('pack ' + r.status);
  return r.arrayBuffer();
}).catch(e => { packP = null; throw e; }));
const urlCache = new Map();
async function packURL(o, l) {
  const key = o + ':' + l;
  if (urlCache.has(key)) return urlCache.get(key);
  const buf = await getPack();
  const u = URL.createObjectURL(new Blob([buf.slice(o, o + l)], { type: 'image/webp' }));
  urlCache.set(key, u); return u;
}
async function blobURL(k) {
  if (urlCache.has(k)) return urlCache.get(k);
  const b = await DB.get('blobs', k);
  if (!b) return '';
  const u = URL.createObjectURL(b); urlCache.set(k, u); return u;
}
const refURL = r => (r.t === 'pack' ? packURL(r.o, r.l) : blobURL(r.k));

const statsFor = id => {
  let sec = 0, n = 0;
  for (const s of S.sessions) if (s.ex === id) { sec += s.sec; n++; }
  return { sec, n };
};
const todaySec = () => {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  return S.sessions.reduce((a, s) => a + (s.ts >= d0.getTime() ? s.sec : 0), 0);
};
const catName = id => (S.cats.find(c => c.id === id) || {}).name || 'Senza categoria';

/* =========================================================
   Metronomo (Web Audio, scheduler con lookahead)
   ========================================================= */
let silentEl = null;
function keepAudioAlive() {
  // iOS: fa suonare il Web Audio anche con l'interruttore silenzioso
  try {
    if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; }
    if (navigator.maxTouchPoints > 1 && !silentEl) {
      const n = 800, b = new ArrayBuffer(44 + n), v = new DataView(b);
      const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true);
      v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
      v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
      for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
      silentEl = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
      silentEl.loop = true; silentEl.volume = 0.01;
    }
    if (silentEl) silentEl.play().catch(() => {});
  } catch (e) { /* ignora */ }
}

/* Tempi disponibili. Livelli: 3 = forte, 2 = medio, 1 = debole.
   In 6/8 e 12/8 ogni click corrisponde a una croma. */
const METERS = {
  '1': { label: '1 beat', pat: [3] },
  '2/4': { label: '2/4', pat: [3, 1] },
  '3/4': { label: '3/4', pat: [3, 1, 1] },
  '4/4': { label: '4/4', pat: [3, 1, 2, 1] },
  '6/8': { label: '6/8', pat: [3, 1, 1, 2, 1, 1] },
  '12/8': { label: '12/8', pat: [3, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1] },
};

const Metro = {
  ctx: null, running: false, bpm: 80, meter: '4/4', vol: 0.8,
  get pat() { return METERS[this.meter].pat; },
  get beats() { return this.pat.length; },
  next: 0, beat: 0, iv: null, queue: [], raf: 0, count: 0, onBeat: null, onState: null,
  prepare() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC({ latencyHint: 'interactive' });
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
    keepAudioAlive();
    return true;
  },
  start() {
    if (this.running || !this.prepare()) return;
    this.running = true; this.beat = 0; this.queue = [];
    this.next = this.ctx.currentTime + 0.08;
    this.iv = setInterval(() => this.tick(), 25);
    this.tick();
    const loop = () => {
      if (!this.running) return;
      const now = this.ctx.currentTime;
      while (this.queue.length && this.queue[0].t <= now) { const q = this.queue.shift(); this.onBeat && this.onBeat(q.b); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    this.onState && this.onState();
  },
  stop() {
    if (!this.running) return;
    this.running = false; clearInterval(this.iv); cancelAnimationFrame(this.raf); this.queue = [];
    this.onState && this.onState();
  },
  tick() {
    while (this.next < this.ctx.currentTime + 0.12) {
      this.click(this.next, this.beat);
      this.queue.push({ t: this.next, b: this.beat });
      this.next += 60 / this.bpm;
      this.beat = (this.beat + 1) % this.beats;
    }
  },
  click(t, b) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    const lv = this.pat[b] || 1;
    o.type = 'triangle'; o.frequency.value = { 3: 1568, 2: 1175, 1: 880 }[lv];
    const vol = Math.max(0.001, this.vol * { 3: 1, 2: 0.75, 1: 0.5 }[lv]);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.09);
    this.count++;
  },
  beep(times = 3) {
    if (!this.prepare()) return;
    const c = this.ctx, t0 = c.currentTime + 0.05;
    for (let i = 0; i < times; i++) {
      const o = c.createOscillator(), g = c.createGain(), t = t0 + i * 0.28, last = i === times - 1;
      o.type = 'sine'; o.frequency.value = last ? 1318 : 880;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (last ? 0.6 : 0.18));
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.7);
    }
  },
};

/* ---------- schermo sempre acceso durante l'esercizio ---------- */
let wl = null;
async function wakeLock(on) {
  try {
    if (on && 'wakeLock' in navigator && !wl) {
      wl = await navigator.wakeLock.request('screen');
      wl.addEventListener('release', () => { wl = null; });
    } else if (!on && wl) { await wl.release(); wl = null; }
  } catch (e) { /* non supportato */ }
}

/* =========================================================
   Timer (conto alla rovescia / cronometro)
   ========================================================= */
const Timer = {
  mode: 'down', target: 300, acc: 0, t0: 0, running: false, iv: null, flushed: 0, done: false, onChange: null,
  get elapsed() { return this.acc + (this.running ? Date.now() - this.t0 : 0); },
  get shown() { return this.mode === 'down' ? Math.max(0, this.target * 1000 - this.elapsed) : this.elapsed; },
  start() {
    if (this.running) return;
    Metro.prepare(); // sblocca l'audio dentro il gesto dell'utente
    if (this.done) { this.acc = 0; this.flushed = 0; this.done = false; }
    this.t0 = Date.now(); this.running = true;
    this.iv = setInterval(() => this.tick(), 200);
    this.onChange && this.onChange();
  },
  pause() {
    if (!this.running) return;
    this.acc += Date.now() - this.t0; this.running = false; clearInterval(this.iv);
    this.onChange && this.onChange();
  },
  tick() {
    if (this.mode === 'down' && this.elapsed >= this.target * 1000) {
      this.pause(); this.acc = this.target * 1000; this.done = true;
      Metro.stop(); Metro.beep(3); flushSession();
    }
    this.onChange && this.onChange();
  },
  async reset() { this.pause(); await flushSession(); this.acc = 0; this.flushed = 0; this.done = false; this.onChange && this.onChange(); },
  hardReset() { this.pause(); this.acc = 0; this.flushed = 0; this.done = false; },
};

async function flushSession() {
  const ex = S.cur; if (!ex) return;
  const ms = Timer.elapsed - Timer.flushed;
  if (ms < 5000) return;
  Timer.flushed += ms;
  const rec = { ex: ex.id, ts: Date.now(), sec: Math.round(ms / 1000), bpm: Metro.bpm };
  try { const id = await DB.put('sessions', rec); if (id !== undefined) rec.id = id; } catch (e) { /* ignora */ }
  S.sessions.push(rec);
  toast(`Sessione salvata: ${fmt(rec.sec)} a ${rec.bpm} BPM`);
  const cl = $('.ptitle .cat'); if (cl) cl.innerHTML = catLine(ex);
}

/* =========================================================
   Modali
   ========================================================= */
function modal(html, { sticky = false, cls = '' } = {}) {
  const el = document.createElement('div');
  el.className = 'overlay';
  el.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(el); document.body.classList.add('noscroll');
  const api = {
    el, box: el.firstElementChild,
    close() { el.remove(); if (!$('.overlay')) document.body.classList.remove('noscroll'); api.onClose && api.onClose(); },
    q: s => $(s, el),
  };
  if (!sticky) el.addEventListener('click', e => { if (e.target === el) api.close(); });
  return api;
}

/* =========================================================
   LIBRERIA
   ========================================================= */
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const byOrder = (a, b) => (a.order || 0) - (b.order || 0);

function renderHome() {
  S.view = 'home'; S.cur = null;
  const showHint = isIOS && !standalone && !S.hintDismissed, t = todaySec();
  root.innerHTML = `
  <div class="home">
    <header class="home-head">
      <div><h1>Pianoforte Moderno <span class="ver">${VERSION}</span></h1>
        <p class="sub">${t ? `Oggi hai studiato ${fmtMin(t)}` : 'Buon studio!'}</p></div>
      <button class="iconbtn settings" data-act="settings" aria-label="Impostazioni">${ic('gear')}</button>
    </header>
    ${showHint ? `<div class="hint"><span>Per usarla come app a schermo intero, anche offline: tocca <b>Condividi</b> → <b>Aggiungi alla schermata Home</b>.</span><button class="iconbtn" data-act="hint" aria-label="Chiudi">${ic('x')}</button></div>` : ''}
    <nav class="tiles" aria-label="Sezioni">
      <button class="tile" data-act="go-ex"><span class="tile-ic">${ic('keys')}</span><span class="tile-name">Esercizi</span></button>
    </nav>
  </div>`;
}

function renderLibrary() {
  S.view = 'library'; S.cur = null;
  root.innerHTML = `
  <div class="lib">
    <header class="lib-head">
      <div class="lib-title"><button class="back" data-act="home" aria-label="Torna alla home">${ic('back')} Home</button><h1>Esercizi</h1></div>
      <label class="search"><input id="q" type="search" placeholder="Cerca esercizio" value="${esc(S.q)}" aria-label="Cerca esercizio"></label>
    </header>
    <nav class="chips" id="chips"></nav>
    <div id="list"></div>
  </div>`;
  $('#q').addEventListener('input', e => { S.q = e.target.value; renderList(); });
  renderList();
}

function renderList() {
  if (S.filter !== 'all' && S.filter !== 'fav' && !S.cats.some(c => c.id === S.filter)) S.filter = 'all';
  $('#chips').innerHTML =
    `<button class="chip ${S.filter === 'all' ? 'on' : ''}" data-act="chip" data-v="all">Tutti</button>` +
    `<button class="chip ${S.filter === 'fav' ? 'on' : ''}" data-act="chip" data-v="fav">★ Preferiti</button>` +
    S.cats.map(c => `<button class="chip ${S.filter === c.id ? 'on' : ''}" data-act="chip" data-v="${esc(c.id)}">${esc(c.name)}</button>`).join('');

  const q = norm(S.q);
  let list = S.exs.filter(e => !q || norm(e.title + ' ' + (e.notes || '')).includes(q));
  if (S.filter === 'fav') list = list.filter(e => e.fav);
  else if (S.filter !== 'all') list = list.filter(e => e.cat === S.filter);
  list.sort(byOrder);

  let groups = [];
  if (S.filter === 'all' || S.filter === 'fav') {
    const used = new Set();
    for (const c of S.cats) {
      const items = list.filter(e => e.cat === c.id);
      if (items.length) { groups.push({ name: c.name, items }); items.forEach(i => used.add(i.id)); }
    }
    const rest = list.filter(e => !used.has(e.id));
    if (rest.length) groups.push({ name: 'Senza categoria', items: rest });
  } else if (list.length) groups = [{ name: catName(S.filter), items: list }];

  const card = e => `<article class="card" data-act="open" data-id="${e.id}" tabindex="0" role="button" aria-label="Apri ${esc(e.title)}">
      <h3>${esc(e.title)}</h3>
      <button class="star ${e.fav ? 'on' : ''}" data-act="fav" data-id="${e.id}" aria-label="Preferito" aria-pressed="${!!e.fav}">${ic('star')}</button></article>`;
  $('#list').innerHTML = groups.length
    ? groups.map(g => `<section class="group"><h2>${esc(g.name)} <small>${g.items.length}</small></h2><div class="grid">${g.items.map(card).join('')}</div></section>`).join('')
    : `<div class="empty">${S.filter === 'fav' ? 'Nessun preferito: tocca la stella su un esercizio.' : q ? 'Nessun esercizio corrisponde alla ricerca.' : 'Nessun esercizio in questa categoria.'}</div>`;
}

root.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  if (act === 'fav') {
    e.stopPropagation();
    const ex = S.exs.find(x => x.id === id); ex.fav = !ex.fav; saveEx(ex);
    if (S.view === 'library') renderList(); else syncPracticeBar();
  } else if (act === 'chip') { S.filter = el.dataset.v; renderList(); }
  else if (act === 'open') openPractice(id);
  else if (act === 'go-ex') { history.pushState({ v: 'lib' }, ''); renderLibrary(); }
  else if (act === 'home') history.back();
  else if (act === 'settings') openSettings();
  else if (act === 'hint') { S.hintDismissed = true; DB.put('kv', true, 'hintDismissed').catch(() => {}); renderHome(); }
});
root.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card')) { e.preventDefault(); openPractice(e.target.dataset.id); }
});

/* =========================================================
   VISTA DI STUDIO
   ========================================================= */
const statsText = ex => {
  const st = statsFor(ex.id);
  return st.n ? `Su questo esercizio: ${fmtMin(st.sec)} in ${st.n} ${st.n === 1 ? 'sessione' : 'sessioni'}` : 'Nessuna sessione registrata';
};
const PRESETS = [2, 5, 10, 15];
const catLine = ex => { const st = statsFor(ex.id); return esc(catName(ex.cat)) + (st.n ? ` · ${fmtMin(st.sec)} di studio` : ''); };

/* ---------- sezioni (tonalità / varianti) ---------- */
const secs = ex => (ex.sections && ex.sections.length > 1 ? ex.sections : null);
const KIND = { variante: ['variante', 'varianti'], 'tonalità': ['tonalità', 'tonalità'], sezione: ['sezione', 'sezioni'] };
const secKind = ex => {
  const t = secs(ex)[0].t;
  return /^Variante/i.test(t) ? 'variante' : (/(maggiore|minore)$/i.test(t) && !/II-V-I/.test(t) ? 'tonalità' : 'sezione');
};
function secBarHTML(ex) {
  if (!secs(ex)) return '';
  return `<div class="secbar" id="secbar">
    <button class="iconbtn" data-s="prev" aria-label="Precedente">${ic('back')}</button>
    <button class="secpick" data-s="pick" aria-haspopup="dialog"><span id="secName"></span><small id="secPos"></small>${ic('chev')}</button>
    <button class="iconbtn" data-s="next" aria-label="Successiva">${ic('fwd')}</button>
    <button class="btn" data-s="all" id="secAll"></button>
  </div>`;
}
function syncSecBar() {
  const ex = S.cur, ss = ex && secs(ex); if (!ss || !$('#secbar')) return;
  const k = KIND[secKind(ex)], all = !!ex.secAll, i = clamp(ex.sec || 0, 0, ss.length - 1);
  $('#secName').textContent = all ? `Tutte le ${k[1]}` : ss[i].t;
  $('#secPos').textContent = all ? String(ss.length) : `${i + 1}/${ss.length}`;
  $('[data-s=prev]').disabled = all || i === 0;
  $('[data-s=next]').disabled = all || i === ss.length - 1;
  $('#secAll').textContent = all ? 'Una alla volta' : 'Mostra tutte';
}
function setSection(i) {
  const ex = S.cur, ss = ex && secs(ex); if (!ss) return;
  ex.sec = clamp(i, 0, ss.length - 1); ex.secAll = false; saveExSoon(ex);
  renderSheet(); syncSecBar();
}
function toggleAllSections() {
  const ex = S.cur; if (!ex || !secs(ex)) return;
  ex.secAll = !ex.secAll; saveExSoon(ex); renderSheet(); syncSecBar();
}
function openSecPicker() {
  const ex = S.cur, ss = ex && secs(ex); if (!ss) return;
  const kind = secKind(ex), cur = clamp(ex.sec || 0, 0, ss.length - 1);
  const m = modal(`<h2>Scegli ${kind === 'tonalità' ? 'la tonalità' : kind === 'variante' ? 'la variante' : 'la sezione'}</h2>
    <div class="secgrid">${ss.map((s, i) => `<button class="btn ${!ex.secAll && i === cur ? 'primary' : ''}" data-i="${i}">${esc(s.t)}</button>`).join('')}</div>
    <div class="actions"><button class="btn" id="spAll">Mostra tutte</button><button class="btn" id="spClose">Chiudi</button></div>`);
  m.box.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { m.close(); setSection(+b.dataset.i); } });
  m.q('#spAll').onclick = () => { m.close(); if (!ex.secAll) toggleAllSections(); };
  m.q('#spClose').onclick = m.close;
}
function pageBlock(ex, i, y0 = 0, y1 = 1) {
  const p = ex.pages[i], w = p.w || 1511, h = p.h || 2126, f = y1 - y0, full = y0 === 0 && y1 === 1;
  return `<div class="pg ${full ? '' : 'crop'}" data-i="${i}" style="aspect-ratio:${w}/${(h * f).toFixed(1)}"><img alt="Pagina ${i + 1} di ${ex.pages.length}" decoding="async"${full ? '' : ` style="top:${(-y0 / f * 100).toFixed(3)}%"`}></div>`;
}
function updPgInd() {
  const ind = $('#pgind'), sheet = $('#sheet'), ex = S.cur; if (!ind || !sheet || !ex) return;
  const pgs = $$('.pg');
  if ((secs(ex) && !ex.secAll) || pgs.length < 2) { ind.textContent = ''; return; }
  const r = sheet.getBoundingClientRect(), mid = r.top + r.height * 0.4; let cur = 0;
  pgs.forEach((p, i) => { if (p.getBoundingClientRect().top <= mid) cur = i; });
  ind.textContent = `Pag. ${cur + 1}/${pgs.length}`;
}
function renderSheet() {
  const ex = S.cur, ss = secs(ex), sheet = $('#sheet'), box = $('#pages'); if (!ex || !box) return;
  let html = ex.notes ? `<div class="notes">${esc(ex.notes)}</div>` : '';
  if (ss && !ex.secAll) {
    const s = ss[clamp(ex.sec || 0, 0, ss.length - 1)];
    html += s.parts.map(([i, y0, y1]) => pageBlock(ex, i, y0, y1)).join('');
  } else html += ex.pages.map((_, i) => pageBlock(ex, i)).join('');
  box.innerHTML = html;
  sheet.scrollTop = 0; sheet.scrollLeft = 0;
  if (S.io) S.io.disconnect();
  const io = new IntersectionObserver(entries => {
    for (const en of entries) if (en.isIntersecting) {
      const i = +en.target.dataset.i, img = $('img', en.target);
      refURL(ex.pages[i]).then(u => { if (u && !img.src) img.src = u; })
        .catch(() => en.target.insertAdjacentHTML('beforeend', '<p class="empty">Immagine non disponibile</p>'));
      io.unobserve(en.target);
    }
  }, { root: sheet, rootMargin: '200% 0px' });
  $$('.pg', box).forEach(p => io.observe(p));
  S.io = io; updPgInd();
}

function practiceHTML(ex) {
  return `
  <div class="practice" style="--zoom:${S.settings.zoom}">
    <header class="pbar">
      <button class="back" data-p="back" aria-label="Torna agli esercizi">${ic('back')} Esercizi</button>
      <div class="ptitle"><span class="cat">${catLine(ex)}</span><h2>${esc(ex.title)}</h2></div>
      <span class="pgind" id="pgind"></span>
      <button class="iconbtn zoom" data-p="zout" aria-label="Riduci spartito">A−</button>
      <button class="iconbtn zoom" data-p="zin" aria-label="Ingrandisci spartito">A+</button>
      <button class="iconbtn" id="pfav" data-act="fav" data-id="${ex.id}" aria-label="Preferito">${ic('star')}</button>
      <button class="iconbtn" data-p="edit" aria-label="Modifica esercizio">${ic('more')}</button>
    </header>
    ${secBarHTML(ex)}
    <div class="pbody">
      <div class="sheet" id="sheet"><div class="pages" id="pages"></div></div>
      <div class="dock" id="dock">
        <section class="pcard metro">
          <div class="row between"><h4>Metronomo</h4><button class="pill" id="mTap">Tap tempo</button></div>
          <div class="mrow">
            <button class="round sm" id="bpmM" aria-label="Rallenta">${ic('minus')}</button>
            <div class="bpm"><input id="bpmIn" type="number" inputmode="numeric" min="30" max="240" aria-label="Battiti al minuto"><small>BPM</small></div>
            <button class="round sm" id="bpmP" aria-label="Accelera">${ic('plus')}</button>
            <span class="grow"></span>
            <button class="playbtn" id="mPlay" aria-label="Avvia metronomo"></button>
          </div>
          <div class="mrow2"><input id="bpmR" type="range" min="30" max="240" aria-label="Tempo"><div class="volrow">${ic('vol')}<input id="vol" type="range" min="0.1" max="1" step="0.05" aria-label="Volume"></div></div>
          <div class="mrow3"><div class="dots" id="dots"></div>
            <div class="seg" id="beatSeg" role="group" aria-label="Tempo">${Object.entries(METERS).map(([k, m]) => `<button data-b="${k}">${m.label}</button>`).join('')}</div></div>
        </section>
        <section class="pcard timer">
          <div class="row between"><h4 id="tTitle">Timer</h4>
            <div class="seg" id="modeSeg"><button data-m="down">Timer</button><button data-m="up">Cronometro</button></div></div>
          <div class="bpmrow">
            <button class="round sm" id="tM" aria-label="Meno un minuto">${ic('minus')}</button>
            <div class="time" id="tDisp">5:00</div>
            <button class="round sm" id="tP" aria-label="Più un minuto">${ic('plus')}</button>
          </div>
          <div class="bar"><i id="tBar"></i></div>
          <div class="presets" id="presets">${PRESETS.map(m => `<button data-min="${m}">${m} min</button>`).join('')}</div>
          <div class="row">
            <button class="btn" id="tReset" style="flex:none">${ic('reset')} Azzera</button>
            <button class="btn primary tplay" id="tPlay"></button>
          </div>
        </section>
        <button class="go" id="goAll"></button>
      </div>
    </div>
  </div>`;
}

function openPractice(id) {
  const ex = S.exs.find(e => e.id === id); if (!ex) return;
  S.cur = ex; S.view = 'practice';
  Timer.hardReset(); Metro.stop();
  Metro.bpm = ex.bpm || S.settings.bpm || 80;
  Metro.meter = METERS[S.settings.meter] ? S.settings.meter : '4/4'; Metro.vol = S.settings.vol;
  Timer.mode = S.settings.mode; Timer.target = (S.settings.minutes || 5) * 60;
  history.pushState({ v: 'practice' }, '');
  root.innerHTML = practiceHTML(ex);
  window.scrollTo(0, 0);
  bindPractice(ex);
}

function syncPracticeBar() {
  const b = $('#pfav'); if (!b || !S.cur) return;
  b.classList.toggle('on', !!S.cur.fav); b.setAttribute('aria-pressed', !!S.cur.fav);
}

function buildDots() {
  const d = $('#dots'); if (!d) return;
  d.innerHTML = Metro.pat.map(lv => `<span class="dot l${lv}"></span>`).join('');
}
function syncMetro() {
  if (!$('#bpmIn')) return;
  $('#bpmIn').value = Metro.bpm; $('#bpmR').value = Metro.bpm; $('#vol').value = Metro.vol;
  const run = Metro.running;
  $('#mPlay').innerHTML = ic(run ? 'stop' : 'play'); $('#mPlay').classList.toggle('running', run);
  $('#mPlay').setAttribute('aria-label', run ? 'Ferma metronomo' : 'Avvia metronomo');
  $$('#beatSeg button').forEach(b => b.classList.toggle('on', b.dataset.b === Metro.meter));
  syncGo();
}
function syncTimer() {
  const d = $('#tDisp'); if (!d) return;
  const down = Timer.mode === 'down';
  d.textContent = fmt(down ? Math.ceil(Timer.shown / 1000) : Math.floor(Timer.shown / 1000));
  d.classList.toggle('done', Timer.done);
  $('#tBar').style.width = (down ? Math.min(100, Timer.elapsed / (Timer.target * 10)) : 0) + '%';
  const nm = down ? 'timer' : 'cronometro';
  $('#tTitle').textContent = down ? 'Timer' : 'Cronometro';
  const lbl = Timer.running ? `Pausa ${nm}` : Timer.done ? `Riavvia ${nm}` : Timer.elapsed > 0 ? `Riprendi ${nm}` : `Avvia ${nm}`;
  $('#tPlay').innerHTML = `${ic(Timer.running ? 'pause' : 'play')} ${lbl}`; $('#tPlay').classList.toggle('running', Timer.running);
  $('#tPlay').setAttribute('aria-label', lbl);
  $$('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.m === Timer.mode));
  $('#presets').style.display = down ? '' : 'none';
  $('#tM').style.visibility = $('#tP').style.visibility = down ? 'visible' : 'hidden';
  $$('#presets button').forEach(b => b.classList.toggle('on', +b.dataset.min * 60 === Timer.target));
  syncGo();
}
function syncGo() {
  const g = $('#goAll'); if (!g) return;
  const any = Timer.running || Metro.running;
  g.classList.toggle('running', any);
  g.innerHTML = any ? `${ic('stop')} Ferma tutto` : `${ic('play')} Avvia ${Timer.mode === 'down' ? 'timer' : 'cronometro'} + metronomo`;
  wakeLock(any);
}

function setBpm(v, quiet) {
  Metro.bpm = clamp(Math.round(+v || Metro.bpm), 30, 240);
  S.settings.bpm = Metro.bpm; saveSettings();
  if (S.cur) { S.cur.bpm = Metro.bpm; saveExSoon(S.cur); }
  if (!quiet) syncMetro();
}
function hold(el, fn) {
  let t, iv; const stop = () => { clearTimeout(t); clearInterval(iv); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); fn(); t = setTimeout(() => { iv = setInterval(fn, 90); }, 450); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, stop));
}

function bindPractice(ex) {
  const sheet = $('#sheet');
  if (secs(ex)) { ex.sec = clamp(ex.sec || 0, 0, secs(ex).length - 1); syncSecBar(); }
  renderSheet(); // pagine o sezione scelta, con caricamento lazy
  let rafP = 0; sheet.addEventListener('scroll', () => { cancelAnimationFrame(rafP); rafP = requestAnimationFrame(updPgInd); }, { passive: true });
  syncPracticeBar();

  // barra delle sezioni
  const sb = $('#secbar');
  if (sb) sb.addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b || b.disabled) return;
    const a = b.dataset.s;
    if (a === 'prev') setSection((ex.sec || 0) - 1);
    else if (a === 'next') setSection((ex.sec || 0) + 1);
    else if (a === 'pick') openSecPicker();
    else if (a === 'all') toggleAllSections();
  });

  // barra superiore
  $('.practice').addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const a = b.dataset.p;
    if (a === 'back') history.back();
    else if (a === 'zin' || a === 'zout') {
      S.settings.zoom = clamp(S.settings.zoom + (a === 'zin' ? 15 : -15), 70, 220); saveSettings();
      $('.practice').style.setProperty('--zoom', S.settings.zoom);
    } else if (a === 'edit') openEdit(ex);
  });

  // metronomo
  Metro.onBeat = b => { const d = $$('#dots .dot')[b]; if (d) { d.classList.remove('on'); void d.offsetWidth; d.classList.add('on'); } };
  Metro.onState = syncMetro;
  hold($('#bpmM'), () => setBpm(Metro.bpm - 1));
  hold($('#bpmP'), () => setBpm(Metro.bpm + 1));
  $('#bpmR').addEventListener('input', e => setBpm(e.target.value));
  $('#bpmIn').addEventListener('change', e => setBpm(e.target.value));
  $('#bpmIn').addEventListener('focus', e => e.target.select());
  $('#vol').addEventListener('input', e => { Metro.vol = +e.target.value; S.settings.vol = Metro.vol; saveSettings(); });
  $('#mPlay').addEventListener('click', () => (Metro.running ? Metro.stop() : Metro.start()));
  $('#beatSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-b]'); if (!b) return;
    Metro.meter = b.dataset.b; S.settings.meter = Metro.meter; saveSettings();
    if (Metro.running) Metro.beat = 0;
    buildDots(); syncMetro();
  });
  let taps = [];
  $('#mTap').addEventListener('click', () => {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
    taps.push(now); taps = taps.slice(-6);
    if (taps.length >= 2) setBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
  });

  // timer
  Timer.onChange = syncTimer;
  $('#tPlay').addEventListener('click', () => (Timer.running ? Timer.pause() : Timer.start()));
  $('#tReset').addEventListener('click', () => Timer.reset());
  const setTarget = m => {
    Timer.target = clamp(m, 1, 120) * 60; S.settings.minutes = Timer.target / 60; saveSettings();
    if (Timer.done) { Timer.acc = 0; Timer.flushed = 0; Timer.done = false; }
    syncTimer();
  };
  hold($('#tM'), () => setTarget(Timer.target / 60 - 1));
  hold($('#tP'), () => setTarget(Timer.target / 60 + 1));
  $('#presets').addEventListener('click', e => { const b = e.target.closest('[data-min]'); if (b) setTarget(+b.dataset.min); });
  $('#modeSeg').addEventListener('click', async e => {
    const b = e.target.closest('[data-m]'); if (!b || b.dataset.m === Timer.mode) return;
    await Timer.reset(); Timer.mode = b.dataset.m; S.settings.mode = Timer.mode; saveSettings(); syncTimer();
  });
  $('#goAll').addEventListener('click', () => {
    if (Timer.running || Metro.running) { Timer.pause(); Metro.stop(); flushSession(); }
    else { Timer.start(); Metro.start(); }
  });

  buildDots(); syncMetro(); syncTimer();
}

async function closePractice() {
  if (S.view !== 'practice') return;
  Timer.pause(); Metro.stop(); wakeLock(false);
  await flushSession();
  Metro.onBeat = Metro.onState = Timer.onChange = null;
  if (S.io) { S.io.disconnect(); S.io = null; }
  Timer.hardReset();
  renderLibrary();
}
window.addEventListener('popstate', () => { if (S.view === 'practice') closePractice(); else if (S.view === 'library') renderHome(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { syncTimer(); if (Timer.running || Metro.running) wakeLock(true); if (Metro.ctx && Metro.running && Metro.ctx.state !== 'running') Metro.ctx.resume(); }
});

/* ---------- modifica esercizio ---------- */
function catOptions(sel) {
  return S.cats.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('') +
    `<option value="" ${!S.cats.some(c => c.id === sel) ? 'selected' : ''}>Senza categoria</option>`;
}
function openEdit(ex) {
  const m = modal(`
    <h2>Modifica esercizio</h2>
    <label class="f">Titolo<input id="eTitle" value="${esc(ex.title)}"></label>
    <label class="f">Categoria<select id="eCat">${catOptions(ex.cat)}</select></label>
    <label class="f">Note (mostrate sopra lo spartito)<textarea id="eNotes">${esc(ex.notes || '')}</textarea></label>
    <div class="actions">
      ${ex.builtin ? '' : '<button class="btn danger" id="eDel">Elimina</button>'}
      <span style="flex:1"></span>
      <button class="btn" id="eCancel">Annulla</button><button class="btn primary" id="eSave">Salva</button>
    </div>`);
  m.q('#eCancel').onclick = m.close;
  m.q('#eSave').onclick = async () => {
    ex.title = m.q('#eTitle').value.trim() || ex.title; ex.cat = m.q('#eCat').value; ex.notes = m.q('#eNotes').value.trim();
    await saveEx(ex); m.close();
    const t = $('.ptitle'); if (t) t.innerHTML = `<span class="cat">${catLine(ex)}</span><h2>${esc(ex.title)}</h2>`;
    let n = $('.notes');
    if (ex.notes) { if (!n) { n = document.createElement('div'); n.className = 'notes'; $('#pages').prepend(n); } n.textContent = ex.notes; } else if (n) n.remove();
    toast('Modifiche salvate');
  };
  const del = m.q('#eDel');
  if (del) del.onclick = async () => {
    if (!confirm('Eliminare definitivamente questo esercizio?')) return;
    for (let i = 0; i < ex.pages.length; i++) { const k = ex.pages[i].k; if (k) { await DB.del('blobs', k); urlCache.delete(k); } }
    if (ex.thumb && ex.thumb.k) { await DB.del('blobs', ex.thumb.k); urlCache.delete(ex.thumb.k); }
    for (const s of S.sessions.filter(s => s.ex === ex.id)) if (s.id !== undefined) await DB.del('sessions', s.id);
    S.sessions = S.sessions.filter(s => s.ex !== ex.id);
    await DB.del('ex', ex.id); S.exs = S.exs.filter(e => e.id !== ex.id);
    m.close(); Timer.hardReset(); Metro.stop(); S.cur = null; history.back(); toast('Esercizio eliminato');
  };
}

/* ---------- impostazioni (segnaposto per le funzioni future) ---------- */
function openSettings() {
  const m = modal(`
    <h2>Impostazioni</h2>
    <p class="muted">Altre impostazioni arriveranno presto.</p>
    <p class="muted" style="font-size:13px">Pianoforte Moderno · versione ${VERSION}</p>
    <div class="actions"><button class="btn primary" id="sOk">Chiudi</button></div>`);
  m.q('#sOk').onclick = m.close;
}

/* ---------- gestione categorie ---------- */
function openCats() {
  const m = modal('');
  const render = () => {
    m.box.innerHTML = `<h2>Categorie</h2>
      <ul class="catlist">${S.cats.map((c, i) => `<li>
        <input value="${esc(c.name)}" data-rename="${i}" aria-label="Nome categoria">
        <span class="count" title="Esercizi">${S.exs.filter(e => e.cat === c.id).length}</span>
        <button data-up="${i}" ${i ? '' : 'disabled'} aria-label="Su">▲</button>
        <button data-down="${i}" ${i < S.cats.length - 1 ? '' : 'disabled'} aria-label="Giù">▼</button>
        <button data-del="${i}" aria-label="Elimina">${ic('x')}</button></li>`).join('')}</ul>
      <div class="addrow"><input id="newCat" placeholder="Nuova categoria"><button class="btn primary" id="addCat">Aggiungi</button></div>
      <div class="actions"><button class="btn primary" id="catOk">Fatto</button></div>`;
  };
  render();
  m.onClose = () => { if (S.view === 'library') renderList(); };
  m.box.addEventListener('change', e => {
    if (e.target.dataset.rename !== undefined) { const n = e.target.value.trim(); if (n) { S.cats[+e.target.dataset.rename].name = n; saveCats(); } }
  });
  m.box.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'catOk') return m.close();
    if (b.id === 'addCat') {
      const n = m.q('#newCat').value.trim(); if (!n) return;
      S.cats.push({ id: 'c' + Date.now().toString(36), name: n }); saveCats(); render(); return;
    }
    const d = b.dataset;
    if (d.up !== undefined) { const i = +d.up; [S.cats[i - 1], S.cats[i]] = [S.cats[i], S.cats[i - 1]]; saveCats(); render(); }
    else if (d.down !== undefined) { const i = +d.down; [S.cats[i + 1], S.cats[i]] = [S.cats[i], S.cats[i + 1]]; saveCats(); render(); }
    else if (d.del !== undefined) {
      const c = S.cats[+d.del], n = S.exs.filter(x => x.cat === c.id).length;
      if (!confirm(n ? `Eliminare “${c.name}”? I ${n} esercizi restano disponibili come “Senza categoria”.` : `Eliminare “${c.name}”?`)) return;
      for (const ex of S.exs.filter(x => x.cat === c.id)) { ex.cat = ''; await saveEx(ex); }
      S.cats.splice(+d.del, 1); saveCats(); render();
    }
  });
}

/* =========================================================
   IMPORTAZIONE da foto / PDF
   ========================================================= */
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
let pdfP = null;
function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve();
  return pdfP || (pdfP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = PDFJS + 'pdf.min.js'; s.crossOrigin = 'anonymous';
    s.onload = async () => {
      try {
        const t = await (await fetch(PDFJS + 'pdf.worker.min.js')).text();
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
        res();
      } catch (e) { rej(e); }
    };
    s.onerror = () => rej(new Error('offline'));
    document.head.appendChild(s);
  }).catch(e => { pdfP = null; throw e; }));
}

const MAX_SIDE = 2400;
const canvasToPage = c => new Promise(res => c.toBlob(b => res({ blob: b, w: c.width, h: c.height, url: URL.createObjectURL(b) }), 'image/jpeg', 0.9));

function enhanceCanvas(c) {
  // bianco e nero con livelli automatici: la carta diventa bianca, le note nere
  const ctx = c.getContext('2d'), id = ctx.getImageData(0, 0, c.width, c.height), d = id.data;
  const hist = new Uint32Array(256), total = c.width * c.height;
  for (let i = 0; i < d.length; i += 4) { const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = g; hist[g]++; }
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.01) { lo = v; break; } }
  acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.4) { hi = v; break; } }
  hi = Math.max(hi, lo + 30);
  const k = 255 / (hi - lo);
  for (let i = 0; i < d.length; i += 4) { const v = clamp((d[i] - lo) * k, 0, 255); d[i] = d[i + 1] = d[i + 2] = v; }
  ctx.putImageData(id, 0, 0);
}

async function imageFilePage(file, enhance) {
  const url = URL.createObjectURL(file), img = new Image();
  img.src = url; await img.decode();
  const sc = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  if (enhance) enhanceCanvas(c);
  return canvasToPage(c);
}
function rotatePage(p) {
  return new Promise(res => {
    const img = new Image(); img.onload = async () => {
      const c = document.createElement('canvas'); c.width = img.naturalHeight; c.height = img.naturalWidth;
      const ctx = c.getContext('2d'); ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(img, 0, 0);
      res(await canvasToPage(c));
    }; img.src = p.url;
  });
}
function parseRange(str, max) {
  const out = new Set();
  for (const part of String(str).split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/); if (!m) continue;
    let a = +m[1], b = m[2] ? +m[2] : a; if (a > b) [a, b] = [b, a];
    for (let i = clamp(a, 1, max); i <= clamp(b, 1, max); i++) out.add(i);
  }
  return [...out].slice(0, 30);
}

function openImport() {
  const D = { pages: [], title: '', cat: S.filter !== 'all' && S.filter !== 'fav' && S.cats.some(c => c.id === S.filter) ? S.filter : (S.cats[0] ? S.cats[0].id : ''), newCat: '', notes: '', enhance: false, pdf: null, range: '1', busy: '', err: '' };
  const m = modal('', { sticky: true });
  const readForm = () => {
    const g = s => m.q(s);
    if (g('#iTitle')) { D.title = g('#iTitle').value; D.cat = g('#iCat').value; D.notes = g('#iNotes').value; D.enhance = g('#enh').checked; if (g('#iNewCat')) D.newCat = g('#iNewCat').value; if (g('#pRange')) D.range = g('#pRange').value; }
  };
  const render = () => {
    readForm(); // conserva quanto digitato anche se il render parte da un'operazione asincrona
    m.box.innerHTML = `
      <h2>Nuovo esercizio</h2>
      <div class="src">
        <label class="btn big"><input type="file" id="fCam" accept="image/*" capture="environment" hidden>${ic('camera')} Scatta foto</label>
        <label class="btn big"><input type="file" id="fPick" accept="image/*,application/pdf" multiple hidden>${ic('image')} Foto o PDF…</label>
      </div>
      <label class="check"><input type="checkbox" id="enh" ${D.enhance ? 'checked' : ''}> Migliora le foto (bianco e nero, più contrasto)</label>
      ${D.pdf ? `<div class="pdfbox"><b>${esc(D.pdf.name)}</b><span class="muted">${D.pdf.n} pagine. Quali vuoi importare? (es. <i>7-9</i> oppure <i>3, 5, 8</i>)</span>
        <div class="row"><input id="pRange" value="${esc(D.range)}" inputmode="text" aria-label="Pagine da importare"><button class="btn primary" id="pGo">Importa pagine</button></div></div>` : ''}
      ${D.busy ? `<div class="busy"><span class="spin"></span>${esc(D.busy)}</div>` : ''}
      ${D.err ? `<p class="note-err">${esc(D.err)}</p>` : ''}
      ${D.pages.length ? `<div class="strip">${D.pages.map((p, i) => `<div class="pthumb"><div class="im"><img src="${p.url}" alt="Pagina ${i + 1}"></div>
        <div class="pa"><button data-crop="${i}" aria-label="Ritaglia">${ic('crop')}</button><button data-rot="${i}" aria-label="Ruota">${ic('rotate')}</button><button data-rm="${i}" aria-label="Rimuovi">${ic('x')}</button></div></div>`).join('')}</div>
        <p class="muted" style="font-size:14px">Usa il ritaglio per isolare un solo esercizio da una pagina con più esercizi.</p>` : ''}
      <label class="f">Titolo<input id="iTitle" value="${esc(D.title)}" placeholder="es. Scala di Do maggiore, mano destra"></label>
      <label class="f">Categoria<select id="iCat">${catOptions(D.cat).replace(/<option value="" [^>]*>Senza categoria<\/option>/, '')}<option value="__new" ${D.cat === '__new' ? 'selected' : ''}>+ Nuova categoria…</option></select></label>
      ${D.cat === '__new' ? `<label class="f">Nome della nuova categoria<input id="iNewCat" value="${esc(D.newCat)}"></label>` : ''}
      <label class="f">Note (facoltative)<textarea id="iNotes" placeholder="es. 4 ottave, diteggiatura 1-2-3…">${esc(D.notes)}</textarea></label>
      <div class="actions"><button class="btn" id="iCancel">Annulla</button><button class="btn primary" id="iSave">Salva esercizio</button></div>`;
    bind();
  };
  const addFiles = async files => {
    readForm(); D.err = '';
    for (const f of files) {
      try {
        if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
          if (D.pdf) { D.err = 'Importa un PDF alla volta.'; continue; }
          D.busy = 'Apro il PDF…'; render();
          await loadPdfJs();
          const doc = await window.pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
          D.pdf = { name: f.name, doc, n: doc.numPages };
          D.range = doc.numPages <= 4 ? `1-${doc.numPages}` : '1';
          if (!D.title) D.title = f.name.replace(/\.pdf$/i, '');
        } else if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) {
          D.busy = 'Elaboro la foto…'; render();
          D.pages.push(await imageFilePage(f, D.enhance));
        }
      } catch (e) {
        console.warn(e);
        D.err = e.message === 'offline' ? 'Per leggere i PDF serve la connessione (solo la prima volta). Riprova online.' : 'Non riesco ad aprire questo file.';
      }
    }
    D.busy = ''; render();
  };
  const importPdfPages = async () => {
    readForm(); const nums = parseRange(D.range, D.pdf.n);
    if (!nums.length) { D.err = 'Indica almeno una pagina valida.'; return render(); }
    D.err = '';
    try {
      for (let i = 0; i < nums.length; i++) {
        D.busy = `Importo la pagina ${nums[i]} (${i + 1}/${nums.length})…`; render();
        const pg = await D.pdf.doc.getPage(nums[i]);
        const v1 = pg.getViewport({ scale: 1 }), sc = Math.min(3, 2200 / Math.max(v1.width, v1.height));
        const vp = pg.getViewport({ scale: sc }), c = document.createElement('canvas');
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: ctx, viewport: vp }).promise;
        D.pages.push(await canvasToPage(c));
      }
      D.pdf = null;
    } catch (e) { console.warn(e); D.err = 'Errore durante la lettura del PDF.'; }
    D.busy = ''; render();
  };
  const cleanup = () => { D.pages.forEach(p => URL.revokeObjectURL(p.url)); m.close(); };
  const save = async () => {
    readForm();
    if (!D.pages.length) { D.err = 'Aggiungi almeno una foto o una pagina PDF.'; return render(); }
    if (!D.title.trim()) { D.err = 'Dai un titolo all’esercizio.'; return render(); }
    let cat = D.cat;
    if (cat === '__new') {
      const n = D.newCat.trim(); if (!n) { D.err = 'Scrivi il nome della nuova categoria.'; return render(); }
      cat = 'c' + Date.now().toString(36); S.cats.push({ id: cat, name: n }); saveCats();
    }
    D.busy = 'Salvo…'; D.err = ''; render();
    const id = 'u' + Date.now().toString(36), pages = [];
    for (let i = 0; i < D.pages.length; i++) {
      const p = D.pages[i], k = `${id}-${i}`;
      await DB.put('blobs', p.blob, k); pages.push({ t: 'blob', k, w: p.w, h: p.h });
    }
    // miniatura: la parte alta della prima pagina
    const first = D.pages[0], im = new Image(); im.src = first.url; await im.decode();
    const tw = 640, sc = tw / im.naturalWidth, th = Math.min(im.naturalHeight * sc, tw * 0.5625 * 1.0);
    const c = document.createElement('canvas'); c.width = tw; c.height = Math.round(th);
    const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(im, 0, 0, tw, im.naturalHeight * sc);
    const tb = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8)); await DB.put('blobs', tb, id + '-t');
    const ex = { id, title: D.title.trim(), cat, builtin: false, fav: false, bpm: null, notes: D.notes.trim(), order: Date.now(), created: Date.now(), pages, thumb: { t: 'blob', k: id + '-t' } };
    await DB.put('ex', ex); S.exs.push(ex);
    cleanup(); S.filter = cat; renderList(); toast('Esercizio aggiunto');
  };
  const bind = () => {
    m.q('#fCam').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addFiles(f); };
    m.q('#fPick').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addFiles(f); };
    m.q('#iCancel').onclick = () => { if (!D.pages.length || confirm('Scartare questo esercizio?')) cleanup(); };
    m.q('#iSave').onclick = save;
    m.q('#iCat').onchange = () => { readForm(); render(); };
    const go = m.q('#pGo'); if (go) go.onclick = importPdfPages;
    $$('[data-rm]', m.el).forEach(b => b.onclick = () => { readForm(); const [p] = D.pages.splice(+b.dataset.rm, 1); URL.revokeObjectURL(p.url); render(); });
    $$('[data-rot]', m.el).forEach(b => b.onclick = async () => { readForm(); const i = +b.dataset.rot, old = D.pages[i]; D.pages[i] = await rotatePage(old); URL.revokeObjectURL(old.url); render(); });
    $$('[data-crop]', m.el).forEach(b => b.onclick = () => { readForm(); const i = +b.dataset.crop; openCrop(D.pages[i], np => { URL.revokeObjectURL(D.pages[i].url); D.pages[i] = np; render(); }); });
  };
  render();
}

/* ---------- ritaglio ---------- */
function openCrop(page, done) {
  const m = modal(`<div class="crop">
    <div class="crop-top"><h2>Ritaglia</h2><span class="muted">Trascina i cerchi o il riquadro per selezionare solo l’esercizio</span></div>
    <div class="stagewrap"><div class="stage" id="stage"><img id="cimg" alt="" draggable="false"><div class="cbox" id="cbox">
      ${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(h => `<i class="h ${h}" data-h="${h}"></i>`).join('')}</div></div></div>
    <div class="actions"><button class="btn" id="cCancel">Annulla</button><button class="btn" id="cAll">Tutta l’immagine</button><button class="btn primary" id="cOk">Applica ritaglio</button></div></div>`, { sticky: true, cls: 'full' });
  const img = m.q('#cimg'), box = m.q('#cbox');
  let r = { x: 0, y: 0, w: 0, h: 0 }, W = 0, H = 0, drag = null;
  const apply = () => { box.style.left = r.x + 'px'; box.style.top = r.y + 'px'; box.style.width = r.w + 'px'; box.style.height = r.h + 'px'; };
  const full = (f = 0) => { W = img.clientWidth; H = img.clientHeight; r = { x: W * f, y: H * f, w: W * (1 - 2 * f), h: H * (1 - 2 * f) }; apply(); };
  img.onload = () => requestAnimationFrame(() => full(0.03));
  img.src = page.url;
  box.addEventListener('pointerdown', e => {
    drag = { h: e.target.dataset.h || 'move', x: e.clientX, y: e.clientY, r: { ...r } };
    box.setPointerCapture(e.pointerId); e.preventDefault();
  });
  box.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, hd = drag.h, min = 40;
    let { x, y, w, h } = drag.r;
    if (hd === 'move') { x = clamp(x + dx, 0, W - w); y = clamp(y + dy, 0, H - h); }
    else {
      if (hd.includes('w')) { const nx = clamp(x + dx, 0, x + w - min); w += x - nx; x = nx; }
      if (hd.includes('e')) w = clamp(w + dx, min, W - x);
      if (hd.includes('n')) { const ny = clamp(y + dy, 0, y + h - min); h += y - ny; y = ny; }
      if (hd.includes('s')) h = clamp(h + dy, min, H - y);
    }
    r = { x, y, w, h }; apply();
  });
  const end = () => { drag = null; };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  m.q('#cCancel').onclick = m.close;
  m.q('#cAll').onclick = () => full(0);
  m.q('#cOk').onclick = async () => {
    const k = img.naturalWidth / W, c = document.createElement('canvas');
    c.width = Math.round(r.w * k); c.height = Math.round(r.h * k);
    c.getContext('2d').drawImage(img, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, c.width, c.height);
    const np = await canvasToPage(c); m.close(); done(np);
  };
}

/* =========================================================
   Avvio
   ========================================================= */
(async function init() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
  }
  try { S.hintDismissed = !!(await DB.get('kv', 'hintDismissed')); } catch (e) { /* ignora */ }
  try { await load(); } catch (e) { console.error(e); root.innerHTML = '<div class="empty">Errore nel caricamento dei dati.</div>'; return; }
  renderHome();
  window.App = { S, Metro, Timer, DB }; // utile per debug
})();
