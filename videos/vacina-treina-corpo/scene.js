// Como a vacina treina o seu corpo — guia 'Bê' (linfócito B de quepe). Mundo microscópico bioluminescente próprio,
// padrão realista (IBL, GTAO, DOF, grão). Tudo é função pura do tempo t.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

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
camera.setViewOffset(W, H, 0, H * .11, W, H); // subject sits in the upper-middle, clear of the caption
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


// ---------- world light (microscopic: no sun, light comes from fluids and cells) ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vp;void main(){vp=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform vec3 top;uniform vec3 hor;varying vec3 vp;void main(){float h=clamp(vp.y*.5+.5,0.,1.);gl_FragColor=vec4(mix(hor,top,h),1.);}`
}));
scene.add(sky);
scene.fog = new THREE.FogExp2(new THREE.Color('#06222b'), .012);
const hemi = new THREE.HemisphereLight('#9fefff', '#10202a', 1.0); scene.add(hemi);
const key = new THREE.DirectionalLight('#dff8ff', 2.0); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 200 });
key.shadow.bias = -.0005; key.shadow.normalBias = .04; scene.add(key); scene.add(key.target);
const KEY_OFF = V(-30, 45, 40);
function aimKey(p) { key.position.copy(p).add(KEY_OFF); key.target.position.copy(p); key.target.updateMatrixWorld(); }
const rim = new THREE.DirectionalLight('#ff9a6a', 1.2); scene.add(rim); scene.add(rim.target);
const fill = new THREE.PointLight('#39e6ff', 0, 60, 1.5); scene.add(fill);
const alarm = new THREE.PointLight('#ff2a3a', 0, 90, 1.2); scene.add(alarm);

