// Reveal intros for the wrapped slides: wrapped.js calls window.REVEALS while it builds the slides.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k != null && k !== false)); return n; };
  const svg = (tag, attrs) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const css = s => document.head.append(el('style', '', s));
  const hash = s => { let a = [...s].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261); a ^= a >>> 15; return Math.imul(a, 2246822507) ^ (a >>> 13); }; // FNV-1a and a final mix, so close strings land far apart
  const mixBy = (list, key) => [...list].sort((a, b) => hash(key(a)) - hash(key(b))); // stable shuffle, the same order on each visit
  const mix = list => mixBy(list, t => t.name + t.sub);
  const cover = t => pic(t.img, t.name); // pic() is in wrapped.js, data-src so loadSlide() fetches it with the slide
  const set = (n, vars) => { for (const [k, v] of Object.entries(vars)) n.style.setProperty(k, v); return n; };
  let kf = 0; const keys = frames => { const name = 'pk' + kf++; css(`@keyframes ${name} { ${frames} }`); return name; };
  const intro = (cls, ms, ...kids) => set(el('div', 'pi ' + cls, ...kids), { '--out': ms + 150 + 'ms' }); // fades while the content rises (its first blocks wait 240 ms), so there is no empty frame between
  const full = (cls, ms, ...kids) => intro('full ' + cls, ms, ...kids); // the whole slide under the slide's kicker
  const cap = (text, at, stay, len) => set(el('p', 'pcap' + (stay ? ' stay' : ''), text), { '--at': at + 'ms', ...(len && { '--len': len + 'ms' }) });
  // A number that counts in CSS: an animated integer --n shown by a counter
  const cnt = (frames, at, len, tf = 'linear') => set(el('b', 'cnt'), { '--anim': keys(frames), '--at': at + 'ms', '--len': len + 'ms', '--tf': tf });
  const pctAt = (t, total) => (t / total * 100).toFixed(2) + '%';

  css(`
  .pi { position: absolute; left: 22px; right: 22px; top: 176px; bottom: 28px; z-index: 3; pointer-events: none; container-type: size; }
  .pi.full { inset: 0; padding: 150px 22px 28px; } /* no background of its own: the slide's live background shows through, and the slide's heading waits for the intro */
  .slide.on:has(> .pi.full) > .rise.big { animation-delay: calc(var(--intro, 0ms) + var(--d, 0) * 120ms); } .slide.on:has(> .pi.full) > .rise.kicker { animation: none; } .slide:has(> .pi.full) > .kicker { position: relative; z-index: 4; } /* the kicker stays through the intro, the title would tell the answer */
  .pi.full > .kicker { position: absolute; top: 96px; left: 22px; margin: 0; }
  .slide.on .pi { animation: pi-out .35s ease var(--out) forwards; }
  @keyframes pi-out { to { opacity: 0; visibility: hidden; } }
  .pi img, .pi .ph, .pm img, .pm .ph { width: 100%; height: 100%; object-fit: cover; display: block; }
  .pcap { position: absolute; left: 0; right: 0; top: 0; margin: 0; font: 800 15px Unbounded, sans-serif; opacity: 0; }
  .full .pcap { top: 116px; left: 22px; right: 22px; }
  .slide.on .pcap { animation: pi-cap var(--len, 1.6s) ease var(--at) both; }
  @keyframes pi-cap { 0% { opacity: 0; translate: 0 8px; } 15%, 85% { opacity: 1; translate: 0; } 100% { opacity: 0; } }
  .pcap.stay { --len: .5s; } .slide.on .pcap.stay { animation-name: pi-in; }
  @keyframes pi-in { from { opacity: 0; translate: 0 8px; } to { opacity: 1; } }
  @keyframes pi-pop { from { opacity: 0; scale: .5; } }
  @keyframes pi-dim { to { opacity: .1; filter: grayscale(1); } }
  @property --n { syntax: '<integer>'; inherits: false; initial-value: 0; }
  .cnt { counter-reset: n var(--n); } .cnt::after { content: counter(n); }
  .slide.on .cnt { animation: var(--anim) var(--len) var(--tf, linear) var(--at, 0ms) both; }
  /* Content under an intro waits for it */
  .slide.on .ring { animation-delay: calc(var(--intro, 0ms) + var(--d, 0) * 120ms + 200ms); }
  .slide.on .step .block { animation-delay: calc(var(--intro, 0ms) + .25s); }

  /* Albums: every album in a grid, losers fade from the last place up, the winner grows in the middle */
  .pa { display: grid; place-content: center; }
  .pa .g { display: grid; grid-template-columns: repeat(var(--cols), 1fr); gap: 6px; width: min(100cqw, 66cqh); }
  .pa .c { aspect-ratio: 1; border-radius: 8px; overflow: hidden; background: rgba(0,0,0,.25); }
  .slide.on .pa .c { animation: pi-pop .4s cubic-bezier(.2,.8,.2,1) var(--in) both, pi-dim .5s ease var(--at) forwards; }
  .slide.on .pa .c.near { animation: pi-pop .4s cubic-bezier(.2,.8,.2,1) var(--in) both, pi-near .9s ease var(--at) forwards; }
  .slide.on .pa .c.win { position: relative; z-index: 2; animation: pi-pop .4s cubic-bezier(.2,.8,.2,1) var(--in) both, pi-win 1s cubic-bezier(.2,.8,.2,1) var(--at) forwards; }
  .slide.on .pa .c.med { position: relative; z-index: 2; animation: pi-pop .4s cubic-bezier(.2,.8,.2,1) var(--in) both, pi-med .7s cubic-bezier(.2,.8,.2,1.4) var(--at) forwards; }
  @keyframes pi-near { 30% { scale: 1.25; box-shadow: 0 0 0 3px var(--fg); } 100% { opacity: .1; filter: grayscale(1); } }
  @keyframes pi-win { to { translate: var(--tx) var(--ty); scale: 3; border-radius: 4px; box-shadow: 0 0 0 1px #fff, 0 10px 30px rgba(0,0,0,.5); } }
  @keyframes pi-med { to { scale: var(--sc, 1.45); box-shadow: 0 0 0 3px var(--m), 0 0 24px var(--m); } }

  /* Tracks: a slow wall of every cover behind the list, places come from the last one up, the winner drops last */
  .pm { position: absolute; inset: -30% -40%; z-index: -1; rotate: -14deg; opacity: .16; pointer-events: none; mask-image: linear-gradient(transparent, #000 25%, #000 75%, transparent); }
  .pm .w { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; }
  .pm .w > * { aspect-ratio: 1; border-radius: 8px; overflow: hidden; }
  .slide.on .pm .w { animation: pi-wall 40s linear both; }
  @keyframes pi-wall { to { translate: 0 -50%; } }
  .slide.on .pc .rows > * { animation-delay: calc(300ms + var(--rv) * 420ms); animation-duration: .6s; }
  .slide.on .pc .bar i { animation-delay: calc(450ms + var(--rv) * 420ms); }
  .slide.on .pc :is(.hero, .side-hero) { animation: pi-drop .9s cubic-bezier(.2,.9,.2,1.15) var(--hero) both; }
  @keyframes pi-drop { from { opacity: 0; scale: 1.5; filter: blur(12px); } }

  /* MVs: a YouTube-like feed that scrolls fast and stops on the winner */
  .pf { overflow: hidden; mask-image: linear-gradient(transparent, #000 12%, #000 88%, transparent); --ih: calc(100cqw * 9 / 16 + 74px); }
  .pf .feed { position: absolute; left: 0; right: 0; top: 0; }
  .slide.on .pf .feed { animation: pi-feed var(--len) cubic-bezier(.12,.6,.08,1) .3s both, pi-blur var(--len) ease-out .3s both; }
  @keyframes pi-feed { from { translate: 0 calc(var(--ih) * -.2); } to { translate: 0 calc(50cqh - (var(--w) + .5) * var(--ih) + 7px); } }
  @keyframes pi-blur { 0% { filter: none; } 15% { filter: blur(2px); } 55% { filter: blur(.6px); } 80%, 100% { filter: none; } }
  .pf .v { height: calc(var(--ih) - 14px); margin-bottom: 14px; }
  .pf .v .t { aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; background: rgba(0,0,0,.3); }
  .pf .v .m { display: grid; grid-template-columns: 36px 1fr; gap: 10px; padding-top: 10px; }
  .pf .v .a { width: 36px; height: 36px; border-radius: 99px; display: grid; place-items: center; background: color-mix(in srgb, var(--fg) 20%, transparent); font: 800 14px Unbounded, sans-serif; overflow: hidden; }
  .pf .v b { display: block; font: 700 15px/1.2 Manrope, sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .pf .v span { font-size: 12px; opacity: .7; }
  .slide.on .pf .v:not(.win) { animation: pi-dim2 .5s ease var(--stop) forwards; }
  .slide.on .pf .v.win .t { animation: pi-pick .6s cubic-bezier(.2,.8,.2,1.3) var(--stop) forwards; }
  @keyframes pi-dim2 { to { opacity: .25; } }
  @keyframes pi-pick { to { scale: 1.05; box-shadow: 0 0 0 3px var(--fg), 0 14px 40px rgba(0,0,0,.5); } }

  /* Title tracks: a record slides out of its sleeve onto the player */
  .pv { display: grid; place-items: center; }
  .pv .deck { position: relative; width: min(64cqw, 56cqh); aspect-ratio: 1; margin-top: 4cqh; }
  .pv .sleeve, .pv .disc { position: absolute; inset: 0; }
  .pv .sleeve { z-index: 2; border-radius: 6px; overflow: hidden; box-shadow: 0 14px 34px rgba(0,0,0,.45); }
  .pv .disc { border-radius: 50%; inset: 3%; }
  .pv .disc > img, .pv .disc > .ph { width: 40%; height: auto; aspect-ratio: 1; border-radius: 50%; }
  .slide.on .pv .sleeve { animation: pi-pop .5s cubic-bezier(.2,.8,.2,1) .2s both, pi-sleeve .7s cubic-bezier(.6,0,.4,1) 1.9s forwards; }
  .slide.on .pv .disc { animation: pi-pop .5s cubic-bezier(.2,.8,.2,1) .2s both, pi-slide 1.8s cubic-bezier(.5,0,.3,1) .8s forwards, pi-spin 1.8s linear 2.4s infinite; }
  @keyframes pi-sleeve { to { translate: -90% 0; rotate: -8deg; opacity: 0; } }
  @keyframes pi-slide { 40%, 55% { translate: 42% 0; } to { translate: 0 0; } }
  @keyframes pi-spin { to { rotate: 1turn; } }
  /* The tonearm turns on a base by the record's corner: it rests outside the record and swings onto the outer grooves */
  .pv .base { position: absolute; z-index: 3; left: 100%; top: 8%; width: 16%; aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; background: radial-gradient(circle, #eee 0 22%, #555 24% 30%, #9a9a9a 32%); box-shadow: 0 4px 12px rgba(0,0,0,.45); }
  .pv .arm { position: absolute; z-index: 3; left: 100%; top: 8%; width: 3%; height: 62%; translate: -50% 0; transform-origin: 50% 0; }
  .pv .arm::before { content: ''; position: absolute; inset: 0 0 8%; border-radius: 99px; background: linear-gradient(90deg, #fff, #9a9a9a); box-shadow: 0 4px 10px rgba(0,0,0,.4); }
  .pv .arm::after { content: ''; position: absolute; left: -110%; right: -60%; bottom: 0; height: 13%; border-radius: 3px; background: linear-gradient(90deg, #f2f2f2, #b5b5b5); box-shadow: 0 0 0 1.5px #111, 0 4px 8px rgba(0,0,0,.5); rotate: 18deg; } /* the head, light so it shows on the black record */
  .slide.on .pv :is(.base, .arm) { animation: pi-pop .4s ease .2s both; }
  .slide.on .pv .arm { animation: pi-pop .4s ease .2s both, pi-arm 1s cubic-bezier(.45,0,.25,1) 2.6s forwards; }
  @keyframes pi-arm { to { rotate: 16deg; } }

  /* Artist of the year: a bar race through the nomination categories */
  .rlab { position: relative; height: 20px; margin: 0; } .rlab .pcap { font-size: 13px; }
  .race { position: relative; flex: 1; min-height: 0; container-type: size; overflow: hidden; }
  .rr { position: absolute; left: 0; right: 0; top: 0; height: calc(100cqh / 8); display: grid; grid-template-columns: 38px 1fr auto; gap: 10px; align-items: center; }
  .slide.on .rr { animation: var(--anim) var(--len) ease-in-out both; }
  .rr .th { width: 38px; height: 38px; }
  .rr strong { display: block; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rb { display: block; height: 8px; margin-top: 5px; border-radius: 9px; background: color-mix(in srgb, currentColor 18%, transparent); overflow: hidden; }
  .rb i { display: block; height: 100%; background: currentColor; border-radius: 9px; transform-origin: left; scale: 0 1; }
  .slide.on .rb i { animation: var(--anim) var(--len) ease-in-out both; }
  .rr .cnt { font: 800 15px Unbounded, sans-serif; min-width: 4ch; text-align: right; }

  /* Unites everyone: the nicks light up one by one */
  .pu { display: flex; flex-direction: column; justify-content: center; gap: 22px; }
  .nks { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
  .nk { max-width: 100%; padding: 8px 13px; border-radius: 99px; background: color-mix(in srgb, var(--fg) 10%, transparent); font: 700 14px Manrope, sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: .45; }
  .slide.on .nk { animation: pi-pop .4s cubic-bezier(.2,.8,.2,1) var(--in) both; }
  .slide.on .nk.on { animation: pi-pop .4s cubic-bezier(.2,.8,.2,1) var(--in) both, pi-lit .45s cubic-bezier(.2,.8,.2,1.5) var(--at) forwards; }
  @keyframes pi-lit { 50% { scale: 1.18; } to { opacity: 1; box-shadow: inset 0 0 0 2px var(--fg); background: color-mix(in srgb, var(--fg) 22%, transparent); } }
  .ucount { text-align: center; font: 700 16px Manrope, sans-serif; } .ucount .cnt { display: block; font: 900 92px/1 Unbounded, sans-serif; letter-spacing: -.04em; }

  /* Idol of the year: a spotlight wanders over the faces and stops on the winner */
  .pl { display: grid; place-items: center; }
  .pl .sq { position: relative; width: min(100cqw, 100cqh - 40px); display: grid; grid-template-columns: repeat(3, 1fr); container-type: inline-size; }
  .pl .f { padding: 7px; } .pl .f > * { aspect-ratio: 1; border-radius: 50%; overflow: hidden; height: auto; }
  .pl .spot { position: absolute; left: -100%; top: -100%; width: 300%; height: 300%; background: radial-gradient(circle, transparent 0 16cqw, rgba(4,0,12,.92) 23cqw); box-shadow: 0 0 0 100vmax rgba(4,0,12,.92); } /* three times the faces, so the light on a corner face is round; the shadow darkens the rest. It moves by translate, which the GPU does without a repaint */
  .slide.on .pl .spot { animation: var(--anim) var(--len) both; }
  .slide.on .pl .f.win > * { animation: pi-gold .8s cubic-bezier(.2,.8,.2,1) var(--stop) forwards; transform-origin: var(--o); } /* no overshoot: a bounce of the gold ring reads as a blink */
  @keyframes pi-gold { to { scale: 1.12; box-shadow: 0 0 0 3px #F5C542, 0 0 14px rgba(245,197,66,.45); } }
  .pl > :is(.kicker, .pcap) { z-index: 2; }
  .slide.on .pl .sq { animation: pi-lights .5s ease var(--lit) forwards; } /* the lights come on before the podium, so the big gold ring is gone when the podium's one rises */
  @keyframes pi-lights { to { opacity: 0; } }

  /* Generations: a match, nomination by nomination, the rope follows the score */
  @property --q { syntax: '<number>'; inherits: true; initial-value: 50; }
  .pg { display: flex; flex-direction: column; justify-content: center; gap: 16px; }
  .pg .sides { display: flex; justify-content: space-between; font: 800 14px Unbounded, sans-serif; }
  .pg .score { display: flex; justify-content: center; gap: 14px; font: 900 96px/1 Unbounded, sans-serif; letter-spacing: -.04em; } .pg .score .cnt:last-child { opacity: .6; }
  .rope { display: flex; gap: 3px; height: 22px; border-radius: 99px; overflow: hidden; }
  .rope i:first-child { width: calc(var(--q) * 1%); background: currentColor; } .rope i:last-child { flex: 1; background: color-mix(in srgb, currentColor 30%, transparent); }
  .slide.on .rope { animation: var(--anim) var(--len) both; }
  .pg .tick { position: relative; height: 22px; } .pg .tick .pcap { top: 0; left: 0; right: 0; text-align: center; font: 700 14px Manrope, sans-serif; }

  /* Matches: everyone on a circle, threads between the forms, the top couples light up in their colours */
  .pn { display: grid; place-items: center; }
  .pn { grid-template-rows: 1fr auto; gap: 8px; } .slide.on .pi.stay { animation: none; }
  .pn .sq { position: relative; width: min(100cqw, 100cqh - 150px); aspect-ratio: 1; align-self: center; }
  .pn .leg { list-style: none; margin: 0; padding: 0; width: 100%; display: grid; gap: 4px; font: 700 13px Manrope, sans-serif; }
  .pn .leg li { display: grid; grid-template-columns: 10px 1fr auto; gap: 8px; align-items: center; } .pn .leg i { width: 10px; height: 10px; border-radius: 50%; background: var(--c); }
  .pn .leg span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .pn .leg b { font: 900 13px Unbounded, sans-serif; color: var(--c); } .pn .leg small { font: 700 11px Manrope, sans-serif; color: var(--fg); opacity: .7; }
  .pn .pcap { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; } /* a long nick wraps, and the caption would cover the circle */
  .slide.on .pn .leg li { animation: pi-in .4s ease var(--at) both; }
  .pn svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .pn path { fill: none; stroke: currentColor; stroke-dasharray: 1; stroke-dashoffset: 1; } /* no non-scaling-stroke: it breaks pathLength dashes in Chrome */
  .slide.on .pn path { animation: pi-draw .6s ease var(--at) forwards; }
  .slide.on .pn .bg { animation: pi-fade .6s ease var(--at) forwards; }
  @keyframes pi-fade { to { opacity: .4; } }
  .pn path.hot { stroke: var(--c); stroke-width: 1.4; stroke-linecap: round; filter: drop-shadow(0 0 4px rgba(0,0,0,.35)); }
  @keyframes pi-draw { to { stroke-dashoffset: 0; } }
  .pn .who { position: absolute; translate: -50% -50%; padding: 4px 8px; border-radius: 99px; background: var(--bg); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--fg) 30%, transparent); font: 700 11px Manrope, sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .slide.on .pn .who { animation: pi-pop .4s ease var(--in) both; }
  .slide.on .pn .who.hot { animation: pi-pop .4s ease var(--in) both, pi-hot .45s ease var(--at) forwards; }
  @keyframes pi-hot { 50% { scale: 1.18; } to { background: var(--c); color: #1A0B2E; box-shadow: 0 2px 10px rgba(0,0,0,.3); } }
  .pn .sc { position: absolute; z-index: 1; translate: -50% -50%; padding: 2px 8px; border-radius: 99px; background: var(--c); color: #1A0B2E; font: 900 12px Unbounded, sans-serif; box-shadow: 0 2px 10px rgba(0,0,0,.3); }
  .slide.on .pn .sc { animation: pi-pop .4s cubic-bezier(.2,.8,.2,1.5) var(--at) both; }

  /* Rings: a slot reel in every ring, they stop one by one */
  .ps .ring { position: relative; }
  .reel { position: absolute; inset: 6px; border-radius: 50%; overflow: hidden; z-index: 1; }
  .reel > div { display: flex; flex-direction: column; }
  .reel .f { aspect-ratio: 1; } .reel .f.two { display: flex; } .reel .f.two > * { width: 50%; } .reel .f > * { width: 100%; height: 100%; object-fit: cover; display: block; } .reel .ph span { display: none; }
  .slide.on .reel > div { animation: pi-reel var(--len) cubic-bezier(.25,.8,.3,1.04) var(--at) both; }
  @keyframes pi-reel { from { translate: 0 0; } to { translate: 0 calc(-100% * (var(--k) - 1) / var(--k)); } }
  .slide.on .ps .ring { animation-delay: var(--stop); }
  .slide.on .ps > div > :is(b, em) { animation: pi-in .4s ease var(--stop) both; }

  /* Own taste: all the answers of the most unique person, the shared ones go out */
  .po { display: flex; flex-direction: column; justify-content: center; gap: 20px; }
  .po .dots { display: flex; flex-wrap: wrap; gap: 7px; justify-content: center; }
  .po .dots i { width: 26px; height: 26px; border-radius: 7px; background: color-mix(in srgb, var(--fg) 45%, transparent); }
  .slide.on .po .dots i { animation: pi-pop .3s ease var(--in) both, pi-dim .4s ease var(--at) forwards; }
  .slide.on .po .dots i.own { animation: pi-pop .3s ease var(--in) both, pi-own .5s cubic-bezier(.2,.8,.2,1.5) var(--at) forwards; }
  @keyframes pi-own { 50% { scale: 1.3; } to { background: var(--fg); } }
  .po .ucount { text-align: center; } .po .ucount .cnt::after { content: counter(n) '%'; }

  /* Summary: the faces are dealt, each winner is under a foil that gets scratched off, like a lottery ticket */
  .card.pz > div { position: relative; }
  .foil { position: absolute; inset: -5px -6px; width: calc(100% + 12px); height: calc(100% + 10px); border-radius: 8px; overflow: hidden; }
  .foil path { stroke-dasharray: 1; stroke-dashoffset: 1; }
  .slide.on .foil path { animation: pi-draw .75s cubic-bezier(.4,0,.6,1) var(--at) forwards; }
  .slide.on .foil { animation: pi-gone .3s ease calc(var(--at) + .7s) forwards; }
  @keyframes pi-gone { to { opacity: 0; visibility: hidden; } }
  /* Biases: the faces float up from the bottom, the last one first, and a heart flashes behind the first */
  .pb .fw { position: relative; width: 100%; isolation: isolate; } .pb ~ .worst { position: relative; z-index: 1; } /* bubbles rise from under the maknae card */
  .slide.on .pb > div { animation: pi-float 1.2s cubic-bezier(.2,.8,.2,1) var(--at) both; }
  @keyframes pi-float { from { opacity: 0; translate: 0 28cqh; scale: .6; } 50% { opacity: 1; } }
  .pb .hb { position: absolute; z-index: -1; inset: -30%; display: grid; place-items: center; color: #FF5CA8; font: 900 calc(var(--hs) * 1px) / 1 sans-serif; font-style: normal; opacity: 0; pointer-events: none; }
  .slide.on .pb .hb { animation: pi-heart 1.4s ease-out var(--hat) both; }
  @keyframes pi-heart { 0% { opacity: 0; scale: .3; } 25% { opacity: .95; } 100% { opacity: 0; scale: 1.6; } }
  /* The first slide: rows of artist names run across behind the numbers */
  .p0.mq { position: absolute; z-index: -1; inset: -20% -40%; rotate: -12deg; pointer-events: none; display: flex; flex-direction: column; justify-content: center; gap: 6px; opacity: .3; }
  .p0.mq > div { white-space: nowrap; font: 900 46px/1.05 Unbounded, sans-serif; letter-spacing: -.02em; color: transparent; -webkit-text-stroke: 1.5px var(--fg); }
  .p0.mq > div:nth-child(3n+2) { color: var(--fg); -webkit-text-stroke: 0; opacity: .5; }
  .p0.mq span { display: inline-block; }
  .slide.on .p0.mq > div { animation: pi-run var(--len) linear infinite; } .slide.on .p0.mq > div:nth-child(even) { animation-direction: reverse; }
  @keyframes pi-run { to { translate: -50% 0; } }
  .slide.on .stats.p1 > * { animation: rise .6s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(240ms + var(--si) * 140ms); } /* the tiles come one by one */
  .slide.on .fan.pz > * { animation: pi-deal .6s cubic-bezier(.2,.8,.2,1) both; }
  .slide.on .fan.pz > :nth-child(2) { animation-delay: .1s; } .slide.on .fan.pz > :nth-child(3) { animation-delay: .2s; } .slide.on .fan.pz > :nth-child(4) { animation-delay: .3s; }
  @keyframes pi-deal { from { opacity: 0; translate: 0 140%; } }

  `);

  // --- music, called from the music loop in wrapped.js ---
  const albums = (items, view) => { // grid -> losers fade from the bottom of the ranking -> the winner grows -> the usual slide
    const n = items.length, rows = Math.ceil(n / 5), deal = mix(items), win = 4100, ms = 5600;
    const cells = deal.map((t, j) => { const r = items.indexOf(t), c = el('div', 'c', cover(t));
      const vars = { '--in': 250 + j * 35 + 'ms' };
      if (r === 0) Object.assign(vars, { '--at': win + 'ms', '--tx': `calc(${2 - j % 5} * (100% + 6px))`, '--ty': `calc(${(rows - 1) / 2 - Math.floor(j / 5)} * (100% + 6px))` }), c.classList.add('win');
      else if (r < 3) Object.assign(vars, { '--at': (r === 2 ? 3000 : 3500) + 'ms' }), c.classList.add('near');
      else vars['--at'] = Math.round(1500 + (n - 1 - r) / Math.max(1, n - 4) * 1300) + 'ms';
      return set(c, vars); });
    return { kids: [intro('pa', ms, cap(`${n} альбомов из анкет`, 300, false, win - 300), set(el('div', 'g', ...cells), { '--cols': 5 }), cap('и альбом года…', win, true)), ...view(items)], intro: ms };
  };
  const wall = (items, view) => { // a wall of covers behind, the places come from the last one up, the winner drops in last
    const kids = view(items), ol = kids.find(k => k.classList.contains('rows')), n = ol.children.length;
    [...ol.children].forEach((li, k) => set(li, { '--rv': n - 1 - k }));
    const hero = 300 + n * 420 + 400; kids[0].style.setProperty('--hero', hero + 'ms');
    const all = mix(items), w = el('div', 'w', ...[...all, ...all, ...all].map(t => el('div', '', cover(t))));
    const box = el('div', 'pc', ...kids); box.style.display = 'contents';
    return { kids: [el('div', 'pm', w), box], extra: hero - 400 };
  };
  const mvs = (items, view, data) => { // a fast feed with motion blur that stops on the winner
    const sq = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, ''), face = new Map(); // sq is catalog.squash, so a typed 'ive' finds IVE
    for (const a of data?.artists || []) if (a.img) [sq(a.name), a.key].forEach(k => face.set(k, a.img));
    const avatar = t => { const img = face.get(sq((t.sub || '').split(',')[0])); return img ? pic(img, '') : (t.sub || t.name)[0]; }; // the first artist of a collab
    const deal = mix(items.slice(1)); deal.splice(deal.length - 2, 0, items[0]);
    const w = deal.length - 3, len = 4300, stop = len + 300, ms = stop + 1500;
    const feed = set(el('div', 'feed', ...deal.map((t, k) => el('div', 'v' + (k === w ? ' win' : ''), el('div', 't', cover(t)),
      el('div', 'm', el('div', 'a', avatar(t)), el('div', '', el('b', '', t.name), el('span', '', t.sub)))))), { '--w': w, '--len': len + 'ms' });
    return { kids: [set(intro('pf', ms, feed), { '--stop': stop + 'ms' }), ...view(items)], intro: ms };
  };
  const titles = (items, view) => { // the record leaves its sleeve, lands on the player, the arm drops
    const t = items[0], ms = 4700;
    const deck = el('div', 'deck', el('div', 'disc', cover(t)), el('div', 'sleeve', cover(t)), el('div', 'arm'), el('div', 'base'));
    return { kids: [full('pv', ms, cap('достаём пластинку…', 200, false, 2400), deck, cap(`${t.name} · ${t.sub}`, 3000, true)), ...view(items)], intro: ms };
  };

  // --- the other slides, changed after build() ---
  const find = (slides, text) => slides.find(s => s[0]?.textContent === text || s[1]?.textContent === text);
  const after = (slides, { w, nom, clear, gen, wins }) => {
    const put = (s, overlay, ms) => { if (!s) return; s.splice(2, 0, overlay); s.intro = ms; };

    // Artist of the year: a bar race through the nominations, from the smallest to the biggest. Each nomination adds its share of the artist's points.
    // Releases hold most of the points, so they go last and the leaders swap on the way. Small nominations go in bunches,
    // so there are about 8 calm steps: the bars move, then hold. 15 artists race for the 8 visible places.
    const sA = find(slides, 'Артист года');
    if (sA) {
      const pool = w.artists.slice(0, 15), VIS = 8, votesIn = t => pool.reduce((x, a) => x + (a.cats.find(c => c[0] === t)?.[1] || 0), 0);
      const sorted = [...new Set(w.nominations.map(n => n.title))].filter(votesIn).sort((a, b) => votesIn(a) - votesIn(b));
      const mass = sorted.reduce((x, t) => x + votesIn(t), 0), steps = [[]]; let acc = 0;
      for (const t of sorted) { steps.at(-1).push(t); acc += votesIn(t); if (acc >= mass * steps.length / 10 && steps.length < 10) steps.push([]); } // about equal votes per step
      if (!steps.at(-1).length) steps.pop();
      const share = (a, ts) => { const all = a.cats.reduce((x, [, v]) => x + v, 0) || 1; return ts.reduce((x, t) => x + (a.cats.find(c => c[0] === t)?.[1] || 0), 0) * a.points / all; };
      const cum = pool.map(a => { let s = 0; return steps.map(ts => (s += share(a, ts))); });
      const ST = 900, MOVE = .6, T0 = 300, total = T0 + steps.length * ST + 300;
      const place = k => { const o = pool.map((_, i) => i).sort((a, b) => cum[b][k] - cum[a][k] || a - b); return i => Math.min(o.indexOf(i), VIS); }; // everyone past the 8th waits in the 9th slot, under the edge
      const rows = pool.map((a, i) => {
        const fr = [`0% { translate: 0 calc(${place(0)(i)} * 100cqh / ${VIS}); }`], fb = ['0% { scale: 0 1; }'], fn = ['0% { --n: 0; }'];
        steps.forEach((_, k) => { const moved = pctAt(T0 + (k + MOVE) * ST, total), held = pctAt(T0 + (k + 1) * ST, total), max = Math.max(...pool.map((_, x) => cum[x][k])) || 1;
          const y = `translate: 0 calc(${place(k)(i)} * 100cqh / ${VIS});`, b = `scale: ${(cum[i][k] / max).toFixed(3)} 1;`, n = `--n: ${Math.round(cum[i][k])};`;
          fr.push(`${moved}, ${held} { ${y} }`); fb.push(`${moved}, ${held} { ${b} }`); fn.push(`${moved}, ${held} { ${n} }`); }); // move, then hold still until the next step
        fr.push(`100% { translate: 0 calc(${Math.min(i, VIS)} * 100cqh / ${VIS}); }`); fb.push(`100% { scale: ${(a.points / pool[0].points).toFixed(3)} 1; }`); fn.push(`100% { --n: ${a.points}; }`);
        const n = set(el('b', 'cnt'), { '--anim': keys(fn.join(' ')), '--len': total + 'ms', '--tf': 'ease-out' });
        return set(el('div', 'rr', th(a.img), el('div', '', el('strong', '', a.name), el('i', 'rb', set(el('i'), { '--anim': keys(fb.join(' ')), '--len': total + 'ms' }))), n),
          { '--anim': keys(fr.join(' ')), '--len': total + 'ms' }); });
      const name = ts => ts.length === 1 ? one(ts[0]) : `${one(ts[0])} и ещё ${ts.length - 1}`;
      const lab = el('div', 'rlab', ...steps.map((ts, k) => cap(name(ts), T0 + k * ST, false, ST)), cap('итог по баллам', T0 + steps.length * ST, true));
      sA.splice(2, Infinity, lab, el('div', 'race', ...rows)); sA.extra = total - 2000;
    }

    // Unites everyone: every nick, the ones who named the artist light up and the counter follows
    const sU = find(slides, 'Объединяет всех');
    if (sU) {
      const a = w.artists[0], nicks = Object.keys(w.people), on = a.voters.filter(v => nicks.includes(v)), STEP = 260, t0 = 700, end = t0 + on.length * STEP, ms = end + 1600;
      const chips = mixBy(nicks, x => x).map((n, j) => set(el('span', on.includes(n) ? 'nk on' : 'nk', n), { '--in': 150 + j * 40 + 'ms', '--at': t0 + on.indexOf(n) * STEP + 'ms' }));
      put(sU, full('pu', ms, cap('кого назвали больше всех?', 200, false, end - 200), el('div', 'nks', ...chips),
        el('div', 'ucount', cnt(`from { --n: 0; } to { --n: ${on.length}; }`, t0, on.length * STEP, `steps(${on.length}, jump-start)`), `из ${w.forms} анкет`), cap(`назвали ${a.name}`, end, true)), ms);
    }

    // Idol of the year
    const sI = find(slides, 'Айдолка года');
    if (sI) { // a spotlight wanders over nine faces, slower and slower, and stops on the winner
      const nine = mixBy(w.idols.slice(0, 9), t => t.name), win = nine.indexOf(w.idols[0]), xy = j => [j % 3, Math.floor(j / 3)].map(c => `${((c + .5) / 3 * 100 - 50).toFixed(2)}cqw`); // a face centre from the square's centre
      const path = [4]; for (let k = 0; k < 9; k++) { let j = Math.abs(hash('s' + k)) % 9; if (j === path.at(-1)) j = (j + 4) % 9; path.push(j); } path.push(win);
      const at = [400]; for (let k = 1; k < path.length; k++) at.push(at.at(-1) + 220 * 1.12 ** k);
      const stop = at.at(-1), total = stop + 200, lit = stop + 1000, ms = lit + 350;
      const frames = path.map((j, k) => `${pctAt(at[k], total)} { translate: ${xy(j).join(' ')}; animation-timing-function: ease-in-out; }`).join(' ') + ` 0% { translate: 0 0; } 100% { translate: ${xy(win).join(' ')}; }`;
      const sq = el('div', 'sq', ...nine.map((t, j) => set(el('div', j === win ? 'f win' : 'f', pic(t.img, t.name)), { '--o': `${j % 3 * 50}% ${Math.floor(j / 3) * 50}%` })), set(el('div', 'spot'), { '--anim': keys(frames), '--len': total + 'ms' }));
      put(sI, set(full('pl', ms, cap('кто же…', 200, false, stop), sq, cap(`${w.idols[0].name} · ${w.idols[0].group || ''}`, stop + 200, true)), { '--stop': stop + 'ms', '--lit': lit + 'ms' }), ms);
    }

    // Generations: the score ticks nomination by nomination, the rope follows, then settles on the points
    const sG = find(slides, 'Битва поколений'), g = Object.fromEntries(w.generations.map(x => [x.gen, x]));
    if (sG && g[5] && g[4]) {
      const seq = Object.values(nom).filter(n => clear(n) && [4, 5].includes(gen(n.top[0])));
      const ST = 280, t0 = 600, end = t0 + seq.length * ST, total = end + 700, ms = total + 1300, p = pct(g[5].points, g[5].points + g[4].points);
      let a = 0, b = 0; const fa = ['0% { --n: 0; }'], fb = ['0% { --n: 0; }'], fq = ['0% { --q: 50; }', `${pctAt(t0, total)} { --q: 50; }`], ticks = [];
      seq.forEach((n, k) => { const five = gen(n.top[0]) === 5; five ? a++ : b++; const at = t0 + (k + 1) * ST, pc = pctAt(at, total);
        fa.push(`${pc} { --n: ${a}; }`); fb.push(`${pc} { --n: ${b}; }`); fq.push(`${pc} { --q: ${(50 + (a - b) / (a + b) * 35).toFixed(1)}; animation-timing-function: cubic-bezier(.3,1.6,.5,1); }`); });
      ticks.push(cap(`победы в ${seq.length} ${plural(seq.length, 'номинации', 'номинациях', 'номинациях')}`, t0, false, end - t0 + 300)); // one caption: a name per 280 ms cannot be read
      fq.push(`${pctAt(end, total)} { --q: ${(50 + (a - b) / (a + b) * 35).toFixed(1)}; }`, `100% { --q: ${p}; }`);
      fa.push(`100% { --n: ${a}; }`); fb.push(`100% { --n: ${b}; }`);
      const sc = (fr) => cnt(fr.join(' '), 0, total, 'steps(1, end)'); // whole jumps, no counting between
      put(sG, full('pg', ms, el('div', 'sides', el('span', '', '5th gen'), el('span', '', '4th gen')),
        el('div', 'score', sc(fa), el('span', '', ':'), sc(fb)), set(el('div', 'rope', el('i'), el('i')), { '--anim': keys(fq.join(' ')), '--len': total + 'ms' }), el('div', 'tick', ...ticks, cap(`а по баллам ${p}% на ${100 - p}%`, end + 100, true))), ms);
      const k = sG.findIndex(x => x?.classList?.contains('score-line')); if (k >= 0) sG.splice(k, 1); // the intro has shown the score
    }

    // Matches
    const sM = find(slides, 'Мэтчи года'), used = new Set(), couples = [];
    for (const m of w.matches) if (!used.has(m.pair[0]) && !used.has(m.pair[1]) && couples.length < 5) { couples.push(m); used.add(m.pair[0]); used.add(m.pair[1]); }
    if (sM && couples.length) { // everyone on a circle, a faint thread for every pair, then each top couple lights up in its own colour
      // Couples go two at a time as a1 a2 b1 b2, so each thread skips one nick and is never hidden between two neighbours
      const all = Object.keys(w.people), single = all.filter(n => !couples.some(m => m.pair.includes(n))), nicks = [];
      for (let k = 0; k < couples.length; k += 2) { const g = couples.slice(k, k + 2);
        nicks.push(...(g.length === 2 ? [g[0].pair[0], g[1].pair[0], g[0].pair[1], g[1].pair[1]] : [g[0].pair[0], ...single.splice(0, 1), g[0].pair[1]]), ...single.splice(0, 1)); }
      nicks.push(...single);
      // Threads bend to the centre, so the score sits on its thread and away from the nicks
      const bend = (a, b) => { const c = [50 + ((a[0] + b[0]) / 2 - 50) * .3, 50 + ((a[1] + b[1]) / 2 - 50) * .3];
        return { d: `M${a[0]} ${a[1]} Q${c[0]} ${c[1]} ${b[0]} ${b[1]}`, mid: [(a[0] + b[0]) / 4 + c[0] / 2, (a[1] + b[1]) / 4 + c[1] / 2] }; };
      const N = nicks.length, pos = nicks.map((_, k) => { const t = k / N * 2 * Math.PI - Math.PI / 2; return [50 + 44 * Math.cos(t), 50 + 42 * Math.sin(t)]; });
      const ix = Object.fromEntries(nicks.map((n, k) => [n, k])), max = Math.max(...w.matches.map(m => m.score)) || 1, links = w.matches.filter(m => m.pair.every(p => p in ix)).sort((a, b) => a.score - b.score);
      const DRAW = 2400, HOT = 600 + DRAW + 400, STEP = 900, ms = HOT + couples.length * STEP + 400;
      const COL = ['#FFE14D', '#7CF5C8', '#8EC5FF', '#FFB36B', '#FFFFFF'];
      const s = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }), bg = svg('g', { class: 'bg' }); s.append(bg); set(bg, { '--at': HOT + 'ms' });
      links.forEach((m, k) => { const [a, b] = m.pair.map(p => pos[ix[p]]); // every link is drawn, the weakest first, so the brightest come last
        bg.append(set(svg('path', { d: bend(a, b).d, pathLength: 1, 'stroke-width': .15 + m.score / max * .45, 'stroke-opacity': .1 + (m.score / max) ** 2 * .6 }), { '--at': 600 + Math.round(k / links.length * DRAW) + 'ms' })); });
      const col = {}, at = {}; couples.forEach((m, k) => m.pair.forEach(p => { col[p] = COL[k]; at[p] = HOT + k * STEP; }));
      couples.forEach((m, k) => { const [a, b] = m.pair.map(p => pos[ix[p]]);
        s.append(set(svg('path', { class: 'hot', d: bend(a, b).d, pathLength: 1 }), { '--at': HOT + k * STEP + 'ms', '--c': COL[k] })); });
      // A nick is as wide as the gap to its neighbours on the same height, so two chips never cover each other
      const room = k => Math.min(30, ...[-1, 1].map(d => pos[(k + d + N) % N]).filter(q => Math.abs(q[1] - pos[k][1]) < 6).map(q => Math.abs(q[0] - pos[k][0]) - 1));
      const whos = nicks.map((n, k) => set(el('span', col[n] ? 'who hot' : 'who', n), { left: pos[k][0] + '%', top: pos[k][1] + '%', 'max-width': room(k) + '%', '--in': 200 + k * 40 + 'ms', '--at': at[n] + 'ms', '--c': col[n] || '' }));
      const scs = couples.map((m, k) => { const [a, b] = m.pair.map(p => pos[ix[p]]); const [x, y] = bend(a, b).mid; return set(el('span', 'sc', String(m.shared)), { left: x + '%', top: y + '%', '--at': HOT + k * STEP + 350 + 'ms', '--c': COL[k] }); });
      const shared = m => `${m.shared} ${plural(m.shared, 'общий артист', 'общих артиста', 'общих артистов')}`;
      const caps = couples.map((m, k) => cap(`${k + 1}. ${m.pair[0]} ♥ ${m.pair[1]} · ${shared(m)}`, HOT + k * STEP, false, STEP));
      const legend = el('ol', 'leg', ...couples.map((m, k) => set(el('li', '', el('i'), el('span', '', `${m.pair[0]} ♥ ${m.pair[1]}`), el('b', '', shared(m).replace(/ артист\S*/, ''), el('small', '', ` · ${m.score}%`))), { '--c': COL[k], '--at': HOT + k * STEP + 350 + 'ms' })));
      const box = el('div', 'pi full pn stay', el('p', 'kicker', 'Мэтчи года'), cap(`${links.length} связей, чем ярче нить, тем ближе вкусы`, 200, false, HOT - 200), el('div', 'sq', s, ...whos, ...scs), legend, ...caps, cap('Топ парочки', ms - 300, true));
      sM.splice(0, Infinity, box); sM.extra = Math.max(0, ms - 3000); // the animation is the whole slide and its last frame stays
    }

    // Rings: a slot reel spins in each ring and stops on the winner, ring by ring
    const pair = l => l.length > 1 ? el('div', 'f two', ...l.map(t => pic(t.img, t.name))) : el('div', 'f', pic(l[0].img, l[0].name));
    for (const s of slides.filter(s => s.some(k => k?.classList?.contains('rings')))) {
      const box = s.find(k => k?.classList?.contains('rings')); box.classList.add('ps'); let last = 0;
      [...box.children].forEach((d, j) => { const n = Object.values(nom).find(n => one(n.title) === d.querySelector('small')?.textContent); if (!n) return;
        const l = wins(n) || [n.top[0]]; let pool = mixBy(n.top.slice(l.length), t => t.name).slice(0, 6); if (!pool.length) pool = l;
        const faces = [...pool, ...pool, ...pool].slice(0, 10).map(t => pair([t])).concat(pair(l)), at = 300 + j * 280, len = 1500 + j * 260; last = Math.max(last, at + len);
        d.querySelector('.ring').append(el('div', 'reel', set(el('div', '', ...faces), { '--k': faces.length, '--at': at + 'ms', '--len': len + 'ms' })));
        set(d, { '--stop': at + len + 'ms' }); });
      s.extra = last;
    }

    // Own taste: every answer of the most unique person as a dot, the shared ones go out
    const sO = find(slides, 'Свой вкус');
    if (sO) {
      const t1 = Object.entries(w.people).filter(([, x]) => x.answers >= 10).map(([nick, x]) => ({ nick, all: x.answers, own: x.own.length, p: pct(x.own.length, x.answers) })).sort((a, b) => b.p - a.p)[0];
      const own = new Set(mixBy([...Array(t1.all).keys()], k => 'o' + k).slice(0, t1.own)), order = mixBy([...Array(t1.all).keys()], k => 'd' + k), END = 2900, ms = END + 2600;
      const dots = [...Array(t1.all).keys()].map(k => set(el('i', own.has(k) ? 'own' : ''), { '--in': 200 + k * 12 + 'ms', '--at': (own.has(k) ? END : 1100 + order.indexOf(k) / t1.all * 1600) + 'ms' }));
      put(sO, full('po', ms, cap(`${t1.all} ${plural(t1.all, 'ответ', 'ответа', 'ответов')} одного человека…`, 200, false, END - 300), el('div', 'dots', ...dots),
        el('div', 'ucount', cnt(`from { --n: 0; } to { --n: ${t1.p}; }`, END, 900, 'cubic-bezier(.2,.7,.2,1)'), `${t1.own} своих, у других таких нет`), cap(`это ${t1.nick}`, END + 1000, true)), ms);
    }

    // Summary: dealt faces, then each winner is scratched off a foil, one by one
    const sZ = find(slides, 'Итог года');
    for (const k of sZ || []) if (k?.classList?.contains('card') || k?.classList?.contains('fan')) k.classList.add('pz');
    const card = sZ?.find(k => k?.classList?.contains('card'));
    if (card) [...card.children].forEach((d, j) => { const id = 'foil' + j, at = 900 + j * 380 + 'ms';
      // a zigzag of a wide stroke, drawn by its dash, cuts the foil away
      const m = svg('mask', { id }); m.append(svg('rect', { width: 100, height: 100, fill: '#fff' }), svg('path', { d: 'M-8 6 L108 16 L-8 30 L108 42 L-8 56 L108 68 L-8 82 L108 94 L-8 106', pathLength: 1, fill: 'none', stroke: '#000', 'stroke-width': 22, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      const g = svg('linearGradient', { id: id + 'g', x1: 0, y1: 0, x2: 1, y2: 1 }); [['0', '#D9DDE3'], ['.45', '#F7F8FA'], ['.55', '#B9BFC9'], ['1', '#E6E9EE']].forEach(([o, c]) => g.append(svg('stop', { offset: o, 'stop-color': c })));
      const f = svg('svg', { class: 'foil', viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }), defs = svg('defs', {}); defs.append(m, g);
      f.append(defs, svg('rect', { width: 100, height: 100, fill: `url(#${id}g)`, mask: `url(#${id})` })); set(f, { '--at': at }); set(d, { '--at': at }); d.append(f); });

    // Biases: the faces float up, the last place first, then a heart behind the first
    const sB = find(slides, 'Мои девочки'), box = sB?.find(k => k?.classList?.contains('bubbles'));
    if (box) { const kids = [...box.children], n = kids.length; box.classList.add('pb');
      kids.forEach((d, j) => { const face = d.querySelector('.face'), fw = el('div', 'fw'); face.replaceWith(fw); fw.append(face); // fw holds the heart behind the face
        set(d, { '--at': 300 + (n - 1 - j) * 320 + 'ms' }); });
      kids[0].querySelector('.fw').prepend(set(el('i', 'hb', '♥'), { '--hat': 300 + (n - 1) * 320 + 700 + 'ms', '--hs': 180 }));
      sB.extra = 1500; }

    // The first slide: rows of artist names run behind the numbers, the tiles rise one by one
    const s0 = find(slides, 'kpopmaxxing wrapped');
    if (s0) { const names = w.artists.slice(0, 40).map(a => a.name);
      const rowsEl = el('div', 'p0 mq', ...[0, 1, 2, 3, 4, 5, 6].map(k => { const line = mixBy(names, x => x + k).join(' · ') + ' · ';
        return set(el('div', '', el('span', '', line), el('span', '', line)), { '--len': 60 + k * 7 + 's' }); }));
      rowsEl.setAttribute('aria-hidden', 'true'); s0.unshift(rowsEl); const st = s0.find(k => k?.classList?.contains('stats')); st?.classList.add('p1'); [...st?.children || []].forEach((c, k) => c.style.setProperty('--si', k + 1)); }
  };
  const th = (src, name) => { const p = pic(src, name); p.classList.add('th'); return p; };

  window.REVEALS = { albums, mvs, titles, tracks: wall, after };
})();
