// Como o micro-ondas esquenta a comida — "A Mô". Retro-kitchen low-poly explainer, own world, guide character.
// whip/dive transitions and post-processing. Everything is a pure function of time t.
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

// ===================================================================================== palette / sets
const MINT = '#3fd1b4', TANG = '#ff8a3d', CREAM = '#fff1d6', CHERRY = '#ff4d5e', PLUM = '#2b1438', SKYB = '#3fa9f5', HOT = '#ff6a2a', GOLD = '#ffd166';
const sets = {};
function set(name, x) { const g = G(); g.position.set(x, 0, 0); g.visible = false; sets[name] = g; return g; }
const O = n => sets[n].position;
function sprite(tex, parent, s = 1) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); sp.scale.setScalar(s); parent.add(sp); return sp; }
const iconTex = (draw, w = 256, h = 256) => canvasTex(w, h, draw);
const flameTex = iconTex((g, w, h) => {
  const f = (s, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(128, 236 - 200 * s); g.bezierCurveTo(128 + 120 * s, 236 - 110 * s, 128 + 90 * s, 236, 128, 236); g.bezierCurveTo(128 - 90 * s, 236, 128 - 120 * s, 236 - 110 * s, 128, 236 - 200 * s); g.fill(); };
  f(1, '#ff5a1f'); f(.72, '#ffb21f'); f(.42, '#fff3a0');
});
const xTex = iconTex((g) => { g.strokeStyle = '#1a1a1a'; g.lineWidth = 46; g.lineCap = 'round'; g.beginPath(); g.moveTo(40, 40); g.lineTo(216, 216); g.moveTo(216, 40); g.lineTo(40, 216); g.stroke(); g.strokeStyle = '#ff2e4d'; g.lineWidth = 28; g.stroke(); });
const qTex = iconTex((g) => { g.font = '900 230px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 26; g.strokeStyle = '#1a1a1a'; g.strokeText('?', 128, 140); g.fillStyle = '#FFD21F'; g.fillText('?', 128, 140); });
const signTex = (txt, col) => iconTex((g) => { g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(128, 128, 120, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(128, 128, 100, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(70, 112, 116, 32); if (txt === '+') g.fillRect(112, 70, 32, 116); });
const plusTex = signTex('+', '#ff7a2f'), minusTex = signTex('-', '#2f7dff');
const magnetTex = iconTex((g) => { g.lineCap = 'butt'; g.lineWidth = 64; g.strokeStyle = '#1a1a1a'; g.beginPath(); g.arc(128, 120, 70, Math.PI, 0); g.lineTo(198, 220); g.moveTo(58, 120); g.lineTo(58, 220); g.stroke(); g.strokeStyle = '#ff3b4a'; g.lineWidth = 44; g.beginPath(); g.arc(128, 120, 70, Math.PI, 0); g.lineTo(198, 180); g.moveTo(58, 120); g.lineTo(58, 180); g.stroke(); g.strokeStyle = '#e8eef7'; g.beginPath(); g.moveTo(58, 180); g.lineTo(58, 222); g.moveTo(198, 180); g.lineTo(198, 222); g.stroke(); });
const snowTex = iconTex((g) => { g.lineCap = 'round'; for (const [lw, c] of [[34, '#1a1a1a'], [18, '#bfe6ff']]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); const bx = 128 + Math.cos(a) * 62, by = 128 + Math.sin(a) * 62; g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + .7) * 30, by + Math.sin(a + .7) * 30); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a - .7) * 30, by + Math.sin(a - .7) * 30); } g.stroke(); } });
const rotTex = iconTex((g) => { g.lineCap = 'round'; for (const [lw, c] of [[40, '#1a1a1a'], [22, '#fff']]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(128, 128, 84, -.3, Math.PI * 1.45); g.stroke(); } g.fillStyle = '#1a1a1a'; g.beginPath(); g.moveTo(222, 96); g.lineTo(178, 168); g.lineTo(150, 92); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(208, 104); g.lineTo(180, 150); g.lineTo(162, 102); g.closePath(); g.fill(); });

// glowing sine-wave ribbon along a polyline path (rebuilt per frame; pure function of args)
function makeWave(parent, col, k = 1.6, r = .09) { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), toneMapped: false, transparent: true })); m.frustumCulled = false; parent.add(m); m.userData.r = r; return m; }
function polyLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return L; }
function polyAt(pts, s) { for (let i = 1; i < pts.length; i++) { const d = pts[i].distanceTo(pts[i - 1]); if (s <= d || i === pts.length - 1) { const u = cl(s / d); return { p: pts[i - 1].clone().lerp(pts[i], u), T: pts[i].clone().sub(pts[i - 1]).normalize() }; } s -= d; } }
function setWave(m, pts, s0, s1, amp, wl, ph, nrm, ampFn = null) {
  m.geometry.dispose();
  if (s1 - s0 < .05) { m.visible = false; m.geometry = new THREE.BufferGeometry(); return; }
  m.visible = true; const N = Math.max(8, Math.ceil((s1 - s0) * 9)), arr = [];
  for (let i = 0; i <= N; i++) { const s = lerp(s0, s1, i / N), { p, T } = polyAt(pts, s); const Nn = new THREE.Vector3().crossVectors(T, nrm).normalize(); const a = amp * (ampFn ? ampFn(s, p) : 1) * Math.min(1, (s - s0) / 1.2, (s1 - s) / .6 + .15); arr.push(p.add(Nn.multiplyScalar(a * Math.sin(TAU * s / wl - ph)))); }
  m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arr), N * 2, m.userData.r, 6, false);
}
// reflecting path inside a box (2D, in a plane)
function bouncePath(x0, y0, dx, dy, xmin, xmax, ymin, ymax, n, z = 0) {
  const pts = [V(x0, y0, z)]; let x = x0, y = y0;
  for (let i = 0; i < n; i++) {
    const tx = dx > 0 ? (xmax - x) / dx : dx < 0 ? (xmin - x) / dx : 1e9, ty = dy > 0 ? (ymax - y) / dy : dy < 0 ? (ymin - y) / dy : 1e9;
    const tt = Math.min(tx, ty); x += dx * tt; y += dy * tt; pts.push(V(x, y, z)); if (tx < ty) dx = -dx; else dy = -dy;
  }
  return pts;
}

// ===================================================================================== MÔ (guide: water molecule)
const molGeoO = new THREE.SphereGeometry(1.6, 28, 20), molGeoH = new THREE.SphereGeometry(.95, 22, 16);
const HANG = 52.25 * Math.PI / 180;
function makeMol(face = false, parent = scene) {
  const root = G(parent), body = G(root);
  const oMat = new THREE.MeshPhysicalMaterial({ color: SKYB, roughness: .25, clearcoat: .8, emissive: '#0a3a80', emissiveIntensity: .25 });
  const hMat = new THREE.MeshPhysicalMaterial({ color: '#f4f8ff', roughness: .3, clearcoat: .6 });
  const oS = mk(molGeoO, oMat, 0, 0, 0, body, false);
  const hs = [-1, 1].map(k => mk(molGeoH, hMat, Math.sin(HANG) * 2.05 * k, -Math.cos(HANG) * 2.05, 0, body, false));
  const r = { root, body, oMat, hs, face };
  if (face) {
    const lids = [], pupils = [], black = SM('#101014');
    for (const k of [-1, 1]) {
      const e = G(body); e.position.set(k * .55, .35, 1.38); e.rotation.y = k * .3;
      mk(new THREE.SphereGeometry(.36, 16, 12), SM('#fff'), 0, 0, 0, e, false);
      const pu = G(e); pu.position.z = .27; pupils.push(pu); mk(new THREE.SphereGeometry(.18, 12, 10), black, 0, 0, 0, pu, false); mk(new THREE.SphereGeometry(.055, 6, 5), new THREE.MeshBasicMaterial({ color: '#fff' }), .06, .07, .15, pu, false);
      const lid = G(e); mk(new THREE.SphereGeometry(.38, 16, 8, 0, TAU, 0, Math.PI / 2), oMat, 0, 0, 0, lid, false); lids.push(lid);
    }
    const mouths = { smile: mk(new THREE.TorusGeometry(.26, .06, 6, 16, Math.PI), black, 0, -.25, 1.5, body, false), o: mk(new THREE.TorusGeometry(.15, .06, 6, 14), black, 0, -.38, 1.48, body, false), grin: mk(new THREE.SphereGeometry(.3, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2), SM('#5a1d1d'), 0, -.28, 1.42, body, false) };
    mouths.smile.rotation.z = Math.PI; mouths.grin.rotation.x = -.35; mouths.grin.scale.set(1.1, .8, .6);
    const cheeks = [-1, 1].map(k => { const c = mk(new THREE.SphereGeometry(.18, 10, 8), SM('#ff7a9a', { transparent: true, opacity: .8 }), k * 1.0, -.1, 1.2, body, false); c.scale.set(1, .6, .4); return c; });
    Object.assign(r, { lids, pupils, mouths, cheeks });
  }
  root.visible = false; return r;
}
function applyMol(g, st, t) {
  g.root.visible = !!st.vis; if (!st.vis) return;
  g.root.position.copy(st.pos); g.root.rotation.set(st.rx || 0, st.ry || 0, st.rz || 0); g.root.scale.setScalar(st.s ?? 1);
  const sq = st.sq ?? (1 + .05 * Math.sin(t * 4 + (st.ph || 0))); g.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  if (st.col) g.oMat.color.set(st.col); else g.oMat.color.set(SKYB);
  g.oMat.emissive.set(st.emi || '#0a3a80');
  if (!g.face) return;
  const mood = st.mood || 'happy', ph = st.ph || 0;
  const blink = Math.max(0, 1 - Math.abs(((t + ph + .3) % 3.1) - .1) / .09);
  const lid = Math.max({ happy: .12, joy: .05, think: .45, shout: 0 }[mood] ?? .12, blink);
  g.lids.forEach(l => l.rotation.x = lerp(-1.55, 1.5, lid));
  g.pupils.forEach(p => { p.position.x = st.px ?? 0; p.position.y = st.py ?? 0; });
  const mm = { happy: 'smile', joy: 'grin', think: 'smile', shout: 'o' }[mood];
  for (const k in g.mouths) g.mouths[k].visible = k === mm;
  g.cheeks.forEach(c => c.visible = mood !== 'shout');
}
const mo = makeMol(true);

