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
  const o = { el, posFn: typeof posFn === 'function' ? posFn : () => posFn, t0, t1, rot: opts.rot ?? 0 }; labs.push(o); return o;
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
// ===================================================================================== submarine world
const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const SEA = set('sea', 0), TANK = set('tank', 400), CUT = set('cut', 800), DEEP = set('deep', 1200);
const subLight = new THREE.PointLight('#ffd9a0', 0, 60, 1.4); scene.add(subLight);
const rimLight = new THREE.DirectionalLight('#6fd4ff', 0); scene.add(rimLight); scene.add(rimLight.target);

// ---------- guide: Bóia the pufferfish
function makeFish(parent) {
  const root = G(parent), body = G(root);
  const skin = SM('#f4a62a', { roughness: .5 }), belly = SM('#fff1d2', { roughness: .6 }), dark = SM('#2a1608', { roughness: .4 });
  mk(new THREE.SphereGeometry(1.7, 32, 24), skin, 0, 0, 0, body).scale.set(1.12, 1, 1);
  mk(new THREE.SphereGeometry(1.5, 24, 18), belly, .3, -.6, 0, body).scale.set(1, .72, .92);
  const tail = G(body); tail.position.set(-2.0, 0, 0); const tc = mk(new THREE.ConeGeometry(1.15, 2, 4), skin, -.9, 0, 0, tail); tc.rotation.z = Math.PI / 2; tc.scale.set(1, 1, .28);
  const fins = [-1, 1].map(s => { const f = G(body); f.position.set(.2, -.35, s * 1.55); const m = mk(new THREE.SphereGeometry(.8, 14, 10), skin, -.3, 0, s * .2, f); m.scale.set(1.1, .28, .75); return f; });
  const top = mk(new THREE.SphereGeometry(.8, 14, 10), skin, -.3, 1.7, 0, body); top.scale.set(1.2, .5, .22);
  const eyes = [-1, 1].map(s => { const e = G(body); e.position.set(1.15, .55, s * 1.08); mk(new THREE.SphereGeometry(.62, 20, 16), SM('#ffffff', { roughness: .3 }), 0, 0, 0, e); const p = mk(new THREE.SphereGeometry(.34, 14, 12), dark, .36, -.02, s * .08, e); mk(new THREE.SphereGeometry(.1, 8, 6), SM('#fff', { emissive: '#ffffff', emissiveIntensity: .8 }), .2, .14, 0, p); e.userData.p = p; return e; });
  const mouth = mk(new THREE.SphereGeometry(.34, 12, 10), dark, 1.92, -.35, 0, body); mouth.scale.set(.5, .8, 1.1);
  const cheeks = [-1, 1].map(s => { const c = mk(new THREE.SphereGeometry(.32, 10, 8), SM('#ff7a5a', { roughness: .6 }), 1.45, -.2, s * 1.0, body); c.scale.set(.5, .6, .3); return c; });
  const hat = G(body); hat.position.set(.1, 1.45, 0); hat.visible = false;
  mk(new THREE.CylinderGeometry(.95, 1.1, .6, 24), SM('#ffffff'), 0, .3, 0, hat); mk(new THREE.CylinderGeometry(1.12, 1.12, .12, 24), SM('#1b3f7a'), 0, .08, 0, hat);
  mk(new THREE.CylinderGeometry(1.0, 1.0, .08, 24), SM('#1b3f7a'), 0, .62, 0, hat);
  return { root, body, tail, fins, eyes, mouth, hat };
}
function poseFish(f, t, o) {
  const { vis = true, pos = V(0, 0, 0), s = 1, ry = -.7, rz = 0, mood = 'happy', swim = 1, hat = false, look = null } = o;
  f.root.visible = vis && s > .01; if (!f.root.visible) return;
  f.root.position.copy(pos); f.root.position.y += Math.sin(t * 2.2) * .18 * swim; f.root.scale.setScalar(s); f.root.rotation.set(0, ry, rz + Math.sin(t * 2.2) * .04);
  f.tail.rotation.y = Math.sin(t * 7) * .45 * swim; f.fins.forEach((fn, i) => { fn.rotation.x = (i ? 1 : -1) * (.3 + Math.sin(t * 9 + i) * .45); });
  const bl = (t % 3.1) < .12 ? .12 : 1, wide = mood === 'wow' ? 1.25 : 1;
  f.eyes.forEach(e => { e.scale.set(1, bl * wide, wide); if (look) e.userData.p.position.set(.36 + look[0] * .06, -.02 + look[1] * .12, e.userData.p.position.z); });
  f.mouth.scale.set(mood === 'wow' ? .7 : .5, mood === 'wow' ? 1.6 : mood === 'happy' ? .8 : .5, 1.1); f.hat.visible = hat;
  f.body.scale.setScalar(1 + (mood === 'wow' ? .06 : 0) + Math.sin(t * 3) * .012);
}

// ---------- arrows (force vectors)
function makeArrow(parent, col, k = 1.8) {
  const g = G(parent); const mat = glow(col, k);
  const shaft = mk(CYL(.42, .42, 1, 12), mat, 0, .5, 0, g, false), head = mk(new THREE.ConeGeometry(1.0, 1.6, 16), mat, 0, 1.8, 0, g, false);
  g.userData = { shaft, head }; return g;
}
function setArrow(a, len, vis = true) {
  a.visible = vis && len > .3; const l = Math.max(len, .01);
  a.userData.shaft.scale.y = Math.max(l - 1.4, .01); a.userData.shaft.position.y = Math.max(l - 1.4, .01) / 2; a.userData.head.position.y = Math.max(l - 1.4, 0) + .8;
}

