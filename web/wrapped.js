// Slide colours as [background, text]. Each slide has its own loud background.
const PALETTE = [['linear-gradient(160deg, #FF5CA8, #8B2FC9)', '#fff'], ['#C6F432', '#101010'], ['linear-gradient(160deg, #2E5BFF, #0B1A5C)', '#fff'], ['#FF7A1A', '#160800'],
  ['linear-gradient(160deg, #1A0B2E, #000)', '#fff'], ['#FFD84D', '#1A1200'], ['linear-gradient(160deg, #00C2A8, #064E46)', '#fff'], ['#F4EFFA', '#14061F']];
const READ = 7000, DENSE = 10500; // ms a slide stays after its animations, a slide with much text gets longer
const ADMIN = location.pathname.match(/^\/admin\/([^/]+)\/wrapped/)?.[1]; // In the admin preview the numbers are live, even before the deadline.
const app = document.getElementById('app');
const h = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k != null && k !== false)); return n; };
const pic = (src, name) => { if (!src) return h('div', 'ph', name && h('span', '', name)); const i = h('img'); i.dataset.src = src; i.alt = ''; i.decoding = 'async';
  // A picture that failed once (a restart, a network blip) would stay broken, so try twice more, then show the name instead.
  let tries = 0; i.onerror = () => { if (++tries < 3) return setTimeout(() => { i.src = src + (src.includes('?') ? '&' : '?') + 'retry=' + tries; }, 1500 * tries);
    const p = h('div', 'ph', name && h('span', '', name)); p.className = (i.className + ' ph').trim(); i.replaceWith(p); };
  return i; };
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;
const votes = n => `${n} ${plural(n, 'голос', 'голоса', 'голосов')}`;
const rise = (el, d) => { el.classList.add('rise'); el.style.setProperty('--d', d); return el; };
const label = t => t.artist ? `${t.artist} · ${t.name}` : t.name;
const one = s => s.replace(/\n/g, ' ');

// The titles board holds the nominations about one idol that name a single winner
const TITLES = ['prettiest', 'cutest', 'horniest', 'sluttiest', 'stage-queen', 'tiktok-queen', 'bully', 'chat-wife', 'visual', 'vocal', 'dance'];
const pct = (a, b) => Math.round(a / b * 100);
const short = s => s.replace(/ (Entertainment|Corporation)$/, '');
const mono = s => short(s).replace(/^The /i, '').split(' ')[0].slice(0, 4); // a logo stand-in, 'Muse' for 'The Muse Entertainment', not 'The'
const logo = src => { const i = h('img', 'logo'); i.dataset.src = src; i.alt = ''; i.decoding = 'async'; return i; };
const GENS = g => g + ({ 1: 'st', 2: 'nd', 3: 'rd' }[g] || 'th') + ' gen';

