// Spotify-style "now playing" bar with KiiiKiii tracks (assets/audio/, kept out of git) on every page.
// It lives in web/shell.html, which stays loaded while pages change in its frame, so the music never stops.
// Browsers that get pages without the shell fall back to sessionStorage, which keeps the state for the next page.
(() => {
  if (window.top !== window) return; // Inside the shell's frame the shell already has the player, so skip it here.
  const TRACKS = [
    { title: 'Ever2Late', src: '/audio/ever2late.mp3' },
    { title: 'Hey Hi', src: '/audio/hey-hi.mp3' },
    { title: 'Sweet Sour', src: '/audio/sweet-sour.mp3' },
    { title: 'Candy Pink', src: '/audio/candy-pink.mp3' },
    { title: 'Blue Hour', src: '/audio/blue-hour.mp3' },
    { title: 'Delulu', src: '/audio/delulu.mp3' },
  ];
  const ARTIST = 'KiiiKiii';
  // What the buttons say. Each press picks one line at random.
  const SAY = {
    shufOn: ['Биаска сменилась. Опять', 'Перемешано. Твоя биаска всё равно на первом месте', 'Новая биаска каждые три минуты', 'Перемешано, как фотокарточки в альбоме', 'Рандом-плей дэнс, угадай, что дальше',
      'Мелон не поймёт, что мы стримим', 'Перемешали, чтобы чарт не заподозрил накрутку'],
    shufOff: ['Слушаем как задумал продюсер', 'Обратно по порядку, как на шоукейсе', 'Снова верны одной биаске', 'Порядок как в гайде по стримингу'],
    repAll: ['Стрим засчитан. Наверное', 'Стримим на первое место в чарте', 'Мелон сказал, это не накрутка', 'Ставим на повтор до победы на музшоу',
      'Ещё один стрим, и первый вин наш', 'Стримим, пока не дадут перфект олл-килл', 'Ночь, наушники, повтор. Чарт обновится в час'],
    repOne: ['Повтор: биаска всё та же', 'Тот же трек, ещё +1 к стримам', 'Сотый раз, а всё как в первый', 'Цель: 100 миллионов. Осталось чуть-чуть',
      'Плейлист из одной песни, как завещала фанбаза'],
    repOff: ['Повтор выключен, биаска осталась', 'Стрим-пати окончена', 'Отпускаем трек. Ненадолго', 'Чарт подождёт',
      'Стримы посчитаны, можно спать', 'На сегодня план по стримам выполнен', 'Чарт обновится и без нас. Наверное'],
    likeOn: ['Сохранено в «Мои девочки»', 'Лайк засчитан, фандом гордится', 'В плейлист «на повтор до 2027»'],
    likeOff: ['Убрано. Сердце не обманешь', 'Минус один трек в плейлисте «Мои девочки»', 'Бывшая биаска, бывший трек'],
    volMax: ['Соседи уже стучат', 'Как с первого ряда на концерте'],
    volZero: ['Тишина. Подозрительно', 'Тихо, как на фансайне до прихода айдолок', 'Беззвучный стрим тоже стрим', 'Слушаем сердцем'],
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const css = `
  .pl { position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; display: grid; grid-template-columns: minmax(160px, 1fr) minmax(300px, 720px) minmax(160px, 1fr); align-items: center; gap: 16px;
        padding: 10px 16px; background: #050307; border-top: 1px solid #241D2E; color: #F4EFFA; font: 0.8125rem/1.3 Manrope, sans-serif; }
  .pl button { all: unset; cursor: pointer; display: grid; place-items: center; color: #B7ADC7; border-radius: 99px; }
  .pl button:not(.pl-play) { --p: 6px; padding: var(--p); margin: calc(var(--p) * -1); } /* a bigger tap area that moves neither the gap nor --pl-h */
  .pl button:hover { color: #fff; } .pl button:focus-visible, .pl input:focus-visible { outline: 2px solid #FF5CA8; outline-offset: 2px; }
  .pl .on { color: #FF5CA8 !important; } .pl .rep { position: relative; } .pl .rep.one::after { content: '1'; position: absolute; right: calc(var(--p) - 3px); top: calc(var(--p) - 4px); font: 700 0.5625rem sans-serif; }
  .pl-now { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .pl-cover { position: relative; flex: none; width: 52px; height: 52px; border-radius: 6px; display: grid; place-items: center; font-size: 1.625rem;
              background: conic-gradient(from 210deg, #FF5CA8, #8B2FC9, #2A1430, #FF8CC4, #FF5CA8); }
  .pl-eq { position: absolute; right: 4px; bottom: 4px; display: flex; align-items: flex-end; gap: 2px; height: 12px; }
  .pl-eq i { width: 3px; height: 100%; background: #fff; border-radius: 1px; transform: scaleY(.3); transform-origin: bottom; }
  .pl.playing .pl-eq i { animation: pl-eq .8s ease-in-out infinite alternate; } .pl.playing .pl-eq i:nth-child(2) { animation-delay: -.3s; } .pl.playing .pl-eq i:nth-child(3) { animation-delay: -.6s; }
  @keyframes pl-eq { to { transform: scaleY(1); } }
  .pl-title { min-width: 0; } .pl-title b, .pl-title span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pl-title b { font-weight: 700; font-size: 0.875rem; } .pl-title span { color: #B7ADC7; }
  .pl-mid { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
  .pl-ctrl { display: flex; align-items: center; gap: 18px; }
  .pl .pl-play { width: 34px; height: 34px; background: #fff; color: #050307; } .pl .pl-play:hover { color: #050307; transform: scale(1.06); }
  .pl-bar { display: flex; align-items: center; gap: 8px; width: 100%; color: #B7ADC7; font-size: 0.6875rem; font-variant-numeric: tabular-nums; }
  .pl input[type=range] { -webkit-appearance: none; appearance: none; flex: 1; height: 16px; margin: 0; border-radius: 0; cursor: pointer;
        background: linear-gradient(#fff, #fff) 0 50% / var(--k, 0%) 4px no-repeat, linear-gradient(#3A3148, #3A3148) 0 50% / 100% 4px no-repeat; } /* 16px to click, a 4px track drawn in the middle */
  .pl input[type=range]:hover { background: linear-gradient(#FF5CA8, #FF5CA8) 0 50% / var(--k, 0%) 4px no-repeat, linear-gradient(#3A3148, #3A3148) 0 50% / 100% 4px no-repeat; }
  .pl input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 12px; border-radius: 50%; background: #fff; opacity: 0; }
  .pl input[type=range]:hover::-webkit-slider-thumb, .pl input[type=range]:focus-visible::-webkit-slider-thumb { opacity: 1; }
  .pl input[type=range]::-moz-range-thumb { width: 12px; height: 12px; border: 0; border-radius: 50%; background: #fff; }
  .pl-side { display: flex; align-items: center; justify-content: flex-end; gap: 14px; }
  .pl .pl-side .vol { flex: none; width: 100px; } /* needs .pl first, or the flex: 1 of every range above wins */
  .pl-toast { position: fixed; left: 50%; bottom: 92px; z-index: 51; transform: translateX(-50%); padding: 8px 16px; border-radius: 8px; background: #FF5CA8; color: #1A0A14;
              font: 700 0.8125rem Manrope, sans-serif; opacity: 0; transition: opacity .2s; pointer-events: none; max-width: calc(100vw - 32px); text-align: center; }
  .pl-toast.show { opacity: 1; }
  :root { --pl-h: 84px; } body { padding-bottom: var(--pl-h); }  /* pages subtract --pl-h from fixed and full-height boxes. Inside the shell it is unset. */
  @media (max-width: 720px) {
    .pl { grid-template-columns: minmax(0, 1fr) auto; gap: 10px; padding: 8px 12px 10px; }
    .pl-mid { flex-direction: row; } .pl-ctrl { gap: 14px; } .pl .shuf, .pl .rep, .pl .prev { display: none; }
    .pl-bar { position: absolute; left: 0; right: 0; top: -8px; } .pl-bar span { display: none; } .pl-bar input[type=range] { height: 16px; background-size: var(--k, 0%) 3px, 100% 3px; }
    .pl-side { display: none; } .pl-cover { width: 44px; height: 44px; font-size: 1.375rem; }
    .pl-toast { bottom: 76px; } :root { --pl-h: 72px; }
  }
  @media (min-width: 2200px) { .pl, .pl-toast { zoom: 1.25; } }
  @media (min-width: 3000px) { .pl, .pl-toast { zoom: 1.6; } }
  @media (prefers-reduced-motion: reduce) { .pl.playing .pl-eq i { animation: none; transform: scaleY(.7); } }
  @media (pointer: coarse) { .pl button:not(.pl-play) { --p: 8px; } }
  @media (hover: none) { .pl input[type=range]::-webkit-slider-thumb { opacity: 1; } } /* no hover to reveal the thumb on touch */
  @media (forced-colors: active) {
    .pl input[type=range] { appearance: auto; }
    .pl .pl-play { border: 1px solid ButtonText; }
    .pl .on { color: Highlight !important; }
  }`;
  const svg = d => `<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${d}</svg>`;
  const ICON = {
    shuffle: svg('<path d="M11 2h3v3l-1-1-3 3-1-1 3-3zM2 4h3l7 8h-1l1-1 1 1v3h-3l1-1h-1L4 6H2zM2 12h2l2-2 1 1-2.5 2.5H2z"/>'),
    prev: svg('<path d="M3 2h2v12H3zM14 2v12L6 8z"/>'),
    play: svg('<path d="M4 2l10 6-10 6z"/>'),
    pause: svg('<path d="M4 2h3v12H4zM9 2h3v12H9z"/>'),
    next: svg('<path d="M11 2h2v12h-2zM2 2v12l8-6z"/>'),
    repeat: svg('<path d="M3 5h8V3l3 3-3 3V7H5v2H3zM13 11H5v2l-3-3 3-3v2h6V7h2z"/>'),
    heart: svg('<path d="M8 14S1 9.5 1 5.5A3.5 3.5 0 0 1 8 4a3.5 3.5 0 0 1 7 1.5C15 9.5 8 14 8 14z"/>'),
    vol: svg('<path d="M1 5h3l4-3v12l-4-3H1zM10 5.5a3 3 0 0 1 0 5V9a1.5 1.5 0 0 0 0-2zM10 2a6.5 6.5 0 0 1 0 12v-1.6a5 5 0 0 0 0-8.8z"/>'),
    mute: svg('<path d="M1 5h3l4-3v12l-4-3H1zM10 5.5l1-1 1.5 1.5L14 4.5l1 1L13.5 7 15 8.5l-1 1L12.5 8 11 9.5l-1-1L11.5 7z"/>'),
  };
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  const bar = document.createElement('div'); bar.className = 'pl'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Плеер');
  bar.innerHTML = `
    <div class="pl-now"><div class="pl-cover" aria-hidden="true">💎<span class="pl-eq"><i></i><i></i><i></i></span></div>
      <div class="pl-title"><b></b><span>${ARTIST}</span></div><button class="like" type="button" aria-label="Нравится" aria-pressed="false">${ICON.heart}</button></div>
    <div class="pl-mid"><div class="pl-ctrl">
        <button class="shuf" type="button" aria-label="Перемешать" aria-pressed="false">${ICON.shuffle}</button>
        <button class="prev" type="button" aria-label="Предыдущий трек">${ICON.prev}</button>
        <button class="pl-play" type="button" aria-label="Играть">${ICON.play}</button>
        <button class="next" type="button" aria-label="Следующий трек">${ICON.next}</button>
        <button class="rep" type="button" aria-label="Повтор выключен">${ICON.repeat}</button></div>
      <div class="pl-bar"><span class="cur">0:00</span><input class="seek" type="range" min="0" max="1000" value="0" aria-label="Позиция в треке"><span class="dur">0:00</span></div></div>
    <div class="pl-side"><button class="mute" type="button" aria-label="Без звука" aria-pressed="false">${ICON.vol}</button><input class="vol" type="range" min="0" max="100" value="70" aria-label="Громкость"></div>`;
  const toast = document.createElement('div'); toast.className = 'pl-toast'; toast.setAttribute('role', 'status');
  document.body.append(bar, toast);
  const $ = c => bar.querySelector(c);
  const audio = new Audio(); audio.preload = 'none';

  // state that survives page changes in this tab
  const KEY = 'kpopmaxxing-player';
  let s = { i: 0, t: 0, playing: false, vol: 70, muted: false, shuf: false, rep: 0, liked: false }; // rep is 0 for off, 1 for the whole list, 2 for one track
  try { s = { ...s, ...JSON.parse(sessionStorage.getItem(KEY) || '{}') }; } catch {}
  if (typeof s.rep !== 'number') s.rep = s.rep ? 2 : 0; // saved by the player that only repeated one track
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...s, t: audio.currentTime || s.t })); } catch {} };

  let toastTimer = 0;
  const say = t => { toast.textContent = t; toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2200); };
  const mmss = x => isFinite(x) ? `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}` : '0:00';
  const fill = el => el.style.setProperty('--k', (el.value - el.min) / (el.max - el.min) * 100 + '%');
  const seekText = () => $('.seek').setAttribute('aria-valuetext', `${mmss(audio.currentTime)} из ${mmss(audio.duration)}`);
  const volText = () => $('.vol').setAttribute('aria-valuetext', s.muted ? 'Без звука' : s.vol + '%');
  const pressed = (cls, on) => { const b = $(cls); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); };

  function load(i, at = 0) {
    s.i = (i + TRACKS.length) % TRACKS.length; s.t = at;
    audio.src = TRACKS[s.i].src;
    if (at) audio.addEventListener('loadedmetadata', () => { audio.currentTime = Math.min(at, audio.duration || at); }, { once: true });
    $('.pl-title b').textContent = TRACKS[s.i].title; seekText();
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: TRACKS[s.i].title, artist: ARTIST, album: 'kpopmaxxing 2026' });
    keep();
  }
  const play = () => audio.play().catch(() => { s.playing = false; keep(); say('Браузер не дал включить звук сам: нажми ▶'); });
  const step = dir => {
    let i = s.i + dir;
    if (s.shuf && TRACKS.length > 1) do i = Math.floor(Math.random() * TRACKS.length); while (i === s.i);
    load(i); if (s.playing) play();
  };

  audio.onplay = () => { s.playing = true; bar.classList.add('playing'); $('.pl-play').innerHTML = ICON.pause; $('.pl-play').setAttribute('aria-label', 'Пауза'); keep(); };
  audio.onpause = () => { bar.classList.remove('playing'); $('.pl-play').innerHTML = ICON.play; $('.pl-play').setAttribute('aria-label', 'Играть'); };
  audio.onended = () => s.rep === 2 ? (audio.currentTime = 0, play()) : !s.rep && !s.shuf && s.i === TRACKS.length - 1 ? (s.playing = false, load(0)) : step(1);
  audio.onerror = () => { if (audio.src) say(`Трек «${TRACKS[s.i].title}» не загрузился`); };
  let lastKeep = 0;
  audio.ontimeupdate = () => {
    const seek = $('.seek');
    if (!seek.matches(':active')) { seek.value = audio.duration ? audio.currentTime / audio.duration * 1000 : 0; fill(seek); }
    $('.cur').textContent = mmss(audio.currentTime); $('.dur').textContent = mmss(audio.duration); seekText();
    if (Date.now() - lastKeep > 1000) { lastKeep = Date.now(); keep(); }
  };
  audio.onloadedmetadata = () => { $('.dur').textContent = mmss(audio.duration); seekText(); };
  addEventListener('pagehide', keep); // the next page picks the music up from here

  $('.pl-play').onclick = () => { if (audio.paused) { s.playing = true; play(); } else { s.playing = false; audio.pause(); keep(); } };
  $('.next').onclick = () => step(1);
  $('.prev').onclick = () => audio.currentTime > 3 ? (audio.currentTime = 0) : step(-1);
  $('.shuf').onclick = () => { s.shuf = !s.shuf; pressed('.shuf', s.shuf); say(pick(s.shuf ? SAY.shufOn : SAY.shufOff)); keep(); };
  const repeat = () => { const b = $('.rep'); b.classList.toggle('on', s.rep > 0); b.classList.toggle('one', s.rep === 2); b.setAttribute('aria-label', ['Повтор выключен', 'Повтор всего списка', 'Повтор трека'][s.rep]); };
  $('.rep').onclick = () => { s.rep = (s.rep + 1) % 3; repeat(); say(pick([SAY.repOff, SAY.repAll, SAY.repOne][s.rep])); keep(); };
  $('.like').onclick = () => { s.liked = !s.liked; pressed('.like', s.liked); say(pick(s.liked ? SAY.likeOn : SAY.likeOff)); keep(); };
  $('.seek').oninput = e => { fill(e.target); if (audio.duration) audio.currentTime = e.target.value / 1000 * audio.duration; seekText(); };
  $('.vol').oninput = e => { fill(e.target); s.vol = +e.target.value; audio.volume = s.vol / 100; if (s.muted) mute(false); volText(); keep(); };
  // a separate mute, because iOS ignores audio.volume and only honours muted
  const mute = on => { s.muted = audio.muted = on; pressed('.mute', on); $('.mute').innerHTML = on ? ICON.mute : ICON.vol; volText(); };
  $('.mute').onclick = () => { mute(!s.muted); say(pick(s.muted ? SAY.volZero : SAY.volMax)); keep(); };
  $('.vol').onchange = e => { if (+e.target.value === 100) say(pick(SAY.volMax)); else if (+e.target.value === 0) say(pick(SAY.volZero)); };
  if ('mediaSession' in navigator) { // lock screen and headphone buttons
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => { s.playing = true; play(); });
    ms.setActionHandler('pause', () => { s.playing = false; audio.pause(); keep(); });
    ms.setActionHandler('nexttrack', () => step(1));
    ms.setActionHandler('previoustrack', () => step(-1));
    try { ms.setActionHandler('seekto', d => { audio.currentTime = d.seekTime; }); } catch {}
  }

  // restore what was playing on the previous page
  $('.vol').value = s.vol; audio.volume = s.vol / 100; fill($('.vol')); mute(s.muted);
  pressed('.shuf', s.shuf); repeat(); pressed('.like', s.liked);
  load(s.i, s.t);
  if (s.playing) { audio.preload = 'auto'; play(); }
})();