// ---------- submarine
const HULL_COL = '#8ea0b0', HULL_RED = '#a8322b';
function makeSub(parent, cut) {
  const root = G(parent), hullG = G(root);
  const prof = [[0, -15.2], [1.5, -14.5], [2.7, -12.8], [3.5, -10], [3.9, -6], [4, -1], [4, 7], [3.8, 11], [3.1, 13.4], [1.9, 14.8], [.8, 15.4], [0, 15.5]].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(prof, 64);
  const clip = cut ? [cutPlane] : [];
  const outerMat = new THREE.MeshStandardMaterial({ color: HULL_COL, metalness: .55, roughness: .36, clippingPlanes: clip, clipShadows: true });
  const outer = new THREE.Mesh(geo, outerMat); outer.rotation.z = -Math.PI / 2; outer.castShadow = true; outer.receiveShadow = true; hullG.add(outer);
  // red belly stripe (lower half shell slice) via second lathe slightly bigger, only below waterline-ish
  const belly = new THREE.Mesh(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p.x * 1.004, p.y)), 64, Math.PI * .72, Math.PI * .56), new THREE.MeshStandardMaterial({ color: HULL_RED, metalness: .3, roughness: .5, clippingPlanes: clip, side: THREE.DoubleSide }));
  belly.rotation.z = -Math.PI / 2; belly.rotation.x = Math.PI / 2; hullG.add(belly);
  const inner = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#47525c', roughness: .85, side: THREE.BackSide, clippingPlanes: clip }));
  inner.rotation.z = -Math.PI / 2; inner.scale.set(.965, 1, .965); hullG.add(inner);
  // tower + periscope + fins + prop
  const steel = SM(HULL_COL, { metalness: .5, roughness: .4, clippingPlanes: clip });
  const tower = mk(new RoundedBoxGeometry(6.2, 4, 2.6, 3, .9), steel, 2, 5.2, 0, hullG); if (cut) tower.visible = false;
  const peri = mk(CYL(.22, .22, 3.2, 10), SM('#2e3a45', { metalness: .6 }), 3.4, 8.8, 0, hullG); peri.visible = !cut;
  const peri2 = mk(BOX(.9, .5, .5), SM('#2e3a45', { metalness: .6 }), 3.7, 10.2, 0, hullG); peri2.visible = !cut;
  const planes = [-1, 1].map(s => mk(RBOX(2.2, .28, 2.6, .1), steel, 3.6, 5.6, s * 1.6, hullG)); planes.forEach(p => p.visible = !cut);
  const tailFins = [0, 1, 2, 3].map(k => { const f = mk(RBOX(2.8, .3, 3.4, .1), steel, -13.4, 0, 0, hullG); f.rotation.x = k * Math.PI / 2; f.position.y = Math.sin(k * Math.PI / 2) * 2.4 * 0; return f; });
  tailFins.forEach((f, k) => { f.position.set(-13.2, 0, 0); f.scale.set(1, 1, 1); f.rotation.x = k * Math.PI / 2; f.geometry = RBOX(2.8, .3, 6.6, .1); f.clone; });
  const prop = G(hullG); prop.position.set(-15.6, 0, 0); for (let k = 0; k < 5; k++) { const b = mk(RBOX(.3, 3.4, 1.0, .1), SM('#c9a24a', { metalness: .8, roughness: .3 }), 0, 1.7, 0, prop); b.rotation.x = 0; const pv = G(prop); pv.rotation.x = k * TAU / 5; pv.add(b); b.position.set(0, 1.7, 0); b.rotation.y = .5; }
  mk(new THREE.SphereGeometry(.7, 12, 10), SM('#c9a24a', { metalness: .8 }), -.4, 0, 0, prop);
  // portholes (warm glow)
  const phs = []; for (let k = 0; k < 5; k++) { const p = mk(CYL(.55, .55, .3, 18), SM('#ffe3a3', { emissive: '#ffcf70', emissiveIntensity: 1.4, metalness: .2 }), -8 + k * 2.6, 1.2, 3.75, hullG, false); p.rotation.x = Math.PI / 2; p.userData.k = k; if (cut) p.visible = false; phs.push(p); const p2 = mk(CYL(.5, .5, .3, 18), SM('#ffe3a3', { emissive: '#ffcf70', emissiveIntensity: 1.4 }), -8 + k * 2.6, 1.2, -3.75, hullG, false); p2.rotation.x = Math.PI / 2; if (cut) p2.visible = false; }
  const api = { root, hullG, prop, outerMat, tower };
  if (!cut) return api;
  // ---- cutaway interior (kept inside z<=0, face at z=0)
  const D = 3.6, zc = -D / 2;
  const frame = SM('#8d9aa4', { metalness: .3, roughness: .45 }), dkc = SM('#2b3640', { roughness: .7 });
  mk(BOX(25, .3, D), SM('#6b7680', { roughness: .6 }), 0, -1.15, zc, hullG);
  [-3.9, 3.9].forEach(x => mk(BOX(.3, 7.4, D), dkc, x, 0, zc, hullG));
  api.tanks = [-1, 1].map(s => {
    const g = G(hullG); g.position.set(s * 8.1, 0, 0);
    const airBox = mk(BOX(7.6, 2.4, D - .2), new THREE.MeshBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: .13, depthWrite: false, toneMapped: false }), 0, -2.6, zc, g, false);
    const wm = new THREE.MeshStandardMaterial({ color: '#2aa6d8', transparent: true, opacity: .78, roughness: .1, metalness: 0, emissive: '#0a5f8a', emissiveIntensity: .6, depthWrite: false });
    const water = mk(BOX(7.5, 2.3, D - .3), wm, 0, -3.75, zc, g, false);
    [-3.85, 3.85].forEach(x => mk(BOX(.22, 2.7, D), frame, x, -2.6, zc, g)); mk(BOX(7.9, .22, D), frame, 0, -1.3, zc, g); mk(BOX(7.9, .22, D), frame, 0, -3.95, zc, g);
    const grate = mk(BOX(2.6, .12, 1.6), dkc, 0, -4.05, zc, g); const grateG = mk(BOX(2.4, .06, 1.4), glow('#39c8ff', .9), 0, -4.0, zc, g, false);
    // pipe + valve wheel
    mk(CYL(.3, .3, 6.5, 12), SM('#b9c4cc', { metalness: .7, roughness: .3 }), -s * 1.5, 1.9, zc, g);
    const wheel = mk(new THREE.TorusGeometry(.8, .13, 8, 20), SM('#d63b2f', { metalness: .3 }), -s * 1.5, 1.3, 0, g, false); wheel.userData.base = V(-s * 1.5, 1.3, -.2);
    const wheelG = G(g); wheelG.position.set(-s * 1.5, 1.3, -.4); wheelG.add(wheel); wheel.position.set(0, 0, 0);
    for (let k = 0; k < 4; k++) { const sp = mk(BOX(.12, 1.6, .12), SM('#d63b2f'), 0, 0, 0, wheelG, false); sp.rotation.z = k * Math.PI / 4; }
    return { g, water, airBox, wheel: wheelG, s };
  });
  // ribs on the inner wall + bright cut-edge outline
  const rad = x => { const xs = prof.map(p => p.y), i = xs.findIndex(v => v >= x); if (i <= 0) return 0.1; const a = prof[i - 1], b = prof[i], k = (x - a.y) / (b.y - a.y); return lerp(a.x, b.x, k); };
  for (let x = -13.4; x <= 13.5; x += 2.7) { const r = rad(x) * .93; mk(BOX(.3, 2 * r, .35), SM('#5b6872', { metalness: .4, roughness: .6 }), x, 0, -3.55, hullG); }
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#eef3f6', metalness: .3, roughness: .35, emissive: '#aab8c0', emissiveIntensity: .35 });
  [-1, 1].forEach(sg => { const pts = []; for (let x = -15.3; x <= 15.3; x += .9) pts.push(new THREE.Vector3(x, sg * Math.max(rad(x), .15), 0)); const tb = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .16, 8), edgeMat); hullG.add(tb); });
  // compressed-air bottles + console
  api.bottles = [0, 1, 2].map(k => { const b = mk(CYL(.75, .75, 4.2, 18), SM('#d63b2f', { metalness: .4, roughness: .4 }), -1.3 + k * 1.4, 1.6, zc - .2, hullG); b.rotation.z = Math.PI / 2; b.position.set(-.2, .7 + k * 1.5, zc - .2); b.scale.set(1, 1, 1); return b; });
  api.pipeAir = [mk(CYL(.18, .18, 8, 8), SM('#b9c4cc', { metalness: .7 }), 0, -.6, zc, hullG)]; api.pipeAir[0].rotation.z = Math.PI / 2;
  mk(BOX(2.6, 1.6, 1.6), dkc, -1, -.2, zc - .5, hullG).position.set(-1.4, -.15, zc - .6);
  const screen = mk(BOX(1.9, .9, .08), glow('#7ff0ff', .9), -1.4, .2, zc - .02, hullG, false); screen.position.set(-1.4, .2, zc + .25);
  api.screen = screen;
  // headlight beams
  return api;
}
// pooled bubbles in a group
function bubblePool(parent, n) { return pool(new THREE.SphereGeometry(.22, 10, 8), new THREE.MeshStandardMaterial({ color: '#e6fbff', roughness: .05, metalness: 0, transparent: true, opacity: .75, emissive: '#6fd8ff', emissiveIntensity: .3 }), n, parent); }

