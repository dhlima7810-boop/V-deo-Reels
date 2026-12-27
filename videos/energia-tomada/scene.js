// Como a energia chega na sua tomada — "a Fagulha". Realistic explainer: hydro dam -> generator -> step-up -> lines -> substation -> pole -> socket.
// Own world per scene, guide spark, whip/dive transitions, IBL + GTAO + DOF + grain. Everything is a pure function of time t.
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
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

// ===================================================================================== palette / helpers
const CYAN = '#8ff0ff', GOLD = '#ffd166', COPPER = '#d07a45';
const sets = {};
function set(name, x) { const g = G(); g.position.set(x, 0, 0); g.visible = false; sets[name] = g; return g; }
const O = n => sets[n].position;
const WP = (n, x, y, z) => V(O(n).x + x, y, z);
function sprite(tex, parent, s = 1, add = false) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); sp.scale.setScalar(s); parent.add(sp); return sp; }
const iconTex = (draw, w = 256, h = 256) => canvasTex(w, h, draw);
const qTex = iconTex((g) => { g.font = '900 230px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 26; g.strokeStyle = '#1a1a1a'; g.strokeText('?', 128, 140); g.fillStyle = '#FFD21F'; g.fillText('?', 128, 140); });
const fireTex = iconTex((g) => { const f = (s, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(128, 236 - 200 * s); g.bezierCurveTo(128 + 120 * s, 236 - 110 * s, 128 + 90 * s, 236, 128, 236); g.bezierCurveTo(128 - 90 * s, 236, 128 - 120 * s, 236 - 110 * s, 128, 236 - 200 * s); g.fill(); }; g.lineWidth = 0; f(1, '#1a1a1a'); f(.92, '#ff5a1f'); f(.66, '#ffb21f'); f(.38, '#fff3a0'); });
const snowTex = iconTex((g) => { g.lineCap = 'round'; for (const [lw, c] of [[34, '#1a1a1a'], [18, '#bfe6ff']]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); const bx = 128 + Math.cos(a) * 62, by = 128 + Math.sin(a) * 62; g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + .7) * 30, by + Math.sin(a + .7) * 30); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a - .7) * 30, by + Math.sin(a - .7) * 30); } g.stroke(); } });
const arrowTex = iconTex((g) => { for (const [lw, c] of [[30, '#1a1a1a'], [0, '#FFD21F']]) { g.fillStyle = c; g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); g.moveTo(20, 100); g.lineTo(150, 100); g.lineTo(150, 50); g.lineTo(236, 128); g.lineTo(150, 206); g.lineTo(150, 156); g.lineTo(20, 156); g.closePath(); if (lw) g.stroke(); else g.fill(); } }, 256, 256);
const ringTex = dynTex(512, 512, (g, w, h, k) => {
  g.clearRect(0, 0, w, h); const c = w / 2, R = 200;
  g.lineCap = 'round'; g.lineWidth = 70; g.strokeStyle = 'rgba(20,20,26,.85)'; g.beginPath(); g.arc(c, c, R, 0, TAU); g.stroke();
  g.lineWidth = 52; g.strokeStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(c, c, R, 0, TAU); g.stroke();
  g.strokeStyle = '#3fb8ff'; g.beginPath(); g.arc(c, c, R, -Math.PI / 2, -Math.PI / 2 + TAU * .568 * k); g.stroke();
  g.font = '900 150px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 22; g.strokeStyle = '#141414';
  const s = (56.8 * k).toFixed(1).replace('.', ',') + '%'; g.strokeText(s, c, c - 8); g.fillStyle = '#fff'; g.fillText(s, c, c - 8);
  g.font = '900 46px Inter, DejaVu Sans'; g.lineWidth = 12; g.strokeText('ÁGUA', c, c + 92); g.fillStyle = '#FFD21F'; g.fillText('ÁGUA', c, c + 92);
});
// tileable water normal map (sum of integer-frequency sines)
function waterNormal(seed, N = 256, k = 2.2) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); const img = g.createImageData(N, N); const r = rng(seed); const wv = [];
  for (let i = 0; i < 16; i++) { const a = 1 + Math.floor(r() * 9), b = Math.floor(r() * 9) - 4; wv.push([a, b, r() * TAU, (.4 + r()) / Math.hypot(a, b)]); }
  const h = (x, y) => { let s = 0; for (const [a, b, p, A] of wv) s += A * Math.sin(TAU * (a * x + b * y) / N + p); return s; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (h(x + 1, y) - h(x - 1, y)) * k, dy = (h(x, y + 1) - h(x, y - 1)) * k; const l = Math.hypot(dx, dy, 1); const i = (y * N + x) * 4; img.data[i] = (-dx / l * .5 + .5) * 255; img.data[i + 1] = (-dy / l * .5 + .5) * 255; img.data[i + 2] = (1 / l * .5 + .5) * 255; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; return tx;
}
function noiseTex(w, h, base, spots, seed, extra) { return canvasTex(w, h, (g) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(seed); for (const [n, col, s0, s1, a0, a1] of spots) for (let i = 0; i < n; i++) { g.globalAlpha = a0 + r() * (a1 - a0); g.fillStyle = col; const s = s0 + r() * (s1 - s0); g.fillRect(r() * w, r() * h, s, s); } g.globalAlpha = 1; if (extra) extra(g, w, h, r); }); }
const rep = (tx, a, b) => { tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(a, b); tx.anisotropy = 8; return tx; };
// beam between two points (for lattice structures), returns a geometry
function beamGeo(a, b, th) { const len = a.distanceTo(b); const g = new THREE.BoxGeometry(th, th, len); const m = new THREE.Matrix4().lookAt(a, b, Math.abs(b.y - a.y) > .99 * len ? V(1, 0, 0) : V(0, 1, 0)); m.setPosition(a.clone().add(b).multiplyScalar(.5)); g.applyMatrix4(m); return g; }
function cylBetween(a, b, r, parent, mat, seg = 12) { const len = a.distanceTo(b); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
// catenary-ish sag between a and b
function sagPts(a, b, sag, n = 24) { const p = []; for (let i = 0; i <= n; i++) { const u = i / n; const q = a.clone().lerp(b, u); q.y -= sag * 4 * u * (1 - u); p.push(q); } return p; }
const wireM = new THREE.MeshStandardMaterial({ color: '#3b3f44', roughness: .45, metalness: .8 });
function wire(parent, pts, r = .1, mat = wireM) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, r, 5, false), mat); m.castShadow = true; parent.add(m); return m; }

// ---------- lattice transmission tower (merged geometry) ----------
const steelM = new THREE.MeshStandardMaterial({ color: '#a9b1b8', roughness: .38, metalness: .85 });
const insM = new THREE.MeshPhysicalMaterial({ color: '#5f8a6e', roughness: .15, clearcoat: 1, transmission: 0, transparent: true, opacity: .92 });
function towerGeo(H = 48, B = 9) {
  const gs = [], ins = [], th = .32; const top = B * .16, waist = H * .62;
  const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  const at = (y) => y < waist ? lerp(B / 2, top, y / waist) : top;
  for (const [sx, sz] of legs) { gs.push(beamGeo(V(sx * B / 2, 0, sz * B / 2), V(sx * top, waist, sz * top), th * 1.6)); gs.push(beamGeo(V(sx * top, waist, sz * top), V(sx * top * .8, H, sz * top * .8), th * 1.3)); }
  const lv = [0, 6, 12.5, 19, 25.5, waist, H * .74, H * .88, H];
  for (let i = 0; i < lv.length - 1; i++) {
    const y0 = lv[i], y1 = lv[i + 1], w0 = at(y0), w1 = at(y1);
    for (let f = 0; f < 4; f++) { const [ax, az] = legs[f], [bx, bz] = legs[(f + 1) % 4];
      gs.push(beamGeo(V(ax * w0, y0, az * w0), V(bx * w1, y1, bz * w1), th * .8)); gs.push(beamGeo(V(bx * w0, y0, bz * w0), V(ax * w1, y1, az * w1), th * .8)); gs.push(beamGeo(V(ax * w1, y1, az * w1), V(bx * w1, y1, bz * w1), th * .9)); }
  }
  const attach = [];
  for (const [y, half] of [[H * .62, 9], [H * .74, 11], [H * .88, 8]]) {
    for (const s of [-1, 1]) { const tip = V(s * half, y, 0); gs.push(beamGeo(V(s * top, y, top), tip, th)); gs.push(beamGeo(V(s * top, y, -top), tip, th)); gs.push(beamGeo(V(s * top, y + 3.2, 0), tip, th * .8));
      for (let k = 0; k < 9; k++) { const d = new THREE.CylinderGeometry(.55, .55, .22, 10); d.translate(s * half, y - .8 - k * .5, 0); ins.push(d); } attach.push(V(s * half, y - 5.4, 0)); }
  }
  gs.push(beamGeo(V(-3, H, 0), V(3, H, 0), th)); // earth-wire peak
  return { steel: mergeGeometries(gs), ins: mergeGeometries(ins), attach, H };
}
const TW = towerGeo();
function tower(parent, x, y, z, ry = 0, s = 1) { const g = G(parent); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); const a = new THREE.Mesh(TW.steel, steelM); a.castShadow = true; g.add(a); const b = new THREE.Mesh(TW.ins, insM); g.add(b); g.updateMatrixWorld(true); g.userData.att = TW.attach.map(p => p.clone().multiplyScalar(s).applyAxisAngle(V(0, 1, 0), ry).add(V(x, y, z))); return g; }

// ---------- power transformer (tank, radiators, bushings) ----------
const paintM = new THREE.MeshPhysicalMaterial({ color: '#7d8a84', roughness: .5, metalness: .35, clearcoat: .3 });
const porcM = new THREE.MeshPhysicalMaterial({ color: '#6b3a26', roughness: .18, clearcoat: 1 });
const porcG = new THREE.MeshPhysicalMaterial({ color: '#9aa3a6', roughness: .2, clearcoat: 1 });
function bushingGeo(h, r) { const gs = []; const n = Math.round(h / .7); for (let k = 0; k < n; k++) { const d = new THREE.CylinderGeometry(r * 1.9, r * 1.9, .18, 14); d.translate(0, k * .7 + .35, 0); gs.push(d); } const c = new THREE.CylinderGeometry(r, r * 1.1, h, 12); c.translate(0, h / 2, 0); gs.push(c); return mergeGeometries(gs); }
function transformer(parent, x, z, s = 1, hvMat = porcM) {
  const g = G(parent); g.position.set(x, 0, z); g.scale.setScalar(s);
  mk(RBOX(14, 12, 9, .4), paintM, 0, 7, 0, g); mk(BOX(15.5, .6, 10.5), paintM, 0, 13.2, 0, g); mk(BOX(16, 1, 11), M('#5a5f5c'), 0, .5, 0, g);
  for (const sz of [-1, 1]) for (let k = 0; k < 9; k++) mk(BOX(.25, 9, 3.2), paintM, -6 + k * 1.5, 6.5, sz * 6.4, g);
  mk(CYL(1.6, 1.6, 9, 18), paintM, -2, 17, -3.2, g).rotation.z = Math.PI / 2;
  mk(BOX(.4, 3.4, .4), paintM, -5, 15, -3.2, g); mk(BOX(.4, 3.4, .4), paintM, 1, 15, -3.2, g);
  const hv = [], lv = []; const HB = bushingGeo(8.5, .45), LB = bushingGeo(3.5, .4);
  for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(HB, hvMat); b.position.set(-4 + k * 4, 13.5, 1.8); b.castShadow = true; g.add(b); hv.push(V(-4 + k * 4, 22.2, 1.8)); const l = new THREE.Mesh(LB, porcG); l.position.set(-4 + k * 4, 13.5, -1.4); g.add(l); lv.push(V(-4 + k * 4, 17.1, -1.4)); }
  // hum glow ring (pulse when energised)
  const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(CYAN).multiplyScalar(2.2), toneMapped: false, transparent: true, opacity: 0, depthWrite: false });
  const rings = hv.map(p => { const r = new THREE.Mesh(new THREE.TorusGeometry(1.2, .12, 6, 24), glowM); r.rotation.x = Math.PI / 2; r.position.copy(p); g.add(r); return r; });
  g.userData = { hv, lv, glowM, rings }; return g;
}

