// Poster size. Any aspect ratio works, because everything below is placed relative to it.
const POSTER_W = 6000, POSTER_H = 3000;

// The poster layout is built from CATEGORIES (/categories.js), so the nominations live in one place.
// Element kinds: img (photo frame), box (filled rect; c = theme colour role; if = text ids that must be non-empty to draw it; top = a shade strip on the top edge),
// line (dashed divider), text (f = font role, c = colour role, ph = placeholder of user text, ro = read-only, opt = optional and not counted in the fill percentage, max = length limit of the editor field,
// accLast = last word in accent).
// Ids match the previous layout (albums-1-img, idol-cap, …) so saved pictures and captions keep their place.
const LAYOUT = [];
{
  const P = 120, RAD = 33, add = e => LAYOUT.push(e);
  const text = (id, r, t, f, s, c, ha = 'left', va = 'center', extra = {}) => add({ id, k: 'text', r, t, f, s, c, ha, va, ...extra });
  const badge = (key, x, y, n) => {
    add({ id: key + '-nb', k: 'box', r: [x + 20, y + 20, 64, 64], c: 'bg', rad: 18 });
    text(key + '-n', [x + 20, y + 20, 64, 64], String(n), 'label', 33, 'acc', 'center', 'center', { ro: 1 });
  };
  // photo with a caption strip on its bottom edge (the strip is drawn only when the caption is filled);
  // with note, the caption moves to a strip on the top edge and the bottom strip holds the note in up to two lines
  const photo = (key, x, y, w, h, ph, num, note) => {
    add({ id: key + '-img', k: 'img', r: [x, y, w, h], rad: RAD });
    if (note) {
      add({ id: key + '-box', k: 'box', r: [x, y, w, 90], c: 'shade', rad: [RAD, RAD, 0, 0], if: [key + '-cap'], top: 1 });
      text(key + '-cap', [x + 16, y, w - 32, 90], '', 'cap', 37, 'white', 'center', 'center', { ph });
      add({ id: key + '-nbox', k: 'box', r: [x, y + h - 110, w, 110], c: 'shade', rad: [0, 0, RAD, RAD], if: [key + '-note'] });
      text(key + '-note', [x + 16, y + h - 100, w - 32, 84], '', 'body', 28, 'white', 'center', 'center', { ph: 'пояснение', wrap: 1, opt: 1, max: 40 });
    } else {
      add({ id: key + '-box', k: 'box', r: [x, y + h - 90, w, 90], c: 'shade', rad: [0, 0, RAD, RAD], if: [key + '-cap'] });
      text(key + '-cap', [x + 16, y + h - 90, w - 32, 90], '', 'cap', 37, 'white', 'center', 'center', { ph });
    }
    if (num) badge(key, x, y, num);
  };
  // "CATEGORY  Title" line above releases blocks
  const lineHead = (n, x, y, w) => {
    text(n.id + '-cat', [x, y, 230, 60], 'РЕЛИЗЫ', 'label', 30, 'acc', 'left', 'center', { ro: 1 });
    text(n.id + '-title', [x + 240, y, w - 240, 60], n.title, 'head', 47, 'fg');
  };

  // --- Header with the poster title and the author ticket stub in the top-right corner ---
  const sx = POSTER_W - P - 880, sy = 133;
  text('title', [P, P, sx - P - 80, 307], CATEGORIES.title, 'title', 213, 'fg', 'left', 'center', { accLast: 1 });
  add({ id: 'avatar-bg', k: 'box', r: [sx, sy, 880, 280], c: 'card', rad: 47 });
  text('avatar-title', [sx + 60, sy + 40, 500, 50], 'АВТОР АНКЕТЫ', 'label', 30, 'muted', 'left', 'center', { ro: 1 });
  text('avatar-cap', [sx + 60, sy + 100, 500, 130], '', 'head', 73, 'fg', 'left', 'center', { ph: '@ник', wrap: 1 }); // a long nick or a list of names breaks in two lines instead of shrinking to a thread
  add({ id: 'avatar-line', k: 'line', r: [sx + 600, sy + 20, 0, 240], c: 'bg' });
  add({ id: 'avatar-img', k: 'img', r: [sx + 600, sy, 280, 280], rad: [0, 47, 47, 0] });

  // --- Left column with releases ---
  const [rel, ...rest] = CATEGORIES.categories, LW = 1867, TOP = 494;
  const covers = rel.nominations.filter(n => n.kind === 'covers'), tracks = rel.nominations.find(n => n.kind === 'tracks');
  const side = rel.nominations.filter(n => n.kind === 'card');
  const S = 350, G = (LW - 5 * S) / 4;
  const cover = (key, x, y, w, h, ph = 'название', num) => {
    add({ id: key + '-img', k: 'img', r: [x, y, w, h], rad: RAD });
    add({ id: key + '-box', k: 'box', r: [x, y + h - 120, w, 120], c: 'shade', rad: [0, 0, RAD, RAD], if: [key + '-artist', key + '-name'] });
    text(key + '-artist', [x + 20, y + h - 116, w - 40, 46], '', 'body', 30, 'white', 'left', 'center', { ph: 'исполнитель' });
    text(key + '-name', [x + 20, y + h - 70, w - 40, 60], '', 'cap', 37, 'white', 'left', 'center', { ph });
    if (num) badge(key, x, y, num);
  };
  covers.forEach((n, j) => {
    const y = TOP + j * 477;
    lineHead(n, P, y, LW);
    for (let i = 0; i < 5; i++) cover(`${n.id}-${i + 1}`, P + i * (S + G), y + 80, S, S, 'название', i + 1);
  });
  const BY = TOP + 3 * 477, BH = POSTER_H - P - BY, SW = 500, TW = LW - SW - 47;
  lineHead(tracks, P, BY, TW);
  const rows = tracks.count / 2, RH = (BH - 80 - (rows - 1) * 20) / rows, CW = (TW - 33) / 2;
  for (let i = 0; i < tracks.count; i++) {
    const x = P + Math.floor(i / rows) * (CW + 33), y = BY + 80 + (i % rows) * (RH + 20), k = `${tracks.id}-${i + 1}`;
    add({ id: k + '-bg', k: 'box', r: [x, y, CW, RH], c: 'card', rad: 27 });
    // the place number gets its own column left of the cover, like a chart row
    const NW = 70, ix = x + NW, tx = ix + RH + 30, tw = CW - NW - RH - 50;
    text(k + '-pos', [x, y, NW, RH], String(i + 1), 'label', 33, 'acc', 'center', 'center', { ro: 1 });
    add({ id: k + '-img', k: 'img', r: [ix, y, RH, RH], rad: 0 });
    text(k + '-name', [tx, y + 12, tw, RH / 2], '', 'cap', 40, 'fg', 'left', 'center', { ph: 'трек' });
    text(k + '-artist', [tx, y + RH / 2, tw, RH / 2 - 12], '', 'body', 33, 'muted', 'left', 'center', { ph: 'исполнитель' });
  }
  const SH = (BH - 33) / side.length;
  side.forEach((n, j) => {
    const x = P + LW - SW, y = BY + j * (SH + 33);
    text(n.id + '-title', [x, y, SW, 60], n.title, 'head', 37, 'fg');
    (n.placeholder === 'трек' ? cover : photo)(n.id, x, y + 73, SW, SH - 73, n.placeholder || 'имя');
  });

  // --- Right grid of COLS x ROWS. Each category is a block of its tiles, so a category never breaks across rows.
  // Inside a block, tiles go in order into the first free cell. The blocks take the first places where all of them fit. ---
  const GX = P + LW + 80, GW = POSTER_W - P - GX, GH = POSTER_H - P - TOP, COLS = 9, ROWS = 4, CG = 80, RG = 80; // wide gaps keep the titles of neighbouring tiles apart
  const cw = (GW - (COLS - 1) * CG) / COLS, rh = (GH - (ROWS - 1) * RG) / ROWS;
  const SPAN = { hero: [2, 2], wide: [2, 1], group: [3, 1], card: [1, 1] };
  const pack = (items, W, H, taken = new Set(), at = []) => { // first-fit of [cs, rs] items into W x H, or null
    for (const [cs, rs] of items) {
      const free = (r, c) => c + cs <= W && r + rs <= H && [...Array(cs * rs)].every((_, q) => !taken.has(`${r + Math.floor(q / cs)},${c + q % cs}`));
      let r = 0, c = 0;
      while (r < H && !free(r, c)) if (++c === W) { c = 0; r++; }
      if (r === H) return null;
      for (let q = 0; q < cs * rs; q++) taken.add(`${r + Math.floor(q / cs)},${c + q % cs}`);
      at.push([r, c]);
    }
    return at;
  };
  const blocks = rest.map(cat => { // the narrowest block that holds the category
    const items = cat.nominations.map(n => SPAN[n.kind]), H = Math.max(...items.map(i => i[1]));
    for (let W = 1; W <= COLS; W++) { const at = pack(items, W, H); if (at) return { W, H, at }; }
  });
  const grid = new Set(), place = i => { // depth-first over block positions in reading order
    if (i === blocks.length) return true;
    const { W, H } = blocks[i], cells = [...Array(W * H)].map((_, q) => [Math.floor(q / W), q % W]);
    for (let r = 0; r + H <= ROWS; r++) for (let c = 0; c + W <= COLS; c++) {
      if (cells.some(([dr, dc]) => grid.has(`${r + dr},${c + dc}`))) continue;
      cells.forEach(([dr, dc]) => grid.add(`${r + dr},${c + dc}`)); blocks[i].r = r; blocks[i].c = c;
      if (place(i + 1)) return true;
      cells.forEach(([dr, dc]) => grid.delete(`${r + dr},${c + dc}`));
    }
    return false;
  };
  console.assert(blocks.every(Boolean) && place(0), 'the categories do not fit the poster grid');
  rest.forEach((cat, b) => cat.nominations.forEach((n, j) => {
    const [cs, rs] = SPAN[n.kind], r = blocks[b].r + blocks[b].at[j][0], c = blocks[b].c + blocks[b].at[j][1];
    const x = GX + c * (cw + CG), y = TOP + r * (rh + RG), w = cs * cw + (cs - 1) * CG, h = rs * rh + (rs - 1) * RG;
    text(n.id + '-cat', [x, y, w, 36], cat.name.toUpperCase(), 'label', 27, 'acc', 'left', 'center', { ro: 1 });
    text(n.id + '-title', [x, y + 36, w, 84], n.title, 'head', cs * rs >= 4 ? 67 : cs >= 2 ? 50 : 37, 'fg', 'left', 'bottom', { wrap: 1 });
    const ph = n.placeholder || 'имя', k = n.count || 1;
    if (k === 1) photo(n.id, x, y + 133, w, h - 133, ph, 0, n.note);
    else for (let i = 0; i < k; i++) photo(`${n.id}-${i + 1}`, x + i * (cw + CG), y + 133, cw, h - 133, ph, i + 1);
  }));
}

