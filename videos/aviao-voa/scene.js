// Como um avião de 400 toneladas voa — guia 'Nuvi' (nuvenzinha). Mundo de fim de tarde dourado, low-poly de brinquedo,
// sets próprios (balança, céu, túnel de vento, carro, pista). Tudo é função pura do tempo t.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const NARR = await (await fetch("./narracao.json")).json();
const L = Object.fromEntries(NARR.lines.map(l => [l.id, l]));
const S = id => L[id].start;
const E = id => L[id].end;
const Wd = (id, w, n = 0) => { const ws = L[id].words.filter(x => x.w.toLowerCase().startsWith(w)); return (ws[n] || ws[0]).start; };
const DUR = NARR.duration;

// ---------- math ----------
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, b) => cl((t - a) / (b - a));
const eo = x => 1 - Math.pow(1 - x, 3);
const ei = x => x * x * x;
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = x => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const elastic = x => x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -9 * x) * Math.sin((x * 10 - .75) * 2.0944) + 1;
const lerp = (a, b, x) => a + (b - a) * x;
const pop = (t, a, d = .4) => t < a ? 0 : back(P(t, a, a + d));
const bounce = (t, a, d = .6) => t < a ? 0 : elastic(P(t, a, a + d));
const win = (t, a, b, f = .3) => t < a || t > b ? 0 : Math.min(eo(P(t, a, a + f)), 1 - ei(P(t, b - f, b)));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
function hash2(i, j) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, z) { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j; const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz); return lerp(lerp(hash2(i, j), hash2(i + 1, j), sx), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), sx), sz); }
function fbm(x, z) { let s = 0, a = .5, f = 1; for (let k = 0; k < 4; k++) { s += a * vnoise(x * f, z * f); a *= .5; f *= 2.03; } return s; }
const sstep = (a, b, x) => { const u = cl((x - a) / (b - a)); return u * u * (3 - 2 * u); };

// ---------- renderer / post ----------
const W = 1080, H = 1920;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H, .1, 3000);
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .42, .55, .88); composer.addPass(bloom);
const blurPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 }, dir: { value: new THREE.Vector2(1, 0) } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float amount;uniform vec2 dir;varying vec2 vUv;
  void main(){ if(amount<.001){gl_FragColor=texture2D(tDiffuse,vUv);return;} vec4 c=vec4(0.);float tw=0.;
    for(int i=-8;i<=8;i++){float f=float(i)/8.;float w=1.-abs(f)*.6;c+=texture2D(tDiffuse,vUv+dir*f*amount)*w;tw+=w;}
    gl_FragColor=c/tw;}`
}); composer.addPass(blurPass);
const vig = new ShaderPass(VignetteShader); vig.uniforms.offset.value = .95; vig.uniforms.darkness.value = .98; composer.addPass(vig);
composer.addPass(new OutputPass());

// ---------- sky / light ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: V(.55, .28, -.78).normalize() }, sunCol: { value: new THREE.Color('#ffcf9a') }, sunAmt: { value: 1 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vp;void main(){vp=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform vec3 top;uniform vec3 hor;uniform vec3 sunDir;uniform vec3 sunCol;uniform float sunAmt;varying vec3 vp;
  void main(){float h=clamp(vp.y*1.25,0.,1.);vec3 c=mix(hor,top,pow(h,.5));float s=max(dot(normalize(vp),sunDir),0.);
  c+=sunCol*(pow(s,700.)*6.+pow(s,24.)*.35)*sunAmt;gl_FragColor=vec4(c,1.);}`
}));
scene.add(sky);
scene.fog = new THREE.Fog(new THREE.Color('#f3cfa6'), 70, 420);
const hemi = new THREE.HemisphereLight('#d6e6ff', '#8a7350', 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd2a1', 3.0); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 220 });
sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; scene.add(sun); scene.add(sun.target);
const SUN_OFF = V(55, 48, 30);
function aimSun(p) { sun.position.copy(p).add(SUN_OFF); sun.target.position.copy(p); sun.target.updateMatrixWorld(); }
const camLight = new THREE.PointLight('#bff6ff', 0, 30, 1.6); scene.add(camLight);

// ---------- builders ----------
const matCache = {};
const M = (c, o = {}) => { const k = c + JSON.stringify(o); return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({ color: c, roughness: .82, metalness: 0, flatShading: true, ...o })); };
const SM = (c, o = {}) => M(c, { flatShading: false, roughness: .45, ...o });
function mk(geo, mat, x = 0, y = 0, z = 0, parent = scene, shadow = true) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? M(mat) : mat);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
}
const G = (parent = scene) => { const g = new THREE.Group(); parent.add(g); return g; };
const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const RBOX = (w, h, d, r = .25) => new RoundedBoxGeometry(w, h, d, 3, r);
const CYL = (rt, rb, h, s = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; }
const softDot = canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
const rayTex = canvasTex(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,250,220,.9)'); gr.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h); });




// ===================================================================================== WORLD HELPERS
const sets = {};
function set(name, x) { const g = G(); g.position.set(x, 0, 0); g.visible = false; sets[name] = g; return g; }
const O = n => sets[n].position;
const WH = '#f7f5ef', CO = '#ff6b5a', TL = '#18b3a6', NV = '#24305e', YL = '#FFD21F', SKYB = '#7cc4f0';
const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
function dynTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return { tex: tx, c, g, draw: (...a) => { draw(g, w, h, ...a); tx.needsUpdate = true; } }; }
const cloudMat = new THREE.MeshStandardMaterial({ color: '#fff7f0', roughness: .95, flatShading: true, emissive: '#ffd9c0', emissiveIntensity: .18 });
function cloud(parent, x, y, z, s, seed) {
  const r = rng(seed), g = G(parent); g.position.set(x, y, z); g.scale.setScalar(s);
  const n = 4 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) { const rr = .8 + r() * .9; const m = mk(new THREE.IcosahedronGeometry(rr, 1), cloudMat, (i - n / 2) * 1.1 + r() * .4, r() * .5 + (rr - 1) * .4, (r() - .5) * 1.2, g, false); m.receiveShadow = false; }
  return g;
}
function arrow(parent, col, k = 1.4) {
  const g = G(parent); const mat = glow(col, k);
  const shaft = mk(CYL(.22, .22, 1, 10), mat, 0, .5, 0, g, false); const head = mk(new THREE.ConeGeometry(.55, 1.1, 14), mat, 0, 1, 0, g, false);
  g.userData = { shaft, head }; return g;
}
function setArrow(a, from, dir, len, w = 1) {
  const d = dir.clone().normalize(); a.visible = len > .05; a.position.copy(from); a.quaternion.setFromUnitVectors(V(0, 1, 0), d);
  const L = Math.max(len - 1.1 * w, .01); a.userData.shaft.scale.set(w, L, w); a.userData.shaft.position.y = L / 2; a.userData.head.scale.setScalar(w); a.userData.head.position.y = L + .55 * w;
}
function xMark(parent) { const g = G(parent); const m = glow('#ff2e4d', 1.6); for (const k of [-1, 1]) { const b = mk(RBOX(3.2, .55, .3, .12), m, 0, 0, 0, g, false); b.rotation.z = k * Math.PI / 4; } return g; }

