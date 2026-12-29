// Shared head: math, renderer + realism post chain (IBL, GTAO, DOF, bloom, grain), sky, builders. Everything is a pure function of time t.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';

const NARR = await (await fetch('./narracao.json')).json();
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
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H, .1, 3000);
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
// v2 realism: image-based lighting (reflections on metal/glass), ambient occlusion, depth of field, film grain
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .3;
const gtao = new GTAOPass(scene, camera, W / 2, H / 2); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = .9;
gtao.updateGtaoMaterial({ radius: .6, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 12 }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .3, .35, 1.15); composer.addPass(bloom);
const dofPass = new BokehPass(scene, camera, { focus: 20, aperture: .0012, maxblur: .006 }); composer.addPass(dofPass);
const blurPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 }, dir: { value: new THREE.Vector2(1, 0) } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float amount;uniform vec2 dir;varying vec2 vUv;
  void main(){ if(amount<.001){gl_FragColor=texture2D(tDiffuse,vUv);return;} vec4 c=vec4(0.);float tw=0.;
    for(int i=-8;i<=8;i++){float f=float(i)/8.;float w=1.-abs(f)*.6;c+=texture2D(tDiffuse,vUv+dir*f*amount)*w;tw+=w;}
    gl_FragColor=c/tw;}`
}); composer.addPass(blurPass);
const vig = new ShaderPass(VignetteShader); vig.uniforms.offset.value = .95; vig.uniforms.darkness.value = .98; composer.addPass(vig);
const grain = new ShaderPass({ uniforms: { tDiffuse: { value: null }, seed: { value: 0 }, ca: { value: .0012 } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float seed;uniform float ca;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);}
  void main(){vec2 d=(vUv-.5)*ca;vec4 c=texture2D(tDiffuse,vUv);c.r=texture2D(tDiffuse,vUv+d).r;c.b=texture2D(tDiffuse,vUv-d).b;
  float n=h(floor(vUv*vec2(1080.,1920.)/1.5))-.5;c.rgb+=n*.035;gl_FragColor=c;}` }); composer.addPass(grain);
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
const M = (c, o = {}) => { const k = c + JSON.stringify(o); return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({ color: c, roughness: .62, metalness: 0, flatShading: false, ...o })); };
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



scene.fog.near = 1e5; scene.fog.far = 2e5;
const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
const tmpc = new THREE.Color();
function dynTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return { tex: tx, c, g, draw: (...a) => { draw(g, w, h, ...a); tx.needsUpdate = true; } }; }
function bokeh(parent, cols, spread, cy, z0, z1, sizes, seed) {
  const r = rng(seed);
  for (const [cnt, size, op] of sizes) {
    const pos = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { pos.set([(r() - .5) * spread[0], (r() - .5) * spread[1] + cy, z0 + r() * (z1 - z0)], i * 3); const c = new THREE.Color(cols[Math.floor(r() * cols.length)]); col.set([c.r, c.g, c.b], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: softDot, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, sizeAttenuation: true })); p.frustumCulled = false; parent.add(p);
  }
}
function stars(parent, n, R, seed, size = 1.1) {
  const r = rng(seed), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const u = r() * TAU, v = Math.acos(2 * r() - 1), rr = R * (.8 + r() * .2); pos.set([rr * Math.sin(v) * Math.cos(u), rr * Math.cos(v), rr * Math.sin(v) * Math.sin(u)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: softDot, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, color: '#cfe0ff', sizeAttenuation: false })); p.frustumCulled = false; parent.add(p); return p;
}


// ===================================================================================== framework (sets, labels, captions, camera, frame finish)
renderer.localClippingEnabled = true;
const sets = {};
function set(name, x) { const g = G(); g.position.set(x, 0, 0); g.visible = false; sets[name] = g; return g; }
const O = n => sets[n].position;
function sprite(tex, parent, s = 1) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); sp.scale.setScalar(s); parent.add(sp); return sp; }
const iconTex = (draw, w = 256, h = 256) => canvasTex(w, h, draw);
const labs = [];
function label(text, posFn, t0, t1, opts = {}) {
  const el = document.createElement('div'); el.className = 'lab' + (opts.big ? ' big' : ''); el.textContent = text; document.getElementById('labs').appendChild(el);
  labs.push({ el, posFn: typeof posFn === 'function' ? posFn : () => posFn, t0, t1, rot: opts.rot ?? 0 });
}
const capEl = document.getElementById('capw'), flashEl = document.getElementById('flash');
const allWords = NARR.lines.flatMap(l => l.words.map((w, i) => ({ ...w, end2: i < l.words.length - 1 ? l.words[i + 1].start : l.end + .12 })));
const cam = { p: V(0, 0, 10), l: V(), fov: 50 };
function setCam(p, l, fov = 50) { cam.p.copy(p); cam.l.copy(l); cam.fov = fov; }
const VIEW_SHIFT = 190; // px: pushes the subject up so the caption (y~1150) never covers it
// whip / dive transitions + camera finish. cuts: [{t,k:'whip'|'dive',d}], returns nothing
function finishFrame(t, shot, cuts, DOFK, DOFA) {
  let whip = 0, blur = 0, flash = 0;
  for (const c of cuts) { const d = t - c.t, k = 1 - Math.abs(d) / .17; if (k <= 0) continue; if (c.k === 'whip') { const e = k * k; whip += (d < 0 ? 1 : -1) * c.d * e * .55; blur = Math.max(blur, e); } else { flash = Math.max(flash, k * k); blur = Math.max(blur, k * .4); } }
  const dir = cam.l.clone().sub(cam.p); dir.applyAxisAngle(V(0, 1, 0), whip); cam.l.copy(cam.p).add(dir);
  camera.position.copy(cam.p); camera.position.x += (fbm(t * .7, 3.1) - .5) * .35; camera.position.y += (fbm(t * .6, 7.7) - .5) * .25;
  dofPass.uniforms.focus.value = cam.p.distanceTo(cam.l) * (DOFK[shot] ?? 1); dofPass.uniforms.aperture.value = DOFA[shot] ?? .0008; grain.uniforms.seed.value = Math.floor(t * 60) % 997;
  camera.fov = cam.fov; camera.setViewOffset(W, H, 0, VIEW_SHIFT, W, H); camera.updateProjectionMatrix(); camera.lookAt(cam.l);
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
    const x2 = cl(x, lw / 2 + 50, W - lw / 2 - 50), y2 = cl(y, 230, 1060);
    l.el.style.transform = `translate(${x2.toFixed(1)}px,${y2.toFixed(1)}px) translate(-50%,-50%) rotate(${l.rot}deg) scale(${Math.max(s, 0).toFixed(3)})`;
  }
}
let autoHidden = [];
function hideCollapsed() {
  for (const o of autoHidden) o.visible = true; autoHidden = [];
  scene.traverseVisible(o => { if (o !== scene && !o.isSprite && Math.min(Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z)) < .003) { o.visible = false; autoHidden.push(o); } });
}
// pooled instanced spheres/boxes: set(i, pos, scale, color?) then commit
function pool(geo, mat, n, parent) {
  const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; parent.add(im);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), c = new THREE.Color();
  const api = { im, n, put(i, x, y, z, s, rx = 0, ry = 0, rz = 0, sy = null, sz = null) { q.setFromEuler(e.set(rx, ry, rz)); sc.set(s, sy ?? s, sz ?? s); m4.compose(V(x, y, z), q, sc); im.setMatrixAt(i, m4); }, hide(i) { this.put(i, 0, -9999, 0, 0.0001); }, col(i, col) { im.setColorAt(i, c.set(col)); }, commit() { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } };
  for (let i = 0; i < n; i++) api.hide(i); api.commit(); return api;
}
function bootRender(shotFn, extraHide = []) {
  const noAO = []; scene.traverse(o => { if (o.isSprite || o.isPoints || o.isLine || (o.material && !Array.isArray(o.material) && o.material.transparent)) noAO.push(o); });
  const _gtaoRender = gtao.render.bind(gtao);
  gtao.render = (...a) => { const vis = noAO.map(o => o.visible); noAO.forEach(o => o.visible = false); _gtaoRender(...a); noAO.forEach((o, i) => o.visible = vis[i]); };
  window.renderAt = t => { shotFn(t); hideCollapsed(); uiAt(t); composer.render(); };
  window.DURATION = DUR;
}

