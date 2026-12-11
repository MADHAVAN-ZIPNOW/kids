// claudePool.js - for Happy Pages (Node 18+, no packages). Drop it next to server.js.
//
// Borrows the shared Claude account that Team Pulse rotates, so nobody is ever asked for a code or token,
// and tells Team Pulse how much Happy Pages used (Team Pulse > Claude Monitor > Apps shows the percentage).
//
// Env on the Happy Pages server:
//   POOL_APP_KEY = the "kids" key (Team-Pulse\.env, line POOL_KEY_KIDS). Never put it in www/ or the APK.
//   TEAMPULSE_URL = https://team-pulse-0ai1.onrender.com   (default)
// If Team Pulse cannot be reached, the app's own CLAUDE_CODE_OAUTH_TOKEN (if any) is used so nothing stops.
const BASE = (process.env.TEAMPULSE_URL || 'https://team-pulse-0ai1.onrender.com').replace(/\/$/, '');
const KEY = process.env.POOL_APP_KEY || '';
const TTL = 60 * 1000; // ask Team Pulse for the account in use at most once a minute

let cache = { label: '', token: '', at: 0 };

async function call(path, method = 'GET') {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000); // Render free can take a while to wake; do not hang a child's page on it
  try {
    const res = await fetch(BASE + path, { method, headers: { 'x-app-key': KEY }, signal: ctl.signal });
    if (!res.ok) throw new Error('Team Pulse answered ' + res.status);
    return res.status === 204 ? null : await res.json();
  } finally { clearTimeout(timer); }
}

/** The account to use now: { label, token }. Cached for a minute. Pass force=true right after a "usage limit". */
async function getToken(force = false) {
  if (KEY && (force || !cache.token || Date.now() - cache.at > TTL)) {
    try {
      const r = await call('/api/pool/token');
      cache = { label: r.label || '', token: r.token || '', at: Date.now() };
    } catch (e) {
      console.warn('[claudePool] Team Pulse not reachable:', e.message);
      if (!cache.token) cache = { label: '', token: process.env.CLAUDE_CODE_OAUTH_TOKEN || '', at: Date.now() - TTL + 15000 }; // retry in 15 s
    }
  }
  return { label: cache.label, token: cache.token || process.env.CLAUDE_CODE_OAUTH_TOKEN || '' };
}

/** Tell Team Pulse about ONE finished Claude call. Never throws, never waits. Numbers come from `claude -p --output-format json`
 *  (usage.input_tokens + cache_creation_input_tokens + cache_read_input_tokens, usage.output_tokens, total_cost_usd, duration_ms/1000).
 *  If you only have text, use Math.ceil(chars / 4) for each side. Without tokens the app shows 0% even though it is busy. */
function report({ ok = true, input = 0, output = 0, cost = 0, latency = 0, model = '', error = '', label } = {}) {
  if (!KEY) return;
  const body = JSON.stringify({ ok, input: Math.max(0, Math.round(input)), output: Math.max(0, Math.round(output)), cost, latency, model, error: String(error).slice(0, 280), label: label ?? cache.label });
  fetch(BASE + '/api/pool/usage', { method: 'POST', headers: { 'x-app-key': KEY, 'content-type': 'application/json' }, body }).catch(() => {});
}

/** The account answered "usage limit": ask Team Pulse to move everyone to the account with most room, then use the returned one. */
async function limitHit(label) {
  if (!KEY) return getToken();
  try {
    const r = await call('/api/pool/limit?label=' + encodeURIComponent(label || cache.label), 'POST');
    cache = { label: r.label || '', token: r.token || '', at: Date.now() };
  } catch (e) { console.warn('[claudePool] limit report failed:', e.message); }
  return getToken();
}

const isLimit = (text) => /usage limit|rate.?limit|limit reached|\b429\b|overloaded/i.test(String(text || ''));

module.exports = { getToken, report, limitHit, isLimit };

/* How to use it where server.js starts the `claude` CLI (replace the fixed CLAUDE_CODE_OAUTH_TOKEN):
 *
 *   const pool = require('./claudePool');
 *   async function askClaude(args, input) {
 *     for (let attempt = 0; attempt < 2; attempt++) {
 *       const { label, token } = await pool.getToken(attempt > 0);
 *       const t0 = Date.now();
 *       const out = await runClaude(args, input, { ...process.env, ANTHROPIC_API_KEY: '', CLAUDE_CODE_OAUTH_TOKEN: token });
 *       const j = safeJson(out.stdout) || {};
 *       const u = j.usage || {};
 *       const ok = out.code === 0 && !j.is_error;
 *       pool.report({ ok, label, input: (u.input_tokens||0)+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0),
 *                     output: u.output_tokens||0, cost: j.total_cost_usd||0, latency: (Date.now()-t0)/1000, error: ok ? '' : out.stderr || j.result });
 *       if (ok) return j;
 *       if (attempt === 0 && pool.isLimit(out.stderr + ' ' + j.result)) { await pool.limitHit(label); continue; }
 *       throw new Error('Claude failed');
 *     }
 *   }
 */
