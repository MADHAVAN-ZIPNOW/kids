// scene3d.js — the stories as one faceted low-poly 3D world (the look of the 3D fox): terrain, trees, sun, clouds, flowers, sky and every animal.
// The fox, stork, parrot, flamingo and horse are real animated 3D models (art/3d/*.glb); the other animals are built here in the same faceted style.
// three.js is kept locally in vendor/three/ (works offline, also inside the Android app).
import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';

const col = (c) => new THREE.Color(c);
const mix = (a, b, t) => col(a).lerp(col(b), t);
const flat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, flatShading: true, ...o });
const G = {};
const ico = () => (G.ico ||= new THREE.IcosahedronGeometry(1, 1));         // faceted ball
const cyl = () => (G.cyl ||= new THREE.CylinderGeometry(1, 0.8, 1, 7));
const cone = () => (G.cone ||= new THREE.ConeGeometry(1, 1, 6));
const eyeBall = () => (G.eb ||= new THREE.SphereGeometry(1, 16, 12));
const MATS = {};
const mat = (c) => (MATS[c] ||= flat(c));

/** a faceted ball squashed into an ellipsoid */
function ball(parent, c, r, x, y, z, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(ico(), mat(c)); m.scale.set(r * sx, r * sy, r * sz); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }
function tube(parent, c, r, h, x, y, z, rx = 0, rz = 0) { const m = new THREE.Mesh(cyl(), mat(c)); m.scale.set(r, h, r); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; parent.add(m); return m; }
function spike(parent, c, r, h, x, y, z, rx = 0, rz = 0) { const m = new THREE.Mesh(cone(), mat(c)); m.scale.set(r, h, r); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; parent.add(m); return m; }
const basic = (c) => (MATS['b' + c] ||= new THREE.MeshBasicMaterial({ color: c }));
/** big friendly eyes (white, dark pupil, sparkle) that blink */
function eyes(parent, x, y, z, r, list) {
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(x, y, z * s); parent.add(g);
    const e = new THREE.Mesh(eyeBall(), basic('#ffffff')); e.scale.set(r, r, r * 0.9); g.add(e);
    const p = new THREE.Mesh(eyeBall(), basic('#15151f')); p.scale.setScalar(r * 0.62); p.position.set(r * 0.42, 0, r * 0.2 * s); g.add(p);
    const h = new THREE.Mesh(eyeBall(), basic('#ffffff')); h.scale.setScalar(r * 0.2); h.position.set(r * 0.62, r * 0.25, r * 0.3 * s); g.add(h);
    list.push(g);
  }
}
const blobMat = new THREE.MeshBasicMaterial({ color: '#0e2b12', transparent: true, opacity: 0.2, depthWrite: false });
function blob(parent, w, d) { const m = new THREE.Mesh(G.sh ||= new THREE.CircleGeometry(1, 20), blobMat); m.rotation.x = -Math.PI / 2; m.scale.set(w, d, 1); m.position.y = 0.012; parent.add(m); }

