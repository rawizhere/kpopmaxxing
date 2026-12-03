const W = POSTER_W, H = POSTER_H; // The export template from layout.js. Every questionnaire comes out this size.
const FONTS = { title: ['Unbounded', 700], head: ['Unbounded', 700], label: ['Unbounded', 500], cap: ['Manrope', 700], body: ['Manrope', 600] };
// Each theme sets the colour roles that LAYOUT uses (bg, card, card2, fg, muted, acc, shade), and bg2 turns bg into a diagonal gradient.
// Classic swaps the title and headings to the fonts of the original Figma template, Dvach uses the imageboard's Open Sans everywhere.
const fontsOf = () => state.theme === 'classic' ? { ...FONTS, title: ['Love Light', 400], head: ['Poiret One', 400] }
  : state.theme === 'dvach' ? { title: ['Open Sans', 700], head: ['Open Sans', 700], label: ['Open Sans', 600], cap: ['Open Sans', 700], body: ['Open Sans', 600] } : FONTS;
const THEMES = CATEGORIES.themes; // in categories.json, so wrapped shows the same names and colours
const TAG = { releases: 'что вышло за год', artists: 'кто сделал этот год', girls: 'рейтинг айдолок без цензуры', skills: 'лучшие в своём деле', industry: 'агентства и фандомы', personal: 'за кого я топлю', titles: 'кому что присвоено за год', results: 'что случилось', confess: 'без осуждения' };

const app = document.getElementById('app'), fileInput = document.getElementById('file'), dlg = document.getElementById('dlg'), pv = document.getElementById('pv');
dlg.querySelector('img').onclick = () => dlg.close(); // a click or tap on the picture closes the preview
if (!('closedBy' in HTMLDialogElement.prototype)) {
  let down = null; // a drag that starts on the image and ends on the backdrop must not close it
  dlg.addEventListener('pointerdown', ev => { down = ev.target; });
  dlg.addEventListener('click', ev => { if (ev.target === dlg && down === dlg) dlg.close(); });
}
let state = { theme: 'neon', slots: {}, texts: {} }; // slots[id] = {blob, iw, ih, z, ox, oy} in poster units; texts[id] = string
const els = {}; // els[id] = {d, inner, img, url} for frames, {t} for texts
const BY_ID = Object.fromEntries(LAYOUT.map(e => [e.id, e]));
const theme = () => THEMES[state.theme] || THEMES.neon;
const textOf = e => e.id === 'title' || e.id.endsWith('-title') ? e.t : state.texts[e.id] ?? e.t; // the poster and nomination names are the same for everyone, so votes read the same
let curCat = 0;
pv.width = Math.round(W * .15); pv.height = Math.round(H * .15);

// --- Geometry. An image always covers its frame. Sizes are in poster units, the same on screen and in export. ---
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function fit(s, w, h) {
  s.z = clamp(s.z, 1, 10);
  const k = Math.max(w / s.iw, h / s.ih) * s.z;
  s.ox = clamp(s.ox, w - s.iw * k, 0);
  s.oy = clamp(s.oy, h - s.ih * k, 0);
  return k;
}
function zoomAt(s, w, h, f, px, py) {
  const k1 = fit(s, w, h);
  s.z *= f;
  const k2 = Math.max(w / s.iw, h / s.ih) * clamp(s.z, 1, 10);
  s.ox = px - (px - s.ox) * k2 / k1;
  s.oy = py - (py - s.oy) * k2 / k1;
  fit(s, w, h);
}

// --- Poster text. The font shrinks until the text fits its box. ---
const measure = document.createElement('canvas').getContext('2d');
// wrap-able text that is too wide for one line breaks at the space nearest the middle
function linesOf(e, text) {
  if (!e.wrap || text.includes('\n') || !text.includes(' ')) return text.split('\n');
  const [fam, wt] = fontsOf()[e.f];
  measure.font = `${wt} ${e.s}px "${fam}"`;
  if (measure.measureText(text).width * .8 <= e.r[2]) return [text]; // a title only a bit too wide shrinks a little instead of breaking
  const sp = [...text.matchAll(/ /g)].map(m => m.index).sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
  return [text.slice(0, sp), text.slice(sp + 1)];
}
function fontSize(e, text) {
  const [fam, wt] = fontsOf()[e.f], lines = linesOf(e, text);
  measure.font = `${wt} ${e.s}px "${fam}"`;
  const widest = Math.max(1, ...lines.map(l => measure.measureText(l).width));
  let s = Math.min(e.s, e.s * e.r[2] / widest);
  if (lines.length > 1) s = Math.min(s, e.r[3] / (lines.length * 1.2));
  return Math.floor(s);
}
{ // self-check
  const s = { iw: 200, ih: 100, z: .5, ox: 50, oy: -500 };
  console.assert(fit(s, 100, 100) === 1 && s.z === 1 && s.ox === 0 && s.oy === 0, 'fit clamps');
  s.ox = -999; fit(s, 100, 100); console.assert(s.ox === -100, 'fit right edge');
  zoomAt(s, 100, 100, 2, 50, 50); console.assert(s.z === 2 && s.ox === -250 && s.oy === -50, 'zoom around point');
  const e = { f: 'cap', s: 40, r: [0, 0, 50, 100] };
  console.assert(fontSize(e, 'i') === 40 && fontSize(e, 'очень длинная подпись') < 40, 'text shrinks only when too wide');
  console.assert(linesOf({ ...e, wrap: 1 }, 'очень длинная подпись').length === 2 && linesOf(e, 'очень длинная подпись').length === 1, 'wrap splits in two');
  console.assert(CATEGORIES.categories.every(c => c.nominations.every(n => BY_ID[n.id + '-title'])), 'every nomination is on the poster');
}