// ===================================================================================== palette + textures (A padaria)
const CREAM = '#f3e2c0', WHEAT = '#d9a35a', CRUSTC = '#b8651f', YEAST = '#f4d7b6', BLUSH = '#ff8f86', SUGAR = '#ffd45e', GASC = '#cfeeff', WATERC = '#7cc8ff', FLAME = '#ff7a1f', COBALT = '#2c5d8a';
const sBench = set('bench', 0), sMicro = set('micro', 300), sNet = set('net', 600), sOven = set('oven', 900);
const rep = (tx, a, b) => { tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(a, b); tx.anisotropy = 8; return tx; };
const woodTex = rep(canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#8c5a33'; g.fillRect(0, 0, w, h); const r = rng(5);
  for (let i = 0; i < 7; i++) { const y = i * h / 7; g.fillStyle = `hsl(${24 + r() * 6},${38 + r() * 12}%,${30 + r() * 10}%)`; g.fillRect(0, y, w, h / 7 - 3); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y + h / 7 - 3, w, 3); }
  for (let i = 0; i < 1100; i++) { g.strokeStyle = `rgba(${50 + r() * 40 | 0},${25 + r() * 20 | 0},8,${.06 + r() * .12})`; g.lineWidth = 1 + r() * 2; const y = r() * h, x = r() * w; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 40, y + r() * 6 - 3, x + 90, y + r() * 6 - 3, x + 150 + r() * 120, y + r() * 4 - 2); g.stroke(); }
}), 1.3, 1);
const brickTex = rep(canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#6b5448'; g.fillRect(0, 0, w, h); const r = rng(9); const bw = 128, bh = 64;
  for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const x = i * bw + (j % 2) * bw / 2; g.fillStyle = `hsl(${12 + r() * 10},${40 + r() * 18}%,${34 + r() * 12}%)`; g.fillRect(x + 3, j * bh + 3, bw - 6, bh - 6); }
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${r() * .07})`; g.fillRect(r() * w, r() * h, 2 + r() * 4, 2 + r() * 3); }
}), 5, 2.5);
const noiseTex = rep(canvasTex(256, 256, (g, w, h) => { const r = rng(21); const id = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = 128 + (r() - .5) * 120; id.data.set([v, v, v, 255], i * 4); } g.putImageData(id, 0, 0); }), 3, 3);
const sackTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#c9a56a'; g.fillRect(0, 0, w, h); const r = rng(3); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(90,60,20,${r() * .08})`; g.fillRect(r() * w, r() * h, 3, 1 + r() * 3); }
  g.fillStyle = '#2c5d8a'; g.fillRect(40, 150, w - 80, 190); g.fillStyle = '#fff4dc'; g.font = '900 96px Inter, DejaVu Sans'; g.textAlign = 'center'; g.fillText('FARINHA', w / 2, 270); g.font = '700 38px Inter, DejaVu Sans'; g.fillText('TRIGO • TIPO 1', w / 2, 320);
});
const packTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#d63b2f'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd45e'; g.fillRect(0, 300, w, 70); g.fillStyle = '#fff4dc'; g.font = '900 84px Inter, DejaVu Sans'; g.textAlign = 'center'; g.fillText('FERMENTO', w / 2, 160); g.font = '800 44px Inter, DejaVu Sans'; g.fillText('BIOLÓGICO', w / 2, 220);
  g.fillStyle = '#3a1f10'; g.font = '900 40px Inter, DejaVu Sans'; g.fillText('SECO • INSTANTÂNEO', w / 2, 345);
  g.strokeStyle = '#ffd45e'; g.lineWidth = 8; g.lineCap = 'round'; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(w / 2 + i * 60, 470); g.lineTo(w / 2 + i * 60, 400); g.stroke(); for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(w / 2 + i * 60 - 12, 420 + k * 22, 12, 6, -.6, 0, TAU); g.ellipse(w / 2 + i * 60 + 12, 410 + k * 22, 12, 6, .6, 0, TAU); g.fillStyle = '#ffd45e'; g.fill(); } }
});
const zTex = iconTex((g) => { g.font = '900 200px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 30; g.strokeStyle = '#1a1a1a'; g.strokeText('z', 128, 128); g.fillStyle = '#cfe0ff'; g.fillText('z', 128, 128); });
const heartTex = iconTex((g) => { g.fillStyle = '#1a1a1a'; g.beginPath(); g.moveTo(128, 220); g.bezierCurveTo(-30, 110, 60, 20, 128, 90); g.bezierCurveTo(196, 20, 286, 110, 128, 220); g.fill(); g.fillStyle = '#ff4d6d'; g.beginPath(); g.moveTo(128, 200); g.bezierCurveTo(-10, 110, 70, 40, 128, 100); g.bezierCurveTo(186, 40, 266, 110, 128, 200); g.fill(); });
const balloonTex = iconTex((g) => { g.fillStyle = '#1a1a1a'; g.beginPath(); g.ellipse(128, 110, 84, 100, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(128, 205); g.lineTo(112, 232); g.lineTo(144, 232); g.fill(); g.fillStyle = '#ff4d5e'; g.beginPath(); g.ellipse(128, 108, 70, 86, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(100, 70, 16, 28, .5, 0, TAU); g.fill(); });
const xTex2 = iconTex((g) => { g.strokeStyle = '#1a1a1a'; g.lineWidth = 46; g.lineCap = 'round'; g.beginPath(); g.moveTo(40, 40); g.lineTo(216, 216); g.moveTo(216, 40); g.lineTo(40, 216); g.stroke(); g.strokeStyle = '#ff2e4d'; g.lineWidth = 28; g.stroke(); });
const lockTex = iconTex((g) => { g.fillStyle = '#1a1a1a'; g.fillRect(48, 112, 160, 120); g.lineWidth = 34; g.strokeStyle = '#1a1a1a'; g.beginPath(); g.arc(128, 112, 46, Math.PI, 0); g.stroke(); g.fillStyle = '#ffd21f'; g.fillRect(62, 126, 132, 92); g.lineWidth = 18; g.strokeStyle = '#ffd21f'; g.beginPath(); g.arc(128, 112, 46, Math.PI, 0); g.stroke(); g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(128, 168, 16, 0, TAU); g.fill(); });

// ===================================================================================== YEAST CELL — guide "A Levi"
const cellGeo = new THREE.SphereGeometry(2, 56, 40), budGeo = new THREE.SphereGeometry(.8, 24, 18);
function makeCell(face = true, parent = scene) {
  const root = G(parent), body = G(root);
  const mat = new THREE.MeshPhysicalMaterial({ color: YEAST, roughness: .42, clearcoat: .45, clearcoatRoughness: .3, sheen: .8, sheenColor: new THREE.Color('#ffc2b0'), emissive: '#ff9a7a', emissiveIntensity: .0 });
  const core = mk(cellGeo, mat, 0, 0, 0, body, false); core.scale.set(1, 1.1, .95);
  const bud = mk(budGeo, mat, 1.55, 1.55, -.5, body, false);
  const r = { root, body, mat, bud, face };
  if (face) {
    const lids = [], pupils = [], black = SM('#101014');
    for (const k of [-1, 1]) {
      const e = G(body); e.position.set(k * .72, .55, 1.62); e.rotation.y = k * .38;
      mk(new THREE.SphereGeometry(.44, 20, 14), SM('#fff'), 0, 0, 0, e, false);
      const pu = G(e); pu.position.z = .3; pupils.push(pu); mk(new THREE.SphereGeometry(.21, 14, 10), black, 0, 0, 0, pu, false); mk(new THREE.SphereGeometry(.065, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff' }), .07, .08, .17, pu, false);
      const lid = G(e); mk(new THREE.SphereGeometry(.46, 20, 10, 0, TAU, 0, Math.PI / 2), mat, 0, 0, 0, lid, false); lids.push(lid);
    }
    const smile = mk(new THREE.TorusGeometry(.3, .07, 8, 18, Math.PI), black, 0, -.34, 1.85, body, false); smile.rotation.z = Math.PI;
    const mouthO = mk(new THREE.SphereGeometry(.34, 18, 12), SM('#5a1d1d'), 0, -.5, 1.8, body, false); mouthO.scale.set(1.1, .01, .5);
    const tongue = mk(new THREE.SphereGeometry(.2, 12, 8), SM('#ff7a8a'), 0, -.62, 1.88, body, false); tongue.scale.set(1.2, .01, .5);
    const cheeks = [-1, 1].map(k => { const c = mk(new THREE.SphereGeometry(.22, 12, 8), SM('#ff7a9a', { transparent: true, opacity: .75 }), k * 1.18, -.12, 1.42, body, false); c.scale.set(1, .6, .4); return c; });
    const hat = G(body); hat.position.set(0, 2.1, .1); hat.rotation.z = -.12;
    mk(new THREE.CylinderGeometry(.95, 1.0, .9, 24), SM('#fffdf8', { roughness: .8 }), 0, .1, 0, hat, false); mk(new THREE.CylinderGeometry(1.0, 1.0, .22, 24), SM('#e04b3a'), 0, -.28, 0, hat, false);
    for (const [x, y, z, s] of [[0, 1.0, 0, 1.25], [-.8, .75, .1, .8], [.8, .75, -.1, .8], [0, .7, .8, .75], [0, .7, -.8, .75]]) mk(new THREE.SphereGeometry(s * .62, 20, 14), SM('#fffdf8', { roughness: .8 }), x, y, z, hat, false);
    hat.visible = false;
    Object.assign(r, { lids, pupils, smile, mouthO, tongue, cheeks, hat });
  }
  root.visible = false; return r;
}
const _cc = new THREE.Color();
function applyCell(g, st, t) {
  g.root.visible = !!st.vis; if (!st.vis) return;
  g.root.position.copy(st.pos); g.root.rotation.set(st.rx || 0, st.ry || 0, st.rz || 0); g.root.scale.setScalar(st.s ?? 1);
  const dry = st.dry || 0, sq = st.sq ?? (1 + .04 * Math.sin(t * 3.2 + (st.ph || 0)));
  g.body.scale.set((1 - .18 * dry) / Math.sqrt(sq), (1 - .22 * dry) * sq, (1 - .12 * dry) / Math.sqrt(sq));
  _cc.set(YEAST).lerp(new THREE.Color('#bfae92'), dry).lerp(new THREE.Color('#ffc4b4'), (st.flush || 0) * .55).lerp(new THREE.Color('#d8d2c8'), st.pale || 0); g.mat.color.copy(_cc);
  g.mat.emissiveIntensity = (st.glow || 0) * .5;
  if (!g.face) return;
  const mood = st.mood || 'happy', ph = st.ph || 0;
  const blink = Math.max(0, 1 - Math.abs(((t + ph + .3) % 3.3) - .1) / .09);
  const lid = Math.max({ happy: .1, joy: .04, hungry: .2, sleep: 1, eat: .05, bye: .22, wow: 0 }[mood] ?? .1, blink);
  g.lids.forEach(l => l.rotation.x = lerp(-1.55, 1.5, lid));
  g.pupils.forEach(p => { p.position.x = st.px ?? 0; p.position.y = st.py ?? 0; p.visible = lid < .7; });
  const open = st.open ?? ({ eat: .0, joy: .5, wow: .8, hungry: .6 }[mood] ?? 0);
  g.mouthO.scale.set(1.1, Math.max(.01, open * 1.2), .5); g.tongue.scale.set(1.2, Math.max(.01, open * .6), .5);
  g.smile.visible = open < .2 && mood !== 'sleep'; g.smile.scale.setScalar(mood === 'bye' ? .7 : 1);
  g.cheeks.forEach(c => c.visible = (st.flush ?? 0) > .05 || mood === 'joy' || mood === 'happy');
  g.hat.visible = !!st.hat;
}

// ===================================================================================== LOAF (cut-away loaf with live crumb texture, outside crust)
const crustDetail = rep(canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const r = rng(33);
  for (let i = 0; i < 1800; i++) { const x = r() * w, y = r() * h; g.fillStyle = `rgba(${150 + r() * 80 | 0},${100 + r() * 60 | 0},50,${.05 + r() * .1})`; g.beginPath(); g.ellipse(x, y, 3 + r() * 14, 2 + r() * 8, r() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${.25 + r() * .4})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
}), 1, 1);
function crumbDraw(g, w, h, a) { // a: {sc: bubble scale, firm: 0..1 (soft→bread), cook: 0..1, seed}
  const base = new THREE.Color('#f7ebcf').lerp(new THREE.Color('#efd29c'), a.firm * .7).lerp(new THREE.Color('#d9a45a'), a.cook * .25);
  const gr = g.createRadialGradient(w / 2, h * .55, 10, w / 2, h * .55, w * .62); gr.addColorStop(0, base.getStyle()); gr.addColorStop(1, new THREE.Color(base).lerp(new THREE.Color('#c88a3e'), .4 + a.cook * .5).getStyle()); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const r = rng(a.seed || 12);
  for (let i = 0; i < 230; i++) {
    const x = r() * w, y = r() * h, rad0 = (4 + Math.pow(r(), 2.2) * 34) * a.sc, rad = rad0 * (.7 + r() * .6);
    const sh = g.createRadialGradient(x - rad * .2, y - rad * .2, rad * .1, x, y, rad); sh.addColorStop(0, 'rgba(120,70,20,.55)'); sh.addColorStop(.75, 'rgba(160,100,40,.45)'); sh.addColorStop(1, 'rgba(255,245,220,.0)');
    g.fillStyle = sh; g.beginPath(); g.ellipse(x, y, rad * 1.15, rad * .85, r() * 3, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,248,230,.55)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, rad * 1.18, rad * .88, 0, .2, 1.4); g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 60; i++) { g.beginPath(); g.moveTo(r() * w, r() * h); g.lineTo(r() * w, r() * h); g.stroke(); }
}
function makeLoaf(zw, parent) {
  const root = G(parent);
  const geo = new THREE.SphereGeometry(1, 96, 64), pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); const n = 1 + .05 * (fbm(x * 2.3 + 7, z * 2.3 + y) - .5); if (y < 0) y *= .35; pa.setXYZ(i, x * 12 * n, y * 7 * n, z * 6.4 * n); }
  geo.computeVertexNormals();
  const clip = new THREE.Plane(V(0, 0, -1), zw);
  const crust = new THREE.MeshPhysicalMaterial({ color: '#e9d4a2', map: crustDetail, roughness: .55, clearcoat: .12, side: THREE.DoubleSide, clippingPlanes: [clip], bumpMap: noiseTex, bumpScale: .5 });
  const shell = mk(geo, crust, 0, 2.45, 0, root, true);
  const shape = new THREE.Shape(); shape.absellipse(0, 0, 11.4, 6.6, 0, Math.PI, false); shape.absellipse(0, 0, 11.4, 2.3, Math.PI, TAU, false);
  const dg = new THREE.ShapeGeometry(shape, 48), dp = dg.attributes.position, uv = dg.attributes.uv; for (let i = 0; i < dp.count; i++) uv.setXY(i, (dp.getX(i) + 11.4) / 22.8, (dp.getY(i) + 2.3) / 8.9);
  const crumb = dynTex(1024, 400, crumbDraw);
  const discMat = new THREE.MeshStandardMaterial({ map: crumb.tex, roughness: .85 });
  const disc = mk(dg, discMat, 0, 2.45, .02, root, false);
  const slits = [-6, 0, 6].map((x, i) => { const s = mk(new THREE.SphereGeometry(1, 16, 10), M('#f6e8c6', { roughness: .7 }), x, 2.45 + 7 * Math.sqrt(1 - (x / 12) ** 2) + .05, 0, root, false); s.scale.set(2.9, .26, .62); s.rotation.z = -x * .05; s.rotation.y = .5; return s; });
  return { root, shell, crust, disc, crumb, slits, clip };
}

// ===================================================================================== SET: bench (padaria, manhã dourada)
const bowlGeo = new THREE.LatheGeometry([[0, 0], [2.5, 0], [2.9, .3], [5.2, 1.3], [6.4, 3.3], [6.9, 5.3], [6.6, 5.45], [6.3, 5.2], [6.0, 3.4], [4.9, 1.9], [2.6, 1.1], [0, .95]].map(a => new THREE.Vector2(a[0], a[1])), 72);
const bowl = mk(bowlGeo, new THREE.MeshPhysicalMaterial({ color: COBALT, roughness: .18, clearcoat: 1, clearcoatRoughness: .05, side: THREE.DoubleSide }), 0, 0, 0, sBench);
const bowlStripe = mk(new THREE.TorusGeometry(6.55, .22, 10, 72), M('#fff4dc', { roughness: .3 }), 0, 4.6, 0, sBench, false); bowlStripe.rotation.x = Math.PI / 2;
mk(BOX(140, 70, 2), new THREE.MeshStandardMaterial({ map: brickTex, roughness: .92, color: '#d8c8c0' }), 0, 28, -26, sBench, false);
mk(BOX(96, 2.6, 46), new THREE.MeshStandardMaterial({ map: woodTex, roughness: .6 }), 0, -1.3, 2, sBench);
mk(BOX(96, 1.4, 1.6), M('#5a3a20', { roughness: .7 }), 0, -2.9, 25, sBench, false);
// window + god rays
{
  const win = G(sBench); win.position.set(-24, 27, -24.6);
  mk(BOX(24, 31, 1.4), M('#4a2f1c', { roughness: .6 }), 0, 0, 0, win, false);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(20, 27), glow('#ffe2a0', 2.6)); pane.position.z = .75; win.add(pane);
  mk(BOX(.9, 27, .7), M('#4a2f1c'), 0, 0, 1, win, false); mk(BOX(20, .9, .7), M('#4a2f1c'), 0, 4, 1, win, false); mk(BOX(20, .9, .7), M('#4a2f1c'), 0, -5, 1, win, false);
  for (let i = 0; i < 5; i++) { const ray = new THREE.Mesh(new THREE.PlaneGeometry(5 + i, 70), new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffd9a0', toneMapped: false })); ray.position.set(-14 + i * 4.5, 18, -12 + i * 1.5); ray.rotation.z = .62; ray.rotation.y = .25; ray.userData.i = i; sBench.add(ray); sBench.userData.rays = (sBench.userData.rays || []).concat(ray); }
}
// shelf with jars
{
  mk(BOX(60, 1.2, 5), M('#5a3a20', { roughness: .65 }), 14, 30, -22, sBench, false);
  const cols = ['#e9c46a', '#e76f51', '#8ab17d', '#f4a261', '#c9ada7'];
  for (let i = 0; i < 6; i++) { const h = 7 + (i % 3) * 2, x = -6 + i * 8.5; mk(new THREE.CylinderGeometry(2.6, 2.6, h, 24), new THREE.MeshPhysicalMaterial({ color: '#eaf3f8', roughness: .08, clearcoat: 1, transparent: true, opacity: .32 }), x, 30.6 + h / 2, -22, sBench, false); mk(new THREE.CylinderGeometry(2.3, 2.3, h * .62, 20), M(cols[i % 5], { roughness: .7 }), x, 30.9 + h * .31, -22, sBench, false); }
  for (let i = 0; i < 3; i++) mk(new THREE.CylinderGeometry(.45, .45, 30, 10), M('#7a5230'), 4 + i * 12, 20, -22.5, sBench, false).rotation.x = .0;
}
// props
const sackG = G(sBench); sackG.userData.rest = { p: V(-17, 5.2, -7), rz: .08, ry: .5 };
const sackBody = mk(RBOX(8.6, 11, 4.4, 1.2), new THREE.MeshStandardMaterial({ map: sackTex, roughness: .92 }), 0, 0, 0, sackG, true);
mk(RBOX(8.6, 1.4, 4.4, .6), M('#c9a56a', { roughness: .95 }), 0, 5.6, 0, sackG, false);
const jugG = G(sBench); jugG.userData.rest = { p: V(15.5, 0, -5), rz: 0 };
const jugGeo = new THREE.LatheGeometry([[0, 0], [2.6, 0], [3.1, .5], [3.2, 4], [2.3, 7.2], [2.0, 8.6], [2.5, 9.2], [2.1, 9.15], [1.8, 8.5], [2.0, 7.2], [2.9, 4], [2.8, .9], [0, .8]].map(a => new THREE.Vector2(a[0], a[1])), 40);
mk(jugGeo, new THREE.MeshPhysicalMaterial({ color: '#f1f6f8', roughness: .06, clearcoat: 1, transparent: true, opacity: .35, side: THREE.DoubleSide }), 0, 0, 0, jugG, false);
const jugWater = mk(new THREE.CylinderGeometry(2.7, 2.9, 4.6, 32), new THREE.MeshPhysicalMaterial({ color: WATERC, roughness: .05, clearcoat: 1, transparent: true, opacity: .75 }), 0, 2.6, 0, jugG, false);
mk(new THREE.TorusGeometry(2.1, .32, 10, 24, Math.PI), new THREE.MeshPhysicalMaterial({ color: '#f1f6f8', roughness: .1, clearcoat: 1, transparent: true, opacity: .4 }), 3.1, 5.3, 0, jugG, false).rotation.z = -Math.PI / 2;
const packG = G(sBench); packG.userData.rest = { p: V(12.4, 3.4, 8), rz: .0 };
mk(RBOX(5.4, 7.2, 1.4, .35), new THREE.MeshStandardMaterial({ map: packTex, roughness: .55, metalness: .2 }), 0, 0, 0, packG, true);
mk(RBOX(5.4, .9, 1.5, .25), M('#d0d0d0', { metalness: .6, roughness: .3 }), 0, 3.7, 0, packG, false);
// wooden spoon with granules (macro target of s2)
const spoonG = G(sBench); spoonG.position.set(5.5, .55, 12.5); spoonG.rotation.y = -.3;
mk(new THREE.SphereGeometry(2.2, 28, 16), M('#c88a4a', { roughness: .6 }), 0, 0, 0, spoonG, true).scale.set(1.1, .32, 1.4);
mk(new THREE.CylinderGeometry(.5, .6, 12, 12), M('#c88a4a', { roughness: .6 }), 0, 0, 7.4, spoonG, true).rotation.x = Math.PI / 2;
const granulePool = pool(new THREE.SphereGeometry(.2, 8, 6), new THREE.MeshStandardMaterial({ color: '#b07a3e', roughness: .5 }), 220, spoonG);
{ const r = rng(2); for (let i = 0; i < 220; i++) { const a = r() * TAU, rr = Math.sqrt(r()) * 2.0; granulePool.put(i, Math.cos(a) * rr * 1.05, .3 + (1 - rr / 2.2) * .8 + r() * .15, Math.sin(a) * rr * 1.35, .5 + r() * .5); } granulePool.commit(); }
mk(CYL(4.6, 4.6, 1.0, 40), new THREE.MeshPhysicalMaterial({ color: '#d8cdb8', roughness: .4, clearcoat: .6 }), -9, .5, 10, sBench, false);
// flour spill + pile
const spill = mk(new THREE.CylinderGeometry(1, 1, .08, 40), M('#d9d2c4', { roughness: 1 }), -4, .06, 11, sBench, false); spill.scale.set(5.5, 1, 3);
{ const sp2 = mk(new THREE.CylinderGeometry(1, 1, .08, 30), M('#d9d2c4', { roughness: 1 }), 14, .06, 9, sBench, false); sp2.scale.set(3, 1, 2.2); }
// dough + flour pile + water pool inside bowl
const doughGeo = new THREE.SphereGeometry(1, 80, 56), dpa = doughGeo.attributes.position;
for (let i = 0; i < dpa.count; i++) { const x = dpa.getX(i), y = dpa.getY(i), z = dpa.getZ(i); const n = 1 + .07 * (fbm(x * 2.1 + 5, z * 2.1 + y * 1.3) - .5) + .03 * Math.sin(x * 5 + z * 4); dpa.setXYZ(i, x * n, y * n * (y < 0 ? .5 : 1), z * n); } doughGeo.computeVertexNormals();
const doughMat = new THREE.MeshPhysicalMaterial({ color: '#dfc28f', roughness: .6, sheen: .35, sheenColor: new THREE.Color('#fff0d0'), bumpMap: noiseTex, bumpScale: .9 });
const dough = mk(doughGeo, doughMat, 0, 2.6, 0, sBench, true);
const flourPile = mk(new THREE.SphereGeometry(1, 40, 24), M('#e6dfd0', { roughness: 1 }), 0, 1.15, 0, sBench, true);
const waterPool = mk(new THREE.CylinderGeometry(1, 1, .12, 40), new THREE.MeshPhysicalMaterial({ color: WATERC, roughness: .05, clearcoat: 1, transparent: true, opacity: .8 }), 0, 1.25, 0, sBench, false);
const ghostRing = mk(new THREE.TorusGeometry(3.3, .06, 8, 80), new THREE.MeshBasicMaterial({ color: '#fff4dc', transparent: true, opacity: .8, toneMapped: false }), 0, 2.6, 0, sBench, false); ghostRing.rotation.x = Math.PI / 2;
const flourPool = pool(new THREE.SphereGeometry(.17, 8, 6), M('#e6dfd0', { roughness: 1 }), 190, sBench);
const waterStream = pool(new THREE.SphereGeometry(.2, 10, 8), new THREE.MeshPhysicalMaterial({ color: WATERC, roughness: .04, clearcoat: 1, transparent: true, opacity: .7 }), 170, sBench);
const yeastStream = pool(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshStandardMaterial({ color: '#b07a3e', roughness: .5 }), 120, sBench);
// final loaf on a board
const board = mk(RBOX(34, 1.5, 20, .5), new THREE.MeshStandardMaterial({ map: woodTex, roughness: .55 }), 0, .75, 3, sBench, true);
const loafB = makeLoaf(3, sBench); loafB.root.position.set(0, 1.5, 3); loafB.root.scale.setScalar(.78);
const leviB = makeCell(true, sBench);
// dust motes + steam
const moteN = 140, moteBase = Array.from({ length: moteN }, (_, i) => { const r = rng(i * 7 + 1); return [(r() - .5) * 60, r() * 36, (r() - .5) * 30, r() * 6]; });
const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(moteN * 3), 3));
const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ size: .42, map: softDot, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffe9c0', sizeAttenuation: true })); motes.frustumCulled = false; sBench.add(motes);
const steamN = 90, steamBase = Array.from({ length: steamN }, (_, i) => { const r = rng(i * 13 + 5); return [r() * TAU, r(), r(), r()]; });
const steamGeo = new THREE.BufferGeometry(); steamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(steamN * 3), 3));
const steam = new THREE.Points(steamGeo, new THREE.PointsMaterial({ size: 3.6, map: softDot, transparent: true, opacity: .0, depthWrite: false, color: '#fff3e0', sizeAttenuation: true })); steam.frustumCulled = false; sBench.add(steam);
bokeh(sBench, ['#ffd27a', '#ffb870', '#fff0c8'], [140, 60], 26, -34, -26, [[30, 4, .5], [14, 8, .25]], 11);