// ===================================================================================== KITCHEN set (s1, s2, s12)
const KT = set('kitchen', 0);
const tileTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#d8ccb4'; g.fillRect(0, 0, w, h); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = hash2(i, j); const gr = g.createLinearGradient(i * 128, j * 128, i * 128 + 128, j * 128 + 128); gr.addColorStop(0, (i + j) % 2 ? '#6fdcc6' : '#9ceadb'); gr.addColorStop(1, (i + j) % 2 ? '#4cc2ab' : '#7fd8c6'); g.fillStyle = gr; g.beginPath(); g.roundRect(i * 128 + 5, j * 128 + 5, 118, 118, 10); g.fill(); g.fillStyle = `rgba(255,255,255,${.12 + v * .1})`; g.beginPath(); g.roundRect(i * 128 + 12, j * 128 + 10, 60, 14, 7); g.fill(); } });
tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.repeat.set(10, 6);
const wall = mk(new THREE.PlaneGeometry(80, 48), new THREE.MeshPhysicalMaterial({ map: tileTex, roughness: .28, clearcoat: .6, clearcoatRoughness: .2 }), 0, 14, -6, KT, false);
const winTex = canvasTex(256, 320, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a1050'); gr.addColorStop(1, '#5a2a7a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(180, 80, 30, 0, TAU); g.fill(); g.fillStyle = '#ffffffaa'; for (let i = 0; i < 40; i++) { g.fillRect(hash2(i, 1) * w, hash2(i, 2) * h * .7, 2, 2); } g.fillStyle = '#20123a'; for (let i = 0; i < 6; i++) { const bw = 30 + hash2(i, 3) * 20, bh = 60 + hash2(i, 4) * 90; g.fillRect(i * 45, h - bh, bw, bh); g.fillStyle = '#ffd36a'; for (let k = 0; k < 4; k++) g.fillRect(i * 45 + 6 + (k % 2) * 12, h - bh + 12 + Math.floor(k / 2) * 22, 7, 9); g.fillStyle = '#20123a'; } });
mk(new THREE.PlaneGeometry(9, 11), new THREE.MeshBasicMaterial({ map: winTex, toneMapped: false }), -13, 13, -5.9, KT, false);
const wf = M('#fff1d6'); [[-13, 18.6, 9.6, .5], [-13, 7.4, 9.6, .5], [-17.6, 13, .5, 11.6], [-8.4, 13, .5, 11.6], [-13, 13, .25, 11]].forEach(([x, y, w, h]) => mk(BOX(w, h, .4), wf, x, y, -5.8, KT, false));
const counter = mk(RBOX(60, 1.2, 14, .3), new THREE.MeshPhysicalMaterial({ color: '#ff8a3d', roughness: .3, clearcoat: .8, clearcoatRoughness: .15 }), 0, -.6, 1, KT);
mk(BOX(60, 12, 13), M('#d9643a'), 0, -7.2, 1.5, KT);
mk(BOX(60, .25, .3), M('#fff1d6'), 0, -.05, 8.05, KT, false);
// lamp
const lampG = G(KT); lampG.position.set(4, 22, 2);
mk(CYL(.05, .05, 8, 6), M('#2a2a2a'), 0, 4, 0, lampG, false);
mk(new THREE.ConeGeometry(2.4, 2.2, 20, 1, true), M(CHERRY, { side: THREE.DoubleSide, flatShading: false }), 0, -.1, 0, lampG, false);
mk(new THREE.SphereGeometry(.6, 12, 10), glow('#fff0c0', 1.2), 0, -1, 0, lampG, false);
const lampL = new THREE.PointLight('#ffd9a0', 70, 60, 1.4); lampL.position.set(4, 20.5, 2); KT.add(lampL);
// props
const jar = G(KT); jar.position.set(-14, 0, 0);
mk(CYL(1.3, 1.3, 3.2, 16), M('#bfe9ff', { transparent: true, opacity: .55, flatShading: false }), 0, 1.6, 0, jar, false);
mk(CYL(1.35, 1.35, .6, 16), M(CHERRY), 0, 3.5, 0, jar, false);
const plant = G(KT); plant.position.set(15.5, 0, -1);
mk(CYL(1.3, 1, 2.2, 14), M('#e85a3a'), 0, 1.1, 0, plant, false);
for (let i = 0; i < 7; i++) { const l = mk(new THREE.SphereGeometry(.9, 8, 6), M(i % 2 ? '#2e9e6a' : '#44c286'), Math.cos(i * 1.7) * .9, 3 + i * .35, Math.sin(i * 1.7) * .6, plant, false); l.scale.set(.5, 1.4, .3); l.rotation.z = Math.cos(i * 1.7) * .6; }
// microwave
const MW = G(KT); MW.position.set(0, 3.4, 0);
const shellM = new THREE.MeshPhysicalMaterial({ color: '#fff1d6', roughness: .35, clearcoat: .7, clearcoatRoughness: .2, transparent: true, opacity: 1 });
const shellTop = mk(RBOX(13, .6, 8, .25), shellM, 0, 3.7, 0, MW);
mk(RBOX(13, .6, 8, .25), M('#fff1d6', { flatShading: false }), 0, -3.4, 0, MW);
mk(BOX(13, 7.6, .5), M('#e8dcc4'), 0, .15, -3.8, MW);
const shellL = mk(BOX(.5, 7.6, 8), shellM, -6.25, .15, 0, MW);
const panelM = new THREE.MeshPhysicalMaterial({ color: '#3fd1b4', roughness: .3, clearcoat: .8, clearcoatRoughness: .15, transparent: true, opacity: 1 });
const panel = mk(BOX(3.4, 7.6, 8), panelM, 4.6, .15, 0, MW);
// cavity interior
const cavM = M('#dfe3ea', { roughness: .35, metalness: .75 });
mk(BOX(8.4, .1, 7.2), cavM, -1.6, -3.05, 0, MW, false); mk(BOX(8.4, .1, 7.2), cavM, -1.6, 3.35, 0, MW, false); mk(BOX(8.4, 6.4, .1), cavM, -1.6, .15, -3.5, MW, false);
const cavLight = new THREE.PointLight('#ffe2a0', 0, 14, 1.5); cavLight.position.set(-1.6, 2.4, 1); MW.add(cavLight);
const turnG = G(MW); turnG.position.set(-1.6, -2.95, .3);
mk(CYL(2.9, 2.9, .12, 32), new THREE.MeshPhysicalMaterial({ color: '#e8f6ff', roughness: .03, metalness: .1, clearcoat: 1, transparent: true, opacity: .55 }), 0, 0, 0, turnG, false);
const bowl = G(turnG); bowl.position.y = .06;
const bowlPts = []; for (let i = 0; i <= 10; i++) { const u = i / 10; bowlPts.push(new THREE.Vector2(lerp(.9, 2.0, Math.sin(u * Math.PI / 2)), u * 1.7)); }
mk(new THREE.LatheGeometry(bowlPts, 28), M('#ffffff', { side: THREE.DoubleSide, flatShading: false, roughness: .3 }), 0, 0, 0, bowl, false);
const soupTex = canvasTex(512, 512, (g, w, h) => { const gr = g.createRadialGradient(256, 256, 20, 256, 256, 256); gr.addColorStop(0, '#ffb04a'); gr.addColorStop(1, '#e0701e'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const r = 4 + hash2(i, 11) * 16; g.fillStyle = `rgba(255,${200 + hash2(i, 12) * 55 | 0},120,${.25 + hash2(i, 13) * .35})`; g.beginPath(); g.arc(hash2(i, 14) * w, hash2(i, 15) * h, r, 0, TAU); g.fill(); } for (let i = 0; i < 26; i++) { g.fillStyle = hash2(i, 16) > .5 ? '#3f9a4a' : '#e8452a'; g.fillRect(hash2(i, 17) * w, hash2(i, 18) * h, 10, 6); } });
const soupM = new THREE.MeshPhysicalMaterial({ map: soupTex, roughness: .12, clearcoat: 1, clearcoatRoughness: .05, emissive: '#ff5a10', emissiveIntensity: 0 });
const soup = mk(new THREE.CircleGeometry(1.88, 28), soupM, 0, 1.45, 0, bowl, false); soup.rotation.x = -Math.PI / 2;
for (let i = 0; i < 9; i++) { const n = mk(new THREE.TorusGeometry(.35, .07, 6, 14, Math.PI * 1.3), M('#ffe08a', { flatShading: false }), Math.cos(i * 2.4) * (.4 + (i % 3) * .4), 1.5, Math.sin(i * 2.4) * (.4 + (i % 3) * .4), bowl, false); n.rotation.x = -Math.PI / 2; n.rotation.z = i; }
// door
const doorG = G(MW); doorG.position.set(-5.85, .15, 4.05); // hinge on the left edge
const doorM = M('#fff1d6', { flatShading: false, roughness: .4 });
const door = G(doorG); door.position.x = 4.25;
[[0, 3.55, 8.5, .9], [0, -3.25, 8.5, .9], [-3.95, .15, .6, 7.6], [3.95, .15, .6, 7.6]].forEach(([x, y, w, h]) => mk(BOX(w, h, .4), doorM, x, y, 0, door, false));
const meshTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = 'rgba(20,14,30,.82)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(i * 16 + 8, j * 16 + 8, 5.2, 0, TAU); g.fill(); } });
meshTex.wrapS = meshTex.wrapT = THREE.RepeatWrapping; meshTex.repeat.set(5, 4);
const glass = mk(new THREE.PlaneGeometry(7.4, 6.0), new THREE.MeshBasicMaterial({ map: meshTex, transparent: true, depthWrite: false }), 0, .15, .05, door, false);
const handle = mk(RBOX(.5, 4.2, .6, .2), M('#2b2b33', { flatShading: false }), 4.6, .15, .5, door, false);
// display + buttons
const disp = dynTex(256, 96, (g, w, h, txt, on) => { g.fillStyle = '#0e1a14'; g.fillRect(0, 0, w, h); g.font = '900 70px DejaVu Sans Mono, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = on ? '#6dff9a' : '#1d4a2c'; g.fillText(txt, w / 2, h / 2 + 4); });
const dispM = mk(new THREE.PlaneGeometry(2.6, 1), new THREE.MeshBasicMaterial({ map: disp.tex, toneMapped: false }), 4.6, 2.6, 4.03, MW, false);
for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) mk(RBOX(.65, .45, .2, .08), M(j === 2 && i === 1 ? CHERRY : '#fff1d6', { flatShading: false }), 4.0 + i * .6, 1.2 - j * .65, 4.05, MW, false);
const knob = mk(CYL(.6, .6, .35, 20), M('#2b2b33', { flatShading: false }), 4.6, -2.0, 4.1, MW, false); knob.rotation.x = Math.PI / 2;
mk(RBOX(.5, .4, .5, .1), M('#2b2b33'), -5.5, -3.9, 2.5, MW); mk(RBOX(.5, .4, .5, .1), M('#2b2b33'), 5.5, -3.9, 2.5, MW);
// magnetron (inside the side panel)
const magG = G(MW); magG.position.set(4.6, .4, -1.2);
const copper = new THREE.MeshStandardMaterial({ color: '#d9824a', roughness: .22, metalness: .95, emissive: '#ff4a10', emissiveIntensity: 0 });
mk(CYL(.9, .9, 2.6, 20), copper, 0, 0, 0, magG, false);
for (let i = 0; i < 7; i++) mk(BOX(2.6, .08, 2.6), M('#c9ccd4', { metalness: .6, roughness: .35 }), 0, -1.1 + i * .36, 0, magG, false);
const magCore = mk(CYL(.35, .35, 2.7, 14), glow('#ff7a2a', 1), 0, 0, 0, magG, false);
mk(CYL(.18, .18, .9, 10), M('#d9824a', { metalness: .7 }), 0, 1.7, 0, magG, false);
const guide = mk(BOX(2.6, .9, 1.4), M('#b8bcc6', { metalness: .6, roughness: .35 }), -1.4, 2.35, 0, magG, false);
const magWaves = [0, 1, 2].map(i => makeWave(magG, TANG, 1.8, .05));
// icons
const flameSp = sprite(flameTex, KT, 4), xSp = sprite(xTex, KT, 4), qSp = sprite(qTex, KT, 3);
// steam (s12)
const steamN = 46, steamR = rng(77), steamBase = [...Array(steamN)].map(() => [steamR() * TAU, steamR(), steamR(), steamR()]);
const steamPos = new Float32Array(steamN * 3), steamGeo = new THREE.BufferGeometry(); steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
const steam = new THREE.Points(steamGeo, new THREE.PointsMaterial({ size: 2.2, map: softDot, transparent: true, opacity: .5, depthWrite: false, color: '#ffffff' })); steam.frustumCulled = false; KT.add(steam);
const friends = [0, 1, 2, 3].map(() => makeMol(false, KT));
bokeh(KT, ['#ffb85a', '#ffd166', '#ff7a5a'], [90, 40, 10], 14, -40, -25, [[40, 5, .35]], 11);

const dustN = 120, dustPos = new Float32Array(dustN * 3), dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: .22, map: softDot, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffe6b0' })); dust.frustumCulled = false; KT.add(dust);
const duR = rng(303), dustBase = [...Array(dustN)].map(() => [(duR() - .5) * 26, duR() * 22, (duR() - .5) * 14 + 4, duR() * TAU, .2 + duR() * .5]);
function makeBubbles(parent, n, R, y, seed, size) { const r = rng(seed), arr = []; for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R; const b = mk(new THREE.SphereGeometry(size * (.5 + r()), 12, 8), new THREE.MeshPhysicalMaterial({ color: '#ffd08a', roughness: .05, clearcoat: 1, transparent: true, opacity: .75 }), Math.cos(a) * d, y, Math.sin(a) * d, parent, false); b.userData = { ph: r(), sp: .6 + r() * .9 }; arr.push(b); } return arr; }
function animBubbles(arr, t, amt) { for (const b of arr) { const life = (t * b.userData.sp + b.userData.ph) % 1; const k = amt * (life < .8 ? eo(life / .8) : Math.max(0, 1 - (life - .8) / .05)); b.scale.setScalar(Math.max(k, .001)); b.scale.y = Math.max(k * .7, .001); } }
const bubblesS = makeBubbles(bowl, 14, 1.5, 1.47, 501, .12);
// ===================================================================================== CAVITY set (s3, s4)
const CV = set('cavity', 400);
const metalTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#c9ced8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${.04 + hash2(i, 9) * .08})`; g.fillRect(0, hash2(i, 8) * h, w, 1 + hash2(i, 7) * 2); } });
metalTex.wrapS = metalTex.wrapT = THREE.RepeatWrapping; metalTex.repeat.set(3, 2);
const wallM = new THREE.MeshStandardMaterial({ map: metalTex, roughness: .28, metalness: .85, color: '#eef0f5' });
const CW = 22, CH = 15, CD = 18;
[[0, -CH / 2, 0, CW, .3, CD], [0, CH / 2, 0, CW, .3, CD], [0, 0, -CD / 2, CW, CH, .3], [-CW / 2, 0, 0, .3, CH, CD], [CW / 2, 0, 0, .3, CH, CD]].forEach(([x, y, z, w, h, d]) => mk(BOX(w, h, d), wallM, x, y + CH / 2, z, CV, false).receiveShadow = true);
const port = mk(BOX(.2, 3, 3), M('#7a7f8c', { metalness: .5 }), CW / 2 - .2, CH - 3.5, -2, CV, false);
const portGlow = mk(new THREE.PlaneGeometry(2.6, 2.6), glow(TANG, 1.4), CW / 2 - .35, CH - 3.5, -2, CV, false); portGlow.rotation.y = -Math.PI / 2;
const cvLight = new THREE.PointLight('#ffe2a0', 30, 50, 1.3); cvLight.position.set(0, CH - 2, 4); CV.add(cvLight);
const bigTurn = G(CV); bigTurn.position.set(0, .25, 0);
mk(CYL(7, 7, .3, 40), new THREE.MeshPhysicalMaterial({ color: '#e8f6ff', roughness: .05, transparent: true, opacity: .75 }), 0, 0, 0, bigTurn);
const bigBowl = G(bigTurn); bigBowl.position.y = .15; bigBowl.scale.setScalar(2.4);
mk(new THREE.LatheGeometry(bowlPts, 32), M('#ffffff', { side: THREE.DoubleSide, flatShading: false, roughness: .3 }), 0, 0, 0, bigBowl);
const bigSoup = mk(new THREE.CircleGeometry(1.88, 32), soupM, 0, 1.45, 0, bigBowl, false); bigSoup.rotation.x = -Math.PI / 2;
for (let i = 0; i < 9; i++) { const n = mk(new THREE.TorusGeometry(.35, .07, 6, 14, Math.PI * 1.3), M('#ffe08a', { flatShading: false }), Math.cos(i * 2.4) * (.4 + (i % 3) * .4), 1.5, Math.sin(i * 2.4) * (.4 + (i % 3) * .4), bigBowl, false); n.rotation.x = -Math.PI / 2; n.rotation.z = i; }
const bubblesB = makeBubbles(bigBowl, 22, 1.55, 1.47, 502, .1);
const cvSteamN = 60, cvSteamPos = new Float32Array(cvSteamN * 3), cvSteamGeo = new THREE.BufferGeometry(); cvSteamGeo.setAttribute('position', new THREE.BufferAttribute(cvSteamPos, 3));
const cvSteam = new THREE.Points(cvSteamGeo, new THREE.PointsMaterial({ size: 3.2, map: softDot, transparent: true, opacity: .22, depthWrite: false, color: '#ffffff' })); cvSteam.frustumCulled = false; CV.add(cvSteam);
const csR = rng(88), cvSteamBase = [...Array(cvSteamN)].map(() => [csR() * TAU, csR(), csR() * 3.5, csR()]);
const cvWaves = [0, 1, 2].map(i => makeWave(CV, [TANG, '#ff4fa0', GOLD][i], 1.7, .13));
const cvPaths = [bouncePath(CW / 2 - .4, CH - 3.5, -1, -.42, -CW / 2 + .2, CW / 2 - .2, .3, CH - .3, 9, -2), bouncePath(CW / 2 - .4, CH - 3.2, -1, .55, -CW / 2 + .2, CW / 2 - .2, .3, CH - .3, 9, 1.5), bouncePath(CW / 2 - .4, CH - 3.8, -.8, -1, -CW / 2 + .2, CW / 2 - .2, .3, CH - .3, 9, -5)];
const hitRings = [...Array(8)].map(() => mk(new THREE.RingGeometry(.6, .8, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3c0').multiplyScalar(1.6), toneMapped: false, transparent: true, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, CV, false));
// water "bubbles" with mini molecules rising from soup (s4)
const miniMols = [...Array(10)].map(() => makeMol(false, CV));
const intoSoup = [0, 1, 2].map(i => makeWave(CV, [TANG, '#ff4fa0', GOLD][i], 1.7, .1));

// ===================================================================================== MOLECULES set (s5, s6, s7)
const ML = set('mol', 800);
const molBg = mk(new THREE.PlaneGeometry(260, 200), new THREE.ShaderMaterial({ uniforms: { heat: { value: 0 } }, depthWrite: false,
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform float heat;varying vec2 vUv;void main(){vec3 a=mix(vec3(.06,.05,.22),vec3(.25,.05,.08),heat);vec3 b=mix(vec3(.12,.35,.55),vec3(.9,.38,.12),heat);float d=distance(vUv,vec2(.5,.55));gl_FragColor=vec4(mix(b,a,smoothstep(.0,.45,d)),1.);}` }), 0, 0, -40, ML, false);
const fieldMols = [], fR = rng(5);
for (let i = 0; i < 84; i++) { const m = makeMol(false, ML); m.base = V((fR() - .5) * 44, (fR() - .5) * 52 + 2, -6 - fR() * 22); m.a0 = fR() * TAU; m.spin = (fR() - .5) * 1.2; m.lag = fR() * .12; m.ph = fR() * TAU; m.tilt = (fR() - .5) * .8; fieldMols.push(m); }
const fieldArrows = [];
const arrowShape = new THREE.Shape(); arrowShape.moveTo(-3, -.35); arrowShape.lineTo(1.2, -.35); arrowShape.lineTo(1.2, -1); arrowShape.lineTo(3, 0); arrowShape.lineTo(1.2, 1); arrowShape.lineTo(1.2, .35); arrowShape.lineTo(-3, .35); arrowShape.closePath();
const arrowGeo = new THREE.ShapeGeometry(arrowShape);
for (let j = 0; j < 7; j++) for (let i = 0; i < 3; i++) { const a = mk(arrowGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(GOLD).multiplyScalar(1.2), toneMapped: false, transparent: true, opacity: .35, depthWrite: false }), (i - 1) * 16, (j - 3) * 8 + 2, -30, ML, false); a.scale.setScalar(1.6); fieldArrows.push(a); }
const plusSp = [sprite(plusTex, ML, 1.3), sprite(plusTex, ML, 1.3)], minusSp = sprite(minusTex, ML, 1.5), magnetSp = sprite(magnetTex, ML, 3.6);
const counter2 = dynTex(1024, 256, (g, w, h, n) => { g.clearRect(0, 0, w, h); g.fillStyle = '#1a1a1a'; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 60); g.fill(); g.fillStyle = '#fff1d6'; g.beginPath(); g.roundRect(22, 22, w - 44, h - 44, 48); g.fill(); g.font = '900 104px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1a1a1a'; g.fillText(n, w / 2, h / 2 - 14); g.font = '800 44px Inter, DejaVu Sans'; g.fillStyle = '#d9643a'; g.fillText('vezes por segundo', w / 2, h / 2 + 66); });
const counterM = mk(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshBasicMaterial({ map: counter2.tex, transparent: true, color: new THREE.Color(.78, .78, .78) }), 0, 0, 0, ML, false);
// thermometer
const thermo = G(ML);
mk(new THREE.CapsuleGeometry(.75, 9, 6, 16), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .35, roughness: .05 }), 0, 0, 0, thermo, false);
mk(new THREE.SphereGeometry(1.25, 20, 14), glow('#ff3b2a', 1.2), 0, -5, 0, thermo, false);
const thFill = mk(CYL(.42, .42, 1, 14), glow('#ff3b2a', 1.2), 0, 0, 0, thermo, false);
const sparkN = 90, sparkPos = new Float32Array(sparkN * 3), sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 1.2, map: softDot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color('#ffb04a').multiplyScalar(1.5), toneMapped: false })); sparks.frustumCulled = false; ML.add(sparks);
const spR = rng(21), sparkBase = [...Array(sparkN)].map(() => [(spR() - .5) * 40, spR() * 40, -4 - spR() * 18, spR()]);
const fieldWave = makeWave(ML, GOLD, 1.3, .12);

// ===================================================================================== PLATE top view (s8)
const PL = set('plate', 1200);
mk(new THREE.PlaneGeometry(40, 40), wallM, 0, -.2, 0, PL, false).rotation.x = -Math.PI / 2;
const pizzaTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#c9772e'; g.beginPath(); g.arc(256, 256, 250, 0, TAU); g.fill(); g.fillStyle = '#e24a2a'; g.beginPath(); g.arc(256, 256, 222, 0, TAU); g.fill(); g.fillStyle = '#ffd36a'; g.beginPath(); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, r = 205 + hash2(i, 3) * 16; g.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); } g.fill(); for (let i = 0; i < 11; i++) { const a = hash2(i, 5) * TAU, r = 40 + hash2(i, 6) * 150; g.fillStyle = '#b8282a'; g.beginPath(); g.arc(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 24, 0, TAU); g.fill(); g.fillStyle = '#d0403a'; g.beginPath(); g.arc(256 + Math.cos(a) * r - 4, 256 + Math.sin(a) * r - 4, 14, 0, TAU); g.fill(); } for (let i = 0; i < 18; i++) { const a = hash2(i, 7) * TAU, r = hash2(i, 8) * 190; g.fillStyle = '#3f9a4a'; g.fillRect(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 12, 6); } });
const plateG = G(PL);
mk(CYL(9, 9, .3, 48), new THREE.MeshPhysicalMaterial({ color: '#e8f6ff', roughness: .05, transparent: true, opacity: .8 }), 0, 0, 0, plateG);
const pizza = mk(CYL(7, 7, .5, 48), [M('#c9772e', { flatShading: false }), new THREE.MeshStandardMaterial({ map: pizzaTex, roughness: .6 }), M('#c9772e')], 0, .4, 0, plateG);
const heatU = { t: { value: 0 }, amt: { value: 0 } };
const heatMap = mk(new THREE.PlaneGeometry(22, 22), new THREE.ShaderMaterial({ uniforms: heatU, transparent: true, depthWrite: false, toneMapped: false,
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform float t;uniform float amt;varying vec2 vUv;void main(){vec2 p=(vUv-.5)*22.;float s=abs(sin(p.x*.42+.6)*sin(p.y*.42-.3));float pulse=.85+.15*sin(t*6.);
  vec3 hot=vec3(1.,.25,.08)*1.6;vec3 cold=vec3(.2,.6,1.);float a=smoothstep(.5,.92,s)*.95*pulse+smoothstep(.3,.0,s)*.6;vec3 c=mix(cold,hot,step(.4,s));
  float fade=smoothstep(11.,8.,length(p));gl_FragColor=vec4(c,a*amt*fade);}` }), 0, .8, 0, PL, false);
heatMap.rotation.x = -Math.PI / 2;
const rotSp = sprite(rotTex, PL, 3.4), snowSp1 = sprite(snowTex, PL, 2.4);

// ===================================================================================== CUT lasagna (s9)
const CU = set('cut', 1600);
mk(new THREE.PlaneGeometry(80, 60), new THREE.MeshStandardMaterial({ color: '#3a1a46', roughness: .9 }), 0, 10, -14, CU, false);
mk(BOX(40, 1, 24), M('#ff8a3d', { flatShading: false, roughness: .4 }), 0, -.5, 0, CU);
const plate2 = mk(CYL(10, 9, .5, 48), M('#ffffff', { flatShading: false, roughness: .25 }), 0, .25, 0, CU);
const secD = dynTex(512, 224, (g, w, h, k1, k2) => {
  // cross-section: layers of pasta/sauce + heat field from the edges (penetration depth ~ 18% then slow conduction)
  const layers = ['#f6d48a', '#d4452f', '#fff0c8', '#f6d48a', '#c94a2b', '#fff0c8', '#f6d48a'];
  for (let i = 0; i < layers.length; i++) { g.fillStyle = layers[i]; g.fillRect(0, i * h / layers.length, w, h / layers.length + 1); }
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const ex = Math.min(x, w - x) / w, ey = Math.min(y, h - y) / w, e = Math.min(ex, ey * 1.0 + .0); // distance to nearest edge, in widths
    const pen = Math.exp(-e / .055) * k1, cond = Math.exp(-e / (.055 + .12 * k2)) * k2 * .8;
    const T = cl(Math.max(pen, cond)); const i = (y * w + x) * 4;
    const cold = cl(1 - T * 1.4);
    const cb = cold * (k1 > .05 ? 1 : 0); d[i] = lerp(lerp(d[i], 255, T * .85), 70, cb * .55); d[i + 1] = lerp(lerp(d[i + 1], 120, T * .8), 140, cb * .45); d[i + 2] = lerp(lerp(d[i + 2], 20, T * .9), 255, cb * .6);
  }
  g.putImageData(img, 0, 0);
});
const lasG = G(CU); lasG.position.set(0, .5, 0);
const secMat = new THREE.MeshStandardMaterial({ map: secD.tex, roughness: .7 });
const lasTop = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d4452f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = hash2(i, 1) > .5 ? '#ffd36a' : '#f6e0a0'; g.beginPath(); g.arc(hash2(i, 2) * w, hash2(i, 3) * h, 8 + hash2(i, 4) * 16, 0, TAU); g.fill(); } for (let i = 0; i < 20; i++) { g.fillStyle = '#3f9a4a'; g.fillRect(hash2(i, 5) * w, hash2(i, 6) * h, 8, 4); } });
const lasSide = M('#f0c070', { flatShading: false });
const las = mk(BOX(13, 5.7, 8), [lasSide, lasSide, new THREE.MeshStandardMaterial({ map: lasTop, roughness: .6 }), lasSide, secMat, lasSide], 0, 2.85, 0, lasG);
const cuWaves = [0, 1, 2, 3].map(i => makeWave(CU, [TANG, '#ff4fa0', TANG, GOLD][i], 1.6, .09));
const snowSp2 = sprite(snowTex, CU, 1.8);
const ruler = G(CU);
mk(BOX(2.3, .12, .12), glow('#ffffff', 1.4), 0, 0, 0, ruler, false); mk(BOX(.12, .7, .12), glow('#ffffff', 1.4), -1.15, 0, 0, ruler, false); mk(BOX(.12, .7, .12), glow('#ffffff', 1.4), 1.15, 0, 0, ruler, false);

