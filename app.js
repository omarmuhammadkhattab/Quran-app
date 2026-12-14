{
const $ = id => document.getElementById(id);
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const AYAH = n => '۝' + AR(n);
const KEY = 'akmil-settings-v1';
const chunks = {};
let meta = null, alike = [], page = null, blanks = [], current = null;
let settings = { count: 2, page: 0, mode: 'fill', from: 0 };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
let bld = null; // rebuild-the-page state
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {} };

const getJson = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };
async function loadPage(n) {
  const c = Math.ceil(n / meta.chunk);
  if (!chunks[c]) chunks[c] = getJson('data/pages-' + String(c).padStart(2, '0') + '.json');
  return (await chunks[c])[(n - 1) % meta.chunk];
}

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// from: the surah chosen in the picker; practice on that page starts at its header (0 = whole page)
let showSeq = 0, want = 0;   // want: the page last asked for, so quick taps on next/prev count from it
async function show(n, from = 0) {
  n = Math.max(1, Math.min(meta.pages, n));
  want = n;
  const seq = ++showSeq;
  $('lines').innerHTML = '<p class="loading">جارٍ التحميل…</p>';
  let p;
  try { p = await loadPage(n); } catch (e) { if (seq === showSeq) $('lines').innerHTML = '<p class="loading">تعذّر تحميل الصفحة. حاول مرة أخرى.</p>'; return; }
  if (seq !== showSeq) return;   // a newer page was asked for meanwhile
  page = p;
  settings.page = page.n; settings.from = page.r.some(r => r.h === +from) ? +from : 0; save();
  render();
  window.scrollTo({ top: 0 });
}

// index of the first row that is practised: the chosen surah's header, or the top of the page
function startRow() {
  const i = settings.from ? page.r.findIndex(r => r.h === settings.from) : 0;
  return i < 0 ? 0 : i;
}

// words on this page that may be hidden (very short words like من and في are left out)
function eligible() {
  const out = [];
  for (const r of page.r.slice(startRow())) if (r.w) for (const w of r.w) {
    if (w[5].length < 3) continue;
    out.push(w);
  }
  return out;
}

function pickBlanks() {
  const pool = shuffle(eligible());
  const picked = [], keys = new Set();
  for (const w of pool) { if (picked.length >= settings.count) break; if (keys.has(w[5])) continue; keys.add(w[5]); picked.push(w[0]); }
  return new Set(picked);
}

// draws the page in Mushaf layout; makeWord(w) returns the element for one word
function drawPage(makeWord) {
  const box = $('lines'); box.textContent = '';
  const centered = page.n <= 2, out = [], start = startRow();
  page.r.forEach((r, i) => {
    const pre = i < start;
    if (r.h) {
      const d = document.createElement('div'); d.className = 'hdr';
      d.textContent = 'سُورَةُ ' + meta.surahs[r.h - 1].ar; if (pre) d.classList.add('pre'); box.append(d); return;
    }
    if (r.b) {
      const d = document.createElement('div'); d.className = 'ln c bsm'; if (pre) d.classList.add('pre');
      meta.basm.forEach(t => { const s = document.createElement('span'); s.className = 'w'; s.textContent = t; d.append(s); });
      box.append(d); return;
    }
    const ln = document.createElement('div'); ln.className = 'ln';
    if (pre) ln.classList.add('pre');
    const next = page.r[i + 1];
    const lastOfSurah = (next && next.h) || (!next && page.e);
    if (centered || lastOfSurah) ln.classList.add('c');
    const items = [];
    for (const w of r.w) {
      const [, before, text, after, ayah] = w;
      const parts = [];
      if (before) { const b = document.createElement('span'); b.className = 'w'; b.textContent = before; ln.append(b); parts.push(b); }
      const el = makeWord(w);
      el.textContent = text + after; parts.push(el);
      if (ayah) {
        // keep the word and its ayah number on one unit so they never split
        const g = document.createElement('span'); g.className = 'w';
        g.append(el);
        const a = document.createElement('span'); a.className = 'ayah'; a.textContent = AYAH(ayah); g.append(a); parts.push(a);
        ln.append(g);
      } else ln.append(el);
      items.push({ w, el, parts });
    }
    box.append(ln); out.push({ el: ln, items, pre });
  });
  const names = page.s.map(s => meta.surahs[s - 1].ar);
  $('headSurah').textContent = 'سورة ' + names.join(' · ');
  $('headJuz').textContent = 'الجزء ' + AR(page.j);
  $('folio').textContent = AR(page.n);
  $('prevBtn').disabled = page.n <= 1; $('nextBtn').disabled = page.n >= meta.pages;
  fit();
  return out;
}