// --- Storage. The form lives on the server, and its random id in /a/<id> is the only key to it. ---
const FORM = location.pathname.match(/\/a\/([^/]+)/)[1], ADMIN = location.pathname.match(/^\/admin\/([^/]+)\/a\//)?.[1];
// The admin's editor sends the token, so its saves go through after the deadline too
const api = (path = '', opt = {}) => fetch(`/api/forms/${FORM}${path}`, ADMIN ? { ...opt, headers: { ...opt.headers, 'X-Admin': ADMIN } } : opt).then(r => r.ok ? r : Promise.reject(r.status));
async function fetchBlob(url, opt = {}, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const u = i ? `${url}${url.includes('?') ? '&' : '?'}retry=${i}` : url;
      const r = await fetch(u, opt);
      if (!r.ok) throw r.status;
      return await r.blob();
    } catch (e) {
      lastErr = e;
      if (e === 400 || e === 403 || e === 404 || i + 1 >= tries) throw e;
      await new Promise(res => setTimeout(res, 600 * (i + 1)));
    }
  }
  throw lastErr;
}
const statusEl = document.getElementById('status');
const status = (t, err) => { statusEl.textContent = t; statusEl.classList.toggle('err', !!err); if (err) clientError('status: ' + t); };
let loaded = false, readOnly = false, saveTimer = 0, loadSeq = 0;
let version = '', saving = Promise.resolve(); // the server state this page last loaded or saved, and the saves sent one after another
const unsaved = new Set(); // pictures whose upload failed, retried with the next save
// Pictures still downloading after the page opened, with their saved positions. A save in the meantime keeps those
// positions, so an edit made before every picture arrives does not reset where the others sit.
let arriving = {};
const meta = () => ({ theme: state.theme, texts: state.texts,
  slots: { ...Object.fromEntries(Object.entries(arriving).filter(([, m]) => m && m.iw && m.ih)),
           ...Object.fromEntries(Object.entries(state.slots).map(([k, s]) => [k, { iw: s.iw, ih: s.ih, z: s.z, ox: s.ox, oy: s.oy, ...(s.auto ? { auto: 1 } : {}) }])) } });
const failed = e => { status(e === 403 ? 'Сбор анкет закрыт, изменения не сохраняются' : 'Не сохранено: нет связи с сервером, повторю', true); if (e !== 403) save(5000); };
const onConflict = () => load('Анкету изменили в другом окне, показываю свежую версию');
const handleErr = e => e === 409 ? onConflict() : failed(e);
// Each pick or change of a frame takes a new turn. A picture that arrives for an older turn is dropped, so a slow cover
// of an earlier pick cannot land over a later one.
const turn = {}, nextTurn = id => turn[id] = (turn[id] || 0) + 1;
// Picture uploads, deletes and saves run one after another on the `saving` chain, and so do the retries from `unsaved`.
function uploadImageRaw(id) {
  const s = state.slots[id];
  if (!s) return Promise.resolve();
  const body = s.src ? JSON.stringify({ src: s.src }) : s.blob; // a suggested cover is already on the server, only its link goes up
  return api('/img/' + id, {
    method: 'PUT',
    headers: { 'Content-Type': s.src ? 'application/json' : s.blob.type, ...(version ? { 'X-Version': version } : {}) },
    body
  }).then(() => unsaved.delete(id), e => { if (e !== 409) unsaved.add(id); throw e; });
}
const uploadImage = id => saving = saving.catch(() => {}).then(() => uploadImageRaw(id));
const deleteImage = id => saving = saving.catch(() => {}).then(() => api('/img/' + id, { method: 'DELETE', headers: version ? { 'X-Version': version } : {} }));
function put() {
  saveTimer = 0;
  if (!loaded || readOnly) return; // never overwrite the server copy with the empty page we start from
  status('Сохраняю…');
  // A save made from an older version (another device, or the admin) is refused with 409: the page takes the newer one instead of overwriting it
  return saving = saving.catch(() => {}).then(() => Promise.all([...unsaved].map(uploadImageRaw))
    .then(() => api('', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Version': version }, body: JSON.stringify(meta()) }))
    .then(r => r.json()).then(r => { version = r.version; status('Сохранено'); tabs.postMessage(0); }, handleErr));
}
function save(delay = 600) { clearTimeout(saveTimer); saveTimer = setTimeout(put, delay); changed(); }
document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) { clearTimeout(saveTimer); put(); } }); // closing the tab right after an edit
const tabs = new BroadcastChannel('anketa-' + FORM); // a second open tab reloads after our save, so it cannot overwrite it with stale data
tabs.onmessage = () => load();

// --- frames ---
function render(e) {
  const { d, img } = els[e.id], s = state.slots[e.id], [, , w, h] = e.r;
  d.classList.toggle('has', !!s);
  d.setAttribute('aria-label', els[e.id].label + (s ? ': картинка. Стрелки двигают, +/− зумят, Enter заменяет, Delete удаляет' : ': пустая рамка. Enter выбирает картинку, Ctrl+V вставляет'));
  img.hidden = !s;
  if (!s) return;
  if (!els[e.id].url) { els[e.id].url = URL.createObjectURL(s.blob); img.src = els[e.id].url; }
  const k = fit(s, w, h);
  img.style.width = s.iw * k + 'px';
  img.style.height = s.ih * k + 'px';
  img.style.transform = `translate(${s.ox}px,${s.oy}px)`;
}
function dropUrl(id) { if (els[id].url) { URL.revokeObjectURL(els[id].url); els[id].url = null; } }

async function setImage(e, file, src, isAuto = false) {
  if (readOnly) return;
  if (!src && !isAuto) nextTurn(e.id); // the user's own picture wins over a cover still on its way
  if (!file || !file.type.startsWith('image/')) { status('Это не картинка', true); if (src) throw new Error('not an image'); return; }
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { status('Не получилось открыть картинку', true); if (src) throw new Error('bad image'); return; }
  const [, , w, h] = e.r, s = { blob: file, src, iw: bmp.width, ih: bmp.height, z: 1, ox: 0, oy: 0, ...(src || isAuto ? { auto: 1 } : {}) };
  // Keep at most 2x the frame's resolution, because full-size phone photos would bloat memory, storage and every save.
  const shrink = Math.min(1, Math.max(w / s.iw, h / s.ih) * 2);
  // The server keeps common types only, so HEIC, AVIF and the like get re-encoded, and so does any big file.
  const odd = !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type);
  if (!src && (shrink < 1 || file.size > 150e3 || odd)) {
    const c = document.createElement('canvas'); c.width = Math.round(s.iw * shrink); c.height = Math.round(s.ih * shrink);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    let small = await new Promise(r => c.toBlob(r, 'image/webp', .82)); // webp keeps transparency
    if (small && small.type !== 'image/webp') small = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); // Safari cannot write webp
    if (small && (shrink < 1 || odd || small.size < file.size)) { s.blob = small; s.iw = c.width; s.ih = c.height; }
  }
  bmp.close();
  const k = Math.max(w / s.iw, h / s.ih);
  s.ox = (w - s.iw * k) / 2; s.oy = (h - s.ih * k) / 2; // start centered
  delete arriving[e.id]; dropUrl(e.id); state.slots[e.id] = s; render(e);
  status('Сохраняю картинку…');
  uploadImage(e.id).then(() => save(), handleErr);
}
function clearImage(id) {
  if (readOnly) return;
  nextTurn(id); // also stops a cover still on its way to an empty frame
  if (!(id in state.slots) && !(id in arriving)) return;
  delete arriving[id]; dropUrl(id); delete state.slots[id]; unsaved.delete(id);
  if (active === id) activate(null);
  render(BY_ID[id]);
  deleteImage(id).then(() => save(), handleErr);
}
let pickFor = null;
function pick(e) { if (readOnly) return; pickFor = e; fileInput.value = ''; fileInput.click(); }
fileInput.onchange = () => pickFor && setImage(pickFor, fileInput.files[0]);

