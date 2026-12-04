const ADMIN = location.pathname.match(/^\/admin\/([^/]+)\/wrapped/)?.[1];
if (ADMIN) {
  document.getElementById('back').href = `/admin/${ADMIN}/wrapped`;
  document.getElementById('forms-link').href = `/admin/${ADMIN}`;
}
const app = document.getElementById('app'), side = document.getElementById('side'), nav = document.getElementById('nav');
const votersBar = document.getElementById('voters-bar'), votersLabel = document.getElementById('voters-label'), q = document.getElementById('q');
const toggleVotersBtn = document.getElementById('toggle-voters');
const imgDlg = document.getElementById('img-dlg');
const scrollBehavior = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
imgDlg.querySelector('img').onclick = () => imgDlg.close();
if (!('closedBy' in HTMLDialogElement.prototype)) {
  let down = null;
  imgDlg.addEventListener('pointerdown', ev => { down = ev.target; });
  imgDlg.addEventListener('click', ev => { if (ev.target === imgDlg && down === imgDlg) imgDlg.close(); });
}
const openImg = (src, caption) => { const img = imgDlg.querySelector('img'); img.src = src; img.alt = caption || ''; imgDlg.querySelector('p').textContent = caption; imgDlg.showModal(); };
const h = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k != null && k !== false)); return n; };
const ini = name => {
  const parts = String(name || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '•';
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
};
const pic = (src, name, onFail) => { const ph = () => h('span', 'ph', ini(name)); if (!src) return ph(); const i = h('img'); i.src = src; i.alt = ''; i.loading = 'lazy'; i.decoding = 'async';
  let tries = 0; i.onerror = () => { if (++tries < 3) return setTimeout(() => { i.src = src + (src.includes('?') ? '&' : '?') + 'retry=' + tries; }, 1500 * tries);
    (onFail || (p => i.replaceWith(p)))(ph()); };
  return i; };
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;
const pad = n => String(n).padStart(2, '0');
const GENS = g => g + ({ 1: 'st', 2: 'nd', 3: 'rd' }[g] || 'th') + ' gen';
const GEN = g => g ? h('span', 'gen g' + g, GENS(g)) : null;

let activeVoter = null, activeGen = '0', curIdx = 0;
let sections = [], navBtns = [], cardToSection = new Map(), bannerEl, emptyEl, profileEl, profiles = new Map();
let ownCards = [], genBox; // [card id, build(nick)] for the cards that change with the picked participant

// Two views of the same lists: a table with who voted, or a podium of the top three with the rest below
const viewBox = document.getElementById('view');
let view = 'table';
try { if (localStorage.getItem('details-view') === 'podium') view = 'podium'; } catch {}
const setView = v => {
  view = v;
  document.body.classList.toggle('view-table', v === 'table');
  document.body.classList.toggle('view-podium', v === 'podium');
  viewBox.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  try { localStorage.setItem('details-view', v); } catch {}
  if (sections.length) applyFilters();
};
setView(view);
viewBox.onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.view !== view) setView(b.dataset.view); };

toggleVotersBtn.onclick = () => {
  const hidden = document.body.classList.toggle('hide-voters');
  toggleVotersBtn.setAttribute('aria-pressed', String(!hidden));
};

const CHIPS = 6; // tag lists show this many until the row is opened
function chipList(list, isVoters) {
  const more = !isVoters && list.length > CHIPS ? h('span', 'chip-tag more-n', `+${list.length - CHIPS}`) : null;
  return h('div', isVoters ? 'chips voters' : 'chips', ...list.map(([a, b, isNick]) => {
    if (isNick) {
      const btn = h('button', 'vchip', h('span', '', a), b ? h('b', '', b) : null);
      btn.type = 'button'; btn.title = a;
      btn.dataset.nick = a;
      btn.onclick = () => setVoter(activeVoter === a ? null : a);
      return btn;
    }
    return h('span', 'chip-tag', a, b !== '' && b != null ? ' ' : '', b !== '' && b != null ? h('b', '', String(b)) : null);
  }), more);
}

const nickBtn = nick => { const b = h('button', 'vchip', nick); b.type = 'button'; b.title = nick; b.dataset.nick = nick; b.onclick = () => setVoter(activeVoter === nick ? null : nick); return b; };