// ===================================================================================== DOOR mesh close-up (s10, s11)
const DR = set('door', 2000);
const inside = mk(new THREE.PlaneGeometry(160, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb35a').multiplyScalar(.75) }), 0, 6, -40, DR, false); inside.rotation.y = .6;
const insideBox = mk(BOX(60, .4, 40), M('#b8bcc6', { metalness: .4, roughness: .4 }), 0, -1, -20, DR, false);
bokeh(DR, ['#ffd166', '#ff8a3d', '#fff0c0'], [80, 50, 4], 6, -26, -18, [[50, 7, .5]], 31);
const holeTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#20202a'; g.fillRect(0, 0, w, h); const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(255,255,255,.06)'); gr.addColorStop(1, 'rgba(0,0,0,.1)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(i * 64 + 32 + (j % 2) * 0, j * 64 + 32, 21, 0, TAU); g.fill(); } });
holeTex.wrapS = holeTex.wrapT = THREE.RepeatWrapping; holeTex.repeat.set(12, 9);
const sheet = mk(new THREE.PlaneGeometry(16, 12), new THREE.MeshStandardMaterial({ map: holeTex, transparent: true, alphaTest: .5, metalness: .85, roughness: .3, side: THREE.DoubleSide }), 0, 6, 0, DR, false);
sheet.castShadow = false;
const sheetFrame = [[0, 12.6, 18, 1.2], [0, -.6, 18, 1.2], [-8.6, 6, 1.2, 14.4], [8.6, 6, 1.2, 14.4]].map(([x, y, w, h]) => mk(BOX(w, h, .8), M('#fff1d6', { flatShading: false }), x, y, 0, DR, false));
const drLight = new THREE.PointLight('#ffffff', 60, 60, 1.2); drLight.position.set(6, 12, 16); DR.add(drLight);
const bigWave = makeWave(DR, '#ff4fa0', 1.8, .22), refWave = makeWave(DR, '#ff4fa0', 1.5, .18);
const photN = 40, photPos = new Float32Array(photN * 3), photGeo = new THREE.BufferGeometry(); photGeo.setAttribute('position', new THREE.BufferAttribute(photPos, 3));
const photons = new THREE.Points(photGeo, new THREE.PointsMaterial({ size: 1.4, map: softDot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color('#fff3a0').multiplyScalar(1.8), toneMapped: false })); photons.frustumCulled = false; DR.add(photons);
const phR = rng(41), photBase = [...Array(photN)].map(() => [Math.round((phR() - .5) * 18) * (40 / 30), Math.round((phR() - .5) * 14) * (32 / 24) + 6 + (32 / 24) * .5 - .0, phR()]);
const dimTex = (txt) => canvasTex(512, 128, (g, w, h) => { g.font = '900 64px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.strokeStyle = '#1a1a1a'; g.strokeText(txt, w / 2, h / 2); g.fillStyle = '#fff'; g.fillText(txt, w / 2, h / 2); });
const dimWave = mk(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: dimTex('onda ≈ 12 cm'), transparent: true, toneMapped: false, depthWrite: false }), 0, 0, 0, DR, false);
const dimHole = mk(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: dimTex('furo ≈ 1 mm'), transparent: true, toneMapped: false, depthWrite: false }), 0, 0, 0, DR, false);
const bracket = G(DR); [[0, 0, 12, .15], [-6, -.4, .15, .9], [6, -.4, .15, .9]].forEach(([x, y, w, h]) => mk(BOX(w, h, .15), glow('#ffffff', 1.3), x, y, 0, bracket, false));
const holeRing = mk(new THREE.RingGeometry(.62, .78, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(GOLD).multiplyScalar(1.6), toneMapped: false, side: THREE.DoubleSide }), 0, 0, .2, DR, false);