function render() { if (settings.mode === 'build') renderBuild(); else renderFill(); }

// mode 1: a few words are hidden, pick each from look-alike choices
function renderFill() {
  const hide = pickBlanks();
  blanks = [];
  $('done').hidden = true; $('tray').hidden = true;
  drawPage(w => {
    if (!hide.has(w[0])) { const s = document.createElement('span'); s.className = 'w'; return s; }
    const el = document.createElement('button'); el.type = 'button'; el.className = 'w blank';
    el.setAttribute('aria-label', 'كلمة مخفية، اضغط للاختيار');
    const item = { el, w, tries: 0, state: 'open' };
    el.addEventListener('click', () => openChoices(item));
    blanks.push(item);
    return el;
  });
  score();
}

// mode 2: the page starts blank and you rebuild it ayah by ayah from that ayah's shuffled words plus a few look-alikes
const MAX_GROUP = 16;              // a longer ayah comes in parts of at most this many words
const STOP = /[ۖۗۘۙۚۛۜ]/;            // stop signs: a long ayah is split after one of these where possible

function makeGroups(lines) {
  const flat = [];
  for (const L of lines) for (const it of L.items) { it.L = L; flat.push(it); }
  const ayahs = [];
  let cur = [];
  for (const it of flat) { cur.push(it); if (it.w[4]) { ayahs.push(cur); cur = []; } }
  if (cur.length) ayahs.push(cur);   // an ayah that runs on to the next page
  const groups = [];
  for (const ay of ayahs) {
    const num = ay[ay.length - 1].w[4] || 0;
    const parts = [];
    let s = 0;
    while (ay.length - s > MAX_GROUP) {
      const left = ay.length - s, n = Math.ceil(left / MAX_GROUP), ideal = Math.ceil(left / n);
      let cut = -1, best = 1e9;
      for (let i = s + 4; i < s + MAX_GROUP; i++) {
        if (!STOP.test(ay[i].w[3]) || ay.length - (i + 1) < 4) continue;
        const d = Math.abs(i + 1 - s - ideal);
        if (d < best) { best = d; cut = i + 1; }
      }
      if (cut < 0) cut = s + ideal;
      parts.push(ay.slice(s, cut)); s = cut;
    }
    parts.push(ay.slice(s));
    parts.forEach((items, k) => groups.push({ items, ayah: ay, num, part: k + 1, parts: parts.length }));
  }
  return groups;
}

function renderBuild() {
  blanks = [];
  $('done').hidden = true;
  const lines = drawPage(() => { const s = document.createElement('span'); s.className = 'w'; return s; }).filter(L => !L.pre);
  for (const L of lines) {
    L.el.classList.add('todo'); L.left = L.items.length;
    for (const it of L.items) { it.parts.forEach(p => p.classList.add('hid')); it.misses = 0; it.hinted = false; }
  }
  bld = { lines, groups: makeGroups(lines), gi: 0, wi: 0, mistakes: 0, hints: 0 };
  $('tray').hidden = false;
  startGroup();
}