// A list shows its first rows and a button for the rest, so a long nomination never needs its own scroll.
function card(id, title, sub, rows, { wide, before, unit = '', isFree = false, voterAware = false } = {}) {
  const soleTop = rows.length === 1 || (rows.length > 1 && (rows[0].v > rows[1].v || (rows[0].pts || 0) > (rows[1].pts || 0)));
  const list = h('ol', 'rows', ...rows.map((r, i) => {
    if (isFree) {
      let imgEl = null;
      if (r.img) {
        const btn = h('button', 'free-img-btn');
        btn.type = 'button';
        btn.setAttribute('aria-label', `Увеличить фото: ${r.nick}`);
        btn.title = 'Нажми, чтобы увеличить';
        btn.onclick = ev => { ev.stopPropagation(); openImg(r.img, `${r.nick}${r.name && r.name !== 'фото' ? ' · ' + r.name : ''}`); };
        btn.append(pic(r.img, r.name || r.nick, ph => btn.replaceWith(ph)));
        imgEl = btn;
      }
      const txtEl = h('span', !r.name || r.name === 'фото' ? 'free-txt muted' : 'free-txt', r.name || 'фото');
      const li = h('li', 'r free', imgEl, nickBtn(r.nick), txtEl);
      li.dataset.text = `${r.nick} ${r.name || ''}`.toLowerCase();
      li.dataset.voters = '\x1f' + r.nick + '\x1f';
      return li;
    }
    const hasVoters = !!(r.voters && r.chips?.length);
    const cls = ['r', i === 0 && soleTop ? 'top1' : '', hasVoters ? 'has-voters' : ''].filter(Boolean).join(' ');
    const name = r.nick ? nickBtn(r.nick) : h('b', '', r.name); name.title = r.name;
    const titleLine = h('div', 't', name, !r.sub ? GEN(r.gen) : null);
    const subLine = (r.sub || (r.sub && r.gen)) ? h('div', 'r-sub', r.sub ? h('span', '', r.sub) : null, GEN(r.gen)) : null;
    const li = h('li', cls, h('span', 'n', String(i + 1)), 'img' in r ? pic(r.img, r.name) : h('span', 'ph', ini(r.name)),
      h('div', 'nm', titleLine, subLine, ...(r.notes || []).map(([nick, note]) => h('p', 'note', `«${note}» · ${nick}`))),
      h('div', 'v', String(r.v) + unit, r.small ? h('small', '', r.small) : null),
      r.chips?.length ? chipList(r.chips, !!r.chips[0][2]) : null);
    if (hasVoters) li.title = 'Нажми, чтобы показать кто голосовал';
    li.onclick = ev => { if (!ev.target.closest('button, a')) li.classList.toggle('open'); }; // an open row also shows its full name
    li.dataset.text = [r.name, r.sub, ...(r.chips || []).map(c => c[0]), ...(r.voters || []), ...(r.notes || []).map(x => x[1]), r.text].join(' ').toLowerCase();
    li.dataset.voters = r.voters ? '\x1f' + r.voters.join('\x1f') + '\x1f' : '';
    li.dataset.tie = `${r.v}|${r.pts ?? ''}|${r.votes ?? ''}`; // equal results share a place
    if (r.gen) li.dataset.gen = r.gen;
    return li;
  }));
  const more = h('button', 'more'); more.type = 'button';
  more.onclick = () => { c.dataset.all = '1'; applyFilters(); };
  const c = h('section', wide ? 'card wide' : 'card', h('h3', '', title), sub ? h('small', '', sub) : null, before, list, more);
  c.id = id;
  if (!isFree && rows.some(r => 'img' in r)) c.dataset.pics = '1'; // only lists with covers get a podium
  if (voterAware) c.dataset.voterAware = '1';
  if (rows.some(r => r.gen)) c.dataset.gens = '1';
  return c;
}

const COLORS = ['#FF6FB1', '#C9A3D9', '#8F86A0', '#6E6779', '#4B4553', '#2E2A35'];
const svg = (tag, attrs, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids.filter(Boolean)); return n; };
const chart = (title, sub, ...body) => h('section', 'chart', h('h3', '', title), sub ? h('small', '', sub) : null, ...body);