// ===================================================================================== PLANE
function makePlane() {
  const root = G(), body = G(root);
  const white = M(WH, { flatShading: false, roughness: .35, metalness: .1 }), coral = M(CO, { flatShading: false, roughness: .4 }), teal = M(TL, { flatShading: false, roughness: .4 }), grey = M('#c9ccd4', { flatShading: false, roughness: .4, metalness: .4 });
  const fus = mk(new THREE.CapsuleGeometry(1.15, 10, 8, 20), white, 0, 0, 0, body); fus.rotation.z = Math.PI / 2;
  const tailc = mk(new THREE.ConeGeometry(1.15, 3.6, 20), white, -7.3, .35, 0, body); tailc.rotation.z = Math.PI / 2; tailc.scale.set(1, 1, 1);
  const stripe = mk(new THREE.CylinderGeometry(1.17, 1.17, 9.5, 24, 1, true, Math.PI * .35, Math.PI * .3), teal, 0, 0, 0, body, false); stripe.rotation.z = Math.PI / 2; stripe.rotation.x = Math.PI;
  const winTex = canvasTex(1024, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#1d2747'; for (let i = 0; i < 30; i++) { g.beginPath(); g.roundRect(30 + i * 32, 18, 16, 26, 7); g.fill(); } });
  const wins = mk(new THREE.CylinderGeometry(1.165, 1.165, 9, 32, 1, true, -Math.PI * .5 - .35, .7), new THREE.MeshBasicMaterial({ map: winTex, transparent: true, side: THREE.DoubleSide }), -.3, 0, 0, body, false); wins.rotation.z = Math.PI / 2;
  const wins2 = wins.clone(); wins2.rotation.y = Math.PI; body.add(wins2);
  const cock = mk(new THREE.SphereGeometry(.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#1d2747', { flatShading: false, roughness: .15, metalness: .5 }), 5.75, .45, 0, body, false); cock.scale.set(1.0, .55, 1.35); cock.rotation.z = -.5;
  // wings (planform trapezoid extruded thin)
  const wingShape = new THREE.Shape(); wingShape.moveTo(1.6, 0); wingShape.lineTo(-1.8, 0); wingShape.lineTo(-3.6, 8.6); wingShape.lineTo(-2.2, 8.6); wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: .28, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 2 }); wingGeo.rotateX(Math.PI / 2);
  const wings = [], flaps = [], engines = [];
  for (const k of [-1, 1]) {
    const w = G(body); w.position.set(.4, -.45, 0); w.scale.z = k; const wm = mk(wingGeo, white, 0, 0, 0, w); wings.push(w);
    // flap along trailing edge (from z 1.3 to 5.5); trailing edge x(z) = -1.8 - (1.8/8.6) z
    const fp = G(w); fp.position.set(-2.1, .0, 3.3); fp.rotation.y = .23; const fl = mk(BOX(.9, .16, 4.2), coral, -.45, 0, 0, fp, false); flaps.push(fp);
    const eg = G(w); eg.position.set(.4, -.75, 3.2); const nac = mk(CYL(.62, .55, 2.6, 18), grey, 0, 0, 0, eg); nac.rotation.z = Math.PI / 2;
    const intake = mk(new THREE.TorusGeometry(.6, .1, 8, 20), M('#8b8f99', { flatShading: false, metalness: .6, roughness: .3 }), 1.3, 0, 0, eg, false); intake.rotation.y = Math.PI / 2;
    const fan = mk(new THREE.CircleGeometry(.55, 18), M('#2c3140', { flatShading: false }), 1.25, 0, 0, eg, false); fan.rotation.y = Math.PI / 2;
    mk(BOX(1.2, .5, .14), white, .2, .45, 0, eg, false); engines.push(eg);
  }
  // tail
  const finShape = new THREE.Shape(); finShape.moveTo(0, 0); finShape.lineTo(-2.4, 0); finShape.lineTo(-3.3, 3.2); finShape.lineTo(-2.3, 3.2); finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: .22, bevelEnabled: true, bevelThickness: .06, bevelSize: .06, bevelSegments: 1 });
  mk(finGeo, coral, -5.8, .7, -.11, body);
  const hsShape = new THREE.Shape(); hsShape.moveTo(0, 0); hsShape.lineTo(-1.6, 0); hsShape.lineTo(-2.4, 3.0); hsShape.lineTo(-1.6, 3.0); hsShape.closePath();
  const hsGeo = new THREE.ExtrudeGeometry(hsShape, { depth: .16, bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 1 }); hsGeo.rotateX(Math.PI / 2);
  for (const k of [-1, 1]) { const h = mk(hsGeo, white, -6.6, .55, 0, body); h.scale.z = k; }
  // landing gear
  const gear = G(body); const tyre = M('#24262e', { flatShading: false });
  for (const [x, z] of [[4.2, 0], [-.6, 1.4], [-.6, -1.4]]) { mk(CYL(.09, .09, 1.1, 6), grey, x, -1.4, z, gear, false); const wh = mk(CYL(.38, .38, .35, 14), tyre, x, -2.0, z, gear); wh.rotation.x = Math.PI / 2; }
  return { root, body, wings, flaps, engines, gear };
}
function poseFlaps(pl, k) { pl.flaps.forEach(f => { f.rotation.z = -k * .6; f.position.x = -2.1 - k * .45; f.position.y = -k * .12; }); }

// ===================================================================================== NUVI (guide cloud)
function makeNuvi() {
  const root = G(), body = G(root);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8, emissive: '#cfe6ff', emissiveIntensity: .35, flatShading: false });
  [[0, 0, 0, 1.25], [-1.15, -.25, 0, .9], [1.15, -.25, 0, .9], [-.55, .55, -.1, .85], [.6, .6, -.1, .8], [0, -.45, .2, .95]].forEach(([x, y, z, r]) => mk(new THREE.SphereGeometry(r, 20, 14), mat, x, y, z, body, false));
  const lids = [], pupils = [], black = SM('#14182b');
  for (const k of [-1, 1]) {
    const e = G(body); e.position.set(k * .42, .12, 1.12);
    mk(new THREE.SphereGeometry(.24, 16, 12), SM('#fff'), 0, 0, 0, e, false);
    const pu = G(e); pu.position.z = .16; pupils.push(pu); mk(new THREE.SphereGeometry(.15, 12, 10), black, 0, 0, 0, pu, false); mk(new THREE.SphereGeometry(.045, 6, 5), new THREE.MeshBasicMaterial({ color: '#fff' }), .05, .06, .13, pu, false);
    const lid = G(e); mk(new THREE.SphereGeometry(.26, 16, 8, 0, TAU, 0, Math.PI / 2), mat, 0, 0, 0, lid, false); lids.push(lid);
  }
  const mouths = { smile: mk(new THREE.TorusGeometry(.2, .05, 6, 16, Math.PI), black, 0, -.22, 1.2, body, false), o: mk(new THREE.TorusGeometry(.12, .05, 6, 14), black, 0, -.3, 1.2, body, false), grin: mk(new THREE.SphereGeometry(.24, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2), SM('#5a1d2d'), 0, -.2, 1.15, body, false) };
  mouths.smile.rotation.z = Math.PI; mouths.grin.rotation.x = -.35; mouths.grin.scale.set(1.1, .8, .6);
  const cheeks = [-1, 1].map(k => { const c = mk(new THREE.SphereGeometry(.15, 10, 8), SM('#ff8fa8', { transparent: true, opacity: .85 }), k * .8, -.12, 1.0, body, false); c.scale.set(1, .6, .4); return c; });
  const arms = [-1, 1].map(k => { const a = G(body); a.position.set(k * 1.7, -.2, .2); const hand = mk(new THREE.SphereGeometry(.32, 12, 10), mat, k * .25, 0, 0, a, false); return a; });
  root.visible = false; return { root, body, lids, pupils, mouths, cheeks, arms };
}
const nuvi = makeNuvi();
function applyNuvi(st, t) {
  const g = nuvi; g.root.visible = !!st.vis; if (!st.vis) return;
  g.root.position.copy(st.pos); g.root.rotation.set(st.rx || 0, st.ry || 0, st.rz || 0); g.root.scale.setScalar(Math.max(st.s ?? 1, .001));
  const sq = st.sq ?? (1 + .05 * Math.sin(t * 4)); g.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)); g.body.position.y = Math.sin(t * 2.2) * .12;
  const mood = st.mood || 'happy';
  const blink = Math.max(0, 1 - Math.abs(((t + .4) % 3.1) - .1) / .09);
  const lid = Math.max({ happy: .12, joy: .05, think: .42, wow: 0 }[mood] ?? .12, blink);
  g.lids.forEach(l => l.rotation.x = lerp(-1.55, 1.5, lid));
  g.pupils.forEach(p => { p.position.x = st.px ?? 0; p.position.y = st.py ?? 0; });
  const mm = { happy: 'smile', joy: 'grin', think: 'smile', wow: 'o' }[mood]; for (const k in g.mouths) g.mouths[k].visible = k === mm;
  const wave = st.wave ?? 0; g.arms[1].rotation.z = .3 + wave * (1.2 + .5 * Math.sin(t * 12)); g.arms[0].rotation.z = -.3 - (st.wave2 ?? 0) * 1.2;
  g.arms[1].position.y = -.2 + wave * .6;
}

// ===================================================================================== shared sky dome palette per set
const SKY = { field: ['#5fb3f0', '#ffd9a8'], sky: ['#4f8fe0', '#ffc9a0'], foil: ['#3d6fc8', '#ffb98f'], car: ['#6a5bd0', '#ff9e7a'], run: ['#5aa6ec', '#ffe0b0'], end: ['#4a64c4', '#ffae73'] };
const FOG = { field: ['#ffe2bf', 60, 260], sky: ['#ffd7b8', 80, 420], foil: ['#ffcfaa', 60, 300], car: ['#ffb391', 40, 200], run: ['#ffe6c4', 80, 520], end: ['#ffc097', 80, 420] };

