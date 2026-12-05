// The details page: one long document. A contents rail on the left, a table per nomination, a participant opens as a profile.
// Search, generation and participant filters live in the top bar, which slides away while scrolling down.
const ADM = location.pathname.match(/^\/admin\/([^/]+)\/wrapped/)?.[1];

// --- helpers ---
const h = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.flat().filter(k => k != null && k !== false && k !== '')); return n; };
const at = (n, attrs) => { for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); return n; };
const on = (n, ev, f) => { n.addEventListener(ev, f); return n; };
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;
const fmt = n => Math.round(n).toLocaleString('ru-RU');
const pct = x => Math.round(x * 100) + '%';
const GENS = g => g + ({ 1: 'st', 2: 'nd', 3: 'rd' }[g] || 'th') + ' gen';
const GENC = { 5: '#FF6FB1', 4: '#C9A3D9', 3: '#8F86A0' };
const gen = g => g ? h('span', 'p-gen g' + g, GENS(g)) : null;
const ini = s => (String(s || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('') || '•').toUpperCase();
const pic = (src, name, cls = 'p-pic') => { if (!src) return h('span', cls + ' p-ph', ini(name)); const i = at(h('img', cls), { src, alt: '', loading: 'lazy', decoding: 'async' }); i.onerror = () => i.replaceWith(h('span', cls + ' p-ph', ini(name))); return i; };
const imgDlg = document.getElementById('img-dlg');
const openImg = (src, caption) => { const img = imgDlg.querySelector('img'); img.src = src; img.alt = caption || ''; imgDlg.querySelector('p').textContent = caption; imgDlg.showModal(); };
imgDlg.querySelector('img').onclick = () => imgDlg.close();
if (!('closedBy' in HTMLDialogElement.prototype)) { // light dismiss where closedby="any" is missing
  let down = null;
  imgDlg.addEventListener('pointerdown', ev => { down = ev.target; });
  imgDlg.addEventListener('click', ev => { if (ev.target === imgDlg && down === imgDlg) imgDlg.close(); });
}
const LINK = /(https?:\/\/[^\s]+|\b(?:[\w-]+\.)+(?:com|ru|be|me|io|net|org|tv|kr)\/[^\s]*)/gi;
const linkify = text => String(text).split(LINK).map((part, i) => i % 2 ? at(h('a', 'p-link', part), { href: /^https?:/.test(part) ? part : 'https://' + part, target: '_blank', rel: 'noopener noreferrer' }) : part);

// --- state: one participant, a search, a generation ---
const S = { voter: null, q: '', gen: 0 };
let redraw = () => {};
const set = patch => { Object.assign(S, patch); redraw(); };
const nickBtn = (nick, place) => { const b = at(h('button', 'p-nick' + (nick === S.voter ? ' me' : ''), h('span', '', nick), place ? h('b', '', '#' + place) : null), { type: 'button', title: nick });
  return on(b, 'click', ev => { ev.stopPropagation(); set({ voter: S.voter === nick ? null : nick }); }); };

// --- the data, ranked once: equal results share a place ---
function prep(w) {
  const noms = w.nominations.filter(n => n.top.length).map(n => {
    let place = 0, prev;
    const rows = n.top.map((t, i) => {
      const key = n.kind === 'free' ? i : `${t.points}|${t.votes}`;
      if (key !== prev) { place = i + 1; prev = key; }
      const text = [t.name, t.artist, ...(t.voters || []).map(v => v[0]), ...(t.notes || []).map(x => x[1])].join(' ').toLowerCase();
      return { ...t, place, share: n.respondents ? t.votes / n.respondents : 0, text };
    });
    return { ...n, rows, max: Math.max(...rows.map(r => n.ranked ? r.points : r.votes || 0)) || 1, gens: rows.some(r => r.gen), free: n.kind === 'free' };
  });
  const cats = [];
  for (const n of noms) { let c = cats.at(-1); if (!c || c.name !== n.category) cats.push(c = { name: n.category, noms: [] }); c.noms.push(n); }
  const nicks = Object.keys(w.people).sort((a, b) => w.people[b].answers - w.people[a].answers || a.localeCompare(b, 'ru'));
  const mine = nick => noms.flatMap(n => n.rows.filter(r => r.voters?.some(v => v[0] === nick)).map(r => ({ n, r, my: r.voters.find(v => v[0] === nick)[1] })));
  const score = (a, b) => w.matches.find(m => m.pair.includes(a) && m.pair.includes(b));
  // how often a participant's answers landed in the top 3 of a nomination
  const taste = nicks.map(nick => { let all = 0, top = 0, win = 0;
    for (const n of noms) if (!n.free) for (const r of n.rows) if (r.voters.some(v => v[0] === nick)) { all++; if (r.place <= 3) top++; if (r.place === 1) win++; }
    return { nick, all, top, win, v: all ? top / all : 0 }; }).sort((a, b) => b.v - a.v);
  const agree = noms.filter(n => !n.free && n.respondents >= 3).map(n => ({ n, v: n.rows[0].votes / n.respondents, tie: n.rows[1]?.place === 1 })).sort((a, b) => b.v - a.v);
  const answers = Object.values(w.people).reduce((a, p) => a + p.answers, 0);
  return { w, noms, cats, nicks, mine, score, taste, agree, answers };
}
// rows a nomination shows under the search and the generation filter
const visibleRows = n => n.rows.filter(r => (!S.q || r.text.includes(S.q) || n.title.toLowerCase().includes(S.q)) && (!S.gen || !n.gens || r.gen === S.gen));

// --- shared pieces: bar lists, a stacked bar, a heatmap, a nomination table, a participant's profile ---
// A bar list: label on the left, value on the right, a thin bar under the label. hl marks the picked participant's rows.
function bars(items, { max, unit = '', onPick } = {}) {
  const top = max ?? Math.max(...items.map(x => x.v), 1);
  return h('ol', 'p-bars', items.map(x => { const li = h('li', x.hl ? 'hl' : '', h('span', 'p-bn', x.n ?? ''), onPick && x.key ? on(at(h('button', 'p-bl', h('b', '', x.label), x.sub ? h('small', '', x.sub) : null), { type: 'button' }), 'click', () => onPick(x.key)) : h('span', 'p-bl', h('b', '', x.label), x.sub ? h('small', '', x.sub) : null),
    h('span', 'p-bv', x.shown ?? fmt(x.v) + unit), h('i', '', at(h('s'), { style: `width:${Math.max(1.5, x.v / top * 100)}%;${x.color ? 'background:' + x.color : ''}` })));
    return li; }));
}
function stack(parts) {
  const total = parts.reduce((a, p) => a + p.v, 0) || 1;
  return h('div', 'p-stack', h('div', 'p-stack-bar', parts.map(p => at(h('i'), { style: `flex:${p.v};background:${p.color}`, title: `${p.label}: ${pct(p.v / total)}` }))),
    h('ul', 'p-legend', parts.map(p => h('li', '', at(h('i'), { style: 'background:' + p.color }), p.label, h('b', '', pct(p.v / total))))));
}
function gensChart(D) { return stack(D.w.generations.toSorted((a, b) => b.gen - a.gen).map(g => ({ label: GENS(g.gen), v: g.points, color: GENC[g.gen] || '#4B4553' }))); }
function agenciesChart(D, k = 8) { return bars(D.w.agencies.slice(0, k).map((a, i) => ({ n: i + 1, label: a.name, sub: a.list.slice(0, 3).map(x => x[0]).join(', '), v: a.points }))); }
function tasteChart(D) { return bars(D.taste.map((t, i) => ({ n: i + 1, label: t.nick, sub: `${t.win} ${plural(t.win, 'победа', 'победы', 'побед')} · ${t.top} из ${t.all} в топ-3`, v: t.v * 100, shown: pct(t.v), hl: t.nick === S.voter, key: t.nick })), { max: 100, onPick: nick => set({ voter: nick }) }); }
function agreeChart(D, onNom, k = 6) {
  const row = ({ n, v, tie }) => ({ label: n.title.replace(/\n/g, ' '), sub: tie ? 'ничья: ' + n.rows.filter(r => r.place === 1).map(r => r.name).join(', ') : n.rows[0].name + (n.rows[0].artist ? ' · ' + n.rows[0].artist : ''), v: v * 100, shown: pct(v), key: n.id });
  return h('div', 'p-two', h('div', '', h('h4', 'p-h4', 'Единодушно'), bars(D.agree.slice(0, k).map(row), { max: 100, onPick: onNom })),
    h('div', '', h('h4', 'p-h4', 'Мнения разошлись'), bars(D.agree.slice(-k).reverse().map(row), { max: 100, onPick: onNom })));
}
// Every pair's score in a grid. A pair needs 3 shared artists, an empty cell has fewer.
function heatmap(D) {
  const ns = D.nicks.filter(n => D.w.matches.some(m => m.pair.includes(n))), top = Math.max(...D.w.matches.map(m => m.score), 1);
  const g = at(h('div', 'p-heat'), { style: `grid-template-columns: minmax(5.5rem, 9rem) repeat(${ns.length}, minmax(1.4rem, 2.4rem))` });
  g.append(h('span'), ...ns.map((_, i) => h('span', 'p-hc', String(i + 1))));
  ns.forEach((a, i) => { g.append(h('span', 'p-hn' + (a === S.voter ? ' me' : ''), `${i + 1}. ${a}`));
    ns.forEach(b => { const m = a !== b && D.score(a, b), c = m ? at(h('button', 'p-hx'), { type: 'button', title: `${a} ⇄ ${b}: ${m.score}% · ${m.shared} общих`, 'aria-label': `${a} и ${b}: ${m.score}%` }) : h('span', 'p-hx none');
      if (m) { c.style.background = `rgba(255,111,177,${0.12 + 0.88 * m.score / top})`; c.textContent = m.score; on(c, 'click', () => set({ voter: a })); } g.append(c); }); });
  return at(h('div', 'p-heatbox', g), { tabindex: '0', role: 'region', 'aria-label': 'Мэтчи: таблица совпадений' });
}
// One nomination as a table: place, answer, two numbers, who voted with their places and notes.
// The tables are grids of divs so a row can fold on a phone; the roles keep them tables for screen readers.
const roles = t => { t.setAttribute('role', 'table'); for (const r of t.querySelectorAll(':scope > .p-tr')) { r.setAttribute('role', 'row'); for (const c of r.children) c.setAttribute('role', r.classList.contains('head') ? 'columnheader' : 'cell'); } return t; };
function nomTable(n, { limit = 10, all = false, onMore } = {}) {
  const rows = visibleRows(n), cut = all || S.q ? rows.length : limit;
  if (n.free) return h('ol', 'p-free', rows.slice(0, cut).map(r => { const nick = r.voters[0]?.[0];
    const img = r.img ? on(at(h('button', 'p-free-img'), { type: 'button', 'aria-label': 'Увеличить фото' }), 'click', () => openImg(r.img, `${nick} · ${r.name}`)) : null; if (img) img.append(pic(r.img, r.name));
    return h('li', nick === S.voter ? 'hl' : '', img, nick ? nickBtn(nick) : null, h('span', '', linkify(r.name))); }), rows.length > cut ? h('li', '', moreBtn(rows.length - cut, onMore)) : null);
  const [l1, l2] = n.ranked ? ['Баллы', 'Голоса'] : ['Голоса', 'Доля'];
  return roles(h('div', 'p-table', h('div', 'p-tr head', h('span', 'p-tn', '#'), h('span', '', 'Ответ'), h('span', 'p-t1', l1), h('span', 'p-t2', l2), h('span', '', 'Кто голосовал')),
    rows.slice(0, cut).map(r => { const notes = new Map(r.notes || []);
      return h('div', 'p-tr' + (r.place === 1 && n.rows.filter(x => x.place === 1).length === 1 ? ' win' : '') + (S.voter && r.voters.some(v => v[0] === S.voter) ? ' hl' : ''),
        h('span', 'p-tn', String(r.place)), h('span', 'p-tname', h('b', '', r.name), r.artist ? h('span', '', r.artist) : null, gen(r.gen)),
        at(h('span', 'p-t1', n.ranked ? fmt(r.points) : String(r.votes)), { 'data-u': n.ranked ? '' : ' гол.' }), at(h('span', 'p-t2', n.ranked ? `${r.votes}` : pct(r.share)), { 'data-u': n.ranked ? ' гол.' : '' }),
        h('span', 'p-who', r.voters.map(([nick, place]) => h('span', '', nickBtn(nick, n.ranked ? place : null), notes.has(nick) ? h('q', '', notes.get(nick)) : null)))); }),
    rows.length > cut ? moreBtn(rows.length - cut, onMore) : null, !rows.length ? h('p', 'p-faint', 'Нет ответов под фильтр.') : null));
}
const moreBtn = (k, f) => on(at(h('button', 'p-more', `Показать ещё ${k}`), { type: 'button' }), 'click', f);
function artistsTable(D, kind, { limit = 15, all, onMore } = {}) {
  const list = (kind === 'idols' ? D.w.idols : D.w.artists).filter(a => (!S.gen || a.gen === S.gen) && (!S.q || [a.name, a.agency, a.group].join(' ').toLowerCase().includes(S.q)));
  const cut = all || S.q ? list.length : limit;
  return roles(h('div', 'p-table art', h('div', 'p-tr head', h('span', 'p-tn', '#'), h('span', '', kind === 'idols' ? 'Айдолка' : 'Артист'), h('span', 'p-t1', 'Баллы'), h('span', 'p-t2', 'Людей'), h('span', '', 'Чаще всего в номинациях')),
    list.slice(0, cut).map((a, i) => h('div', 'p-tr' + (i === 0 ? ' win' : '') + (S.voter && a.by?.[S.voter] ? ' hl' : ''), h('span', 'p-tn', String(i + 1)),
      h('span', 'p-tname', h('b', '', a.name), h('span', '', kind === 'idols' ? a.group : a.agency || ''), gen(a.gen)), h('span', 'p-t1', fmt(a.points)),
      h('span', 'p-t2', String(a.people ?? a.voters.length)), h('span', 'p-who p-cats', a.cats.slice(0, 4).map(([c, k]) => h('span', '', c, h('b', '', ' ' + k)))))),
    list.length > cut ? moreBtn(list.length - cut, onMore) : null));
}
// A participant: the numbers, closest people, favourite artists, and every answer with where it ended up.
function profile(D, nick, { onNom } = {}) {
  const p = D.w.people[nick], mine = D.mine(nick), others = D.nicks.filter(x => x !== nick).map(x => ({ x, m: D.score(nick, x) })).filter(o => o.m).sort((a, b) => b.m.score - a.m.score);
  const favs = D.w.artists.filter(a => a.by?.[nick]).map(a => ({ label: a.name, sub: a.by[nick][1].slice(0, 3).map(c => c[0]).join(', '), v: a.by[nick][0], color: GENC[a.gen] })).sort((a, b) => b.v - a.v).slice(0, 8);
  const t = D.taste.find(x => x.nick === nick);
  return h('div', 'p-profile',
    h('div', 'p-kpis', kpi(p.answers, plural(p.answers, 'ответ', 'ответа', 'ответов')), kpi(`${p.noms}/${D.w.nominations.length}`, 'номинаций'),
      kpi(pct(p.answers ? p.own.length / p.answers : 0), 'не назвал никто другой'), t ? kpi(pct(t.v), 'ответов в топ-3') : null, t ? kpi(t.win, plural(t.win, 'победа', 'победы', 'побед')) : null),
    h('div', 'p-two', h('div', '', h('h4', 'p-h4', 'Ближе всех по вкусу'), others.length ? bars(others.slice(0, 6).map(o => ({ label: o.x, sub: `${o.m.shared} общих артистов · ${o.m.same} одинаковых ответов`, v: o.m.score, shown: o.m.score + '%', key: o.x })), { max: 100, onPick: x => set({ voter: x }) }) : h('p', 'p-faint', 'Нет пар от 3 общих артистов.')),
      h('div', '', h('h4', 'p-h4', 'Любимые артисты'), bars(favs, { unit: '' }))),
    h('h4', 'p-h4', 'Все ответы'),
    roles(h('div', 'p-table mine', h('div', 'p-tr head', h('span', '', 'Номинация'), h('span', '', 'Ответ'), h('span', 'p-t3', 'Место в анкете'), h('span', 'p-t1', 'Баллов дал'), h('span', 'p-t2', 'Место в итоге')),
      mine.filter(({ r, n }) => !S.q || r.text.includes(S.q) || n.title.toLowerCase().includes(S.q)).map(({ n, r, my }) => {
        const nom = onNom ? on(at(h('button', 'p-tnom pick', n.title.replace(/\n/g, ' ')), { type: 'button', role: 'cell' }), 'click', () => onNom(n.id)) : h('span', 'p-tnom', n.title.replace(/\n/g, ' '));
        const only = !n.free && r.votes === 1;
        return h('div', 'p-tr' + (r.place === 1 && !n.free ? ' win' : ''), nom, h('span', 'p-tname', h('b', '', linkify(r.name)), r.artist ? h('span', '', r.artist) : null, only ? h('span', 'p-tag', 'больше никто') : null),
          n.ranked ? at(h('span', 'p-t3', '#' + my), { 'data-u': ' в анкете' }) : h('span', 'p-t3'), n.ranked ? at(h('span', 'p-t1', String(placePoints(my, n.slots))), { title: `из ${fmt(r.points)} у ответа`, 'data-u': ' б.' }) : h('span', 'p-t1'), n.free ? h('span', 'p-t2') : at(h('span', 'p-t2', `${r.place} из ${n.rows.length}`), { 'data-u': ' в итоге' })); }))));
}
const placePoints = (place, slots) => 100 - Math.floor(50 * (place - 1) / slots); // wrapped.place_points with a 1-based place
const kpi = (v, label) => h('div', 'p-kpi', h('b', '', String(v)), h('span', '', label));
const overviewKpis = D => h('div', 'p-kpis', kpi(D.w.forms, plural(D.w.forms, 'анкета', 'анкеты', 'анкет')), kpi(fmt(D.answers), 'ответов'), kpi(D.noms.length, 'номинаций'), kpi(D.w.artists.length, 'артистов'),
  kpi(pct(D.agree.reduce((a, x) => a + x.v, 0) / (D.agree.length || 1)), 'в среднем за победителя'));
const searchBox = () => { const i = at(h('input', 'p-search'), { type: 'search', placeholder: 'Найти ответ или ник', 'aria-label': 'Поиск', autocapitalize: 'none', spellcheck: 'false' }); i.value = S.q;
  return on(i, 'input', () => set({ q: i.value.trim().toLowerCase() })); };
const voterSelect = D => { const s = at(h('select', 'p-select'), { 'aria-label': 'Участник' }); s.append(h('option', '', 'Все участники'), ...D.nicks.map(n => at(h('option', '', n), { value: n })));
  s.value = S.voter || 'Все участники'; return on(s, 'change', () => set({ voter: s.value === 'Все участники' ? null : s.value })); };
const genSeg = D => { const gs = D.w.generations.map(g => g.gen).sort((a, b) => b - a);
  return h('div', 'p-seg', [0, ...gs].map(g => on(at(h('button', '', g ? GENS(g).slice(0, -4) : 'Все gen'), { type: 'button', 'aria-pressed': String(S.gen === g), title: g ? GENS(g) : 'Все поколения' }), 'click', () => set({ gen: g })))); };
const links = () => h('nav', 'p-links', at(h('a', '', 'Анкеты'), { href: ADM ? `/admin/${ADM}` : '/forms' }), at(h('a', '', '← Истории'), { href: ADM ? `/admin/${ADM}/wrapped` : '/wrapped' }));
const logo = () => at(h('a', 'p-logo', 'kpopmaxxing ', h('em', '', '2026')), { href: '/' });
// Where scroll-state queries are missing (Safari, Firefox), a scroll listener hides the bar instead.
function hideOnScroll(bar) {
  if (CSS.supports('container-type', 'scroll-state')) return bar;
  let lastY = scrollY;
  addEventListener('scroll', () => { const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight)); if (y === lastY) return;
    bar.classList.toggle('is-hidden', y > lastY && y > bar.offsetHeight); lastY = y; }, { passive: true });
  return bar;
}