function donut(items, top, centre) {
  const head = items.slice(0, top), rest = items.slice(top).reduce((a, x) => a + x.v, 0);
  const parts = rest ? [...head, { name: 'Другие', v: rest }] : head, total = parts.reduce((a, x) => a + x.v, 0) || 1, C = 2 * Math.PI * 40;
  let at = 0;
  const ring = svg('svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': parts.map(x => `${x.name} ${Math.round(x.v / total * 100)}%`).join(', ') },
    svg('circle', { cx: 50, cy: 50, r: 40, fill: 'none', stroke: '#241D2E', 'stroke-width': 14 }),
    ...parts.map((x, i) => { const len = x.v / total * C, c = svg('circle', { cx: 50, cy: 50, r: 40, fill: 'none', stroke: COLORS[rest && i === parts.length - 1 ? 5 : i % 5], 'stroke-width': 14,
      'stroke-dasharray': `${Math.max(0, len - 0.8)} ${C}`, 'stroke-dashoffset': -at, transform: 'rotate(-90 50 50)' }, svg('title', {}, `${x.name}: ${x.v}`)); at += len; return c; }),
    svg('text', { x: 50, y: 56 }, centre));
  return h('div', 'donut', ring, h('ul', 'legend', ...parts.map((x, i) => { const dot = h('i'); dot.style.background = COLORS[rest && i === parts.length - 1 ? 5 : i % 5];
    return h('li', '', dot, h('span', '', x.name), h('b', '', Math.round(x.v / total * 100) + '%')); })));
}

function charts(w) {
  const out = []; let agree;
  out.push(chart('Поколения', 'Доля баллов за группы каждого поколения.',
    donut(w.generations.toSorted((a, b) => b.points - a.points).map(x => ({ name: GENS(x.gen), v: x.points })), 5, String(w.generations.reduce((a, x) => a + x.points, 0)))));
  out.push(chart('Агентства', 'У чьих артистов больше баллов.', donut(w.agencies.map(x => ({ name: x.name, v: x.points })), 5, String(w.agencies.length))));
  const noms = w.nominations.filter(n => n.kind !== 'free' && n.top.length && n.respondents >= 3).map(n => ({ n, p: Math.round(n.top[0].votes / n.respondents * 100) })).sort((a, b) => b.p - a.p);
  const list = (cls, title, xs) => h('div', cls, h('h4', '', title), h('ol', '', ...xs.map(({ n, p }) => {
    const a = h('a', '', n.title.replace(/\n/g, ' ')); a.href = '#' + n.id;
    a.onclick = ev => { ev.preventDefault(); goToId(n.id); };
    return h('li', '', h('div', '', h('b', '', a), h('b', '', p + '%')), h('span', '', `${n.top[0].name}${n.top[0].artist ? ' · ' + n.top[0].artist : ''}`)); })));
  if (noms.length >= 4) { const k = Math.min(5, Math.floor(noms.length / 2));
    const c = chart('Где мы согласны', 'Доля анкет, где назван победитель номинации.', h('div', 'agree', list('', 'Единодушно', noms.slice(0, k)), list('low', 'Мнения разошлись', noms.slice(-k).reverse())));
    c.classList.add('full'); agree = c; }
  const pts = w.artists.filter(a => a.people >= 2).slice(0, 40);
  if (pts.length >= 5) {
    const box = h('div', 'scatter'), devoted = pts.toSorted((a, b) => b.votes / b.people - a.votes / a.people);
    box.draw = () => {
      const W = box.clientWidth, H = box.clientHeight; if (!W || !H || W + 'x' + H === box.w) return; box.w = W + 'x' + H;
      const L = 30, B = 26, maxX = w.forms, maxY = Math.max(2, Math.ceil(Math.max(...pts.map(a => a.votes / a.people))));
      const X = v => L + v / maxX * (W - L - 10), Y = v => H - B - (v - 1) / (maxY - 1) * (H - B - 18);
      const placed = [], labels = [];
      for (const a of [...pts.slice(0, 8), ...devoted.slice(0, 3)]) {
        if (labels.includes(a)) continue;
        const x = X(a.people), y = Y(a.votes / a.people), right = x > W * .7, tw = a.name.length * 6.6 + 4, x0 = right ? x - 9 - tw : x + 9;
        if (x0 < L || x0 + tw > W || placed.some(p => Math.abs(p.y - y) < 14 && p.x0 < x0 + tw && x0 < p.x0 + p.w)) continue;
        placed.push({ x0, y, w: tw }); labels.push(a); if (labels.length >= (W > 600 ? 8 : 4)) break;
      }
      box.replaceChildren(svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Охват и преданность артистов' },
        svg('line', { x1: L, y1: H - B, x2: W - 10, y2: H - B, stroke: '#3A3148' }), svg('line', { x1: L, y1: 14, x2: L, y2: H - B, stroke: '#3A3148' }),
        svg('text', { x: W - 10, y: H - 8, 'text-anchor': 'end' }, `сколько человек назвали → (из ${maxX})`),
        svg('text', { x: 4, y: 9 }, 'раз на человека ↑'),
        ...[1, maxY].map(v => svg('text', { x: L - 6, y: Y(v) + 3, 'text-anchor': 'end' }, String(v))),
        ...pts.map(a => svg('circle', { cx: X(a.people), cy: Y(a.votes / a.people), r: 3 + Math.sqrt(a.votes) * .6, fill: a.gen === 5 ? '#FF6FB1' : a.gen === 4 ? '#C9A3D9' : '#6E6779', 'fill-opacity': .8 },
          svg('title', {}, `${a.name}: ${a.people} чел., ${a.votes} упоминаний`))),
        ...labels.map(a => { const x = X(a.people), right = x > W * .7;
          return svg('text', { class: 'lbl', x: right ? x - 9 : x + 9, y: Y(a.votes / a.people) + 4, 'text-anchor': right ? 'end' : 'start' }, a.name); })));
    };
    new ResizeObserver(box.draw).observe(box);
    out.push(chart('Любят все или фанаты', 'Чем правее точка, тем больше людей назвали артиста. Чем выше, тем в большем числе номинаций его называл каждый. Цвет показывает поколение.', box)); out.at(-1).classList.add('wide2');
  }
  return agree ? [...out, agree] : out;
}