// ---------- builders ----------
const matCache = {};
const M = (c, o = {}) => { const k = c + JSON.stringify(o); return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({ color: c, roughness: .55, metalness: 0, ...o })); };
const PH = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .35, clearcoat: .7, clearcoatRoughness: .25, sheen: .6, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: .5, ...o });
function mk(geo, mat, x = 0, y = 0, z = 0, parent = scene, shadow = true) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? M(mat) : mat);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
}
const G = (parent = scene) => { const g = new THREE.Group(); parent.add(g); return g; };
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; }
function dynTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return { tex: tx, c, draw: (...a) => { draw(g, w, h, ...a); tx.needsUpdate = true; } }; }
const softDot = canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
// fresnel halo: the translucent "membrane glow" of cells under a microscope
function fresnelMat(col, k = 1.4, pw = 2.6) {
  return new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(col).multiplyScalar(k) }, pw: { value: pw }, op: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 n;varying vec3 v;void main(){vec4 p=vec4(position,1.);vec3 nn=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;nn=mat3(instanceMatrix)*nn;
#endif
vec4 mv=modelViewMatrix*p;n=normalize(normalMatrix*nn);v=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 c;uniform float pw;uniform float op;varying vec3 n;varying vec3 v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),pw);gl_FragColor=vec4(c*f*op,1.);}` });
}
// 3D value noise for organic shapes
function h3(i, j, k) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function n3(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k; const s = a => a * a * (3 - 2 * a), u = s(fx), v = s(fy), w = s(fz);
  const L2 = (a, b, q) => a + (b - a) * q; return L2(L2(L2(h3(i, j, k), h3(i + 1, j, k), u), L2(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), L2(L2(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L2(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w); }
function fbm3(x, y, z) { return .55 * n3(x, y, z) + .3 * n3(x * 2.1, y * 2.1, z * 2.1) + .15 * n3(x * 4.3, y * 4.3, z * 4.3); }
function fixSeams(g) { // average normals of coincident vertices (sphere seam/poles) so displaced spheres stay smooth
  const p = g.attributes.position, nn = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) { const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; (map.get(key) || map.set(key, []).get(key)).push(i); }
  for (const ids of map.values()) { if (ids.length < 2) continue; const a = V(0, 0, 0); ids.forEach(i => a.add(V(nn.getX(i), nn.getY(i), nn.getZ(i)))); a.normalize(); ids.forEach(i => nn.setXYZ(i, a.x, a.y, a.z)); }
}
function blobGeo(r, amp = .12, freq = 1.6, seed = 0, ws = 64, hs = 44) {
  const g = new THREE.SphereGeometry(r, ws, hs), p = g.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const d = 1 + amp * (fbm3(v.x * freq + seed, v.y * freq + seed * .7, v.z * freq) - .5) * 2; p.setXYZ(i, v.x * r * d, v.y * r * d, v.z * r * d); }
  g.computeVertexNormals(); fixSeams(g); return g;
}
function fib(n, k) { const y = 1 - (k + .5) / n * 2, r = Math.sqrt(1 - y * y), a = k * 2.39996323; return V(Math.cos(a) * r, y, Math.sin(a) * r); }
function orient(obj, dir) { obj.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()); }
function bokeh(parent, cols, spread, c, sizes, seed) {
  const r = rng(seed), out = [];
  for (const [cnt, size, op] of sizes) {
    const pos = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { pos.set([c.x + (r() - .5) * spread[0], c.y + (r() - .5) * spread[1], c.z + (r() - .5) * spread[2]], i * 3); const cc = new THREE.Color(cols[Math.floor(r() * cols.length)]); col.set([cc.r, cc.g, cc.b], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: softDot, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, sizeAttenuation: true })); p.frustumCulled = false; parent.add(p); out.push(p);
  }
  return out;
}
function sprite(tex, parent, s = 1) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); sp.scale.setScalar(s); parent.add(sp); return sp; }

// ===================================================================================== palette / sets
const TEAL = '#06222b', CYAN = '#39e6ff', AMBER = '#ffb84d', CORAL = '#ff5470', VIOLET = '#b48cff', PEARL = '#f2f6ff', TGREEN = '#5dffb0', SKIN = '#d9967a';
const sets = {};
function set(name, x) { const g = G(); g.position.set(x, 0, 0); g.visible = false; sets[name] = g; return g; }
const O = n => sets[n].position;

// ---------- VIRUS (corona-like: bumpy core + club spikes) ----------
const spikeStalk = new THREE.CylinderGeometry(.09, .14, 1, 8), spikeHead = new THREE.SphereGeometry(.26, 14, 10);
function makeVirus(parent, { r = 1.6, col = CORAL, n = 34, seed = 1 } = {}) {
  const root = G(parent), core = G(root);
  const mat = PH(col, { roughness: .45, emissive: new THREE.Color(col).multiplyScalar(.12) });
  const sMat = PH(new THREE.Color(col).offsetHSL(.02, 0, .08), { roughness: .4, emissive: new THREE.Color(col).multiplyScalar(.2) });
  mk(blobGeo(r, .1, 2.2, seed, 48, 32), mat, 0, 0, 0, core);
  const halo = mk(new THREE.SphereGeometry(r * 1.06, 32, 20), fresnelMat(col, 1.1, 2.2), 0, 0, 0, core, false);
  const spikes = [];
  for (let k = 0; k < n; k++) {
    const d = fib(n, k), s = G(core); orient(s, d); s.position.copy(d.clone().multiplyScalar(r * .92));
    const st = mk(spikeStalk, sMat, 0, .38, 0, s); st.scale.y = .76; mk(spikeHead, sMat, 0, .8, 0, s);
    s.userData = { d, ph: h3(k, seed, 7) }; spikes.push(s);
  }
  root.visible = false; return { root, core, mat, sMat, spikes, halo, r };
}
// ---------- CELL (translucent membrane + nucleus + villi) ----------
function makeCell(parent, { r = 3, col = '#8fe9ff', nuc = '#2a6f9a', villi = 0, seed = 3, op = .55, halo = CYAN } = {}) {
  const root = G(parent), body = G(root);
  const mem = PH(col, { transparent: true, opacity: op, roughness: .25, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide, emissive: new THREE.Color(col).multiplyScalar(.08) });
  const m = mk(blobGeo(r, .08, 1.2, seed), mem, 0, 0, 0, body, false);
  const nucM = mk(blobGeo(r * .42, .14, 2, seed + 4, 40, 28), PH(nuc, { roughness: .5, emissive: new THREE.Color(nuc).multiplyScalar(.25) }), r * .12, r * .05, -r * .1, body, false);
  const h = mk(new THREE.SphereGeometry(r * 1.03, 40, 28), fresnelMat(halo, 1.2, 2.4), 0, 0, 0, body, false);
  if (villi) {
    const vg = new THREE.CapsuleGeometry(r * .035, r * .16, 3, 6), im = new THREE.InstancedMesh(vg, PH(col, { roughness: .3 }), villi), q = new THREE.Object3D();
    for (let k = 0; k < villi; k++) { const d = fib(villi, k); q.position.copy(d.clone().multiplyScalar(r * 1.0)); q.quaternion.setFromUnitVectors(V(0, 1, 0), d); q.updateMatrix(); im.setMatrixAt(k, q.matrix); }
    body.add(im);
  }
  root.visible = true; return { root, body, mem, nuc: nucM, halo: h };
}
// ---------- ANTIBODY (Y) ----------
const abArm = new THREE.CapsuleGeometry(.13, .7, 4, 8);
const abMat = PH(AMBER, { roughness: .3, emissive: new THREE.Color(AMBER).multiplyScalar(.35) });
function makeAb(parent) {
  const g = G(parent); const st = mk(abArm, abMat, 0, -.45, 0, g, false);
  for (const k of [-1, 1]) { const a = mk(abArm, abMat, k * .33, .38, 0, g, false); a.rotation.z = -k * .62; }
  g.visible = false; return g;
}
// ---------- BÊ (guide: B lymphocyte with a trainer cap) ----------
function makeBe(parent = scene) {
  const root = G(parent), body = G(root);
  const mat = PH(PEARL, { roughness: .3, sheen: 1, sheenColor: new THREE.Color('#bff4ff'), emissive: new THREE.Color('#5fb8d8').multiplyScalar(.12) });
  mk(blobGeo(2, .05, 1.4, 9), mat, 0, 0, 0, body);
  const halo = mk(new THREE.SphereGeometry(2.08, 40, 28), fresnelMat(CYAN, .9, 2.6), 0, 0, 0, body, false);
  const vg = new THREE.CapsuleGeometry(.07, .3, 3, 6), im = new THREE.InstancedMesh(vg, mat, 120), q = new THREE.Object3D(); let c = 0;
  for (let k = 0; k < 180 && c < 120; k++) { const d = fib(180, k); if (d.z > .55 && Math.abs(d.y) < .7) continue; q.position.copy(d.clone().multiplyScalar(2.0)); q.quaternion.setFromUnitVectors(V(0, 1, 0), d); q.updateMatrix(); im.setMatrixAt(c++, q.matrix); }
  im.count = c; body.add(im);
  const black = M('#0d1016', { roughness: .3 }), lids = [], pupils = [];
  for (const k of [-1, 1]) {
    const e = G(body); e.position.set(k * .62, .3, 1.72); e.rotation.y = k * .3;
    mk(new THREE.SphereGeometry(.42, 18, 14), M('#ffffff', { roughness: .2 }), 0, 0, 0, e, false);
    const pu = G(e); pu.position.z = .32; pupils.push(pu); mk(new THREE.SphereGeometry(.22, 14, 10), black, 0, 0, 0, pu, false); mk(new THREE.SphereGeometry(.06, 6, 5), new THREE.MeshBasicMaterial({ color: '#fff' }), .07, .08, .19, pu, false);
    const lid = G(e); mk(new THREE.SphereGeometry(.44, 18, 8, 0, TAU, 0, Math.PI / 2), mat, 0, 0, 0, lid, false); lids.push(lid);
  }
  const mouths = { smile: mk(new THREE.TorusGeometry(.3, .07, 6, 16, Math.PI), black, 0, -.35, 1.8, body, false), o: mk(new THREE.TorusGeometry(.17, .07, 6, 14), black, 0, -.45, 1.78, body, false) };
  mouths.smile.rotation.z = Math.PI;
  // trainer cap (quepe) with an amber star
  const cap = G(body); cap.position.set(0, 1.55, .25); cap.rotation.x = -.25;
  const capM = PH('#1b2a4a', { roughness: .5 });
  mk(new THREE.CylinderGeometry(1.05, 1.2, .75, 28), capM, 0, .2, 0, cap); mk(new THREE.CylinderGeometry(1.08, 1.08, .12, 28, 1, false, -Math.PI * .45, Math.PI * .9), capM, 0, -.12, .45, cap).scale.set(1, 1, 1.25);
  const star = mk(new THREE.CylinderGeometry(.28, .28, .06, 5), glow(AMBER, 2.2), 0, .25, 1.02, cap, false); star.rotation.x = Math.PI / 2;
  const arms = [-1, 1].map(k => { const a = G(body); a.position.set(k * 1.75, -.2, .3); mk(new THREE.CapsuleGeometry(.22, .9, 4, 8), mat, 0, -.55, 0, a); return a; });
  root.visible = false; return { root, body, mat, halo, lids, pupils, mouths, cap, arms };
}
function applyBe(b, st, t) {
  b.root.visible = !!st.vis; if (!st.vis) return;
  b.root.position.copy(st.pos); b.root.rotation.set(st.rx || 0, st.ry || 0, st.rz || 0); b.root.scale.setScalar(st.s ?? 1);
  const sq = st.sq ?? (1 + .04 * Math.sin(t * 3.2 + (st.ph || 0))); b.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  b.mat.color.set(st.col || PEARL); b.halo.material.uniforms.c.value.set(st.halo || CYAN).multiplyScalar(.9);
  const blink = Math.max(0, 1 - Math.abs(((t + (st.ph || 0) + .3) % 3.3) - .1) / .09);
  const lid = Math.max(st.mood === 'think' ? .45 : .1, blink); b.lids.forEach(l => l.rotation.x = lerp(-1.55, 1.5, lid));
  b.pupils.forEach(p => { p.position.x = st.px ?? 0; p.position.y = st.py ?? 0; });
  b.mouths.smile.visible = st.mood !== 'shout'; b.mouths.o.visible = st.mood === 'shout';
  b.cap.visible = st.cap !== false;
  b.arms[0].rotation.z = st.armL ?? -.25; b.arms[1].rotation.z = st.armR ?? .25; b.arms[1].rotation.x = st.armRx ?? 0;
}
const be = makeBe();

// ===================================================================================== ARM set (s1): skin macro + needle
const AR = set('arm', 0);
const skinTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#c98a70'; g.fillRect(0, 0, w, h); const r = rng(11);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${150 + r() * 70},${90 + r() * 40},${70 + r() * 30},${.08 + r() * .1})`; g.beginPath(); g.arc(r() * w, r() * h, 4 + r() * 22, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(110,60,45,.22)'; g.lineWidth = 1.4; for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, a = r() * Math.PI; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 60, y + Math.sin(a) * 60); g.stroke(); }
  for (let i = 0; i < 520; i++) { g.fillStyle = 'rgba(80,40,30,.35)'; g.beginPath(); g.arc(r() * w, r() * h, 1.2 + r() * 2.2, 0, TAU); g.fill(); }
});
skinTex.wrapS = skinTex.wrapT = THREE.RepeatWrapping; skinTex.repeat.set(3, 3);
const skinBump = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); const r = rng(12); g.strokeStyle = 'rgba(40,40,40,.5)'; g.lineWidth = 1.5; for (let i = 0; i < 380; i++) { const x = r() * w, y = r() * h, a = r() * Math.PI; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40); g.stroke(); } for (let i = 0; i < 300; i++) { g.fillStyle = '#303030'; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 2, 0, TAU); g.fill(); } });
skinBump.wrapS = skinBump.wrapT = THREE.RepeatWrapping; skinBump.repeat.set(3, 3);
const skinGeo = new THREE.PlaneGeometry(60, 60, 160, 160); skinGeo.rotateX(-Math.PI / 2);
{ const p = skinGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, -Math.pow(x / 22, 2) * 6 + (fbm3(x * .15, 0, z * .15) - .5) * .5); } skinGeo.computeVertexNormals(); }
const skinMat = new THREE.MeshPhysicalMaterial({ map: skinTex, bumpMap: skinBump, bumpScale: 1.4, roughness: .55, sheen: .8, sheenColor: new THREE.Color('#ffd0b8'), sheenRoughness: .4, clearcoat: .25, clearcoatRoughness: .6, emissive: new THREE.Color('#ff3020'), emissiveIntensity: 0 });
mk(skinGeo, skinMat, 0, 0, 0, AR);
const hairs = G(AR); { const r = rng(5), hg = new THREE.CylinderGeometry(.006, .012, 1, 4); for (let i = 0; i < 26; i++) { const x = (r() - .5) * 24, z = (r() - .5) * 20 - 2; if (Math.hypot(x, z) < 2) continue; const hm = mk(hg, M('#6a4a34', { roughness: .4 }), x, -Math.pow(x / 22, 2) * 6 + .4, z, hairs, false); hm.scale.y = .8 + r() * 1.4; hm.rotation.set(1.1 + r() * .3, r() * TAU, .3); } }
const needle = G(AR); needle.rotation.z = -.55; needle.rotation.x = .15;
const steel = new THREE.MeshPhysicalMaterial({ color: '#e8edf2', metalness: 1, roughness: .16, clearcoat: .4 });
mk(new THREE.CylinderGeometry(.16, .16, 14, 24), steel, 0, 7.3, 0, needle);
const tip = mk(new THREE.ConeGeometry(.16, .6, 24), steel, 0, 0, 0, needle); tip.rotation.x = Math.PI;
mk(new THREE.CylinderGeometry(.9, .9, 2.4, 32), PH('#e9f6ff', { transparent: true, opacity: .35, roughness: .1, clearcoat: 1 }), 0, 15.4, 0, needle, false);
const drop = mk(new THREE.SphereGeometry(.32, 20, 14), PH(CYAN, { transparent: true, opacity: .85, roughness: .05, clearcoat: 1, emissive: new THREE.Color(CYAN).multiplyScalar(.5) }), 0, 0, 0, AR, false);
const puncture = mk(new THREE.CircleGeometry(.5, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(CYAN).multiplyScalar(2), transparent: true, opacity: 0, toneMapped: false, depthWrite: false }), 0, .06, 0, AR, false); puncture.rotation.x = -Math.PI / 2;
bokeh(AR, ['#ffd9b0', '#ffffff'], [50, 20, 30], V(0, 8, -6), [[60, .5, .5]], 21);