// Ctrl+V puts an image into the selected frame, else the focused one, else the hovered one. Pasting text into inputs works as usual.
let hovered = null;
document.addEventListener('pointerover', ev => { hovered = ev.target.closest?.('.img') || null; });
document.addEventListener('paste', ev => {
  const file = [...ev.clipboardData.files].find(f => f.type.startsWith('image/'));
  if (!file) return;
  ev.preventDefault();
  const d = (active && els[active].d) || document.activeElement.closest('.img') || hovered;
  if (!d) return status('Наведи курсор на рамку (или выбери её) и вставь ещё раз', true);
  setImage(BY_ID[d.dataset.id], file);
});

// A filled frame must be selected before touch-drag moves the picture, otherwise the page could not scroll on phones.
let active = null;
function activate(id) {
  if (active) els[active].d.classList.remove('active');
  active = id;
  if (id) els[id].d.classList.add('active');
}
document.addEventListener('pointerdown', ev => { if (active && !els[active].d.contains(ev.target)) activate(null); });

const sizer = new ResizeObserver(entries => entries.forEach(en => {
  const { id, w } = en.target.dataset;
  els[id].inner.style.transform = `scale(${en.contentRect.width / w})`;
}));

function frame(e, num) {
  const id = e.id, [, , w, h] = e.r;
  const d = document.createElement('div'), inner = document.createElement('div'), img = new Image();
  d.className = 'img'; d.tabIndex = 0; d.setAttribute('role', 'button');
  d.dataset.id = id; d.dataset.w = w; d.style.aspectRatio = `${w} / ${h}`;
  inner.className = 'inner'; inner.style.width = w + 'px'; inner.style.height = h + 'px';
  img.alt = ''; inner.append(img); d.append(inner);
  if (num) { const n = document.createElement('span'); n.className = 'num'; n.textContent = num; d.append(n); }
  const tools = document.createElement('div'); tools.className = 'tools';
  const tool = (label, title, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.title = title; b.setAttribute('aria-label', title); b.onclick = ev => { ev.stopPropagation(); if (!readOnly) fn(); }; tools.append(b); };
  const zoom = f => { const s = state.slots[id]; zoomAt(s, w, h, f, w / 2, h / 2); render(e); save(); };
  tool('−', 'Уменьшить', () => zoom(1 / 1.25));
  tool('+', 'Увеличить', () => zoom(1.25));
  tool('⟳', 'Заменить картинку', () => pick(e));
  tool('×', 'Убрать картинку', () => clearImage(id));
  d.append(tools);
  els[id] = { d, inner, img, url: null, label: nomLabel(id) };
  sizer.observe(d);

  const pos = ev => { const r = d.getBoundingClientRect(), f = r.width / w; return { x: (ev.clientX - r.left) / f, y: (ev.clientY - r.top) / f }; };
  const pts = new Map();
  d.addEventListener('click', ev => {
    if (ev.target !== d) return;
    state.slots[id] ? activate(id) : pick(e);
  });
  d.addEventListener('dblclick', ev => { if (ev.target === d) pick(e); });
  d.ondragover = ev => ev.preventDefault();
  d.ondrop = ev => { ev.preventDefault(); setImage(e, ev.dataTransfer.files[0]); };

  d.onpointerdown = ev => {
    if (readOnly || ev.target !== d || !state.slots[id]) return;
    if (ev.pointerType === 'touch' && active !== id) return; // Let the page scroll. A tap selects the frame first.
    activate(id); // A mouse drags right away, and the wheel now zooms this frame.
    d.setPointerCapture(ev.pointerId); pts.set(ev.pointerId, pos(ev));
  };
  d.onpointermove = ev => {
    const prev = pts.get(ev.pointerId), s = state.slots[id];
    if (!prev || !s) return;
    const p = pos(ev);
    if (pts.size === 1) { s.ox += p.x - prev.x; s.oy += p.y - prev.y; }
    else {
      const [, o] = [...pts].find(([pid]) => pid !== ev.pointerId);
      zoomAt(s, w, h, Math.hypot(p.x - o.x, p.y - o.y) / Math.hypot(prev.x - o.x, prev.y - o.y), (p.x + o.x) / 2, (p.y + o.y) / 2);
    }
    pts.set(ev.pointerId, p); render(e);
  };
  d.onpointerup = d.onpointercancel = ev => { if (pts.delete(ev.pointerId)) save(); };
  d.addEventListener('wheel', ev => {
    const s = state.slots[id];
    if (readOnly || !s || (active !== id && !ev.ctrlKey)) return; // A plain wheel scrolls the page. The wheel zooms after a click on the frame, a trackpad pinch zooms any time.
    ev.preventDefault();
    const p = pos(ev); zoomAt(s, w, h, Math.exp(-ev.deltaY * (ev.ctrlKey ? .01 : .002)), p.x, p.y); render(e); save();
  }, { passive: false });
  d.onkeydown = ev => {
    if (readOnly || ev.target !== d) return;
    const s = state.slots[id], step = 20;
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); return pick(e); }
    if (!s) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); return clearImage(id); }
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[ev.key]) { s.ox += moves[ev.key][0]; s.oy += moves[ev.key][1]; }
    else if (ev.key === '+' || ev.key === '=') zoomAt(s, w, h, 1.1, w / 2, h / 2);
    else if (ev.key === '-') zoomAt(s, w, h, 1 / 1.1, w / 2, h / 2);
    else return;
    ev.preventDefault(); render(e); save();
  };
  return d;
}

