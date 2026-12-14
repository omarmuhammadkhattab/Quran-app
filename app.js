{
const $ = id => document.getElementById(id);
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const AYAH = n => '۝' + AR(n);
const KEY = 'akmil-settings-v1';
const chunks = {};
let meta = null, alike = [], page = null, blanks = [], current = null;
let settings = { count: 2, page: 0 };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {} };

const getJson = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };
async function loadPage(n) {
  const c = Math.ceil(n / meta.chunk);
  if (!chunks[c]) chunks[c] = getJson('data/pages-' + String(c).padStart(2, '0') + '.json');
  return (await chunks[c])[(n - 1) % meta.chunk];
}

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

async function show(n) {
  n = Math.max(1, Math.min(meta.pages, n));
  $('lines').innerHTML = '<p class="loading">جارٍ التحميل…</p>';
  try { page = await loadPage(n); } catch (e) { $('lines').innerHTML = '<p class="loading">تعذّر تحميل الصفحة. حاول مرة أخرى.</p>'; return; }
  settings.page = page.n; save();
  render();
  window.scrollTo({ top: 0 });
}

// words on this page that may be hidden (very short words like من and في are left out)
function eligible() {
  const out = [];
  for (const r of page.r) if (r.w) for (const w of r.w) {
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

function render() {
  const hide = pickBlanks();
  blanks = [];
  $('done').hidden = true;
  const box = $('lines'); box.textContent = '';
  const centered = page.n <= 2;
  page.r.forEach((r, i) => {
    if (r.h) {
      const d = document.createElement('div'); d.className = 'hdr';
      d.textContent = 'سُورَةُ ' + meta.surahs[r.h - 1].ar; box.append(d); return;
    }
    if (r.b) {
      const d = document.createElement('div'); d.className = 'ln c bsm';
      meta.basm.forEach(t => { const s = document.createElement('span'); s.className = 'w'; s.textContent = t; d.append(s); });
      box.append(d); return;
    }
    const ln = document.createElement('div'); ln.className = 'ln';
    const next = page.r[i + 1];
    const lastOfSurah = (next && next.h) || (!next && page.e);
    if (centered || lastOfSurah) ln.classList.add('c');
    for (const w of r.w) {
      const [pos, before, text, after, ayah] = w;
      if (before) { const b = document.createElement('span'); b.className = 'w'; b.textContent = before; ln.append(b); }
      let el;
      if (hide.has(pos)) {
        el = document.createElement('button'); el.type = 'button'; el.className = 'w blank';
        el.setAttribute('aria-label', 'كلمة مخفية، اضغط للاختيار');
        const item = { el, w, tries: 0, state: 'open' };
        el.addEventListener('click', () => openChoices(item));
        blanks.push(item);
      } else { el = document.createElement('span'); el.className = 'w'; }
      el.textContent = text + after;
      if (ayah) {
        // keep the word and its ayah number on one unit so they never split
        const g = document.createElement('span'); g.className = 'w';
        g.append(el);
        const a = document.createElement('span'); a.className = 'ayah'; a.textContent = AYAH(ayah); g.append(a);
        ln.append(g);
      } else ln.append(el);
    }
    box.append(ln);
  });
  const names = page.s.map(s => meta.surahs[s - 1].ar);
  $('headSurah').textContent = 'سورة ' + names.join(' · ');
  $('headJuz').textContent = 'الجزء ' + AR(page.j);
  $('folio').textContent = AR(page.n);
  $('prevBtn').disabled = page.n <= 1; $('nextBtn').disabled = page.n >= meta.pages;
  fit(); score();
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
  const cur = page ? page.s[0] : '';
  $('surahSel').value = page && meta.surahs[cur - 1].p === page.n ? cur : '';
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
  const p = parseInt($('pageInput').value, 10), s = +$('surahSel').value;
  $('settings').hidden = true;
  if (p >= 1 && p <= meta.pages) show(p);
  else if (s) show(meta.surahs[s - 1].p);
  else if (countChanged && page) render();
});
for (const id of ['sheet', 'settings']) $(id).addEventListener('click', e => { if (e.target.id === id) { if (id === 'sheet') closeSheet(); else $(id).hidden = true; } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('sheet').hidden) closeSheet(); $('settings').hidden = true; } });
$('showBtn').addEventListener('click', reveal);
$('newBtn').addEventListener('click', openPicker);
$('againBtn').addEventListener('click', () => { if (page) render(); });
$('nextBtn').addEventListener('click', () => show(page.n + 1));
$('prevBtn').addEventListener('click', () => show(page.n - 1));
$('retryBtn').addEventListener('click', () => { if (page) render(); });

(async () => {
  try {
    meta = await getJson('data/meta.json');
    await Promise.all([
      getJson('data/alike-words.json').then(v => { alike = v; }).catch(() => {}),
      document.fonts.load('20px "KFGQPC HAFS Uthmanic Script"', 'بِسۡمِ').catch(() => {})
    ]);
    // open where you left off; the first time, start on page 1 and ask which page you want
    const last = +settings.page;
    if (last >= 1 && last <= meta.pages) show(last);
    else { await show(1); openPicker(); }
  } catch (e) { $('lines').innerHTML = '<p class="loading">تعذّر تحميل البيانات.</p>'; }
})();
}