// ===================================================================================== MICRO set (s2, s3): fluid world, training dummy virus, RNA recipe into a cell
const MI = set('micro', 300);
const dummy = makeVirus(MI, { r: 2.2, col: CORAL, n: 40, seed: 2 });
const piece = G(MI); { const s = G(piece); const pm = PH('#ff8aa0', { emissive: new THREE.Color(CORAL).multiplyScalar(.4) }); mk(spikeStalk, pm, 0, .38, 0, s).scale.y = .76; mk(spikeHead, pm, 0, .8, 0, s); s.scale.setScalar(2.6); mk(new THREE.SphereGeometry(1.3, 24, 16), fresnelMat(CORAL, 1.4, 2), 0, 2.1, 0, piece, false); piece.visible = false; }
const target = mk(new THREE.TorusGeometry(3.6, .06, 8, 64), glow(AMBER, 1.8), 0, 0, 0, MI, false);
const target2 = mk(new THREE.TorusGeometry(2.9, .035, 8, 64), glow(AMBER, 1.4), 0, 0, 0, MI, false);
const crack = G(MI);
// host cell for the mRNA beat (s3), sits to the right
const host = makeCell(MI, { r: 4.6, col: '#9fdcff', nuc: '#3c4fa0', villi: 0, seed: 6, op: .4 });
host.root.position.set(16, 0, -2);
const hostSpikes = []; { const pm = PH('#ff8aa0', { emissive: new THREE.Color(CORAL).multiplyScalar(.3) }); for (let k = 0; k < 22; k++) { const d = fib(22, k); const s = G(host.body); orient(s, d); s.position.copy(d.clone().multiplyScalar(4.5)); mk(spikeStalk, pm, 0, .38, 0, s).scale.y = .76; mk(spikeHead, pm, 0, .8, 0, s); s.userData.d = d; hostSpikes.push(s); } }
const ribos = []; { const r = rng(8); for (let k = 0; k < 9; k++) { const p = V((r() - .5) * 5, (r() - .5) * 5, (r() - .5) * 3 + 1.5); if (p.length() < 2.4) p.setLength(2.6); ribos.push(mk(new THREE.SphereGeometry(.22, 12, 8), PH('#ffe3a0', { emissive: new THREE.Color(AMBER).multiplyScalar(.6) }), p.x, p.y, p.z, host.body, false)); } }
const rnaMesh = new THREE.Mesh(new THREE.BufferGeometry(), glow(CYAN, 2.2)); rnaMesh.frustumCulled = false; MI.add(rnaMesh);
const rnaBases = new THREE.InstancedMesh(new THREE.BoxGeometry(.06, .5, .06), glow('#ffffff', 1.6), 80); rnaBases.frustumCulled = false; MI.add(rnaBases);
function setRNA(t0, k) { // ribbon from the left drifting into the host cell cytoplasm (never the nucleus)
  const pts = []; const N = 70;
  for (let i = 0; i <= N; i++) { const u = i / N; const x = lerp(-8, 14.4, u * k + (1 - k) * 0) - (1 - k) * 18; pts.push(V(x + Math.sin(u * 7 + t0) * .3, Math.sin(u * 9 + t0 * 1.3) * .9 + 1.6, Math.cos(u * 6 + t0) * .8 + 1.2)); }
  rnaMesh.geometry.dispose(); const cv = new THREE.CatmullRomCurve3(pts); rnaMesh.geometry = new THREE.TubeGeometry(cv, 160, .09, 6, false);
  const q = new THREE.Object3D(); for (let i = 0; i < 80; i++) { const u = i / 80, p = cv.getPointAt(u), T = cv.getTangentAt(u); q.position.copy(p); q.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, 0, 1).cross(T).normalize().applyAxisAngle(T, u * 30)); q.updateMatrix(); rnaBases.setMatrixAt(i, q.matrix); }
  rnaBases.instanceMatrix.needsUpdate = true;
}
bokeh(MI, ['#39e6ff', '#7fffd4', '#ffffff', '#ff8aa0'], [90, 60, 60], V(4, 0, -10), [[220, .35, .55], [40, 1.6, .25]], 31);
const microFloat = bokeh(MI, ['#bdf6ff'], [40, 30, 20], V(4, 0, 6), [[90, .18, .8]], 32);

// ===================================================================================== VESSEL set (s4): dendritic cell carries the piece through a lymph vessel to the node
const VE = set('vessel', 600);
const vPath = new THREE.CatmullRomCurve3([V(-40, 0, 0), V(-20, 2, -4), V(0, -1, 2), V(20, 1.5, -2), V(40, 0, 1), V(58, 0, 0)]);
const wallTex = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#0d3a44'; g.fillRect(0, 0, w, h); const r = rng(41); for (let i = 0; i < 140; i++) { const x = r() * w, y = r() * h, rx = 30 + r() * 40, ry = 14 + r() * 16; const gr = g.createRadialGradient(x, y, 2, x, y, rx); gr.addColorStop(0, 'rgba(120,230,240,.55)'); gr.addColorStop(.7, 'rgba(40,130,150,.35)'); gr.addColorStop(1, 'rgba(10,50,60,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,170,120,.5)'; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); } });
wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping; wallTex.repeat.set(10, 2);
const tunnel = mk(new THREE.TubeGeometry(vPath, 200, 6, 40, false), new THREE.MeshPhysicalMaterial({ map: wallTex, emissiveMap: wallTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .55, side: THREE.BackSide, roughness: .4, clearcoat: .6, transparent: false }), 0, 0, 0, VE, false);
// lymph node at the end of the vessel: a giant glowing bean
const node = G(VE); node.position.set(62, 0, 0);
mk(blobGeo(9, .2, 1.1, 14), PH('#ff9e6a', { roughness: .4, emissive: new THREE.Color('#ff7a3a').multiplyScalar(.35) }), 0, 0, 0, node).scale.set(1, 1.5, 1.2);
mk(new THREE.SphereGeometry(9.4, 40, 28), fresnelMat(AMBER, 1.6, 2), 0, 0, 0, node, false).scale.set(1, 1.5, 1.2);
// dendritic cell: body + tapered branching arms
function taperTube(curve, r0, seg = 40, rad = 8) {
  const g = new THREE.TubeGeometry(curve, seg, r0, rad, false), p = g.attributes.position;
  for (let i = 0; i <= seg; i++) { const u = i / seg, c = curve.getPointAt(u), f = lerp(1, .12, Math.pow(u, .8)); for (let j = 0; j <= rad; j++) { const id = i * (rad + 1) + j; const v = V(p.getX(id), p.getY(id), p.getZ(id)).sub(c).multiplyScalar(f).add(c); p.setXYZ(id, v.x, v.y, v.z); } }
  g.computeVertexNormals(); return g;
}
function makeDendritic(parent) {
  const root = G(parent), body = G(root), mat = PH('#ffe1c8', { roughness: .35, sheen: 1, sheenColor: new THREE.Color('#ffc890'), emissive: new THREE.Color('#ff9a5a').multiplyScalar(.12) });
  mk(blobGeo(2.2, .15, 1.6, 21), mat, 0, 0, 0, body);
  mk(new THREE.SphereGeometry(2.3, 32, 22), fresnelMat('#ffb070', 1.0, 2.4), 0, 0, 0, body, false);
  const r = rng(22), arms = [];
  for (let k = 0; k < 9; k++) { const d = fib(9, k), side = V(0, 1, 0).cross(d).normalize(); if (side.lengthSq() < .01) side.set(1, 0, 0);
    const pts = [d.clone().multiplyScalar(1.6)]; for (let s = 1; s <= 4; s++) pts.push(d.clone().multiplyScalar(1.6 + s * 1.5).add(side.clone().multiplyScalar(Math.sin(s * 1.3 + k) * .9)).add(V(0, (r() - .5) * .8, 0)));
    const arm = mk(taperTube(new THREE.CatmullRomCurve3(pts), .55), mat, 0, 0, 0, body); arm.userData = { ph: r() * TAU }; arms.push(arm); }
  return { root, body, arms, mat };
}
const dend = makeDendritic(VE); dend.root.scale.setScalar(.7);
const carried = G(dend.root); { const pm = PH('#ff8aa0', { emissive: new THREE.Color(CORAL).multiplyScalar(.5) }); const s = G(carried); mk(spikeStalk, pm, 0, .38, 0, s).scale.y = .76; mk(spikeHead, pm, 0, .8, 0, s); s.scale.setScalar(1.4); carried.position.set(0, 2.6, 1.2); }
const lymphFlow = bokeh(VE, ['#bdf6ff', '#7fd9ff', '#ffffff'], [100, 9, 9], V(10, 0, 0), [[260, .22, .7], [40, .7, .3]], 51);
const vesselCells = []; { const r = rng(52); for (let k = 0; k < 7; k++) { const u = .1 + k * .12, p = vPath.getPointAt(u); const c = makeCell(VE, { r: 1.2 + r() * .6, col: k % 2 ? '#c8f4ff' : '#ffd9c8', nuc: '#3a6f9a', seed: 60 + k, op: .5 }); c.root.position.copy(p).add(V(0, (r() - .5) * 6, (r() - .5) * 6)); vesselCells.push(c); } }