// ---------- terrain with vertex colours ----------
function terrain(parent, size, seg, hf, colf) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = hf(x, z); p.setY(i, y); }
  geo.computeVertexNormals(); const n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) { colf(c, p.getX(i), p.getY(i), p.getZ(i), n.getY(i)); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, map: rep(noiseTex(256, 256, '#ffffff', [[2600, '#000', 1, 3, .04, .14], [900, '#fff', 1, 2, .05, .2]], 9), 90, 90) }));
  m.receiveShadow = true; parent.add(m); return m;
}
function forest(parent, n, seed, region, hf, ok, cols = ['#1f4a2a', '#2a5a30', '#17391f'], sc = [2.4, 4.6]) {
  const r = rng(seed); const geo = mergeGeometries([new THREE.ConeGeometry(1, 2.6, 7).translate(0, 2.1, 0), new THREE.ConeGeometry(.8, 2, 7).translate(0, 3.3, 0), new THREE.CylinderGeometry(.12, .16, 1, 5).translate(0, .5, 0)]);
  const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: .9 }), n); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); let k = 0;
  for (let i = 0; i < n * 6 && k < n; i++) { const x = lerp(region[0], region[1], r()), z = lerp(region[2], region[3], r()), y = hf(x, z); if (!ok(x, y, z)) continue; const s = lerp(sc[0], sc[1], r()); q.setFromAxisAngle(V(0, 1, 0), r() * TAU); m4.compose(V(x, y - .3, z), q, V(s * (.8 + r() * .4), s, s * (.8 + r() * .4))); im.setMatrixAt(k, m4); im.setColorAt(k, new THREE.Color(cols[Math.floor(r() * cols.length)]).multiplyScalar(.8 + r() * .4)); k++; }
  im.count = k; im.castShadow = true; im.receiveShadow = true; parent.add(im); return im;
}

// ---------- FAGULHA (guide spark with a face) ----------
function makeFag() {
  const root = G(), face = G(root);
  const core = mk(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color('#bff4ff').multiplyScalar(1.15), toneMapped: false }), 0, 0, 0, face, false);
  const shell = mk(new THREE.SphereGeometry(1.25, 28, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color('#3fc8ff').multiplyScalar(.9), toneMapped: false, transparent: true, opacity: .35, depthWrite: false }), 0, 0, 0, face, false);
  const halo = sprite(softDot, root, 5.5, true); halo.material.color = new THREE.Color('#3fb8ff'); halo.material.opacity = .5;
  const black = new THREE.MeshBasicMaterial({ color: '#0d1420' });
  const eyes = [-1, 1].map(k => { const e = mk(new THREE.SphereGeometry(.2, 12, 10), black, k * .38, .22, 1.08, face, false); e.scale.set(1, 1.35, .6); return e; });
  const mouth = mk(new THREE.TorusGeometry(.2, .055, 6, 14, Math.PI), black, 0, -.12, 1.06, face, false); mouth.rotation.z = Math.PI;
  const trail = []; for (let i = 0; i < 14; i++) { const sp = sprite(softDot, scene, 1, true); sp.material.color = new THREE.Color('#8fe8ff'); trail.push(sp); }
  const bolts = []; for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color('#bff6ff').multiplyScalar(2.2), toneMapped: false })); root.add(l); bolts.push(l); }
  root.visible = false; return { root, face, core, shell, halo, eyes, mouth, trail, bolts };
}
const fag = makeFag();
const ZAP_R = rng(77);
function zapGeo(m, len, seed) { const r = rng(seed), pts = []; const a = r() * TAU, b = (r() - .5) * 2; const dir = V(Math.cos(a), b, Math.sin(a)).normalize(); for (let i = 0; i <= 6; i++) { const q = dir.clone().multiplyScalar(1.1 + len * i / 6); q.add(V((r() - .5) * .5, (r() - .5) * .5, (r() - .5) * .5)); pts.push(q); } m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, .05, 4, false); }

// ===================================================================================== QUARTO (s1, s11a) — 1 unit = 1 cm
const QT = set('quarto', 0);
const wallTex = rep(noiseTex(512, 512, '#c9c2b6', [[9000, '#8a8070', 1, 2, .05, .16], [5000, '#ffffff', 1, 2, .05, .14]], 3), 3, 3);
mk(new THREE.PlaneGeometry(260, 160), new THREE.MeshStandardMaterial({ map: wallTex, roughness: .9, color: '#b8c3c9' }), 0, 50, 0, QT, false);
const woodTex = rep(canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#7a4a2a'; g.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(${40 + r() * 40},${20 + r() * 20},10,${.15 + r() * .25})`; g.lineWidth = 1 + r() * 3; g.beginPath(); const y = r() * h; g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * .01 + i) * 6 + (r() - .5) * 2); g.stroke(); } }), 2, 2);
const desk = mk(BOX(260, 3, 70), new THREE.MeshPhysicalMaterial({ map: woodTex, roughness: .45, clearcoat: .5, clearcoatRoughness: .3 }), 0, -1.5, 35, QT);
mk(BOX(260, 8, .8), M('#e8e2d6'), 0, 4, .4, QT, false); // baseboard / backsplash
// outlet plate with two Brazilian 3-pin sockets
const plateM = new THREE.MeshPhysicalMaterial({ color: '#f4f2ee', roughness: .32, clearcoat: .6 });
const OUT = G(QT); OUT.position.set(0, 30, 0);
mk(RBOX(8, 12.5, 1.1, .5), plateM, 0, 0, .55, OUT);
const SOCK = [3.1, -3.1];
for (const sy of SOCK) { const rec = mk(CYL(2.25, 2.25, .6, 40), M('#e9e6e0', { roughness: .4 }), 0, sy, 1.0, OUT); rec.rotation.x = Math.PI / 2;
  for (const [hx, hy] of [[-1.05, .25], [1.05, .25], [0, -.75]]) { const h = mk(CYL(.32, .32, .7, 16), M('#141414', { roughness: .9 }), hx, sy + hy, 1.1, OUT, false); h.rotation.x = Math.PI / 2; } }
const holeGlow = mk(new THREE.CircleGeometry(.3, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(CYAN).multiplyScalar(3), toneMapped: false, transparent: true, opacity: 0 }), 0, SOCK[0] - .75, 1.47, OUT, false);
// charger in lower socket + cable to phone
const CH = G(OUT); CH.position.set(0, SOCK[1], 1.3);
mk(RBOX(4.6, 4.6, 3.2, .7), new THREE.MeshPhysicalMaterial({ color: '#fafafa', roughness: .25, clearcoat: .8 }), 0, 0, 1.6, CH);
mk(RBOX(1.5, .8, .3, .1), M('#cfcfcf'), 0, -1.2, 3.25, CH, false);
const chLed = mk(new THREE.SphereGeometry(.18, 8, 6), new THREE.MeshBasicMaterial({ color: '#000', toneMapped: false }), 1.4, 1.5, 3.2, CH, false);
const cabM = new THREE.MeshPhysicalMaterial({ color: '#f2f2f2', roughness: .35, clearcoat: .5 });
wire(QT, [V(0, 25.5, 4.3), V(0, 20, 6.5), V(1, 10, 9), V(3, 2, 12), V(5, .4, 15), V(9, .4, 17.5), V(13, .4, 19.5)], .28, cabM);
// phone on the desk
const PH = G(QT); PH.position.set(17, .45, 20); PH.rotation.y = -.25;
mk(RBOX(7.4, .8, 15.4, .9), new THREE.MeshPhysicalMaterial({ color: '#1d2230', roughness: .25, metalness: .6, clearcoat: 1 }), 0, 0, 0, PH);
const scr = dynTex(320, 660, (g, w, h, k, on) => {
  g.fillStyle = '#05060a'; g.fillRect(0, 0, w, h); if (on <= 0) return; g.globalAlpha = on;
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d2a4a'); gr.addColorStop(1, '#091422'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 86px Inter, DejaVu Sans'; g.fillText('22:47', w / 2, 150);
  const cx = w / 2, cy = 380; g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 16; g.beginPath(); g.arc(cx, cy, 92, 0, TAU); g.stroke();
  g.strokeStyle = '#4dff9a'; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, 92, -Math.PI / 2, -Math.PI / 2 + TAU * k); g.stroke();
  g.fillStyle = '#4dff9a'; g.beginPath(); g.moveTo(cx + 10, cy - 50); g.lineTo(cx - 28, cy + 8); g.lineTo(cx - 2, cy + 8); g.lineTo(cx - 10, cy + 50); g.lineTo(cx + 28, cy - 8); g.lineTo(cx + 2, cy - 8); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.font = '700 48px Inter, DejaVu Sans'; g.fillText(Math.round(k * 100) + '%', cx, cy + 170); g.globalAlpha = 1;
});
const scrM = new THREE.MeshBasicMaterial({ map: scr.tex, toneMapped: false });
const screen = mk(new THREE.PlaneGeometry(6.8, 14.6), scrM, 0, .42, 0, PH, false); screen.rotation.x = -Math.PI / 2;
const phoneLight = new THREE.PointLight('#7fd0ff', 0, 30, 1.5); phoneLight.position.set(17, 6, 20); QT.add(phoneLight);
// props: mug, books, plant, window at night
const mug = G(QT); mug.position.set(-24, 0, 22); mk(CYL(4, 3.7, 9, 28), new THREE.MeshPhysicalMaterial({ color: '#e05a3a', roughness: .3, clearcoat: .8 }), 0, 4.5, 0, mug); mk(new THREE.TorusGeometry(2.3, .55, 8, 18, Math.PI), M('#e05a3a'), 4, 4.8, 0, mug).rotation.z = -Math.PI / 2;
for (let i = 0; i < 4; i++) mk(RBOX(18 - i * 1.5, 3, 24 - i, .3), M(['#2f4a7a', '#d9b44a', '#3a6a4a', '#8a3a3a'][i]), -50, 1.5 + i * 3, 25, QT).rotation.y = .15 * (i % 2 ? 1 : -1);
const pl = G(QT); pl.position.set(48, 0, 14); mk(CYL(5.5, 4.2, 10, 20), new THREE.MeshPhysicalMaterial({ color: '#d8cfc0', roughness: .6 }), 0, 5, 0, pl);
for (let i = 0; i < 9; i++) { const l = mk(new THREE.SphereGeometry(3, 10, 8), M(i % 2 ? '#2e7a4a' : '#3d9a5a', { roughness: .6 }), Math.cos(i * 2.1) * 3, 13 + i * 1.6, Math.sin(i * 2.1) * 2, pl, false); l.scale.set(.45, 1.6, .2); l.rotation.set(Math.sin(i) * .4, i, Math.cos(i * 2.1) * .7); }
const lampQ = new THREE.PointLight('#ffc98a', 2600, 260, 1.6); lampQ.position.set(-40, 70, 60); QT.add(lampQ);
const fillQ = new THREE.PointLight('#8fb4ff', 500, 300, 1.8); fillQ.position.set(60, 40, 90); QT.add(fillQ);