// ===================================================================================== FIELD set (s1): giant balance, plane vs 80 elephants
const FD = set('field', 0);
const grassTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8fcf6a'; g.fillRect(0, 0, w, h); const r = rng(7); for (let i = 0; i < 900; i++) { g.fillStyle = r() > .5 ? '#a3db79' : '#7dbf5b'; g.fillRect(r() * w, r() * h, 3, 7); } });
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(30, 30);
const fGround = mk(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }), 0, 0, 0, FD, false); fGround.rotation.x = -Math.PI / 2;
{ const r = rng(11); for (let i = 0; i < 26; i++) { const a = r() * TAU, d = 40 + r() * 90; const x = Math.cos(a) * d, z = Math.sin(a) * d - 30; const tr = G(FD); tr.position.set(x, 0, z); const s = 1 + r() * 1.5; mk(CYL(.25 * s, .35 * s, 2 * s, 6), M('#8a5a3c'), 0, s, 0, tr); mk(new THREE.IcosahedronGeometry(1.6 * s, 0), M(r() > .5 ? '#4fae5a' : '#6cc46a'), 0, 2.6 * s, 0, tr); }
  for (let i = 0; i < 7; i++) { const hl = mk(new THREE.IcosahedronGeometry(30 + r() * 20, 1), M(r() > .5 ? '#79bd78' : '#93c97f'), -200 + i * 70, -14, -230 - r() * 40, FD, false); hl.scale.y = .55; }
  for (let i = 0; i < 9; i++) cloud(FD, -120 + i * 32 + r() * 10, 38 + r() * 18, -160 - r() * 60, 3 + r() * 2, 100 + i); }
const bal = G(FD);
const balWood = M('#e9b04a', { flatShading: false, roughness: .5 }), balMetal = M('#d5d9e2', { flatShading: false, metalness: .6, roughness: .3 });
mk(CYL(2.5, 3.2, 1.2, 24), M('#c8873a', { flatShading: false }), 0, .6, 0, bal); mk(CYL(.6, .8, 12, 16), balWood, 0, 6.6, 0, bal);
const beam = G(bal); beam.position.y = 12.6; mk(RBOX(21, .9, 1.1, .35), balWood, 0, 0, 0, beam); mk(new THREE.SphereGeometry(1, 16, 12), balMetal, 0, 0, 0, beam);
const pans = [-1, 1].map(k => { const hang = G(beam); hang.position.x = k * 9.6; const p = G(hang); p.position.y = -7.5;
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; const ch = mk(CYL(.06, .06, 7.6, 5), balMetal, Math.cos(a) * 2.6, 3.8, Math.sin(a) * 2.6, p, false); ch.rotation.z = Math.cos(a) * .33; ch.rotation.x = -Math.sin(a) * .33; }
  mk(CYL(5.2, 4.6, .7, 32), balMetal, 0, 0, 0, p); return { hang, p }; });
const plField = makePlane(); FD.add(plField.root); plField.root.scale.setScalar(.48);
// elephants as instanced parts
const ELN = 80, elParts = [], elGrey = M('#9aa1ae', { flatShading: true });
const elGeo = [[RBOX(2, 1.3, 1.2, .4), [0, 1.35, 0]], [new THREE.SphereGeometry(.65, 10, 8), [1.25, 1.65, 0]], [new THREE.SphereGeometry(.55, 8, 6), [1.05, 1.75, .62]], [new THREE.SphereGeometry(.55, 8, 6), [1.05, 1.75, -.62]], [CYL(.16, .22, 1.1, 6), [1.75, 1.15, 0]],
  [CYL(.24, .24, .9, 6), [.6, .45, .38]], [CYL(.24, .24, .9, 6), [.6, .45, -.38]], [CYL(.24, .24, .9, 6), [-.6, .45, .38]], [CYL(.24, .24, .9, 6), [-.6, .45, -.38]]];
elGeo.forEach(([geo, p], i) => { geo = geo.clone(); if (i === 2 || i === 3) geo.scale(.35, 1, 1); if (i === 4) geo.rotateZ(-.4); geo.translate(...p); const im = new THREE.InstancedMesh(geo, elGrey, ELN); im.castShadow = true; im.receiveShadow = true; pans[1].p.add(im); elParts.push(im); });
const elPos = []; { const r = rng(5); for (let i = 0; i < ELN; i++) { const ring = i < 1 ? 0 : i < 9 ? 1 : i < 25 ? 2 : i < 49 ? 3 : 4; const idx = i < 1 ? 0 : i < 9 ? i - 1 : i < 25 ? i - 9 : i < 49 ? i - 25 : i - 49; const n = [1, 8, 16, 24, 31][ring]; const a = idx / n * TAU + ring * .3; const rr = ring * .95; elPos.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, ry: r() * TAU, layer: 0 }); } }
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();

// ===================================================================================== SKY set (s2, s10, s12)
const SK = set('sky', 400);
{ const r = rng(21); for (let i = 0; i < 46; i++) cloud(SK, (r() - .5) * 300, -30 + r() * 60, -40 - r() * 200, 3 + r() * 5, 200 + i);
  for (let i = 0; i < 30; i++) cloud(SK, (r() - .5) * 260, -42 - r() * 6, -10 + (r() - .5) * 120, 5 + r() * 4, 300 + i); }
const plSky = makePlane(); SK.add(plSky.root); plSky.gear.visible = false;
const SKw = G(); SKw.visible = false; const xMotor = xMark(SKw);
const exhaust = []; for (let i = 0; i < 40; i++) exhaust.push(mk(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .6, depthWrite: false }), 0, 0, 0, SKw, false));
const fwdArrow = arrow(SKw, '#3dff9a', 1.3), upArrowE = arrow(SKw, '#ffffff', 1.1), xUp = xMark(SKw);
const liftDots = []; for (let i = 0; i < 36; i++) liftDots.push(mk(new THREE.SphereGeometry(.16, 8, 6), glow('#ffe27a', 1.6), 0, 0, 0, SKw, false));

