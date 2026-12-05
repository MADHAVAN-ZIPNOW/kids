// icons.js — hand-drawn cartoon SVG icons (same look on every phone; no platform emoji)
const S = {
  // singing microphone friend
  mic: `<svg viewBox="0 0 100 100"><g class="bob"><rect x="35" y="10" width="30" height="48" rx="15" fill="#fff" stroke="#fff" stroke-width="2"/><path d="M41 24h18M41 33h18M41 42h18" stroke="#e11d48" stroke-width="4" stroke-linecap="round" opacity=".55"/></g><path d="M26 48q0 26 24 26t24-26" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M50 74v13M37 88h26" stroke="#fff" stroke-width="7" stroke-linecap="round"/></svg>`,
  speaker: `<svg viewBox="0 0 100 100"><path d="M14 38h18l24-20v64L32 62H14z" fill="#3b82f6" stroke="#1e3a8a" stroke-width="5" stroke-linejoin="round"/><circle cx="40" cy="46" r="3" fill="#fff"/><circle cx="40" cy="56" r="3" fill="#fff"/><path d="M68 36q10 14 0 28M78 26q18 24 0 48" fill="none" stroke="#ec4899" stroke-width="8" stroke-linecap="round"/></svg>`,
  tick: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#4ade80" stroke="#15803d" stroke-width="6"/><path d="M30 52l14 14 27-30" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  close: `<svg viewBox="0 0 100 100"><path d="M25 25l50 50M75 25L25 75" stroke="#7c3aed" stroke-width="14" stroke-linecap="round"/></svg>`,
  home: `<svg viewBox="0 0 100 100"><path d="M14 48L50 16l36 32" fill="none" stroke="#b91c1c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 46v38h56V46L50 22z" fill="#fde68a" stroke="#d97706" stroke-width="5" stroke-linejoin="round"/><path d="M14 48L50 14l36 34" fill="#f87171" stroke="#b91c1c" stroke-width="5" stroke-linejoin="round"/><rect x="42" y="60" width="16" height="24" rx="6" fill="#92400e"/><rect x="26" y="52" width="12" height="12" rx="3" fill="#bae6fd" stroke="#0284c7" stroke-width="3"/><rect x="62" y="52" width="12" height="12" rx="3" fill="#bae6fd" stroke="#0284c7" stroke-width="3"/></svg>`,
  star: `<svg viewBox="0 0 100 100"><path d="M50 8l12 27 29 3-22 20 7 29-26-15-26 15 7-29L9 38l29-3z" fill="#fbbf24" stroke="#d97706" stroke-width="5" stroke-linejoin="round"/><circle cx="43" cy="48" r="3" fill="#78350f"/><circle cx="57" cy="48" r="3" fill="#78350f"/><path d="M44 57q6 6 12 0" fill="none" stroke="#78350f" stroke-width="3" stroke-linecap="round"/></svg>`,
};
export function icon(name, cls = '') {
  const d = document.createElement('span');
  d.className = 'ico ' + cls; d.innerHTML = S[name] || '';
  return d;
}