// ---------- water: light shafts, snow, surface
function shafts(parent, n, seed, y0, h, spread) { const r = rng(seed), out = []; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4 + r() * 8, h), new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: '#9be7ff', toneMapped: false, fog: false })); m.position.set((r() - .5) * spread, y0 - h / 2, -10 - r() * 40); m.rotation.z = .25 + (r() - .5) * .2; m.rotation.y = (r() - .5) * .4; m.scale.y = -1; m.userData.ph = r() * 6; parent.add(m); out.push(m); } return out; }
function snow(parent, n, seed, spread, range, size = .55) {
  const r = rng(seed), pos = new Float32Array(n * 3), base = []; for (let i = 0; i < n; i++) { base.push([(r() - .5) * spread[0], r() * range, -spread[2] * r() + 20 * r(), r()]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: softDot, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, color: '#c9f1ff', sizeAttenuation: true })); p.frustumCulled = false; parent.add(p); return { p, base, range, n };
}
function updSnow(sn, t, cx, cy, dy = 0) { const a = sn.p.geometry.attributes.position; for (let i = 0; i < sn.n; i++) { const b = sn.base[i]; a.setXYZ(i, cx + b[0] + Math.sin(t * .4 + b[3] * 9) * .8, cy + ((((b[1] + dy + t * .6 * (.3 + b[3])) % sn.range) + sn.range) % sn.range) - sn.range / 2, b[2] + Math.cos(t * .3 + b[3] * 7) * .6); } a.needsUpdate = true; }

const surfMat = new THREE.MeshStandardMaterial({ color: '#1d93c8', roughness: .08, metalness: .1, transparent: true, opacity: .82, side: THREE.DoubleSide, depthWrite: false });
const surfGeo = new THREE.PlaneGeometry(900, 500, 120, 70); surfGeo.rotateX(-Math.PI / 2);
const surface = new THREE.Mesh(surfGeo, surfMat); SEA.add(surface);
const surfBase = Float32Array.from(surfGeo.attributes.position.array);
function waveSurface(t, cx) { const a = surfGeo.attributes.position; for (let i = 0; i < a.count; i++) { const x = surfBase[i * 3], z = surfBase[i * 3 + 2]; a.setY(i, Math.sin(x * .06 + t * .9) * .35 + Math.sin(z * .09 - t * .7 + x * .02) * .3 + Math.sin((x + z) * .2 + t * 1.6) * .08); } a.needsUpdate = true; surfGeo.computeVertexNormals(); }
const sea = { sub: makeSub(SEA, false), fish: makeFish(SEA), shafts: shafts(SEA, 9, 3, 0, 120, 160), snow: snow(SEA, 260, 5, [120, 0, 90], 90), bub: bubblePool(SEA, 120), arr: [makeArrow(SEA, '#ff5a45'), makeArrow(SEA, '#3fd0ff')] };
const cutw = { sub: makeSub(CUT, true), fish: makeFish(CUT), shafts: shafts(CUT, 7, 8, 40, 110, 110), snow: snow(CUT, 220, 9, [90, 0, 60], 70), bub: bubblePool(CUT, 140), flow: pool(new THREE.SphereGeometry(.2, 8, 6), glow('#8fe6ff', 1.3), 80, CUT), arr: [makeArrow(CUT, '#ff5a45'), makeArrow(CUT, '#3fd0ff')] };
const flowL = [];
// seabed for deeper shots
const bedGeo = new THREE.PlaneGeometry(500, 300, 80, 50); bedGeo.rotateX(-Math.PI / 2); { const a = bedGeo.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i); a.setY(i, (fbm(x * .03 + 9, z * .03) - .5) * 14 + (fbm(x * .1, z * .1) - .5) * 2); } bedGeo.computeVertexNormals(); }
const seabed = mk(bedGeo, SM('#3a5a63', { roughness: .95 }), 0, -140, -60, SEA, false); seabed.receiveShadow = true;
// ===================================================================================== backdrop, tank, deep sets
function makeBackdrop(parent, z = -34) {
  const u = { surfY: { value: 1.5 }, deepK: { value: 0 }, wTop: { value: new THREE.Color('#0d86b4') }, wDeep: { value: new THREE.Color('#031d30') }, sTop: { value: new THREE.Color('#3b8fdc') }, sHor: { value: new THREE.Color('#d6eeff') } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 700), new THREE.ShaderMaterial({ uniforms: u, depthWrite: false, fog: false,
    vertexShader: `varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float surfY;uniform float deepK;uniform vec3 wTop;uniform vec3 wDeep;uniform vec3 sTop;uniform vec3 sHor;varying vec3 wp;
    void main(){ float d=surfY-wp.y; vec3 c;
      if(d<0.){ c=mix(sHor,sTop,clamp(-d/40.,0.,1.)); }
      else { float k=clamp(d/90.+deepK,0.,1.); c=mix(wTop,wDeep,pow(k,.7)); c+=vec3(.25,.5,.55)*exp(-d*.35)*(1.-deepK); }
      gl_FragColor=vec4(c,1.);}` }));
  m.position.z = z; m.userData.u = u; parent.add(m); return m;
}
const bdCut = makeBackdrop(CUT), bdDeep = makeBackdrop(DEEP);
const surfLine = mk(new THREE.PlaneGeometry(400, 3), new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: .55, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), 0, 1.5, -20, CUT, false);
// depth ruler
const rulerMarks = []; function markTex(txt) { return canvasTex(256, 96, (g, w, h) => { g.fillStyle = 'rgba(255,255,255,.92)'; g.font = '800 64px Inter, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, 8, h / 2 + 4); }); }
for (let j = 0; j < 9; j++) { const sp = sprite(markTex('0 m'), CUT, 1); sp.scale.set(5.3, 2, 1); const ln = mk(BOX(7, .14, .1), glow('#d8f6ff', .9), 0, 0, 0, CUT, false); rulerMarks.push({ sp, ln, txt: '' }); }
const markCache = {}; function markT(m) { return markCache[m] || (markCache[m] = markTex(m + ' m')); }
function ruler(t, depth, cx) {
  const base = Math.floor(depth / 10);
  rulerMarks.forEach((rm, j) => { const m = (base - 3 + j) * 10, y = 1.5 + depth - m; rm.sp.visible = rm.ln.visible = m >= 0; rm.sp.material.map = markT(m); rm.sp.position.set(cx - 9.8, y + .05, -8); rm.ln.position.set(cx - 12.7, y, -8); });
}
// ---------- tank (lab)
const tankBack = mk(new THREE.PlaneGeometry(120, 90), new THREE.MeshStandardMaterial({ color: '#16414f', roughness: .9 }), 0, 12, -14, TANK, false);
const tankFloor = mk(new THREE.PlaneGeometry(120, 60), new THREE.MeshStandardMaterial({ color: '#0f2a33', roughness: .6, metalness: .2 }), 0, -.6, 12, TANK, false); tankFloor.rotation.x = -Math.PI / 2;
const tankWater = mk(BOX(28, 18, 9.4), new THREE.MeshStandardMaterial({ color: '#2aa6d8', transparent: true, opacity: .42, roughness: .05, depthWrite: false, emissive: '#0a4a6a', emissiveIntensity: .5 }), 0, 9, 0, TANK, false);
const glassEdge = SM('#5e7681', { metalness: .3, roughness: .35 });
[[-14.2, 0], [14.2, 0]].forEach(([x]) => [-4.9, 4.9].forEach(z => mk(BOX(.5, 22, .5), glassEdge, x, 11, z, TANK)));
[0, 22].forEach(y => [-4.9, 4.9].forEach(z => mk(BOX(29, .5, .5), glassEdge, 0, y, z, TANK))); [0, 22].forEach(y => [-14.2, 14.2].forEach(x => mk(BOX(.5, .5, 10), glassEdge, x, y, 0, TANK)));
mk(BOX(29, .6, 10.4), SM('#c9b27a', { roughness: .9 }), 0, .1, 0, TANK);
const tankSurf = mk(new THREE.PlaneGeometry(27.6, 9.2), new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: .38, depthWrite: false, toneMapped: false }), 0, 18, 0, TANK, false); tankSurf.rotation.x = -Math.PI / 2;
const ballTex = canvasTex(256, 128, (g, w, h) => { const cols = ['#ff5a45', '#ffffff', '#3b8fe0', '#ffd21f', '#37c87b', '#ffffff']; cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * w / 6, 0, w / 6 + 1, h); }); });
const ball = mk(new THREE.SphereGeometry(2.6, 32, 24), new THREE.MeshStandardMaterial({ map: ballTex, roughness: .35 }), 0, 6, 0, TANK);
const ironB = mk(RBOX(5, 5, 5, .3), SM('#8a949c', { metalness: .5, roughness: .45 }), -7, 10, 0, TANK);
const corkB = mk(RBOX(5, 5, 5, .3), SM('#d4a05c', { roughness: .9 }), 7, 10, 0, TANK);
const fishT = makeFish(TANK), tankBub = bubblePool(TANK, 60);
const tArr = { iw: makeArrow(TANK, '#ff5a45'), ie: makeArrow(TANK, '#3fd0ff'), cw: makeArrow(TANK, '#ff5a45'), ce: makeArrow(TANK, '#3fd0ff'), b: [0, 1, 2, 3, 4].map(() => makeArrow(TANK, '#3fd0ff')) };
// ---------- deep set: pressure column + dial + rings
const deepSub = makeSub(DEEP, false); deepSub.root.scale.setScalar(.5); deepSub.root.position.set(0, -6, 0); deepSub.root.rotation.y = -.45;
const slabs = []; for (let i = 0; i < 10; i++) { const s = mk(BOX(23, 1.7, 13), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(.55 - i * .012, .85, .6 - i * .03), transparent: true, opacity: .26, depthWrite: false, toneMapped: false }), 0, -2.2 + i * 1.9 + 1, 0, DEEP, false); s.userData.base = s.position.y; slabs.push(s);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(s.geometry), new THREE.LineBasicMaterial({ color: '#bff3ff', transparent: true, opacity: .8 })); s.add(e); s.userData.edge = e; }
const plusTex = canvasTex(256, 96, (g, w, h) => { g.fillStyle = '#fff'; g.font = '900 64px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+1 atm', w / 2, h / 2 + 4); });
const plusSp = slabs.map((s, i) => { const sp = sprite(plusTex, DEEP, 1); sp.scale.set(5, 1.9, 1); return sp; });
const dial = new THREE.Group(); DEEP.add(dial); dial.position.set(0, 19.2, 4);
const dialTex = dynTex(512, 512, (g, w, h, v) => { g.clearRect(0, 0, w, h); g.fillStyle = '#10222c'; g.beginPath(); g.arc(256, 256, 250, 0, TAU); g.fill(); g.strokeStyle = '#bfe9ff'; g.lineWidth = 12; g.beginPath(); g.arc(256, 256, 238, 0, TAU); g.stroke();
  for (let k = 0; k <= 11; k++) { const a = Math.PI * .8 + k / 11 * Math.PI * 1.4; g.strokeStyle = k >= 9 ? '#ff6a55' : '#ffffff'; g.lineWidth = 8; g.beginPath(); g.moveTo(256 + Math.cos(a) * 200, 256 + Math.sin(a) * 200); g.lineTo(256 + Math.cos(a) * 228, 256 + Math.sin(a) * 228); g.stroke(); g.fillStyle = '#fff'; g.font = '700 38px Inter'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k + 1 > 11 ? 11 : k + 1), 256 + Math.cos(a) * 165, 256 + Math.sin(a) * 165); }
  g.fillStyle = '#ffd21f'; g.font = '900 64px Inter'; g.fillText(`${v} atm`, 256, 380); });