// ===================================================================================== FOIL set (s3..s7): wing slice in a golden sky "wind tunnel"
const FL = set('foil', 800);
{ const r = rng(31); for (let i = 0; i < 14; i++) cloud(FL, (r() - .5) * 240, (i % 2 ? 1 : -1) * (34 + r() * 20), -160 - r() * 80, 4 + r() * 4, 400 + i); }
const CH = 9, AOA = .1;
function naca(x) { const m = .05, p = .4, tt = .17; const xc = x / CH; const yt = 5 * tt * (.2969 * Math.sqrt(xc) - .126 * xc - .3516 * xc * xc + .2843 * xc ** 3 - .1036 * xc ** 4); const yc = xc < p ? m / (p * p) * (2 * p * xc - xc * xc) : m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * xc - xc * xc); return { up: (yc + yt) * CH, lo: (yc - yt * .55) * CH, c: yc * CH }; }
const foilShape = new THREE.Shape(); { const N = 60; for (let i = 0; i <= N; i++) { const x = CH * (1 - Math.cos(Math.PI * i / N)) / 2; const p = [x - CH / 2, naca(x).up]; i ? foilShape.lineTo(...p) : foilShape.moveTo(...p); } for (let i = N; i >= 0; i--) { const x = CH * (1 - Math.cos(Math.PI * i / N)) / 2; foilShape.lineTo(x - CH / 2, naca(x).lo); } }
const foil = G(FL); foil.rotation.z = AOA;
const SPAN = 14;
const foilGeo = new THREE.ExtrudeGeometry(foilShape, { depth: SPAN, bevelEnabled: false, curveSegments: 4 }); foilGeo.translate(0, 0, -SPAN);
const foilMain = mk(foilGeo, M(WH, { flatShading: false, roughness: .35 }), 0, 0, 0, foil);
const capGeo = new THREE.ShapeGeometry(foilShape, 4);
const cap = mk(capGeo, new THREE.MeshStandardMaterial({ color: '#ff8a6e', roughness: .5, emissive: '#ff6b5a', emissiveIntensity: .35, side: THREE.DoubleSide }), 0, 0, .01, foil, false);
const sliceOff = G(foil); const foilSlice = mk(new THREE.ExtrudeGeometry(foilShape, { depth: 3, bevelEnabled: false }), M(WH, { flatShading: false, roughness: .35 }), 0, 0, 0, sliceOff); // the piece that slides away
const cutPlane = mk(new THREE.PlaneGeometry(16, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 0, 0, foil, false);
// edge highlight lines (top curve / bottom)
function edgeLine(fn, col) { const pts = []; for (let i = 0; i <= 80; i++) { const x = CH * (1 - Math.cos(Math.PI * i / 80)) / 2; pts.push(V(x - CH / 2, fn(x), .05)); } const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .12, 8, false); return mk(tube, glow(col, 1.8), 0, 0, 0, foil, false); }
const edgeTop = edgeLine(x => naca(x).up, '#3fe0ff'), edgeBot = edgeLine(x => naca(x).lo, '#ff8a3c');
edgeTop.geometry.setDrawRange(0, 0); edgeBot.geometry.setDrawRange(0, 0);
// streamlines (world-in-set coords, foil at origin)
const fUp = x => { const xx = x + CH / 2; if (xx < 0 || xx > CH) return 0; return naca(xx).up; }, fLo = x => { const xx = x + CH / 2; if (xx < 0 || xx > CH) return 0; return naca(xx).lo; };
const smooth1 = (f, x) => (f(x - .6) + f(x) * 2 + f(x + .6)) / 4;
const SL = []; const levels = [7.5, 5.5, 3.8, 2.4, 1.3, -1.0, -2.1, -3.4, -5, -6.8];
for (const y0 of levels) {
  const top = y0 > 0, pts = [];
  for (let i = 0; i <= 140; i++) {
    const x = -22 + i * 44 / 140; const decay = Math.exp(-Math.abs(y0) / (top ? 3.2 : 2.4));
    const surf = top ? smooth1(fUp, x) : smooth1(fLo, x);
    let y = y0 + surf * decay * (top ? 1.15 : .9);
    const xr = x - CH / 2 + 1.5; const down = xr > 0 ? (1 - Math.exp(-xr / 6)) * (2.6 * Math.exp(-Math.abs(y0) / 6)) : 0; const up = x < -CH / 2 ? Math.exp((x + CH / 2) / 3) * .9 * Math.exp(-Math.abs(y0) / 5) : 0;
    y += up - down; const p = V(x, y, 0); p.applyAxisAngle(V(0, 0, 1), AOA * Math.exp(-Math.abs(y0) / 4) * 0); pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts); const len = curve.getLength();
  const line = mk(new THREE.TubeGeometry(curve, 200, .045, 4, false), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .35, depthWrite: false }), 0, 0, 1.5, FL, false);
  const near = Math.exp(-Math.abs(y0) / 2.6); const spd = top ? 1 + .9 * near : 1 - .45 * near;
  SL.push({ y0, top, curve, len, line, spd });
}
const PN = 9, parts = [];
SL.forEach((s, li) => { for (let i = 0; i < PN; i++) { const m = mk(new THREE.CapsuleGeometry(.16, 1.0, 3, 8), glow(s.top ? '#3fe0ff' : '#ff9a4a', 1.7), 0, 0, 1.5, FL, false); parts.push({ s, m, ph: i / PN + li * .13 }); } });
const pArrowsLo = [0, 1, 2, 3, 4].map(() => arrow(FL, '#ff7a3c', 1.4)), pArrowsUp = [0, 1, 2, 3, 4].map(() => arrow(FL, '#3fe0ff', 1.2));
const liftArrow = arrow(FL, YL, 1.6), downArrow = arrow(FL, '#ffffff', 1.3);
const signTex = (txt, col) => canvasTex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = col; g.beginPath(); g.arc(128, 128, 112, 0, TAU); g.fill(); g.strokeStyle = '#1a1a1a'; g.lineWidth = 14; g.stroke(); g.fillStyle = '#fff'; g.font = '900 200px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 140); });
const signMinus = mk(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: signTex('−', '#2b9cff'), transparent: true, toneMapped: false }), 0, 6.2, 2, FL, false);
const signPlus = mk(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: signTex('+', '#ff6b3c'), transparent: true, toneMapped: false }), 0, -5.6, 2, FL, false);
const downAir = []; for (let i = 0; i < 26; i++) downAir.push(mk(new THREE.CapsuleGeometry(.18, .9, 3, 8), glow('#ffffff', 1.3), 0, 0, 0, FL, false));
const foilWingPlane = makePlane(); FL.add(foilWingPlane.root); foilWingPlane.gear.visible = false; // for s3 opening (wing to slice)

// ===================================================================================== CAR set (s8): hand out of the window
const CR = set('car', 1200);
const roadTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4a4f5e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff3c4'; g.fillRect(0, 120, 120, 16); });
roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping; roadTex.repeat.set(40, 1);
const road = mk(new THREE.PlaneGeometry(400, 14), new THREE.MeshStandardMaterial({ map: roadTex, roughness: .9 }), 0, .02, 2, CR, false); road.rotation.x = -Math.PI / 2;
const cGround = mk(new THREE.PlaneGeometry(600, 400), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, color: '#ffd9a0' }), 0, 0, 0, CR, false); cGround.rotation.x = -Math.PI / 2;
const roadside = []; { const r = rng(41); for (let i = 0; i < 24; i++) { const tr = G(CR); const s = 1 + r() * 1.2; const far = r() > .5; tr.userData = { x0: i * 14, z: far ? -14 - r() * 10 : 14 + r() * 4, s }; if (r() > .35) { mk(CYL(.25 * s, .35 * s, 2 * s, 6), M('#8a5a3c'), 0, s, 0, tr); mk(new THREE.IcosahedronGeometry(1.6 * s, 0), M(r() > .5 ? '#4fae5a' : '#e6a14a'), 0, 2.6 * s, 0, tr); } else { mk(CYL(.12, .12, 5, 6), M('#e8e8e8'), 0, 2.5, 0, tr); } roadside.push(tr); }
  for (let i = 0; i < 8; i++) { const hl = mk(new THREE.IcosahedronGeometry(30 + r() * 20, 1), M(r() > .5 ? '#d98f6a' : '#c97f72'), -200 + i * 60, -14, -170 - r() * 40, CR, false); hl.scale.y = .5; } }
const car = G(CR); car.position.set(0, 0, 4.5);
const carPaint = M('#1fb5a9', { flatShading: false, roughness: .3, metalness: .3 });
mk(RBOX(12, 2.6, 5, .9), carPaint, 0, 2.0, 0, car); const cabin = mk(RBOX(6.6, 2.4, 4.4, .8), carPaint, -.6, 4.0, 0, car);
const glassM = new THREE.MeshStandardMaterial({ color: '#2a3c66', roughness: .1, metalness: .6 });
mk(BOX(2.6, 1.6, .1), glassM, -2.3, 4.2, 2.22, car, false); const winOpen = mk(BOX(2.6, 1.6, .1), new THREE.MeshBasicMaterial({ color: '#141a2e' }), .9, 4.2, 2.22, car, false);
for (const x of [-3.6, 3.8]) { const wh = mk(CYL(1.2, 1.2, .8, 18), M('#22242c', { flatShading: false }), x, 1.2, 2.2, car); wh.rotation.x = Math.PI / 2; const hub = mk(CYL(.55, .55, .85, 10), M('#d5d9e2', { metalness: .6 }), x, 1.2, 2.25, car, false); hub.rotation.x = Math.PI / 2; }
mk(BOX(.4, .5, .1), glow('#fff2b0', 1.5), 5.95, 2.5, 1.6, car, false);
const arm = G(car); arm.position.set(1.0, 4.0, 2.3);
const skin = M('#e8a87c', { flatShading: false, roughness: .6 }), sleeve = M('#ff6b5a', { flatShading: false, roughness: .7 });
const upper = mk(CYL(.42, .42, 2.4, 12), sleeve, 0, 0, 1.2, arm); upper.rotation.x = Math.PI / 2;
const wrist = G(arm); wrist.position.set(0, 0, 2.5);
const forearm = mk(CYL(.34, .38, 1.6, 12), skin, 0, 0, .7, wrist); forearm.rotation.x = Math.PI / 2;
const hand = G(wrist); hand.position.set(0, 0, 1.6);
const palm = mk(RBOX(1.5, .32, 1.1, .14), skin, .35, 0, .25, hand);
for (let i = 0; i < 4; i++) { const f = mk(new THREE.CapsuleGeometry(.1, .42 - Math.abs(i - 1.5) * .06, 3, 6), skin, 1.3, 0, -.12 + i * .25, hand, false); f.rotation.z = Math.PI / 2; }
const thumb = mk(new THREE.CapsuleGeometry(.1, .32, 3, 6), skin, .55, 0, .82, hand, false); thumb.rotation.x = Math.PI / 2 - .5;
const windStreaks = []; for (let i = 0; i < 30; i++) windStreaks.push(mk(new THREE.CapsuleGeometry(.07, 2.4, 3, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .65, depthWrite: false }), 0, 0, 0, CR, false));
const handLift = arrow(CR, YL, 1.6);