function build(w) {
  const nom = Object.fromEntries(w.nominations.filter(n => n.kind !== 'free').map(n => [n.id, n]));
  const noms = Object.values(nom);
  const answers = noms.reduce((s, n) => s + n.top.reduce((a, t) => a + t.votes, 0), 0);
  // A winner gets a slide with two votes or more and no tie on top (on points in a ranked list).
  const clear = n => n?.top.length && n.top[0].votes >= 2 && (!n.top[1] || (n.ranked ? n.top[0].points > n.top[1].points : n.top[0].votes > n.top[1].votes));
  const genOf = {}, artImg = {}; for (const a of w.artists) { genOf[a.name.toLowerCase()] = a.gen; artImg[a.name] = a.img; }
  const gen = t => t.gen ?? genOf[(t.group || t.name).toLowerCase()];
  const slides = [];
  const add = (...kids) => slides.push(kids);
  const head = (kicker, title) => [rise(h('p', 'kicker', kicker), 0), rise(h('h2', 'big', title), 1)];
  const th = (src, name, cls = 'th') => { const p = pic(src, name); p.classList.add(...cls.split(' ')); return p; };
  const nm = (main, sub) => h('div', 'nm', h('strong', '', main), sub && h('span', '', sub));
  const meter = (v, max) => { const b = h('i', 'bar', h('i')); b.firstChild.style.width = pct(v, max) + '%'; return b; };
  // The list stretches to the slide bottom, so rows spread out instead of leaving a gap.
  const rows = (items, row, d = 3) => rise(h('ol', 'rows', ...items.map(row)), d);
  const ring = (p, inner) => { const r = h('div', 'ring', inner); r.style.setProperty('--p', p); return r; };

  // Rankings. Every list gets its own chart, so the four music slides do not look the same.
  const place = (items, i) => 1 + items.findIndex(x => x.v === items[i].v); // a tie shares the place, like the details page
  const it = (t, sub) => ({ name: t.name, sub, v: t.votes, say: votes(t.votes), img: t.img });
  const barsRank = (items, n, d = 2) => rows(items.slice(0, n), (t, i) => h('li', 'row', th(t.img, ''), h('div', 'nm', h('strong', '', `${place(items, i)}. ${t.name}`), h('span', '', t.sub), meter(t.v, items[0].v)), h('b', 'n', String(t.v))), d);
  const heroBars = items => [rise(h('figure', 'hero sm', pic(items[0].img, items[0].name), h('span', 'n1', '#1'), h('figcaption', '', h('b', '', items[0].name), h('span', '', `${items[0].sub} · ${items[0].say}`))), 2),
    rows(items.slice(1, 7), (t, i) => h('li', 'row', th(t.img, ''), h('div', 'nm', h('strong', '', `${place(items, i + 1)}. ${t.name}`), meter(t.v, items[0].v)), h('b', 'n', String(t.v))))];
  const vinyl = items => [rise(h('div', 'vinyl', h('div', 'disc', pic(items[0].img, items[0].name)), h('div', '', h('small', '', '#1'), h('b', '', items[0].name), h('span', '', items[0].sub), h('em', '', items[0].say))), 2),
    rows(items.slice(1, 7), (t, i) => h('li', 'row', th(t.img, '', 'th r'), nm(`${place(items, i + 1)}. ${t.name}`, t.sub), h('b', 'n', String(t.v))))];
  const grid6 = items => [h('div', 'tiles', ...items.slice(0, 6).map((t, i) => rise(h('div', 'tile', pic(t.img, t.name), h('span', 'n1', '#' + place(items, i)), h('div', '', h('b', '', t.name), h('em', '', `${t.sub} · ${t.say}`))), 2 + i)))];
  const sideHero = items => [rise(h('div', 'side-hero', th(items[0].img, items[0].name, 'cover'), h('div', '', h('small', 'kicker', '#1'), h('b', '', items[0].name), h('span', '', items[0].sub), h('em', '', items[0].say))), 2),
    rows(items.slice(1, 8), (t, i) => h('li', 'row', th(t.img, ''), nm(`${place(items, i + 1)}. ${t.name}`, t.sub), h('b', 'n', String(t.v))))];
  const podium = items => [rise(h('div', 'podium', ...[1, 0, 2].map(k => { const t = items[k]; if (!t) return h('div');
      return h('div', 'step s' + (k + 1), h('div', 'face-w', th(t.img, '', 'face'), h('i', 'medal', String(place(items, k)))), h('b', '', t.name), t.grp && h('small', '', t.grp), h('div', 'block', h('strong', '', String(place(items, k))), h('span', '', t.say))); })), 2),
    rows(items.slice(3, 8), (t, i) => h('li', 'row', th(t.img, '', 'th r'), nm(`${place(items, i + 3)}. ${t.name}`, t.sub), h('b', 'n', String(t.v))))];

  // 1. The year in numbers
  const idolTop = w.idols; // summed over the nominations about one idol
  const bare = t => t.stage || t.name, lead = n => n.top.filter(t => n.ranked ? t.points === n.top[0].points : t.votes === n.top[0].votes); // lead gives the winners, more than one on a tie. Ranked nominations go by points, like the results
  const won2 = n => { const l = n?.top.length ? lead(n) : []; return l.length && l.length <= 2 && n.top.length > l.length ? l : null; }; // one or two winners, ahead of everyone else
  add(rise(h('p', 'kicker', 'kpopmaxxing wrapped'), 0), rise(h('h1', 'big', 'Наш 2026 в k‑pop'), 1),
    rise(h('div', 'stats', h('div', 'wide', h('b', 'huge', String(w.forms)), plural(w.forms, 'анкета', 'анкеты', 'анкет')),
      h('div', '', h('b', '', String(answers)), plural(answers, 'ответ', 'ответа', 'ответов')),
      h('div', '', h('b', '', String(noms.length)), plural(noms.length, 'номинация', 'номинации', 'номинаций')),
      h('div', '', h('b', '', String(w.artists.length)), plural(w.artists.length, 'артист', 'артиста', 'артистов')),
      h('div', '', h('b', '', String(idolTop.length)), plural(idolTop.length, 'айдолка', 'айдолки', 'айдолок'))), 2));

  // 2. Music, building up to the album of the year
  const rel = id => nom[id].top.map(t => ({ ...it(t, t.artist), v: t.points, say: `${t.points}\u00a0б.` })); // ranked lists sort by points
  for (const [id, title, view] of [['mvs', 'Клип года', grid6], ['titles', 'Заглавка года', vinyl], ['tracks', 'Лучшие треки', sideHero], ['albums', 'Альбом года', heroBars]])
    if (nom[id]?.top.length) { const p = window.REVEALS?.[id]?.(rel(id), view, w); add(...head(nom[id].title, title), ...(p?.kids || view(rel(id)))); if (p) Object.assign(slides.at(-1), p); }

  // 3. Idols, from the average one to the winner. The passport: where the named idols come from, their MBTI, height and age, from kpop.db
  const FLAG = { 'Korea, Republic of': ['🇰🇷', 'Корея', 'KOR'], Japan: ['🇯🇵', 'Япония', 'JPN'], "China, People's Republic of": ['🇨🇳', 'Китай', 'CHN'], 'United States of America': ['🇺🇸', 'США', 'USA'], Australia: ['🇦🇺', 'Австралия', 'AUS'],
    Canada: ['🇨🇦', 'Канада', 'CAN'], Thailand: ['🇹🇭', 'Таиланд', 'THA'], Sweden: ['🇸🇪', 'Швеция', 'SWE'], Taiwan: ['🇹🇼', 'Тайвань', 'TWN'], 'Viet Nam': ['🇻🇳', 'Вьетнам', 'VNM'], Philippines: ['🇵🇭', 'Филиппины', 'PHL'], Indonesia: ['🇮🇩', 'Индонезия', 'IDN'], 'New Zealand': ['🇳🇿', 'Новая Зеландия', 'NZL'] };
  const flag = c => FLAG[c] || ['🏳️', c, 'XXX'];
  const ids = w.idols, tally = k => Object.entries(ids.reduce((o, x) => (x[k] && (o[x[k]] = (o[x[k]] || 0) + 1), o), {})).sort((a, b) => b[1] - a[1]);
  const lands = tally('country'), types = tally('mbti'), mean = (xs, f) => xs.length && Math.round(xs.reduce((a, x) => a + f(x), 0) / xs.length);
  const cm = mean(ids.filter(x => x.height), x => x.height), age = mean(ids.filter(x => x.born), x => (Date.now() - Date.parse(x.born)) / 31557600000);
  if (lands.length >= 2 && ids.length >= 10) { // a passport of the average idol, then the countries
    const [f0, c0, code] = flag(lands[0][0]), field = (k, v) => h('div', '', h('small', '', k), h('b', '', v));
    add(...head('Айдолки', 'Паспорт средней айдолки'),
      rise(h('div', 'pass', h('div', 'pass-top', h('span', '', 'ПАСПОРТ · PASSPORT'), h('span', '', '2026')),
        h('div', 'pass-body', h('div', 'pass-ph', ...ids.slice(0, 4).map(x => th(x.img, x.name, 'face-q'))),
          h('div', 'pass-f', field('Гражданство', `${f0} ${c0}`), age ? field('Возраст', `${age} ${plural(age, 'год', 'года', 'лет')}`) : null, cm ? field('Рост', `${cm} см`) : null, types.length ? field('MBTI', types[0][0]) : null)),
        h('div', 'pass-mrz', `P<${code}MATURE<<WOMAN`.padEnd(44, '<')), h('div', 'stamp', h('b', '', 'APPROVED'), 'KPOPMAXXING · 2026')), 2), // the machine-readable line of a real passport, for the look
      rise(h('p', 'sub', `Собрана из ${ids.length} айдолок из анкет`), 2),
      rows(lands.slice(0, 5), ([c, n]) => h('li', 'row', h('span', 'flag', flag(c)[0]), h('div', 'nm', h('strong', '', flag(c)[1]), meter(n, lands[0][1])), h('b', 'n', String(n)))));
    slides.at(-1).read = DENSE;
  }

  // Every title with its winner. With a few forms most have one vote, so a tie shows both faces instead of hiding the title
  const board = TITLES.map(id => nom[id]).filter(won2);
  if (board.length >= 4) {
    const won = {}; for (const n of board) for (const t of lead(n)) (won[t.name] ||= { t, k: 0 }).k++;
    const most = Math.max(...Object.values(won).map(x => x.k)), queens = Object.values(won).filter(x => x.k === most); // a tie shows them all
    add(...head('Звания', 'Доска званий'), rise(h('div', 'board', ...board.map(n => { const l = lead(n);
        return h('div', '', h('div', 'duo', ...l.slice(0, 2).map(t => th(t.img, '', 'face-s'))),
          h('div', 'nm', h('span', '', one(n.title)), h('strong', '', l.map(bare).join(' · ')), h('em', '', votes(l[0].votes)))); })), 2), // one rise for the board: a per-cell transform would inflate the height fit0 measures
      most >= 2 && rise(h('div', 'worst', th(queens[0].t.img, '', 'th r'), h('div', '', h('small', 'kicker', 'Больше всех званий'), h('b', '', queens.map(x => bare(x.t)).join(' · ')), `${most} из ${board.length}`)), 8));
    slides.at(-1).read = DENSE;
  }
  const bias = nom.biases, mak = nom.maknae;
  if (bias?.top.length >= 3)
    add(...head('Мои девочки', 'Любимые биаски'), rise(h('div', 'bubbles', ...bias.top.slice(0, 6).map(t => {
        const d = h('div', '', th(t.img, '', 'face'), h('b', '', bare(t)), h('span', '', [t.group, `${t.points}\u00a0б.`].filter(Boolean).join(' · ')));
        d.style.setProperty('--s', .6 + .4 * t.points / bias.top[0].points); return d; })), 2), // the more points, the bigger the face
      won2(mak) && rise(h('div', 'worst', h('div', 'duo', ...won2(mak).map(t => th(t.img, '', 'face-s'))), h('div', '', h('small', 'kicker', 'Макнэ года'), h('b', '', won2(mak).map(bare).join(' · ')), votes(mak.top[0].votes))), 3));
  if (idolTop[0]?.votes >= 3)
    add(...head('Айдолка года', 'Больше всех баллов'), ...podium(idolTop.map(t => {
      const grp = t.group;
      return { name: t.name, grp, img: t.img, v: t.points, say: `${t.points}\u00a0б.`,
        sub: [grp, `${t.cats.length} ${plural(t.cats.length, 'номинация', 'номинации', 'номинаций')}`].filter(Boolean).join(' · ') };
    })));
  if (idolTop[0]?.votes >= 3) slides.at(-1).theme = ['radial-gradient(120% 70% at 50% 35%, #4A1A7A, #12061F 75%)', '#fff']; // dark, so gold, silver and bronze stand out
  // 4. Artists and industry
  const wins = n => n?.top[0]?.votes >= 2 && won2(n); // a clear winner or a tie of two, with two votes or more
  const faces2 = l => l.length > 1 ? h('div', 'two', ...l.map(t => pic(t.img, t.name))) : pic(l[0].img, l[0].name); // a tie shows both faces, half and half
  const rings = (kicker, title, list) => { for (let i = 0; i < list.length; i += 6)
    add(...head(kicker, title), h('div', list.length - i > 4 ? 'rings many' : 'rings', ...list.slice(i, i + 6).map((n, j) => { const l = wins(n);
      return rise(h('div', '', ring(pct(l[0].votes, n.respondents), faces2(l)), h('small', '', one(n.title)), h('b', '', l.map(label).join(' · ')), h('em', '', `${l.length > 1 ? 'по ' : ''}${l[0].votes} из ${n.respondents}`)), 2 + j); }))); };
  const artWins = ['group', 'solo', 'debut', 'rookie', 'nugu', 'choreo'].map(id => nom[id]).filter(wins), shameWins = ['shame', 'no-shame', 'hate-love'].map(id => nom[id]).filter(wins);
  if (artWins.length + shameWins.length <= 6) rings('Номинации', 'Лидеры номинаций', [...artWins, ...shameWins]); // two half-empty slides make one full
  else { rings('Артисты', 'Артисты года', artWins); rings('Признания', 'Без осуждения', shameWins); }

  // What went wrong this year: the leaders of loss, shame and flop with the reasons people wrote under them
  const cut = (x, n = 80) => x.length > n ? x.slice(0, n - 1).trimEnd() + '…' : x;
  const sad = ['loss', 'shame-year', 'flop'].map(id => nom[id]).filter(n => n?.top.length);
  if (sad.length >= 2)
    add(...head('Было и такое', 'Потери и позор'), h('div', 'notes', ...sad.map((n, j) => { const l = lead(n).slice(0, 2), said = l.flatMap(t => t.notes || []).toSorted((a, b) => b[1].length - a[1].length).slice(0, 2);
      return rise(h('div', 'note', h('small', 'kicker', one(n.title)), h('b', '', l.map(bare).join(' · '), h('em', '', votes(l[0].votes))),
        ...said.map(([nick, x]) => h('p', 'said', h('q', '', cut(x)), h('span', '', ' — ' + cut(nick, 24))))), 2 + j); })));
  if (sad.length >= 2) slides.at(-1).read = DENSE;

  // Agencies rank by the points of their artists. Next to them, the votes for the agency itself in "best" and "worst", and the agency the chat likes least.
  const rep = {}; // a holding (HYBE) gets its labels' artists too
  for (const [id, side] of [['agency-best', 'up'], ['agency-worst', 'down']]) for (const t of nom[id]?.top || []) (rep[t.name] ||= { up: 0, down: 0, love: 0 })[side] += t.votes;
  for (const a of w.agencies) for (const k of [a.name, a.holding]) if (rep[k]) rep[k].love += a.points;
  if (w.agencies.length) {
    const worst = nom['agency-worst'], bad = worst?.top[0]?.votes >= 2 && won2(worst), love = bad?.length === 1 && rep[bad[0].name]?.love;
    const thumbs = x => x && [x.up && `👍 ${x.up}`, x.down && `👎 ${x.down}`].filter(Boolean).join(' ');
    add(...head('Агентства', 'Чьих артистов любим'),
      rows(w.agencies.slice(0, 5), a => h('li', 'row ag', a.img ? logo(a.img) : h('span', 'logo', mono(a.name)), h('div', 'nm', h('strong', '', `${short(a.name)} · ${a.points}\u00a0б.`),
        h('p', 'chips', thumbs(rep[a.name]) && h('span', '', thumbs(rep[a.name])), ...a.list.slice(0, 3).map(([n, v]) => h('span', '', `${n} ${v}`))))), 2),
      bad && rise(h('div', 'worst', bad[0].img ? logo(bad[0].img) : h('span', 'logo', '?'), h('div', '', h('small', 'kicker', 'Худшее агентство'), h('b', '', bad.map(t => short(t.name)).join(' · ')),
        `${bad.length > 1 ? 'по ' : ''}${bad[0].votes} из ${worst.respondents}`, love ? `, а за его артистов ${love}\u00a0б.` : '')), 3));
    slides.at(-1).read = DENSE;
  }

  // Generations
  const g = Object.fromEntries(w.generations.map(x => [x.gen, x]));
  if (g[5] && g[4]) {
    const p = pct(g[5].points, g[5].points + g[4].points);
    const won = { 5: 0, 4: 0 }; for (const n of noms) if (clear(n) && gen(n.top[0]) in won) won[gen(n.top[0])]++;
    const tug = h('div', 'tug', h('i'), h('i')); tug.children[0].style.flex = p; tug.children[1].style.flex = 100 - p;
    const side = x => h('div', 'gen-col', h('small', 'kicker', GENS(x.gen), h('br'), `${x.points}\u00a0б.`),
      ...x.list.slice(0, 4).map(([n, v]) => h('div', 'row', th(artImg[n], '', 'th r'), nm(n, String(v)))));
    add(...head('Битва поколений', '5th gen против 4th gen'),
      rise(h('div', 'tug-num', h('b', '', p + '%'), h('b', '', 100 - p + '%')), 2), rise(tug, 2), rise(h('div', 'tug-num small', h('span', '', GENS(5)), h('span', '', GENS(4))), 2),
      rise(h('div', 'gen-cols', side(g[5]), side(g[4])), 3),
      won[5] + won[4] > 2 && rise(h('div', 'worst score-line', h('div', '', h('small', 'kicker', 'Счёт по номинациям'), h('b', '', `${won[5]} : ${won[4]}`), `победы 5th gen и 4th gen там, где победитель понятен`)), 4));
  }

  // 5. The climax: the artist of the year, summed over every nomination shown before
  const a1 = w.artists[0];
  if (a1) {
    add(...head('Артист года', 'Больше всех баллов'), barsRank(w.artists.map(a => ({ name: a.name, img: a.img, v: a.points,
      sub: a.agency && short(a.agency) })), 8));
    if (a1.people * 2 >= w.forms) {
      const wide = w.artists.toSorted((a, b) => b.people - a.people).slice(0, 6);
      add(...head('Объединяет всех', `${a1.people} из ${w.forms} назвали ${a1.name}`),
        rise(h('div', 'unite', ring(pct(a1.people, w.forms), pic(a1.img, a1.name)), h('div', '', h('b', 'huge frac', pct(a1.people, w.forms) + '%'), h('span', '', `анкет, ${votes(a1.votes)} в ${a1.cats.length} ${plural(a1.cats.length, 'номинации', 'номинациях', 'номинациях')}`))), 2),
        rise(h('p', 'sub', 'Сколько анкет назвали артиста хотя бы раз'), 2),
        rows(wide.slice(1), a => h('li', 'row', th(a.img, '', 'th r'), h('div', 'nm', h('strong', '', a.name), meter(a.people, w.forms)), h('b', 'n', `${a.people}/${w.forms}`))));
    }
  }
  // 6. Us. Free answers in people's own words: outfits as pictures, the rest as quotes. A link says nothing on a slide.
  const free = ['outfit', 'fandom', 'event'].map(id => w.nominations.find(n => n.id === id && n.kind === 'free')).filter(n => n?.top.length >= 3);
  const said = n => n.top.filter(t => t.name !== 'фото' && !/^(https?:|www\.)|\.(com|ru|be|tv)\b/i.test(t.name));
  if (free.length >= 2) {
    add(...head('Ваши ответы', 'Своими словами'), h('div', 'free', ...free.map((n, j) => rise(h('div', '', h('small', 'kicker', one(n.title)),
      n.id === 'outfit' ? h('div', 'snaps', ...n.top.slice(0, 8).map(t => th(t.img, t.name, 'th snap')))
        : h('p', 'chips' + (n.id === 'event' ? ' says' : ''), ...said(n).map(t => h('span', '', n.id === 'event' ? `«${cut(t.name, 60)}»` : cut(t.name, 24))))), 2 + j))));
    slides.at(-1).read = DENSE;
  }

  // Fans of the year: the share of one's answers about one artist
  const fans = Object.entries(w.people).filter(([, x]) => x.answers >= 20 && x.fav).map(([nick, x]) => ({ nick, all: x.answers, a: x.fav[0], n: x.fav[1], p: pct(x.fav[1], x.answers) })).sort((a, b) => b.p - a.p);
  if (fans.length >= 3) {
    const f = fans[0];
    add(...head('Фаги года', 'Все ответы про одних'), rise(h('div', 'unite', ring(f.p, pic(artImg[f.a], f.a)), h('div', '', h('small', 'kicker', 'Фаг года'), h('b', 'who', f.nick),
        h('span', '', `${f.n} из ${f.all} ${plural(f.all, 'ответа', 'ответов', 'ответов')} про ${f.a}`), h('b', 'huge frac', f.p + '%'))), 2),
      rows(fans.slice(1, 6), x => h('li', 'row', th(artImg[x.a], '', 'th r'), nm(x.nick, `${x.n} из ${x.all} про ${x.a}`), h('b', 'n', x.p + '%')), 3));
  }

  // Own taste shows whose answers nobody else gave. With a few forms everyone is unique, so it waits for five.
  const tastes = Object.entries(w.people).filter(([, x]) => x.answers >= 10).map(([nick, x]) => ({ nick, all: x.answers, own: x.own, p: pct(x.own.length, x.answers) })).sort((a, b) => b.p - a.p);
  if (w.forms >= 5 && tastes.length >= 3) {
    const t1 = tastes[0], ex = t1.own.filter(([id], i, all) => all.findIndex(e => e[0] === id) === i).slice(0, 4); // one example per nomination
    add(...head('Свой вкус', 'Никто больше не назвал'), rise(h('b', 'huge frac', t1.p + '%'), 2), rise(h('p', 'sub', `ответов ${t1.nick} не совпали ни с кем`), 2),
      rise(h('p', 'chips ex', ...ex.map(([, s]) => h('span', '', s))), 3),
      rows(tastes.slice(1, -1).slice(0, 4), x => h('li', 'row own', h('b', 'n', x.p + '%'), nm(x.nick, `${x.own.length} ${plural(x.own.length, 'свой', 'своих', 'своих')} из ${x.all}`)), 4),
      rise(h('div', 'worst', h('b', 'n big-n', tastes.at(-1).p + '%'), h('div', '', h('small', 'kicker', 'Вкус как у всех'), h('b', '', tastes.at(-1).nick), `только ${tastes.at(-1).own.length} из ${tastes.at(-1).all} не совпали ни с кем`)), 5));
  }

  // Top couples are the closest pairs, each person in one pair only
  const used = new Set(), couples = [];
  for (const m of w.matches) if (!used.has(m.pair[0]) && !used.has(m.pair[1]) && couples.length < 5) { couples.push(m); used.add(m.pair[0]); used.add(m.pair[1]); }
  if (couples.length)
    add(...head('Мэтчи года', 'Топ парочки'), rows(couples, (m, i) => h('li', 'couple', h('div', 'row', h('b', 'n', String(i + 1)), h('div', 'nm', h('strong', 'pair', h('i', '', m.pair[0]), '♥', h('i', '', m.pair[1])), h('span', '', `${plural(m.shared, 'общий артист', 'общих артиста', 'общих артистов')} · совпадение ${m.score}%\n${m.same} ${plural(m.same, 'одинаковый ответ', 'одинаковых ответа', 'одинаковых ответов')}`)), h('b', 'n', String(m.shared))),
      h('div', 'faces', ...m.names.slice(0, 8).map(n => th(artImg[n], '', 'face-s')))), 2));

  // The summary card, like the last Spotify Wrapped slide.
  const ONE = { albums: 'Альбом года', tracks: 'Лучший трек' }; // a single winner under a plural title reads wrong
  const best = id => { const l = wins(nom[id]); return l && h('div', '', h('small', '', l.length === 1 && ONE[id] || one(nom[id].title)), h('b', '', l.map(t => t.name).join(' · ')), l[0].artist && h('span', '', [...new Set(l.map(t => t.artist))].join(' · '))); };
  const details = h('a', 'primary', 'Подробные данные'); details.href = ADMIN ? `/admin/${ADMIN}/wrapped/details` : '/wrapped/details';
  const again = h('button', 'ghost', 'Смотреть заново'); again.type = 'button'; again.onclick = () => go(0);
  const home = h('a', 'ghost', 'К анкетам'); home.href = ADMIN ? `/admin/${ADMIN}` : '/forms';
  // No track cover here. The top track is often from the top album, and its uploaded cover has another url, so a url check would miss the repeat.
  const faces = [...new Set([a1?.img, idolTop[0]?.img, nom.albums?.top[0]?.img, w.artists[1]?.img, w.artists[2]?.img].filter(Boolean))].slice(0, 4);
  add(...head('kpopmaxxing 2026', 'Итог года'),
    faces.length && rise(h('div', 'fan', ...faces.map(src => pic(src))), 2),
    rise(h('div', 'card', a1 && h('div', '', h('small', '', 'Артист года'), h('b', '', a1.name)),
      idolTop[0]?.votes >= 3 && h('div', '', h('small', '', 'Айдолка года'), h('b', '', idolTop[0].name)),
      best('albums'), best('tracks'), best('choreo'), best('debut'), best('rookie'),
      g[5] && g[4] && h('div', '', h('small', '', 'Поколение'), h('b', '', GENS(g[5].points >= g[4].points ? 5 : 4))),
      w.agencies[0] && h('div', '', h('small', '', 'Агентство'), h('b', '', short(w.agencies[0].name)))), 3),
    h('div', 'end', details, again, home));
  window.REVEALS?.after?.(slides, { w, nom, clear, gen, wins });
  return slides;
}


