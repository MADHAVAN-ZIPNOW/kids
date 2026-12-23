// fx.js — sounds (synthesised, no files), confetti, sparkles, celebration popup
import { icon } from './icons.js';
import { avatar, piece } from './art.js';
import { h, settings, t, PRAISE, SMALLPRAISE, OOPS, rnd, turn } from './core.js';
import { speak, speakSeq } from './voice.js';

/* ---------- sounds ---------- */
let ac;
function ctx() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch {} } if (ac && ac.state === 'suspended') ac.resume(); return ac; }
function tone(freq, t0, dur, type = 'sine', vol = 0.18) {
  const a = ctx(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, a.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(vol, a.currentTime + t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
  o.connect(g); g.connect(a.destination);
  o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05);
}
export const sfx = {
  pop() { if (settings.sound) { tone(520, 0, 0.09, 'triangle'); tone(780, 0.05, 0.1, 'triangle'); } },
  splash() { if (settings.sound) { tone(330 + Math.random() * 200, 0, 0.12, 'sine', 0.12); } },
  ding() { if (settings.sound) { tone(880, 0, 0.25, 'sine'); tone(1320, 0.08, 0.3, 'sine', 0.12); } },
  oops() { if (settings.sound) { tone(300, 0, 0.14, 'sawtooth', 0.07); tone(220, 0.12, 0.2, 'sawtooth', 0.07); } },
  tada() { if (!settings.sound) return; [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.35, 'triangle', 0.16)); tone(1568, 0.5, 0.6, 'sine', 0.12); },
};

/* ---------- confetti ---------- */
let confCanvas, confRun = false, parts = [];
export function confetti(n = 140, origin) {
  if (!confCanvas) {
    confCanvas = h('canvas', { class: 'confetti' });
    document.body.append(confCanvas);
  }
  const W = (confCanvas.width = innerWidth), H = (confCanvas.height = innerHeight);
  const cols = ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#ff6bd6', '#ff9f45', '#9b5de5'];
  const ox = origin ? origin.x : W / 2, oy = origin ? origin.y : H * 0.35;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 9;
    parts.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 5, g: 0.22 + Math.random() * 0.1, r: 4 + Math.random() * 6, c: rnd(cols), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, life: 120 + Math.random() * 60, shape: Math.random() < 0.3 ? 'c' : Math.random() < 0.5 ? 's' : 'star' });
  }
  if (!confRun) { confRun = true; requestAnimationFrame(loop); }
  function loop() {
    const g = confCanvas.getContext('2d');
    g.clearRect(0, 0, confCanvas.width, confCanvas.height);
    parts = parts.filter((p) => p.life > 0 && p.y < confCanvas.height + 30);
    for (const p of parts) {
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.rot += p.vr; p.life--;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; g.globalAlpha = Math.min(1, p.life / 40);
      if (p.shape === 'c') { g.beginPath(); g.arc(0, 0, p.r * 0.7, 0, 7); g.fill(); }
      else if (p.shape === 's') g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
      else { g.beginPath(); for (let k = 0; k < 10; k++) { const rr = k % 2 ? p.r * 0.5 : p.r * 1.3, an = (k * Math.PI) / 5; g.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); } g.closePath(); g.fill(); }
      g.restore();
    }
    if (parts.length) requestAnimationFrame(loop); else { confRun = false; g.clearRect(0, 0, confCanvas.width, confCanvas.height); }
  }
}

/* ---------- sparkle burst at a screen point ---------- */
export function sparkle(x, y) {
  const kinds = ['sparkle', 'star', 'heart', 'balloon', 'flower', 'sun'];
  for (let i = 0; i < 7; i++) {
    const k = turn('spark', kinds), s = h('span', { class: 'spark' }, k === 'sparkle' ? icon('sparkle') : piece(k));
    const a = (i / 7) * Math.PI * 2 + Math.random();
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.style.setProperty('--dx', Math.cos(a) * (40 + Math.random() * 50) + 'px');
    s.style.setProperty('--dy', Math.sin(a) * (40 + Math.random() * 50) + 'px');
    document.body.append(s);
    setTimeout(() => s.remove(), 900);
  }
}

/* ---------- floating praise chip ---------- */
export function chip(text, good = true) {
  const c = h('div', { class: 'chip ' + (good ? 'good' : 'bad') }, text);
  document.body.append(c);
  setTimeout(() => c.remove(), 1400);
}
export function smallPraise(lang) { const s = turn('small' + lang, SMALLPRAISE[lang] || SMALLPRAISE.en); sfx.ding(); chip('🎉 ' + s); return speak(s, lang); }
export function oops(lang) { const s = turn('oops' + lang, OOPS[lang] || OOPS.en); sfx.oops(); chip(s, false); return speak(s, lang); }

/* ---------- big celebration popup ---------- */
const MASCOTS = ['unicorn', 'bear', 'bunny', 'cat', 'panda', 'chick', 'elephant', 'monkey', 'dino', 'dog', 'penguin'];
export function celebrate({ lang = 'en', stars = 3, sub = '', nextLabel, onNext, onAgain, big = false, message }) {
  const msg = message || turn('praise' + lang, PRAISE[lang] || PRAISE.en);
  sfx.tada(); confetti(big ? 260 : 160);
  setTimeout(() => confetti(80, { x: innerWidth * 0.2, y: innerHeight * 0.5 }), 350);
  setTimeout(() => confetti(80, { x: innerWidth * 0.8, y: innerHeight * 0.5 }), 600);
  speakSeq([{ text: msg, lang }, ...(sub ? [{ text: sub, lang }] : [])]);
  const close = () => { ov.classList.add('out'); setTimeout(() => ov.remove(), 250); };
  const starEls = [0, 1, 2].map((i) => h('span', { class: 'bigstar' + (i < stars ? ' on' : ''), style: `animation-delay:${0.4 + i * 0.25}s` }, icon('star')));
  const ov = h('div', { class: 'overlay' },
    h('div', { class: 'popup' },
      h('div', { class: 'popup-mascot' }, big ? icon('cup') : avatar(turn('mascot', MASCOTS))),
      h('h2', {}, msg),
      sub ? h('p', {}, sub) : null,
      h('div', { class: 'bigstars' }, starEls),
      h('div', { class: 'popup-btns' },
        onAgain ? h('button', { class: 'btn alt', onclick: () => { close(); onAgain(); } }, '🔁 ' + t('again')) : null,
        onNext ? h('button', { class: 'btn go', onclick: () => { close(); onNext(); } }, (nextLabel || t('next')) + ' ▶') : h('button', { class: 'btn go', onclick: close }, t('close')),
      )));
  document.body.append(ov);
  return close;
}