// ===================================================================================== RUNWAY set (s9, s11)
const RW = set('run', 1600);
const rwTex = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#545a68'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; for (let i = 0; i < 16; i++) g.fillRect(i * 64 + 8, 60, 34, 8); g.fillRect(0, 6, w, 5); g.fillRect(0, h - 11, w, 5); });
rwTex.wrapS = THREE.RepeatWrapping; rwTex.repeat.set(30, 1);
const RWL = 900;
const runway = mk(new THREE.PlaneGeometry(RWL, 16), new THREE.MeshStandardMaterial({ map: rwTex, roughness: .85 }), RWL / 2 - 60, .03, 0, RW, false); runway.rotation.x = -Math.PI / 2;
const rGround = mk(new THREE.PlaneGeometry(1800, 800), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, color: '#e8f0c0' }), 300, 0, 0, RW, false); rGround.rotation.x = -Math.PI / 2;
const edgeLights = []; for (let i = 0; i < 90; i++) for (const z of [-8.6, 8.6]) edgeLights.push(mk(new THREE.SphereGeometry(.18, 6, 5), glow(i % 10 < 1 ? '#ff6b5a' : '#fff0a8', 2), -60 + i * 10, .2, z, RW, false));
{ const r = rng(51); const tw = G(RW); tw.position.set(30, 0, -40); mk(CYL(1.4, 1.8, 16, 8), M('#e9e3d6'), 0, 8, 0, tw); mk(CYL(3.4, 2.6, 3, 8), M('#2a3c66', { metalness: .5, roughness: .2 }), 0, 17.5, 0, tw); mk(CYL(3.6, 3.6, .5, 8), M('#e9e3d6'), 0, 19.2, 0, tw);
  for (let i = 0; i < 5; i++) mk(BOX(24, 8 + r() * 4, 14), M(i % 2 ? '#e8ded0' : '#f1e9dc'), -60 + i * 30, 5, -60, RW);
  for (let i = 0; i < 40; i++) { const tr = G(RW); const s = 1 + r() * 1.5; tr.position.set(-80 + r() * 900, 0, (r() > .5 ? 1 : -1) * (40 + r() * 80)); mk(CYL(.25 * s, .35 * s, 2 * s, 6), M('#8a5a3c'), 0, s, 0, tr); mk(new THREE.IcosahedronGeometry(1.6 * s, 0), M(r() > .5 ? '#4fae5a' : '#6cc46a'), 0, 2.6 * s, 0, tr); }
  for (let i = 0; i < 10; i++) { const hl = mk(new THREE.IcosahedronGeometry(50 + r() * 30, 1), M(r() > .5 ? '#8fbf86' : '#a9c98f'), -200 + i * 140, -20, -320 - r() * 60, RW, false); hl.scale.y = .5; }
  for (let i = 0; i < 14; i++) cloud(RW, -150 + i * 80 + r() * 20, 55 + r() * 25, -250 - r() * 80, 4 + r() * 3, 500 + i); }
const plRun = makePlane(); RW.add(plRun.root);
const flapGlow = []; // highlight boxes over flaps
plRun.flaps.forEach(f => { const h = mk(BOX(1.0, .22, 4.4), glow(YL, 1.0), -.45, 0, 0, f, false); h.material = h.material.clone(); h.material.transparent = true; h.material.opacity = 0; flapGlow.push(h); });
const tireSmoke = []; for (let i = 0; i < 18; i++) tireSmoke.push(mk(new THREE.SphereGeometry(.5, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .5, depthWrite: false }), 0, 0, 0, RW, false));

// clone wing material on the sky plane so it can glow alone
const wingGlowMat = M(WH, { flatShading: false, roughness: .35, metalness: .1 }).clone(); plSky.wings.forEach(w => w.children[0].material = wingGlowMat);
foilWingPlane.root.visible = false;
pans[0].p.add(plField.root);

// ===================================================================================== LABELS
const labs = [];
function label(text, posFn, t0, t1, opts = {}) { const el = document.createElement('div'); el.className = 'lab' + (opts.big ? ' big' : ''); el.textContent = text; document.getElementById('labs').appendChild(el); labs.push({ el, posFn: typeof posFn === 'function' ? posFn : () => posFn, t0, t1, rot: opts.rot ?? -4 }); }
const wpos = (obj, dx = 0, dy = 0, dz = 0) => () => obj.getWorldPosition(V(0, 0, 0)).add(V(dx, dy, dz));
const sp = (n, x, y, z) => () => V(O(n).x + x, y, z);

// ===================================================================================== TIMELINE
const SHOTS = [['field', 0], ['sky1', S('s2')], ['foil', S('s3')], ['car', S('s8')], ['run1', S('s9')], ['sky2', S('s10')], ['run2', S('s11')], ['end', S('s12')]];
const CUTS = [{ t: S('s2'), k: 'whip', d: 1 }, { t: S('s3'), k: 'dive' }, { t: S('s8'), k: 'whip', d: -1 }, { t: S('s9'), k: 'whip', d: 1 }, { t: S('s10'), k: 'whip', d: -1 }, { t: S('s11'), k: 'whip', d: 1 }, { t: S('s12'), k: 'dive' }];
const cutT = id => (S(id) + E(String(id).replace(/\d+/, m => +m - 1))) / 2; // unused helper
function shotOf(t) { let s = SHOTS[0][0]; for (const [n, a] of SHOTS) if (t >= a - .0001) s = n; return s; }
const SET_OF = { field: 'field', sky1: 'sky', foil: 'foil', car: 'car', run1: 'run', sky2: 'sky', run2: 'run', end: 'sky' };
const PAL_OF = { field: 'field', sky1: 'sky', foil: 'foil', car: 'car', run1: 'run', sky2: 'sky', run2: 'run', end: 'end' };

label('400 t', wpos(plField.body, 0, 4.2, 0), Wd('s1', 'toneladas') - .05, Wd('s1', 'voa') + .4, { big: true });
label('80 ELEFANTES', sp('field', 9.6, 9, 0), Wd('s1', 'elefantes') - .3, Wd('s1', 'voa') + .1, { rot: 3 });
label('MOTOR', wpos(plSky.engines[1], 0, 2.2, 0), Wd('s2', 'motor') - .05, Wd('s2', 'tá', 1) + .1);
label('ASA', wpos(plSky.wings[1], -1.5, 1.5, 5.5), Wd('s2', 'asa') - .05, E('s2') + .3, { big: true });
label('CURVADA', sp('foil', -1, 5.2, 0), Wd('s3', 'curvada') - .05, Wd('s3', 'esse') + .1);
label('RETA', sp('foil', 0, -3.6, 0), Wd('s3', 'reta') - .05, Wd('s3', 'esse') + .1, { rot: 3 });
label('AEROFÓLIO', sp('foil', 0, 6.5, 0), Wd('s3', 'aerofólio') - .1, E('s3') + .3, { big: true });
label('RÁPIDO', sp('foil', -6, 7.6, 0), Wd('s4', 'rápido') - .05, E('s4') + .3, { big: true });
label('DEVAGAR', sp('foil', -6, -6.6, 0), Wd('s5', 'devagar') - .05, E('s5') + .3, { big: true, rot: 3 });
label('SUSTENTAÇÃO', sp('foil', 0, 11, 0), Wd('s6', 'sustentação') - .1, E('s6') + .3, { big: true });
label('AR PRA BAIXO', sp('foil', 6, -6.5, 0), Wd('s7', 'baixo') - .05, E('s7') + .3);
label('AVIÃO PRA CIMA', sp('foil', -1, 10.5, 0), Wd('s7', 'cima') - .1, E('s7') + .3, { rot: 3 });
label('VENTO', sp('car', 7, 6.5, 9), Wd('s8', 'vento') - .05, E('s8') + .3, { big: true });
label('300 km/h', wpos(plRun.body, 0, 5, 0), Wd('s9', 'trezentos') - .05, Wd('s9', 'pista') - .2, { big: true });
label('PISTA: 3 km', sp('run', 380, 0, 0), Wd('s9', 'pista') - .1, E('s9') + .3, { big: true });
label('FRENTE', wpos(plSky.engines[1], 7, 1.5, 0), Wd('s10', 'empurram') - .05, E('s10') + .3, { big: true });
label('FLAPS', wpos(plRun.flaps[1], -1, 1.6, 0), Wd('s11', 'flaps') - .05, E('s11') + .3, { big: true });