const dialFace = mk(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ map: dialTex.tex, transparent: true, toneMapped: false }), 0, 0, 0, dial, false); dialTex.draw(1);
const needle = new THREE.Group(); dial.add(needle); needle.position.z = .1; const nb = mk(BOX(.22, 3.0, .08), glow('#ff4a3d', 1.4), 0, 1.5, 0, needle, false); mk(new THREE.SphereGeometry(.35, 12, 10), SM('#e8f0f4'), 0, 0, .05, needle, false);
const pressArr = pool(new THREE.ConeGeometry(.55, 1.5, 10), glow('#8be4ff', 1.5), 48, DEEP);
// rings (casco): instanced boxes along circle
const ringThin = pool(BOX(1, 1, 1), M('#7d8a94', { metalness: .6, roughness: .5 }), 96, DEEP), ringThick = pool(BOX(1, 1, 1), M('#4c5964', { metalness: .6, roughness: .5 }), 96, DEEP);
const pressArr2 = pool(new THREE.ConeGeometry(.55, 1.5, 10), glow('#8be4ff', 1.5), 64, DEEP);
const fishD = makeFish(DEEP);
// bubbles for sea-set s12
// ===================================================================================== timeline
const ORDER = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12'];
const SHOT = { s1: 'sea', s2: 'tank', s3: 'tank', s4: 'cut', s5: 'cut', s6: 'cut', s7: 'sea', s8: 'cut', s9: 'sea', s10: 'deep', s11: 'deep', s12: 'sea' };
function lineOf(t) { let cur = 's1'; for (const id of ORDER) if (t >= S(id) - (id === 's1' ? 99 : 0)) cur = id; return cur; }
const CUTS = [{ t: S('s2'), k: 'whip', d: 1 }, { t: S('s3'), k: 'whip', d: -1 }, { t: S('s4'), k: 'dive' }, { t: S('s5'), k: 'whip', d: 1 }, { t: S('s6'), k: 'whip', d: -1 }, { t: S('s7'), k: 'dive' }, { t: S('s8'), k: 'whip', d: 1 }, { t: S('s9'), k: 'whip', d: -1 }, { t: S('s10'), k: 'dive' }, { t: S('s11'), k: 'whip', d: 1 }, { t: S('s12'), k: 'dive' }];
const DOFK = { sea: 1, tank: 1, cut: 1, deep: 1 }, DOFA = { sea: .0007, tank: .0010, cut: .0009, deep: .0008 };
let curT = 0;
const subY = d => -1.2 - d;
function depthAt(t) {
  if (t < S('s2')) return 12 * eio(P(t, 2.9, 3.8)) * (1 - eio(P(t, 3.8, 5.3)));
  if (t < S('s6') + .8) return 0;
  if (t < S('s8') + 2.7) return 28 * eio(P(t, S('s6') + .8, S('s7') + 1.2));
  if (t < S('s10')) return 28 * (1 - eio(P(t, S('s8') + 2.7, S('s10') - .3)));
  return 0;
}
// [peso, empuxo] arrow lengths
function forces(t) {
  const E = 12;
  if (t < S('s5')) return [10, E];
  if (t < S('s6')) return [lerp(10, 12.2, eio(P(t, 21.4, 23.9))), E];
  if (t < S('s7')) return [lerp(12.2, 14.4, eio(P(t, S('s6'), S('s6') + 2.4))), E];
  if (t < S('s8')) return [lerp(14.4, 12, eio(P(t, S('s7') + .3, S('s7') + 1.8))), E];
  if (t < S('s9')) return [lerp(12, 9.4, eio(P(t, 36.2, 38.4))), E];
  return [9.4, E];
}
function fillAt(t) {
  if (t < 21.4) return .03;
  if (t < S('s6')) return lerp(.03, .62, eio(P(t, 21.4, 23.9)));
  if (t < 36.2) return lerp(.62, .8, eio(P(t, S('s6'), S('s6') + 2.4)));
  return lerp(.8, .1, eio(P(t, 36.2, 38.6)));
}
const sw = (x, dy, z = 0) => () => V(x, subY(depthAt(curT)) + dy, z);
function setCamO(n, p, l, f) { const o = O(n).x; setCam(V(p.x + o, p.y, p.z), V(l.x + o, l.y, l.z), f); }
const wpt = (setName, x, y, z) => () => V(O(setName).x + x, y, z);