// look-alike extras for a group: taken from the words prepared for each spot in it, never a word of its own ayah
function groupExtras(G) {
  const inG = new Set((G.ayah || G.items).map(it => it.w[2]));
  const pool = [];
  for (const it of G.items) for (const i of (it.w[6] || []).slice(0, 2)) { const t = alike[i]; if (t && !inG.has(t)) pool.push(t); }
  const want = G.items.length <= 3 ? 2 : 3, picks = [];
  for (const t of shuffle(pool)) { if (picks.length >= want) break; if (!picks.includes(t)) picks.push(t); }
  if (picks.length < want) {
    // rare: fill from other words on this page
    const others = [];
    for (const r of page.r) if (r.w) for (const x of r.w) if (!inG.has(x[2]) && !picks.includes(x[2]) && !others.includes(x[2])) others.push(x[2]);
    picks.push(...shuffle(others).slice(0, want - picks.length));
  }
  return picks;
}

function markLines() {
  const G = bld.groups[bld.gi];
  const on = new Set(G ? G.items.map(it => it.L) : []);
  bld.lines.forEach(L => L.el.classList.toggle('cur', on.has(L)));
}

function scrollToNext() {
  const G = bld.groups[bld.gi], it = G && G.items[bld.wi];
  if (it) it.L.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function startGroup() {
  const G = bld.groups[bld.gi];
  markLines();
  bld.busy = false;
  if (!G) { finishBuild(); return; }
  bld.wi = 0;
  const tiles = shuffle([...G.items.map(it => ({ t: it.w[2], extra: false })), ...groupExtras(G).map(t => ({ t, extra: true }))]);
  const box = $('tiles'); box.textContent = '';
  for (const tile of tiles) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tile'; b.textContent = tile.t;
    tile.btn = b;
    b.addEventListener('click', () => tapTile(tile));
    box.append(b);
  }
  bld.tiles = tiles;
  $('trayTitle').textContent = (G.num ? 'رتّب كلمات الآية ' + AR(G.num) : 'رتّب كلمات الآية') +
    (G.parts > 1 ? ' (الجزء ' + AR(G.part) + ' من ' + AR(G.parts) + ')' : '');
  buildScore();
  requestAnimationFrame(() => {
    document.documentElement.style.setProperty('--tray-h', $('tray').offsetHeight + 'px');
    scrollToNext();
  });
}

function placeNext(tile) {
  const G = bld.groups[bld.gi], it = G.items[bld.wi];
  it.parts.forEach(p => p.classList.remove('hid'));
  if (it.misses || it.hinted) it.el.classList.add('miss');
  if (--it.L.left === 0) it.L.el.classList.remove('todo');
  tile.used = true; tile.btn.disabled = true; tile.btn.classList.add('used');
  bld.wi++;
  if (bld.wi >= G.items.length) {
    bld.tiles.forEach(t => { t.btn.disabled = true; });
    bld.gi++; bld.wi = 0; bld.busy = true;
    setTimeout(startGroup, 300);
  } else if (G.items[bld.wi].L !== it.L) scrollToNext();
}

function tapTile(tile) {
  const G = bld.groups[bld.gi]; if (!G || tile.used || bld.busy) return;
  const it = G.items[bld.wi]; if (!it) return;
  if (!tile.extra && tile.t === it.w[2]) { placeNext(tile); return; }
  bld.mistakes++; it.misses++;
  const b = tile.btn;
  b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
  if (tile.extra) { tile.used = true; b.disabled = true; b.classList.add('gone'); }
  else setTimeout(() => b.classList.remove('wrong'), 700);
}

function hintNext() {
  const G = bld && bld.groups[bld.gi]; if (!G || bld.busy) return;
  const it = G.items[bld.wi]; if (!it) return;
  const tile = bld.tiles.find(t => !t.used && !t.extra && t.t === it.w[2]); if (!tile) return;
  it.hinted = true; bld.hints++;
  placeNext(tile);
}

function buildScore() {
  const total = bld.groups.length;
  $('score').textContent = total ? AR(Math.min(bld.gi + 1, total)) + ' / ' + AR(total) : '';
}