/* ---------------------------------------------------------------- animals built here (faceted, with eyes, ears, tails) ---------------------------------------------------------------- */
const A = {};
A.duck = () => {
  const g = new THREE.Group(), eyl = [], body = new THREE.Group(); g.add(body);
  ball(body, '#ffd23b', 0.42, 0, 0.5, 0, 1.2, 0.85, 0.95);
  const head = new THREE.Group(); head.position.set(0.36, 0.92, 0); body.add(head);
  ball(head, '#ffe04f', 0.27, 0, 0, 0); ball(head, '#ff9a1f', 0.12, 0.27, -0.04, 0, 1.7, 0.4, 1.1); eyes(head, 0.15, 0.08, 0.17, 0.07, eyl);
  const wings = [-1, 1].map((s) => { const w = new THREE.Group(); w.position.set(-0.05, 0.62, 0.36 * s); body.add(w); ball(w, '#f0b81c', 0.24, -0.08, -0.04, 0.06 * s, 1.4, 0.28, 0.7); return w; });
  spike(body, '#f0b81c', 0.13, 0.3, -0.56, 0.7, 0, 0, Math.PI / 2 + 0.4);
  const feet = [-1, 1].map((s) => ball(g, '#ff8a00', 0.12, 0.08, 0.03, 0.17 * s, 1.5, 0.25, 0.9));
  return { g, eyl, up(t, act) { body.position.y = Math.sin(t * 2.2) * 0.015; head.rotation.z = Math.sin(t * 1.3) * 0.08; head.rotation.y = Math.sin(t * 0.8) * 0.25; wings.forEach((w, i) => { w.rotation.x = act === 'fly' ? Math.sin(t * 14) * 0.9 * (i ? 1 : -1) : Math.sin(t * 3 + i) * 0.04; }); feet.forEach((f, i) => { f.position.x = 0.08 + (act === 'walk' ? Math.sin(t * 6 + i * 3) * 0.08 : 0); }); } };
};
A.crow = () => {
  const g = new THREE.Group(), eyl = [], body = new THREE.Group(); g.add(body);
  ball(body, '#23262f', 0.3, 0, 0.55, 0, 1.5, 0.82, 0.8);
  const head = new THREE.Group(); head.position.set(0.4, 0.84, 0); body.add(head);
  ball(head, '#2b2e3a', 0.2, 0, 0, 0); spike(head, '#6a6d77', 0.075, 0.34, 0.26, -0.015, 0, 0, -Math.PI / 2); eyes(head, 0.12, 0.06, 0.12, 0.055, eyl);
  const wings = [-1, 1].map((s) => { const w = new THREE.Group(); w.position.set(-0.02, 0.68, 0.22 * s); body.add(w); ball(w, '#1b1d25', 0.34, -0.15, 0, 0.18 * s, 1.5, 0.15, 0.85); return w; });
  spike(body, '#1b1d25', 0.15, 0.5, -0.55, 0.5, 0, 0, Math.PI / 2 + 0.25);
  const legs = [-1, 1].map((s) => { const l = tube(g, '#666a75', 0.016, 0.3, 0.02, 0.17, 0.09 * s); return l; });
  return { g, eyl, up(t, act) { body.position.y = Math.sin(t * 2.5) * 0.015 + (act === 'fly' ? Math.sin(t * 7) * 0.04 : 0); head.rotation.z = Math.sin(t * 1.6) * 0.1; head.rotation.y = Math.sin(t * 0.9) * 0.4; wings.forEach((w, i) => { w.rotation.x = act === 'fly' ? Math.sin(t * 13) * 1.0 * (i ? 1 : -1) : Math.sin(t * 2 + i) * 0.03; }); legs.forEach((l) => { l.visible = act !== 'fly'; }); } };
};
A.lion = () => {
  const g = new THREE.Group(), eyl = [], body = new THREE.Group(); g.add(body);
  ball(body, '#e2aa50', 0.42, -0.1, 0.66, 0, 1.45, 0.88, 0.9);
  const legs = [[0.32, 0.2], [0.32, -0.2], [-0.5, 0.2], [-0.5, -0.2]].map(([x, z]) => { const l = new THREE.Group(); l.position.set(x, 0.42, z); g.add(l); tube(l, '#e2aa50', 0.085, 0.42, 0, -0.2, 0); ball(l, '#c98a2e', 0.1, 0.02, -0.4, 0, 1.3, 0.55, 1); return l; });
  const head = new THREE.Group(); head.position.set(0.62, 0.98, 0); body.add(head);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; ball(head, i % 2 ? '#a8581e' : '#c46a22', 0.19, -0.1, Math.cos(a) * 0.38, Math.sin(a) * 0.38); }
  ball(head, '#b05f20', 0.3, -0.16, 0, 0); ball(head, '#ecb862', 0.3, 0.02, 0, 0, 1, 1, 0.95); ball(head, '#f6dba6', 0.16, 0.26, -0.1, 0, 1.2, 0.8, 1.1); ball(head, '#5a2a18', 0.055, 0.4, -0.03, 0);
  ball(head, '#d99542', 0.1, 0.02, 0.3, 0.2); ball(head, '#d99542', 0.1, 0.02, 0.3, -0.2); eyes(head, 0.2, 0.08, 0.14, 0.065, eyl);
  const tail = new THREE.Group(); tail.position.set(-0.82, 0.7, 0); body.add(tail); tube(tail, '#e2aa50', 0.03, 0.55, -0.12, 0.05, 0, 0, 1.0); ball(tail, '#a8581e', 0.11, -0.34, 0.3, 0, 1, 1.4, 1);
  return { g, eyl, up(t, act) { body.scale.y = 1 + Math.sin(t * 1.8) * 0.014; head.rotation.y = Math.sin(t * 0.7) * 0.3; tail.rotation.z = Math.sin(t * 2.2) * 0.25; legs.forEach((l, i) => { l.rotation.z = act === 'walk' ? Math.sin(t * 4 + (i % 2) * Math.PI) * 0.4 : 0; }); } };
};
A.mouse = () => {
  const g = new THREE.Group(), eyl = [], body = new THREE.Group(); g.add(body);
  ball(body, '#b9bec8', 0.3, 0, 0.3, 0, 1.4, 0.95, 0.9); ball(body, '#e3e6ec', 0.2, 0.12, 0.22, 0, 1.2, 0.8, 0.85);
  const head = new THREE.Group(); head.position.set(0.42, 0.4, 0); body.add(head);
  ball(head, '#c5cad3', 0.2, 0, 0, 0, 1.1, 1, 0.95); spike(head, '#c5cad3', 0.14, 0.32, 0.26, -0.03, 0, 0, -Math.PI / 2); ball(head, '#f58fb0', 0.05, 0.43, -0.01, 0);
  for (const s of [-1, 1]) { ball(head, '#c5cad3', 0.14, -0.05, 0.19, 0.13 * s, 1, 1, 0.3); ball(head, '#f9b3c9', 0.09, -0.045, 0.19, 0.15 * s, 1, 1, 0.3); }
  eyes(head, 0.15, 0.07, 0.11, 0.05, eyl);
  const tail = new THREE.Group(); tail.position.set(-0.4, 0.25, 0); body.add(tail); for (let i = 0; i < 6; i++) ball(tail, '#f0a9bc', 0.04 - i * 0.003, -i * 0.1, Math.sin(i * 0.9) * 0.05 + i * 0.012, Math.sin(i * 0.8) * 0.06);
  [[0.2, 0.15], [0.2, -0.15], [-0.2, 0.15], [-0.2, -0.15]].forEach(([x, z]) => ball(g, '#f3a2b8', 0.065, x, 0.05, z, 1.4, 0.5, 0.8));
  return { g, eyl, up(t) { body.scale.y = 1 + Math.sin(t * 5) * 0.03; head.rotation.y = Math.sin(t * 2.6) * 0.35; tail.rotation.y = Math.sin(t * 3) * 0.4; } };
};
A.rabbit = () => {
  const g = new THREE.Group(), eyl = [], body = new THREE.Group(); g.add(body);
  ball(body, '#f6f4f1', 0.34, -0.05, 0.4, 0, 1.15, 1, 0.95); ball(body, '#ffffff', 0.12, -0.5, 0.42, 0);
  const head = new THREE.Group(); head.position.set(0.38, 0.68, 0); body.add(head);
  ball(head, '#fbf9f6', 0.23, 0, 0, 0, 1.05, 1, 0.98); ball(head, '#f58fb0', 0.05, 0.23, -0.02, 0);
  const ears = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.set(-0.04, 0.17, 0.09 * s); head.add(e); ball(e, '#fbf9f6', 0.08, 0, 0.26, 0, 1, 3.4, 0.55); ball(e, '#f9b3c9', 0.05, 0.012, 0.27, 0.01 * s, 0.8, 2.9, 0.4); return e; });
  eyes(head, 0.14, 0.07, 0.13, 0.055, eyl);
  [[0.3, 0.14], [0.3, -0.14]].forEach(([x, z]) => ball(g, '#f6f4f1', 0.07, x, 0.07, z, 1.5, 0.7, 0.8)); [[-0.2, 0.2], [-0.2, -0.2]].forEach(([x, z]) => ball(g, '#f6f4f1', 0.13, x, 0.09, z, 1.9, 0.55, 0.7));
  return { g, eyl, up(t) { body.scale.y = 1 + Math.sin(t * 3) * 0.02; head.rotation.y = Math.sin(t * 0.9) * 0.25; ears.forEach((e, i) => { e.rotation.z = -0.15 + Math.sin(t * 1.7 + i) * 0.1; e.rotation.x = Math.sin(t * 2.1 + i * 2) * 0.12; }); } };
};
A.tortoise = () => {
  const g = new THREE.Group(), eyl = [], body = new THREE.Group(); g.add(body);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), flat('#4fae55')); shell.scale.set(0.5, 0.36, 0.42); shell.position.y = 0.17; shell.castShadow = true; body.add(shell);
  ball(body, '#2f8f3f', 0.12, 0, 0.5, 0, 1.2, 0.4, 1.2); ball(body, '#2f8f3f', 0.09, 0.25, 0.43, 0, 1, 0.4, 1); ball(body, '#2f8f3f', 0.09, -0.25, 0.43, 0, 1, 0.4, 1);
  ball(body, '#c9d27a', 0.45, 0, 0.14, 0, 1.1, 0.22, 0.92);
  const head = new THREE.Group(); head.position.set(0.55, 0.26, 0); body.add(head);
  ball(head, '#b6c66a', 0.14, 0, 0, 0, 1.15, 1, 1); eyes(head, 0.09, 0.05, 0.085, 0.04, eyl);
  const legs = [[0.28, 0.27], [0.28, -0.27], [-0.28, 0.27], [-0.28, -0.27]].map(([x, z]) => ball(g, '#b6c66a', 0.11, x, 0.08, z, 1, 1.1, 1));
  spike(body, '#b6c66a', 0.06, 0.16, -0.54, 0.16, 0, 0, Math.PI / 2 + 0.2);
  return { g, eyl, up(t, act) { head.position.x = 0.55 + Math.sin(t * 1.2) * 0.025; head.rotation.z = Math.sin(t * 0.9) * 0.1; legs.forEach((l, i) => { l.position.y = 0.08 + (act === 'walk' ? Math.max(0, Math.sin(t * 3 + (i % 2) * Math.PI)) * 0.05 : 0); }); } };
};
A.fish = () => {
  const g = new THREE.Group(), eyl = [], body = new THREE.Group(); g.add(body);
  ball(body, '#ff8a3d', 0.3, 0, 0.2, 0, 1.4, 0.9, 0.5); ball(body, '#ffd1a8', 0.2, 0.05, 0.12, 0, 1.2, 0.55, 0.5);
  const tail = new THREE.Group(); tail.position.set(-0.4, 0.2, 0); body.add(tail); spike(tail, '#ff6a1a', 0.16, 0.32, -0.1, 0, 0, 0, Math.PI / 2); spike(body, '#ff6a1a', 0.1, 0.2, 0, 0.45, 0);
  eyes(body, 0.3, 0.27, 0.18, 0.065, eyl);
  return { g, eyl, up(t) { tail.rotation.y = Math.sin(t * 8) * 0.5; body.rotation.y = Math.sin(t * 4) * 0.12; body.position.y = Math.sin(t * 2.4) * 0.05; } };
};
A.bird = A.crow;