// --- Editor. It shows one category at a time, built from CATEGORIES, and every field is a LAYOUT element. ---
const h = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
// "Альбомы года (№2)" for albums-2-artist, so a screen reader tells the many "исполнитель" fields apart. The longest id wins, so shame-year-cap does not match shame.
const NOMS = CATEGORIES.categories.flatMap(c => c.nominations);
const nomLabel = id => {
  if (id.startsWith('avatar-')) return 'Автор анкеты';
  const n = NOMS.filter(n => id.startsWith(n.id + '-')).sort((a, b) => b.id.length - a.id.length)[0];
  if (!n) return 'Анкета';
  const num = id.slice(n.id.length + 1).match(/^(\d+)-/)?.[1];
  return n.title.replace(/\s+/g, ' ') + (num ? ` (№${num})` : '');
};
console.assert(nomLabel('shame-year-cap') !== nomLabel('shame-cap') && / \(№2\)$/.test(nomLabel('albums-2-artist')) && nomLabel('avatar-cap') === 'Автор анкеты', 'nomLabel');
function input(id) {
  const e = BY_ID[id], n = h('input', 'cap');
  n.dataset.id = id;
  n.placeholder = e.ph ?? ''; n.setAttribute('aria-label', `${nomLabel(id)}: ${e.ph || 'ответ'}`);
  if (e.max) n.maxLength = e.max;
  if (id === 'avatar-cap') { n.setAttribute('autocorrect', 'off'); n.setAttribute('autocapitalize', 'none'); n.spellcheck = false; n.setAttribute('aria-describedby', 'nick-warn'); }
  n.oninput = () => { state.texts[id] = n.value; save(1200); };
  els[id] = { t: n };
  return n;
}
const photoSlot = (key, num) => h('div', 'slot', frame(BY_ID[key + '-img'], num), input(key + '-cap'));
function nomCard(n) {
  const art = h('article', 'nom k-' + n.kind, h('h3', '', n.title));
  if (n.kind === 'tracks') art.append(h('ol', 'tracks', ...Array.from({ length: n.count }, (_, i) => {
    const k = `${n.id}-${i + 1}`;
    return h('li', '', h('b', '', String(i + 1)), frame(BY_ID[k + '-img']), h('div', 'pair', input(k + '-artist'), input(k + '-name')));
  })));
  else if (n.kind === 'covers') {
    const g = h('div', 'slots', ...Array.from({ length: n.count }, (_, i) => { const k = `${n.id}-${i + 1}`; return h('div', 'slot', frame(BY_ID[k + '-img'], i + 1), input(k + '-artist'), input(k + '-name')); }));
    g.style.gridTemplateColumns = `repeat(${n.count}, minmax(0, 1fr))`; art.append(g);
  } else if (n.count) {
    const g = h('div', 'slots', ...Array.from({ length: n.count }, (_, i) => photoSlot(`${n.id}-${i + 1}`, i + 1)));
    g.style.gridTemplateColumns = `repeat(${n.count}, minmax(0, 1fr))`; art.append(g);
  } else if (SPOTIFY[n.id]) art.append(frame(BY_ID[n.id + '-img']), h('div', 'pair', input(n.id + '-artist'), input(n.id + '-name')));
  else art.append(...photoSlot(n.id).childNodes, ...(n.note ? [input(n.id + '-note')] : []));
  const keys = n.count ? Array.from({ length: n.count }, (_, i) => `${n.id}-${i + 1}`) : [n.id];
  if (SPOTIFY[n.id]) keys.forEach(k => {
    const A = els[k + '-artist'].t, N = els[k + '-name'].t;
    suggest(A, () => spotify('artist', A.value), r => ({ title: r.name }), r => {
      fill(A, r.name);
      if (n.id === 'mvs' && N.value.trim()) { const u = mvThumb({ name: N.value, artist: r.name }); if (u) cover(k + '-img', u); }
    });
    // The name field searches releases of the artist typed next to it with Spotify's artist: filter. With that field empty it searches all artists.
    suggest(N, () => spotify(SPOTIFY[n.id], A.value.trim() ? `${N.value} artist:"${A.value.trim()}"` : N.value),
      r => ({ title: r.name, sub: A.value.trim() ? '' : r.artist }),
      r => { fill(N, r.name); fill(A, r.artist); cover(k + '-img', (n.id === 'mvs' && mvThumb(r)) || r.img); });
  });
  else if (n.placeholder === 'исполнитель' || n.placeholder === 'группа' || n.placeholder === 'артист' || n.suggest === 'group') keys.forEach(k => {
    const f = els[k + '-cap'].t; // a group's photo from kprofiles if we have one, the Spotify artist picture otherwise
    suggest(f, () => spotify('artist', f.value), r => ({ title: r.name }), r => { fill(f, r.name); autoPhoto(k + '-img', r.photo || r.img); });
  });
  else if (n.placeholder === 'агентство') keys.forEach(k => {
    const f = els[k + '-cap'].t;
    suggest(f, () => {
      const q = f.value.trim().toLowerCase();
      return q ? AGENCIES.filter(a => a.name.toLowerCase().includes(q)) : null;
    }, a => ({ title: a.name }), a => { fill(f, a.name); autoLogo(k + '-img', a.logo); }, 100);
  });
  else if (!n.placeholder || n.placeholder === 'имя') keys.forEach(k => { // Idols come from kpop.db, and the group tells two "Heejin"s apart.
    // The poster shows the name only. The group goes next to it as <key>-group, so wrapped counts each Jiwoo separately
    const f = els[k + '-cap'].t, gid = k + '-group';
    suggest(f, () => f.value.trim() && fetch('/api/idols?q=' + encodeURIComponent(f.value.trim())).then(x => x.ok ? x.json() : []),
      r => ({ title: r.name, sub: r.group || '' }),
      r => { if (r.group) state.texts[gid] = r.group; else delete state.texts[gid]; fill(f, r.name);
        autoPhoto(k + '-img', r.photo && 'idol:' + r.photo); });
    f.addEventListener('blur', () => { if (!f.value) delete state.texts[gid]; }); // runs after suggest() has put back or cleared the name
  });
  return art;
}

