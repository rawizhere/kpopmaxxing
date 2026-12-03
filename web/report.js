// Sends uncaught errors and the error messages a user sees to the server log, so a page that breaks in someone's browser does not fail silently.
// Load it before the other scripts. Each page sends at most 20 messages and each text once.
(() => {
  const page = location.pathname.replace(/\/admin\/[^/]+/, '/admin/***'), seen = new Set();
  window.clientError = msg => {
    msg = String(msg).slice(0, 1000);
    if (seen.size >= 20 || seen.has(msg)) return;
    seen.add(msg);
    try { navigator.sendBeacon('/api/client-error', JSON.stringify({ page, msg })); } catch {}
  };
  addEventListener('error', e => clientError(e.error?.stack || `${e.message} at ${e.filename}:${e.lineno}`));
  addEventListener('unhandledrejection', e => clientError('unhandled: ' + (e.reason?.stack || e.reason)));
})();