// contact shadows (soft dark discs under objects)
const contactTex = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.65)'); gr.addColorStop(.6, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
function contact(parent, x, y, z, rx, rz) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, y + .03, z); m.scale.set(rx, rz, 1); parent.add(m); return m; }
const contactBowl = contact(sBench, 0, 0, 0, 8.4, 8.4), contactSpoon = contact(sBench, 5.5, 0, 12.5, 5, 3.5), contactPack = contact(sBench, 12.4, 0, 8, 3.8, 1.6), contactBoard = contact(sBench, 0, 0, 3, 19, 12);

// ===================================================================================== SET: micro (dentro da massa)
const starchMat = new THREE.MeshPhysicalMaterial({ color: '#e3cfa8', roughness: .38, clearcoat: .5, sheen: .5, sheenColor: new THREE.Color('#fff'), bumpMap: noiseTex, bumpScale: .25 });
const bgGran = []; { const r = rng(44); for (let i = 0; i < 20; i++) { const g = mk(new THREE.SphereGeometry(1, 40, 28), starchMat, (r() - .5) * 150, (r() - .5) * 80 + 4, -34 - r() * 50, sMicro, false); const s = 6 + r() * 10; g.scale.set(s, s * (.8 + r() * .3), s); g.userData = { base: g.position.clone(), s, ph: r() * 6 }; bgGran.push(g); } }
bokeh(sMicro, ['#ffd27a', '#ffb870', '#ffe9c0', '#ff9a6a'], [120, 70], 4, -30, 20, [[60, 3.2, .45], [26, 7, .22]], 31);
const microDust = (() => { const n = 120, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: .5, map: softDot, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffe3b0', sizeAttenuation: true })); pts.frustumCulled = false; sMicro.add(pts); return { geo, n, base: Array.from({ length: n }, (_, i) => { const r = rng(i * 5 + 9); return [(r() - .5) * 70, (r() - .5) * 50, -14 + r() * 40, r() * 6]; }) }; })();
const levi = makeCell(true, sMicro);
const friends = Array.from({ length: 16 }, (_, i) => makeCell(i < 9, sMicro));
const FR = (() => { const r = rng(61); return friends.map((f, i) => { const side = i % 2 ? 1 : -1; return { a: side > 0 ? r() * .6 : Math.PI - r() * .6, rad: 9 + r() * 12, y: (r() - .5) * 20, z: -4 - r() * 26, sc: .45 + r() * .4, ph: r() * 6 }; }); })();
const zSp = Array.from({ length: 6 }, () => sprite(zTex, sMicro, 1.4));
const starchTop = mk(new THREE.SphereGeometry(3.4, 48, 32, 0, TAU, 0, Math.PI / 2), starchMat, 0, 0, 0, sMicro, true), starchBot = mk(new THREE.SphereGeometry(3.4, 48, 32, 0, TAU, Math.PI / 2, Math.PI / 2), starchMat, 0, 0, 0, sMicro, true);
const starchCore = mk(new THREE.SphereGeometry(2.7, 28, 20), glow(SUGAR, 2.2), 0, 0, 0, sMicro, false);
const sugarPool = pool(RBOX(.7, .7, .7, .12), new THREE.MeshPhysicalMaterial({ color: SUGAR, roughness: .2, clearcoat: 1, emissive: '#ff9a00', emissiveIntensity: .75 }), 40, sMicro);
const dropPool = pool(new THREE.SphereGeometry(.6, 20, 14), new THREE.MeshPhysicalMaterial({ color: WATERC, roughness: .03, clearcoat: 1, transparent: true, opacity: .55 }), 16, sMicro);
const gasMat = new THREE.MeshPhysicalMaterial({ color: GASC, roughness: .05, clearcoat: 1, transparent: true, opacity: .42, emissive: '#6ab0ff', emissiveIntensity: .12 });
const gasPool = pool(new THREE.SphereGeometry(1, 24, 18), gasMat, 72, sMicro);
const popPool = pool(new THREE.TorusGeometry(1, .05, 6, 24), new THREE.MeshBasicMaterial({ color: '#dff4ff', transparent: true, opacity: .85, toneMapped: false }), 40, sMicro);
// ceiling film + gold net lines (s6)
const film = mk(new THREE.PlaneGeometry(90, 64), new THREE.MeshPhysicalMaterial({ color: '#ffe9b8', roughness: .2, clearcoat: 1, transparent: true, opacity: .0, side: THREE.DoubleSide, depthWrite: false }), 0, 17, -8, sMicro, false); film.rotation.x = Math.PI / 2;
const netLines = (() => { const pts = []; for (let i = -6; i <= 6; i++) { pts.push(V(i * 7, 0, -36), V(i * 7, 0, 28)); } for (let j = -9; j <= 4; j++) { pts.push(V(-45, 0, j * 7), V(45, 0, j * 7)); } const g = new THREE.BufferGeometry().setFromPoints(pts); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(1.8), transparent: true, opacity: 0, toneMapped: false })); l.position.set(0, 17, -8); sMicro.add(l); return l; })();
const heartSp = sprite(heartTex, sMicro, 2);