// --- Spotify autocomplete. The server proxies the search, so the client secret stays off the page. ---
const SPOTIFY = { albums: 'album', titles: 'track', mvs: 'track', tracks: 'track', choreo: 'track' };
// An MV picked from Spotify that gemfactory knows (/api/mvs) gets the YouTube thumbnail instead of the album cover.
// Track matching ignores case, punctuation, diacritics, styled letters, "(feat. ...)" and " - Remix" tails, gemfactory's "Pre-release"
// and its "A / B" double titles. A title in brackets also counts, and so do the hand-checked aliases.
const squash = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const songs = s => {
  const clean = s.replace(/\((?:feat|prod|with|narr)\b[^()]*(?:\([^()]*\)[^()]*)*\)?/gi, '').replace(/\[.*?\]| - .*$/g, '');
  const base = clean.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '').replace(/\s*(?:~.*~|:\s*j-pop.*|\bmv)$/i, '');
  const parens = [...clean.matchAll(/\((?!feat|prod|with|narr|sped|remix|inst|.*ver|20\d\d\))([^()]*(?:\([^()]*\)[^()]*)*)\)/gi)]
    .flatMap(x => [...x[1].replace(/\(.*?\)/g, '').split(' / '), ...[...x[1].matchAll(/\(([^()]+)\)/g)].map(m => m[1])]);
  const latin = /[^\x00-\x7f]/.test(base) ? (base.match(/[a-zA-Z0-9\s'!?.,&-]{3,}/g)?.filter(w => /[a-zA-Z]{2}/.test(w)) || []) : [];
  return [...new Set([base, ...parens, ...latin].map(squash).filter(Boolean))];
};
const ARTIST_ALT = {
  '혜다': 'hyeda', '이은상': 'leeeunsang', '송하영': 'songhayoung', '송하예': 'hayeasongsonghaye',
  '한이서': 'yiseohan', '시크릿': 'secret', '미완소년': 'miiwan', '보이프렌드': 'boyfriend',
  '파랑주의보': 'wooeun우은parangjuibo', '지원': 'jiwon지엘jl', '손예지': 'sonyeji', '송선': 'songsun',
  '석션': 'suction', '유회승': 'yoohweseungnflying', '하현상': 'hahyunsang', '민영': 'minyoung',
  '이민우': 'leeminwoo', '정한x조슈아': 'jeonghanjoshuajxw', '도겸x승관': 'dxsdkseungkwan',
  'tuzi': '2z', '박지은': 'parkjieun', 'namyoujoung': 'namyujeong', 'txt': 'tomorrowxtogether'
};
const artistBlob = s => {
  let b = squash(s).replace(/gidle/g, 'idle');
  for (const [k, v] of Object.entries(ARTIST_ALT)) if (b.includes(k)) b += v;
  return b;
};
const mvThumb = r => {
  const want = songs(r.name);
  const rArts = r.artist.split(/, | - | & | x /i).flatMap(a => [a, a.replace(/\(.*?\)/g, '')]).map(artistBlob).filter(Boolean);
  const m = MVS.find(m => {
    const mArt = artistBlob(m.artist);
    return [...m.name.replace(/pre-release/gi, '').split(' / '), ...m.alt].flatMap(songs).some(t => want.includes(t))
      && rArts.some(a => mArt.includes(a));
  });
  return m && `https://i.ytimg.com/vi/${m.yt}/maxresdefault.jpg`;
};
let MVS = [{ yt: 'a', artist: 'NAYEON (TWICE)', name: 'BABY ANGEL', alt: [] }, { yt: 'b', artist: 'WayV', name: 'Vision Wings', alt: [] }, { yt: 'c', artist: 'HYOJUNG', name: '미완성일지도', alt: ['Unmapped'] },
  { yt: 'd', artist: 'Yeojin (LOONA)', name: 'Red Hot Chili Summer', alt: [] }, { yt: 'e', artist: '도겸X승관 (SEVENTEEN)', name: 'Blue', alt: [] }, { yt: 'f', artist: 'YENA(최예나)', name: 'Dime Girl(보기 드문 여자) (Feat. NOWIMYOUNG (나우아임영))', alt: [] }];
console.assert(mvThumb({ name: 'BABY ANGEL (feat. X)', artist: 'NAYEON' }) && !mvThumb({ name: 'BABY ANGEL', artist: 'aespa' }) && !mvThumb({ name: 'Nope', artist: 'NAYEON' })
  && mvThumb({ name: '鸢 (Vision Wings)', artist: 'WayV' }) && !mvThumb({ name: 'BABY ANGEL (Sped Up)', artist: 'aespa' }) && mvThumb({ name: 'Unmapped', artist: 'HYOJUNG' })
  && mvThumb({ name: 'Red Hot Chili Summer', artist: 'YEOJIN(L∞na)' }) && mvThumb({ name: 'Blue', artist: 'DxS' }) && !mvThumb({ name: '나우아임영', artist: 'YENA' }), 'mvThumb matches');
MVS = []; // the real list comes from /api/mvs
fetch('/api/mvs').then(x => x.ok ? x.json() : []).then(rs => MVS = rs).catch(() => {});
const spotify = (kind, q) => q.trim().length < 2 ? null : fetch(`/api/search?type=${kind}&q=${encodeURIComponent(q.trim())}`).then(x => x.ok ? x.json() : []);
const fill = (f, v) => {
  const key = f.dataset.id.replace(/-(cap|artist|name)$/, '');
  if (!v && f.dataset.id.endsWith('-cap')) delete state.texts[key + '-group'];
  f.value = v; state.texts[f.dataset.id] = v; save();
  // An answer wiped out takes its suggested picture with it, a picture the user put in stays
  if (!v && !['cap', 'artist', 'name'].some(x => state.texts[`${key}-${x}`]?.trim()) && isAutoSlot(key + '-img')) clearImage(key + '-img');
};
const isAutoSlot = id => !state.slots[id] ? (!arriving[id] || !!arriving[id].auto) : !!(state.slots[id].src || state.slots[id].auto);
const cover = (imgId, url) => {
  if (!BY_ID[imgId] || !isAutoSlot(imgId)) return;
  if (!url) { clearImage(imgId); return; }
  const my = nextTurn(imgId);
  return fetchBlob('/api/img?u=' + encodeURIComponent(url))
    .then(b => turn[imgId] === my && isAutoSlot(imgId) && setImage(BY_ID[imgId], b, url, true))
    // no cover is fine, the user can still paste one, but the cover of an earlier pick must not stay under the new answer
    .catch(() => {
      if (turn[imgId] !== my) return;
      if (isAutoSlot(imgId) && (imgId in state.slots || imgId in arriving)) clearImage(imgId);
      status('Не удалось загрузить обложку, попробуй выбрать ещё раз или загрузить вручную', true);
    });
};
// A picked idol or group brings its photo into an empty frame or in place of an earlier picked one (those have src/auto),
// never over a picture the user put in themselves.
const autoPhoto = (id, src) => BY_ID[id] && isAutoSlot(id) && cover(id, src);
async function autoLogo(id, logoUrl) {
  const e = BY_ID[id];
  if (!e || !isAutoSlot(id)) return;
  if (!logoUrl) { clearImage(id); return; }
  if (state.slots[id]?.logo === logoUrl) { nextTurn(id); return; }
  const my = nextTurn(id);
  try {
    const r = await fetch(logoUrl);
    if (!r.ok) throw r.status;
    const bmp = await createImageBitmap(await r.blob());
    if (turn[id] !== my || !isAutoSlot(id)) { bmp.close(); return; }
    const [, , w, h] = e.r;
    const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h);
    const g = c.getContext('2d');
    const sp = document.createElement('canvas'); sp.width = 1; sp.height = 1;
    sp.getContext('2d').drawImage(bmp, 0, 0, 1, 1);
    const [cr, cg, cb, ca] = sp.getContext('2d').getImageData(0, 0, 1, 1).data;
    g.fillStyle = ca > 240 ? `rgb(${cr},${cg},${cb})` : '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    const padX = c.width * .12, padTop = c.height * .1, availH = c.height - 90 - padTop * 1.4;
    const k = Math.min((c.width - padX * 2) / bmp.width, availH / bmp.height);
    const dw = bmp.width * k, dh = bmp.height * k;
    g.drawImage(bmp, (c.width - dw) / 2, padTop + (availH - dh) / 2, dw, dh);
    bmp.close();
    const out = await new Promise(res => c.toBlob(res, 'image/png'));
    if (!out) throw new Error('toBlob failed');
    if (turn[id] === my && isAutoSlot(id)) { await setImage(e, out, null, true); if (state.slots[id]) state.slots[id].logo = logoUrl; }
  } catch {
    if (turn[id] !== my) return;
    if (isAutoSlot(id) && (id in state.slots || id in arriving)) clearImage(id);
    status('Не удалось загрузить логотип, попробуй выбрать ещё раз или загрузить вручную', true);
  }
}
let AGENCIES = [];
fetch('/api/agencies').then(x => x.ok ? x.json() : []).then(rs => AGENCIES = rs).catch(() => {});
const acMenu = h('div', 'ac-menu'); acMenu.id = 'ac-menu'; acMenu.setAttribute('role', 'listbox');
const acLive = h('div', 'sr-only'); acLive.setAttribute('aria-live', 'polite'); document.body.append(acMenu, acLive);
// cleared first so the same text is read again. acClose bumps liveSeq to drop a pending one.
let liveSeq = 0;
const announce = t => { const seq = ++liveSeq; acLive.textContent = ''; requestAnimationFrame(() => { if (seq === liveSeq) acLive.textContent = t; }); };
let acOwner = null, acItems = [], acIdx = -1;
const acClose = () => {
  acMenu.onfocusout = null; // removing a focused option must not count as leaving the field
  acOwner?.setAttribute('aria-expanded', 'false'); acOwner?.removeAttribute('aria-activedescendant'); acOwner?.style.removeProperty('anchor-name');
  acMenu.classList.remove('open'); acMenu.replaceChildren(); acLive.textContent = ''; liveSeq++; acOwner = null; acItems = []; acIdx = -1;
};
// In browsers without CSS anchor positioning, acPlace() computes the menu position on open and again on every scroll and resize.
const ANCHORED = CSS.supports('position-area: block-end');
const acPlace = f => {
  if (ANCHORED) { f.style.setProperty('anchor-name', '--ac'); return; }
  const r = f.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1;
  acMenu.style.left = r.left / z + 'px'; acMenu.style.width = r.width / z + 'px';
  const spaceBelow = innerHeight - r.bottom;
  if (spaceBelow < 200 && r.top > spaceBelow) { acMenu.style.top = 'auto'; acMenu.style.bottom = (innerHeight - r.top + 4) / z + 'px'; }
  else { acMenu.style.bottom = 'auto'; acMenu.style.top = (r.bottom + 4) / z + 'px'; }
};
const acMark = i => {
  acIdx = i; acOwner.setAttribute('aria-activedescendant', 'ac-opt-' + i);
  [...acMenu.children].forEach((el, j) => { el.classList.toggle('on', j === i); el.setAttribute('aria-selected', j === i); });
};
if (!ANCHORED) {
  addEventListener('scroll', () => { if (acOwner) acPlace(acOwner); }, true);
  addEventListener('resize', () => { if (acOwner) acPlace(acOwner); });
}
// f is the input. find() returns the results or a promise of them, or null when there is nothing to look up yet.
// label(r) gives {title, sub}, and choose(r) does what picking it means.
// A field with suggestions keeps only a picked answer, so the results count one spelling. Typing searches, and leaving the field
// without a pick puts back what was there before, and an emptied field stays empty. Answers saved earlier are kept as they are.
function suggest(f, find, label, choose, delay = 300) {
  let timer = 0, ask = 0;
  f.oninput = null;
  f.autocomplete = 'off'; f.setAttribute('autocorrect', 'off'); f.setAttribute('autocapitalize', 'none'); f.spellcheck = false;
  f.setAttribute('role', 'combobox'); f.setAttribute('aria-autocomplete', 'list'); f.setAttribute('aria-expanded', 'false'); f.setAttribute('aria-controls', 'ac-menu');
  const confirmed = () => state.texts[f.dataset.id] ?? '';
  const pick = r => { if (acOwner !== f) return; acClose(); choose(r); }; // pointerdown and click both pick, the second one finds the menu closed
  const leave = () => { const cur = confirmed(); if (!f.value.trim()) { if (cur) fill(f, ''); else f.value = ''; } else if (f.value !== cur) f.value = cur; };
  const show = rs => {
    if (document.activeElement !== f || !rs?.length) { if (acOwner === f) acClose(); return; }
    if (acOwner !== f) acClose(); // another field's menu still waiting for its blur timer
    acOwner = f; acItems = rs.slice(0, 8); acIdx = -1; f.removeAttribute('aria-activedescendant');
    acMenu.replaceChildren(...acItems.map((r, i) => {
      const { title, sub } = label(r);
      const b = h('button', 'ac-item', h('b', '', title), ...(sub ? [h('small', '', sub)] : []));
      b.type = 'button'; b.tabIndex = -1; b.id = 'ac-opt-' + i; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', 'false');
      b.onpointerdown = ev => { ev.preventDefault(); pick(r); };
      b.onclick = () => pick(r); // VoiceOver and TalkBack send only a click
      return b;
    }));
    // a screen reader may move focus onto an option. Leaving the menu for anything but the field counts as leaving the field.
    acMenu.onfocusout = ev => { if (ev.relatedTarget !== f && !acMenu.contains(ev.relatedTarget)) { acClose(); leave(); } };
    acPlace(f); acMenu.classList.add('open'); f.setAttribute('aria-expanded', 'true');
    announce('Подсказок: ' + acItems.length);
  };
  const run = () => {
    const my = ++ask, rs = find();
    if (!rs) { if (acOwner === f) acClose(); return; }
    Promise.resolve(rs).then(res => { if (my === ask) show(res); }).catch(() => {});
  };
  f.addEventListener('input', () => { clearTimeout(timer); if (delay) timer = setTimeout(run, delay); else run(); });
  f.addEventListener('focus', ev => { if (acMenu.contains(ev.relatedTarget)) return; if (!delay) run(); }); // back from an option, the typed text is still not an answer
  f.addEventListener('blur', ev => {
    clearTimeout(timer);
    if (acMenu.contains(ev.relatedTarget)) return; // focus went onto an option, acMenu.onfocusout takes over
    setTimeout(() => { if (acOwner === f) acClose(); }, 120);
    if (document.activeElement === f) return; // the whole window lost focus, the user is still in this field
    leave();
  });
  f.addEventListener('keydown', ev => {
    if (ev.isComposing || ev.keyCode === 229) return; // an IME is still composing, its Enter is not a pick
    if (acOwner !== f || !acItems.length) return;
    if (ev.key === 'ArrowDown') { ev.preventDefault(); acMark((acIdx + 1) % acItems.length); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); acMark((acIdx - 1 + acItems.length) % acItems.length); }
    else if (ev.key === 'Enter' && acIdx >= 0) { ev.preventDefault(); pick(acItems[acIdx]); }
    else if (ev.key === 'Escape') { ev.preventDefault(); acClose(); }
  });
}
const CATS = CATEGORIES.categories, pad = i => String(i).padStart(2, '0');
function nomRows(nList) {
  const wrap = h('div', 'noms'), cards = nList.map(nomCard);
  const row = idxs => {
    if (!idxs.length) return;
    wrap.append(h('div', idxs.length === 1 ? 'nom-row single' : 'nom-row', ...idxs.map(idx => {
      const n = nList[idx], c = cards[idx], slots = n.count || 1;
      const [, , w, ht] = BY_ID[n.count ? `${n.id}-1-img` : `${n.id}-img`].r;
      if (idxs.length > 1) c.style.flex = `${slots * (w / ht)} 0 ${28 + (slots - 1) * 12}px`;
      return c;
    })));
  };
  if (nList.every(n => n.kind !== 'covers' && n.kind !== 'tracks')) {
    if (nList[0]?.id === 'idol') { row([0, 1]); row([2, 3, 4, 5]); }
    else if (nList[0]?.id === 'event') { row([0]); row([1, 2, 3]); }
    else row(nList.map((_, i) => i));
  } else {
    const tail = [];
    nList.forEach((n, i) => {
      if (n.kind === 'covers' || n.kind === 'tracks') { row(tail.splice(0)); wrap.append(cards[i]); }
      else tail.push(i);
    });
    row(tail);
  }
  return wrap;
}
const panels = CATS.map((c, i) => {
  const n = CATS.length;
  const btn = (cls, text, fn) => { const b = h('button', 'btn ' + cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const head = h('div', 'cat-head', h('b', '', `${pad(i + 1)} / ${pad(n)}`), h('h2', '', c.name), h('p', '', TAG[c.id] || ''));
  const prevBtn = i > 0 ? btn('btn-ghost', '← ' + CATS[i - 1].name, () => showCat(i - 1)) : h('span');
  const nextBtn = i < n - 1 ? btn('btn-main', CATS[i + 1].name + ' →', () => showCat(i + 1)) : h('span');
  const p = h('section', 'catpanel', head, nomRows(c.nominations), h('div', 'pager', prevBtn, nextBtn));
  p.hidden = true; app.append(p); return p;
});
document.getElementById('author').append(frame(BY_ID['avatar-img']), input('avatar-cap'));
const catBtns = CATS.map((c, i) => { const b = h('button', 'cat', h('b', '', pad(i + 1)), h('span', '', c.name), h('small', '')); b.type = 'button'; b.onclick = () => showCat(i); return b; });
document.getElementById('cats').append(...catBtns);
function showCat(i) {
  curCat = i;
  panels.forEach((p, j) => p.hidden = j !== i);
  catBtns.forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-current', j === i ? 'page' : 'false'); });
  activate(null);
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  if (app.getBoundingClientRect().top < 76) window.scrollTo({ top: 0, behavior });
  if (window.innerWidth <= 900 && catBtns[i]) {
    const b = catBtns[i], catsEl = document.getElementById('cats');
    catsEl.scrollTo({ left: Math.max(0, b.offsetLeft - catsEl.clientWidth / 2 + b.offsetWidth / 2), behavior });
  }
}
const themeChips = Object.entries(THEMES).map(([id, t]) => {
  const b = h('button', 'chip', h('i', ''), t.name); b.type = 'button'; b.dataset.theme = id;
  b.firstChild.style.background = t.acc; b.onclick = () => { state.theme = id; save(); }; return b;
});
document.getElementById('themes').append(...themeChips);

// --- progress, theme chips and the live preview follow every change ---
// a nomination counts as done when all its counted fields are filled
const filledNom = n => FIELDS.filter(e => nomOf(e) === n.id).every(e => state.texts[e.id]?.trim());
let pvTimer = 0;
function changed() {
  const pct = filledPct(state);
  document.getElementById('done').textContent = pct + '%';
  document.getElementById('nick-warn').hidden = !loaded || readOnly || !!state.texts['avatar-cap']?.trim(); // wrapped skips forms without a nick
  document.getElementById('bar').style.width = pct + '%';
  CATS.forEach((c, i) => catBtns[i].lastChild.textContent = `${c.nominations.filter(filledNom).length}/${c.nominations.length}`);
  themeChips.forEach(b => { const on = b.dataset.theme === state.theme; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  clearTimeout(pvTimer);
  pvTimer = setTimeout(() => drawPoster(pv.width / W).then(c => pv.getContext('2d').drawImage(c, 0, 0)).catch(() => {}), 250);
}

function fillAll() {
  LAYOUT.forEach(e => {
    if (e.k === 'text' && els[e.id]) { const t = els[e.id].t; t.tagName === 'INPUT' ? t.value = state.texts[e.id] ?? '' : t.innerText = textOf(e); }
    if (e.k === 'img') { dropUrl(e.id); render(e); }
  });
  changed();
}

// --- Export. drawPoster() is in poster.js. ---
const posterBlob = async () => {
  for (const scale of [1, 0.9]) { // iOS Safari caps canvas area at 16.77 MP; 0.9 fits under the limit
    try {
      const c = await drawPoster(scale), b = await new Promise(r => c.toBlob(r, 'image/png'));
      if (b) return b;
    } catch (err) {
      if (scale !== 1) throw err;
    }
  }
  throw new Error(`браузеру не хватило памяти на картинку ${W}×${H}`);
};
const posterFailed = err => tell('Не получилось собрать анкету: ' + err.message);

// One poster at a time per button. A second click or Enter while it draws does nothing. run() starts in this same tick, so the click still counts as the user's gesture.
const busy = (btn, run) => { if (btn.getAttribute('aria-busy')) return; btn.setAttribute('aria-busy', 'true'); run().finally(() => btn.removeAttribute('aria-busy')); };
document.getElementById('export').onclick = ev => busy(ev.currentTarget, () => posterBlob().then(b => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'anketa-2026.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}).catch(posterFailed));
// not status(), which would wipe an error or the read-only notice
const copied = (b, label, said) => { clearTimeout(b._t); b.textContent = 'Скопировано ✓'; b._t = setTimeout(() => { b.textContent = label; }, 1500); announce(said); };
document.getElementById('copy').onclick = ev => { const b = ev.currentTarget; busy(b, async () => {
  try {
    // the promise goes straight into ClipboardItem so Safari keeps the user gesture
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': posterBlob() })]);
    copied(b, 'Скопировать PNG', 'Постер скопирован');
  } catch (err) { tell('Браузер не дал скопировать картинку, скачай PNG.\n' + err); }
}); };
let previewUrl;
pv.parentElement.onclick = ev => busy(ev.currentTarget, () => posterBlob().then(b => {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(b);
  dlg.querySelector('img').src = previewUrl; dlg.showModal();
}).catch(posterFailed));

document.getElementById('reset').onclick = async () => {
  if (!await ask('Удалить все картинки и подписи?', 'Удалить')) return;
  clearTimeout(saveTimer); saveTimer = 0;
  const ids = [...new Set([...Object.keys(state.slots), ...Object.keys(arriving)])];
  arriving = {}; state = { theme: state.theme, slots: {}, texts: {} }; unsaved.clear(); activate(null); fillAll();
  Object.keys(turn).forEach(nextTurn); // covers still on their way stay out of the emptied form
  saving = saving.catch(() => {}).then(() => Promise.all(ids.map(id => api('/img/' + id, { method: 'DELETE', headers: version ? { 'X-Version': version } : {} })))).then(() => save(), handleErr);
};
document.getElementById('link').onclick = ev => {
  const b = ev.currentTarget;
  const link = location.origin + '/a/' + FORM;  // never the admin url, it holds the token
  navigator.clipboard.writeText(link).then(() => copied(b, 'Моя ссылка', 'Ссылка скопирована'),
    () => prompt('Скопируй ссылку на свою анкету:', link));
};

async function load(notice = '') {
  const myLoad = ++loadSeq;
  let r;
  try { r = await (await api()).json(); }
  catch (e) {
    if (myLoad !== loadSeq) return;
    if (e === 404) try { if (localStorage.getItem('anketa-form') === FORM) localStorage.removeItem('anketa-form'); } catch {} // the home page stops offering it
    status(e === 404 ? 'Анкета не найдена: проверь ссылку' : 'Не удалось загрузить анкету: обнови страницу', true); return fillAll();
  }
  if (myLoad !== loadSeq) return;
  clearTimeout(saveTimer); saveTimer = 0;
  unsaved.clear();
  Object.keys(turn).forEach(nextTurn);
  // Texts show at once. Pictures follow one by one, because a questionnaire can hold dozens of them, which takes a while on a slow line.
  const pubs = r.images || {}, autoSet = new Set(r.auto || []); // the version of each slot, so the browser cache can keep each picture until it changes
  arriving = Object.fromEntries(Object.keys(pubs).filter(id => BY_ID[id]).map(id => {
    const m = r.state.slots?.[id] ? { ...r.state.slots[id] } : null;
    return [id, autoSet.has(id) ? { ...(m || {}), auto: 1 } : m];
  }));
  state = { theme: r.state.theme || 'neon', texts: r.state.texts || {}, slots: {} }; version = r.version;
  if (state.texts['choreo-cap'] && !state.texts['choreo-name']) state.texts['choreo-name'] = state.texts['choreo-cap'];
  loaded = true;
  if (!readOnly) notice ? status(notice, true) : status('Сохранено');
  if (!readOnly && !ADMIN) try { localStorage.setItem('anketa-form', FORM); } catch {} // the home page offers to continue this one
  fillAll();
  await Promise.all(Object.keys(arriving).map(async id => {
    try {
      const blob = await fetchBlob(`/api/forms/${FORM}/img/${id}?v=${pubs[id]}`, ADMIN ? { headers: { 'X-Admin': ADMIN } } : {});
      if (myLoad !== loadSeq || !(id in arriving)) return; // superseded load, or replaced/removed while it was downloading
      const m = arriving[id], e = BY_ID[id];
      let slot;
      if (m && m.iw && m.ih) slot = { blob, z: 1, ox: 0, oy: 0, ...m };
      else { // The picture was saved but its position was not, so center it.
        const bmp = await createImageBitmap(blob), [, , w, h] = e.r, k = Math.max(w / bmp.width, h / bmp.height);
        slot = { blob, iw: bmp.width, ih: bmp.height, z: 1, ox: (w - bmp.width * k) / 2, oy: (h - bmp.height * k) / 2, ...(m?.auto ? { auto: 1 } : {}) };
        bmp.close();
      }
      if (myLoad !== loadSeq || !(id in arriving)) return;
      delete arriving[id]; state.slots[id] = slot; dropUrl(id); render(e); changed();
    } catch { /* this picture stays where the server has it, and meta() keeps its saved position */ }
  }));
}
function lock() { // After the deadline the page only shows the questionnaire and exports it.
  readOnly = true; document.body.classList.add('ro'); activate(null);
  document.querySelectorAll('input.cap').forEach(n => n.disabled = true);
  status('Сбор анкет закрыт: анкету можно только смотреть и скачать');
}
showCat(0);
function countdown(c) { // the time left in the header, like the timer on the home page
  const el = document.getElementById('left'), end = new Date(c.deadline), pad = n => String(n).padStart(2, '0');
  el.title = 'Сбор закрывается ' + end.toLocaleString('ru-RU', { timeZone: c.timezone, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + ' по Москве';
  const tick = () => {
    const s = Math.max(0, Math.floor((end - Date.now()) / 1000));
    el.replaceChildren('До конца сбора ', h('b', '', `${s >= 86400 ? Math.floor(s / 86400) + ' д ' : ''}${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`));
    el.classList.toggle('soon', s < 86400);
    if (s) return;
    clearInterval(timer); el.hidden = true;
    fetch('/api/config').then(r => r.json()).then(c => { if (c.closed && !ADMIN) lock(); }).catch(() => {}); // the server decides, the local clock may be off
  };
  const timer = setInterval(tick, 1000); el.hidden = false; tick();
}
fetch('/api/config').then(r => r.json()).then(c => { if (!c.closed) countdown(c); else if (!ADMIN) lock(); }).catch(() => {}).finally(load);
document.fonts.ready.then(changed); // redraw the preview once the web fonts arrive