// ----- labels
label('MILHARES DE TONELADAS', sw(0, 9), Wd('s1', 'milhares') - .1, Wd('s1', 'mas') - .1, { big: true, rot: -3 });
label('DESCE', sw(-5, 9), Wd('s1', 'desce') - .05, Wd('s1', 'sobe') - .1, { big: true, rot: 3 });
label('SOBE', sw(5, 9), Wd('s1', 'sobe') - .05, S('s2') - .1, { big: true, rot: -3 });
label('EMPUXO', wpt('tank', 0, 21, 4), Wd('s2', 'empuxo') - .1, S('s3') - .1, { big: true, rot: 3 });
label('ÁGUA EMPURRA', wpt('tank', 0, 21, 4), Wd('s2', 'água') - .05, Wd('s2', 'empuxo') - .15, { rot: -3 });
label('PESO', wpt('tank', -7, 3, 5), Wd('s3', 'pesa') + .05, Wd('s3', 'afunda') - .05, { big: true, rot: -3 });
label('AFUNDA', wpt('tank', -7, 3, 5), Wd('s3', 'afunda') - .05, Wd('s3', 'pesa', 1) - .1, { big: true, rot: 3 });
label('FLUTUA', wpt('tank', 7, 20.5, 5), Wd('s3', 'flutua') - .05, S('s4') - .1, { big: true, rot: -3 });
label('CASCO', wpt('cut', 0, 7.2, 0), Wd('s4', 'casco') - .1, Wd('s4', 'tanques') - .1, { rot: -3 });
label('TANQUES DE LASTRO', wpt('cut', -1, 5.6, 0), Wd('s4', 'tanques') - .05, Wd('s4', 'vazios') - .05, { big: true, rot: 3 });
label('SÓ AR', wpt('cut', 8, 2, 0), Wd('s4', 'só') - .05, S('s5') - .1, { big: true, rot: -4 });
label('VÁLVULAS', wpt('cut', -6.6, 7, 0), Wd('s5', 'válvulas') - .1, Wd('s5', 'ar') - .15, { big: true, rot: 3 });
label('AR SAI', wpt('cut', -6.6, 8.2, 0), Wd('s5', 'ar') - .1, Wd('s5', 'água') - .1, { big: true, rot: -3 });
label('ÁGUA ENTRA', wpt('cut', -8, -7.2, 0), Wd('s5', 'água') - .05, S('s6') - .1, { big: true, rot: 3 });
label('PESO > EMPUXO', wpt('cut', 0, 13.5, 0), Wd('s6', 'pesa') - .05, Wd('s6', 'começa') - .1, { big: true, rot: -3 });
label('AFUNDANDO', wpt('cut', 0, 13.5, 0), Wd('s6', 'começa') - .05, S('s7') - .1, { big: true, rot: 3 });
label('PESO = EMPUXO', sw(0, 10), Wd('s7', 'peso') - .05, Wd('s7', 'ele') - .1, { big: true, rot: -3 });
label('PARADO', sw(0, 10), Wd('s7', 'ele') - .05, S('s8') - .1, { big: true, rot: 3 });
label('AR COMPRIMIDO', wpt('cut', 0, 6.4, 0), Wd('s8', 'comprimido') - .05, Wd('s8', 'tanques') - .1, { big: true, rot: -3 });
label('ÁGUA SAI', wpt('cut', 8, -7.2, 0), Wd('s8', 'empurra') - .05, S('s9') - .1, { big: true, rot: 3 });
label('MAIS LEVE', sw(0, 10), Wd('s9', 'leve') - .05, Wd('s9', 'empuxo') - .1, { big: true, rot: -3 });
label('EMPUXO VENCE', sw(0, 10), Wd('s9', 'empuxo') - .05, S('s10') - .1, { big: true, rot: 3 });
label('PRESSÃO', wpt('deep', 0, 28, 0), Wd('s10', 'só') - .05, Wd('s10', 'cada') - .1, { big: true, rot: -3 });
label('A CADA 10 m', wpt('deep', 0, 28, 0), Wd('s10', 'cada') - .05, Wd('s10', 'água') - .1, { big: true, rot: 3 });
label('+1 ATMOSFERA', wpt('deep', 0, 28, 0), Wd('s10', 'aperta') - .05, S('s11') - .1, { big: true, rot: -3 });
label('CASCO FINO', wpt('deep', -5.4, 14.6, 0), S('s11') + .15, Wd('s11', 'aço') - .1, { rot: -3 });
label('AÇO GROSSO', wpt('deep', 5.4, 14.6, 0), Wd('s11', 'aço') - .05, Wd('s11', 'pra') - .1, { big: true, rot: 3 });
label('NÃO AMASSA', wpt('deep', 5.4, 14.6, 0), Wd('s11', 'pra') - .05, S('s12') - .1, { big: true, rot: -3 });
label('TROCA AR POR ÁGUA', sw(0, 11, 0), Wd('s12', 'troca') - .05, Wd('s12', 'muda') - .1, { big: true, rot: -3 });
label('MUDA O PESO', sw(0, 11, 0), Wd('s12', 'muda') - .05, DUR - .15, { big: true, rot: 3 });

// ----- env helper
const C_ = c => new THREE.Color(c);
function setEnv(u, depth) {
  const dk = cl(depth / 110);
  skyU.top.value.copy(C_('#2f86d6')).lerp(C_('#04304d').lerp(C_('#010f18'), dk), u);
  skyU.hor.value.copy(C_('#d6eeff')).lerp(C_('#0b7aa6').lerp(C_('#021a28'), dk), u);
  skyU.sunAmt.value = (1 - u); scene.fog.color.copy(skyU.hor.value);
  scene.fog.near = lerp(260, 3, u); scene.fog.far = lerp(1200, lerp(150, 70, dk), u);
  hemi.color.set('#cfe8ff').lerp(C_('#7fd8ff'), u); hemi.groundColor.set('#5a6b76').lerp(C_('#0a3a52'), u); hemi.intensity = lerp(1.15, lerp(.85, .38, dk), u);
  sun.color.set('#fff0d0').lerp(C_('#9fe6ff'), u); sun.intensity = lerp(2.8, lerp(2.1, .4, dk), u); SUN_OFF.set(20, 60, 25);
}
const stuffOff = o => { o.shafts.forEach(m => m.visible = false); };
function animShafts(arr, t, op, y0) { arr.forEach((m, i) => { m.visible = op > .01; m.material.opacity = op * (.7 + .3 * Math.sin(t * .6 + m.userData.ph)); if (y0 != null) m.position.y = y0 - 60; }); }
function flowWater(pool, grates, t, t0, t1, rate, dirUp) {
  // spheres streaming through the grates (up = flooding in, down = being blown out)
  const act = sstep(t0, t0 + .3, t) * (1 - sstep(t1 - .3, t1, t)); let k = 0;
  for (const gx of grates) for (let i = 0; i < 20; i++, k++) {
    if (act < .02) { pool.hide(k); continue; }
    const ph = (t * rate + i / 20) % 1, y = dirUp ? lerp(-8, -3.4, ph) : lerp(-3.4, -8.5, ph);
    pool.put(k, gx + (hash2(i, 3 + gx) - .5) * 1.6, y, -1.8 + (hash2(i, 5) - .5) * 1.4, (.55 + hash2(i, 7) * .6) * act * (dirUp ? 1 : 1.1));
  }
  for (; k < pool.n; k++) pool.hide(k); pool.commit();
}
function ventBubbles(pool, vents, t, t0, t1, rate) {
  const act = sstep(t0, t0 + .3, t) * (1 - sstep(t1 - .3, t1, t)); let k = 0;
  for (const vx of vents) for (let i = 0; i < 40; i++, k++) {
    if (act < .02) { pool.hide(k); continue; }
    const ph = (t * rate + i / 40) % 1, y = 4.6 + ph * 18, x = vx + Math.sin(ph * 9 + i) * .8 * ph + (hash2(i, 11) - .5) * .7;
    pool.put(k, x, y, 1.2 + (hash2(i, 2) - .5) * 1.2, (.5 + hash2(i, 9) * 1.1) * act * (1 - ph * .4));
  }
  for (; k < pool.n; k++) pool.hide(k); pool.commit();
}