// ===================================================================================== PER-FRAME STATE
const capEl = document.getElementById('capw'), flashEl = document.getElementById('flash');
const hudEl = document.getElementById('hud'), hudC = hudEl.getContext('2d');
const allWords = NARR.lines.flatMap(l => l.words.map((w, i) => ({ ...w, end2: i < l.words.length - 1 ? l.words[i + 1].start : l.end + .15 })));
let cam = { p: V(0, 0, 0), l: V(0, 0, 0), fov: 50 };
function setCam(p, l, fov = 50) { cam.p.copy(p); cam.l.copy(l); cam.fov = fov; }
const vlerp = (a, b, k) => a.clone().lerp(b, k);
function drawHud(kmh, a) {
  hudEl.style.opacity = a.toFixed(3); if (a <= 0) return;
  const g = hudC, w = 440, h = 440; g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(20,24,46,.82)'; g.beginPath(); g.arc(220, 220, 200, 0, TAU); g.fill(); g.lineWidth = 12; g.strokeStyle = '#ffffff'; g.stroke();
  const a0 = Math.PI * .75, a1 = Math.PI * 2.25;
  g.lineWidth = 26; g.strokeStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(220, 220, 160, a0, a1); g.stroke();
  const k = cl(kmh / 300); g.strokeStyle = k >= .999 ? '#3dff9a' : YL; g.beginPath(); g.arc(220, 220, 160, a0, a0 + (a1 - a0) * k); g.stroke();
  g.fillStyle = '#fff'; g.font = '900 120px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(Math.round(kmh)), 220, 210);
  g.font = '900 46px Inter, DejaVu Sans'; g.fillStyle = k >= .999 ? '#3dff9a' : YL; g.fillText('km/h', 220, 300);
}