function finishBuild() {
  $('tray').hidden = true;
  const total = bld.groups.length;
  $('score').textContent = total ? '✓ ' + AR(total) + ' / ' + AR(total) : '';
  $('doneText').textContent = !bld.mistakes && !bld.hints ? 'أحسنت! رتّبت الصفحة كلها دون خطأ' :
    'اكتملت الصفحة. الأخطاء: ' + AR(bld.mistakes) + (bld.hints ? ' · كلمات أظهرتها: ' + AR(bld.hints) : '');
  $('done').hidden = false;
  $('done').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// switching between the two modes
function setMode(m) {
  settings.mode = m === 'build' ? 'build' : 'fill'; save();
  const b = settings.mode === 'build';
  $('modeFill').setAttribute('aria-pressed', String(!b));
  $('modeBuild').setAttribute('aria-pressed', String(b));
  document.body.classList.toggle('building', b);
  $('appTitle').textContent = b ? 'رتّب الصفحة' : 'أكمل الكلمة';
  $('retryBtn').textContent = b ? 'ابدأ ترتيب الصفحة من جديد' : 'أخفِ كلمات أخرى في هذه الصفحة';
  $('againBtn').textContent = b ? 'أعد ترتيب الصفحة' : 'كلمات أخرى';
  $('countRow').hidden = b;
  if (!b) $('tray').hidden = true;
}

// size the Quran text so the longest line fits the page width
function fit() {
  const box = $('lines');
  const lines = [...box.querySelectorAll('.ln')];
  if (!lines.length) return;
  const base = 20;
  box.style.setProperty('--qs', base + 'px');
  box.classList.add('measuring');
  let widest = 0;
  for (const l of lines) {
    let wsum = 0, n = 0;
    for (const c of l.children) { wsum += c.getBoundingClientRect().width; n++; }
    widest = Math.max(widest, wsum + (n - 1) * base * 0.22);
  }
  box.classList.remove('measuring');
  const avail = box.clientWidth;
  if (!widest || !avail) return;
  const size = Math.max(12, Math.min(34, base * avail / widest * 0.985));
  box.style.setProperty('--qs', size.toFixed(2) + 'px');
}
let lastW = 0;
new ResizeObserver(() => { const w = $('lines').clientWidth; if (page && Math.abs(w - lastW) > 2) { lastW = w; fit(); } }).observe($('lines'));

function score() {
  const right = blanks.filter(b => b.state === 'right').length;
  $('score').textContent = blanks.length ? '✓ ' + AR(right) + ' / ' + AR(blanks.length) : '';
  if (blanks.length && blanks.every(b => b.state !== 'open')) {
    const first = blanks.filter(b => b.state === 'right' && b.tries === 0).length;
    const all = blanks.length;
    $('doneText').textContent = first === all ? 'أحسنت! أصبت كل الكلمات من أول مرة' :
      'انتهت الصفحة: ' + AR(first) + ' من ' + AR(all) + ' من أول محاولة';
    $('done').hidden = false;
  }
}

// wrong choices: look-alike words prepared for this exact spot (same shape, or used in the same place elsewhere);
// words from this page fill in only when fewer than three exist
function distractors(w) {
  const prepared = (w[6] || []).map(i => alike[i]).filter(Boolean);
  const picks = shuffle(prepared.slice(0, 4)).slice(0, 3);
  if (picks.length >= 3) return picks;
  const seen = new Set([w[5], ...picks.map(t => t)]), cands = [];
  for (const r of page.r) if (r.w) for (const x of r.w) {
    if (seen.has(x[5]) || picks.includes(x[2]) || x[5].length < 2) continue;
    seen.add(x[5]); cands.push(x);
  }
  const len = w[5].length;
  shuffle(cands);
  cands.sort((a, b) => Math.abs(a[5].length - len) - Math.abs(b[5].length - len));
  return picks.concat(cands.slice(0, 3 - picks.length).map(x => x[2]));
}

function openChoices(item) {
  if (item.state !== 'open') return;
  current = item;
  blanks.forEach(b => b.el.classList.toggle('active', b === item));
  const opts = shuffle([item.w[2], ...distractors(item.w)]);
  const box = $('choices'); box.textContent = '';
  for (const t of opts) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = t;
    b.addEventListener('click', () => choose(b, t));
    box.append(b);
  }
  $('sheet').hidden = false;
  box.firstChild.focus({ preventScroll: true });
}
function closeSheet() { $('sheet').hidden = true; blanks.forEach(b => b.el.classList.remove('active')); if (current) current.el.focus({ preventScroll: true }); current = null; }