let go = () => {};
function play(slides) {
  const colours = i => slides[i].theme || PALETTE[i === slides.length - 1 ? 0 : i % PALETTE.length]; // the summary is pink, like the start
  const bars = h('div', 'bars', ...slides.map(() => h('i', '', h('b')))), fills = [...bars.querySelectorAll('b')];
  const pause = h('button', '', '❚❚'); pause.type = 'button'; pause.setAttribute('aria-label', 'Пауза');
  const close = h('a', '', '✕'); close.href = ADMIN ? `/admin/${ADMIN}` : '/'; close.setAttribute('aria-label', 'Закрыть итоги');
  const els = slides.map((kids, i) => { const s = h('section', 'slide', ...kids); const [bg, fg] = colours(i); s.style.setProperty('--bg', bg); s.style.setProperty('--fg', fg);
    if (slides[i].intro) s.style.setProperty('--intro', slides[i].intro + 'ms');
    s.setAttribute('aria-label', `Слайд ${i + 1} из ${slides.length}`); return s; });
  const left = h('div', 'tap l'), right = h('div', 'tap r');
  const story = h('div', 'story', ...els, left, right, bars, h('div', 'chrome', h('span', '', 'kpopmaxxing ', h('em', '', '2026')), pause, close));
  story.setAttribute('aria-roledescription', 'истории'); story.tabIndex = -1;
  story.setAttribute('role', 'region'); story.setAttribute('aria-label', 'Итоги года');
  app.replaceChildren(h('div', ADMIN ? 'stage has-preview' : 'stage', story));
  if (ADMIN) app.prepend(h('p', 'preview', 'Предпросмотр админа: живые цифры без исключённых анкет'));

  let i = 0, elapsed = 0, held = false, stopped = false, running = false, last = 0, down = 0;
  const loadSlide = idx => els[idx]?.querySelectorAll('img[data-src]').forEach(m => { m.setAttribute('src', m.dataset.src); m.removeAttribute('data-src'); });
  if (!CSS.supports('animation-delay: calc(sibling-index() * 0.1s)'))
    story.querySelectorAll('.rows, .gen-col, .box, .board, .card').forEach(p => [...p.children].forEach((c, k) => c.style.setProperty('--sibling-index', k + 1)));
  // Numbers count up from zero as their block rises. A newer run or leaving the slide ends the old run on the final text.
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const count = s => !still.matches && s.querySelectorAll('.stats b, .huge, .tug-num:not(.small) b, .score-line b, .row > .n:last-child, .row.own > .n').forEach(el => {
    const to = el.dataset.n ??= el.textContent, cs = getComputedStyle(el), start = 200 + (parseFloat(cs.getPropertyValue('--intro')) || 0) + 120 * (parseFloat(cs.getPropertyValue('--d')) || 0);
    const step = () => { if (el.step !== step) return; const k = Math.min(1, Math.max(0, (elapsed - start) / 900)); // the slide's clock, so a pause stops the count too
      el.textContent = k < 1 && s.classList.contains('on') ? to.replace(/\d+/g, n => Math.round(n * (1 - (1 - k) ** 3))) : to;
      if (el.textContent !== to) requestAnimationFrame(step); };
    el.step = step; requestAnimationFrame(step); });
  const resume = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } };
  go = n => {
    i = Math.max(0, Math.min(slides.length - 1, n)); elapsed = 0; story.style.setProperty('--cfg', colours(i)[1]);
    for (let k = i; k < i + 3; k++) loadSlide(k);
    els.forEach((s, j) => s.classList.toggle('on', j === i)); count(els[i]);
    fills.forEach((f, j) => { f.style.transform = `scaleX(${j < i ? 1 : 0})`; });
    if (stopped) setStopped(false); else resume(); // moving on plays again, like Instagram
  };
  const hold = v => { held = v; story.classList.toggle('held', v); }; // the class stops the CSS animations as well
  const setStopped = v => { stopped = v; story.classList.toggle('paused', v); pause.textContent = v ? '▶' : '❚❚'; pause.setAttribute('aria-label', v ? 'Играть' : 'Пауза'); if (!v) resume(); };
  pause.onclick = () => setStopped(!stopped);
  const tick = now => {
    if (!held && !stopped && !document.hidden) elapsed += Math.min(now - last, 100);
    last = now;
    const dur = (slides[i].read || READ) + (slides[i].intro || 0) + (slides[i].extra || 0); // an intro makes its slide longer
    fills[i].style.transform = `scaleX(${Math.min(1, elapsed / dur)})`;
    if (elapsed >= dur && i < slides.length - 1) go(i + 1);
    if (stopped || (i === slides.length - 1 && elapsed >= dur)) { running = false; return; }
    requestAnimationFrame(tick);
  };
  // A quick tap moves on, holding the finger pauses, like Instagram and Spotify stories.
  for (const [zone, dir] of [[left, -1], [right, 1]]) {
    zone.onpointerdown = () => { hold(true); down = performance.now(); };
    zone.onpointerup = () => { hold(false); if (performance.now() - down < 300) go(i + dir); };
    zone.onpointerleave = zone.onpointercancel = () => hold(false);
  }
  addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === ' ' && !e.target.closest('a, button')) { e.preventDefault(); setStopped(!stopped); }
  });
  // Lists show as many rows as the screen fits, so a short phone drops the last rows first.
  const fit0 = () => story.querySelectorAll('.rows, .gen-col, .box, .board, .free .chips').forEach(ol => { const li = [...ol.children]; li.forEach(x => { x.hidden = false; });
    for (let k = li.length - 1; k > 0 && ol.scrollHeight > ol.clientHeight; k--) li[k].hidden = true; });
  const fit = () => { story.style.setProperty('--k', Math.max(1, story.clientWidth / 420)); requestAnimationFrame(fit0); };
  new ResizeObserver(fit).observe(story); document.fonts?.ready.then(fit);
  go(ADMIN ? +new URLSearchParams(location.search).get('slide') || 0 : 0); story.focus(); // ?slide=N opens a slide in the admin preview
}

