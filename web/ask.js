// Replacements for confirm() and alert() styled like the site. Each opens a modal <dialog> and returns a promise that settles on close.
// ask() resolves true only for the OK button. Esc, a click outside and Cancel resolve false. tell() is the alert.
(() => {
  const st = document.createElement('style');
  st.textContent = `
  dialog.ask { max-width: min(420px, calc(100vw - 32px)); padding: 20px; border: 1px solid var(--line, #2B2436); border-radius: 18px;
    background: var(--panel, #17121F); color: var(--text, #F4EFFA); font: 1rem/1.5 Manrope, sans-serif; }
  dialog.ask::backdrop { background: rgba(0,0,0,.7); }
  dialog.ask p { margin: 0 0 18px; white-space: pre-line; overflow-wrap: anywhere; }
  dialog.ask form { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; }
  dialog.ask button { all: unset; box-sizing: border-box; min-height: 44px; padding: 0 18px; border-radius: 12px; font-weight: 700; cursor: pointer; }
  dialog.ask button:focus-visible { outline: 2px solid var(--pink, #FF5CA8); outline-offset: 2px; }
  dialog.ask .ok { background: var(--pink, #FF5CA8); color: #1A0A14; }
  dialog.ask .no { box-shadow: inset 0 0 0 1px #3A3148; }
  @media (forced-colors: active) { dialog.ask button { border: 1px solid ButtonText; } }`;
  document.head.append(st);
})();

let askSeq = 0;
function ask(text, ok = 'Да', cancel = 'Отмена') {
  const d = document.createElement('dialog'), p = document.createElement('p'), f = document.createElement('form');
  d.className = 'ask'; d.setAttribute('closedby', 'any');
  p.id = 'ask-' + ++askSeq; p.textContent = text; d.setAttribute('aria-labelledby', p.id);
  f.method = 'dialog';
  const btn = (label, value, cls) => { const b = document.createElement('button'); b.value = value; b.className = cls; b.textContent = label; return b; };
  const okBtn = btn(ok, 'ok', 'ok');
  if (cancel) { const no = btn(cancel, '', 'no'); no.autofocus = true; f.append(no); } // Cancel gets the focus, so Enter does not confirm by accident
  else okBtn.autofocus = true;
  f.append(okBtn); d.append(p, f); document.body.append(d);
  return new Promise(resolve => {
    d.addEventListener('close', () => { resolve(d.returnValue === 'ok'); d.remove(); });
    d.showModal();
  });
}
const tell = text => (window.clientError?.('tell: ' + text), ask(text, 'Понятно', null)); // report.js sends the failure to the server log