// ===================================================================================== SET: net (rede de glúten)
const NODES = (() => { const r = rng(88), pts = []; while (pts.length < 52) { const p = V((r() - .5) * 2, (r() - .5) * 2, (r() - .5) * 2); if (p.length() <= 1 && p.length() > .12) pts.push(p.multiplyScalar(11)); } return pts; })();
const EDGES = (() => { const E = new Set(), out = []; NODES.forEach((p, i) => { NODES.map((q, j) => [j, p.distanceTo(q)]).filter(a => a[0] !== i).sort((a, b) => a[1] - b[1]).slice(0, 3).forEach(([j]) => { const k = Math.min(i, j) + '-' + Math.max(i, j); if (!E.has(k)) { E.add(k); out.push([i, j]); } }); }); return out; })();
const strandIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshPhysicalMaterial({ color: '#ffe6a0', roughness: .3, clearcoat: .9, emissive: '#ff9a20', emissiveIntensity: .35 }), EDGES.length);
strandIM.frustumCulled = false; sNet.add(strandIM);
const beadPool = pool(new THREE.SphereGeometry(.55, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#fff3c4', roughness: .3, clearcoat: .8 }), NODES.length, sNet);
NODES.forEach((_, i) => beadPool.col(i, i % 3 === 0 ? '#ffd27a' : i % 3 === 1 ? '#fff3c4' : '#ffb870'));
const protPool = pool(new THREE.TorusKnotGeometry(.5, .16, 40, 8, 2, 3), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .3, clearcoat: .8 }), 18, sNet);
for (let i = 0; i < 18; i++) protPool.col(i, ['#fff3c4', '#ffd8a0', '#ffe9b8'][i % 3]);
const gasBall = mk(new THREE.SphereGeometry(1, 48, 36), new THREE.MeshPhysicalMaterial({ color: GASC, roughness: .04, clearcoat: 1, transparent: true, opacity: .4, emissive: '#6ab0ff', emissiveIntensity: .22 }), 0, 0, 0, sNet, false);
const skin = mk(new THREE.SphereGeometry(1, 48, 36), new THREE.MeshPhysicalMaterial({ color: '#ffe9b8', roughness: .15, clearcoat: 1, transparent: true, opacity: .0, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, sNet, false);
const balloonSp = sprite(balloonTex, sNet, 6);
const skinTone = new THREE.Color();
function makeHand(side) {
  const g = G(sNet), skinM = new THREE.MeshPhysicalMaterial({ color: '#e8b48a', roughness: .5, clearcoat: .15, sheen: .6, sheenColor: new THREE.Color('#ffd0b0') });
  mk(RBOX(3.6, 4.4, 1.5, .7), skinM, 0, 0, 0, g, true);
  [[-1.3, 3, 1.6], [-.45, 3.5, 1.8], [.45, 3.4, 1.7], [1.3, 2.9, 1.5]].forEach(([x, y, h]) => mk(new THREE.CapsuleGeometry(.42, h, 6, 12), skinM, x, y, 0, g, true));
  const th = mk(new THREE.CapsuleGeometry(.5, 1.5, 6, 12), skinM, side * -2.1, 0, 0, g, true); th.rotation.z = side * 1.0;
  g.visible = false; return g;
}
const handL = makeHand(1), handR = makeHand(-1);
const blockMat = new THREE.MeshPhysicalMaterial({ color: '#fff0cc', roughness: .25, clearcoat: .6, transparent: true, opacity: 0, depthWrite: false });
const doughBlock = mk(RBOX(40, 30, 26, 3), blockMat, 0, 0, 0, sNet, false);
const blkBub = pool(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshPhysicalMaterial({ color: '#fffaf0', roughness: .15, clearcoat: 1, transparent: true, opacity: .0, depthWrite: false }), 150, sNet);
const BB = (() => { const r = rng(17), a = []; while (a.length < 150) { const q = [(r() - .5) * 36, (r() - .5) * 26, (r() - .5) * 22, .6 + r() * 1.6]; if (Math.hypot(q[0], q[1], q[2]) > 15) a.push(q); } return a; })();
const kneadBlob = mk(new THREE.SphereGeometry(1, 48, 36), new THREE.MeshPhysicalMaterial({ color: '#d9bd8a', roughness: .6, sheen: .3, sheenColor: new THREE.Color('#fff0d0'), bumpMap: noiseTex, bumpScale: 1.0 }), 0, 0, 0, sNet, true);
bokeh(sNet, ['#ffd27a', '#ffb870', '#ffe9c0'], [140, 80], 0, -40, -10, [[40, 4, .35], [14, 9, .2]], 47);
const netLevi = makeCell(true, sNet);
const sugarSp = sprite(heartTex, sNet, 1);

// ===================================================================================== SET: oven (forno)
const OVEN_BOX = mk(new THREE.BoxGeometry(200, 90, 150), new THREE.MeshStandardMaterial({ color: '#3a3430', roughness: .45, metalness: .75, side: THREE.BackSide }), 0, 24, -20, sOven, false);
const coilMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(FLAME).multiplyScalar(2.4), toneMapped: false });
function coil(y, zspan, zc) { const pts = []; for (let i = 0; i <= 80; i++) { const u = i / 80; pts.push(V(-42 + u * 84, y, Math.sin(u * 22) * zspan)); } return mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, .5, 8, false), coilMat, 0, 0, zc, sOven, false); }
const coilTop = coil(38, 24, -8), coilBot = coil(-12, 8, -22);
const backGlow = mk(new THREE.PlaneGeometry(190, 110), new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h * .55, 4, w / 2, h * .55, w * .62); gr.addColorStop(0, 'rgba(255,150,60,1)'); gr.addColorStop(.45, 'rgba(150,60,20,1)'); gr.addColorStop(1, 'rgba(25,12,8,1)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), toneMapped: false, color: new THREE.Color(.7, .7, .7) }), 0, 16, -62, sOven, false);
const tray = mk(RBOX(44, .7, 28, .2), new THREE.MeshStandardMaterial({ color: '#4a4642', roughness: .4, metalness: .9 }), 0, -.4, 0, sOven, true);
const loafO = makeLoaf(0, sOven); loafO.root.scale.setScalar(.58);
// full (outside) loaf for the crust close-up
const loafFull = (() => { const l = makeLoaf(999, sOven); l.root.scale.setScalar(.58); l.disc.visible = false; return l; })();
loafFull.crust.clippingPlanes = [];
const ovenLights = [0, 1, 2].map(i => { const l = new THREE.PointLight('#ff8a3a', 0, 90, 1.5); l.position.set(-22 + i * 22, 30, 12); sOven.add(l); return l; });
const thermo = (() => { const g = G(sOven); const tube = mk(new THREE.CylinderGeometry(.9, .9, 14, 20), new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .05, clearcoat: 1, transparent: true, opacity: .3 }), 0, 0, 0, g, false); const bulb = mk(new THREE.SphereGeometry(1.7, 24, 18), M('#ff3b2e', { roughness: .25, clearcoat: 1, emissive: '#ff2a10', emissiveIntensity: .5 }), 0, -7.6, 0, g, false); const fill = mk(new THREE.CylinderGeometry(.55, .55, 1, 16), M('#ff3b2e', { emissive: '#ff2a10', emissiveIntensity: .6 }), 0, -7, 0, g, false); g.visible = false; return { g, fill, bulb }; })();
const tempTex = dynTex(256, 128, (g, w, h, txt) => { g.clearRect(0, 0, w, h); g.font = '900 96px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 22; g.strokeStyle = '#1a1a1a'; g.strokeText(txt, w / 2, h / 2 + 4); g.fillStyle = '#fff'; g.fillText(txt, w / 2, h / 2 + 4); });
const tempSp = sprite(tempTex.tex, sOven, 1); tempSp.scale.set(10, 5, 1);
const leviO = makeCell(true, sOven);
const reactPool1 = pool(RBOX(.95, .95, .95, .16), new THREE.MeshPhysicalMaterial({ color: SUGAR, emissive: '#ff9a00', emissiveIntensity: .7, clearcoat: 1 }), 28, sOven);
const reactPool2 = pool(new THREE.SphereGeometry(.65, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#dfeaff', roughness: .3, clearcoat: .8, emissive: '#3a5aff', emissiveIntensity: .2 }), 28, sOven);
const brownSpots = Array.from({ length: 10 }, () => { const s = sprite(softDot, sOven, 4); s.material.color.set('#ff7a1f'); s.material.opacity = 0; return s; });
const steamO = (() => { const n = 70, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 3.2, map: softDot, transparent: true, opacity: 0, depthWrite: false, color: '#ffe6c8', sizeAttenuation: true })); pts.frustumCulled = false; sOven.add(pts); return { geo, n, pts }; })();
bokeh(sOven, ['#ff9a4a', '#ffb870', '#ffd09a'], [110, 50], 12, -60, -30, [[20, 5, .4]], 71);

// ===================================================================================== timeline
const ORDER = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12'];
const SHOT = { s1: 'bench', s2: 'bench', s3: 'micro', s4: 'micro', s5: 'micro', s6: 'micro', s7: 'net', s8: 'net', s9: 'oven', s10: 'oven', s11: 'oven', s12: 'bench' };
function lineOf(t) { let cur = 's1'; for (const id of ORDER) if (t >= S(id) - (id === 's1' ? 99 : 0)) cur = id; return cur; }
const CUTS = [{ t: S('s3'), k: 'dive' }, { t: S('s4'), k: 'whip', d: 1 }, { t: S('s5'), k: 'whip', d: -1 }, { t: S('s6'), k: 'whip', d: 1 }, { t: S('s7'), k: 'dive' }, { t: S('s9'), k: 'whip', d: -1 }, { t: S('s11'), k: 'whip', d: 1 }, { t: S('s12'), k: 'dive' }];
const DOFK = { bench: 1, micro: .95, net: .98, oven: 1, crust: 1 }, DOFA = { bench: .0007, micro: .0016, net: .0013, oven: .0010, crust: .0016 };
const SKY = { bench: ['#2a1a10', '#7a4a28'], micro: ['#2a140a', '#8a4a20'], net: ['#26120a', '#8a4a1e'], oven: ['#0a0504', '#1a0a04'] };
const SUNS = { bench: [V(-42, 46, 34), '#ffcf9a', 3.2], micro: [V(30, 42, 40), '#ffd9b0', 1.8], net: [V(30, 42, 40), '#ffd9b0', 1.8], oven: [V(10, 40, 40), '#ff9a50', .9] };
const wpt = (setName, x, y, z) => () => V(O(setName).x + x, y, z);
const anim = {}; // scratch

// ----- labels (HTML overlays anchored to 3D points)
label('DOBRA DE TAMANHO', wpt('bench', 0, 9.5, 0), Wd('s1', 'dobra') - .1, S('s2') - .1, { big: true, rot: -3 });
label('FERMENTO', wpt('bench', 12.4, 9.8, 8), S('s2') + .1, Wd('s2', 'milhões') - .1, { big: true, rot: 3 });
label('LEVEDURAS', wpt('bench', 5.5, 5.2, 12.5), Wd('s2', 'leveduras') - .1, S('s3') - .1, { big: true });
label('DORMINDO', wpt('micro', 0, 9, 0), S('s3') + .3, Wd('s3', 'com') - .05, { rot: -3 });
label('ÁGUA MORNA', wpt('micro', 0, 11.6, 0), Wd('s3', 'com') - .05, Wd('s3', 'acordam') - .1, { big: true, rot: 3 });
label('FOME!', wpt('micro', 0, 9.6, 0), Wd('s3', 'fome') - .1, S('s4') - .1, { big: true, rot: -4 });
label('AÇÚCAR', wpt('micro', -3.4, 8.6, 0), Wd('s4', 'açúcar') - .05, S('s5') - .1, { big: true, rot: 4 });
label('FARINHA', wpt('micro', -3.4, .8, 0), Wd('s4', 'farinha') - .05, S('s5') - .1, { rot: -3 });
label('GÁS', wpt('micro', 0, 11, 0), Wd('s5', 'gás') - .05, Wd('s5', 'carbônico') - .05, { big: true });
label('CO₂', wpt('micro', 4, 12.4, 0), Wd('s5', 'carbônico') - .05, S('s6') - .1, { big: true, rot: -4 });
label('ESCAPA!', wpt('micro', 0, 8, 0), Wd('s6', 'solto') - .05, Wd('s6', 'ele') - .1, { big: true, rot: 4 });
label('PRESO', wpt('micro', 0, 7, 0), Wd('s6', 'preso') - .1, S('s7') - .1, { big: true, rot: -3 });
label('SOVAR', wpt('net', 0, 13.5, 0), Wd('s7', 'sova') - .05, Wd('s7', 'proteínas') - .1, { big: true, rot: 3 });
label('PROTEÍNAS', wpt('net', 0, 13.5, 0), Wd('s7', 'proteínas') - .05, Wd('s7', 'glúten') - .1, { big: true, rot: -3 });
label('GLÚTEN', wpt('net', 0, 13.5, 0), Wd('s7', 'glúten') - .05, Wd('s7', 'rede') - .1, { big: true, rot: 3 });
label('REDE ELÁSTICA', wpt('net', 0, 13.5, 0), Wd('s7', 'rede') - .05, S('s8') - .1, { big: true, rot: -3 });
label('GÁS EMPURRA', wpt('net', 0, 12.5, 0), Wd('s8', 'gás') - .05, Wd('s8', 'estica') - .1, { big: true });
label('ESTICA!', wpt('net', 5, 9, 0), Wd('s8', 'estica') - .05, Wd('s8', 'infla') - .45, { big: true, rot: 4 });
label('2×', wpt('net', 0, 18, 0), Wd('s8', 'infla') - .1, S('s9') - .1, { big: true, rot: -4 });
label('CALOR', wpt('oven', 0, 12, 0), Wd('s9', 'calor') - .05, Wd('s9', 'expandir') - .1, { big: true, rot: 3 });
label('GÁS SE EXPANDE', wpt('oven', 0, 12, 0), Wd('s9', 'expandir') - .1, S('s10') - .1, { big: true, rot: -3 });
label('60 °C', wpt('oven', -12, 12, 6), Wd('s10', 'sessenta') - .05, Wd('s10', 'leveduras') - .2, { big: true, rot: 3 });
label('FIRMA', wpt('oven', 0, 11, 0), Wd('s10', 'firma') - .1, S('s11') - .1, { big: true, rot: -4 });
label('AÇÚCAR', wpt('oven', -7, 11, 4), Wd('s11', 'açúcar') - .05, Wd('s11', 'proteína') - .05, { rot: -3 });
label('PROTEÍNA', wpt('oven', 7, 11, 4), Wd('s11', 'proteína') - .05, Wd('s11', 'reagem') - .05, { rot: 3 });
label('REAGEM', wpt('oven', 0, 11.5, 4), Wd('s11', 'reagem') - .05, Wd('s11', 'crosta') - .05, { big: true });
label('CROSTA', wpt('oven', 0, 12, 4), Wd('s11', 'crosta') - .05, S('s12') - .1, { big: true, rot: -3 });
label('SERES VIVOS', wpt('bench', -2, 17.2, 3), Wd('s12', 'seres') - .1, Wd('s12', 'rede') - .1, { big: true, rot: 3 });
label('REDE + GÁS', wpt('bench', 0, 17.2, 3), Wd('s12', 'rede') - .05, DUR - .15, { big: true, rot: -3 });

// ----- helpers
const flourMouth = V(), waterMouth = V(), yeastMouth = V();
function stream(pl, n, mouth, t, t0, t1, rate, vx, jit, surfY, sc, life = .6, gg = 60) {
  const fade = sstep(t0, t0 + .25, t) * (1 - sstep(t1 - .25, t1, t));
  for (let i = 0; i < n; i++) {
    if (fade < .01) { pl.hide(i); continue; }
    const ph = (t * rate + i / n) % 1, tau = ph * life;
    const x = mouth.x + vx * tau + (hash2(i, 1) - .5) * jit, y = mouth.y - .5 * gg * tau * tau, z = mouth.z + (hash2(i, 2) - .5) * jit;
    if (y < surfY) { pl.hide(i); continue; }
    pl.put(i, x, y, z, sc * (.7 + hash2(i, 5) * .6) * fade);
  }
  pl.commit();
}
function pourPose(g, t, ta, tb, pose, rz, ry0 = 0) {
  const k = eio(P(t, ta, ta + .6)) * (1 - eio(P(t, tb - .6, tb)));
  g.position.lerpVectors(g.userData.rest.p, pose, k); g.rotation.set(0, lerp(g.userData.rest.ry ?? ry0, 0, k), lerp(g.userData.rest.rz ?? 0, rz, k) + Math.sin(t * 15) * .03 * k);
  return k;
}
function lighting(sn) {
  const [off, col, inten] = SUNS[sn]; SUN_OFF.copy(off); sun.color.set(col); sun.intensity = inten;
}

// ===================================================================================== SHOT: bench
function benchShot(t, ln) {
  const ox = 0; const end = ln === 's12';
  hemi.intensity = 1.05; hemi.color.set('#ffe9d0'); hemi.groundColor.set('#6a4a30');
  sBench.userData.rays.forEach((r, i) => { r.material.opacity = (.13 + .05 * Math.sin(t * .8 + i * 1.7)) * (end ? 1.1 : 1); });
  // motes
  const mp = moteGeo.attributes.position; for (let i = 0; i < moteN; i++) { const b = moteBase[i]; mp.setXYZ(i, b[0] + Math.sin(t * .3 + b[3]) * 2, (b[1] + t * .35 * (.4 + b[3] / 6)) % 36, b[2] + Math.cos(t * .25 + b[3]) * 1.6); } mp.needsUpdate = true;
  // props rest + poses
  sackG.rotation.set(0, .5, .08); sackG.position.copy(sackG.userData.rest.p); jugG.position.copy(jugG.userData.rest.p); jugG.rotation.set(0, 0, 0); packG.position.copy(packG.userData.rest.p); packG.rotation.set(0, .22, 0);
  bowl.visible = bowlStripe.visible = contactBowl.visible = !end; board.visible = loafB.root.visible = contactBoard.visible = end; leviB.root.visible = end;
  sackG.visible = jugG.visible = ln === 's1'; spill.visible = !end;
  if (!end) {
    const sk = pourPose(sackG, t, .5, 3.1, V(-4.2, 14, 0), -2.05); sackG.userData.k = sk;
    sackG.updateMatrixWorld(); flourMouth.copy(sackG.localToWorld(V(0, 5.6, 0)));
    const jk = pourPose(jugG, t, 1.5, 3.7, V(9.6, 14, 0), 2.1);
    jugG.updateMatrixWorld(); waterMouth.copy(jugG.localToWorld(V(0, 9.3, 0)));
    jugWater.scale.y = 1 - .6 * eio(P(t, 1.8, 3.4));
    const pk = pourPose(packG, t, 2.5, 4.1, V(3.8, 13.2, 2), 2.3); packG.updateMatrixWorld(); yeastMouth.copy(packG.localToWorld(V(0, 3.7, 0)));
    if (ln === 's1') {
      stream(flourPool, 190, flourMouth, t, .95, 2.7, 3.4, .2, .9, 1.3 + 1.6 * P(t, .95, 2.6), 1);
      stream(waterStream, 170, waterMouth, t, 1.95, 3.3, 3.0, -.1, .35, 1.5, 1);
      stream(yeastStream, 120, yeastMouth, t, 2.9, 3.8, 3.0, -.3, .7, 2.6, 1);
    } else { flourPool.im.visible = waterStream.im.visible = yeastStream.im.visible = false; }
    flourPool.im.visible = waterStream.im.visible = yeastStream.im.visible = ln === 's1';
    // pile → dough
    const gr = eo(P(t, .95, 2.6)), toDough = eo(P(t, 3.0, 3.45)), dbl = elastic(P(t, Wd('s1', 'dobra') - .1, Wd('s1', 'dobra') + .85));
    flourPile.visible = t < 3.5; flourPile.scale.set(4.9 * gr, 1.7 * gr * (1 - toDough), 4.9 * gr * (1 - toDough * .8)); flourPile.position.y = 1.0 + .0;
    waterPool.visible = t < 3.6; waterPool.scale.set(5.2 * eo(P(t, 1.95, 3.1)) * (1 - toDough) + .001, 1, 5.2 * eo(P(t, 1.95, 3.1)) * (1 - toDough) + .001);
    const r0 = 3.25 * back(P(t, 3.0, 3.5)), r1 = r0 * lerp(1, 1.265, dbl);
    dough.visible = t >= 3.0; const wob = 1 + .03 * Math.sin(t * 9) * (1 - P(t, 3.3, 4.2)); dough.scale.set(r1 * wob, r1 / wob, r1 * wob); dough.position.y = 1.2 + r1 * .72;
    const gh = win(t, Wd('s1', 'dobra') + .5, S('s2') + .4, .3); ghostRing.visible = gh > .01; ghostRing.scale.setScalar(4.7 / 3.3 * (1 + .015 * Math.sin(t * 6))); ghostRing.material.opacity = .9 * gh; ghostRing.position.y = 1.2 + 1.72 * 3.25;
    // camera
    if (ln === 's1') { const e = eio(u1(t, 's1')); setCam(V(lerp(9, 3.5, e), lerp(19, 14.5, e), lerp(41, 31, e)), V(lerp(0, .5, e), lerp(5, 5.2, e), 0), 46); }
    if (ln === 's2') {
      const u = P(t, S('s2'), S('s3')), a = eio(P(u, 0, .55)), b = eio(P(u, .45, 1));
      setCam(V(lerp(lerp(3.5, 12, a), 7.4, b), lerp(lerp(14.5, 9, a), 3.6, b), lerp(lerp(31, 28, a), 19.5, b)), V(lerp(lerp(.5, 8.4, a), 5.6, b), lerp(lerp(5.2, 3.4, a), 1.2, b), lerp(lerp(0, 8, a), 12.5, b)), lerp(lerp(46, 42, a), 36, b));
    }
  }
  steam.visible = end;
  if (end) {
    const k = P(t, S('s12'), S('s12') + 1.2);
    loafB.crust.color.set('#c98a3e'); loafB.crumb.draw({ sc: 1.1, firm: 1, cook: 1, seed: 12 }); loafB.slits.forEach(s => s.material.color.set('#f1dcae'));
    const hk = pop(t, S('s12') + .15, .5), beat = t * 100 / 60 * Math.PI;
    applyCell(leviB, { vis: hk > .01, pos: V(-.5, 10.4 + Math.abs(Math.sin(beat)) * .6 * hk, 4.2), s: 1.0 * hk, mood: 'joy', ry: .15 + Math.sin(beat * .5) * .25, rz: Math.sin(beat) * .12, sq: 1 + .08 * Math.cos(beat * 2), ph: 1, flush: 1, hat: true, open: .5 }, t);
    for (let i = 0; i < steamN; i++) { const b = steamBase[i], life = (t * .3 + b[1]) % 1, r = 1.5 + b[2] * 3 * life; steamGeo.attributes.position.setXYZ(i, Math.cos(b[0] + t * .3) * r - 1, 7 + life * 16, 3 + Math.sin(b[0] + t * .3) * r * .7); } steamGeo.attributes.position.needsUpdate = true; steam.material.opacity = .22 * sstep(0, 1, k);
    const e = eio(P(t, S('s12'), DUR)); setCam(V(lerp(2, 5, e), lerp(11.5, 15.5, e), lerp(37, 49, e)), V(0, lerp(7.2, 7.8, e), 3), 44);
  }
}
const u1 = (t, id) => P(t, S(id), E(id) + .2);

// ===================================================================================== SHOT: micro
const starchMatF = starchMat.clone(); starchMatF.emissive = new THREE.Color('#ffb020'); starchMatF.emissiveIntensity = 0; starchTop.material = starchMatF; starchBot.material = starchMatF;
const xSp = sprite(xTex2, sMicro, 1), lockSp = sprite(lockTex, sMicro, 1);
const T_NET = 26.5, Y_CEIL = 16.3;
const LEVI_P = V(3.4, 2.8, 0);
const bubSeed = Array.from({ length: 72 }, (_, i) => ({ e: i % 6, t0: 20.5 + Math.floor(i / 6) * .55 + (i % 6) * .09 + hash2(i, 9) * .15, v: 3.0 + hash2(i, 3) * 1.6, r: .55 + hash2(i, 4) * .55, ph: hash2(i, 8) * 6 }));
bubSeed[0].t0 = 21.8; bubSeed[0].r = 1.5; bubSeed[0].e = 0;
function microShot(t, ln) {
  const ox = 300, sn = 'micro';
  hemi.intensity = 1.5; hemi.color.set('#ffe0bb'); hemi.groundColor.set('#6a3a1e');
  camLight.position.set(ox + 5, 10, 22); camLight.intensity = 90; camLight.distance = 90; camLight.color.set('#ffe6c8');
  bgGran.forEach(g => g.position.set(g.userData.base.x + Math.sin(t * .15 + g.userData.ph) * 2.5, g.userData.base.y + Math.cos(t * .12 + g.userData.ph) * 2, g.userData.base.z));
  const dp = microDust.geo.attributes.position; for (let i = 0; i < microDust.n; i++) { const b = microDust.base[i]; dp.setXYZ(i, b[0] + Math.sin(t * .3 + b[3]) * 3, b[1] + Math.cos(t * .27 + b[3]) * 2 + (t * .6 * (.3 + b[3] / 8)) % 4, b[2]); } dp.needsUpdate = true;
  const s3 = ln === 's3', s4 = ln === 's4', s5 = ln === 's5', s6 = ln === 's6';
  const tw = Wd('s3', 'com');
  // cells
  const wake = eo(P(t, 14.3, 15.4)), fl = eo(P(t, 15.0, 16.4)), hungry = t > 14.9;
  const lp = s3 ? V(0, 2.2, 0) : LEVI_P.clone();
  const chew = (t > 19.0 && t < 22.2) ? .3 + .3 * Math.sin(t * 9.5) : 0;
  const mood = t < 14.9 ? 'sleep' : t < 16.9 ? 'hungry' : (t > 19.0 && t < 22.2) ? 'eat' : t < 19.0 ? 'happy' : 'joy';
  const grow = 1 + .28 * wake + .12 * eo(P(t, 21, 23));
  const growl = (t > 15.55 && t < 16.4) ? 1 + .09 * Math.sin((t - 15.55) * 38) : 1;
  const base = s3 ? 1.15 : 1.05;
  applyCell(levi, { vis: true, pos: lp.clone().add(V(0, Math.sin(t * 1.6) * .25, 0)), s: base * grow, dry: 1 - wake, flush: fl * .9, mood, open: mood === 'eat' ? chew + .1 : mood === 'hungry' ? .55 : mood === 'joy' ? .5 : undefined, ry: s3 ? .0 + Math.sin(t * .7) * .12 : s4 ? -.6 : s5 ? -.2 + Math.sin(t * .8) * .2 : -.1, rz: Math.sin(t * 2.1) * .05 * wake, sq: (1 + .04 * Math.sin(t * 3)) * growl * (1 + (mood === 'eat' ? .03 * Math.sin(t * 9.5) : 0)), px: s4 ? -.12 : 0, py: 0, ph: 0, glow: .5 * fl }, t);
  friends.forEach((f, i) => { const q = FR[i]; const dr = 1 - eo(P(t, 14.0 + (i % 5) * .13, 15.2 + (i % 5) * .13)); const x = Math.cos(q.a + t * .04) * q.rad, y = q.y + Math.sin(t * .6 + q.ph) * .8; applyCell(f, { vis: true, pos: V(x, y, q.z), s: q.sc * (1 + .25 * (1 - dr)), dry: dr, flush: fl * .8, mood: t < 14.9 + (i % 4) * .1 ? 'sleep' : 'happy', ph: q.ph, ry: -x * .02 + .2, rz: Math.sin(t + q.ph) * .08, sq: 1 + .04 * Math.sin(t * 2.5 + q.ph) }, t); });
  // z z z
  zSp.forEach((z, i) => { const a = i < 3 ? lp.clone().add(V(1.3 + i * .4, 3.2, 1)) : friends[i - 3].root.position.clone().add(V(1.0, 2.6, 2)); const f = (t * .45 + i / 6) % 1; const on = (1 - sstep(14.3, 15.0, t)); z.visible = on > .01 && s3; z.position.copy(a).add(V(f * 1.6, f * 3.6, 0)); z.scale.setScalar(1.1 * (.5 + f * .8)); z.material.opacity = on * Math.sin(f * Math.PI); });
  // water drops
  for (let i = 0; i < 16; i++) { const t0 = 13.35 + i * .115, tt = t - t0, tx = i % 4 === 0 ? (hash2(i, 1) - .5) * 1.6 : (hash2(i, 2) - .5) * 17, ty = i % 4 === 0 ? 3.2 : 1 + hash2(i, 6) * 6, tz = i % 4 === 0 ? 1.2 : (hash2(i, 7) - .5) * 12 - 4; if (!s3 || tt < 0 || tt > 2) { dropPool.hide(i); continue; } const y = 28 - 24 * tt - 14 * tt * tt * .0; const land = (28 - ty) / 24; if (tt < land) dropPool.put(i, tx, y, tz, .9, 0, 0, 0, 1.25 + tt * .0, .9); else { const k = (tt - land) / .35; if (k > 1) dropPool.hide(i); else dropPool.put(i, tx, ty, tz, .9 * (1 + k * 1.4), 0, 0, 0, .9 * (1 - k * .85), .9 * (1 + k * 1.4)); } }
  dropPool.commit(); dropPool.im.visible = s3;
  // starch granule + sugar
  const gP = V(-3.6, 4.3, 0), sep = eo(P(t, 18.1, 19.0)), gv = (s4 || s5);
  starchTop.visible = starchBot.visible = starchCore.visible = gv;
  starchMatF.emissiveIntensity = (1 - sep) * (.2 + .25 * Math.sin(t * 6)) * sstep(17.3, 17.7, t);
  starchTop.position.set(gP.x, gP.y + sep * 2.6, gP.z); starchTop.rotation.z = -sep * .6; starchBot.position.set(gP.x, gP.y - sep * 1.3, gP.z); starchBot.rotation.z = sep * .5;
  starchTop.scale.setScalar(.78); starchBot.scale.setScalar(.78); starchCore.position.copy(gP); starchCore.scale.setScalar(Math.max(.001, sep * .8 * (1 - .8 * P(t, 19.6, 21.5)))); starchCore.visible = gv && sep > .02;
  const lm = lp.clone().add(V(0, -.7, 2.7));
  for (let j = 0; j < 40; j++) {
    const t0 = 18.4 + j * .035, u = (t - t0) / 1.15;
    if (!gv || u < 0 || u > 1) { sugarPool.hide(j); continue; }
    const a = gP.clone().add(V((hash2(j, 3) - .5) * 1.2, (hash2(j, 4) - .5) * 1.2, (hash2(j, 5) - .2) * 1.5)), c = a.clone().lerp(lm, .5).add(V(0, 5 + hash2(j, 6) * 2, 1));
    const e = eio(u), p = a.clone().multiplyScalar((1 - e) * (1 - e)).add(c.clone().multiplyScalar(2 * e * (1 - e))).add(lm.clone().multiplyScalar(e * e));
    sugarPool.put(j, p.x, p.y, p.z, 1 - .5 * e * e, t * 4 + j, t * 5 + j * 2, t * 3, null, null);
  }
  sugarPool.commit(); sugarPool.im.visible = gv;
  // co2 bubbles
  const ceilK = sstep(T_NET - .6, T_NET + .5, t);
  for (let i = 0; i < 72; i++) {
    const b = bubSeed[i], tau = t - b.t0; if (!(s5 || s6) || tau < 0) { gasPool.hide(i); popPool.hide(i); continue; }
    const em = b.e === 0 ? lp.clone().add(V(.4, .2, 2.0)) : friends[b.e - 1].root.position.clone().add(V(0, .6, 2));
    const x0 = em.x + (b.e === 0 ? 0 : 0), y0 = em.y, rad = b.r * back(P(tau, 0, .5)), x = x0 + Math.sin(t * 1.3 + b.ph) * (.7 + tau * .12), z = em.z + Math.cos(t * 1.1 + b.ph) * .8 + tau * .15;
    const ta = b.t0 + (Y_CEIL - y0) / b.v; let y = y0 + b.v * tau, sy = 1;
    if (ta < T_NET) { if (t > ta) { gasPool.hide(i); const k = (t - ta) / .38; if (k < 1) popPool.put(i, x, Y_CEIL, z, b.r * (1.2 + 2.6 * k) * (1 - k * .7), -1.1, 0, 0); else popPool.hide(i); continue; } popPool.hide(i); }
    else { popPool.hide(i); if (y > Y_CEIL - rad * .8) { y = Y_CEIL - rad * .8; sy = .78; } }
    gasPool.put(i, x, y, z, rad, 0, 0, 0, rad * sy, rad);
  }
  gasPool.commit(); popPool.commit(); gasPool.im.visible = popPool.im.visible = s5 || s6;
  film.material.opacity = .16 * sstep(23.9, 24.6, t) * (s6 ? 1 : 0); film.position.y = 17 + Math.sin(t * 3) * .12;
  netLines.material.opacity = .85 * ceilK * (s6 ? 1 : 0) * (.8 + .2 * Math.sin(t * 5)); netLines.visible = s6 && ceilK > .01;
  const xk = s6 ? pop(t, Wd('s6', 'crescer') - .1, .4) * (1 - sstep(26.0, 26.3, t)) : 0; xSp.visible = xk > .01; xSp.position.set(-1, 11.5, 2); xSp.scale.setScalar(5 * xk); xSp.material.rotation = Math.sin(t * 5) * .1;
  const lk = s6 ? pop(t, Wd('s6', 'preso') - .15, .45) : 0; lockSp.visible = lk > .01; lockSp.position.set(0, 12.5, 4); lockSp.scale.setScalar(5.2 * lk); lockSp.material.rotation = Math.sin(t * 6) * .12;
  heartSp.visible = false;
  // cameras
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1]));
  if (s3) setCam(V(ox + lerp(-5, 1.5, eio(u)), lerp(4, 5, u), lerp(32, 25, eio(u))), V(ox, 3.2, 0), 46);
  if (s4) setCam(V(ox + lerp(4, .5, eio(u)), lerp(5, 6, u), lerp(31, 26, eio(u))), V(ox + .2, 3.6, 0), 48);
  if (s5) { const a = lerp(-.45, .25, u); setCam(V(ox + 3.4 + Math.sin(a) * 24, lerp(3, 8.5, eio(u)), Math.cos(a) * 24), V(ox + 2.2, lerp(3.6, 8.5, eio(u)), 0), 50); }
  if (s6) setCam(V(ox + lerp(-5, 2.5, eio(u)), lerp(4, 11.5, eio(u)), lerp(38, 33, u)), V(ox + 1, lerp(6.5, 12, eio(u)), 0), 52);
}