// ===================================================================================== SHOT: sea (s1, s7, s9, s12)
function seaShot(t, ln) {
  const d = depthAt(t), sub = sea.sub.root, s12 = ln === 's12';
  const vel = (depthAt(t + .06) - depthAt(t - .06)) / .12; sub.rotation.order = 'YZX';
  sub.position.set(0, subY(d) + Math.sin(t * 1.3) * .12, 0); sub.rotation.set(0, -.5, -cl(vel * .035, -.3, .3) + Math.sin(t * .9) * .015);
  sea.sub.prop.rotation.x = t * (ln === 's7' ? 1.2 : 7);
  surface.visible = true; waveSurface(t, 0);
  // camera
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1] || 's12') + (s12 ? 6 : 0)), e = eio(u);
  let cp, cl_, fov = 46;
  if (ln === 's1') { cp = V(lerp(-12, 11, e), lerp(3.5, -.4, sstep(2.6, 4.2, t)) - d * .8, lerp(66, 60, e)); cl_ = V(0, subY(d) + .4, 0); }
  else if (ln === 's7') { cp = V(lerp(-9, 10, e), subY(d) + lerp(3, -1, e), lerp(62, 56, e)); cl_ = V(0, subY(d) + 1, 0); }
  else if (ln === 's9') { cp = V(lerp(9, -7, e), subY(d) + lerp(-9, -5.5, e), lerp(62, 56, e)); cl_ = V(0, subY(d) + 3, 0); }
  else { cp = V(lerp(11, -5, e), lerp(5.5, 4, e), lerp(62, 56, e)); cl_ = V(0, 2.3, 0); fov = 44; }
  setCam(cp, cl_, fov);
  const uw = sstep(.6, -.7, cp.y), dk = cl(d / 110);
  setEnv(uw, d + (cp.y < 0 ? 0 : 0)); rimLight.intensity = 0;
  scene.fog.far = lerp(scene.fog.far, scene.fog.far, 1);
  animShafts(sea.shafts, t, uw * .17 * (1 - dk) * (ln === 's12' ? 0 : 1)); sea.shafts.forEach(m => { m.position.y = -60; });
  updSnow(sea.snow, t, cp.x, cp.y, 0); sea.snow.p.visible = uw > .05; sea.snow.p.material.opacity = .5 * uw;
  surfMat.color.set(uw > .5 ? '#2b9fd0' : '#1d93c8'); surfMat.opacity = lerp(.88, .78, uw);
  subLight.position.set(cp.x * .2 + 6, subY(d) + 3, 12); subLight.intensity = uw * 160; subLight.color.set('#ffd9a0');
  seabed.visible = false;
  // forces arrows (s7, s9)
  const [W_, E_] = forces(t), showA = ln === 's7' || ln === 's9';
  const a0 = sea.arr[0], a1 = sea.arr[1]; a0.position.set(-4, subY(d) - 4.4, 1.5); a0.rotation.set(0, 0, Math.PI); a1.position.set(-5, subY(d) + 4.4, 1.5); a1.rotation.set(0, 0, 0);
  setArrow(a0, W_ * .95, showA); setArrow(a1, E_ * .95, showA);
  // bubbles trailing from the sub at s9 / s12
  const bp = sea.bub; let k = 0; const rise = ln === 's9' || ln === 's12';
  for (let i = 0; i < 60; i++, k++) { if (!rise && !(ln === 's1')) { bp.hide(k); continue; } const ph = (t * .5 + i / 60) % 1, y0 = subY(d) + 4.5; bp.put(k, -3 + Math.sin(i * 7.1 + ph * 5) * 5, y0 + ph * (ln === 's12' ? 0 : 14), 1 + hash2(i, 4) * 2, (.35 + hash2(i, 6)) * (ln === 's12' ? 0 : 1) * (1 - ph * .5)); }
  for (; k < bp.n; k++) bp.hide(k); bp.commit();
  // guide fish
  const fp = V(lerp(-12.5, -9, e), subY(d) + 7.4 + Math.sin(t) * .3, 7);
  if (ln === 's1') poseFish(sea.fish, t, { vis: t > 3.2, pos: V(-9, subY(d) + 8, 6), s: pop(t, 3.2, .5) * 1.0, ry: -.8, mood: 'wow' });
  else if (ln === 's7') poseFish(sea.fish, t, { pos: V(-10.5, subY(d) + 5.5, 6), s: pop(t, S('s7') + .3, .5) * 1.05, ry: -.9, mood: 'happy', swim: .4 });
  else if (ln === 's9') poseFish(sea.fish, t, { pos: V(-10, subY(d) + 5, 6), s: 1.05, ry: -.9, mood: 'happy' });
  else poseFish(sea.fish, t, { pos: V(1.2, 7.2 + Math.sin(t * 2) * .2, 1.2), s: 1.15 * pop(t, S('s12') + .2, .5), ry: -.6, rz: .0, mood: 'happy', hat: true, swim: .2 });
  const onTower = s12; if (onTower) { sea.fish.root.position.set(2.2, 6.3 + Math.sin(t * 2) * .12, 0); }
}