/* ---------------------------------------------------------------- real animated 3D models: art/3d/*.glb ---------------------------------------------------------------- */
// length = how long the animal is drawn (in world units, per unit of the story picture size); yaw turns the model so it faces +x
const GLB = { fox: { file: 'art/3d/Fox.glb', len: 1.25, yaw: Math.PI / 2, anim: 'Survey' }, stork: { file: 'art/3d/Stork.glb', len: 2.6, yaw: 0, fly: true }, parrot: { file: 'art/3d/Parrot.glb', len: 1.8, yaw: 0, fly: true }, flamingo: { file: 'art/3d/Flamingo.glb', len: 2.4, yaw: 0, fly: true }, horse: { file: 'art/3d/Horse.glb', len: 1.4, yaw: 0 } };
const loadGlb = (file) => new Promise((res, rej) => new GLTFLoader().load(file, res, undefined, rej));   // loaded fresh for every page (a skinned model cannot be cloned or shared between scenes)
function glbAnimal(kind, size) {   // a placeholder group that fills with the model once it has loaded
  const spec = GLB[kind], g = new THREE.Group(), obj = { g, eyl: [], kind, mixer: null, up(t, act, dt) { if (obj.mixer) obj.mixer.update(dt); } };
  loadGlb(spec.file).then((gl) => {
    const m = gl.scene; const box = new THREE.Box3().setFromObject(m), sz = box.getSize(new THREE.Vector3()), k = spec.len / Math.max(sz.x, sz.z, sz.y * 0.6);
    m.scale.multiplyScalar(k); const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3()); m.position.set(-c.x, -b2.min.y, -c.z);
    const pivot = new THREE.Group(); pivot.rotation.y = spec.yaw; pivot.add(m); m.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.material) { o.material.flatShading = true; o.material.needsUpdate = true; } } }); g.add(pivot);
    if (gl.animations && gl.animations.length) { obj.mixer = new THREE.AnimationMixer(m); const clip = (spec.anim && gl.animations.find((a) => a.name === spec.anim)) || gl.animations[0]; obj.mixer.clipAction(clip).play(); }
  }).catch(() => {});
  return obj;
}