// ===================================================================================== NODE set (s5, s6, s7): inside the lymph node (the "quartel")
const NO = set('node', 900);
const reticTex = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#061a22'; g.fillRect(0, 0, w, h); const r = rng(61), pts = []; for (let i = 0; i < 160; i++) pts.push([r() * w, r() * h]);
  g.lineCap = 'round'; for (const [x, y] of pts) { const nb = pts.map(p => [p, Math.hypot(p[0] - x, p[1] - y)]).sort((a, b) => a[1] - b[1]).slice(1, 4); for (const [p] of nb) { g.strokeStyle = 'rgba(90,220,230,.35)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(p[0], p[1]); g.stroke(); g.strokeStyle = 'rgba(200,255,255,.5)'; g.lineWidth = 1.5; g.stroke(); } g.fillStyle = 'rgba(255,190,120,.7)'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); } });
reticTex.wrapS = reticTex.wrapT = THREE.RepeatWrapping; reticTex.repeat.set(4, 2);
mk(new THREE.SphereGeometry(70, 64, 40), new THREE.MeshStandardMaterial({ map: reticTex, emissiveMap: reticTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .7, side: THREE.BackSide, roughness: .8 }), 0, 0, 0, NO, false);
// background crowd of lymphocytes (instanced, gently bobbing via group rotation)
const crowdG = G(NO); { const r = rng(62), n = 70, im = new THREE.InstancedMesh(blobGeo(1, .06, 1.5, 3, 32, 22), PH('#e8f4ff', { roughness: .35, emissive: new THREE.Color('#4fb0d0').multiplyScalar(.15) }), n), q = new THREE.Object3D();
  for (let k = 0; k < n; k++) { const a = r() * TAU, d = 16 + r() * 30; q.position.set(Math.cos(a) * d, (r() - .5) * 26, Math.sin(a) * d - 10); q.scale.setScalar(1.2 + r() * 1.4); q.updateMatrix(); im.setMatrixAt(k, q.matrix); } crowdG.add(im); }
bokeh(NO, ['#39e6ff', '#ffb84d', '#ffffff'], [110, 70, 90], V(0, 0, -10), [[260, .45, .5], [50, 2.2, .2]], 63);
// hologram of the enemy shape above Bê
const holo = G(NO); holo.position.set(0, 7.5, 0);
const holoMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(CYAN).multiplyScalar(1.8), wireframe: true, transparent: true, opacity: .8, toneMapped: false, depthWrite: false });
{ const s = G(holo); mk(new THREE.CylinderGeometry(.35, .55, 3, 10, 4), holoMat, 0, 0, 0, s, false); mk(new THREE.IcosahedronGeometry(1.1, 1), holoMat, 0, 2.1, 0, s, false); }
const scanRing = mk(new THREE.TorusGeometry(2, .04, 6, 48), glow(CYAN, 2), 0, 0, 0, holo, false); scanRing.rotation.x = Math.PI / 2;
const beam = mk(new THREE.CylinderGeometry(.6, 2.2, 4.5, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(CYAN).multiplyScalar(.6), transparent: true, opacity: .25, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 0, -2.6, 0, holo, false);
// the vaccine piece docked at the right, antibodies fly to it
const nodeVirus = makeVirus(NO, { r: 1.7, col: '#d8a0aa', n: 26, seed: 5 }); nodeVirus.root.position.set(9, 1.5, -2);
const abs5 = Array.from({ length: 14 }, () => makeAb(NO));
// s6: T cells hunting an infected cell (area at local x=60)
const infected = makeCell(NO, { r: 3.2, col: '#ffc4c4', nuc: '#7a2a3a', seed: 70, op: .55, halo: CORAL }); infected.root.position.set(60, 0, 0);
const infSpikes = []; { const pm = PH(CORAL, { emissive: new THREE.Color(CORAL).multiplyScalar(.3) }); for (let k = 0; k < 18; k++) { const d = fib(18, k); const s = G(infected.body); orient(s, d); s.position.copy(d.clone().multiplyScalar(3.15)); mk(spikeStalk, pm, 0, .38, 0, s).scale.y = .76; mk(spikeHead, pm, 0, .8, 0, s); infSpikes.push(s); } }
const tcells = Array.from({ length: 5 }, (_, k) => { const c = makeCell(NO, { r: 1.7, col: '#b8ffd8', nuc: '#1f7a50', villi: 60, seed: 80 + k, op: .75, halo: TGREEN }); return c; });
const frags = []; { const r = rng(71); for (let k = 0; k < 26; k++) { const m = mk(blobGeo(.5 + r() * .5, .3, 2, k, 16, 12), PH('#ffb0b0', { transparent: true, opacity: 1, emissive: new THREE.Color(CORAL).multiplyScalar(.3) }), 60, 0, 0, NO, false); m.userData = { d: fib(26, k), sp: 2 + r() * 3 }; frags.push(m); } }
const perfs = tcells.map(() => { const m = mk(new THREE.SphereGeometry(.4, 12, 8), glow(TGREEN, 2.5), 0, 0, 0, NO, false); return m; });
// s7: clonal expansion (Bê multiplies) + day counter
const clones = Array.from({ length: 15 }, () => { const c = makeCell(NO, { r: 1.4, col: '#eef6ff', nuc: '#4a7fb0', villi: 50, seed: 90, op: .8, halo: CYAN }); return c; });
const calD = dynTex(512, 512, (g, w, h, day) => { g.clearRect(0, 0, w, h); g.fillStyle = '#10161f'; g.beginPath(); g.roundRect(26, 46, 460, 440, 40); g.fill(); g.fillStyle = '#ff5470'; g.beginPath(); g.roundRect(26, 46, 460, 120, [40, 40, 0, 0]); g.fill(); g.fillStyle = '#fff'; g.font = '900 70px Inter'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DIA', 256, 108); g.font = '900 230px Inter'; g.fillText(String(day), 256, 330); g.fillStyle = '#ffffff22'; for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(140 + i * 232, 46, 22, 0, TAU); g.fill(); } });
const calEl = calD.c; calEl.style.cssText = 'position:absolute;left:640px;top:250px;width:330px;height:330px;display:none;filter:drop-shadow(0 18px 30px rgba(0,0,0,.5))'; document.getElementById('ui').appendChild(calEl);
const warm = new THREE.PointLight('#ff6a2a', 0, 60, 1.4); NO.add(warm);

// ===================================================================================== MEMORY set (s8, s9): memory cells on watch, then the real virus shows up
const ME = set('memory', 1200);
const memTex = canvasTex(1024, 1024, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a0f3a'); gr.addColorStop(1, '#0a0820'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const r = rng(81); for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, s = 20 + r() * 80; const rg = g.createRadialGradient(x, y, 0, x, y, s); rg.addColorStop(0, 'rgba(180,140,255,.35)'); rg.addColorStop(1, 'rgba(180,140,255,0)'); g.fillStyle = rg; g.fillRect(x - s, y - s, 2 * s, 2 * s); } });
mk(new THREE.SphereGeometry(80, 48, 32), new THREE.MeshBasicMaterial({ map: memTex, side: THREE.BackSide, fog: false }), 0, 0, 0, ME, false);
const wantedTex = canvasTex(400, 520, (g, w, h) => { g.fillStyle = '#f1e3c4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6b4a2a'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = '#3a2412'; g.font = '900 64px Inter'; g.textAlign = 'center'; g.fillText('PROCURADO', w / 2, 96);
  g.save(); g.translate(w / 2, 280); g.fillStyle = '#c83a4a'; for (let k = 0; k < 16; k++) { g.save(); g.rotate(k / 16 * TAU); g.fillRect(-5, -118, 10, 40); g.beginPath(); g.arc(0, -122, 14, 0, TAU); g.fill(); g.restore(); } g.beginPath(); g.arc(0, 0, 82, 0, TAU); g.fill(); g.fillStyle = '#f1e3c4'; g.beginPath(); g.arc(-28, -14, 12, 0, TAU); g.arc(28, -14, 12, 0, TAU); g.fill(); g.fillRect(-30, 26, 60, 10); g.restore();
  g.fillStyle = '#3a2412'; g.font = '800 40px Inter'; g.fillText('VÍRUS', w / 2, 470); });
const mems = Array.from({ length: 9 }, (_, k) => { const c = makeCell(ME, { r: 1.9, col: '#d9c8ff', nuc: '#5a3aa0', villi: 70, seed: 100 + k, op: .8, halo: VIOLET }); const card = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.2), new THREE.MeshBasicMaterial({ map: wantedTex, transparent: true, opacity: .92, side: THREE.DoubleSide, toneMapped: false })); card.position.set(0, 3.2, 0); c.root.add(card); c.card = card; return c; });
bokeh(ME, ['#b48cff', '#ffffff', '#7f9bff'], [100, 60, 80], V(0, 0, -10), [[240, .4, .55], [40, 2, .2]], 82);
const realV = Array.from({ length: 7 }, (_, k) => makeVirus(ME, { r: 1.5, col: '#ff3a50', n: 30, seed: 20 + k }));
const abs9 = Array.from({ length: 56 }, () => makeAb(ME));

// ===================================================================================== CROWD set (s10, s11): people, the virus can't hop between vaccinated ones
const CR = set('crowd', 1500);
const floorTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#0a1a22'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(57,230,255,.12)'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } });
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(60, 60);
mk(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .7, metalness: .2 }), 0, 0, 0, CR);
const PPL = []; { const r = rng(91); for (let i = -7; i <= 7; i++) for (let j = -9; j <= 5; j++) { const x = i * 3.2 + (r() - .5) * 1.4, z = j * 3.2 + (r() - .5) * 1.4; PPL.push({ x, z, vac: r() > .14 || (i === 0 && j === 0) ? true : false, h: .9 + r() * .25 }); } PPL.find(p => Math.abs(p.x) < 2 && Math.abs(p.z) < 2).vac = false; }
const pplBody = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.45, 1.1, 4, 10), PH('#dfe9f2', { roughness: .5 }), PPL.length), pplHead = new THREE.InstancedMesh(new THREE.SphereGeometry(.42, 16, 12), PH('#f2d6c2', { roughness: .5 }), PPL.length);
{ const q = new THREE.Object3D(); PPL.forEach((p, k) => { q.position.set(p.x, 1.0 * p.h, p.z); q.scale.setScalar(p.h); q.updateMatrix(); pplBody.setMatrixAt(k, q.matrix); q.position.y = 2.15 * p.h; q.updateMatrix(); pplHead.setMatrixAt(k, q.matrix); pplBody.setColorAt(k, new THREE.Color(p.vac ? '#cfe6f5' : '#f5c6c6')); }); CR.add(pplBody); CR.add(pplHead); }
const shields = new THREE.InstancedMesh(new THREE.SphereGeometry(1.45, 24, 16, 0, TAU, 0, Math.PI / 2), fresnelMat(CYAN, .9, 2.0), PPL.length); shields.frustumCulled = false; CR.add(shields);
const SH_IDX = PPL.map((p, k) => p.vac ? k : -1).filter(k => k >= 0);
const hops = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), glow(CORAL, 2.4)); m.frustumCulled = false; CR.add(m); return m; });
const sparks = bokeh(CR, ['#ff5470', '#ffb0a0'], [1, 1, 1], V(0, 0, 0), [[60, .5, .9]], 92)[0];
const sparkBase = Array.from({ length: 60 }, (_, i) => fib(60, i));
// far field of lights for the 154 million beat
const lifeField = (() => { const n = 9000, r = rng(93), pos = new Float32Array(n * 3), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 420; pos.set([Math.cos(a) * d, .6 + r() * .4, Math.sin(a) * d], i * 3); const c = new THREE.Color(r() > .5 ? '#9ff3ff' : '#ffd38a'); col.set([c.r, c.g, c.b], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setDrawRange(0, 0);
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, map: softDot, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true })); p.frustumCulled = false; CR.add(p); return p; })();
const heart = mk(new THREE.SphereGeometry(1, 24, 16), glow(CORAL, 3), 0, 6, 0, CR, false); heart.visible = false;