function setState(t) {
  const shot = shotOf(t), sn = SET_OF[shot], pal = PAL_OF[shot];
  for (const k in sets) sets[k].visible = k === sn; SKw.visible = sn === 'sky';
  const sc = SKY[pal]; skyU.top.value.set(sc[0]); skyU.hor.value.set(sc[1]); skyU.sunAmt.value = .6;
  const fg = FOG[pal]; scene.fog.color.set(fg[0]); scene.fog.near = fg[1]; scene.fog.far = fg[2];
  hemi.intensity = 1.25; hemi.color.set('#dbe8ff'); hemi.groundColor.set('#a77a55'); sun.intensity = 3.0; sun.color.set('#ffd6a6'); camLight.intensity = 0;
  nuvi.root.visible = false; drawHud(0, 0);
  const o = O(sn).clone();

  // ------------------------------------------------ FIELD (s1)
  if (shot === 'field') {
    const tE = Wd('s1', 'tipo') - .1, _u = 0, tV = Wd('s1', 'voa') - .6;
    let nIn = 0;
    elPos.forEach((e, i) => { const ti = tE + (i / ELN) * 1.9; const k = bounce(t, ti, .45); if (t >= ti) nIn++; const s = Math.max(k, .0001) * .42; tmpP.set(e.x, .35 + (1 - cl(P(t, ti, ti + .25))) * 4, e.z); tmpQ.setFromAxisAngle(V(0, 1, 0), e.ry); tmpS.set(s, s, s); tmpM.compose(tmpP, tmpQ, tmpS); elParts.forEach(im => im.setMatrixAt(i, tmpM)); });
    elParts.forEach(im => im.instanceMatrix.needsUpdate = true);
    const fly = P(t, tV, tV + 1.6);
    const level = lerp(.2, .02, eio(cl(nIn / ELN)));
    beam.rotation.z = t < tV ? level + Math.sin(t * 3) * .01 * (1 - nIn / ELN) : lerp(level, -.26, elastic(P(t, tV + .05, tV + .9)));
    pans.forEach(p => p.hang.rotation.z = -beam.rotation.z + Math.sin(t * 2.2) * .02);
    plField.root.rotation.set(0, Math.PI, eo(fly) * .35); plField.root.position.set(-lerp(0, 26, ei(fly)), 1.55 + lerp(0, 16, eo(fly) * fly), 0);
    plField.gear.visible = fly < .5;
    // camera: hero close on plane -> pull back to reveal the scale -> tilt up with take-off
    const u0 = eio(P(t, .2, 3.4));
    const p0 = V(-3.5, 6.2, 9.5), l0 = V(-9.6, 6.4, 0), p1 = V(1, 19, 42), l1 = V(0, 5.5, 0);
    const pc = vlerp(p0, p1, u0), lc = vlerp(l0, l1, u0);
    const up = eio(P(t, tV, tV + 1.6)); pc.add(V(-6 * up, 4 * up, -6 * up)); lc.add(V(-10 * up, 9 * up, 0));
    const din = ei(P(t, S('s2') - .3, S('s2')));
    setCam(pc.add(o), lc.add(o), lerp(52, 46, u0) - din * 8);
  }

  // ------------------------------------------------ SKY: s2 cruise/wing, s10 engine, s12 finale
  if (sn === 'sky') {
    skyU.sunAmt.value = .3; const t0 = shot === 'sky1' ? S('s2') - .3 : shot === 'sky2' ? S('s10') - .3 : S('s12') - .3;
    const px = (t - t0) * 26; const bob = Math.sin(t * 1.3) * .25;
    plSky.root.position.set(px - 40, 6 + bob, 0); plSky.root.rotation.set(Math.sin(t * .9) * .03, 0, Math.sin(t * .7) * .02);
    plSky.root.updateMatrixWorld(true); const P0 = plSky.root.getWorldPosition(V(0, 0, 0));
    wingGlowMat.emissive = wingGlowMat.emissive || new THREE.Color(); wingGlowMat.emissive.set('#ffd21f'); wingGlowMat.emissiveIntensity = 0;
    xMotor.visible = false; exhaust.forEach(e => e.visible = false); fwdArrow.visible = upArrowE.visible = xUp.visible = false; liftDots.forEach(d => d.visible = false);
    const engW = () => plSky.engines[1].getWorldPosition(V(0, 0, 0));
    plSky.root.updateMatrixWorld(true);
    if (shot === 'sky1') {
      const u = P(t, S('s2'), S('s3')); const tA = Wd('s2', 'tá', 1) - .2;
      const eng = engW();
      const k = bounce(t, Wd('s2', 'motor'), .5); xMotor.visible = k > .01; xMotor.position.copy(eng).add(V(1, 0, 1.8)); xMotor.scale.setScalar(Math.max(k, .001) * .55); xMotor.lookAt(eng.clone().add(V(-6, 2, 14)));
      wingGlowMat.emissiveIntensity = .55 * win(t, Wd('s2', 'asa') - .1, S('s3') + .2, .25) * (.75 + .25 * Math.sin(t * 10));
      const mv = eio(P(t, tA, tA + .9));
      const camP = vlerp(V(9, -.5, 21), V(-4, 8.5, 17), mv), camL = vlerp(V(.5, -2.2, 2.5), V(-1.5, -1.6, 4.5), mv);
      setCam(P0.clone().add(camP), P0.clone().add(camL), 50);
      applyNuvi({ vis: t > tA, pos: P0.clone().add(V(-2.6, .8, 7.2)), s: pop(t, tA, .45) * .8, mood: 'joy', wave: 1, ry: -.4, px: -.06 }, t);
    }
    if (shot === 'sky2') {
      const eng = engW(); const u = P(t, S('s10'), S('s11'));
      exhaust.forEach((e, i) => { const k = ((t * 1.8) + i / exhaust.length) % 1; e.visible = true; e.position.copy(eng).add(V(-1.6 - k * 14, (hash2(i, 3) - .5) * k * 1.6, (hash2(i, 7) - .5) * k * 1.6)); e.scale.setScalar(.6 + k * 2.4); e.material.opacity = .55 * (1 - k); });
      const kU = pop(t, Wd('s10', 'levantam') - .2, .4); setArrow(upArrowE, eng.clone().add(V(0, 1.6, 0)), V(0, 1, 0), 4.2 * kU, .8);
      const kx = bounce(t, Wd('s10', 'avião') - .05, .45); xUp.visible = kx > .01; xUp.position.copy(eng).add(V(0, 3.6, .4)); xUp.scale.setScalar(Math.max(kx, .001) * .7); xUp.lookAt(cam.p);
      const kF = eo(P(t, Wd('s10', 'empurram') - .1, Wd('s10', 'empurram') + .5)); setArrow(fwdArrow, eng.clone().add(V(1.6, 0, 0)), V(1, 0, 0), 7 * kF, 1);
      if (kF > 0) { upArrowE.visible = kU > 0 && t < Wd('s10', 'empurram'); xUp.visible = xUp.visible && t < Wd('s10', 'empurram'); }
      const camP = vlerp(V(5, -3.2, 13), V(2, -2.6, 15), eio(u)), camL = vlerp(V(.5, -.6, 3.2), V(3.2, -.2, 3.2), eio(u));
      setCam(P0.clone().add(camP), P0.clone().add(camL), 48);
      xMotor.lookAt(cam.p);
    }
    if (shot === 'end') {
      const u = eio(P(t, S('s12'), DUR)); skyU.sunAmt.value = 1.4; skyU.sunDir.value.set(.75, .12, -.65).normalize();
      plSky.root.position.y += Math.sin(t * 1.6) * .3;
      liftDots.forEach((d, i) => { const k = ((t * .8) + i / liftDots.length) % 1; d.visible = true; const zz = (hash2(i, 1) - .5) * 16, xx = (hash2(i, 2) - .5) * 5; d.position.copy(P0).add(V(xx - k * 2, -6 + k * 5.2, zz)); d.scale.setScalar(Math.sin(k * Math.PI) * 1.2 + .001); });
      applyNuvi({ vis: true, pos: P0.clone().add(V(1.2, 2.3, .4)), s: .7 * pop(t, S('s12') + .2, .5), mood: 'joy', wave: 1, ry: .25 }, t);
      const camP = vlerp(V(10, 1.5, 17), V(-3, 5, 28), u), camL = vlerp(V(0, -2.5, 0), V(1, -3.5, 0), u);
      setCam(P0.clone().add(camP), P0.clone().add(camL), lerp(46, 52, u));
    }
  }

  // ------------------------------------------------ FOIL (s3..s7)
  if (sn === 'foil') {
    const cutT0 = Wd('s3', 'corta'), sideT = Wd('s3', 'meio') + .2;
    foil.position.set(0, 0, 0);
    const lift = eo(P(t, Wd('s6', 'cima') - .3, Wd('s6', 'cima') + .8)) * 1.2 + (t > S('s7') ? Math.sin((t - S('s7')) * 2) * .15 : 0);
    foil.position.y = lift;
    // slice
    const cp = P(t, cutT0, cutT0 + .7); cutPlane.material.opacity = .55 * Math.sin(cp * Math.PI); cutPlane.position.set(0, lerp(6, -6, cp), .02); cutPlane.scale.set(1, .06, 1);
    const sl = eio(P(t, cutT0 + .6, cutT0 + 1.6)); sliceOff.position.set(sl * 2, -sl * 1.5, sl * 9); sliceOff.rotation.set(sl * .5, sl * .6, 0); sliceOff.visible = sl < .99;
    const dT = P(t, Wd('s3', 'curvada') - .1, Wd('s3', 'curvada') + .7), dB = P(t, Wd('s3', 'reta') - .1, Wd('s3', 'reta') + .6);
    edgeTop.geometry.setDrawRange(0, Math.floor(eo(dT) * edgeTop.geometry.index.count / 6) * 6); edgeBot.geometry.setDrawRange(0, Math.floor(eo(dB) * edgeBot.geometry.index.count / 6) * 6);
    const edgeFade = 1 - P(t, S('s4') + .6, S('s4') + 1.4); edgeTop.visible = edgeFade > 0.01 && dT > 0; edgeBot.visible = edgeFade > .01 && dB > 0;
    // streamlines + particles
    const fin = eo(P(t, S('s4') - .5, S('s4') + .4));
    const hiTop = win(t, S('s4'), S('s5') + .1, .3), hiBot = win(t, S('s5'), S('s6') + .1, .3);
    SL.forEach(s => { s.line.visible = fin > 0; s.line.material.opacity = .32 * fin * (s.top ? (1 - .6 * hiBot) : (1 - .6 * hiTop)); s.line.position.y = lift * Math.exp(-Math.abs(s.y0) / 3) * .6; });
    parts.forEach(p => { const vis = fin > 0; p.m.visible = vis; if (!vis) return; const base = 7.5; const u = ((p.ph + t * base * p.s.spd / p.s.len) % 1 + 1) % 1; const pt = p.s.curve.getPointAt(u), tg = p.s.curve.getTangentAt(u);
      p.m.position.set(pt.x, pt.y + p.s.line.position.y, 1.5); p.m.quaternion.setFromUnitVectors(V(0, 1, 0), tg); const dim = p.s.top ? (1 - .65 * hiBot) : (1 - .65 * hiTop); const big = p.s.top ? 1 + .5 * hiTop : 1 + .5 * hiBot; p.m.scale.set(big * fin, (p.s.top ? 1 + .9 * (p.s.spd - 1) : .7) * big * fin, big * fin); p.m.material.color.set(p.s.top ? '#3fe0ff' : '#ff9a4a').multiplyScalar(1.7 * dim); });
    // pressure arrows
    const kUp = eo(P(t, Wd('s4', 'aperta') - .1, Wd('s4', 'aperta') + .5)) * (1 - P(t, S('s6') + 1, S('s6') + 1.6));
    pArrowsUp.forEach((a, i) => { const x = -3.2 + i * 1.6; const y = naca(x + CH / 2).up + lift; setArrow(a, V(x, y + 3.0, 0), V(0, -1, 0), 1.6 * kUp, .55); a.position.x += 0; a.rotation.z = 0; a.position.y = y + .3 + 1.6 * kUp; a.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, -1, 0)); });
    const kLo = eo(P(t, Wd('s5', 'empurra') - .1, Wd('s5', 'empurra') + .5)) * (1 - P(t, S('s6') + 1, S('s6') + 1.6));
    pArrowsLo.forEach((a, i) => { const x = -3.2 + i * 1.6; const y = naca(x + CH / 2).lo + lift; const L = 3.4 * kLo * (1 + .08 * Math.sin(t * 9 + i)); setArrow(a, V(x, y - .3 - L, 0), V(0, 1, 0), L, .75); });
    signMinus.visible = signPlus.visible = true;
    signMinus.scale.setScalar(Math.max(bounce(t, Wd('s4', 'menos') - .1, .5) * (1 - P(t, S('s6') + 1, S('s6') + 1.5)), .001)); signMinus.position.set(-4.6, 6 + lift, 2);
    signPlus.scale.setScalar(Math.max(bounce(t, Wd('s5', 'mais') - .15, .5) * (1 - P(t, S('s6') + 1, S('s6') + 1.5)), .001)); signPlus.position.set(-4.6, -5.4 + lift, 2);
    const kL = elastic(P(t, Wd('s6', 'empurra') - .1, Wd('s6', 'empurra') + .8)); const pulse = t > S('s7') ? 1 + .12 * elastic(P(t, Wd('s7', 'cima') - .1, Wd('s7', 'cima') + .6)) : 1;
    setArrow(liftArrow, V(-.5, .8 + lift, 2.2), V(0, 1, 0), 8 * kL * pulse, 1.3 * pulse);
    const kD = eo(P(t, Wd('s7', 'joga') - .2, Wd('s7', 'baixo') + .3));
    setArrow(downArrow, V(6.2, -1.2 + lift, 2.2), V(.35, -1, 0), 6.5 * kD, 1.1);
    downAir.forEach((d, i) => { const vis = kD > 0; d.visible = vis; if (!vis) return; const k = ((t * .9) + i / downAir.length) % 1; const sx = 4.2 + hash2(i, 9) * 2, sy = (hash2(i, 4) - .5) * 4; d.position.set(sx + k * 9, sy - k * 7 + lift * .5, 1.8 + (hash2(i, 5) - .5) * 2); d.quaternion.setFromUnitVectors(V(0, 1, 0), V(9, -7, 0).normalize()); d.scale.setScalar(kD * Math.sin(k * Math.PI) + .001); });
    // camera
    const a0 = eio(P(t, sideT - .2, sideT + 1.3));
    const din = 1 - eo(P(t, S('s3'), S('s3') + .5));
    let pc = vlerp(V(11, 7, 12), V(0, -1.6, 23), a0), lc = vlerp(V(0, 0, -4), V(.8, -1.6, 0), a0);
    pc.add(V(-din * 4, din * 2, -din * 6));
    const u4 = eio(P(t, S('s4'), S('s6'))); pc.add(V(0, 0, 3 * u4));
    const u6 = eio(P(t, S('s6'), S('s7'))); pc.add(V(0, 2.2 * u6, 2 * u6)); lc.add(V(0, 2.2 * u6, 0));
    const u7 = eio(P(t, S('s7'), S('s7') + 1.6)); pc.add(V(4 * u7, -1.6 * u7, 3 * u7)); lc.add(V(4 * u7, -1.8 * u7, 0));
    const dout = ei(P(t, S('s8') - .3, S('s8')));
    setCam(pc.add(o), lc.add(o), 50 - dout * 6);
    camLight.position.copy(cam.p).add(V(0, 6, 0)); camLight.intensity = 30;
    applyNuvi({ vis: t > S('s6') - .2, pos: V(o.x - 4.4, 4.6 + lift + 2.2 * u6, 3), s: pop(t, S('s6') - .2, .45) * .9, mood: t > Wd('s6', 'sustentação') - .2 ? 'joy' : 'wow', wave: t > Wd('s6', 'sustentação') ? 1 : 0, ry: .35, px: .05 }, t);
  }

  // ------------------------------------------------ CAR (s8)
  if (sn === 'car') {
    const t0 = S('s8') - .3, sp8 = 22, d = (t - t0) * sp8;
    roadTex.offset.x = d / 10; roadside.forEach(r => { const L = 24 * 14; let x = ((r.userData.x0 - d) % L + L) % L - L / 2; r.position.set(x, 0, r.userData.z); });
    car.position.y = Math.sin(t * 9) * .04;
    const out = eo(P(t, S('s8') - .1, Wd('s8', 'fora') + .2)); wrist.position.z = lerp(-.2, 2.5, out);
    const tilt = eo(P(t, Wd('s8', 'inclina') - .1, Wd('s8', 'inclina') + .5)); hand.rotation.z = tilt * .5 + Math.sin(t * 13) * .02;
    const lift = elastic(P(t, Wd('s8', 'levanta') - .1, Wd('s8', 'levanta') + .9)); arm.rotation.x = -lift * .55 + Math.sin(t * 7) * .015 * (1 + lift);
    const handW = palm.getWorldPosition(V(0, 0, 0));
    car.updateMatrixWorld(true);
    windStreaks.forEach((w, i) => { const k = ((t * 1.6) + i / windStreaks.length) % 1; const y0 = (hash2(i, 2) - .5) * 3.2, z0 = (hash2(i, 3) - .5) * 3; const x = handW.x + 9 - k * 18; const behind = x < handW.x ? (handW.x - x) : 0; const dip = tilt * behind * .35 * Math.exp(-Math.abs(y0) / 1.5); w.position.set(x, handW.y + y0 - dip + lift * 0, handW.z + z0); w.rotation.z = Math.PI / 2 + (x < handW.x ? tilt * .35 : 0); w.material.opacity = .6 * Math.sin(k * Math.PI); });
    setArrow(handLift, handW.clone().add(V(0, .6, 0)), V(0, 1, 0), 3.2 * lift, .7);
    const u = eio(P(t, S('s8'), S('s9')));
    const pc = V(o.x + lerp(11, 7, u), lerp(7.5, 8.5, u), lerp(24, 22, u)), lc = V(handW.x - 1.5, handW.y - 1.8 + lift * .3, handW.z - 2.5);
    setCam(pc, lc, 50);
  }

  // ------------------------------------------------ RUNWAY: s9 take-off, s11 landing
  if (sn === 'run') {
    plRun.root.updateMatrixWorld(true);
    tireSmoke.forEach(s => s.visible = false);
    if (shot === 'run1') {
      const t0 = S('s9') - .3, tL = Wd('s9', 'hora') + .15, v0 = 10, a = 7;
      const tau = t - t0, x = v0 * tau + .5 * a * tau * tau, v = v0 + a * tau, vL = v0 + a * (tL - t0);
      const air = Math.max(0, t - tL); const climb = air * air * 2.2 + air * 3;
      plRun.root.position.set(x, climb, 0); plRun.root.rotation.set(0, 0, eo(P(t, tL - .4, tL + .6)) * .16);
      plRun.gear.visible = t < tL + 1.6; plRun.body.position.y = 0; poseFlaps(plRun, .35 * (1 - P(t, tL + .5, tL + 1.5)));
      const P0 = plRun.root.position.clone().add(V(o.x, 2.45, 0));
      drawHud(Math.min(300, 300 * v / vL), win(t, S('s9') + .1, Wd('s9', 'pista') + .1, .25));
      const cr = eio(P(t, Wd('s9', 'pista') - .7, E('s9') + .2));
      const pc = vlerp(P0.clone().add(V(-8, 1.5, 24)), V(o.x + x - 70, 70, 95), cr), lc = vlerp(P0.clone().add(V(2, -4, 0)), V(o.x + 300, -40, 0), cr);
      setCam(pc, lc, lerp(46, 50, cr));
      plRun.flaps.forEach((f, i) => flapGlow[i].material.opacity = 0);
    }
    if (shot === 'run2') {
      const t0 = S('s11') - .3, T = E('s11') + .4 - t0, u = P(t, t0, E('s11') + .4);
      const x = lerp(-60, 10, u), y = lerp(14, 0, eo(Math.min(1, u * 1.08)));
      plRun.root.position.set(x, y, 0); plRun.root.rotation.set(0, 0, .09 + .02 * Math.sin(t * 2)); plRun.gear.visible = true;
      const kF = eo(P(t, Wd('s11', 'flaps') - .1, Wd('s11', 'flaps') + .8)); poseFlaps(plRun, .2 + .8 * kF);
      flapGlow.forEach(h => h.material.opacity = .55 * win(t, Wd('s11', 'flaps') - .1, E('s11') + .2, .2) * (.7 + .3 * Math.sin(t * 10)));
      const tdT = E('s11') + .1; tireSmoke.forEach((s, i) => { const k = P(t, tdT + i * .02, tdT + .8 + i * .02); s.visible = k > 0 && k < 1; s.position.set(x - .6 - k * 4 - i * .3, .5 + k * 1.2, (i % 2 ? 1.4 : -1.4)); s.scale.setScalar(.4 + k * 1.6); s.material.opacity = .55 * (1 - k); });
      const P0 = plRun.root.position.clone().add(V(o.x, 2.4, 0));
      const pc = P0.clone().add(vlerp(V(-13, 5, 16), V(-9, 3.5, 19), eio(u))), lc = P0.clone().add(V(-1, -3.2, 2.5));
      setCam(pc, lc, 48);
    }
  }

  // ------------------------------------------------ whip / dive
  let whip = 0, blur = 0, flash = 0;
  for (const c of CUTS) { const d = t - c.t, k = 1 - Math.abs(d) / .17; if (k <= 0) continue; if (c.k === 'whip') { const e = k * k; whip += (d < 0 ? 1 : -1) * c.d * e * .55; blur = Math.max(blur, e); } else { flash = Math.max(flash, k * k); blur = Math.max(blur, k * .4); } }
  const dir = cam.l.clone().sub(cam.p); dir.applyAxisAngle(V(0, 1, 0), whip); cam.l.copy(cam.p).add(dir);
  camera.position.copy(cam.p); camera.position.x += Math.sin(t * .9) * .04; camera.position.y += Math.sin(t * 1.3 + 1) * .03;
  camera.fov = cam.fov; camera.updateProjectionMatrix(); camera.lookAt(cam.l);
  blurPass.uniforms.amount.value = blur * .09; flashEl.style.opacity = (flash * .9).toFixed(3);
  sky.position.copy(camera.position);
  aimSun(cam.l.clone());
}