/* ---------------------------------------------------------------- the world: faceted trees, flowers, sun, clouds, pot, net … ---------------------------------------------------------------- */
const P = {};
P.tree = (v = 0) => { const g = new THREE.Group(); tube(g, '#8a5a2b', 0.2, 1.3, 0, 0.65, 0);
  if (v % 2) { [[0, 1.35, 1.0, 0.9], [0, 1.95, 0.78, 0.8], [0, 2.5, 0.52, 0.7]].forEach(([x, y, r, h], i) => { const m = new THREE.Mesh(cone(), mat(i % 2 ? '#2f9e57' : '#27874a')); m.scale.set(r, h, r); m.position.set(x, y, 0); m.castShadow = true; g.add(m); }); }
  else { [[0, 1.8, 0, 1.0], [0.5, 1.4, 0.1, 0.72], [-0.5, 1.45, -0.05, 0.75], [0.05, 2.4, 0.05, 0.7]].forEach(([x, y, z, r], i) => ball(g, i % 2 ? '#38b862' : '#2ea052', r, x, y, z)); }
  return { g, up(t, ph) { g.rotation.z = Math.sin(t * 1.1 + ph) * 0.015; } }; };
P.flower = () => { const g = new THREE.Group(), c = new THREE.Group(); tube(g, '#3aa04a', 0.025, 0.7, 0, 0.35, 0); c.position.y = 0.72; g.add(c); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ball(c, '#ff7eb6', 0.14, Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0, 1, 1, 0.5); } ball(c, '#ffd23f', 0.1, 0, 0, 0.04);
  return { g, up(t, ph) { g.rotation.z = Math.sin(t * 1.6 + ph) * 0.06; } }; };