// ===================================================================================== timeline
const ORDER = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11'];
const SHOT = { s1: 'arm', s2: 'micro', s3: 'micro', s4: 'vessel', s5: 'node', s6: 'node', s7: 'node', s8: 'memory', s9: 'memory', s10: 'crowd', s11: 'crowd' };
function lineOf(t) { let cur = 's1'; for (const id of ORDER) if (t >= S(id) - (id === 's1' ? 99 : .15)) cur = id; return cur; }
const CUTS = [{ t: S('s2') - .15, k: 'dive' }, { t: S('s3') - .15, k: 'whip', d: 1 }, { t: S('s4') - .15, k: 'whip', d: -1 }, { t: S('s5') - .15, k: 'dive' }, { t: S('s6') - .15, k: 'whip', d: 1 }, { t: S('s7') - .15, k: 'whip', d: -1 }, { t: S('s8') - .15, k: 'dive' }, { t: S('s10') - .15, k: 'whip', d: 1 }];
const DOFA = { arm: .0016, micro: .0022, vessel: .0012, node: .0018, memory: .0018, crowd: .0006 };
const SKY = { arm: ['#2a1a18', '#0e0a0a'], micro: ['#0b3a48', '#041419'], vessel: ['#0b3a48', '#041419'], node: ['#0a2a34', '#03101a'], memory: ['#1a0f3a', '#0a0820'], crowd: ['#0a1a28', '#02060a'] };
const FOG = { arm: ['#1a0f0c', .006], micro: ['#06303c', .022], vessel: ['#06303c', .02], node: ['#061e28', .016], memory: ['#120a2a', .014], crowd: ['#04101a', .006] };

// labels / captions
const labs = [];
function label(text, posFn, t0, t1, opts = {}) { const el = document.createElement('div'); el.className = 'lab' + (opts.big ? ' big' : ''); el.textContent = text; document.getElementById('labs').appendChild(el); labs.push({ el, posFn: typeof posFn === 'function' ? posFn : () => posFn, t0, t1, rot: opts.rot ?? -4 }); }
const wp = (setName, x, y, z) => () => V(O(setName).x + x, y, z);
label('VACINA', wp('arm', 0, 4.2, 0), Wd('s1', 'picadinha'), S('s2') - .2, { big: true, rot: -5 });
label('BONECO DE TREINO', wp('micro', 0, 5.2, 0), Wd('s2', 'boneco') - .05, S('s3') - .2, { rot: -4 });
label('ENFRAQUECIDO', wp('micro', 0, -4.6, 0), Wd('s2', 'enfraquecido') - .05, S('s3') - .2, { rot: 4 });
label('RNA', wp('micro', 6, 4.6, 1.2), Wd('s3', 'rna') - .05, S('s4') - .2, { big: true, rot: -5 });
label('NÚCLEO (O RNA NÃO ENTRA)', wp('micro', 16.5, -3.4, 2), Wd('s3', 'células') - .05, S('s4') - .2, { rot: 3 });
label('SENTINELA', () => dend.root.getWorldPosition(V(0, 0, 0)).add(V(0, 4.2, 0)), Wd('s4', 'sentinelas') - .05, Wd('s4', 'linfonodo') - .1, { rot: -4 });
label('LINFONODO', () => node.getWorldPosition(V(0, 0, 0)).add(V(0, 15, 0)), Wd('s4', 'linfonodo') - .05, S('s5') - .2, { big: true });
label('LINFÓCITO B', wp('node', 0, -3.6, 0), S('s5') + .2, Wd('s5', 'anticorpos') - .1, { rot: 4 });
label('ANTICORPOS', wp('node', 5, 5, 0), Wd('s5', 'anticorpos') - .05, S('s6') - .2, { big: true, rot: -4 });
label('LINFÓCITOS T', wp('node', 60, 6.4, 0), S('s6') + .1, S('s7') - .2, { big: true });
label('SEMANAS', wp('node', 0, 9.6, 0), Wd('s7', 'semanas') - .05, Wd('s7', 'braço') - .1, { big: true });
label('SINAL DO TREINO', wp('node', 0, 8.6, 0), Wd('s7', 'quartel') - .05, S('s8') - .2, { rot: 4 });
label('MEMÓRIA', wp('memory', 0, 7.4, 0), Wd('s8', 'memória') - .05, S('s9') - .2, { big: true });
label('POR ANOS', wp('memory', 4, -3.5, 2), Wd('s8', 'anos') - .05, S('s9') - .2, { rot: -4 });
label('MUITO MAIS RÁPIDO', wp('memory', 0, 7.2, 0), Wd('s9', 'muito') - .05, S('s10') - .2, { rot: -3 });
label('VACINADOS', wp('crowd', -6, 6, 2), S('s10') + .3, S('s11') - .2, { rot: -4 });
label('BLOQUEADO', wp('crowd', 3.6, 5.2, 0), Wd('s10', 'passar') - .05, S('s11') - .2, { big: true, rot: 4 });
const capEl = document.getElementById('capw'), flashEl = document.getElementById('flash'), bigEl = document.getElementById('big'), subEl = document.getElementById('sub');
const allWords = NARR.lines.flatMap(l => l.words.map((w, i) => ({ ...w, end2: i < l.words.length - 1 ? l.words[i + 1].start : l.end + .12 })));
const cam = { p: V(0, 0, 10), l: V(), fov: 50 };
function setCam(p, l, fov = 50) { cam.p.copy(p); cam.l.copy(l); cam.fov = fov; }
const fmtN = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const show = (o, k) => { o.visible = k > .002; if (o.visible) o.scale.setScalar(k); };