// ===================================================================================== timeline
const ORDER = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12'];
const SHOT = { s1: 'kitchen', s2: 'kitchen', s3: 'cavity', s4: 'cavity', s5: 'mol', s6: 'mol', s7: 'mol', s8: 'plate', s9: 'cut', s10: 'door', s11: 'door', s12: 'kitchen' };
function lineOf(t) { let cur = 's1'; for (const id of ORDER) if (t >= S(id) - (id === 's1' ? 99 : 0)) cur = id; return cur; }
const CUTS = [{ t: S('s3'), k: 'dive' }, { t: S('s5'), k: 'dive' }, { t: S('s6'), k: 'whip', d: 1 }, { t: S('s7'), k: 'whip', d: -1 }, { t: S('s8'), k: 'whip', d: 1 }, { t: S('s9'), k: 'whip', d: -1 }, { t: S('s10'), k: 'whip', d: 1 }, { t: S('s12'), k: 'dive' }];
const DOFK = { kitchen: 1, cavity: .95, mol: .95, plate: 1, cut: 1, door: .9 }, DOFA = { kitchen: .0006, cavity: .0010, mol: .0016, plate: .0006, cut: .0007, door: .0009 };
const SKY = { kitchen: ['#2b1438', '#5a2a5a'], cavity: ['#1a1a24', '#2a2a34'], mol: ['#0a0a2a', '#0a0a2a'], plate: ['#1a1a24', '#2a2a34'], cut: ['#2b1438', '#3a1a46'], door: ['#ffcf7a', '#ffcf7a'] };