// ===================================================================================== SHOT: net
const bump = (t, c, w) => Math.exp(-Math.pow((t - c) / w, 2));
const NP = NODES.map(p => p.clone()), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = V(0, 1, 0);
const protBase = Array.from({ length: 18 }, (_, i) => V((hash2(i, 31) - .5) * 20, (hash2(i, 32) - .5) * 14, (hash2(i, 33) - .5) * 14));
function netShot(t, ln) {
  const ox = 600; const s7 = ln === 's7', s8 = ln === 's8';
  hemi.intensity = 1.5; hemi.color.set('#ffe0bb'); hemi.groundColor.set('#6a3a1e');
  camLight.position.set(ox + 6, 12, 26); camLight.intensity = 110; camLight.distance = 110; camLight.color.set('#ffe6c8');
  const pr = bump(t, 28.78, .22) + bump(t, 29.46, .22);
  const R = 5.6 * eio(P(t, 33.65, 36.4)) + (t > 33.6 ? .12 * Math.sin(t * 7) * eo(P(t, 33.7, 34.4)) : 0);
  const elas = sstep(32.0, 32.5, t), amp = .12 + .5 * elas * (1 - sstep(36, 37, t) * .3);
  NODES.forEach((b, i) => {
    let x = b.x * (1 - .17 * pr), y = b.y * (1 + .08 * pr), z = b.z * (1 + .08 * pr);
    x += Math.sin(t * 2.3 + i * 1.7) * amp * .8; y += Math.sin(t * 1.9 + i * 2.3) * amp * .8; z += Math.sin(t * 2.7 + i) * amp * .8;
    const d = Math.hypot(x, y, z) + 1e-6, dn = Math.sqrt(d * d + 1.25 * R * R) * (1 + .018 * R);
    NP[i].set(x / d * dn, y / d * dn, z / d * dn);
  });
  const showNet = s7 || s8;
  for (let i = 0; i < NODES.length; i++) { const k = pop(t, 29.45 + hash2(i, 41) * 2.2, .4); k > .01 && showNet ? beadPool.put(i, NP[i].x, NP[i].y, NP[i].z, k * (1 + .5 * Math.exp(-0))) : beadPool.hide(i); }
  beadPool.commit();
  EDGES.forEach(([a, b], e) => {
    const A = NP[a], B = NP[b], mid = A.clone().add(B).multiplyScalar(.5), te = 29.8 + mid.length() / 11 * 1.5 + hash2(e, 17) * .6, g = showNet ? eo(P(t, te, te + .6)) : 0;
    if (g < .01) { _m.makeScale(0, 0, 0); strandIM.setMatrixAt(e, _m); return; }
    const dir = B.clone().sub(A), len = dir.length(), L = len * g, rad = .13 * cl(Math.sqrt(8 / len), .45, 1.2) * (1 + .5 * Math.exp(-Math.pow((t - Wd('s7', 'glúten')) / .35, 2)));
    _q.setFromUnitVectors(_up, dir.clone().normalize()); const c = A.clone().add(dir.clone().normalize().multiplyScalar(L / 2)); _m.compose(c, _q, _s.set(rad, L, rad)); strandIM.setMatrixAt(e, _m);
  });
  strandIM.instanceMatrix.needsUpdate = true; strandIM.material.emissiveIntensity = .3 + .5 * bump(t, Wd('s7', 'glúten') + .2, .5) + .25 * bump(t, Wd('s7', 'elástica'), .6);
  // proteins
  for (let i = 0; i < 18; i++) { const f = eo(P(t, 29.55, 30.4)), p = protBase[i].clone().lerp(NP[i], f), sc = pop(t, 29.15 + i * .02, .4) * (1 - sstep(30.25, 30.6, t)) * .95 * (s7 ? 1 : 0); if (sc > .01) protPool.put(i, p.x + Math.sin(t * 2 + i) * .4 * (1 - f), p.y + Math.cos(t * 2.3 + i) * .4 * (1 - f), p.z, sc, t * 1.3 + i, t * .9, 0); else protPool.hide(i); }
  protPool.commit();
  // hands + kneaded dough
  const hk = win(t, 28.4, 29.95, .35), side = (s) => s * (lerp(26, 13.2, hk) - 4.2 * pr * hk);
  handL.visible = handR.visible = hk > .01 && s7; handL.position.set(-side(1) * 1, -1, 0); handL.rotation.set(0, 0, -Math.PI / 2); handR.position.set(side(1), -1, 0); handR.rotation.set(0, 0, Math.PI / 2);
  const kb = hk > .01 && s7 ? 1 - sstep(29.5, 30.2, t) : 0; kneadBlob.visible = kb > .01; kneadBlob.scale.set(Math.max(.001, 7.4 * (1 - .17 * pr)) * kb, 6.2 * (1 + .08 * pr) * kb, 5.8 * (1 + .08 * pr) * kb);
  // gas ball, skin, balloon, block
  gasBall.visible = R > .05 && showNet; gasBall.scale.setScalar(Math.max(R * .96, .001)); gasBall.material.emissiveIntensity = .2 + .1 * Math.sin(t * 5);
  const sk = sstep(34.8, 35.5, t) * (1 - sstep(36.3, 36.8, t)); skin.visible = sk > .01; skin.scale.setScalar(R + .75 + .08 * Math.sin(t * 9)); skin.material.opacity = .26 * sk;
  const bk = s8 ? pop(t, Wd('s8', 'balão') - .1, .45) * (1 - sstep(36.2, 36.5, t)) : 0; balloonSp.visible = bk > .01; balloonSp.position.set(-11, 9, 4); balloonSp.scale.setScalar(8.5 * bk); balloonSp.material.rotation = Math.sin(t * 3) * .15;
  const bl = sstep(36.4, 37.2, t) * (s8 ? 1 : 0), ex = eio(P(t, 36.4, 38.3));
  blockMat.opacity = .34 * bl; doughBlock.visible = bl > .01; doughBlock.scale.set(1.0 + .05 * ex, .78 + .36 * ex, 1.0 + .05 * ex); doughBlock.position.y = -15 * (1 - (.78 + .36 * ex)) * -1 + 0;
  BB.forEach((b, i) => { if (bl < .02) { blkBub.hide(i); return; } blkBub.put(i, b[0] * (1 + .05 * ex), b[1] * (.78 + .36 * ex), b[2], b[3] * (.6 + 1.1 * ex) * bl); }); blkBub.commit(); blkBub.im.material.opacity = .5 * bl; blkBub.im.visible = bl > .02;
  netLevi.root.visible = false; applyCell(netLevi, { vis: showNet, pos: V(-12.5, -11, 12), s: 1.9, mood: s8 && t > 36.3 ? 'wow' : 'happy', ry: .4, rz: Math.sin(t * 2) * .06, ph: 2, flush: .8, open: s8 && t > 36.3 ? .8 : undefined, px: .1, py: .05 }, t);
  // cameras
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1])), a7 = lerp(-.3, .45, P(t, S('s7'), S('s8')));
  if (s7) setCam(V(ox + Math.sin(a7) * lerp(56, 47, eio(u)), lerp(3, 5, u), Math.cos(a7) * lerp(56, 47, eio(u))), V(ox, 0, 0), 46);
  if (s8) { const a = lerp(.45, .85, u), pull = eio(P(t, 36.2, 38.3)), d = lerp(46, 108, pull); setCam(V(ox + Math.sin(a) * d, lerp(5, 16, pull), Math.cos(a) * d), V(ox, lerp(0, 3, pull), 0), lerp(46, 44, pull)); }
}

