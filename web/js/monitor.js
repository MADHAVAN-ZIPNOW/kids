// monitor.js — error monitoring: every uncaught error / failed promise in the app is sent (small, anonymous) to the server's log, so problems on real devices are seen.
// Sent: the message, the file and line, a short stack, the screen (path only), the app version, the browser name. Never: names, books, drawings, voice or anything a child typed.
const base = () => (localStorage.getItem('hp.updurl') || '').replace(/\/$/, '') || (location.port === '5190' ? '' : 'https://happy-pages-emyq.onrender.com');
let sent = 0; const seen = new Set(); let ver = '';
fetch('version.json').then((r) => r.json()).then((v) => (ver = v.version || '')).catch(() => {});
function report(kind, msg, src, stack) {
  try {
    msg = String(msg || '').slice(0, 300); const key = kind + msg + src;
    if (sent >= 10 || seen.has(key)) return; seen.add(key); sent++;   // at most 10 different reports per visit
    const body = JSON.stringify({ kind, msg, src: String(src || '').replace(/\?.*$/, '').slice(-120), stack: String(stack || '').replace(/https?:\/\/[^/\s]+/g, '').slice(0, 700), page: location.pathname + (location.hash || '').slice(0, 40), ver, ua: navigator.userAgent.slice(0, 160), online: navigator.onLine });
    if (navigator.sendBeacon && navigator.sendBeacon(base() + '/api/log', new Blob([body], { type: 'text/plain' }))) return;
    fetch(base() + '/api/log', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  } catch {}
}
addEventListener('error', (e) => { if (e.target && e.target !== window && (e.target.src || e.target.href)) return report('resource', 'failed to load', e.target.src || e.target.href, ''); report('error', e.message, `${e.filename}:${e.lineno}:${e.colno}`, e.error && e.error.stack); }, true);
addEventListener('unhandledrejection', (e) => { const r = e.reason; report('promise', (r && r.message) || r, '', r && r.stack); });