function showSection(i, { scroll = true, updateHash = true } = {}) {
  if (i < 0 || i >= sections.length) return;
  curIdx = i;
  const filtering = !!(q.value.trim() || activeVoter); // a filter shows every section with a match, so the nav jumps to the section and keeps the filter
  if (!filtering) applyFilters();
  if (scroll) {
    if (filtering) sections[i].scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    else if (app.getBoundingClientRect().top < 76) window.scrollTo({ top: 0, behavior: scrollBehavior() });
  }
  if (updateHash && sections[i]) {
    history.replaceState(null, '', '#' + sections[i].id);
  }
  if (window.innerWidth <= 900 && navBtns[i]) {
    const b = navBtns[i];
    nav.scrollTo({ left: Math.max(0, b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2), behavior: scrollBehavior() });
  }
}

function goToId(id) {
  const secIdx = sections.findIndex(s => s.id === id);
  if (secIdx >= 0) return showSection(secIdx);
  const target = document.getElementById(id);
  if (target && cardToSection.has(id)) {
    showSection(cardToSection.get(id), { scroll: false });
    requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      target.classList.add('flash');
      setTimeout(() => target.classList.remove('flash'), 1400);
    });
  }
}

function applyFilters() {
  const s = q.value.trim().toLowerCase(), v = activeVoter;
  const filtering = !!(s || v);
  document.body.classList.toggle('voter-filter', !!v);
  app.querySelectorAll('.chart').forEach(c => { c.hidden = filtering; });
  if (bannerEl) {
    bannerEl.hidden = !v && !s;
    if (v) {
      bannerEl.querySelector('.banner-text').replaceChildren('Показаны ответы участника ', h('strong', '', v), s ? ` (поиск «${q.value.trim()}»)` : '');
      const p = profiles.get(v), m = p?.match, other = m?.pair.find(x => x !== v);
      const mate = other && h('button', 'vchip', other); if (mate) { mate.type = 'button'; mate.onclick = () => setVoter(other); }
      profileEl.replaceChildren(...(p ? [h('div', '', h('b', '', String(p.answers)), plural(p.answers, 'ответ', 'ответа', 'ответов')),
        h('div', '', h('b', '', `${p.noms}/${p.total}`), 'номинаций'),
        h('div', '', h('b', '', (p.answers ? Math.round(p.own.length / p.answers * 100) : 0) + '%'), 'не назвал никто другой'),
        m ? h('div', '', 'Лучший мэтч ', mate, ` ${m.shared} ${plural(m.shared, 'общий артист', 'общих артиста', 'общих артистов')} · ${m.score}%`) : null] : []));
    } else if (s) {
      profileEl.replaceChildren();
      bannerEl.querySelector('.banner-text').replaceChildren('Поиск по всем разделам: ', h('strong', '', `«${q.value.trim()}»`));
    }
  }
  document.querySelectorAll('.vpill').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.nick || null) === v)));
  document.querySelectorAll('.vchip').forEach(b => b.classList.toggle('me', b.dataset.nick === v));
  navBtns.forEach((b, j) => {
    const on = !filtering && j === curIdx;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });

  let visibleGroups = 0;
  app.querySelectorAll('.card').forEach(c => {
    if (v && !c.dataset.voterAware) { c.hidden = true; return; }
    const genOn = activeGen !== '0' && c.dataset.gens; // the generation filter skips cards whose rows have no generation
    const pod = view === 'podium' && c.dataset.pics, limit = filtering || genOn || c.dataset.all ? Infinity : pod ? 15 : 10;
    let idx = 0, place = 0, tie;
    c.querySelectorAll('.rows > li').forEach(li => {
      const hit = (!s || li.dataset.text.includes(s)) && (!v || li.dataset.voters.includes('\x1f' + v + '\x1f')) && (!genOn || li.dataset.gen === activeGen);
      li.hidden = !hit;
      li.classList.remove('pod', 'pod1', 'cut');
      if (!hit) return;
      idx++;
      if (li.dataset.tie !== tie) { place = idx; tie = li.dataset.tie; }
      li.classList.toggle('pod', !!pod && idx <= 3);
      li.classList.toggle('pod1', !!pod && idx === 1);
      li.classList.toggle('cut', idx > limit);
      const num = li.querySelector('.n');
      if (num) num.textContent = place;
    });
    c.hidden = !idx;
    const more = c.querySelector(':scope > .more');
    if (more) { more.hidden = idx <= limit; more.textContent = `Показать ещё ${idx - limit}`; }
  });

  sections.forEach((g, idx) => {
    if (!filtering) {
      g.hidden = idx !== curIdx;
    } else {
      const hasVisible = !!g.querySelector('.card:not([hidden]), .chart:not([hidden])');
      g.hidden = !hasVisible;
    }
    if (!g.hidden) visibleGroups++;
    navBtns[idx].disabled = filtering && g.hidden; // nothing of this participant or search there
    const pager = g.querySelector('.pager');
    if (pager) pager.hidden = filtering;
  });

  if (emptyEl) emptyEl.hidden = visibleGroups > 0;
  if (genBox) genBox.hidden = !app.querySelector('.group:not([hidden]) .card[data-gens]'); // no dead buttons where no list knows generations
}