// ===================================================================================== SHOT: oven
const leviOP = V(5.4, 2.2, 8.5);
const reactSeed = Array.from({ length: 28 }, (_, k) => { const x = (hash2(k, 51) - .5) * 9, ph = hash2(k, 52); return { x, t0: 47.1 + hash2(k, 53) * 2.1, side: k % 2 ? 1 : -1, spot: k % 10, ph }; });
let lastTemp = -1;
function ovenShot(t, ln) {
  const ox = 900, s9 = ln === 's9', s10 = ln === 's10', s11 = ln === 's11';
  hemi.intensity = s11 ? .3 : .55; hemi.color.set('#ffb070'); hemi.groundColor.set('#4a2410');
  coilMat.color.set(FLAME).multiplyScalar(2.1 + .35 * Math.sin(t * 7) + .25 * Math.sin(t * 13.3));
  ovenLights.forEach((l, i) => l.intensity = (s11 ? 170 : 330) * (.85 + .15 * Math.sin(t * 5 + i * 2)));
  camLight.position.set(ox, 8, 34); camLight.intensity = s11 ? 12 : 22; camLight.distance = 90; camLight.color.set('#ffb26a');
  loafO.root.visible = s9 || s10; loafFull.root.visible = s11;
  const spring = eo(P(t, 38.9, 41.8)); loafO.root.scale.setScalar(.58 * (1 + .07 * spring));
  loafO.crumb.draw({ sc: lerp(.8, 1.5, spring), firm: eo(P(t, 45.0, 46.0)), cook: 0, seed: 12 });
  loafO.crust.color.set('#e9d4a2').lerp(new THREE.Color('#d9aa62'), eo(P(t, 39, 46)) * .5);
  const cook = eo(P(t, 48.3, 51.2)); loafFull.crust.color.set('#e9d4a2').lerp(new THREE.Color('#d99a48'), cook).lerp(new THREE.Color('#a8631f'), Math.pow(cook, 2.2) * .8);
  loafFull.slits.forEach(s => s.material.color.set('#f1dcae').lerp(new THREE.Color('#e6c07c'), cook)); loafFull.root.scale.setScalar(.58 * 1.07);
  // thermometer
  const temp = lerp(24, 60, eio(P(t, 38.45, 42.4))), th = cl((temp - 20) / 44);
  thermo.g.visible = tempSp.visible = s9 || s10; thermo.g.position.set(-4.6, 3.6, 8.5); thermo.g.scale.setScalar(.5); const fh = .8 + 12.4 * th; thermo.fill.scale.y = fh; thermo.fill.position.y = -7 + fh / 2;
  const ti = Math.round(temp); if (ti !== lastTemp && (s9 || s10)) { tempTex.draw(`${ti}°C`); lastTemp = ti; } tempSp.position.set(-3.8, 9.4, 8.5); tempSp.scale.set(5, 2.5, 1);
  // Levi in the oven
  const bye = s10 ? eo(P(t, Wd('s10', 'leveduras') + .1, Wd('s10', 'leveduras') + 1.4)) : 0, gone = 1 - sstep(44.7, 45.2, t);
  applyCell(leviO, { vis: (s9 || s10) && gone > .01, pos: leviOP.clone().add(V(0, Math.sin(t * 2) * .2 + .3 * bye, 0)), s: .78 * gone * pop(t, 38.7, .5), mood: s10 && t > 43.2 ? 'bye' : 'happy', pale: bye, dry: bye * .5, flush: .6 * (1 - bye), ry: -.5, rz: Math.sin(t * 8 * (1 - bye)) * .1, ph: 3, open: bye > .1 ? .15 : .4 }, t);
  // chemistry particles + browning (s11)
  const surf = x => (2.45 * 1 + 7 * Math.sqrt(Math.max(0, 1 - Math.pow(x / 12, 2)))) * .62;
  brownSpots.forEach(s => s.material.opacity = 0);
  reactSeed.forEach((r, k) => {
    const u = (t - r.t0) / 1.2; if (!s11 || u < 0 || u > 1) { reactPool1.hide(k); reactPool2.hide(k); if (s11 && u >= 1 && u < 2.6) { const s = brownSpots[r.spot]; s.position.set(r.x * .6, surf(r.x * .6 / .58 * .58) + .35, hash2(k, 7) * 3 - 1); s.scale.setScalar(2.8 + 1.2 * Math.sin(t * 4 + k)); s.material.opacity = Math.max(s.material.opacity, .55 * (1 - (u - 1) / 1.6)); } return; }
    const e = eio(u), tx = r.x * .6, ty = surf(tx) + .6, tz = 1.5, sx = tx + r.side * 12, sy = ty + 7 + hash2(k, 8) * 3, sz = 6 + hash2(k, 9) * 4, wob = Math.sin(u * 9 + k) * .5 * (1 - e);
    const x = lerp(sx, tx + r.side * .35, e), y = lerp(sy, ty, e) + wob, z = lerp(sz, tz, e);
    if (r.side < 0) { reactPool1.put(k, x, y, z, (1 - .3 * e) * 1, t * 3 + k, t * 2, 0); reactPool2.hide(k); } else { reactPool2.put(k, x, y, z, 1 - .3 * e); reactPool1.hide(k); }
  });
  reactPool1.commit(); reactPool2.commit(); reactPool1.im.visible = reactPool2.im.visible = s11; brownSpots.forEach(s => s.visible = s11);
  // cameras
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1]));
  if (s9) setCam(V(ox + lerp(-7, 2, eio(u)), lerp(8, 6.5, u), lerp(47, 41, eio(u))), V(ox, 4.0, 0), 46);
  if (s10) setCam(V(ox + lerp(2, -3, eio(u)), lerp(6.5, 5.5, u), lerp(41, 33, eio(u))), V(ox, 3.8, 0), 46);
  if (s11) setCam(V(ox + lerp(-14, 7, eio(u)), lerp(12, 9, u), lerp(24, 19, eio(u))), V(ox, 4.2, 0), 46);
}

// ===================================================================================== state + boot
function setState(t) {
  const ln = lineOf(t), sn = SHOT[ln];
  for (const k in sets) sets[k].visible = k === sn;
  const sc = SKY[sn]; skyU.top.value.set(sc[0]); skyU.hor.value.set(sc[1]); skyU.sunAmt.value = 0;
  lighting(sn); camLight.intensity = 0;
  if (sn === 'bench') benchShot(t, ln); if (sn === 'micro') microShot(t, ln); if (sn === 'net') netShot(t, ln); if (sn === 'oven') ovenShot(t, ln);
  finishFrame(t, ln === 's11' ? 'crust' : sn, CUTS, DOFK, DOFA);
}
bootRender(setState);
await document.fonts.load('900 100px Inter');
window.renderAt(0);
window.READY = true;