// --- the page ---
function page(D) {
  const all = new Set();
  const top = hideOnScroll(h('div', 'a-top p-hide')), wrap = h('div', 'a-wrap'), toc = at(h('nav', 'a-toc'), { 'aria-label': 'Содержание' }), main = h('main', '');
  document.body.prepend(top, wrap); wrap.append(toc, main);
  const jump = at(h('select', 'p-select a-jump'), { 'aria-label': 'Перейти к разделу' });
  on(jump, 'change', () => { document.getElementById('a-' + jump.value)?.scrollIntoView(); jump.selectedIndex = 0; });
  const q = searchBox(), vs = voterSelect(D), gs = genSeg(D), gens = [0, ...D.w.generations.map(g => g.gen).sort((a, b) => b - a)];
  top.append(h('div', 'a-bar', logo(), q, vs, gs, links(), jump));
  const bar = () => { vs.value = S.voter || 'Все участники'; [...gs.children].forEach((b, i) => b.setAttribute('aria-pressed', String(S.gen === gens[i])));
    for (const x of [gs, jump]) { x.classList.toggle('is-off', !!S.voter); x.inert = !!S.voter; } };
  const sec = (id, title, meta, body) => { const s = at(h('section', 'a-sec', h('h3', '', title), meta ? h('p', 'a-meta', meta) : null, body), { id: 'a-' + id, tabindex: '-1' }); return s; };
  const goNom = id => { set({ voter: null }); requestAnimationFrame(() => document.getElementById('a-' + id)?.scrollIntoView()); };
  redraw = () => {
    bar();
    if (S.voter) { toc.replaceChildren(); main.replaceChildren(h('div', 'a-pf', h('h2', '', S.voter), on(at(h('button', '', '× Все участники'), { type: 'button' }), 'click', () => set({ voter: null }))), profile(D, S.voter, { onNom: goNom })); scrollTo(0, 0); return; }
    const parts = [], tocParts = [], opts = [at(h('option', '', 'Перейти к…'), { disabled: '', selected: '' })];
    const add = (group, id, title, meta, body, hide) => { if (hide) return; parts.push(sec(id, title, meta, body)); tocParts.push([group, id, title]); };
    const redo = id => () => { all.add(id); redraw(); };
    if (!S.q) {
      parts.push(h('h2', 'a-h2', 'Обзор'));
      add('Обзор', 'kpi', 'Коротко', null, overviewKpis(D));
      add('Обзор', 'agree', 'Где мы согласны', 'Доля анкет, где назван победитель номинации. Клик открывает номинацию.', agreeChart(D, goNom));
      add('Обзор', 'gens', 'Поколения', 'Доля баллов за группы каждого поколения.', gensChart(D));
      add('Обзор', 'agencies', 'Агентства', 'Баллы за артистов агентства.', agenciesChart(D, all.has('agencies') ? 99 : 8));
      add('Обзор', 'taste', 'Мейнстрим или андеграунд', 'Доля ответов участника, попавших в топ-3 номинации. Клик открывает профиль.', tasteChart(D));
      add('Обзор', 'matches', 'Мэтчи', 'Совпадение вкусов пары, в процентах. Пустая клетка: меньше 3 общих артистов. Клик открывает профиль строки.', heatmap(D));
    }
    parts.push(h('h2', 'a-h2', 'Рейтинги'));
    add('Рейтинги', 'artists', 'Группы и артисты', 'Баллы за все упоминания. Айдолка засчитывается своей группе.', artistsTable(D, 'artists', { all: all.has('artists'), onMore: redo('artists') }));
    add('Рейтинги', 'idols', 'Айдолки', 'Баллы из номинаций про одну айдолку.', artistsTable(D, 'idols', { all: all.has('idols'), onMore: redo('idols') }));
    for (const c of D.cats) {
      const vis = c.noms.filter(n => visibleRows(n).length);
      if (!vis.length) continue;
      parts.push(h('h2', 'a-h2', c.name));
      for (const n of vis) add(c.name, n.id, n.title.replace(/\n/g, ' '), n.free ? `${n.rows.length} ${plural(n.rows.length, 'ответ', 'ответа', 'ответов')}` : `${n.respondents} ${plural(n.respondents, 'анкета', 'анкеты', 'анкет')} · ${n.rows.length} ${plural(n.rows.length, 'ответ', 'ответа', 'ответов')}`,
        nomTable(n, { all: all.has(n.id), onMore: redo(n.id) }));
    }
    if (S.q && !tocParts.some(([, id]) => !['artists', 'idols'].includes(id))) parts.push(h('p', 'p-faint', 'Больше ничего не найдено.'));
    main.replaceChildren(...parts);
    let last; toc.replaceChildren(...tocParts.flatMap(([g, id, t]) => { const a = at(h('a', '', t), { href: '#a-' + id }); a.dataset.id = id; const head = g !== last ? h('b', '', g) : null; last = g; return head ? [head, a] : [a]; }));
    jump.replaceChildren(...opts, ...tocParts.map(([g, id, t]) => at(h('option', '', `${g} · ${t}`), { value: id })));
    spy();
  };
  // scroll-target-group picks the next section when sections are short, so the current one is the last whose top passed the bar
  let pin, cur;
  const mark = a => { if (a === cur) return; cur = a; for (const x of toc.querySelectorAll('a')) x.setAttribute('aria-current', String(x === a)); a?.scrollIntoView({ block: 'nearest' }); };
  const spy = () => { if (pin?.isConnected) return mark(pin); let id; for (const s of main.querySelectorAll('.a-sec')) if (!id || s.getBoundingClientRect().top < 120) id = s.id.slice(2); else break;
    mark(id && toc.querySelector(`a[data-id="${id}"]`)); };
  on(toc, 'click', e => { const a = e.target.closest('a'); if (a) { pin = a; mark(a); } }); // a section near the end cannot reach the top, so the clicked link stays lit
  for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, () => { pin = null; }, { passive: true });
  let raf; addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(spy); }, { passive: true });
  redraw();
}

// no-cache, because a copy the browser kept from before a reopened deadline would show stale results
fetch(ADM ? `/api/admin/${ADM}/wrapped` : '/api/wrapped', { cache: 'no-cache' }).then(async r => {
  const loading = document.getElementById('loading');
  if (r.status === 403) return loading.replaceChildren('Подробные данные откроются вместе с итогами. ', at(h('a', 'p-link', 'На главную'), { href: '/' }));
  if (!r.ok) throw new Error(r.status);
  const w = await r.json();
  loading.remove();
  page(prep(w));
}).catch(e => { clientError('load: ' + e); document.getElementById('loading').textContent = 'Не удалось загрузить итоги, обнови страницу. ' + e; });