function uiAt(t) {
  let cur = null; for (const w of allWords) if (t >= w.start && t < w.end2) cur = w;
  if (cur) {
    const word = cur.w.charAt(0).toUpperCase() + cur.w.slice(1);
    capEl.textContent = word; capEl.style.color = cur.hl ? '#FFD21F' : '#ffffff';
    const s = .7 + .3 * back(P(t, cur.start, cur.start + .12)); capEl.style.transform = `scale(${s.toFixed(3)}) rotate(${(cur.hl ? -2 : 0)}deg)`;
    capEl.style.fontSize = word.length > 9 ? '104px' : '124px';
  } else capEl.textContent = '';
  camera.updateMatrixWorld();
  for (const l of labs) {
    if (t < l.t0 || t > l.t1) { l.el.style.display = 'none'; continue; }
    const v = l.posFn().clone().project(camera);
    if (v.z > 1) { l.el.style.display = 'none'; continue; }
    const s = pop(t, l.t0, .35) * (1 - ei(P(t, l.t1 - .18, l.t1)));
    const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
    l.el.style.display = 'block';
    const lw = l.el.offsetWidth;
    const x2 = cl(x, lw / 2 + 50, W - lw / 2 - 150), y2 = cl(y, 230, 1060);
    l.el.style.transform = `translate(${x2.toFixed(1)}px,${y2.toFixed(1)}px) translate(-50%,-50%) rotate(${l.rot}deg) scale(${Math.max(s, 0).toFixed(3)})`;
  }
}
let autoHidden = [];
function hideCollapsed() {
  for (const o of autoHidden) o.visible = true; autoHidden = [];
  scene.traverseVisible(o => { if (o !== scene && !o.isInstancedMesh && Math.min(Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z)) < .003) { o.visible = false; autoHidden.push(o); } });
}
window.renderAt = t => { setState(t); hideCollapsed(); uiAt(t); composer.render(); };
window.DURATION = DUR;
await document.fonts.load('900 100px Inter');
window.renderAt(0);
window.READY = true;