function setVoter(nick) {
  activeVoter = nick || null;
  for (const [id, make] of ownCards) document.getElementById(id)?.replaceWith(make(activeVoter));
  applyFilters();
  if (activeVoter && app.getBoundingClientRect().top < 76) window.scrollTo({ top: 0, behavior: scrollBehavior() });
}

// Buttons that keep only the rows of one generation in every card that knows generations
function genFilter(w) {
  const gens = [...new Set(w.artists.map(a => a.gen).filter(Boolean))].sort((a, b) => b - a);
  const box = h('div', 'filters', h('span', '', 'Поколение'), ...[0, ...gens].map(g => { const b = h('button', '', g ? GENS(g) : 'Все'); b.type = 'button'; b.dataset.g = g; b.setAttribute('aria-pressed', String(String(g) === activeGen)); return b; }));
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Фильтр по поколению'); genBox = box;
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    activeGen = b.dataset.g;
    applyFilters();
  };
  return box;
}

// How often a participant's answers landed in a nomination's top 3, from the most mainstream to the most niche
function taste(w) {
  const by = new Map();
  for (const n of w.nominations) if (n.kind !== 'free') n.top.forEach((t, i) => t.voters.forEach(([nick]) => {
    const p = by.get(nick) || by.set(nick, { all: 0, top: 0, win: 0 }).get(nick);
    p.all++; if (i < 3) p.top++; if (i === 0) p.win++; // shortcut: ties for 3rd place count by list order
  }));
  const rows = [...by].map(([nick, p]) => { const own = w.people[nick]?.own.length || 0, all = w.people[nick]?.answers || p.all;
    return { nick, name: nick, v: Math.round(p.top / p.all * 100), sub: `${p.win} ${plural(p.win, 'победа', 'победы', 'побед')} · ${Math.round(own / all * 100)}% уникальных`,
      small: `${p.top} из ${p.all}`, voters: [nick] }; }).sort((a, b) => b.v - a.v || a.nick.localeCompare(b.nick, 'ru'));
  return card('taste', 'Мейнстрим или андеграунд', 'Доля ответов, попавших в топ-3 номинации. Победы: ответ занял первое место. Уникальные: больше никто так не ответил.', rows, { unit: '%', voterAware: true });
}

