// The poster drawn on a canvas, for the export and the live preview. drawPoster() reads state, theme(), fontsOf(),
// fontSize(), linesOf(), BY_ID and els from editor.js, which loads right after this file.
// The template has a fixed W x H size that does not depend on the editor's screen.
const colour = (th, c) => c === 'white' ? '#FFFFFF' : th[c];
const prng = (s = 2026) => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const spot = (g, x, y, r, c0, c1 = 'rgba(0,0,0,0)') => {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
};
const star4 = (g, x, y, r, ir = r * .26) => {
  g.moveTo(x, y - r); g.quadraticCurveTo(x + ir, y - ir, x + r, y);
  g.quadraticCurveTo(x + ir, y + ir, x, y + r); g.quadraticCurveTo(x - ir, y + ir, x - r, y);
  g.quadraticCurveTo(x - ir, y - ir, x, y - r);
};
const bat = (g, x, y, s) => { // a bat silhouette, s is half the wingspan
  for (const d of [1, -1]) {
    g.moveTo(x, y - s * .14); g.lineTo(x + d * s * .07, y - s * .34); g.lineTo(x + d * s * .12, y - s * .14);
    g.quadraticCurveTo(x + d * s * .45, y - s * .3, x + d * s, y - s * .58);
    g.quadraticCurveTo(x + d * s * .86, y - s * .2, x + d * s * .8, y + s * .06);
    g.quadraticCurveTo(x + d * s * .66, y - s * .04, x + d * s * .55, y + s * .14);
    g.quadraticCurveTo(x + d * s * .42, y + s * .02, x + d * s * .3, y + s * .17);
    g.quadraticCurveTo(x + d * s * .18, y + s * .08, x, y + s * .34); g.closePath();
  }
};