// ===================================================================================== SHOT: tank (s2, s3)
function tankShot(t, ln) {
  setEnv(1, 0); skyU.top.value.set('#0d2a35'); skyU.hor.value.set('#16414f'); scene.fog.near = 1e5; scene.fog.far = 2e5; hemi.intensity = .8; hemi.color.set('#d8f2ff'); hemi.groundColor.set('#1a3f4d'); sun.intensity = 1.1; sun.color.set('#e8f6ff'); SUN_OFF.set(14, 40, 30);
  subLight.intensity = 0;
  const ox = 0, wob = Math.sin(t * 1.7) * .15;
  const s2 = ln === 's2', sa = Wd('s3', 'afunda'), sf = Wd('s3', 'flutua');
  ball.visible = s2; ironB.visible = corkB.visible = !s2;
  tArr.b.forEach(a => a.visible = false); tArr.iw.visible = tArr.ie.visible = tArr.cw.visible = tArr.ce.visible = false;
  if (s2) {
    const rise = eio(P(t, Wd('s2', 'empurra') + .1, Wd('s2', 'cima') + .5)), by = lerp(4.6, 17.4, rise) + (rise > .98 ? Math.sin(t * 2.4) * .12 : 0);
    ball.position.set(0, by, 0); ball.rotation.y = t * .8; ball.rotation.z = Math.sin(t * 1.3) * .1;
    const aOn = win(t, Wd('s2', 'água') - .05, Wd('s2', 'chama') + .5, .3);
    tArr.b.forEach((a, i) => { const xx = (i - 2) * 1.35; a.position.set(xx, by - 2.6 - 1.2 * Math.abs(i - 2) * .25, 3); a.rotation.set(0, 0, 0); setArrow(a, (4.6 - Math.abs(i - 2) * .7) * (.85 + .15 * Math.sin(t * 8 + i)) * (rise < .98 ? 1 : .6), aOn > .02); a.scale.setScalar(.7 * Math.max(aOn, .001)); });
    poseFish(fishT, t, { pos: V(-10.6, 9.5 + Math.sin(t * 1.4) * .5, 5), s: 1.5, ry: -.75, mood: t > Wd('s2', 'empuxo') ? 'wow' : 'happy', look: [0, 0] });
  } else {
    const ky = lerp(10, 2.9, eio(P(t, sa, sa + 1.3))), ky2 = lerp(10, 16.2, eio(P(t, sf, sf + 1.5))) + (t > sf + 1.5 ? Math.sin(t * 2.2) * .14 : 0);
    const ibob = t < sa ? Math.sin(t * 2) * .05 : 0; ironB.position.set(-7, ky + ibob, 0); ironB.rotation.set(0, t * .2 * (t < sa ? 1 : 0) + .2, Math.sin(t * 1.2) * .04 * (t < sa ? 1 : 0));
    corkB.position.set(7, ky2, 0); corkB.rotation.set(0, .3, Math.sin(t * 1.9) * .06 * (t > sf + 1.2 ? 1 : .3));
    const pw = Wd('s3', 'pesa'), pw2 = Wd('s3', 'pesa', 1);
    const aI = win(t, pw, sa + .9, .25), aC = win(t, pw2, sf + 1.0, .25);
    tArr.iw.position.set(-7, ky - 2.6, 3.4); tArr.iw.rotation.set(0, 0, Math.PI); setArrow(tArr.iw, 8.5 * (t < sa ? 1 : .9), aI > .02); tArr.iw.scale.setScalar(Math.max(aI, .001));
    tArr.ie.position.set(-9.6, ky + 2.6, 3.4); tArr.ie.rotation.set(0, 0, 0); setArrow(tArr.ie, 4.6, aI > .02); tArr.ie.scale.setScalar(Math.max(aI, .001));
    tArr.cw.position.set(7, ky2 - 2.6, 3.4); tArr.cw.rotation.set(0, 0, Math.PI); setArrow(tArr.cw, 3.2, aC > .02); tArr.cw.scale.setScalar(Math.max(aC, .001));
    tArr.ce.position.set(9.6, ky2 + 2.6, 3.4); tArr.ce.rotation.set(0, 0, 0); setArrow(tArr.ce, 8.6, aC > .02); tArr.ce.scale.setScalar(Math.max(aC, .001));
    poseFish(fishT, t, { pos: V(lerp(-11, 0, sstep(sf - 1, sf + .5, t)) * 0 + 0, 20.2 + Math.sin(t * 1.6) * .4, 6.5), s: 1.25 * pop(t, S('s3') + .2, .4), ry: -.9, mood: t > sa ? 'wow' : 'happy' });
  }
  // bubbles
  let k = 0; for (let i = 0; i < 40; i++, k++) { const ph = (t * .3 + i / 40) % 1; tankBub.put(k, (hash2(i, 1) - .5) * 25, .8 + ph * 16.5, -3 + hash2(i, 2) * 6, (.2 + hash2(i, 3) * .5) * Math.sin(ph * 3.1)); } for (; k < tankBub.n; k++) tankBub.hide(k); tankBub.commit();
  tankSurf.position.y = 18 + Math.sin(t * 2) * .05;
  const e = eio(P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1])));
  setCamO('tank', V(lerp(s2 ? -6 : 7, s2 ? 3 : -3, e), lerp(14, 12, e), lerp(64, 58, e)), V(0, 11, 0), 46);
}

// ===================================================================================== SHOT: cutaway (s4, s5, s6, s8)
function cutShot(t, ln) {
  const d = depthAt(t), c = cutw.sub, vel = (depthAt(t + .06) - depthAt(t - .06)) / .12, uw = 1;
  c.root.rotation.order = 'YZX'; c.root.position.set(0, Math.sin(t * 1.2) * .12, 0); c.root.rotation.set(0, 0, -cl(vel * .012, -.1, .1) + Math.sin(t * .8) * .01);
  c.prop.rotation.x = t * 5;
  const surfY = 1.5 + d; bdCut.userData.u.surfY.value = surfY; bdCut.userData.u.deepK.value = cl(d / 110); surfLine.position.y = surfY; surfLine.visible = d < 18; surfLine.material.opacity = .5 * (1 - sstep(8, 18, d));
  const camX = (ln === 's4') ? lerp(-6, 7, eio(P(t, S('s4'), S('s5')))) : ln === 's5' ? -6 : ln === 's8' ? lerp(5, -1, eio(P(t, S('s8'), S('s9')))) : 0;
  bdCut.position.set(camX, 0, -34);
  setEnv(1, d); skyU.top.value.set('#04304d'); scene.fog.near = 1e5; scene.fog.far = 2e5; hemi.intensity = .5; sun.intensity = .55; sun.color.set('#cfeeff');
  subLight.position.set(800 + camX + 3, 5, 20); subLight.intensity = 120; subLight.color.set('#fff0d0');
  animShafts(cutw.shafts, t, .12 * (1 - cl(d / 50)), 40); cutw.shafts.forEach(m => { m.position.y = surfY - 55; m.position.x = camX + (m.position.x % 40); });
  updSnow(cutw.snow, t, camX, 0, d * .9); cutw.snow.p.material.opacity = .5;
  ruler(t, d, camX);
  // tanks
  const f = fillAt(t);
  c.tanks.forEach(tk => { const f2 = f; tk.water.scale.y = Math.max(f2, .001); tk.water.position.y = -3.9 + 1.15 * f2 + .02; tk.water.visible = f2 > .015; tk.airBox.visible = true; });
  const vOpen = eio(P(t, Wd('s5', 'abre') + .1, Wd('s5', 'válvulas') + .5)) * (1 - eio(P(t, S('s6') + .2, S('s6') + .9)));
  const vOpen2 = eio(P(t, Wd('s8', 'comprimido'), Wd('s8', 'entra'))) * (1 - eio(P(t, 38.2, 38.8)));
  c.tanks.forEach(tk => { tk.wheel.rotation.z = (vOpen * 3.6 + vOpen2 * 3.6) * (tk.s); });
  ventBubbles(cutw.bub, [-6.6, 6.6], t, Wd('s5', 'ar') - .1, 23.9, 1.3);
  flowWater(cutw.flow, [-8.1, 8.1], t, Wd('s5', 'água') - .1, 24.4, 1.5, true);
  // s8: compressed air pushes water out (flow downward)
  if (ln === 's8') flowWater(cutw.flow, [-8.1, 8.1], t, Wd('s8', 'empurra') - .1, 38.5, 1.7, false);
  c.bottles.forEach((b, i) => { b.material = b.material; });
  const pulse = ln === 's8' ? win(t, Wd('s8', 'comprimido') - .1, 38.4, .3) : 0;
  c.screen.material.color.set('#7ff0ff').multiplyScalar(.9 + .6 * pulse * (.5 + .5 * Math.sin(t * 16)));
  // forces arrows (s6 and s8)
  const [W_, E_] = forces(t), showA = ln === 's6' || ln === 's8';
  const a0 = cutw.arr[0], a1 = cutw.arr[1]; a0.position.set(-3.8, -4.6, 2); a0.rotation.set(0, 0, Math.PI); a1.position.set(3.8, 4.6, 2); a1.rotation.set(0, 0, 0);
  setArrow(a0, W_ * 1.15, showA); setArrow(a1, E_ * 1.15, showA);
  // fish
  const fx = ln === 's4' ? camX + 3.6 : ln === 's5' ? -1.2 : ln === 's6' ? 8.6 : camX + 3.6;
  poseFish(cutw.fish, t, { pos: V(fx, ln === 's6' ? 13 : 8.8 + Math.sin(t * 1.5) * .3, 5), s: ln === 's6' ? 1.25 : .9, ry: -.85, mood: ln === 's6' ? 'wow' : 'happy', swim: .6 });
  // camera
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1])), e = eio(u);
  if (ln === 's4') setCamO('cut', V(camX, lerp(2.4, 1, e), lerp(30, 32, e)), V(camX, 0, 0), 44);
  if (ln === 's5') setCamO('cut', V(lerp(-2, -5.4, e), lerp(2.6, 3.2, e), lerp(35, 30, e)), V(-7, 0, 0), 44);
  if (ln === 's6') setCamO('cut', V(lerp(-3, 2, e), lerp(2.5, -1, e), lerp(64, 58, e)), V(0, 1.5, 0), 46);
  if (ln === 's8') setCamO('cut', V(camX, lerp(1.5, 3, e), lerp(33, 36, e)), V(camX, 0, 0), 44);
}