function choose(btn, t) {
  const item = current; if (!item) return;
  if (t === item.w[2]) {
    btn.classList.add('correct');
    item.state = 'right'; item.el.classList.add('right'); item.el.removeAttribute('aria-label');
    setTimeout(() => { closeSheet(); score(); }, 350);
  } else {
    item.tries++; btn.classList.add('wrong'); btn.disabled = true;
  }
}
function reveal() {
  const item = current; if (!item) return;
  item.state = 'shown'; item.el.classList.add('shown'); item.el.removeAttribute('aria-label');
  closeSheet(); score();
}

// choosing a page
function fillSettings() {
  $('surahSel').innerHTML = '<option value="">—</option>' + meta.surahs.map(s => `<option value="${s.n}">${AR(s.n)}. ${s.ar}</option>`).join('');
  const top = page && page.r[0].h;
  $('surahSel').value = !page ? '' : settings.from || top || '';
  $('countSel').value = settings.count; $('pageInput').value = '';
}
function openPicker() { fillSettings(); $('settings').hidden = false; }
$('surahSel').addEventListener('change', () => { $('pageInput').value = ''; });
$('pageInput').addEventListener('input', () => { $('surahSel').value = ''; });
$('settingsBtn').addEventListener('click', openPicker);
$('settingsForm').addEventListener('submit', e => {
  e.preventDefault();
  const countChanged = settings.count !== +$('countSel').value;
  settings.count = +$('countSel').value; save();
  const raw = $('pageInput').value.trim(), p = parseInt(raw, 10), s = +$('surahSel').value;
  if (raw && !(p >= 1 && p <= meta.pages)) { $('pageInput').focus(); return; }   // keep the picker open on a page number out of range
  $('settings').hidden = true;
  if (raw) show(p);
  else if (s) show(meta.surahs[s - 1].p, s);
  else if (countChanged && page) render();
});
for (const id of ['sheet', 'settings']) $(id).addEventListener('click', e => { if (e.target.id === id) { if (id === 'sheet') closeSheet(); else $(id).hidden = true; } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('sheet').hidden) closeSheet(); $('settings').hidden = true; } });
$('showBtn').addEventListener('click', reveal);
$('newBtn').addEventListener('click', openPicker);
$('againBtn').addEventListener('click', () => { if (page) render(); });
$('nextBtn').addEventListener('click', () => show((want || page.n) + 1));
$('prevBtn').addEventListener('click', () => show((want || page.n) - 1));
$('retryBtn').addEventListener('click', () => { if (page) render(); });
$('modeFill').addEventListener('click', () => { if (settings.mode !== 'fill') { setMode('fill'); if (page) render(); } });
$('modeBuild').addEventListener('click', () => { if (settings.mode !== 'build') { setMode('build'); if (page) render(); } });
$('hintBtn').addEventListener('click', hintNext);
setMode(settings.mode);

(async () => {
  try {
    meta = await getJson('data/meta.json');
    await Promise.all([
      getJson('data/alike-words.json').then(v => { alike = v; }).catch(() => {}),
      document.fonts.load('20px "KFGQPC HAFS Uthmanic Script"', 'بِسۡمِ').catch(() => {})
    ]);
    // open where you left off; the first time, start on page 1 and ask which page you want
    const last = +settings.page;
    if (last >= 1 && last <= meta.pages) show(last, settings.from);
    else { await show(1); openPicker(); }
  } catch (e) { $('lines').innerHTML = '<p class="loading">تعذّر تحميل البيانات.</p>'; }
})();
}