{ // Self-check that ids are unique and everything sits inside the poster
  const ids = new Set(LAYOUT.map(e => e.id));
  console.assert(ids.size === LAYOUT.length, 'duplicate layout ids');
  LAYOUT.forEach(e => console.assert(e.r[0] >= 0 && e.r[1] >= 0 && e.r[0] + e.r[2] <= POSTER_W && e.r[1] + e.r[3] <= POSTER_H, 'out of poster', e.id));
}

// Every text field a user fills in. Titles come prefilled, and pictures and notes are optional, so they do not count.
const FIELDS = LAYOUT.filter(e => e.k === 'text' && !e.ro && !e.opt && e.id !== 'title' && !e.id.endsWith('-title'));
// The field's nomination, by suffix, since 'shame' is a prefix of 'shame-year'
const nomOf = e => e.id.replace(/(-\d+)?-(cap|name|artist)$/, '');
// One item per answer slot: an album's artist and name make one item, counted once both are filled
const ITEMS = Object.values(FIELDS.reduce((m, e) => ((m[e.id.replace(/-(cap|name|artist)$/, '')] ||= []).push(e), m), {}));
const filledPct = st => Math.round(ITEMS.filter(fs => fs.every(e => st.texts?.[e.id]?.trim())).length / ITEMS.length * 100);