// ===================================================================================== state
function setState(t) {
  calEl.style.display = 'none';
  const ln = lineOf(t), sn = SHOT[ln];
  for (const k in sets) sets[k].visible = k === sn;
  const sc = SKY[sn]; skyU.top.value.set(sc[0]); skyU.hor.value.set(sc[1]);
  scene.fog.color.set(FOG[sn][0]); scene.fog.density = FOG[sn][1];
  hemi.intensity = 1.0; hemi.color.set('#9fefff'); hemi.groundColor.set('#10202a'); key.intensity = 2.0; key.color.set('#dff8ff'); rim.intensity = 1.2; rim.color.set('#ff9a6a');
  fill.intensity = 0; alarm.intensity = 0; be.root.visible = false;
  const ox = O(sn).x;
  const nxt = ORDER[ORDER.indexOf(ln) + 1]; const u = P(t, S(ln), nxt ? S(nxt) : DUR);
  rim.position.set(ox + 30, 10, -40); rim.target.position.set(ox, 0, 0); rim.target.updateMatrixWorld();

  if (sn === 'arm') { // s1: needle comes down, presses, drop goes in, camera pushes into the puncture
    hemi.intensity = .8; hemi.color.set('#ffe2cc'); hemi.groundColor.set('#40201a'); key.intensity = 3.2; key.color.set('#fff0e0'); rim.intensity = 1.6; rim.color.set('#9fd8ff');
    const tIn = Wd('s1', 'braço'), tSec = Wd('s1', 'treinamento');
    const k = eio(P(t, 0, tIn + .2)); const depth = lerp(3.5, -.35, k) - .5 * eio(P(t, tIn + .2, tSec));
    const dir = V(Math.sin(.55), Math.cos(.55), 0); needle.position.copy(dir.clone().multiplyScalar(depth + .3)).add(V(0, 0, 0));
    needle.position.set(dir.x * (depth + .3), dir.y * (depth + .3) - .1, -.15 * (depth + .3));
    const press = eo(P(t, tIn - .1, tIn + .3)) * (1 - eio(P(t, tSec + .4, tSec + 1.2)));
    skinGeo.attributes.position.needsUpdate = false;
    const dk = P(t, tIn + .2, tSec + .2); drop.visible = dk > 0 && dk < 1; drop.position.set(0, lerp(.5, -1.2, eio(dk)), 0); drop.scale.setScalar(lerp(1, .3, dk));
    puncture.material.opacity = .9 * eo(P(t, tIn + .1, tIn + .6)) * (.75 + .25 * Math.sin(t * 9)); puncture.scale.setScalar(.6 + press * .3 + P(t, tSec, S('s2')) * 1.2); puncture.material.opacity *= .6;
    skinMat.emissiveIntensity = .0;
    fill.intensity = 10 * puncture.material.opacity; fill.position.set(ox, 1.2, 0); fill.color.set(CYAN);
    const push = eio(P(t, tSec - .2, S('s2') + .1));
    setCam(V(ox + lerp(7, 1.2, push), lerp(7.5, 2.2, push), lerp(10, 2.4, push)), V(ox + lerp(.6, 0, push), lerp(.6, 0, push), -1), lerp(42, 34, push));
  }

  if (sn === 'micro') {
    hemi.intensity = .7; key.intensity = 1.8; rim.intensity = 2.0; rim.color.set('#ff7a9a');
    microFloat[0].position.set(Math.sin(t * .3) * .6, (t * .25) % 3, 0); microFloat[0].rotation.y = t * .03;
    if (ln === 's2') {
      const t2 = S('s2'), tw = Wd('s2', 'enfraquecido'), tp = Wd('s2', 'pedaço');
      dummy.root.visible = true; dummy.root.position.set(0, 0, 0); dummy.root.rotation.set(.3, t * .35, .1);
      const bob = Math.sin(t * 1.6) * .25; dummy.root.position.y = bob;
      // piece: one spike pops out on "pedaço"
      const pk = pop(t, tp - .05, .5); show(piece, pk * .9); piece.position.set(4.2, 2.2 + bob, 1.5); piece.rotation.set(0, t * .8, -.5);
      // weakened: desaturate, dim, spikes droop, cracks
      const wk = eio(P(t, tw - .1, tw + .9));
      dummy.mat.color.set(CORAL).lerp(tmpC.set('#7d6f74'), wk); dummy.sMat.color.set('#ff8aa0').lerp(tmpC.set('#8a8086'), wk);
      dummy.mat.emissive.set(CORAL).multiplyScalar(.12 * (1 - wk)); dummy.halo.material.uniforms.op.value = 1 - wk * .7;
      dummy.spikes.forEach((s, i) => { const f = h3(i, 3, 1) < .4 ? wk : wk * .3; s.scale.setScalar(1 - f * .55); s.rotation.z = f * .5 * (h3(i, 1, 1) - .5); });
      // training target rings around the dummy (the "boneco de treino")
      const rk = pop(t, Wd('s2', 'boneco') - .1, .5); show(target, rk); show(target2, rk); target.position.set(0, bob, 0); target2.position.set(0, bob, 0); target.rotation.set(Math.PI / 2 + .3, 0, t * .5); target2.rotation.set(Math.PI / 2 - .2, .3, -t * .7);
      host.root.visible = false; rnaMesh.visible = false; rnaBases.visible = false;
      const a = -.35 + u * .5;
      setCam(V(ox + Math.sin(a) * 13, 1.5 + u * 1.2, Math.cos(a) * 13), V(ox + .8 * eio(P(t, tp, tp + .6)), .4, 0), 44);
    } else { // s3: the RNA recipe drifts into a cell, ribosomes print the spike on the surface
      const t3 = S('s3'), tc = Wd('s3', 'células'), tf = Wd('s3', 'fazerem');
      dummy.root.visible = false; piece.visible = false; target.visible = target2.visible = false;
      host.root.visible = true; host.root.rotation.y = t * .1; host.body.scale.setScalar(1 + .02 * Math.sin(t * 2));
      const rk = eio(P(t, t3 - .1, tc + .6)); rnaMesh.visible = rnaBases.visible = true; setRNA(t * 1.4, rk);
      ribos.forEach((r, i) => { r.scale.setScalar(1 + .5 * Math.max(0, Math.sin(t * 8 + i)) * P(t, tc, tc + .5)); });
      hostSpikes.forEach((s, i) => { const k2 = pop(t, tf + .15 + i * .09, .4); s.scale.setScalar(Math.max(k2, .001)); });
      setCam(V(ox + lerp(9.5, 12, eio(u)), lerp(3, 2, u), lerp(19, 17, u)), V(ox + lerp(13, 15, eio(u)), .8, -1), 46);
    }
  }

  if (sn === 'vessel') { // s4: ride along the lymph vessel with the dendritic cell, the node appears ahead, dive into it
    hemi.intensity = .8; key.intensity = 1.2; rim.intensity = .8;
    const t4 = S('s4'), tl = Wd('s4', 'linfonodo');
    const s = lerp(.12, .86, eio(P(t, t4 - .15, S('s5') - .1)));
    const p = vPath.getPointAt(s), T = vPath.getTangentAt(s);
    dend.root.position.copy(p).add(V(0, -.6, 0)); dend.root.rotation.set(t * .2, t * .35, 0);
    dend.arms.forEach((a, i) => { a.rotation.set(Math.sin(t * 2 + a.userData.ph) * .08, Math.cos(t * 1.7 + a.userData.ph) * .08, 0); });
    carried.position.set(0, 2.7, 1.2); carried.rotation.set(0, -t * .35, 0);
    lymphFlow.forEach((f, i) => { f.position.x = -((t * (6 + i * 3)) % 30); });
    vesselCells.forEach((c, i) => { c.root.rotation.y = t * .3 + i; });
    const camS = Math.max(0, s - .13), cp = vPath.getPointAt(camS);
    const dv = eio(P(t, tl + .4, S('s5'))), np = node.getWorldPosition(V(0, 0, 0));
    const look = p.clone().add(V(ox, 0, 0)).lerp(np, eio(P(t, tl - .3, tl + .5)));
    const cpos = cp.clone().add(V(ox, 1.6, 3.2)).lerp(np.clone().add(V(-30, 2, 4)), dv);
    fill.intensity = 40; fill.position.copy(p).add(V(ox, 3, 2)); fill.color.set('#ffd0a0');
    setCam(cpos, look, lerp(56, 40, dv));
  }

  if (sn === 'node') {
    hemi.intensity = .9; key.intensity = 2.0; rim.intensity = 1.4; rim.color.set(AMBER);
    crowdG.rotation.y = t * .02; crowdG.position.y = Math.sin(t * .4) * .5;
    holo.visible = false; nodeVirus.root.visible = false; abs5.forEach(a => a.visible = false); calEl.style.display = 'none'; warm.intensity = 0;
    infected.root.visible = false; tcells.forEach(c => c.root.visible = false); frags.forEach(f => f.visible = false); perfs.forEach(p => p.visible = false); clones.forEach(c => c.root.visible = false);
    if (ln === 's5') { // Bê studies the hologram, then fires antibodies that lock on the spikes
      const t5 = S('s5'), te = Wd('s5', 'estudam'), ta = Wd('s5', 'anticorpos'), tch = Wd('s5', 'chaves');
      const studying = t < ta;
      applyBe(be, { vis: true, pos: V(ox, Math.sin(t * 1.5) * .3, 0), ry: studying ? -.1 : .45, mood: studying ? 'think' : 'happy', py: studying ? .12 : 0, px: studying ? 0 : .12, armR: studying ? .25 : lerp(.25, 1.6, eo(P(t, ta - .2, ta + .2))), armL: -.25 }, t);
      const hk = pop(t, te - .3, .5) * (1 - eio(P(t, ta + .8, ta + 1.3))); show(holo, hk); holo.position.set(0, 6.4, 0); holo.rotation.y = t * 1.2; scanRing.position.y = Math.sin(t * 3) * 1.5;
      nodeVirus.root.visible = true; nodeVirus.root.rotation.set(.2, t * .4, 0); nodeVirus.root.position.set(9, 1.5 + Math.sin(t * 1.3) * .2, -2);
      abs5.forEach((a, i) => { const t0 = ta + i * .11, k2 = eio(P(t, t0, t0 + .7)); if (t < t0) { a.visible = false; return; } a.visible = true;
        const sp = nodeVirus.spikes[(i * 5) % nodeVirus.spikes.length], end = sp.localToWorld(V(0, 1.5, 0)).sub(O('node')); const st = V(1.8, .4, 0);
        const mid = st.clone().lerp(end, .5).add(V(0, 2.5, 1.5)); const p = st.clone().lerp(mid, k2).lerp(mid.clone().lerp(end, k2), k2); a.position.copy(p);
        const d = end.clone().sub(sp.localToWorld(V(0, .3, 0)).sub(O('node'))); if (k2 >= 1) orient(a, d.multiplyScalar(-1)); else a.rotation.set(t * 6 + i, t * 4, 0); a.scale.setScalar(.9 * (1 + .25 * pop(t, t0 + .7, .3) * (1 - P(t, t0 + 1, t0 + 1.3)))); });
      const a = .5 - u * .7;
      setCam(V(ox + 3 + Math.sin(a) * 18, 3 + u * 2, Math.cos(a) * 18), V(ox + lerp(1, 4.5, eio(P(t, ta - .3, ta + .5))), lerp(2.2, 1.0, eio(P(t, ta - .3, ta + .5))), -1), 50);
    }
    if (ln === 's6') { // T cells surround the infected cell and take it apart
      const t6 = S('s6'), tc = Wd('s6', 'caçar'), tin = Wd('s6', 'infectadas'); const C0 = V(60, 0, 0);
      const brk = eio(P(t, tin + .1, S('s7') - .1));
      infected.root.visible = brk < .98; infected.root.position.copy(C0); infected.body.scale.setScalar(1 - brk * .9); infected.body.rotation.y = t * .3; infected.mem.opacity = .55 * (1 - brk);
      tcells.forEach((c, i) => { const a0 = i / 5 * TAU + .4, k2 = eio(P(t, t6 - .15 + i * .1, tc + .2)); const R = lerp(16, 4.6, k2) + .3 * Math.sin(t * 5 + i); c.root.visible = true;
        c.root.position.set(60 + Math.cos(a0 + t * .3) * R, Math.sin(a0 * 1.7) * 2.2, Math.sin(a0 + t * .3) * R); c.body.scale.set(1 + .08 * Math.sin(t * 7 + i), 1 - .06 * Math.sin(t * 7 + i), 1); c.root.rotation.y = t + i;
        const pk = P(t, tc + .1 + i * .07, tin + .4); perfs[i].visible = pk > 0 && pk < 1 && brk < .5; perfs[i].position.copy(c.root.position).lerp(C0, eio(pk)); perfs[i].scale.setScalar(.6 + .4 * Math.sin(pk * Math.PI)); });
      frags.forEach((f, i) => { const k2 = P(t, tin + .15, tin + 1.6); f.visible = k2 > 0; if (!f.visible) return; const d = f.userData.d; f.position.copy(C0).add(d.clone().multiplyScalar(2 + k2 * f.userData.sp * 2.5)); f.scale.setScalar(Math.max(.001, 1 - k2 * .9)); f.rotation.set(t * 2 + i, t * 3, 0); f.material.opacity = 1 - k2; });
      setCam(V(ox + 60 + lerp(-14, 10, eio(u)), lerp(7, 4, u), lerp(25, 24, u)), V(ox + 60, 0, 0), 48);
    }
    if (ln === 's7') { // weeks of training: clones multiply, day counter flips; warm glow on "braço dolorido"
      const t7 = S('s7'), td = Wd('s7', 'braço'), tq = Wd('s7', 'quartel');
      const gen = cl((t - t7 - .1) / .8, 0, 4); // 0..4 doublings
      applyBe(be, { vis: true, pos: V(ox, 0, 0), ry: 0, mood: t > tq ? 'happy' : 'happy', armR: t > tq ? lerp(.25, 2.6, eo(P(t, tq, tq + .3))) : .25, armRx: 0, s: .85 }, t);
      clones.forEach((c, i) => { const g = Math.floor(Math.log2(i + 2)); const born = g - 1; const k2 = eo(cl(gen - born)); if (k2 <= 0) { c.root.visible = false; return; } c.root.visible = true;
        const a = i * 2.39996 + .3, R = 3.6 + Math.sqrt(i) * 2.6; const tp = V(Math.cos(a) * R, Math.sin(i * 1.3) * 3.2, Math.sin(a) * R * .7 - 2); c.root.position.copy(V(0, 0, 0).lerp(tp, k2)); c.root.scale.setScalar(Math.max(k2, .001)); c.body.rotation.y = t + i; });
      const day = Math.min(21, 1 + Math.floor(eo(P(t, t7, td - .1)) * 20)); calD.draw(day); const ck = pop(t, t7 + .05, .4) * (1 - ei(P(t, td, td + .25))); calEl.style.display = ck > .01 ? 'block' : 'none'; calEl.style.transform = `scale(${ck.toFixed(3)}) rotate(${(6 - 4 * Math.sin(day)).toFixed(2)}deg)`;
      warm.intensity = 220 * eo(P(t, td - .1, td + .5)) * (.8 + .2 * Math.sin(t * 6)); warm.position.set(0, 4, 6);
      hemi.color.set('#9fefff').lerp(tmpC.set('#ffb08a'), .6 * P(t, td, td + .5));
      setCam(V(ox + Math.sin(u * .6 - .3) * lerp(13, 24, eio(u)), lerp(3, 7, u), Math.cos(u * .6 - .3) * lerp(13, 24, eio(u))), V(ox, 1.5, -1), 50);
    }
  }

  if (sn === 'memory') {
    hemi.intensity = .9; hemi.color.set('#d8c8ff'); hemi.groundColor.set('#1a0f3a'); key.intensity = 1.8; key.color.set('#efe6ff'); rim.intensity = 1.6; rim.color.set(VIOLET);
    const t8 = S('s8'), t9 = S('s9');
    mems.forEach((c, i) => { const a = i / mems.length * TAU + t * .08; const R = 9 + (i % 3) * 2.5; c.root.position.set(Math.cos(a) * R, Math.sin(i * 1.9 + t * .5) * 2.4 + (i % 2 ? 2 : -2), Math.sin(a) * R * .6 - 6);
      c.body.rotation.y = t * .3 + i; c.card.lookAt(camera.position.clone().sub(O('memory'))); c.card.visible = true; c.card.scale.setScalar(pop(t, Wd('s8', 'cara') - .2 + i * .05, .4)); });
    realV.forEach(v => v.root.visible = false); abs9.forEach(a => a.visible = false);
    if (ln === 's8') {
      const k = pop(t, t8 + .1, .5);
      applyBe(be, { vis: true, pos: V(ox, Math.sin(t * 1.2) * .3, 0), ry: Math.sin(t * .6) * .2, mood: 'happy', col: '#e8dcff', halo: VIOLET, s: k }, t);
      const a = -.4 + u * .5; setCam(V(ox + Math.sin(a) * 16, 2 + u, Math.cos(a) * 16), V(ox, 1, -1), 48);
    } else { // s9: real viruses invade, alarm, antibody swarm neutralises them fast
      const tr = Wd('s9', 'reconhece'), tat = Wd('s9', 'ataca');
      alarm.intensity = 260 * Math.max(0, Math.sin((t - t9) * 9)) * (1 - P(t, tat + 1.2, tat + 2.2)); alarm.position.set(ox, 8, 6);
      applyBe(be, { vis: true, pos: V(ox - 1, Math.sin(t * 2) * .3, 1.5), ry: .3, mood: t < tr ? 'shout' : 'happy', col: '#e8dcff', halo: VIOLET, armR: t > tr ? lerp(.25, 1.8, eo(P(t, tr, tr + .25))) : .25 }, t);
      realV.forEach((v, i) => { v.root.visible = true; const a = i / 7 * TAU, st = V(Math.cos(a) * 30, 14 + Math.sin(a) * 8, -20), end = V(Math.cos(a) * 7, 3 + Math.sin(a * 2) * 3, Math.sin(a) * 3 - 3);
        const k2 = eio(P(t, t9 - .2 + i * .1, tr)); const hit = eio(P(t, tat + .1 + i * .08, tat + 1.4)); v.root.position.copy(st.lerp(end, k2)); v.root.rotation.set(t * .5, t * .7 + i, 0);
        v.core.scale.setScalar(1 - hit * .55); v.mat.emissive.set('#ff3a50').multiplyScalar(.12 * (1 - hit)); v.halo.material.uniforms.op.value = 1 - hit; v.mat.color.set('#ff3a50').lerp(tmpC.set('#5a4a55'), hit); });
      abs9.forEach((a, i) => { const vi = i % 7, v = realV[vi], t0 = tr + .1 + (i / 56) * 1.2, k2 = eio(P(t, t0, t0 + .55)); if (t < t0) { a.visible = false; return; } a.visible = true;
        const sp = v.spikes[(i * 3) % v.spikes.length]; const end = sp.localToWorld(V(0, 1.3, 0)).sub(O('memory')); const st = V(0, 0, 1.5);
        const mid = st.clone().lerp(end, .5).add(V((h3(i, 1, 2) - .5) * 8, 3, 2)); a.position.copy(st.clone().lerp(mid, k2).lerp(mid.clone().lerp(end, k2), k2));
        if (k2 >= 1) orient(a, end.clone().sub(v.root.position)); else a.rotation.set(t * 7 + i, t * 5, 0); a.scale.setScalar(.75); });
      const shake = Math.max(0, 1 - P(t, tat + 1.5, tat + 2.5)) * (t > t9 ? .35 : 0);
      setCam(V(ox + Math.sin(t * 13) * shake * .3 + lerp(-2, 4, u), 3 + Math.cos(t * 11) * shake * .2, lerp(22, 19, u)), V(ox + lerp(0, 1, u), 3, -2), 52);
    }
  }

  if (sn === 'crowd') {
    hemi.intensity = .6; hemi.color.set('#9fd8ff'); hemi.groundColor.set('#081018'); key.intensity = 2.2; key.color.set('#e6f6ff'); rim.intensity = 1.4; rim.color.set('#39e6ff');
    const t10 = S('s10'), t11 = S('s11');
    // shields grow over vaccinated people
    const q = new THREE.Object3D(); const sk = eo(P(t, t10 + .2, t10 + 1.2));
    SH_IDX.forEach((k, j) => { const p = PPL[k]; const kk = eo(cl(sk * 1.6 - (Math.hypot(p.x, p.z) / 30))); q.position.set(p.x, 0, p.z); q.scale.setScalar(Math.max(kk, .001) * (1 + .04 * Math.sin(t * 3 + j))); q.updateMatrix(); shields.setMatrixAt(j, q.matrix); });
    shields.count = SH_IDX.length; shields.instanceMatrix.needsUpdate = true;
    // virus hops from the sick person in the middle, bounces off shields
    const src = PPL.find(p => !p.vac && Math.abs(p.x) < 2 && Math.abs(p.z) < 2); const tg = [V(3.2, 0, 0), V(-3.2, 0, 3.2), V(0, 0, -3.2), V(3.4, 0, 3.2), V(-3.2, 0, -3.2), V(0, 0, 3.4)];
    let spk = 0, spPos = V(0, 0, 0);
    hops.forEach((h, i) => { const t0 = t10 + .9 + i * .45, k2 = P(t, t0, t0 + .55); h.geometry.dispose(); if (k2 <= 0 || t > t11 + .5) { h.visible = false; h.geometry = new THREE.BufferGeometry(); return; } h.visible = true;
      const a = V(src.x, 2.4, src.z), b = V(src.x + tg[i].x * .62, 1.4, src.z + tg[i].z * .62), m = a.clone().lerp(b, .5).add(V(0, 2.4, 0)); const s1 = Math.min(1, k2 * 1.4), s0 = Math.max(0, k2 * 1.4 - .6);
      const cv = new THREE.QuadraticBezierCurve3(a, m, b), pts = []; for (let j = 0; j <= 20; j++) pts.push(cv.getPoint(lerp(s0, s1, j / 20)));
      h.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .09, 6, false); if (k2 > .7 && k2 < 1) { spk = Math.max(spk, 1 - (k2 - .7) / .3); spPos = b; } });
    sparks.visible = spk > 0; if (spk > 0) { const pa = sparks.geometry.attributes.position; for (let i = 0; i < 60; i++) { const d = sparkBase[i]; pa.setXYZ(i, spPos.x + d.x * (1 - spk) * 2.2, spPos.y + Math.abs(d.y) * (1 - spk) * 2, spPos.z + d.z * (1 - spk) * 2.2); } pa.needsUpdate = true; }
    // s11: crane up, the field of saved lives fills the floor, counter overlay
    const up = eio(P(t, t11 - .2, t11 + 4.2));
    lifeField.geometry.setDrawRange(0, Math.floor(9000 * eo(P(t, t11 + .3, Wd('s11', 'milhões') + .4))));
    lifeField.material.size = lerp(1.2, 3.2, up);
    heart.visible = false;
    const a = .3 + (t - t10) * .05;
    setCam(V(ox + Math.sin(a) * lerp(20, 60, up), lerp(14, 170, up), Math.cos(a) * lerp(20, 60, up) + 4), V(ox, 0, lerp(-2, 0, up)), lerp(46, 52, up));
  }

  // ------------- whip / dive -------------
  let whip = 0, blur = 0, flash = 0;
  for (const c of CUTS) { const d = t - c.t, k = 1 - Math.abs(d) / .17; if (k <= 0) continue; if (c.k === 'whip') { const e = k * k; whip += (d < 0 ? 1 : -1) * c.d * e * .55; blur = Math.max(blur, e); } else { flash = Math.max(flash, k * k); blur = Math.max(blur, k * .4); } }
  const dir = cam.l.clone().sub(cam.p); dir.applyAxisAngle(V(0, 1, 0), whip); cam.l.copy(cam.p).add(dir);
  camera.position.copy(cam.p); camera.position.x += (fbm(t * .7, 3.1) - .5) * .3; camera.position.y += (fbm(t * .6, 7.7) - .5) * .22;
  dofPass.uniforms.focus.value = cam.p.distanceTo(cam.l); dofPass.uniforms.aperture.value = DOFA[sn]; grain.uniforms.seed.value = Math.floor(t * 60) % 997;
  camera.fov = cam.fov; camera.updateProjectionMatrix(); camera.lookAt(cam.l);
  blurPass.uniforms.amount.value = blur * .09; flashEl.style.opacity = (flash * .85).toFixed(3);
  sky.position.copy(camera.position);
  aimKey(cam.l.clone());
}
const tmpC = new THREE.Color();