P.apple = () => { const g = new THREE.Group(); ball(g, '#e53935', 0.28, 0, 0.3, 0, 1, 0.92, 1); tube(g, '#6b4423', 0.02, 0.12, 0, 0.62, 0); ball(g, '#3aa04a', 0.09, 0.08, 0.62, 0, 1.6, 0.3, 0.8); return { g, up() {} }; };
P.sun = () => { const g = new THREE.Group(), core = new THREE.Mesh(ico(), basic('#ffd23a')); core.scale.setScalar(0.5); g.add(core); const halo = new THREE.Mesh(ico(), new THREE.MeshBasicMaterial({ color: '#fff1a8', transparent: true, opacity: 0.3 })); halo.scale.setScalar(0.8); g.add(halo);
  const rays = new THREE.Group(); g.add(rays); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = new THREE.Mesh(cone(), basic('#ffb300')); r.scale.set(0.1, 0.32, 0.1); r.position.set(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0); r.rotation.z = a - Math.PI / 2; rays.add(r); }
  return { g, up(t) { rays.rotation.z = t * 0.25; halo.scale.setScalar(0.8 + Math.sin(t * 2) * 0.05); } }; };
P.cloud = () => { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, emissive: '#ffffff', emissiveIntensity: 0.4 }); [[0, 0, 0.5], [0.55, -0.05, 0.38], [-0.55, -0.05, 0.38], [0.22, 0.22, 0.36], [-0.2, 0.2, 0.34]].forEach(([x, y, r]) => { const b = new THREE.Mesh(ico(), m); b.scale.set(r, r * 0.8, r * 0.7); b.position.set(x, y, 0); g.add(b); }); return { g, up(t, ph) { g.position.x += Math.sin(t * 0.3 + ph) * 0.0015; } }; };
P.pot = () => { const g = new THREE.Group(), pts = [[0, 0], [0.3, 0.02], [0.5, 0.2], [0.55, 0.45], [0.44, 0.7], [0.3, 0.82], [0.34, 0.92], [0.3, 0.95], [0.24, 0.9]].map(([x, y]) => new THREE.Vector2(x, y)); const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 9), flat('#c2693a', { side: THREE.DoubleSide })); m.castShadow = true; g.add(m); const w = new THREE.Mesh(ico(), basic('#4aa3df')); w.scale.set(0.2, 0.02, 0.2); w.position.y = 0.55; g.add(w); return { g, up() {} }; };
P.pebbles = () => { const g = new THREE.Group(); [[0, 0.1, 0, 0.18], [0.22, 0.08, 0.08, 0.14], [-0.2, 0.07, 0.05, 0.12], [0.05, 0.07, -0.2, 0.1]].forEach(([x, y, z, r], i) => ball(g, i % 2 ? '#9aa1ad' : '#b5bbc6', r, x, y, z)); return { g, up() {} }; };
P.net = () => { const g = new THREE.Group(); for (let i = 0; i <= 8; i++) { tube(g, '#a66a2a', 0.015, 1.6, -0.8 + i * 0.2, 0.8, 0); const h = tube(g, '#a66a2a', 0.015, 1.6, 0, i * 0.2, 0); h.rotation.z = Math.PI / 2; } return { g, up(t, ph) { g.rotation.z = Math.sin(t * 1.5 + ph) * 0.02; } }; };
P.flag = () => { const g = new THREE.Group(); tube(g, '#7c4a1e', 0.03, 1.8, 0, 0.9, 0); const pg = new THREE.PlaneGeometry(0.9, 0.55, 8, 3), f = new THREE.Mesh(pg, flat('#ef4444', { side: THREE.DoubleSide })); f.position.set(0.45, 1.5, 0); g.add(f); const base = pg.attributes.position.array.slice();
  return { g, up(t) { const a = pg.attributes.position.array; for (let i = 0; i < a.length; i += 3) a[i + 2] = Math.sin(base[i] * 6 - t * 5) * 0.07 * (base[i] + 0.45); pg.attributes.position.needsUpdate = true; } }; };