// labels / captions
const labs = [];
function label(text, posFn, t0, t1, opts = {}) { const el = document.createElement('div'); el.className = 'lab' + (opts.big ? ' big' : ''); el.textContent = text; document.getElementById('labs').appendChild(el); labs.push({ el, posFn: typeof posFn === 'function' ? posFn : () => posFn, t0, t1, rot: opts.rot ?? -4 }); }
const wp = (setName, x, y, z) => () => V(O(setName).x + x, y, z);
label('SEM FOGO?', wp('kitchen', 1, 14.6, 0), Wd('s1', 'fogo'), S('s2') - .1, { big: true, rot: -5 });
label('MAGNETRON', () => magG.getWorldPosition(V(0, 0, 0)).add(V(0, 3.2, 0)), Wd('s2', 'magnetron') - .05, S('s3') - .1, { big: true });
label('MICRO-ONDAS', wp('cavity', -2, 12, -2), Wd('s3', 'micro') - .05, S('s4') - .1, { big: true });
label('METAL', wp('cavity', -8.5, 4, 3), Wd('s3', 'metal') - .05, S('s4') - .1, { rot: 4 });
label('ÁGUA', wp('cavity', 0, 8.6, 0), Wd('s4', 'água') - .05, S('s5') - .1, { big: true });
label('ÍMÃ', wp('mol', 5.2, 9.2, 2), Wd('s5', 'ímã') - .05, S('s6') - .1, { big: true, rot: 5 });
label('BILHÕES', wp('mol', 0, 12.5, 0), Wd('s6', 'bilhões') - .05, S('s7') - .1, { big: true });
label('CALOR', wp('mol', 0, 11.5, 0), Wd('s7', 'calor') - .05, S('s8') - .1, { big: true });
label('FORTE', wp('plate', 3.7, 1.5, 3.7), Wd('s8', 'forte') - .05, S('s9') - .1, { rot: -6 });
label('FRACA', wp('plate', -3.7, 1.5, -3.7), Wd('s8', 'some') - .05, S('s9') - .1, { rot: 5 });
label('SÓ UNS CENTÍMETROS', wp('cut', 0, 9.6, 4), Wd('s9', 'centímetros') - .05, S('s10') - .1);
label('MEIO FRIO', wp('cut', 0, 1.5, 6), Wd('s9', 'meio') - .05, S('s10') - .1, { rot: 4 });
label('TELINHA', wp('door', -7, 17, 1), Wd('s10', 'telinha') - .05, S('s11') - .1, { big: true });
label('LUZ PASSA', wp('door', 6, 13, 6), Wd('s11', 'luz') - .05, S('s12') - .1, { rot: 4 });
label('ONDA PRESA', wp('door', -6, 0, -6), Wd('s11', 'presa') - .05, S('s12') - .1, { rot: -4 });
const capEl = document.getElementById('capw'), flashEl = document.getElementById('flash');
const allWords = NARR.lines.flatMap(l => l.words.map((w, i) => ({ ...w, end2: i < l.words.length - 1 ? l.words[i + 1].start : l.end + .12 })));
const cam = { p: V(0, 0, 10), l: V(), fov: 50 };
function setCam(p, l, fov = 50) { cam.p.copy(p); cam.l.copy(l); cam.fov = fov; }
const fmtT = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtN = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// ===================================================================================== state
function setState(t) {
  const ln = lineOf(t), sn = SHOT[ln];
  for (const k in sets) sets[k].visible = k === sn;
  const sc = SKY[sn]; skyU.top.value.set(sc[0]); skyU.hor.value.set(sc[1]); skyU.sunAmt.value = 0;
  hemi.intensity = 1.2; hemi.color.set('#ffe6d0'); hemi.groundColor.set('#4a2a5a'); sun.intensity = 2.2; sun.color.set('#ffe0c0');
  mo.root.visible = false; friends.forEach(f => f.root.visible = false); miniMols.forEach(m => m.root.visible = false);
  const o = O(sn), ox = o.x;
  const u = P(t, S(ln), ln === 's12' ? DUR : S(ORDER[ORDER.indexOf(ln) + 1]));

  if (sn === 'kitchen') {
    const end = ln === 's12';
    const cut = ln === 's2' ? eio(P(t, S('s2') - .1, S('s2') + .9)) : 0;
    shellM.opacity = 1 - cut * .88; panelM.opacity = 1 - cut * .8; shellTop.position.y = 3.7 + cut * 2.5;
    shellM.depthWrite = panelM.depthWrite = cut < .1;
    turnG.rotation.y = t * .9;
    const remain = end ? 0 : 120 - t * 1.6;
    const blinkOn = end ? (Math.floor(t * 3) % 2 === 0) : true; disp.draw(fmtT(remain), blinkOn);
    cavLight.intensity = end ? 4 : 14; soupM.emissiveIntensity = end ? .35 : .05 + .05 * Math.sin(t * 3);
    copper.emissiveIntensity = ln === 's2' ? .4 + .3 * Math.sin(t * 9) : 0; magCore.material.color.set('#ff7a2a').multiplyScalar(ln === 's2' ? 1.5 + .5 * Math.sin(t * 11) : .4);
    magWaves.forEach((w, i) => { if (ln !== 's2') { w.visible = false; return; } const pts = [V(-.2, 2.35, -.3 + i * .3), V(-4.5, 2.35, -.3 + i * .3)]; const hd = ((t * 3 + i * .9) % 4.3); setWave(w, pts, Math.max(0, hd - 2.2), Math.min(hd, 4.3), .22, .7, t * 14, V(0, 0, 1)); });
    doorG.rotation.y = end ? -eo(P(t, Wd('s12', 'ou') + .1, Wd('s12', 'ou') + 1.0)) * 1.6 : 0;
    // icons s1
    const fk = pop(t, Wd('s1', 'fogo') - .1, .4), xk = pop(t, Wd('s1', 'nenhum'), .3), qk = pop(t, Wd('s1', 'como'), .4);
    const s1on = ln === 's1';
    flameSp.visible = s1on && fk > .01; flameSp.position.set(-2.2, 10.2 + Math.sin(t * 7) * .1, 3); flameSp.scale.set(3.6 * fk * (1 + .06 * Math.sin(t * 13)), 4.2 * fk, 1);
    xSp.visible = s1on && xk > .01; xSp.position.set(-2.2, 10.2, 3.2); xSp.scale.setScalar(4.4 * xk);
    qSp.visible = s1on && qk > .01; qSp.position.set(3.6, 10.4 + Math.sin(t * 4) * .2, 3); qSp.scale.setScalar(3.4 * qk); qSp.material.rotation = Math.sin(t * 3) * .15;
    // steam + dancing molecules s12
    steam.visible = end;
    if (end) {
      const sk = P(t, S('s12') + .6, S('s12') + 2);
      for (let i = 0; i < steamN; i++) { const b = steamBase[i]; const life = ((t * .35 + b[1]) % 1); const r = .6 + b[2] * 2.6 + life * 1.5; steamPos.set([-1.6 + Math.cos(b[0] + t * .4) * r + 1.5 * life * Math.sin(t + b[3] * 6), 3.4 - 1.5 + life * 13, .3 + Math.sin(b[0]) * r * .6 + life * 3], i * 3); }
      steamGeo.attributes.position.needsUpdate = true; steam.material.opacity = .45 * sk;
      const dk = pop(t, Wd('s12', 'ele') - .2, .5), beat = t * 112 / 60 * Math.PI;
      applyMol(mo, { vis: dk > .01, pos: V(-1.6, 4.6 + Math.abs(Math.sin(beat)) * 1.0 * dk + 2.2 * dk, 5.5), s: .9 * dk, mood: 'joy', ry: Math.sin(beat) * .5, rz: Math.sin(beat) * .3, sq: 1 + .14 * Math.cos(beat * 2), ph: 0 }, t);
      friends.forEach((f, i) => { const a = i / 4 * TAU + t * 1.6; const fk2 = pop(t, Wd('s12', 'dançar') - .3 + i * .08, .4); applyMol(f, { vis: fk2 > .01, pos: V(-1.6 + Math.cos(a) * 4.2, 6.5 + Math.abs(Math.sin(beat + i)) * 1.1, 2.5 + Math.sin(a) * 2.5), s: .38 * fk2, rz: t * 3 + i, ry: t * 2, sq: 1 + .15 * Math.cos(beat * 2 + i) }, t); });
    }
    if (ln === 's1') setCam(V(lerp(4, 1, eio(u)), lerp(4, 3.5, eio(u)), lerp(37, 29, eio(u))), V(lerp(.4, 0, u), lerp(1.2, 1.8, u), 0), 46);
    if (ln === 's2') { const din = ei(P(t, S('s3') - .5, S('s3'))); const a = lerp(.05, .95, eio(P(t, S('s2'), S('s3') - .3))); const R = lerp(34, 22, eio(u)); const tgt = V(lerp(0, 3.6, eio(u)), lerp(-.6, .6, u), lerp(0, -1, u)); setCam(V(tgt.x + Math.sin(a) * R, lerp(3.5, 12, eio(u)), Math.cos(a) * R).lerp(V(-1.6, 3.6, 4), din * .85), tgt.clone().lerp(V(-1.6, 1.8, 0), din), 46 - din * 18); }
    if (end) { const pull = eio(P(t, S('s12'), DUR)); setCam(V(lerp(-1.2, 1, pull), lerp(6, 7, pull), lerp(25, 33, pull)), V(-1, lerp(3.2, 2.8, pull), 0), 46); }
    lampL.intensity = 70;
    for (let i = 0; i < dustN; i++) { const b = dustBase[i]; dustPos.set([b[0] + Math.sin(t * b[4] + b[3]) * 1.5, (b[1] + t * b[4] * .4) % 22, b[2] + Math.cos(t * b[4] * .7 + b[3]) * 1.2], i * 3); } dustGeo.attributes.position.needsUpdate = true;
    animBubbles(bubblesS, t, end ? 1 : .6);
  }

  if (sn === 'cavity') {
    bigTurn.rotation.y = t * .5;
    animBubbles(bubblesB, t, ln === 's4' ? 1 : .5);
    for (let i = 0; i < cvSteamN; i++) { const b = cvSteamBase[i]; const life = (t * .22 + b[1]) % 1; const r = .8 + b[2] * (1 + life); cvSteamPos.set([Math.cos(b[0] + t * .3) * r, 4.2 + life * 9, Math.sin(b[0] + t * .3) * r], i * 3); } cvSteamGeo.attributes.position.needsUpdate = true;
    cvSteam.material.opacity = .14 + .12 * (ln === 's4' ? 1 : 0);
    const t0 = S('s3') - .2;
    cvWaves.forEach((w, i) => { const pts = cvPaths[i], Lp = polyLen(pts); const head = Math.max(0, (t - t0 - i * .25) * 16); const s1 = Math.min(head, Lp); setWave(w, pts, Math.max(0, s1 - 30), s1, .55, 2.2, t * 10, V(0, 0, 1)); });
    // flashes where waves hit walls
    let hi = 0; for (let i = 0; i < 3 && hi < hitRings.length; i++) { const pts = cvPaths[i]; let acc = 0; for (let k = 1; k < pts.length && hi < hitRings.length; k++) { acc += pts[k].distanceTo(pts[k - 1]); const th = t0 + i * .25 + acc / 16, d = t - th; const r = hitRings[hi]; if (d > 0 && d < .6 && k % 2 === 1) { r.visible = true; r.position.copy(pts[k]); const nx = Math.abs(pts[k].x) > CW / 2 - .5; r.rotation.set(nx ? 0 : -Math.PI / 2, nx ? Math.PI / 2 : 0, 0); r.scale.setScalar(.5 + d * 4); r.material.opacity = 1 - d / .6; hi++; } } }
    for (; hi < hitRings.length; hi++) hitRings[hi].visible = false;
    // s4: waves dive into soup; mini molecules bubble up
    const s4on = ln === 's4';
    intoSoup.forEach((w, i) => { if (!s4on) { w.visible = false; return; } const a = i / 3 * TAU + .4; const st = V(Math.cos(a) * 9, 12, Math.sin(a) * 6), en = V(Math.cos(a) * 1.2, 3.6, Math.sin(a) * 1.2); const hd = ((t - S('s4')) * 9 + i * 2.5) % 16; setWave(w, [st, en], Math.max(0, hd - 7), Math.min(hd, st.distanceTo(en)), .45, 1.6, t * 12, V(0, 1, 0).cross(en.clone().sub(st)).normalize()); });
    soupM.emissiveIntensity = s4on ? .25 + .2 * Math.sin(t * 6) : .05;
    miniMols.forEach((m, i) => { if (!s4on) return; const k = pop(t, Wd('s4', 'água') - .35 + i * .05, .5); const life = ((t - S('s4')) * .45 + i * .137) % 1; const a = i * 2.39; applyMol(m, { vis: k > .01, pos: V(Math.cos(a) * (1 + i % 3 * 1.1), 3.8 + life * 6 + Math.sin(t * 2 + i) * .3, Math.sin(a) * (1 + i % 3 * 1.1)), s: .32 * k, rz: t * 1.5 + i, ry: t + i }, t); });
    if (ln === 's3') { const din = 1 - eo(P(t, S('s3'), S('s3') + .5)); setCam(V(ox + lerp(-5, 3, eio(u)), lerp(7, 6.5, u), lerp(26, 22, u)), V(ox + lerp(-1, 1, u), 4.5, -2), 60 - din * 18); }
    if (ln === 's4') { const din = ei(P(t, S('s5') - .45, S('s5'))); setCam(V(ox + lerp(3, .6, eio(u)), lerp(12, 11, eio(u)) - din * 3, lerp(19, 12, eio(u)) - din * 5), V(ox, 1.5, 0), 56 - din * 20); }
  }

  if (sn === 'mol') {
    const fOn = ln === 's5' ? 0 : eo(P(t, Wd('s6', 'onda') - .1, Wd('s6', 'onda') + .4));
    const t6 = Wd('s6', 'onda');
    const phase = tt => { const d = Math.max(0, tt - t6); return TAU * (.35 * d + .55 * d * d); };
    const fdir = tt => Math.tanh(5 * Math.sin(phase(tt)));
    const heat = ln === 's7' ? eo(P(t, S('s7'), S('s8') - .2)) : 0;
    molBg.material.uniforms.heat.value = heat * .85;
    fieldArrows.forEach((a, i) => { a.visible = fOn > .01; const f = fdir(t); a.scale.set(1.6 * f, 1.6, 1); a.material.opacity = .32 * fOn * Math.abs(f); a.position.x = ((i % 3) - 1) * 16 + Math.sin(t + i) * .5; });
    const jit = heat;
    fieldMols.forEach((m, i) => {
      const free = m.a0 + t * m.spin;
      const target = Math.PI / 2 * (1 - fdir(t - m.lag)) - Math.PI / 2; // H side points along field
      const ang = lerp(free, target, fOn * (1 - .35 * jit));
      const j = V(Math.sin(t * 17 + m.ph) * jit * .9, Math.cos(t * 19 + m.ph * 1.3) * jit * .9, 0);
      applyMol(m, { vis: true, pos: m.base.clone().add(V(0, Math.sin(t * .6 + m.ph) * .6, 0)).add(j), s: .55, rz: ang, rx: m.tilt, ry: m.tilt * .5, col: new THREE.Color(SKYB).lerp(new THREE.Color(HOT), heat).getStyle(), emi: heat > .3 ? '#802000' : '#0a3a80', sq: 1 + jit * .12 * Math.sin(t * 23 + i) }, t);
    });
    // Mô in front
    const moAng = ln === 's5' ? Math.sin(t * 1.2) * .15 : lerp(Math.sin(t * 1.2) * .15, Math.PI / 2 * (1 - fdir(t - .05)) - Math.PI / 2, fOn);
    const moMood = ln === 's7' ? 'joy' : ln === 's6' ? (fOn > .5 ? 'shout' : 'happy') : 'happy';
    const mj = V(Math.sin(t * 17) * jit * .25, Math.cos(t * 21) * jit * .25, 0);
    applyMol(mo, { vis: true, pos: V(ox + (ln === 's5' ? 0 : 0), 6 + Math.sin(t * 1.5) * .3, 4).add(mj), s: 1.25, rz: moAng, mood: moMood, col: new THREE.Color(SKYB).lerp(new THREE.Color(HOT), heat * .8).getStyle(), emi: heat > .3 ? '#802000' : '#0a3a80', ph: 1 }, t);
    // + / − badges on Mô (s5)
    const bk = ln === 's5' ? pop(t, Wd('s5', 'mais') - .1, .4) : 0, bk2 = ln === 's5' ? pop(t, Wd('s5', 'menos') - .1, .4) : 0;
    mo.root.updateMatrixWorld();
    plusSp.forEach((sp, k) => { sp.visible = bk > .01; sp.position.copy(mo.hs[k].getWorldPosition(V(0, 0, 0))).sub(ML.position).add(V(0, 0, 1.6)); sp.scale.setScalar(1.5 * bk); });
    minusSp.visible = bk2 > .01; minusSp.position.copy(mo.root.position).sub(ML.position).add(V(0, 2.4, 1.6)); minusSp.scale.setScalar(1.7 * bk2);
    const mk2 = ln === 's5' ? pop(t, Wd('s5', 'ímã') - .1, .45) : 0; magnetSp.visible = mk2 > .01; magnetSp.position.set(5.3, 6.5 + Math.sin(t * 2) * .3, 3); magnetSp.scale.setScalar(3.6 * mk2); magnetSp.material.rotation = Math.sin(t * 2.5) * .2;
    // counter s6
    const ck = ln === 's6' ? pop(t, Wd('s6', 'bilhões') - .15, .45) : 0; counterM.visible = ck > .01; counterM.position.set(0, 13.6, 2); counterM.scale.setScalar(Math.max(ck, .001) * .85);
    if (ck > .01) counter2.draw(fmtN(2450000000 * eo(P(t, Wd('s6', 'bilhões') - .1, Wd('s6', 'bilhões') + 1.0))));
    // field wave (s6): traveling wave behind
    if (ln === 's6') setWave(fieldWave, [V(-30, -6, -10), V(30, -6, -10)], 0, 60 * fOn, 2.2, 7 - 3 * P(t, t6, S('s7')), phase(t), V(0, 0, 1)); else fieldWave.visible = false;
    // thermometer + sparks s7
    thermo.visible = ln === 's7'; thermo.position.set(-7.4, 6.5, 2); thermo.scale.setScalar(Math.max(pop(t, S('s7') + .2, .45), .001) * .62);
    const th = eo(P(t, Wd('s7', 'agitação') - .4, S('s8') - .2)); thFill.scale.y = .5 + th * 8.5; thFill.position.y = -4.8 + (.5 + th * 8.5) / 2;
    sparks.visible = ln === 's7';
    if (ln === 's7') { for (let i = 0; i < sparkN; i++) { const b = sparkBase[i]; const life = (t * (.5 + b[3] * .5) + b[3]) % 1; sparkPos.set([b[0] + Math.sin(t * 3 + i) * .6, -10 + life * 36, b[2]], i * 3); } sparkGeo.attributes.position.needsUpdate = true; sparks.material.opacity = heat; }
    if (ln === 's5') { const din = 1 - eo(P(t, S('s5'), S('s5') + .5)); setCam(V(ox + lerp(-4, 1, eio(u)), lerp(4, 5, u), lerp(24, 19, eio(u))), V(ox, 6.6, 0), 50 - din * 16); }
    if (ln === 's6') setCam(V(ox + lerp(2, -2, eio(u)), lerp(5, 7, u), lerp(30, 34, eio(u))), V(ox, 7, 0), 52);
    if (ln === 's7') { const shake = heat * .15; setCam(V(ox + lerp(-3, 2, eio(u)) + Math.sin(t * 31) * shake, lerp(6, 5, u) + Math.cos(t * 27) * shake, lerp(26, 21, eio(u))), V(ox, 6.6, 0), 50); }
    hemi.intensity = 1.6; camLight.position.set(ox, 14, 26); camLight.intensity = 80; camLight.distance = 80; camLight.color.set('#ffffff');
  }
  if (sn !== 'mol') camLight.intensity = 0;

  if (sn === 'plate') {
    plateG.rotation.y = (t - S('s8')) * 1.4;
    heatU.t.value = t; heatU.amt.value = eo(P(t, S('s8') + .3, S('s8') + 1.2));
    const rk = pop(t, Wd('s8', 'gira') - .1, .45); rotSp.visible = rk > .01; rotSp.position.set(0, 4, 0); rotSp.scale.setScalar(3.4 * rk); rotSp.material.rotation = -(t - S('s8')) * 2;
    const sk = pop(t, Wd('s8', 'some') - .05, .4); snowSp1.visible = sk > .01; snowSp1.position.set(-3.7, 3, -3.7); snowSp1.scale.setScalar(2.2 * sk); snowSp1.material.rotation = t;
    const a = .7 + (t - S('s8')) * .12; const R = lerp(18, 15, eio(u));
    setCam(V(ox + Math.sin(a) * 5, R + 14, Math.cos(a) * 5 + 10), V(ox, 0, 4.5), 50);
  }

  if (sn === 'cut') {
    const ts = S('s9'); const k1 = eo(P(t, ts + .3, Wd('s9', 'centímetros') + .5)), k2 = P(t, Wd('s9', 'então'), S('s10'));
    secD.draw(k1, k2);
    cuWaves.forEach((w, i) => { const side = i < 2 ? -1 : 1, y = 1.8 + (i % 2) * 2.4; const st = V(side * 16, y, 4.05), en = V(side * 4.6, y, 4.05); const hd = (t - ts) * 11 - i * .6; setWave(w, [st, en], Math.max(0, hd - 9), Math.min(Math.max(hd, 0), st.distanceTo(en)), .45, 1.3, t * 11, V(0, 0, 1), (s) => Math.min(1, Math.exp(-(Math.max(0, s - (16 - 6.5) + 0)) / .9))); });
    const sn2 = pop(t, Wd('s9', 'meio') - .1, .4); snowSp2.visible = sn2 > .01; snowSp2.position.set(0, 3.4, 4.6); snowSp2.scale.setScalar(1.8 * sn2 * (1 - .8 * k2)); snowSp2.material.rotation = t;
    const rk = pop(t, Wd('s9', 'centímetros') - .1, .4); ruler.visible = rk > .01; ruler.position.set(-5.4, 6.4, 4.3); ruler.scale.set(.48 * rk, rk, rk);
    setCam(V(ox + lerp(-5, 4, eio(u)), lerp(9, 8, u), lerp(37, 33, eio(u))), V(ox, 2.2, 0), 46);
  }

  if (sn === 'door') {
    const t10 = S('s10');
    // big wave from inside to the sheet: travels along -z toward camera side, sheet at z=0
    const head = Math.min((t - t10 + .2) * 14, 40);
    const reach = Math.max(0, head - 28); // part that arrived at sheet
    setWave(bigWave, [V(-2, 6, -28), V(-2, 6, -.4)], Math.max(0, Math.min(head, 27.6) - 26), Math.min(head, 27.6), 2.6, 12, t * 6, V(1, 0, 0), (s) => Math.min(1, (27.6 - s) / 3 + .05));
    if (ln === 's11') { const rh = (t - S('s11')) * 12; setWave(refWave, [V(2, 6, -.4), V(2, 6, -28)], Math.max(0, rh - 20), Math.min(rh, 27.6), 2.2, 12, t * 6, V(1, 0, 0), (s) => Math.min(1, s / 3 + .05)); } else refWave.visible = false;
    const dk = pop(t, Wd('s10', 'menores') - .1, .4), dk2 = pop(t, Wd('s10', 'onda') - .15, .4);
    dimHole.visible = dk > .01 && ln === 's10'; dimHole.position.set(4.5, 7.6, .4); dimHole.scale.setScalar(dk * .7);
    holeRing.visible = dk > .01; holeRing.position.set(4 * (40 / 30) / 4 * 0 + (40 / 30) * 0, 6, .25); holeRing.position.set(0, 6, .25); holeRing.scale.setScalar(dk * (1 + .1 * Math.sin(t * 6)));
    dimWave.visible = dk2 > .01 && ln === 's10'; dimWave.position.set(-8, 7.6, -9); dimWave.scale.setScalar(dk2 * 1.0); dimWave.rotation.y = Math.PI / 2 * 0;
    bracket.visible = dk2 > .01 && ln === 's10'; bracket.position.set(-8, 5.6, -9); bracket.scale.setScalar(dk2); bracket.rotation.y = -Math.PI / 2; bracket.position.set(-8, 5.8, -8.2 - 6);
    dimWave.position.set(-2, 10.6, -18); dimWave.rotation.y = Math.PI / 2; bracket.position.set(-2, 9.4, -18); bracket.rotation.y = Math.PI / 2;
    photons.visible = ln === 's11';
    if (ln === 's11') { for (let i = 0; i < photN; i++) { const b = photBase[i]; const life = ((t - S('s11')) * .8 + b[2]) % 1; photPos.set([b[0], b[1], lerp(-22, 18, life)], i * 3); } photGeo.attributes.position.needsUpdate = true; }
    if (ln === 's10') setCam(V(ox + lerp(30, 26, eio(u)), lerp(10, 9, u), lerp(20, 17, eio(u))), V(ox - 1, 3, -9), 50);
    if (ln === 's11') setCam(V(ox + lerp(26, 14, eio(u)), lerp(9, 8, u), lerp(17, 26, eio(u))), V(ox - 1, 3, -6), 52);
    hemi.intensity = 1.5;
  }

  // ------------- whip / dive -------------
  let whip = 0, blur = 0, flash = 0;
  for (const c of CUTS) { const d = t - c.t, k = 1 - Math.abs(d) / .17; if (k <= 0) continue; if (c.k === 'whip') { const e = k * k; whip += (d < 0 ? 1 : -1) * c.d * e * .55; blur = Math.max(blur, e); } else { flash = Math.max(flash, k * k); blur = Math.max(blur, k * .4); } }
  const dir = cam.l.clone().sub(cam.p); dir.applyAxisAngle(V(0, 1, 0), whip); cam.l.copy(cam.p).add(dir);
  camera.position.copy(cam.p); camera.position.x += (fbm(t * .7, 3.1) - .5) * .35; camera.position.y += (fbm(t * .6, 7.7) - .5) * .25;
  dofPass.uniforms.focus.value = cam.p.distanceTo(cam.l) * (DOFK[sn] ?? 1); dofPass.uniforms.aperture.value = DOFA[sn] ?? .0008; grain.uniforms.seed.value = Math.floor(t * 60) % 997;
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
  scene.traverseVisible(o => { if (o !== scene && !o.isSprite && Math.min(Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z)) < .003) { o.visible = false; autoHidden.push(o); } });
}
// objects that must not write AO (sprites, particles, glowing transparent ribbons)
const noAO = []; scene.traverse(o => { if (o.isSprite || o.isPoints || (o.material && !Array.isArray(o.material) && o.material.transparent && (o.material.isMeshBasicMaterial || o.material.isShaderMaterial))) noAO.push(o); });
const _gtaoRender = gtao.render.bind(gtao);
gtao.render = (...a) => { const vis = noAO.map(o => o.visible); noAO.forEach(o => o.visible = false); const wv = [...cvWaves, ...intoSoup, ...magWaves, ...cuWaves, bigWave, refWave, fieldWave]; const wvis = wv.map(o => o.visible); wv.forEach(o => o.visible = false); _gtaoRender(...a); noAO.forEach((o, i) => o.visible = vis[i]); wv.forEach((o, i) => o.visible = wvis[i]); };
window.renderAt = t => { setState(t); hideCollapsed(); uiAt(t); composer.render(); };
window.DURATION = DUR;
await document.fonts.load('900 100px Inter');
window.renderAt(0);
window.READY = true;