function uiAt(t) {
  let cur = null; for (const w of allWords) if (t >= w.start && t < w.end2) cur = w;
  if (cur) {
    const word = cur.w.charAt(0).toUpperCase() + cur.w.slice(1);
    capEl.textContent = word; capEl.style.color = cur.hl ? '#FFD21F' : '#ffffff';
    const s = .7 + .3 * back(P(t, cur.start, cur.start + .12)); capEl.style.transform = `scale(${s.toFixed(3)}) rotate(${(cur.hl ? -2 : 0)}deg)`;
    capEl.style.fontSize = word.length > 9 ? '104px' : '124px';
  } else capEl.textContent = '';
  // s11 counter
  const t11 = S('s11'), tm = Wd('s11', 'milhões'), tsx = Wd('s11', 'seis');
  const ck = P(t, t11 + .2, tm + .3), vis = t > t11 + .1;
  bigEl.style.opacity = vis ? Math.min(1, P(t, t11 + .1, t11 + .4)).toFixed(3) : '0';
  bigEl.textContent = fmtN(154e6 * eo(ck));
  bigEl.style.transform = `translateX(-50%) scale(${(.8 + .2 * back(P(t, t11 + .1, t11 + .5)) + .06 * pop(t, tm + .3, .3) * (1 - P(t, tm + .6, tm + .9))).toFixed(3)})`;
  subEl.style.opacity = t > tsx - .05 ? Math.min(1, P(t, tsx - .05, tsx + .2)).toFixed(3) : (t > t11 + .3 ? Math.min(1, P(t, t11 + .3, t11 + .6)).toFixed(3) : '0');
  subEl.innerHTML = t > tsx - .05 ? '<b>6</b> VIDAS POR MINUTO' : 'VIDAS SALVAS EM 50 ANOS';
  subEl.style.transform = `translateX(-50%) scale(${(t > tsx - .05 ? .7 + .3 * back(P(t, tsx - .05, tsx + .3)) : 1).toFixed(3)})`;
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
// objects that must not write AO (sprites, particles, glows, translucent membranes)
const noAO = []; scene.traverse(o => { if (o.isSprite || o.isPoints || (o.material && !Array.isArray(o.material) && (o.material.transparent || o.material.isShaderMaterial || o.material.wireframe))) noAO.push(o); });
const _gtaoRender = gtao.render.bind(gtao);
gtao.render = (...a) => { const vis = noAO.map(o => o.visible); noAO.forEach(o => o.visible = false); const extra = [rnaMesh, ...hops], ev = extra.map(o => o.visible); extra.forEach(o => o.visible = false); _gtaoRender(...a); noAO.forEach((o, i) => o.visible = vis[i]); extra.forEach((o, i) => o.visible = ev[i]); };
window.renderAt = t => { setState(t); hideCollapsed(); uiAt(t); composer.render(); };
window.DURATION = DUR;
await document.fonts.load('900 100px Inter');
window.renderAt(0);
window.READY = true;