P.heart = () => { const s = new THREE.Shape(); s.moveTo(0, -0.5); s.bezierCurveTo(-0.9, 0.1, -0.5, 0.8, 0, 0.35); s.bezierCurveTo(0.5, 0.8, 0.9, 0.1, 0, -0.5); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 6 }), flat('#ff5c8a')); m.scale.setScalar(0.5); const g = new THREE.Group(); g.add(m); return { g, up(t, ph) { g.scale.setScalar(1 + Math.sin(t * 4 + ph) * 0.1); } }; };
P.bubble = () => { const g = new THREE.Group(), m = new THREE.Mesh(ico(), new THREE.MeshStandardMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.5, flatShading: true, roughness: 0.2 })); m.scale.setScalar(0.25); g.add(m); return { g, up(t, ph) { g.position.y += Math.sin(t * 2 + ph) * 0.003; } }; };

/* ---------------------------------------------------------------- building a page ---------------------------------------------------------------- */
const SKY = new Set(['sun', 'cloud', 'heart', 'bubble']);
function skyTex(bg) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#' + mix(bg, '#4aa8ff', 0.6).getHexString()); gr.addColorStop(0.65, '#' + mix(bg, '#bfe6ff', 0.45).getHexString()); gr.addColorStop(1, '#' + mix(bg, '#fff3cf', 0.4).getHexString());
  x.fillStyle = gr; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function terrain(base) {   // faceted rolling ground: flat where the story happens, hills rising behind
  const geo = new THREE.PlaneGeometry(70, 46, 44, 28); geo.rotateX(-Math.PI / 2); const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3), lo = col(base).multiplyScalar(0.86), hi = mix(base, '#f0ffc9', 0.35);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), back = Math.max(0, -z - 3.5), h = back * (0.18 + 0.12 * Math.sin(x * 0.45 + z * 0.2)) + (back > 0 ? Math.sin(x * 0.9) * 0.12 * back : 0) + Math.sin(x * 0.7 + z * 0.9) * 0.06; pos.setY(i, h); const c = lo.clone().lerp(hi, Math.min(1, h / 3.5 + 0.2 + Math.sin(x * 1.3 + z) * 0.08)); colors.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })); m.receiveShadow = true; return m;
}
function build(sc) {
  const scene = new THREE.Scene(); scene.background = skyTex(sc.bg); scene.fog = new THREE.Fog('#' + mix(sc.bg, '#dff2ff', 0.6).getHexString(), 30, 70);
  scene.add(new THREE.HemisphereLight('#ffffff', '#8fcf74', 0.95));
  const sun = new THREE.DirectionalLight('#fff0d0', 2.0); sun.position.set(-7, 13, 9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const sh = sun.shadow.camera; sh.left = -14; sh.right = 14; sh.top = 10; sh.bottom = -8; sh.near = 1; sh.far = 45; sun.shadow.bias = -0.0008; scene.add(sun);
  scene.add(terrain(sc.ground || '#7ccf62'));
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const deco = []; for (let i = 0; i < 9; i++) { const t = P.tree(i); const x = (i - 4) * 4.2 + rnd() * 2, z = -6 - rnd() * 5; t.g.position.set(x, Math.max(0, (-z - 3.5) * 0.18), z); t.g.scale.setScalar(1.3 + rnd() * 1.1); scene.add(t.g); }   // a forest in the distance
  for (let i = 0; i < 14; i++) { const f = P.flower(); f.g.position.set(-12 + rnd() * 24, 0, 1.5 + rnd() * 4); f.g.scale.setScalar(0.35 + rnd() * 0.3); f.ph = rnd() * 6; scene.add(f.g); deco.push(f); }
  const upd = [], eyl = [], chars = [];
  for (const [k, x, y, w, c] of sc.items) {
    const cx = x + w / 2, bottom = y + w * 0.92, wx = (cx - 80) / 160 * 16, sz = w / 160 * 16;
    let obj = null, flying = false;
    if (GLB[k]) { obj = glbAnimal(k, sz); obj.kind = k; flying = !!GLB[k].fly; }
    else if (A[k]) { obj = A[k](); obj.kind = k; flying = (k === 'bird' || k === 'crow' || k === 'duck') && bottom < 60; }
    else if (P[k]) obj = P[k](); else continue;
    const g = obj.g;
    if (SKY.has(k)) { g.position.set(wx, 1.6 + (66 - (y + w / 2)) / 100 * 9, -4 - (k === 'sun' ? 3 : 0)); g.scale.setScalar(sz * (k === 'sun' ? 0.95 : k === 'cloud' ? 0.75 : 0.8)); }
    else if (k === 'fish') { const z = -2 + (bottom - 66) / 34 * 5, pond = new THREE.Mesh(new THREE.CircleGeometry(1, 14), new THREE.MeshStandardMaterial({ color: '#4fb0ea', flatShading: true, roughness: 0.3 })); pond.rotation.x = -Math.PI / 2; pond.scale.set(sz * 1.5, sz * 0.8, 1); pond.position.set(wx, 0.03, z); scene.add(pond); g.position.set(wx, 0.03, z); g.scale.setScalar(sz * 0.55); }
    else {
      const z = flying ? -0.5 : -2 + Math.max(0, bottom - 66) / 34 * 5, kk = GLB[k] ? sz : A[k] ? sz * (k === 'lion' ? 0.5 : 0.58) : ({ tree: 0.5, pot: 0.5, net: 0.55, flag: 0.5, flower: 0.6, apple: 0.5, pebbles: 0.6 }[k] || 0.6) * sz;
      g.position.set(wx, flying ? 1.8 + (66 - bottom) / 100 * 8 : 0, z); g.scale.setScalar(kk);
      if (!flying && !GLB[k]) blob(g, A[k] ? 0.55 : 0.5, A[k] ? 0.32 : 0.3); else if (!flying) blob(g, 0.9, 0.5);
    }
    scene.add(g); obj.ph = rnd() * 6; obj.flying = flying; upd.push(obj); if (A[k] || GLB[k]) { chars.push(obj); eyl.push(...(obj.eyl || [])); }
  }
  chars.forEach((o) => { if (GLB[o.kind]) { const oth = chars.filter((x) => x !== o); const tx = oth.length ? oth[0].g.position.x : 0; o.g.rotation.y = tx >= o.g.position.x ? 0 : Math.PI; return; }
    const oth = chars.filter((x) => x !== o); const tx = oth.length ? oth.reduce((a, b) => (Math.abs(b.g.position.x - o.g.position.x) < Math.abs(a.g.position.x - o.g.position.x) ? b : a)).g.position.x : 0; o.g.rotation.y = (tx >= o.g.position.x ? 0 : Math.PI) - 0.25 * (tx >= o.g.position.x ? 1 : -1); });
  return { scene, upd: [...upd, ...deco], eyl };
}

/** mount a story page's 3D world into a host element; returns { dispose } — throws when WebGL is not available */
export function mountScene(host, sc) {
  const cam = new THREE.PerspectiveCamera(30, 1.6, 0.1, 120); cam.position.set(0, 3.9, 19.5); cam.lookAt(0, 1.85, 0);
  const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }); r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const size = () => { const w = host.clientWidth || 600, h = host.clientHeight || w / 1.6; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  r.domElement.style.cssText = 'width:100%;height:100%;display:block'; host.append(r.domElement); size(); const ro = new ResizeObserver(size); ro.observe(host);
  const w = build(sc); let dead = false, raf = 0, last = performance.now(); const t0 = last, blinkAt = w.eyl.map(() => 1 + Math.random() * 3);
  const loop = () => {
    if (dead) return; if (!host.isConnected) { api.dispose(); return; }
    const now = performance.now(), t = (now - t0) / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now;
    w.upd.forEach((o) => { if (o.kind) o.up(t, o.flying ? 'fly' : 'idle', dt); else o.up(t, o.ph); });
    w.eyl.forEach((e, i) => { const b = t - blinkAt[i]; e.scale.y = b > 0 && b < 0.14 ? Math.max(0.1, Math.abs(b - 0.07) / 0.07) : 1; if (b > 0.14) blinkAt[i] = t + 2 + Math.random() * 3; });
    cam.position.x = Math.sin(t * 0.35) * 0.35; cam.lookAt(0, 1.85, 0);   // the camera drifts a little: a living picture
    r.render(w.scene, cam); raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const api = { dispose() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); r.dispose(); try { r.forceContextLoss(); } catch {} r.domElement.remove(); } };
  return api;
}