// no-cache, because a copy the browser kept from before a reopened deadline would show stale results
fetch(ADMIN ? `/api/admin/${ADMIN}/wrapped` : '/api/wrapped', { cache: 'no-cache' }).then(async r => {
  if (r.status === 403) {
    const cfg = await (await fetch('/api/config')).json();
    const when = new Date(cfg.deadline).toLocaleString('ru-RU', { timeZone: cfg.timezone, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const a = h('a', '', cfg.closed ? 'На главную' : 'Заполнить анкету'); a.href = '/';
    if (cfg.closed) return app.replaceChildren(h('div', 'closed', h('h1', '', 'Подсчитываем ', h('em', '', 'голоса')), h('p', '', 'Сбор анкет закрыт. Итоги появятся здесь совсем скоро.'), a));
    return app.replaceChildren(h('div', 'closed', h('h1', '', 'Итоги ', h('em', '', 'скоро')), h('p', '', `Откроются, когда закончится сбор анкет: ${when} по Москве.`), a));
  }
  if (!r.ok) throw new Error(r.status);
  const w = await r.json();
  if (!w.forms) return app.replaceChildren(h('div', 'closed', h('h1', '', 'Пока ', h('em', '', 'пусто')), h('p', '', 'Ни одной заполненной анкеты.')));
  play(build(w));
}).catch(e => (clientError('load: ' + e), app.replaceChildren(h('div', 'closed', h('p', '', 'Не удалось загрузить итоги, обнови страницу. ' + e)))));