// ===================================================================================== SHOT: deep (s10 pressure, s11 hull)
function deepShot(t, ln) {
  const ox = 0; bdDeep.userData.u.surfY.value = 22; bdDeep.userData.u.deepK.value = .55; bdDeep.position.set(0, 12, -30);
  setEnv(1, 90); skyU.top.value.set('#031d30'); scene.fog.near = 1e5; scene.fog.far = 2e5; hemi.intensity = .5; hemi.color.set('#8fdcff'); sun.intensity = .5; sun.color.set('#bff3ff'); SUN_OFF.set(10, 40, 40);
  subLight.position.set(1205, 2, 16); subLight.intensity = 90; subLight.color.set('#fff0d0');
  const s10 = ln === 's10'; deepSub.root.visible = s10; dial.visible = s10; ringThin.im.visible = ringThick.im.visible = pressArr2.im.visible = !s10; pressArr.im.visible = s10; slabs.forEach(s => s.visible = s10); plusSp.forEach(sp => sp.visible = s10);
  if (s10) {
    deepSub.root.position.y = -5.5 + Math.sin(t * 1.1) * .12; deepSub.prop.rotation.x = t * 3;
    let n = 0;
    slabs.forEach((s, i) => { const tk = 43.95 + i * .36, p = back(P(t, tk, tk + .35)), on = t >= tk; s.visible = on; s.scale.set(1, Math.max(p, .01), 1); s.position.y = s.userData.base + 1.2; s.material.opacity = .22 + .02 * i; plusSp[i].visible = on && t < tk + .9; plusSp[i].position.set(i % 2 ? 8 : -8, s.position.y, 7); plusSp[i].material.opacity = 1 - sstep(tk + .5, tk + .9, t); plusSp[i].scale.set(5 * p, 1.9 * p, 1); if (on) n++; });
    const atm = 1 + n, ang = Math.PI * .8 + ((atm - 1) / 11) * Math.PI * 1.4;
    if (dial.userData.last !== atm) { dialTex.draw(atm); dial.userData.last = atm; }
    needle.rotation.z = -ang - Math.PI / 2 + Math.sin(t * 25) * .012 * (atm > 4 ? 1 : 0);
    dial.scale.setScalar(pop(t, S('s10') + .4, .5));
    for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, rx = lerp(12, 8.7, atm / 11) + 1.2 * Math.sin(t * 6 + i) * .15, ry = lerp(7.6, 5.2, atm / 11); const x = Math.cos(a) * rx, y = -5.5 + Math.sin(a) * ry; pressArr.put(i, x, y, 2 + Math.sin(i * 2) * 2, (.3 + .05 * atm) * (n > 0 ? 1 : 0), 0, 0, a + Math.PI / 2 - Math.PI); }
    pressArr.commit();
    poseFish(fishD, t, { pos: V(-8, -12.8, 5), s: 1.2, ry: -.8, mood: n > 6 ? 'wow' : 'happy', swim: .5 });
    const e = eio(P(t, S('s10'), S('s11')));
    setCamO('deep', V(lerp(-4, 3, e), lerp(11, 9, e), lerp(60, 54, e)), V(0, lerp(5.5, 7, e), 0), 48);
  } else {
    const k = eio(P(t, Wd('s11', 'casco') + .2, Wd('s11', 'amassar') + .9)), R = 4.0, yc = 8.2, cx = [-5.3, 5.3];
    const rr = (th, kk) => R * (1 - .36 * kk * Math.cos(2 * th + .3) + .1 * kk * Math.cos(4 * th) - .06 * kk);
    for (let ri = 0; ri < 2; ri++) {
      const pl = ri ? ringThick : ringThin, kk = ri ? 0 : k;
      for (let i = 0; i < 96; i++) {
        const a = i / 96 * TAU, a2 = (i + 1) / 96 * TAU, x = cx[ri] + Math.cos(a) * rr(a, kk), y = yc + Math.sin(a) * rr(a, kk) * (1 + .12 * kk), x2 = cx[ri] + Math.cos(a2) * rr(a2, kk), y2 = yc + Math.sin(a2) * rr(a2, kk) * (1 + .12 * kk);
        pl.put(i, (x + x2) / 2, (y + y2) / 2, 0, Math.hypot(x2 - x, y2 - y) * 1.12, 0, 0, Math.atan2(y2 - y, x2 - x), ri ? 1.5 : .09, 2.6);
      } pl.commit();
      const act = pop(t, S('s11') + .25, .4);
      for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, rad = rr(a, kk) + (ri ? .6 : .25) + 1.8 + .45 * Math.sin(t * 7 + i) - 1.6 * k * (ri ? 0 : 1) * 0; pressArr2.put(ri * 32 + i, cx[ri] + Math.cos(a) * rad * 1.0 + Math.cos(a) * 1.6, yc + Math.sin(a) * rad * 1.0 + Math.sin(a) * 1.6, 0, .5 * act, 0, 0, a + Math.PI / 2 + Math.PI); }
    }
    pressArr2.commit();
    poseFish(fishD, t, { pos: V(0, 1.2, 5), s: 1.35, ry: -.7, mood: t > Wd('s11', 'amassar') ? 'wow' : 'happy', swim: .5 });
    const e = eio(P(t, S('s11'), S('s12')));
    setCamO('deep', V(lerp(-2, 2, e), lerp(9, 8.2, e), lerp(46, 41, e)), V(0, 7.5, 0), 46);
  }
}

// ===================================================================================== state + boot
function setState(t) {
  const ln = lineOf(t), sn = SHOT[ln]; curT = t;
  for (const k in sets) sets[k].visible = k === sn;
  rimLight.intensity = 0; subLight.intensity = 0;
  if (sn === 'sea') seaShot(t, ln); if (sn === 'tank') tankShot(t, ln); if (sn === 'cut') cutShot(t, ln); if (sn === 'deep') deepShot(t, ln);
  finishFrame(t, sn, CUTS, DOFK, DOFA);
}
bootRender(setState);
await document.fonts.load('900 100px Inter');
window.renderAt(0);
window.READY = true;