function render(w) {
  app.replaceChildren();
  nav.replaceChildren();
  votersBar.replaceChildren();
  sections = []; navBtns = []; cardToSection = new Map();

  if (ADMIN) app.append(h('p', 'preview', 'Предпросмотр для админа: живые цифры, без исключённых анкет.'));

  app.append(h('div', 'top-info',
    h('details', 'about', h('summary', '', `${w.forms} ${plural(w.forms, 'анкета', 'анкеты', 'анкет')} · как считали`),
      h('p', '', 'Баллы: в рейтинге первое место даёт 100, последнее около 50 (в топ-5 это 100, 90, 80, 70, 60), ответ в номинации без мест тоже 100. Так одно первое место проигрывает двум последним, а при равных баллах решает число голосов. ' +
        'Артисты, айдолки, поколения и агентства складывают баллы всех упоминаний, кроме Потери, Позора и Флопа года. ' +
        'Клик по любому нику отфильтрует ответы этого участника. Поколение считаем по году дебюта: 4th gen с 2018, 5th gen с 2023.')),
    genFilter(w)));

  const resetBtn = h('button', '', 'Сбросить');
  resetBtn.type = 'button';
  resetBtn.onclick = () => { q.value = ''; setVoter(null); };
  profileEl = h('div', 'profile');
  bannerEl = h('div', 'filter-banner', h('span', 'banner-text', ''), resetBtn, profileEl);
  bannerEl.hidden = true;
  app.append(bannerEl);

  // Collect participants across all nominations for the sidebar filter
  const voterCounts = new Map();
  for (const n of w.nominations) {
    const seenInNom = new Set();
    for (const t of n.top) for (const [nick] of t.voters) seenInNom.add(nick);
    for (const nick of seenInNom) voterCounts.set(nick, (voterCounts.get(nick) || 0) + 1);
  }
  // A participant's plate shows answers, nominations, answers nobody else gave and the closest match
  profiles = new Map(Object.entries(w.people).map(([nick, p]) => [nick, { ...p, total: w.nominations.length, match: w.matches.find(m => m.pair.includes(nick)) }])); // matches come closest first
  const voterList = [...voterCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'));
  if (voterList.length) {
    const allPill = h('button', 'vpill', h('span', '', 'Все'), h('small', '', String(w.forms)));
    allPill.type = 'button'; allPill.setAttribute('aria-pressed', 'true');
    allPill.onclick = () => setVoter(null);
    votersBar.append(allPill, ...voterList.map(([nick, cnt]) => {
      const b = h('button', 'vpill', h('span', '', nick), h('small', '', String(cnt)));
      b.type = 'button'; b.dataset.nick = nick; b.setAttribute('aria-pressed', 'false');
      b.onclick = () => setVoter(activeVoter === nick ? null : nick);
      return b;
    }));
  } else {
    votersLabel.hidden = true;
    votersBar.hidden = true;
  }

  const rawGroups = [];
  const addGroup = (id, title, subtitle, cards, isOv = false) => {
    rawGroups.push({ id, title, subtitle, cards, isOv });
  };

  // With a participant picked, artists and idols show that participant's own points and nominations, in their own order
  const mine = (list, v) => v ? list.filter(a => a.by?.[v]).map(a => ({ ...a, own: a.by[v] })).sort((a, b) => b.own[0] - a.own[0]) : list;
  const arts = v => card('artists', 'Группы и артисты', v ? `Баллы, которые дал(а) ${v}, и в каких номинациях. Без фильтра здесь общие баллы.` : 'Баллы за все упоминания в номинациях про артистов. Айдолка засчитывается своей группе.',
    mine(w.artists, v).map(a => ({ name: a.name, sub: a.agency || '', img: a.img, gen: a.gen, v: a.own ? a.own[0] : a.points, small: a.own ? `из ${a.points} у всех` : `${a.people} чел. · ${a.votes} упом.`, chips: a.own ? a.own[1] : a.cats, voters: a.voters })),
    { wide: true, unit: ' б.', voterAware: true });
  const idols = v => card('idols', 'Айдолки', v ? `Баллы, которые дал(а) ${v}, и в каких номинациях. Без фильтра здесь общие баллы.` : 'Баллы из номинаций про одну айдолку: самая-самая, звания, скиллы, биаски. Только те, кто есть в базе.',
    mine(w.idols, v).map(a => ({ name: a.name, sub: a.group, img: a.img, gen: a.gen, v: a.own ? a.own[0] : a.points, small: a.own ? `из ${a.points} у всех` : `${a.voters.length} чел. · ${a.votes} гол.`, chips: a.own ? a.own[1] : a.cats, voters: a.voters })),
    { voterAware: true, unit: ' б.' });
  ownCards = [['artists', arts], ['idols', idols]];

  const g = Object.fromEntries(w.generations.map(x => [x.gen, x])), g5 = g[5] || { points: 0, artists: 0 }, g4 = g[4] || { points: 0, artists: 0 };
  const vs = (x, label, win) => h('div', win ? 'win' : '', h('span', '', label), h('b', '', `${x.points} б.`), h('span', '', `${x.artists} ${plural(x.artists, 'группа', 'группы', 'групп')} · ${x.artists ? Math.round(x.points / x.artists) : 0} на группу`));

  const ovCharts = charts(w);
  addGroup('overview', 'Обзор', 'Общая картина по поколениям, агентствам и согласию', ovCharts, true);
  addGroup('common', 'Общее', 'Сводные рейтинги артистов, айдолок, поколений, агентств и мэтчей', [
    arts(null),
    idols(null),
    card('gens', 'Поколения', 'Баллы всех групп поколения, вместе и в среднем на группу.', w.generations.map(x => ({ name: GENS(x.gen), v: x.points, small: `${x.artists} гр. · ${Math.round(x.points / x.artists)} на группу`, chips: x.list })),
      { unit: ' б.', before: h('div', 'vs', vs(g5, '5th gen', g5.points >= g4.points), vs(g4, '4th gen', g4.points > g5.points)) }),
    card('agencies', 'Агентства', 'Баллы за группы и артистов по их агентствам.', w.agencies.map(x => ({ name: x.name, img: x.img, v: x.points, small: `${x.artists} гр.`, chips: x.list })), { unit: ' б.' }),
    taste(w),
    card('matches', 'Мэтчи', 'Оценка показывает долю общего среди всех артистов и ответов двоих. Под парой: сколько у них общих артистов и одинаковых ответов. В пару попадают от 3 общих артистов.',
      w.matches.map(m => ({ name: m.pair.join(' ⇄ '), v: m.score, sub: `${m.shared} ${plural(m.shared, 'общий', 'общих', 'общих')} · ${m.same} ${plural(m.same, 'одинаковый', 'одинаковых', 'одинаковых')}`, chips: m.names.map(n => [n, '']), voters: m.pair, text: m.pair.join(' ') })),
      { unit: '%', voterAware: true }),
  ]);

  const byCat = new Map();
  for (const n of w.nominations) if (n.top.length) (byCat.get(n.category) || byCat.set(n.category, []).get(n.category)).push(n);
  [...byCat].forEach(([cat, ns], k) => addGroup('cat' + k, cat, `${ns.length} ${plural(ns.length, 'номинация', 'номинации', 'номинаций')}`, ns.map(n => {
    if (n.kind === 'free') {
      return card(n.id, n.title, `${n.top.length} ${plural(n.top.length, 'ответ', 'ответа', 'ответов')}`,
        n.top.map(t => ({ name: t.name, img: t.img, nick: t.voters[0]?.[0] || 'без ника' })),
        { isFree: true, voterAware: true });
    }
    const ranked = n.ranked;
    return card(n.id, n.title, `${n.respondents} ${plural(n.respondents, 'анкета', 'анкеты', 'анкет')} · ${n.top.length} ${plural(n.top.length, 'ответ', 'ответа', 'ответов')}`,
      n.top.map(t => ({ name: t.name, sub: t.artist, img: t.img, gen: t.gen, v: ranked ? t.points : t.votes, pts: t.points, votes: t.votes, small: ranked ? `${t.votes} ${plural(t.votes, 'голос', 'голоса', 'голосов')}` : `${Math.round(t.votes / n.respondents * 100)}%`,
        chips: t.voters.map(([nick, place]) => [nick, ranked ? '#' + place : '', true]), voters: t.voters.map(([nick]) => nick), notes: t.notes })),
      { voterAware: true, unit: ranked ? ' б.' : '' });
  })));

  const total = rawGroups.length;
  rawGroups.forEach((gr, i) => {
    const head = h('div', 'cat-head', h('b', '', `${pad(i + 1)} / ${pad(total)}`), h('h2', '', gr.title), h('small', '', gr.subtitle));
    const grid = gr.isOv
      ? h('div', 'cards ov', ...gr.cards)
      : h('div', 'cards', ...gr.cards);
    const pager = h('div', 'pager',
      i > 0 ? (() => { const b = h('button', 'prev', '← ' + rawGroups[i - 1].title); b.type = 'button'; b.onclick = () => showSection(i - 1); return b; })() : h('span'),
      i < total - 1 ? (() => { const b = h('button', 'next', rawGroups[i + 1].title + ' →'); b.type = 'button'; b.onclick = () => showSection(i + 1); return b; })() : null);
    const sec = h('section', 'group', head, grid, pager);
    sec.id = gr.id; sec.tabIndex = -1;
    gr.cards.forEach(c => { if (c.id) cardToSection.set(c.id, i); });

    const navBtn = h('button', 'cat', h('b', '', pad(i + 1)), h('span', '', gr.title), h('small', '', String(gr.cards.length)));
    navBtn.type = 'button';
    navBtn.onclick = () => showSection(i);

    sections.push(sec);
    navBtns.push(navBtn);
    nav.append(navBtn);
    app.append(sec);
  });

  emptyEl = h('p', 'empty-state', 'Ничего не найдено. Попробуй другой запрос или сбрось фильтр.');
  emptyEl.hidden = true;
  app.append(emptyEl);
  side.hidden = false;

  const initialHash = location.hash.slice(1);
  if (initialHash) goToId(initialHash);
  else showSection(0, { scroll: false, updateHash: false });
}

q.oninput = applyFilters;
addEventListener('hashchange', () => {
  const id = location.hash.slice(1);
  if (id) goToId(id);
});

// no-cache, because a copy the browser kept from before a reopened deadline would show stale results
fetch(ADMIN ? `/api/admin/${ADMIN}/wrapped` : '/api/wrapped', { cache: 'no-cache' }).then(async r => {
  if (r.status === 403) { const a = h('a', '', 'На главную'); a.href = '/'; return app.replaceChildren(h('h2', '', 'Итоги ', h('em', '', 'скоро')), h('p', 'muted', 'Подробные данные откроются вместе с итогами. '), a); }
  if (!r.ok) throw new Error(r.status);
  render(await r.json());
}).catch(e => (clientError('load: ' + e), app.replaceChildren(h('p', 'muted', 'Не удалось загрузить итоги, обнови страницу. ' + e))));