const DVACH_SHIFT = 194, DVACH_TAGLINE = 'Добро пожаловать. Снова.';
function drawThemeBg(g, th, id) {
  const rnd = prng(id.charCodeAt(0) * 997 + 2026);
  const bgGrad = g.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, th.bg); bgGrad.addColorStop(1, th.bg2 || th.bg);
  g.fillStyle = bgGrad; g.fillRect(0, 0, W, H);

  if (id === 'neon') {
    spot(g, 950, 420, 2200, 'rgba(255,92,168,.24)');
    spot(g, 4800, 700, 2400, 'rgba(0,240,255,.16)');
    spot(g, 3100, 2800, 2100, 'rgba(162,56,255,.18)');
    g.save(); g.strokeStyle = 'rgba(0,240,255,.07)'; g.lineWidth = 3; g.beginPath();
    for (let x = 0; x <= W; x += 200) { g.moveTo(x, 0); g.lineTo(x, H); }
    for (let y = 0; y <= H; y += 200) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    g.strokeStyle = 'rgba(255,92,168,.12)'; g.lineWidth = 4; g.beginPath();
    for (let i = -12; i <= 12; i++) { g.moveTo(W / 2 + i * 160, 2100); g.lineTo(W / 2 + i * 520, H); }
    g.stroke(); g.restore();
  } else if (id === 'bubblegum') {
    g.save(); g.translate(W / 2, H / 2); g.rotate(-.6); g.fillStyle = 'rgba(255,255,255,.45)';
    for (let x = -5000; x < 5000; x += 180) g.fillRect(x, -5000, 90, 10000);
    g.restore();
    spot(g, 1000, 400, 2000, 'rgba(255,255,255,.5)');
    g.fillStyle = th.acc; g.beginPath();
    for (let i = 0; i < 20; i++) { const r = 16 + rnd() * 18; star4(g, rnd() * W, rnd() * H, r, r * .16); }
    g.fill();
  } else if (id === 'gold') {
    g.fillStyle = 'rgba(212,175,55,.06)'; g.beginPath(); // art deco sunburst from the top edge
    for (let i = 0; i < 36; i += 2) {
      const a0 = i / 36 * Math.PI, a1 = (i + 1) / 36 * Math.PI;
      g.moveTo(W / 2, -100); g.lineTo(W / 2 + Math.cos(a0) * 7000, -100 + Math.sin(a0) * 7000); g.lineTo(W / 2 + Math.cos(a1) * 7000, -100 + Math.sin(a1) * 7000);
    }
    g.fill();
    g.save(); g.strokeStyle = 'rgba(212,175,55,.5)'; g.lineWidth = 3;
    for (const d of [40, 56]) g.strokeRect(d, d, W - 2 * d, H - 2 * d);
    g.beginPath();
    for (const [cx, cy, sx, sy] of [[56, 56, 1, 1], [W - 56, 56, -1, 1], [56, H - 56, 1, -1], [W - 56, H - 56, -1, -1]]) {
      for (let k = 1; k <= 4; k++) { g.moveTo(cx, cy + sy * k * 24); g.lineTo(cx + sx * k * 24, cy + sy * k * 24); g.lineTo(cx + sx * k * 24, cy); }
    }
    g.stroke(); g.restore();
  } else if (id === 'y2k') {
    spot(g, W / 2, 2350, 3200, 'rgba(143,240,255,.22)');
    spot(g, 800, 300, 2000, 'rgba(255,255,255,.12)');
    g.save(); g.strokeStyle = 'rgba(143,240,255,.22)'; g.lineWidth = 3; g.beginPath();
    const hz = 2050; // horizon of the perspective floor grid
    for (let i = -24; i <= 24; i++) { g.moveTo(W / 2 + i * 60, hz); g.lineTo(W / 2 + i * 700, H); }
    for (let k = 0; k < 9; k++) { const y = hz + (H - hz) * Math.pow(k / 8, 1.8); g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 0; y < H; y += 12) g.fillRect(0, y, W, 3);
    g.fillStyle = 'rgba(200,255,30,.55)';
    for (let i = 0; i < 40; i++) { const x = Math.round(rnd() * W / 16) * 16, y = Math.round(rnd() * H / 16) * 16, s = rnd() < .3 ? 16 : 8; g.fillRect(x, y, s, s); }
    g.restore();
    for (let i = 0; i < 14; i++) {
      const x = rnd() * W, y = rnd() * H, r = 22 + rnd() * 36;
      spot(g, x, y, r * 2.2, 'rgba(143,240,255,.5)');
      g.fillStyle = '#FFFFFF'; g.beginPath(); star4(g, x, y, r, r * .16); g.fill();
    }
  } else if (id === 'acid') {
    for (const [ox, oy, c] of [[0, 0, 'rgba(204,255,0,.55)'], [W, H, 'rgba(255,0,229,.5)']]) { // halftone fading out of two corners
      g.fillStyle = c; g.beginPath();
      for (let x = 0; x < W; x += 46) for (let y = 0; y < H; y += 46) {
        const r = 20 * (1 - Math.hypot(x - ox, y - oy) / 2600);
        if (r > .5) { g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); }
      }
      g.fill();
    }
  } else if (id === 'ocean') {
    spot(g, 3700, 240, 900, 'rgba(255,231,163,.22)');
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(255,255,255,${(.2 + rnd() * .7).toFixed(2)})`;
      g.beginPath(); g.arc(rnd() * W, rnd() * H, .8 + rnd() * 3, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 10; i++) {
      const x = rnd() * W, y = rnd() * H, r = 12 + rnd() * 14;
      spot(g, x, y, r * 2.2, 'rgba(255,231,163,.3)');
      g.fillStyle = '#FFF3CC'; g.beginPath(); star4(g, x, y, r, r * .16); g.fill();
    }
    spot(g, 3700, 240, 1300, 'rgba(255,231,163,.16)'); // full moon after the stars so none land on it, with a bat across it
    g.fillStyle = '#FFF3CC'; g.beginPath(); g.arc(3700, 240, 175, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(190,170,120,.28)'; g.beginPath();
    for (const [x, y, r] of [[3640, 200, 40], [3760, 290, 30], [3745, 170, 18], [3630, 300, 22], [3790, 230, 12]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); }
    g.fill();
    g.fillStyle = '#03050F'; g.beginPath();
    for (const [x, y, s] of [[3690, 250, 150], [3960, 120, 90], [3420, 140, 80], [4180, 330, 70], [3220, 320, 55]]) bat(g, x, y, s);
    g.fill();
    for (let i = 0; i < 8; i++) spot(g, rnd() * W, 2200 + rnd() * 900, 1300, 'rgba(143,176,255,.06)'); // fog
    g.fillStyle = 'rgba(143,176,255,.2)'; g.beginPath();
    for (let i = 0; i < 12; i++) bat(g, rnd() * W, rnd() * H, 40 + rnd() * 50);
    g.fill();
  } else if (id === 'film') {
    g.fillStyle = 'rgba(38,34,30,.05)';
    for (let i = 0; i < 9000; i++) g.fillRect(rnd() * W, rnd() * H, 3, 3); // film grain
    spot(g, 900, 400, 2000, 'rgba(255,255,255,.5)');
  } else if (id === 'matcha') {
    for (const [lx, ly, a] of [[0, 0, .6], [W, 0, 2.5], [0, H, -.6], [W, H, -2.5], [3600, 0, 1.4], [2500, H, -1.3]]) {
      for (let k = -2; k <= 2; k++) { // a fan of five leaves with veins
        const len = 380 + rnd() * 160;
        g.save(); g.translate(lx, ly); g.rotate(a + k * .28);
        g.fillStyle = 'rgba(47,122,59,.18)'; g.beginPath();
        g.moveTo(0, 0); g.quadraticCurveTo(len * .45, -len * .28, len, 0); g.quadraticCurveTo(len * .45, len * .28, 0, 0); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = len / 80; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * .95, 0);
        for (let v = 1; v < 6; v++) { const t = v / 6 * len; g.moveTo(t, 0); g.lineTo(t + len * .1, -len * .12); g.moveTo(t, 0); g.lineTo(t + len * .1, len * .12); }
        g.stroke(); g.restore();
      }
    }
  } else if (id === 'dvach') {
    const t = BY_ID.title, [tx, ty, , th2] = t.r, x = tx + DVACH_SHIFT; // the title is moved right by DVACH_SHIFT to make room for the bolt
    g.font = `700 ${fontSize(t, textOf(t))}px "Open Sans"`; g.textBaseline = 'middle'; // the title is drawn on a middle baseline in the centre of its box
    const m = g.measureText('N'), top = ty + th2 / 2 - m.actualBoundingBoxAscent, cap = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const k = cap * 1.8 / 265, bx = x - cap * .24 - 175 * k, by = top - cap * .34; // as in the logo, the bolt is about 1.8x the cap height and starts a third of it above and a quarter of it to the left
    const gr = g.createLinearGradient(0, by, 0, by + 265 * k); gr.addColorStop(0, '#FFA915'); gr.addColorStop(1, '#FF6B1E');
    g.fillStyle = gr; g.beginPath(); // polygon traced from the logo, in its 175x265 box
    [[55, 0], [125, 0], [103, 90], [175, 90], [35, 265], [68, 135], [0, 135]].forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](bx + px * k, by + py * k));
    g.closePath(); g.fill();
    g.textBaseline = 'alphabetic'; g.font = '600 36px "Open Sans"'; g.fillStyle = th.fg; g.fillText('Тематика /', x, 80);
    const w = g.measureText('Тематика / ').width; g.fillStyle = th.acc2; g.fillText('K-Pop', x + w, 80);
    g.font = '400 46px "Open Sans"'; g.fillStyle = th.muted; g.fillText(DVACH_TAGLINE, x, 430);
  } else if (id === 'nswer') {
    g.strokeStyle = 'rgba(255,255,255,.03)'; g.lineWidth = 3; g.beginPath(); // motel brick wall
    for (let y = 0, r = 0; y < H; y += 70, r++) { g.moveTo(0, y); g.lineTo(W, y); for (let x = (r % 2) * 80; x < W; x += 160) { g.moveTo(x, y); g.lineTo(x, y + 70); } }
    g.stroke();
    spot(g, 3900, 220, 1500, 'rgba(255,45,85,.22)');
    const sign = (txt, x, y, size, c) => { // a neon tube is a glow with a thin hot core on top
      g.save(); g.font = `700 ${size}px "Unbounded"`; g.textBaseline = 'middle';
      g.shadowColor = c; g.shadowBlur = 40; g.strokeStyle = c; g.lineWidth = size * .09; g.strokeText(txt, x, y); g.strokeText(txt, x, y);
      g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = size * .025; g.strokeText(txt, x, y); g.restore();
    };
    sign('OPEN 24/7', 3250, 170, 120, '#FF2D55');
    sign('NO VACANCY', 3250, 340, 80, '#FFB020');
    const hx = 4580, hy = 110, hs = 240;
    g.save(); g.strokeStyle = '#FF2D55'; g.shadowColor = '#FF2D55'; g.shadowBlur = 40; g.lineWidth = 10; g.beginPath();
    g.moveTo(hx, hy + hs * .3); g.bezierCurveTo(hx, hy, hx - hs * .5, hy, hx - hs * .5, hy + hs * .3);
    g.bezierCurveTo(hx - hs * .5, hy + hs * .6, hx, hy + hs * .8, hx, hy + hs); g.bezierCurveTo(hx, hy + hs * .8, hx + hs * .5, hy + hs * .6, hx + hs * .5, hy + hs * .3);
    g.bezierCurveTo(hx + hs * .5, hy, hx, hy, hx, hy + hs * .3);
    g.stroke(); g.stroke(); g.restore();
  }

  g.save();
  const hGrad = g.createLinearGradient(120, 0, W - 120, 0);
  hGrad.addColorStop(0, th.acc); hGrad.addColorStop(.5, th.acc2 || th.acc); hGrad.addColorStop(1, 'rgba(0,0,0,0)');
  g.strokeStyle = hGrad; g.lineWidth = id === 'acid' ? 5 : 3.5;
  g.beginPath(); g.moveTo(120, 456); g.lineTo(W - 120, 456); g.stroke();
  g.strokeStyle = th.border || th.muted; g.globalAlpha = .25; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(2027, 494); g.lineTo(2027, H - 120); g.stroke();
  g.restore();
}

function drawFrameBorder(g, th, id, x, y, w, h, rad) {
  const cr = Array.isArray(rad) ? rad[0] : rad;
  g.save();
  if (id === 'neon') {
    g.strokeStyle = 'rgba(255,92,168,.20)'; g.lineWidth = 12;
    g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, '#FF5CA8'); gr.addColorStop(1, '#00F0FF');
    g.strokeStyle = gr; g.lineWidth = 4; g.stroke();
  } else if (id === 'bubblegum') {
    g.strokeStyle = th.acc; g.lineWidth = 6;
    g.beginPath(); g.roundRect(x + 8, y + 8, w, h, rad); g.stroke();
    g.strokeStyle = '#FFFFFF'; g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
  } else if (id === 'gold') {
    g.strokeStyle = 'rgba(212,175,55,.75)'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
    g.strokeStyle = 'rgba(212,175,55,.3)'; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(x + 8, y + 8, w - 16, h - 16, Math.max(0, cr - 8)); g.stroke();
    if (h >= 160) {
      g.strokeStyle = th.acc2; g.lineWidth = 4; g.beginPath();
      for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { g.moveTo(cx, cy + sy * 22); g.lineTo(cx, cy); g.lineTo(cx + sx * 22, cy); }
      g.stroke();
    }
  } else if (id === 'classic') {
    g.strokeStyle = th.border; g.lineWidth = 2;
    g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
  } else if (id === 'y2k') {
    const gr = g.createLinearGradient(x, y, x, y + h); // chrome goes light, then a dark horizon band, then light
    [[0, '#FFFFFF'], [.5, '#8EA2D8'], [.55, '#2B3E86'], [1, '#DDE6FF']].forEach(([o, c]) => gr.addColorStop(o, c));
    g.strokeStyle = gr; g.lineWidth = 6; g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
    if (h >= 200) { g.fillStyle = th.acc; g.fillRect(x + w - 34, y + 14, 20, 8); g.fillRect(x + w - 58, y + 14, 16, 8); }
  } else if (id === 'acid') {
    g.strokeStyle = th.acc2; g.lineWidth = 4;
    g.beginPath(); g.roundRect(x + 6, y + 6, w, h, rad); g.stroke();
    g.strokeStyle = th.acc; g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
  } else if (id === 'ocean') {
    g.shadowColor = 'rgba(255,231,163,.55)'; g.shadowBlur = 14; g.strokeStyle = 'rgba(255,231,163,.75)'; g.lineWidth = 2.5;
    g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
  } else if (id === 'film') {
    g.strokeStyle = '#FFFFFF'; g.lineWidth = 14; // polaroid border with a strip of tape on big frames
    g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
    g.strokeStyle = 'rgba(38,34,30,.15)'; g.lineWidth = 1.5; g.stroke();
    if (h >= 200 && w >= 200) { g.translate(x + w / 2, y); g.rotate(-.06); g.fillStyle = 'rgba(240,220,160,.75)'; g.fillRect(-w * .18, -16, w * .36, 34); }
  } else if (id === 'matcha') {
    g.strokeStyle = '#FFFFFF'; g.lineWidth = 7;
    g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
    g.strokeStyle = 'rgba(47,122,59,.45)'; g.lineWidth = 2.5; g.stroke();
  } else if (id === 'dvach') {
    g.strokeStyle = th.border; g.lineWidth = 3;
    g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke();
  } else if (id === 'nswer') {
    g.shadowColor = '#FF2D55'; g.shadowBlur = 18; g.strokeStyle = '#FF2D55'; g.lineWidth = 3.5;
    g.beginPath(); g.roundRect(x, y, w, h, rad); g.stroke(); g.stroke();
  }
  g.restore();
}

async function drawPoster(scale = 1) {
  const th = theme(), id = state.theme || 'neon';
  // Google Fonts splits each font per alphabet. Ask for the faces this text needs, or Cyrillic may still be loading.
  const text = LAYOUT.map(textOf).join('');
  const faces = await Promise.all(Object.values(fontsOf()).map(([fam, wt]) => document.fonts.load(`${wt} 50px "${fam}"`, text)));
  if (id === 'dvach') faces.push(await document.fonts.load('400 50px "Open Sans"', DVACH_TAGLINE)); // the grey tagline under the title
  if (faces.some(f => !f.length)) throw new Error('не загрузились шрифты. Нет сети, или заблокирован Google Fonts, а без шрифтов анкета выглядела бы не так, как у всех');
  await Promise.all(LAYOUT.filter(e => e.k === 'img' && state.slots[e.id]).map(e => els[e.id].img.decode().catch(() => {})));
  const c = document.createElement('canvas'); c.width = Math.round(W * scale); c.height = Math.round(H * scale);
  const g = c.getContext('2d');
  if (!g) throw new Error(`браузер не смог создать холст ${c.width}×${c.height}`);
  g.scale(scale, scale);

  drawThemeBg(g, th, id);

  LAYOUT.forEach(e => {
    if (e.k !== 'box' || e.c !== 'card') return;
    const [x, y, w, h] = e.r;
    g.save();
    g.fillStyle = th.light ? 'rgba(0,0,0,.07)' : 'rgba(0,0,0,.28)';
    g.beginPath(); g.roundRect(x, y + 8, w, h, e.rad || 0); g.fill();
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, th.card); gr.addColorStop(1, th.card2);
    g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, h, e.rad || 0); g.fill();
    g.restore();
  });

  LAYOUT.forEach(e => {
    if (e.k !== 'img') return;
    const [x, y, w, h] = e.r, s = state.slots[e.id];
    g.save();
    if (!Array.isArray(e.rad)) {
      g.fillStyle = th.light ? 'rgba(0,0,0,.07)' : 'rgba(0,0,0,.28)';
      g.beginPath(); g.roundRect(x, y + 8, w, h, e.rad || 0); g.fill();
    }
    g.beginPath(); g.roundRect(x, y, w, h, e.rad || 0); g.clip();
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, th.card2); gr.addColorStop(1, th.card);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    if (s) {
      const k = fit(s, w, h);
      g.drawImage(els[e.id].img, x + s.ox, y + s.oy, s.iw * k, s.ih * k);
    } else {
      const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) * .18;
      g.strokeStyle = th.muted; g.globalAlpha = .16; g.lineWidth = 3;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.arc(cx, cy, r * .42, 0, Math.PI * 2); g.stroke();
    }
    g.restore();
  });

  LAYOUT.forEach(e => {
    if (e.k !== 'box' || e.c !== 'shade') return;
    if (e.if && !e.if.some(id => textOf(BY_ID[id]).trim())) return;
    const [x, y, w, h] = e.r, fade = 28, top = e.top; // a strip on the top edge darkens upwards and fades out below
    g.save();
    const gr = top ? g.createLinearGradient(0, y + h + fade, 0, y) : g.createLinearGradient(0, y - fade, 0, y + h);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(fade / (h + fade), th.shade);
    gr.addColorStop(1, 'rgba(0,0,0,.88)');
    g.fillStyle = gr; g.beginPath(); g.roundRect(x, top ? y : y - fade, w, h + fade, e.rad || 0); g.fill();
    g.restore();
  });

  LAYOUT.forEach(e => {
    if ((e.k === 'box' && e.c === 'card') || (e.k === 'img' && !Array.isArray(e.rad))) {
      const [x, y, w, h] = e.r;
      drawFrameBorder(g, th, id, x, y, w, h, e.rad || 0);
    }
  });

  LAYOUT.forEach(e => {
    if (e.k !== 'line') return;
    const [x, y, , h] = e.r;
    g.save();
    g.strokeStyle = th.muted; g.globalAlpha = .45; g.lineWidth = 5; g.setLineDash([16, 14]);
    g.beginPath(); g.moveTo(x, y + 10); g.lineTo(x, y + h - 10); g.stroke();
    g.setLineDash([]); g.fillStyle = th.bg; g.strokeStyle = th.border || th.acc; g.globalAlpha = .85; g.lineWidth = 4;
    for (const ny of [y - 20, y + h + 20]) {
      g.beginPath(); g.arc(x, ny, 18, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    g.restore();
  });

  LAYOUT.forEach(e => {
    if (e.k !== 'box' || e.c !== 'bg') return;
    const [x, y, w, h] = e.r, isFirst = e.id.endsWith('-1-nb');
    g.save();
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.roundRect(x, y + 4, w, h, e.rad || 0); g.fill();
    g.fillStyle = isFirst ? th.acc : th.bg; g.beginPath(); g.roundRect(x, y, w, h, e.rad || 0); g.fill();
    g.strokeStyle = isFirst ? th.bg : th.acc; g.lineWidth = 3.5; g.stroke();
    g.restore();
  });

  LAYOUT.forEach(e => {
    if (e.k !== 'text') return;
    const text = textOf(e).trim();
    if (!text) return;
    const [x, y, w, h] = e.r;
    const lines = linesOf(e, text), [fam, wt] = fontsOf()[e.f], size = fontSize(e, text), lh = size * 1.2, tht = lines.length * lh;
    const isFirstBadge = e.id.endsWith('-1-n');
    g.save();
    g.font = `${wt} ${size}px "${fam}"`;
    g.fillStyle = isFirstBadge ? th.bg : colour(th, e.c);
    g.textAlign = e.ha; g.textBaseline = 'middle';
    const tx = { left: x, center: x + w / 2, right: x + w }[e.ha];
    const ty = { top: y, center: y + (h - tht) / 2, bottom: y + h - tht }[e.va];

    if (e.c === 'white') {
      g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 8; g.shadowOffsetY = 2;
    }
    if (e.accLast && lines.length === 1 && text.includes(' ')) { // The poster title has its last word, the year, in the accent colour.
      const cut = text.lastIndexOf(' ') + 1, head = text.slice(0, cut), tail = text.slice(cut), x = e.r[0] + (id === 'dvach' ? DVACH_SHIFT : 0);
      g.textAlign = 'left';
      if (id === 'neon' || id === 'ocean' || id === 'acid') {
        g.save(); g.fillStyle = th.acc2 || th.acc; g.globalAlpha = .28;
        g.fillText(head, x + 6, ty + lh / 2 + 6); g.restore();
      } else if (id === 'y2k' || id === 'bubblegum') {
        g.save(); g.fillStyle = th.acc; g.globalAlpha = .25;
        g.fillText(head, x + 7, ty + lh / 2 + 7); g.restore();
      }
      g.fillText(head, x, ty + lh / 2);
      const hw = g.measureText(head).width;
      g.fillStyle = th.acc;
      if (id === 'neon' || id === 'acid' || id === 'gold') {
        g.shadowColor = th.acc; g.shadowBlur = 24;
      }
      g.fillText(tail, x + hw, ty + lh / 2);
    } else {
      lines.forEach((l, j) => g.fillText(l, tx, ty + lh * (j + .5)));
    }
    g.restore();
  });
  return c;
}