// ===================================================================================== REPRESA (s2, s3a, s11b) — 1 unit = 1 m
const RP = set('represa', 1000);
const valV = (x, z) => Math.abs(x + 10 * Math.sin(z * .006));
function hRep(x, z) {
  const v = valV(x, z); let h = 100 * sstep(40, 210, v) + 34 * (fbm(x * .007 + 3, z * .007) - .5) * sstep(10, 90, v) + 6 * (fbm(x * .03, z * .03) - .5) - 4 * (1 - sstep(0, 45, v));
  h += 170 * sstep(450, 1000, Math.hypot(x, z + 200)) * (fbm(x * .003 + 9, z * .003) + .2); return h;
}
const DAM_H = 60, DAM_HALF = 160;
const zc = x => -Math.pow(Math.min(Math.abs(x), DAM_HALF) / DAM_HALF, 2) * 26;
const zFace = (x, y) => zc(x) + 6 + Math.pow(1 - cl(y / DAM_H), 1.25) * 24;
terrain(RP, 2600, 230, hRep, (c, x, y, z, ny) => { const rock = sstep(.86, .7, ny); c.set('#4d6a34').lerp(new THREE.Color('#7c8a4a'), sstep(40, 140, y) * .6).lerp(new THREE.Color('#8d8470'), rock * .85); if (y < 3) c.lerp(new THREE.Color('#6b5e48'), .7); if (y > 200) c.lerp(new THREE.Color('#9aa0a8'), sstep(200, 280, y)); });
const concTex = rep(noiseTex(512, 512, '#bdb7aa', [[12000, '#6e685e', 1, 2, .05, .2], [4000, '#fff', 1, 2, .05, .15]], 4, (g, w, h, r) => { g.strokeStyle = 'rgba(70,64,56,.35)'; g.lineWidth = 2; for (let y = 32; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let i = 0; i < 40; i++) { const x = r() * w; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(60,55,45,.18)'); gr.addColorStop(1, 'rgba(60,55,45,0)'); g.fillStyle = gr; g.fillRect(x, 0, 3 + r() * 10, h * (.3 + r() * .7)); } }), 8, 2);
const concM = new THREE.MeshStandardMaterial({ map: concTex, roughness: .82, color: '#d6d0c4' });
{ // dam body: box remapped to an arched, battered wall
  const g = new THREE.BoxGeometry(DAM_HALF * 2, DAM_H, 12, 96, 12, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + DAM_H / 2, z = p.getZ(i); p.setXYZ(i, x, y, z > 0 ? zFace(x, y) : zc(x) - 6); }
  g.computeVertexNormals(); const d = mk(g, concM, 0, -2, 0, RP); }
// crest road + lamp posts
mk(BOX(DAM_HALF * 2, 1.2, 14), M('#9a958a'), 0, DAM_H - 1.4, -1, RP); // (flat; arch hidden at crest distance)
const crestLamps = [];
for (let i = -7; i <= 7; i++) { const x = i * 20; const lp = mk(CYL(.15, .2, 6, 6), M('#555'), x, DAM_H + 1, zc(x) + 5, RP, false); crestLamps.push(mk(new THREE.SphereGeometry(.45, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(2.5), toneMapped: false }), x, DAM_H + 4.2, zc(x) + 5, RP, false)); }
// reservoir (shape clipped by the arch)
const wN = waterNormal(11); const resM = new THREE.MeshPhysicalMaterial({ color: '#1d4a55', roughness: .06, metalness: .1, normalMap: wN, normalScale: new THREE.Vector2(.5, .5), clearcoat: 1, clearcoatRoughness: .05 }); wN.repeat.set(30, 30);
{ const sh = new THREE.Shape(); sh.moveTo(-1300, -zc(-1300) + 1); for (let x = -1300; x <= 1300; x += 20) sh.lineTo(x, -zc(x) + 1); sh.lineTo(1300, 1400); sh.lineTo(-1300, 1400); sh.closePath(); const r = mk(new THREE.ShapeGeometry(sh), resM, 0, DAM_H - 3.5, 0, RP, false); r.rotation.x = -Math.PI / 2; r.receiveShadow = true; }
const rivN = waterNormal(23); rivN.repeat.set(20, 60); const rivM = new THREE.MeshPhysicalMaterial({ color: '#2a5a5a', roughness: .1, normalMap: rivN, normalScale: new THREE.Vector2(.7, .7), clearcoat: 1 });
const river = mk(new THREE.PlaneGeometry(600, 1800), rivM, 0, .6, 920, RP, false); river.rotation.x = -Math.PI / 2;
// spillway chute (x 55..105): foam flowing down the downstream face
const foamTex = canvasTex(256, 512, (g, w, h) => { g.clearRect(0, 0, w, h); const r = rng(8); for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, l = 20 + r() * 120; const gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, `rgba(255,255,255,${.35 + r() * .5})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + r() * 7, l); g.fillRect(x, y - h, 2 + r() * 7, l); } });
foamTex.wrapS = foamTex.wrapT = THREE.RepeatWrapping; foamTex.repeat.set(3, 2);
const foamM = new THREE.MeshStandardMaterial({ color: '#eaf6f8', map: foamTex, alphaMap: foamTex, transparent: true, roughness: .3, emissive: '#3a5a60', emissiveIntensity: .5, depthWrite: false, side: THREE.DoubleSide });
const waterUnder = new THREE.MeshPhysicalMaterial({ color: '#4f8a8e', roughness: .15, clearcoat: 1, normalMap: rivN });
function faceStrip(x0, x1, off, mat) { const nx = 12, ny = 40, pos = [], uv = [], idx = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = lerp(x0, x1, i / nx), y = DAM_H * (1 - j / ny) - 1.5; pos.push(x, y, zFace(x, y) + off); uv.push(i / nx, 1 - j / ny); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return mk(g, mat, 0, 0, 0, RP, false); }
faceStrip(55, 105, .25, waterUnder); faceStrip(55, 105, .6, foamM); faceStrip(56, 104, 1.1, foamM);
for (let i = 0; i <= 5; i++) { const x = 55 + i * 10; mk(BOX(2.2, 10, 12), concM, x, DAM_H + 2, zc(x) - 1, RP); }
mk(BOX(52, 1.6, 6), M('#7c7a74'), 80, DAM_H + 7.5, zc(80) - 1, RP);
// plunge pool foam + mist
const poolFoam = mk(new THREE.CircleGeometry(30, 32), new THREE.MeshStandardMaterial({ color: '#ffffff', map: foamTex, alphaMap: foamTex, transparent: true, depthWrite: false, roughness: .4 }), 80, 1.2, zFace(80, 0) + 14, RP, false); poolFoam.rotation.x = -Math.PI / 2; poolFoam.scale.y = .6;
const MIST_N = 260, mistBase = [], mistPos = new Float32Array(MIST_N * 3); { const r = rng(31); for (let i = 0; i < MIST_N; i++) mistBase.push([55 + r() * 50, r(), r() * 30, r()]); }
const mistGeo = new THREE.BufferGeometry(); mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
const mist = new THREE.Points(mistGeo, new THREE.PointsMaterial({ size: 14, map: softDot, transparent: true, opacity: .32, depthWrite: false, color: '#f2fbff' })); mist.frustumCulled = false; RP.add(mist);
// powerhouse + penstocks at the base (left side)
const PWH = G(RP); PWH.position.set(-55, 0, zFace(-55, 0) + 18);
mk(BOX(56, 20, 22), new THREE.MeshStandardMaterial({ map: concTex, color: '#e4dfd4', roughness: .75 }), 0, 10, 0, PWH);
mk(BOX(58, 1.5, 24), M('#6e6a62'), 0, 20.6, 0, PWH);
const winM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf8a').multiplyScalar(1.4), toneMapped: false });
for (let i = 0; i < 9; i++) mk(BOX(3.6, 8, .3), winM, -22 + i * 5.5, 12, 11.1, PWH, false);
const penM = new THREE.MeshStandardMaterial({ color: '#59606a', roughness: .4, metalness: .7 });
for (let i = 0; i < 4; i++) { const x = -73 + i * 12; cylBetween(V(x, 44, zFace(x, 44) - 1), V(x, 12, zFace(-55, 0) + 7), 2.2, RP, penM, 20); }
const repTowers = [tower(RP, -40, hRep(-40, 140), 140, .2, 1), tower(RP, -10, hRep(-10, 300), 300, .1, 1), tower(RP, 30, hRep(30, 470), 470, .1, 1)];
for (let i = 0; i < repTowers.length - 1; i++) for (let k = 0; k < 6; k++) wire(RP, sagPts(repTowers[i].userData.att[k], repTowers[i + 1].userData.att[k], 7), .18);
forest(RP, 2600, 41, [-900, 900, -900, 1100], hRep, (x, y, z) => y > 8 && y < 190 && !(z < 0 && y < DAM_H) && !(Math.abs(x) < DAM_HALF + 10 && Math.abs(z) < 60) && valV(x, z) > 85);

// ===================================================================================== MAQUINA (s3b, s4) — turbine + generator cutaway, 1 unit = 25 cm
const MQ = set('maquina', 2000);
const bronzeM = new THREE.MeshPhysicalMaterial({ color: '#b98a4e', roughness: .22, metalness: 1, clearcoat: .3 });
const chromeM = new THREE.MeshStandardMaterial({ color: '#c9ced4', roughness: .28, metalness: 1 });
const darkSteel = new THREE.MeshStandardMaterial({ color: '#3a4048', roughness: .45, metalness: .7, side: THREE.DoubleSide });
// hall: back wall + floor + hazard stripes
const hallTex = rep(noiseTex(512, 512, '#5d6066', [[9000, '#2a2c30', 1, 3, .05, .2]], 6, (g, w, h) => { g.strokeStyle = 'rgba(20,20,24,.5)'; g.lineWidth = 3; for (let x = 0; x < w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } }), 6, 4);
mk(new THREE.PlaneGeometry(300, 200), new THREE.MeshStandardMaterial({ map: hallTex, roughness: .85 }), 0, 40, -40, MQ, false);
const pitFloor = mk(new THREE.PlaneGeometry(300, 200), new THREE.MeshStandardMaterial({ map: rep(noiseTex(256, 256, '#47494d', [[5000, '#222', 1, 3, .05, .2]], 7), 20, 14), roughness: .55, metalness: .2 }), 0, -9, 0, MQ); pitFloor.rotation.x = -Math.PI / 2;
const hazTex = rep(canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#ffc21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#151515'; for (let x = -64; x < w + 64; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 64, 0); g.lineTo(x + 32, 0); g.closePath(); g.fill(); } }), 20, 1);
mk(BOX(300, 2, 1), new THREE.MeshStandardMaterial({ map: hazTex, roughness: .6 }), 0, 30, -39.4, MQ, false);
// spiral casing (cut-away: back part only) + stay vanes
const casing = mk(new THREE.TorusGeometry(13, 4, 18, 64, Math.PI * 1.25), darkSteel, 0, 0, 0, MQ); casing.rotation.x = Math.PI / 2; casing.rotation.z = Math.PI * .875;
for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; if (Math.sin(a) > -.2) continue; const v = mk(BOX(.25, 5, 2.2), chromeM, Math.cos(a) * 9.4, 0, Math.sin(a) * 9.4, MQ); v.rotation.y = -a + .6; }
// Francis runner
const RUN = G(MQ);
mk(CYL(3, 2.2, 5, 28), bronzeM, 0, .5, 0, RUN); mk(new THREE.ConeGeometry(2.2, 3.4, 28), bronzeM, 0, -3.6, 0, RUN).rotation.x = Math.PI;
mk(new THREE.TorusGeometry(6.6, .55, 12, 48), bronzeM, 0, -2.2, 0, RUN).rotation.x = Math.PI / 2;
mk(CYL(6.8, 6.8, .6, 48), bronzeM, 0, 2.7, 0, RUN);
for (let k = 0; k < 13; k++) { // twisted blade
  const g = new THREE.BoxGeometry(4.2, 4.6, .28, 8, 8, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const tw = (y / 4.6) * .9 + x * .12; p.setXYZ(i, x * Math.cos(tw) - z * Math.sin(tw), y, x * Math.sin(tw) + z * Math.cos(tw) + x * x * .05); }
  g.computeVertexNormals(); const b = new THREE.Mesh(g, bronzeM); const a = k / 13 * TAU; b.position.set(Math.cos(a) * 4.6, 0, Math.sin(a) * 4.6); b.rotation.y = -a; b.castShadow = true; RUN.add(b); }
// swirling water particles
const SW_N = 900, swBase = [], swPos = new Float32Array(SW_N * 3), swCol = new Float32Array(SW_N * 3); { const r = rng(55); for (let i = 0; i < SW_N; i++) { swBase.push([r(), r(), (r() - .5) * 6, r()]); const c = new THREE.Color().setHSL(.53 + r() * .05, .7, .55 + r() * .35); swCol.set([c.r, c.g, c.b], i * 3); } }
const swGeo = new THREE.BufferGeometry(); swGeo.setAttribute('position', new THREE.BufferAttribute(swPos, 3)); swGeo.setAttribute('color', new THREE.BufferAttribute(swCol, 3));
const swirl = new THREE.Points(swGeo, new THREE.PointsMaterial({ size: .5, map: softDot, transparent: true, opacity: .75, vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending })); swirl.frustumCulled = false; MQ.add(swirl);
// shaft + generator above
mk(CYL(1.3, 1.3, 40, 24), chromeM, 0, 22, 0, MQ);
const deck = mk(new THREE.CylinderGeometry(26, 26, 1.2, 64, 1, false, Math.PI * .25, Math.PI * 1.5), new THREE.MeshStandardMaterial({ color: '#4a4e55', roughness: .5, metalness: .6, map: rep(noiseTex(128, 128, '#888', [[900, '#333', 2, 4, .2, .5]], 8), 18, 18) }), 0, 33, 0, MQ); deck.rotation.y = Math.PI * .5;
const GEN_Y = 41;
const stator = mk(new THREE.CylinderGeometry(15.5, 15.5, 12, 72, 1, true, Math.PI * .3, Math.PI * 1.4), darkSteel, 0, GEN_Y, 0, MQ);
mk(new THREE.CylinderGeometry(15.6, 15.6, .8, 72, 1, true, Math.PI * .3, Math.PI * 1.4), M('#e0b23a', { metalness: .4, roughness: .4, side: THREE.DoubleSide }), 0, GEN_Y + 6.2, 0, MQ);
const copperM = () => new THREE.MeshPhysicalMaterial({ color: COPPER, roughness: .28, metalness: 1, clearcoat: .4, emissive: '#ff7a2a', emissiveIntensity: 0 });
const coils = []; const COIL_N = 30;
for (let k = 0; k < COIL_N; k++) { const a = Math.PI * .7 + k / COIL_N * Math.PI * 1.6; if (a > Math.PI * 2.3) continue; const m = copperM(); const c = mk(new THREE.TorusGeometry(1.0, .42, 10, 20), m, Math.cos(a) * 13.6, GEN_Y, Math.sin(a) * 13.6, MQ); c.scale.set(1, 4.6, 1); c.rotation.y = -a + Math.PI / 2; coils.push({ m, a, mesh: c }); }
const ROT = G(MQ); ROT.position.y = GEN_Y;
mk(CYL(11, 11, 11, 64), M('#2d3138', { metalness: .8, roughness: .35 }), 0, 0, 0, ROT); mk(CYL(11.4, 11.4, .6, 64), chromeM, 0, 5.7, 0, ROT); mk(CYL(11.4, 11.4, .6, 64), chromeM, 0, -5.7, 0, ROT);
mk(CYL(3, 3, 1.2, 24), chromeM, 0, 6.2, 0, ROT); for (let k = 0; k < 6; k++) { const sp = mk(BOX(16, .6, 1.4), M('#1c1f24', { metalness: .7, roughness: .4 }), 0, 5.9, 0, ROT); sp.rotation.y = k / 6 * Math.PI; }
const POLE_N = 12;
for (let k = 0; k < POLE_N; k++) { const a = k / POLE_N * TAU; const pm = new THREE.MeshPhysicalMaterial({ color: k % 2 ? '#d8302a' : '#2a62d8', roughness: .3, clearcoat: 1, clearcoatRoughness: .1 }); const p = mk(RBOX(4.2, 9.6, 1.6, .5), pm, Math.cos(a) * 11.3, 0, Math.sin(a) * 11.3, ROT); p.rotation.y = -a + Math.PI / 2; }
const hallLights = [[-30, 60, 10, '#cfe6ff', 3500], [30, 55, 20, '#ffd8a8', 2600], [0, 16, 34, '#7fd6ff', 700]].map(([x, y, z, c, i]) => { const l = new THREE.PointLight(c, i, 200, 1.7); l.position.set(x, y, z); MQ.add(l); return l; });
const genGlow = new THREE.PointLight('#ff9a4a', 0, 60, 1.6); genGlow.position.set(0, GEN_Y, 8); MQ.add(genGlow);
bokeh(MQ, ['#ffd9a8', '#8fd0ff'], [240, 120], 50, -38, -30, [[40, 6, .5]], 12);

// ===================================================================================== LINHA (s5, s6, s7) — step-up yard + transmission line at blue hour, 1 unit = 1 m
const LN = set('linha', 3000);
const lineX = z => 14 * Math.sin(z * .0035);
function hLin(x, z) { const d = Math.abs(x - lineX(z)); let h = 38 * (fbm(x * .0045 + 1, z * .0045 + 5) - .45) + 10 * (fbm(x * .02, z * .02) - .5); h *= sstep(80, 200, Math.hypot(x, z)); h += 140 * sstep(1200, 2400, -z) * fbm(x * .002, z * .002 + 3); return h + 2 * sstep(20, 0, d) * 0; }
terrain(LN, 5200, 260, hLin, (c, x, y, z, ny) => { c.set('#5a6b3a').lerp(new THREE.Color('#8a8a4a'), cl(fbm(x * .01, z * .01) * 1.4 - .3)).lerp(new THREE.Color('#6e6250'), sstep(.9, .75, ny)); if (Math.hypot(x, z) < 38) c.set('#8a857c'); });
forest(LN, 1500, 61, [-1400, 1400, -2200, 400], hLin, (x, y, z) => Math.abs(x - lineX(z)) > 35 && Math.hypot(x, z) > 60 && fbm(x * .006, z * .006) > .48, ['#24402a', '#2f4f30'], [2.6, 4.8]);
const gravel = mk(new THREE.PlaneGeometry(76, 76), new THREE.MeshStandardMaterial({ map: rep(noiseTex(256, 256, '#8c877e', [[6000, '#4a4640', 1, 3, .2, .5], [3000, '#c8c2b6', 1, 2, .2, .5]], 13), 10, 10), roughness: .95 }), 0, .08, 0, LN); gravel.rotation.x = -Math.PI / 2;
const XF = transformer(LN, 0, 6, 1);
// gantry from the transformer to the first tower
const linTowers = []; for (let i = 0; i < 16; i++) { const z = -60 - i * 150; const x = lineX(z); linTowers.push(tower(LN, x, hLin(x, z), z, Math.atan2(lineX(z - 10) - lineX(z + 10), -20) * 0, 1)); }
const conductors = [];
for (let i = 0; i < linTowers.length - 1; i++) for (let k = 0; k < 6; k++) { const p = sagPts(linTowers[i].userData.att[k], linTowers[i + 1].userData.att[k], 9); conductors.push(p); wire(LN, p, .2); }
const firstAtt = linTowers[0].userData.att; const xfHV = XF.userData.hv.map(p => p.clone().add(XF.position));
const dropWires = [];
for (let k = 0; k < 3; k++) { const p = sagPts(xfHV[k], firstAtt[[0, 2, 4][k]], 3, 16); dropWires.push(p); wire(LN, p, .16); }
// fence posts
for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; mk(CYL(.08, .08, 2.6, 5), M('#777', { metalness: .6 }), Math.cos(a) * 34, 1.3, Math.sin(a) * 34, LN, false); }
const fenceTex = canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(190,195,200,.9)'; g.lineWidth = 3; for (let i = -w; i < w * 2; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); } }); fenceTex.wrapS = fenceTex.wrapT = THREE.RepeatWrapping; fenceTex.repeat.set(70, 1);
mk(new THREE.CylinderGeometry(34, 34, 2.4, 80, 1, true), new THREE.MeshStandardMaterial({ map: fenceTex, transparent: true, alphaTest: .3, side: THREE.DoubleSide, metalness: .6, roughness: .4 }), 0, 1.3, 0, LN, false);
// pulses running along conductors (sprites)
const PUL_N = 90, pulses = []; for (let i = 0; i < PUL_N; i++) { const sp = sprite(softDot, LN, 3, true); sp.material.color = new THREE.Color('#9ff2ff'); pulses.push(sp); }
// s7 comparison demo: two cable samples on insulator posts, near the yard
const CMP = G(LN); CMP.position.set(-6, 0, 58);
const hotM = new THREE.MeshStandardMaterial({ color: '#6a4a3a', roughness: .5, metalness: .6, emissive: '#ff4a10', emissiveIntensity: 0 });
const coolM = new THREE.MeshStandardMaterial({ color: '#8a929a', roughness: .3, metalness: .9, emissive: '#2a8aff', emissiveIntensity: 0 });
const hotCable = mk(CYL(.55, .55, 14, 20), hotM, -4.2, 6, 0, CMP); hotCable.rotation.z = Math.PI / 2;
const coolCable = mk(CYL(.22, .22, 14, 16), coolM, 4.2, 6, 0, CMP); coolCable.rotation.z = Math.PI / 2;
hotCable.position.set(0, 6, -2.2); coolCable.position.set(0, 6, 2.2);
const cmpPosts = []; for (const [px, pz] of [[-6.8, -2.2], [6.8, -2.2], [-6.8, 2.2], [6.8, 2.2]]) { const ib = new THREE.Mesh(bushingGeo(5.4, .22), porcG); ib.position.set(px, 0, pz); ib.castShadow = true; CMP.add(ib); cmpPosts.push(ib); }
const HEAT_N = 120, heatBase = [], heatPos = new Float32Array(HEAT_N * 3); { const r = rng(91); for (let i = 0; i < HEAT_N; i++) heatBase.push([(r() - .5) * 13, r(), (r() - .5) * .8, r()]); }
const heatGeo = new THREE.BufferGeometry(); heatGeo.setAttribute('position', new THREE.BufferAttribute(heatPos, 3));
const heatPts = new THREE.Points(heatGeo, new THREE.PointsMaterial({ size: .9, map: softDot, transparent: true, opacity: .9, color: '#ff8a3a', depthWrite: false, blending: THREE.AdditiveBlending })); heatPts.frustumCulled = false; CMP.add(heatPts);
const coolDots = []; for (let i = 0; i < 4; i++) { const sp = sprite(softDot, CMP, 1.6, true); sp.material.color = new THREE.Color('#8fd8ff'); coolDots.push(sp); }
const hotDots = []; for (let i = 0; i < 16; i++) { const sp = sprite(softDot, CMP, 1.1, true); sp.material.color = new THREE.Color('#ffb36a'); hotDots.push(sp); }
const fireSp = sprite(fireTex, CMP, 3); const snowSp = sprite(snowTex, CMP, 2.6);
const LNstars = stars(LN, 500, 1500, 3, 1.4);

// ===================================================================================== SUBESTAÇÃO (s8) — night yard, city behind, 1 unit = 1 m
const SB = set('subestacao', 4000);
const sbGround = mk(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ map: rep(noiseTex(256, 256, '#3a3a36', [[5000, '#1a1a18', 1, 3, .2, .5], [2000, '#6a675e', 1, 2, .2, .5]], 17), 120, 120), roughness: .95 }), 0, 0, 0, SB); sbGround.rotation.x = -Math.PI / 2;
const yard = mk(new THREE.PlaneGeometry(90, 70), new THREE.MeshStandardMaterial({ map: rep(noiseTex(256, 256, '#77736a', [[6000, '#3c3934', 1, 3, .2, .5], [3000, '#b0aa9e', 1, 2, .2, .5]], 19), 12, 10), roughness: .95 }), 0, .05, 0, SB); yard.rotation.x = -Math.PI / 2;
const sbX = [transformer(SB, -14, -6, .75, porcG), transformer(SB, 14, -6, .75, porcG)];
// gantries (portal frames) + busbars
function portal(parent, x, z, w, h) { const gs = []; for (const sx of [-1, 1]) { for (const [ax, az] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) gs.push(beamGeo(V(sx * w / 2 + ax * .8, 0, az * .8), V(sx * w / 2 + ax * .5, h, az * .5), .22)); for (let y = 0; y < h; y += 2.4) { gs.push(beamGeo(V(sx * w / 2 - .8, y, .8), V(sx * w / 2 + .8, y + 2.4, .8), .14)); gs.push(beamGeo(V(sx * w / 2 - .8, y, -.8), V(sx * w / 2 + .8, y + 2.4, -.8), .14)); } }
  for (const dz of [-.6, .6]) for (const dy of [0, 1.4]) gs.push(beamGeo(V(-w / 2, h + dy, dz), V(w / 2, h + dy, dz), .2)); for (let x = -w / 2; x < w / 2; x += 2) gs.push(beamGeo(V(x, h, .6), V(x + 2, h + 1.4, .6), .12));
  const m = new THREE.Mesh(mergeGeometries(gs), steelM); m.position.set(x, 0, z); m.castShadow = true; parent.add(m); return m; }
portal(SB, 0, -24, 56, 16); portal(SB, 0, 14, 56, 13);
const busM = new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: .2, metalness: 1 });
const buses = []; for (let k = 0; k < 3; k++) { const y = 9 + 0, z = 4 + k * 2.6; buses.push([V(-30, y, z), V(30, y, z)]); cylBetween(V(-30, y, z), V(30, y, z), .18, SB, busM, 8); for (let x = -24; x <= 24; x += 12) { const p = new THREE.Mesh(bushingGeo(y - .2, .2), porcG); p.position.set(x, 0, z); SB.add(p); } }
for (let i = 0; i < 6; i++) { const x = -25 + i * 10; const br = G(SB); br.position.set(x, 0, -14); mk(BOX(.4, 3, .4), steelM, 0, 1.5, 0, br); const b = new THREE.Mesh(bushingGeo(3.2, .32), porcG); b.position.y = 3; br.add(b); mk(CYL(.9, .9, 2.2, 16), M('#9aa2a8', { metalness: .6, roughness: .3 }), 0, 7.4, 0, br); }
const sbLights = []; for (const [x, z] of [[-40, -30], [40, -30], [-40, 28], [40, 28]]) { mk(CYL(.15, .2, 14, 6), M('#666'), x, 7, z, SB, false); mk(new THREE.SphereGeometry(.6, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb060').multiplyScalar(3), toneMapped: false }), x, 14, z, SB, false); const l = new THREE.PointLight('#ffae5a', 900, 90, 1.6); l.position.set(x, 13.5, z); SB.add(l); sbLights.push(l); }
mk(new THREE.CylinderGeometry(48, 48, 2.6, 6, 1, true), new THREE.MeshStandardMaterial({ map: (() => { const t = fenceTex.clone(); t.repeat.set(120, 1); t.needsUpdate = true; return t; })(), transparent: true, alphaTest: .3, side: THREE.DoubleSide, metalness: .6 }), 0, 1.3, 0, SB, false);
// city skyline (lit windows) behind
const cityTex = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#10131c'; g.fillRect(0, 0, w, h); const r = rng(29); for (let y = 8; y < h; y += 18) for (let x = 8; x < w; x += 16) { if (r() < .16) { g.fillStyle = r() < .7 ? `rgba(255,${190 + r() * 50 | 0},120,${.6 + r() * .4})` : `rgba(170,210,255,${.5 + r() * .4})`; g.fillRect(x, y, 9, 11); } } });
cityTex.wrapS = cityTex.wrapT = THREE.RepeatWrapping;
{ const r = rng(33); for (let i = 0; i < 70; i++) { const w = 18 + r() * 30, h = 30 + r() * 120, x = -700 + i * 20 + r() * 10, z = -520 - r() * 220; const tx = cityTex.clone(); tx.repeat.set(w / 30, h / 50); tx.needsUpdate = true; mk(BOX(w, h, w * .8), new THREE.MeshStandardMaterial({ color: '#1a1e28', emissive: '#ffffff', emissiveMap: tx, emissiveIntensity: .55, roughness: .8 }), x, h / 2, z, SB, false); } }
bokeh(SB, ['#ffcf7a', '#ffe8b0', '#9fd0ff'], [1200, 60], 20, -250, -420, [[160, 5, .7], [60, 12, .4]], 21);
const sbStars = stars(SB, 400, 900, 5, 1.2);
// wires from portal down into each transformer
const sbWires = []; for (const X of sbX) for (const p of X.userData.hv) { const a = p.clone().multiplyScalar(.75).add(X.position); const b = V(a.x, 17.4, -24); sbWires.push([b, a]); wire(SB, sagPts(b, a, .6, 8), .12); }

// ===================================================================================== RUA (s9) — night street with pole transformer, 1 unit = 25 cm
const RU = set('rua', 5000);
const asphalt = mk(new THREE.PlaneGeometry(60, 1200), new THREE.MeshStandardMaterial({ map: rep(noiseTex(256, 256, '#2b2c2e', [[8000, '#111', 1, 3, .2, .6], [3000, '#5a5a5a', 1, 2, .2, .5]], 37), 6, 120), roughness: .85, metalness: .1 }), 0, 0, -400, RU); asphalt.rotation.x = -Math.PI / 2;
for (let z = 100; z > -900; z -= 30) mk(BOX(.6, .05, 12), new THREE.MeshStandardMaterial({ color: '#d8c86a', roughness: .6 }), 0, .03, z, RU, false);
const walkM = new THREE.MeshStandardMaterial({ map: rep(canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8b8780'; g.fillRect(0, 0, w, h); g.strokeStyle = '#5d5a54'; g.lineWidth = 4; for (let i = 0; i <= w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } }), 4, 200), roughness: .9 });
for (const sx of [-1, 1]) { mk(BOX(22, 1, 1200), walkM, sx * 41, .5, -400, RU); mk(BOX(.8, 1.1, 1200), M('#a8a49c'), sx * 30.4, .55, -400, RU); }
const poleM = new THREE.MeshStandardMaterial({ color: '#a7a39a', roughness: .85, map: rep(noiseTex(128, 256, '#b0aca2', [[3000, '#6a665e', 1, 2, .1, .3]], 39), 1, 4) });
const xfCylM = new THREE.MeshStandardMaterial({ color: '#8c9398', roughness: .45, metalness: .55 });
const ruPoles = []; const POLE_Z = [-10, -130, -250, -370, -490, -610];
for (const [i, z] of POLE_Z.entries()) { const p = G(RU); p.position.set(-32, 0, z); mk(CYL(.55, .9, 44, 14), poleM, 0, 22, 0, p); mk(BOX(16, .8, .8), M('#7a7670'), 0, 41.5, 0, p);
  for (const x of [-7, 0, 7]) { const b = new THREE.Mesh(bushingGeo(1.6, .2), porcG); b.position.set(x, 41.9, 0); p.add(b); }
  mk(BOX(9, .5, .5), M('#666'), 3.5, 33, 0, p); // secondary rack
  if (i === 0) { mk(CYL(2.7, 2.7, 6.2, 28), xfCylM, 2.6, 30.5, 2.2, p); mk(CYL(2.9, 2.9, .5, 28), xfCylM, 2.6, 33.8, 2.2, p); mk(CYL(2.8, 2.8, .4, 28), M('#6e757a', { metalness: .6 }), 2.6, 27.4, 2.2, p); for (let k = 0; k < 2; k++) { const b = new THREE.Mesh(bushingGeo(1.4, .18), porcG); b.position.set(1.6 + k * 2, 34, 2.2); p.add(b); } }
  // street lamp
  if (i > 0) { mk(BOX(8, .3, .3), M('#555'), 4, 36, 0, p, false); mk(RBOX(3, .5, 1.4, .2), M('#3a3a3a'), 8, 35.8, 0, p, false); mk(BOX(2.6, .1, 1.1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1d6').multiplyScalar(1.1), toneMapped: false }), 8, 35.5, 0, p, false);
    const sl = new THREE.SpotLight('#ffe7c2', 1400, 120, .9, .6, 1.4); sl.position.set(-24, 35.4, z); sl.target.position.set(-14, 0, z); RU.add(sl); RU.add(sl.target); }
  ruPoles.push(p); }
const ruWires = []; for (let i = 0; i < POLE_Z.length - 1; i++) for (const x of [-7, 0, 7]) { const a = V(-32 + x, 43.4, POLE_Z[i]), b = V(-32 + x, 43.4, POLE_Z[i + 1]); const pp = sagPts(a, b, 3); ruWires.push(pp); wire(RU, pp, .14); }
// primary drop to the pole transformer, secondary to the house
const prim = [V(-32, 43.4, -10), V(-31, 38, -8.6), V(-29.4, 34.2, -7.8)]; wire(RU, prim, .1);
// houses on the right side
const HOUSES = []; const houseCols = ['#e8d6b0', '#c9e0d0', '#f0c9b0', '#d8d4e8', '#f2e2a8'];
const roofM = new THREE.MeshStandardMaterial({ color: '#8a3a26', roughness: .75 });
for (let i = 0; i < 6; i++) { const h = G(RU); const z = 10 - i * 64; h.position.set(70, 1, z); const wall = new THREE.MeshStandardMaterial({ color: houseCols[i % 5], roughness: .85, map: wallTex });
  mk(BOX(36, 20, 44), wall, 0, 10, 0, h); for (const sx of [-1, 1]) { const rf = mk(BOX(22, 1, 48), roofM, sx * 9.2, 24.6, 0, h); rf.rotation.z = -sx * .52; } mk(BOX(.6, 9.6, 44), wall, 0, 24.8, 0, h);
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf8a').multiplyScalar(i === 0 ? .25 : 1.2), toneMapped: false });
  for (const wz of [-12, 12]) mk(BOX(.3, 7, 8), winMat, -18.1, 11, wz, h, false); mk(BOX(.3, 13, 6), M('#5a3a2a'), -18.1, 6.5, 0, h, false);
  HOUSES.push({ h, winMat }); }
const sec = [V(-28, 33, -10), V(-4, 28, -6), V(20, 26, 0), V(51.8, 18, 6)]; const secW = wire(RU, sagPts(sec[0], sec[3], 4, 20), .1);
const houseLight = new THREE.PointLight('#ffcf8a', 0, 60, 1.5); houseLight.position.set(46, 12, 10); RU.add(houseLight);
const moonM = mk(new THREE.SphereGeometry(18, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#f4f0e0').multiplyScalar(1.8), toneMapped: false }), -200, 260, -700, RU, false);
const ruStars = stars(RU, 500, 900, 9, 1.2);
forest(RU, 120, 71, [-140, -60, -800, 60], () => 0, (x) => true, ['#1f3a28', '#2a4a30'], [4, 7]);

// ===================================================================================== FIO (s10) — inside the copper wire, 1 unit ≈ atomic scale
const FI = set('fio', 6000);
const tubeM = new THREE.MeshPhysicalMaterial({ color: '#ffb27a', roughness: .08, metalness: .2, clearcoat: 1, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false });
const tube = mk(new THREE.CylinderGeometry(7, 7, 160, 48, 1, true), tubeM, 0, 0, 0, FI, false); tube.rotation.z = Math.PI / 2;
const ionM = new THREE.MeshPhysicalMaterial({ color: COPPER, roughness: .25, metalness: 1, clearcoat: .5 });
const ions = []; { const geo = new THREE.SphereGeometry(.85, 18, 12); const pos = []; for (let x = -78; x <= 78; x += 3.2) for (let y = -6; y <= 6; y += 3.2) for (let z = -6; z <= 6; z += 3.2) if (y * y + z * z < 34) pos.push([x + ((y + z) / 3.2 % 2 ? 1.6 : 0), y, z]);
  const im = new THREE.InstancedMesh(geo, ionM, pos.length); const m4 = new THREE.Matrix4(); pos.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); im.setMatrixAt(i, m4); }); FI.add(im); ions.push(im); }
const EL_N = 260, elBase = []; { const r = rng(101); for (let i = 0; i < EL_N; i++) { const a = r() * TAU, rr = Math.sqrt(r()) * 5.8; elBase.push([(r() - .5) * 156, Math.cos(a) * rr, Math.sin(a) * rr, r() * TAU]); } }
const elMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.38, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#7fe0ff').multiplyScalar(2.2), toneMapped: false }), EL_N); elMesh.frustumCulled = false; FI.add(elMesh);
const fiLights = [[0, 30, 30, '#ffb27a', 4000], [-40, -20, 20, '#7fd0ff', 2500], [40, 10, 25, '#ffd9b0', 2500]].map(([x, y, z, c, i]) => { const l = new THREE.PointLight(c, i, 160, 1.6); l.position.set(x, y, z); FI.add(l); return l; });
const fiArrow = sprite(arrowTex, FI, 9); fiArrow.position.set(0, 13, 0);
const fiWave = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(GOLD).multiplyScalar(1.8), toneMapped: false })); FI.add(fiWave); fiWave.frustumCulled = false;
bokeh(FI, ['#ffb27a', '#7fd0ff'], [240, 100], 0, -60, -30, [[90, 4, .5]], 41);

// ===================================================================================== timeline
const T_GIRA = Wd('s3', 'gira') - .12, T_CACH = Wd('s11', 'cachoeira') - .15;
function shotOf(t) {
  if (t < S('s2')) return 'quartoA'; if (t < T_GIRA) return 'represaA'; if (t < S('s5')) return 'maquina';
  if (t < S('s8')) return 'linha'; if (t < S('s9')) return 'subestacao'; if (t < S('s10')) return 'rua';
  if (t < S('s11')) return 'fio'; if (t < T_CACH) return 'quartoB'; return 'represaB';
}
const SETOF = { quartoA: 'quarto', quartoB: 'quarto', represaA: 'represa', represaB: 'represa', maquina: 'maquina', linha: 'linha', subestacao: 'subestacao', rua: 'rua', fio: 'fio' };
const CUTS = [{ t: S('s2'), k: 'dive' }, { t: T_GIRA, k: 'whip', d: 1 }, { t: S('s5'), k: 'whip', d: -1 }, { t: S('s8'), k: 'whip', d: 1 }, { t: S('s9'), k: 'whip', d: -1 }, { t: S('s10'), k: 'dive' }, { t: S('s11'), k: 'dive' }, { t: T_CACH, k: 'whip', d: 1 }];
// look per set: sky top/horizon, sun dir/colour/disc, fog, hemi, sun, exposure, env, shadow extent, DOF aperture
const ENV = {
  quarto: { top: '#1a2030', hor: '#2a3040', sd: V(-.4, .6, .7), sc: '#ffd9b0', sa: 0, fog: ['#1a1e28', 1e5, 2e5], hs: '#ffe2c4', hg: '#3a3040', hi: .35, si: .5, ex: 1.0, env: .22, sh: 90, dof: .0016, dk: 1 },
  represa: { top: '#4f7fc0', hor: '#ffc78f', sd: V(-.72, .26, .64), sc: '#ffcf96', sa: 1, fog: ['#dcc2a2', 380, 2600], hs: '#c4d8ff', hg: '#5a4a30', hi: 1.05, si: 3.4, ex: 1.0, env: .3, sh: 260, dof: .00012, dk: 1 },
  maquina: { top: '#0b1014', hor: '#11171c', sd: V(.3, .9, .3), sc: '#cfe6ff', sa: 0, fog: ['#0e1418', 70, 260], hs: '#9fc4e8', hg: '#2a2420', hi: .35, si: .6, ex: 1.1, env: .35, sh: 60, dof: .0007, dk: 1 },
  linha: { top: '#1c2a5c', hor: '#ff9a68', sd: V(.08, .05, -1), sc: '#ff9a5a', sa: .8, fog: ['#8a7890', 420, 3200], hs: '#8494cc', hg: '#3a3040', hi: 1.0, si: 1.6, ex: 1.05, env: .25, sh: 120, dof: .00018, dk: 1 },
  subestacao: { top: '#04060e', hor: '#2a2442', sd: V(.4, .6, .35), sc: '#9fb4ff', sa: 0, fog: ['#1a1828', 160, 900], hs: '#5a6a9a', hg: '#1a1410', hi: .3, si: .5, ex: 1.15, env: .12, sh: 80, dof: .0005, dk: 1 },
  rua: { top: '#050a18', hor: '#1d2a4c', sd: V(-.5, .7, -.4), sc: '#a8bcff', sa: 0, fog: ['#121828', 140, 900], hs: '#5a6aa0', hg: '#1a1410', hi: .32, si: .55, ex: 1.15, env: .12, sh: 90, dof: .0006, dk: 1 },
  fio: { top: '#0a0604', hor: '#140a06', sd: V(.3, .8, .4), sc: '#ffd9b0', sa: 0, fog: ['#0a0604', 1e5, 2e5], hs: '#ffd2b0', hg: '#1a1020', hi: .4, si: .4, ex: 1.05, env: .3, sh: 60, dof: .0014, dk: 1 },
};
function applyEnv(e) {
  skyU.top.value.set(e.top); skyU.hor.value.set(e.hor); skyU.sunDir.value.copy(e.sd).normalize(); skyU.sunCol.value.set(e.sc); skyU.sunAmt.value = e.sa;
  scene.fog.color.set(e.fog[0]); scene.fog.near = e.fog[1]; scene.fog.far = e.fog[2];
  hemi.color.set(e.hs); hemi.groundColor.set(e.hg); hemi.intensity = e.hi; sun.intensity = e.si; sun.color.set(e.sc);
  renderer.toneMappingExposure = e.ex; scene.environmentIntensity = e.env;
  const c = sun.shadow.camera; if (c.right !== e.sh) { c.left = -e.sh; c.right = e.sh; c.top = e.sh; c.bottom = -e.sh; c.far = e.sh * 6; c.updateProjectionMatrix(); }
}

// ===================================================================================== labels / captions / meter
const labs = [];
function label(text, posFn, t0, t1, opts = {}) { const el = document.createElement('div'); el.className = 'lab' + (opts.big ? ' big' : ''); el.textContent = text; document.getElementById('labs').appendChild(el); labs.push({ el, posFn: typeof posFn === 'function' ? posFn : () => posFn, t0, t1, rot: opts.rot ?? -4 }); }
label('HIDRELÉTRICA', WP('represa', -20, 92, -10), Wd('s2', 'hidrel') - .05, S('s3') - .1, { big: true, rot: -4 });
label('REPRESA', WP('represa', -40, 75, -160), Wd('s3', 'represa') - .05, T_GIRA - .05, { rot: 4 });
label('TURBINA', WP('maquina', 0, 10, 0), Wd('s3', 'turbina') - .05, S('s4') - .05, { big: true });
label('GERADOR', WP('maquina', 0, GEN_Y + 11, 0), Wd('s4', 'gerador') - .05, Wd('s4', 'ímãs') - .1, { big: true, rot: 3 });
label('ÍMÃS', WP('maquina', 6, GEN_Y + 8.5, 11), Wd('s4', 'ímãs') - .05, S('s5') - .1, { big: true, rot: -5 });
label('COBRE', WP('maquina', -12, GEN_Y + 8, -5), Wd('s4', 'cobre') - .05, S('s5') - .1, { rot: 5 });
label('CENTENAS DE KM', () => WP('linha', lineX(-1100), 110, -1100), Wd('s5', 'centenas') - .05, Wd('s5', 'precisa'), { rot: -3 });
label('TRANSFORMADOR', WP('linha', 0, 27, 6), Wd('s6', 'transformador') - .05, Wd('s6', 'pra'), { big: false, rot: -3 });
label('CORRENTE BAIXA', WP('linha', -6 + 4.5, 7.6, 58 + 2.2), Wd('s7', 'baixa', 0) - .05, Wd('s7', 'assim') - .05, { rot: 3 });
label('CORRENTE ALTA', WP('linha', -6 - 4.5, 9.2, 58 - 2.2), Wd('s7', 'corrente', 1) - .05, Wd('s7', 'assim') - .05, { rot: -4 });
label('MENOS PERDA', () => WP('linha', lineX(-210), 70, -210), Wd('s7', 'perde') - .05, S('s8') - .1, { big: true, rot: -3 });
label('SUBESTAÇÃO', WP('subestacao', 0, 24, -12), Wd('s8', 'subesta') - .05, S('s9') - .1, { big: true });
label('POSTE', WP('rua', -32, 48, -10), Wd('s9', 'poste') - .05, Wd('s9', 'cilindro') - .05, { big: true, rot: 4 });
label('TRANSFORMADOR', WP('rua', -29.4, 37.5, -7.8), Wd('s9', 'cilindro') - .05, Wd('s9', 'pra') - .05, { rot: -4 });
label('60 Hz', WP('fio', -14, 9, 4), Wd('s10', 'sentido') - .05, S('s11') - .1, { big: true, rot: -5 });
label('CACHOEIRA', WP('represa', 80, 50, zFace(80, 50)), Wd('s11', 'cachoeira') - .05, DUR, { big: true, rot: -4 });
const capEl = document.getElementById('capw'), flashEl = document.getElementById('flash'), meterEl = document.getElementById('meter'), mvEl = document.getElementById('mv');
const allWords = NARR.lines.flatMap(l => l.words.map((w, i) => ({ ...w, end2: i < l.words.length - 1 ? l.words[i + 1].start : l.end + .12 })));
const fmtN = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
function meterAt(t) {
  const lerpV = (a, b, t0, t1) => fmtN(Math.exp(lerp(Math.log(a), Math.log(b), eio(P(t, t0, t1))))) + '<span class="u">V</span>';
  if (t > Wd('s6', 'tensão') - .2 && t < S('s7') - .05) return lerpV(13800, 500000, Wd('s6', 'pra') - .1, Wd('s6', 'volts') + .1);
  if (t > S('s8') + .3 && t < S('s9') - .05) return lerpV(500000, 13800, Wd('s8', 'baixa') - .1, E('s8'));
  if (t > Wd('s9', 'baixa') - .2 && t < S('s10') - .05) { if (t < Wd('s9', 'cento') - .05) return lerpV(13800, 220, Wd('s9', 'baixa') - .1, Wd('s9', 'cento') - .1); return '127<span class="u">V</span>&nbsp;<span style="color:#FFD21F">|</span>&nbsp;220<span class="u">V</span>'; }
  if (t > Wd('s10', 'cento') - .1 && t < S('s11') - .05) return '120×<span class="u">&nbsp;POR SEGUNDO</span>';
  return null;
}
const cam = { p: V(0, 0, 10), l: V(), fov: 50 };
function setCam(p, l, fov = 50) { cam.p.copy(p); cam.l.copy(l); cam.fov = fov; }
const LP = (a, b, u) => a.clone().lerp(b, u);

// ---------- polyline helpers ----------
function polyLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return L; }
function polyAt(pts, s) { s = Math.max(0, s); for (let i = 1; i < pts.length; i++) { const d = pts[i].distanceTo(pts[i - 1]); if (s <= d || i === pts.length - 1) return pts[i - 1].clone().lerp(pts[i], cl(s / d)); s -= d; } return pts[pts.length - 1].clone(); }
const offs = (n, pts) => pts.map(p => p.clone().add(O(n)));
const CABLE_Q = offs('quarto', [V(0, 25.5, 4.3), V(0, 20, 6.5), V(1, 10, 9), V(3, 2, 12), V(5, .4, 15), V(9, .4, 17.5), V(13, .4, 19.5), V(16, .9, 20)]);
const LINE_PATH = offs('linha', [V(-6 + 9, 7.5, 61), ...linTowers.slice(0, 8).flatMap((_, i) => i < 7 ? conductors[i * 6 + 1].slice(i ? 1 : 0) : [])]);
const BUS_PATH = offs('subestacao', [V(42, 9.6, 6.6), V(-14, 9.6, 6.6), V(-14, 19, -3), V(-14, 12, -5)]);
const RUA_PATH1 = offs('rua', [...ruWires[1].slice().reverse().map(p => p.clone().add(V(0, 1, 0))), V(-31, 38, -8.6), V(-29.4, 33, -7.8)]);
const RUA_PATH2 = offs('rua', [V(-29.4, 33, -7.8), ...sagPts(sec[0], sec[3], 4, 20).map(p => p.clone().add(V(0, 1, 0))), V(53, 12, 6)]);
const fagPath = (pts, t, t0, t1, f = eio) => polyAt(pts, polyLen(pts) * f(P(t, t0, t1)));

function fagAt(t, shot) {
  const bob = V(0, Math.sin(t * 3.1) * .25, 0); const st = { vis: false, p: V(), s: 1, mood: 'happy', zap: 0 };
  if (shot === 'quartoA') { const a = Wd('s1', 'energia') - .1, b = Wd('s1', 'hora') + .2; if (t > a && t < b + .25) { st.vis = true; st.p = fagPath(CABLE_Q, t, a, b, x => x); st.s = 1.6 * (1 - P(t, b, b + .25)); } }
  if (shot === 'maquina') { const a = Wd('s4', 'eletricidade') - .4; if (t > a) { st.vis = true; const u = back(P(t, a, a + .7)); st.p = LP(WP('maquina', 0, GEN_Y, -13), WP('maquina', 0, GEN_Y + 2.5, 10), eio(P(t, a, a + .7))).add(bob.clone().multiplyScalar(2)); st.s = 1.5 * Math.max(.05, u); st.mood = 'joy'; st.zap = 1 - P(t, a + .4, a + 1.2); } }
  if (shot === 'linha') {
    const base = WP('linha', 0, 20.5, 4.6);
    if (t < S('s6')) { if (t > S('s5') + .25) { st.vis = true; st.p = base.clone().add(bob.clone().multiplyScalar(3)); st.s = 5 * back(P(t, S('s5') + .25, S('s5') + .7)); st.mood = t > Wd('s5', 'truque') - .2 ? 'think' : 'happy'; } }
    else if (t < S('s7')) { const d0 = Wd('s6', 'sobe') - .15, e0 = Wd('s6', 'quinhentos') - .25;
      if (t < d0 + .35) { st.vis = true; st.p = base.clone().add(V(0, -6 * ei(P(t, d0, d0 + .35)), 0)).add(bob.clone().multiplyScalar(3)); st.s = 2.4 * (1 - .7 * P(t, d0, d0 + .35)); }
      else if (t > e0) { st.vis = true; st.p = LP(WP('linha', 0, 22, 7.8), WP('linha', 0, 27, 7.8), back(P(t, e0, e0 + .5))).add(bob.clone().multiplyScalar(3)); st.s = 3.4 * back(P(t, e0, e0 + .5)); st.mood = 'joy'; st.zap = 1; } }
    else { const ta = Wd('s7', 'assim') - .1; st.vis = true; st.s = 1.8; st.mood = 'happy';
      if (t < ta) st.p = WP('linha', -6 + 9.5, 7.6, 58 + 3).add(bob); else { st.p = polyAt(LINE_PATH, Math.pow(t - ta, 1.6) * 70); st.s = 1.8 + (t - ta) * 1.2; st.zap = 1; } } }
  if (shot === 'subestacao') { const a = S('s8'), b = Wd('s8', 'baixa'), e = E('s8') + .1; if (t < e + .2) { st.vis = true; st.p = fagPath(BUS_PATH, t, a, e, x => x < .5 ? eo(x * 2) * .5 : .5 + ei((x - .5) * 2) * .5).add(bob); st.s = 1.8 * (1 - ei(P(t, e - .1, e + .2))); st.zap = P(t, b - .3, b); } }
  if (shot === 'rua') { const a = S('s9'), b = Wd('s9', 'cilindro') + .25, c = Wd('s9', 'pra') - .3, d = Wd('s9', 'duzentos');
    if (t < b) { st.vis = true; st.p = fagPath(RUA_PATH1, t, a, b); st.s = 2.4; }
    else if (t > c && t < d + .3) { st.vis = true; st.p = fagPath(RUA_PATH2, t, c, d); st.s = 2.2 * (1 - P(t, d, d + .3)); st.zap = .6; } }
  if (shot === 'fio') { const ph = fioPhase(t); st.vis = true; st.p = WP('fio', 3.2 * Math.tanh(4 * Math.sin(ph)) * fioOn(t), 10 + Math.sin(t * 2.3) * .3, 4); st.s = 1.9 * back(P(t, S('s10') + .2, S('s10') + .6)); st.mood = fioOn(t) > .5 ? 'shout' : 'happy'; }
  if (shot === 'quartoB') { const a = S('s11') + .15, b = Wd('s11', 'celular'); st.vis = t > a; st.p = fagPath(CABLE_Q, t, a, b).add(t > b ? V(0, 3 * eo(P(t, b, b + .4)), 0).add(bob.clone().multiplyScalar(4)) : V()); st.s = 2.2; st.mood = t > b ? 'joy' : 'happy'; }
  if (shot === 'represaB') { const a = T_CACH; st.vis = true; st.p = LP(WP('represa', 82, 14, zFace(82, 14) + 8), WP('represa', 44, 40, 150), eio(P(t, a, a + 2.6))).add(bob.clone().multiplyScalar(6)); st.s = 5.5; st.mood = 'joy'; st.zap = .5; }
  return st;
}
// fio: field direction flips; visual rate ramps (real rate is 120 flips/s)
const fioOn = t => eo(P(t, Wd('s10', 'corrente') - .2, Wd('s10', 'corrente') + .4));
const fioPhase = t => { const d = Math.max(0, t - (Wd('s10', 'corrente') - .2)); return TAU * (.45 * d + .32 * d * d); };

function applyFag(t, shot) {
  const st = fagAt(t, shot); fag.root.visible = st.vis && st.s > .01;
  fag.trail.forEach(sp => sp.visible = false); fag.bolts.forEach(b => b.visible = false);
  if (!fag.root.visible) return;
  fag.root.position.copy(st.p); fag.root.scale.setScalar(st.s);
  const sq = 1 + .07 * Math.sin(t * 9); fag.face.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  const blink = Math.max(0, 1 - Math.abs(((t + .3) % 2.7) - .1) / .08);
  fag.eyes.forEach(e => e.scale.set(1, 1.35 * (1 - .9 * blink) * (st.mood === 'joy' ? .75 : 1), .6));
  fag.mouth.scale.set(st.mood === 'shout' ? .7 : 1, st.mood === 'shout' ? 1.6 : st.mood === 'think' ? .3 : 1, 1); fag.mouth.rotation.z = st.mood === 'shout' ? 0 : Math.PI;
  fag.halo.material.opacity = .42 + .12 * Math.sin(t * 13);
  fag.shell.scale.setScalar(1 + .06 * Math.sin(t * 17));
  if (st.zap > 0) fag.bolts.forEach((b, i) => { const fr = Math.floor(t * 24); if ((fr + i) % 3 === 0) return; zapGeo(b, 1.4 + st.zap, fr * 7 + i * 131); b.visible = true; });
  for (let i = 0; i < fag.trail.length; i++) { const tt2 = t - (i + 1) * .028; if (shotOf(tt2) !== shot) break; const s2 = fagAt(tt2, shot); if (!s2.vis) break; const sp = fag.trail[i]; sp.visible = true; sp.position.copy(s2.p); sp.scale.setScalar(s2.s * 2.6 * (1 - i / fag.trail.length)); sp.material.opacity = .35 * (1 - i / fag.trail.length); }
}

// ===================================================================================== state
let lastSet = null;
function setState(t) {
  const shot = shotOf(t), sn = SETOF[shot];
  for (const k in sets) sets[k].visible = k === sn;
  const E0 = ENV[sn]; applyEnv(E0);
  const ox = O(sn).x; const W3 = (x, y, z) => V(ox + x, y, z);
  [LNstars, sbStars, ruStars].forEach(s => s.visible = true);

  if (sn === 'quarto') {
    const A = shot === 'quartoA';
    const on = A ? eo(P(t, Wd('s1', 'carregador') + .1, Wd('s1', 'carregador') + .5)) : 1;
    const k = A ? lerp(.18, .23, P(t, 1, 6)) : lerp(.24, 1, eio(P(t, S('s11') + .1, Wd('s11', 'celular') + .1)));
    scr.draw(k, on); phoneLight.intensity = 120 * on; chLed.material.color.set(on > .5 ? '#7dffb0' : '#000').multiplyScalar(on > .5 ? 2 : 1);
    holeGlow.material.opacity = A ? cl(P(t, Wd('s1', 'longe') - .8, S('s2'))) * 1 + .25 * Math.max(0, Math.sin(t * 6)) * P(t, Wd('s1', 'energia'), Wd('s1', 'energia') + .4) : 0;
    if (A) {
      const u1 = P(t, 0, Wd('s1', 'mas')), u2 = P(t, Wd('s1', 'mas') - .2, S('s2'));
      const p1 = LP(W3(30, 34, 74), W3(22, 30, 58), eio(u1)), l1 = LP(W3(9, 12, 12), W3(5, 17, 9), eio(u1));
      const p2 = LP(W3(9, 33, 30), W3(0, 32.4, 1.9), ei(u2)), l2 = W3(0, 32.35, 0);
      const k2 = eio(P(t, Wd('s1', 'mas') - .2, Wd('s1', 'mas') + .9));
      setCam(LP(p1, p2, k2), LP(l1, l2, k2), lerp(40, 30, ei(u2)));
    } else { const u = P(t, S('s11'), T_CACH); setCam(LP(W3(34, 24, 50), W3(26, 17, 40), eio(u)), LP(W3(10, 8, 14), W3(15, 3, 19), eio(u)), 36); }
  }

  if (sn === 'represa') {
    wN.offset.set(t * .004, t * .006); rivN.offset.set(0, -t * .05); foamTex.offset.set(0, t * 1.4);
    poolFoam.rotation.z = t * .05;
    for (let i = 0; i < MIST_N; i++) { const b = mistBase[i]; const life = (t * .18 + b[3]) % 1; const x = b[0], z = zFace(x, 0) + 4 + b[2] * (.4 + life); mistPos.set([x + Math.sin(t * .7 + i) * 2, 2 + life * 34, z], i * 3); }
    mistGeo.attributes.position.needsUpdate = true;
    if (shot === 'represaA') {
      if (t < S('s3')) { const u = P(t, S('s2'), S('s3')); const din = 1 - eo(P(t, S('s2'), S('s2') + .6)); setCam(LP(W3(60, 175, 640), W3(40, 115, 340), eio(u)), LP(W3(-10, 30, -40), W3(0, 40, -10), eio(u)), 46 - din * 14); }
      else { const u = P(t, S('s3'), T_GIRA); setCam(LP(W3(120, 90, 250), W3(104, 36, 112), eio(u)), LP(W3(40, 40, -20), W3(80, 22, zFace(80, 22)), eio(u)), 44); }
    } else { const u = P(t, T_CACH, DUR); setCam(LP(W3(40, 22, 300), W3(30, 34, 230), eio(u)), LP(W3(60, 34, 0), W3(70, 40, 10), eio(u)), 42); }
  }
  ringSp.visible = shot === 'represaA' && t < S('s3') + .2;
  if (ringSp.visible) { const a = Wd('s2', 'metade') - .15; const k = pop(t, a, .45) * (1 - ei(P(t, S('s3') - .1, S('s3') + .2))); ringSp.scale.setScalar(Math.max(.001, k) * 95); ringTex.draw(eo(P(t, a, a + 1.4))); ringSp.position.set(-70, 160, -40); }

  if (sn === 'maquina') {
    const spin = (t - T_GIRA); RUN.rotation.y = -(spin * 1.2 + spin * spin * .35);
    const rot = Math.max(0, t - (Wd('s4', 'gira') - .2)); ROT.rotation.y = rot * 1.4 + rot * rot * .25 + (t - T_GIRA) * .4;
    for (let i = 0; i < SW_N; i++) { const b = swBase[i]; const life = (t * (.35 + b[3] * .2) + b[0]) % 1; const r = 17 - life * 11, a = b[1] * TAU + life * 5 + t * 1.2; swPos.set([Math.cos(a) * r, b[2] * (1 - life * .7) - life * 2, Math.sin(a) * r], i * 3); }
    swGeo.attributes.position.needsUpdate = true;
    let gsum = 0; for (const c of coils) { let best = 9; for (let k = 0; k < POLE_N; k++) { const pa = -(ROT.rotation.y) + k / POLE_N * TAU; let d = Math.abs(((c.a - pa) % TAU + TAU) % TAU); d = Math.min(d, TAU - d); best = Math.min(best, d); } const on = eo(P(t, Wd('s4', 'ímãs') - .3, Wd('s4', 'cobre'))); const g = Math.exp(-Math.pow(best / .11, 2)) * on; c.m.emissiveIntensity = g * 2.6; gsum += g; }
    genGlow.intensity = gsum * 25;
    if (t < S('s4')) { const u = P(t, T_GIRA, S('s4')); const a = .5 + u * .6; setCam(W3(Math.sin(a) * 23, 4.5 - u * 1.5, Math.cos(a) * 23), W3(0, -.5, 0), 46); }
    else { const u = P(t, S('s4'), Wd('s4', 'ímãs')), u2 = P(t, Wd('s4', 'ímãs'), S('s5')); const a = .2 - u2 * .35;
      setCam(LP(W3(12, 10, 30), W3(Math.sin(a) * 24, GEN_Y + 26, Math.cos(a) * 24), eio(u)), LP(W3(0, 8, 0), W3(0, GEN_Y - 1, -3), eio(u)), 46); }
  }

  if (sn === 'linha') {
    const z0 = 1 + 0; XF.userData.glowM.opacity = 0;
    hotM.emissiveIntensity = 0; coolM.emissiveIntensity = 0; heatPts.visible = false; coolDots.forEach(s => s.visible = false); hotDots.forEach(s => s.visible = false); fireSp.visible = snowSp.visible = false;
    const pOn = t > Wd('s6', 'quinhentos') ? (t < S('s7') ? 1 : 1) : 0;
    pulses.forEach((sp, i) => { sp.visible = false; if (!pOn) return; const ci = (i * 7) % conductors.length, pts = conductors[ci]; const L = polyLen(pts); const sp0 = ((t * 85 + i * 37) % (L * 1.0)); sp.visible = true; sp.position.copy(polyAt(pts, sp0)); sp.scale.setScalar(4.5); sp.material.opacity = .9; });
    if (t < S('s6')) { const u = P(t, S('s5'), S('s6')); const din = 1 - eo(P(t, S('s5'), S('s5') + .5)); setCam(LP(W3(12, 40, 92), W3(8, 58, 62), eio(u)), LP(W3(0, 8, -60), W3(0, 20, -520), eio(u)), 46 - din * 10); }
    else if (t < S('s7')) { const u = P(t, S('s6'), S('s7')); const e0 = Wd('s6', 'quinhentos') - .25;
      XF.userData.glowM.opacity = cl(P(t, e0 - .4, e0)) * (.6 + .4 * Math.sin(t * 40)); XF.userData.rings.forEach((r, k) => r.scale.setScalar(1 + .25 * Math.sin(t * 14 + k)));
      const shake = P(t, e0 - .3, e0) * (1 - P(t, e0 + .3, e0 + .9)) * .25;
      setCam(LP(W3(38, 34, 58), W3(22, 19, 36), eio(u)).add(V(Math.sin(t * 41) * shake, Math.cos(t * 37) * shake, 0)), LP(W3(0, 16, 4), W3(0, 17, 6), eio(u)), 42); }
    else { const ta = Wd('s7', 'assim') - .1, C = W3(-6, 0, 58);
      const cOn = eo(P(t, Wd('s7', 'baixa', 0) - .3, Wd('s7', 'baixa', 0) + .2)), hOn = eo(P(t, Wd('s7', 'corrente', 1) - .2, Wd('s7', 'esquenta')));
      coolM.emissiveIntensity = .6 * cOn; coolDots.forEach((s, i) => { s.visible = cOn > .01; s.position.set(-7 + ((t * 3.2 + i * 3.5) % 14), 6, 2.2); s.material.opacity = cOn; });
      hotM.emissiveIntensity = 2.2 * hOn * (.85 + .15 * Math.sin(t * 23)); hotM.color.set('#6a4a3a').lerp(new THREE.Color('#ff7a30'), hOn * .6);
      hotDots.forEach((s, i) => { s.visible = hOn > .01; const x = -7 + ((t * 9 + i * .9) % 14); s.position.set(x, 6 + Math.sin(x * 3 + t * 20) * .2, -2.2); s.material.opacity = hOn * .8 * (1 - P(t, ta, ta + .5)); });
      const fadeH = 1 - P(t, ta, ta + .5); heatPts.visible = hOn * fadeH > .01; heatPts.material.opacity = hOn * fadeH; for (let i = 0; i < HEAT_N; i++) { const b = heatBase[i]; const life = (t * .6 + b[3]) % 1; heatPos.set([b[0] + Math.sin(t * 2 + i) * .3, 6.6 + life * 6, -2.2 + b[2]], i * 3); } heatGeo.attributes.position.needsUpdate = true;
      const fk = pop(t, Wd('s7', 'esquenta') - .1, .4) * (t < ta ? 1 : 1 - P(t, ta, ta + .3)); fireSp.visible = fk > .01; fireSp.position.set(-8.5, 8.6, -2.2); fireSp.scale.setScalar(3 * fk * (1 + .08 * Math.sin(t * 20)));
      const sk = pop(t, Wd('s7', 'menos', 0) - .1, .4) * (t < ta ? 1 : 1 - P(t, ta, ta + .3)); snowSp.visible = sk > .01; snowSp.position.set(8.8, 8.4, 2.2); snowSp.scale.setScalar(2.6 * sk); snowSp.material.rotation = t * .8;
      if (t < ta) { const u = P(t, S('s7'), ta); setCam(LP(C.clone().add(V(-8, 13, 13)), C.clone().add(V(-5, 12, 11)), eio(u)), C.clone().add(V(0, 5.2, 0)), 42); }
      else { const u = P(t, ta, S('s8')); setCam(LP(C.clone().add(V(-5, 12, 11)), W3(60, 70, 150), eio(u)), LP(C.clone().add(V(0, 5.2, 0)), W3(0, 30, -420), eio(u)), lerp(42, 46, u)); } }
  }
  qSp.visible = false;
  if (shot === 'linha' && t < S('s6')) { const k = pop(t, Wd('s5', 'truque') - .15, .45); qSp.visible = k > .01; qSp.position.copy(WP('linha', 2.8, 24.5 + Math.sin(t * 4) * .3, 4.6)); qSp.scale.setScalar(4.5 * k); qSp.material.rotation = Math.sin(t * 5) * .2; }

  if (sn === 'subestacao') { const u = P(t, S('s8'), S('s9')); const b = Wd('s8', 'baixa');
    sbX.forEach((X, i) => { X.userData.glowM.opacity = i === 0 ? cl(P(t, b - .3, b)) * (1 - P(t, E('s8'), E('s8') + .3)) * (.6 + .4 * Math.sin(t * 40)) : 0; });
    setCam(LP(W3(46, 24, 70), W3(24, 15, 44), eio(u)), LP(W3(4, 9, -4), W3(-6, 10, -4), eio(u)), 44); }

  if (sn === 'rua') { const u = P(t, S('s9'), S('s10')); const d = Wd('s9', 'duzentos');
    const lit = eo(P(t, d - .1, d + .4)); HOUSES[0].winMat.color.set('#ffcf8a').multiplyScalar(lerp(.2, 1.7, lit)); houseLight.intensity = lit * 900;
    const ka = eio(P(t, Wd('s9', 'pra') - .5, Wd('s9', 'pra') + .9));
    setCam(LP(LP(W3(8, 16, 46), W3(-4, 24, 30), eio(P(t, S('s9'), Wd('s9', 'pra')))), W3(-6, 20, 44), ka), LP(LP(W3(-30, 36, -20), W3(-29, 32, -8), eio(P(t, S('s9'), Wd('s9', 'pra')))), W3(26, 16, 2), ka), 48); }

  if (sn === 'fio') { const on = fioOn(t), ph = fioPhase(t); const dirv = Math.tanh(4 * Math.sin(ph)); const m4 = new THREE.Matrix4();
    for (let i = 0; i < EL_N; i++) { const b = elBase[i]; const j = .5 * Math.sin(t * 7 + b[3] * 5); m4.makeTranslation(b[0] + 2.4 * dirv * on + j * (1 - on * .6), b[1] + .4 * Math.sin(t * 6.3 + b[3]), b[2] + .4 * Math.cos(t * 5.7 + b[3])); elMesh.setMatrixAt(i, m4); }
    elMesh.instanceMatrix.needsUpdate = true;
    fiArrow.visible = on > .01; fiArrow.scale.set(9 * dirv, 9, 1); fiArrow.material.opacity = on * Math.abs(dirv);
    const pts = []; for (let i = 0; i <= 120; i++) { const x = -60 + i; pts.push(V(x, 16 + 2.2 * Math.sin(x * .35 - ph * 1), -6)); } fiWave.geometry.dispose(); fiWave.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, .16, 6, false); fiWave.visible = on > .01; fiWave.material.color.set(GOLD).multiplyScalar(1.8 * on);
    const u = P(t, S('s10'), S('s11')); const din = 1 - eo(P(t, S('s10'), S('s10') + .5)); setCam(LP(W3(-6, 7, 30), W3(6, 6, 27), eio(u)), W3(0, 5, 0), 50 - din * 14); }

  // ------------- whip / dive -------------
  let whip = 0, blur = 0, flash = 0;
  for (const c of CUTS) { const d = t - c.t, k = 1 - Math.abs(d) / .17; if (k <= 0) continue; if (c.k === 'whip') { const e = k * k; whip += (d < 0 ? 1 : -1) * c.d * e * .55; blur = Math.max(blur, e); } else { flash = Math.max(flash, k * k); blur = Math.max(blur, k * .4); } }
  const dir = cam.l.clone().sub(cam.p); dir.applyAxisAngle(V(0, 1, 0), whip); cam.l.copy(cam.p).add(dir);
  const hand = sn === 'quarto' ? .25 : sn === 'fio' ? .3 : sn === 'maquina' ? .3 : 1.2;
  camera.position.copy(cam.p); camera.position.x += (fbm(t * .7, 3.1) - .5) * hand; camera.position.y += (fbm(t * .6, 7.7) - .5) * hand * .7;
  camera.near = sn === 'quarto' ? .3 : sn === 'represa' || sn === 'linha' ? 1 : .2; camera.far = sn === 'represa' || sn === 'linha' ? 6000 : 3000;
  dofPass.uniforms.focus.value = cam.p.distanceTo(cam.l); dofPass.uniforms.aperture.value = E0.dof; grain.uniforms.seed.value = Math.floor(t * 60) % 997;
  camera.fov = cam.fov; camera.updateProjectionMatrix(); camera.lookAt(cam.l); camera.updateMatrixWorld();
  blurPass.uniforms.amount.value = blur * .09; flashEl.style.opacity = (flash * .9).toFixed(3);
  sky.position.copy(camera.position);
  const tgt = cam.l.clone(); sun.target.position.copy(tgt); sun.target.updateMatrixWorld(); sun.position.copy(tgt).add(E0.sd.clone().normalize().multiplyScalar(E0.sh * 2.5));
  applyFag(t, shot); if (fag.root.visible) fag.root.lookAt(camera.position);
  [LNstars, sbStars, ruStars].forEach(s => s.position.copy(camera.position).sub(s.parent.position));
}
const ringSp = sprite(ringTex.tex, RP, 90); ringSp.visible = false;
const qSp = sprite(qTex, LN, 4); qSp.visible = false;

function uiAt(t) {
  let cur = null; for (const w of allWords) if (t >= w.start && t < w.end2) cur = w;
  if (cur) { const word = cur.w.charAt(0).toUpperCase() + cur.w.slice(1); capEl.textContent = word; capEl.style.color = cur.hl ? '#FFD21F' : '#ffffff';
    const s = .7 + .3 * back(P(t, cur.start, cur.start + .12)); capEl.style.transform = `scale(${s.toFixed(3)}) rotate(${(cur.hl ? -2 : 0)}deg)`; capEl.style.fontSize = word.length > 10 ? '96px' : word.length > 8 ? '108px' : '124px'; } else capEl.textContent = '';
  for (const l of labs) {
    if (t < l.t0 || t > l.t1) { l.el.style.display = 'none'; continue; }
    const v = l.posFn().clone().project(camera); if (v.z > 1) { l.el.style.display = 'none'; continue; }
    const s = pop(t, l.t0, .35) * (1 - ei(P(t, l.t1 - .18, l.t1))); const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
    l.el.style.display = 'block'; const lw = l.el.offsetWidth; const x2 = cl(x, lw / 2 + 50, W - lw / 2 - 150), y2 = cl(y, 230, 1060);
    l.el.style.transform = `translate(${x2.toFixed(1)}px,${y2.toFixed(1)}px) translate(-50%,-50%) rotate(${l.rot}deg) scale(${Math.max(s, 0).toFixed(3)})`;
  }
  const m = meterAt(t); if (m) { meterEl.style.display = 'flex'; mvEl.innerHTML = m; } else meterEl.style.display = 'none';
}
let autoHidden = [];
function hideCollapsed() { for (const o of autoHidden) o.visible = true; autoHidden = []; scene.traverseVisible(o => { if (o !== scene && !o.isSprite && Math.min(Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z)) < .003) { o.visible = false; autoHidden.push(o); } }); }
const noAO = []; scene.traverse(o => { if (o.isSprite || o.isPoints || (o.material && !Array.isArray(o.material) && o.material.transparent && (o.material.isMeshBasicMaterial || o.material.isShaderMaterial || o.material.depthWrite === false))) noAO.push(o); });
noAO.push(fiWave, fag.core, ...fag.bolts, tube);
const _gtaoRender = gtao.render.bind(gtao);
gtao.render = (...a) => { const vis = noAO.map(o => o.visible); noAO.forEach(o => o.visible = false); _gtaoRender(...a); noAO.forEach((o, i) => o.visible = vis[i]); };
window.renderAt = t => { setState(t); hideCollapsed(); uiAt(t); composer.render(); };
window.DURATION = DUR;
await document.fonts.load('900 100px Inter');
console.log('built', (performance.now()/1000).toFixed(1));
window.renderAt(0);
console.log('first frame', (performance.now()/1000).toFixed(1));
window.READY = true;
