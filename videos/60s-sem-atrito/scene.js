// 60 segundos sem atrito — série "60 segundos sem", ep. 1. Rua de bairro no fim de tarde, guia = o Boneco (boneco de teste).
// Realistic Three.js (IBL from the sky, GTAO, DOF, grain). Everything is a pure function of time t (seconds).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';

const NARR = await (await fetch('./narracao.json')).json();
const L = Object.fromEntries(NARR.lines.map(l => [l.id, l]));
const IDS = NARR.lines.map(l => l.id);
const S = id => L[id].start, E = id => L[id].end;
const Wd = (id, w, n = 0) => { const ws = L[id].words.filter(x => x.w.toLowerCase().startsWith(w)); return (ws[n] || ws[0]).start; };
const DUR = NARR.duration; // 58 s body (the zuum. closing adds 2 s)
const T = id => { const i = IDS.indexOf(id); return i === 0 ? 0 : (E(IDS[i - 1]) + S(id)) / 2; }; // shot boundary
function lineOf(t) { let cur = IDS[0]; for (const id of IDS) if (t >= T(id)) cur = id; return cur; }

// ---------- math ----------
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, b) => cl((t - a) / (b - a));
const eo = x => 1 - Math.pow(1 - x, 3);
const ei = x => x * x * x;
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = x => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const lerp = (a, b, x) => a + (b - a) * x;
const pop = (t, a, d = .4) => t < a ? 0 : back(P(t, a, a + d));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, PI = Math.PI;
function hash2(i, j) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, z) { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j; const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz); return lerp(lerp(hash2(i, j), hash2(i + 1, j), sx), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), sx), sz); }
function fbm(x, z) { let s = 0, a = .5, f = 1; for (let k = 0; k < 4; k++) { s += a * vnoise(x * f, z * f); a *= .5; f *= 2.03; } return s; }
const lerpV = (a, b, x) => a.clone().lerp(b, x);

// ---------- renderer / post ----------
const W = 1080, H = 1920;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H, .05, 3000);
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, W / 2, H / 2); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = .85;
gtao.updateGtaoMaterial({ radius: .35, distanceExponent: 1.4, thickness: 1.0, scale: 1.0, samples: 12 }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .35, .4, 1.1); composer.addPass(bloom);
const dofPass = new BokehPass(scene, camera, { focus: 6, aperture: .001, maxblur: .006 }); composer.addPass(dofPass);
const blurPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 }, dir: { value: new THREE.Vector2(1, 0) } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float amount;uniform vec2 dir;varying vec2 vUv;
  void main(){ if(amount<.001){gl_FragColor=texture2D(tDiffuse,vUv);return;} vec4 c=vec4(0.);float tw=0.;
    for(int i=-8;i<=8;i++){float f=float(i)/8.;float w=1.-abs(f)*.6;c+=texture2D(tDiffuse,vUv+dir*f*amount)*w;tw+=w;}
    gl_FragColor=c/tw;}`
}); composer.addPass(blurPass);
const vig = new ShaderPass(VignetteShader); vig.uniforms.offset.value = .95; vig.uniforms.darkness.value = .95; composer.addPass(vig);
const grain = new ShaderPass({ uniforms: { tDiffuse: { value: null }, seed: { value: 0 }, ca: { value: .0012 } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float seed;uniform float ca;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);}
  void main(){vec2 d=(vUv-.5)*ca;vec4 c=texture2D(tDiffuse,vUv);c.r=texture2D(tDiffuse,vUv+d).r;c.b=texture2D(tDiffuse,vUv-d).b;
  float n=h(floor(vUv*vec2(1080.,1920.)/1.5))-.5;c.rgb+=n*.03;gl_FragColor=c;}` }); composer.addPass(grain);
composer.addPass(new OutputPass());

// ---------- sky / light ----------
const skyMat = () => new THREE.ShaderMaterial({
  uniforms: { top: { value: new THREE.Color('#2f6fb0') }, hor: { value: new THREE.Color('#ffb070') }, sunDir: { value: V(.75, .16, .25).normalize() }, sunCol: { value: new THREE.Color('#ffd7a0') } },
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vp;void main(){vp=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform vec3 top;uniform vec3 hor;uniform vec3 sunDir;uniform vec3 sunCol;varying vec3 vp;
  void main(){float h=clamp(vp.y*1.4,0.,1.);vec3 c=mix(hor,top,pow(h,.55));c=mix(c,hor*.55,clamp(-vp.y*3.,0.,1.));float s=max(dot(normalize(vp),sunDir),0.);
  c+=sunCol*(pow(s,600.)*8.+pow(s,18.)*.5);gl_FragColor=vec4(c,1.);}`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat()); scene.add(sky);
// environment for reflections (the glossy "ice" ground reflects this sky)
{ const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat()));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, .02).texture; scene.environmentIntensity = .55; }
scene.fog = new THREE.Fog(new THREE.Color('#e9b98e'), 40, 160);
const hemi = new THREE.HemisphereLight('#bcd6ff', '#7a5a3a', 1.0); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffc98a', 3.4); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 120 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; scene.add(sun); scene.add(sun.target);
const SUN_OFF = V(36, 13, 14);
function aimSun(p, ext = 10) { sun.position.copy(p).add(SUN_OFF); sun.target.position.copy(p); sun.target.updateMatrixWorld(); const c = sun.shadow.camera; if (c.right !== ext) { c.left = c.bottom = -ext; c.right = c.top = ext; c.updateProjectionMatrix(); } }
const keyLight = new THREE.PointLight('#ffffff', 0, 40, 1.5); scene.add(keyLight);
const rimLight = new THREE.PointLight('#7fd8ff', 0, 40, 1.5); scene.add(rimLight);

// ---------- builders ----------
const matCache = {};
const M = (c, o = {}) => { const k = c + JSON.stringify(o); return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({ color: c, roughness: .7, metalness: 0, ...o })); };
function mk(geo, mat, x = 0, y = 0, z = 0, parent = scene, shadow = true) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? M(mat) : mat);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
}
const G = (parent = scene) => { const g = new THREE.Group(); parent.add(g); return g; };
const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const RBOX = (w, h, d, r = .05) => new RoundedBoxGeometry(w, h, d, 3, r);
const CYL = (rt, rb, h, s = 20, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);
const SPH = (r, a = 24, b = 16) => new THREE.SphereGeometry(r, a, b);
const CAP = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; if (rep) { tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(rep[0], rep[1]); } return tx; }
function dynTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return { tex: tx, draw: (...a) => { draw(g, w, h, ...a); tx.needsUpdate = true; } }; }
const softDot = canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
function points(parent, n, size, color, opacity = .6, additive = true) {
  const pos = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: softDot, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, color })); p.frustumCulled = false; parent.add(p); return { p, pos, g };
}
function noiseTex(base, spots, n, w = 512, rep) { return canvasTex(w, w, (g) => { g.fillStyle = base; g.fillRect(0, 0, w, w); for (let i = 0; i < n; i++) { const [c, a] = spots[Math.floor(hash2(i, 91) * spots.length)]; g.fillStyle = c; g.globalAlpha = a * (.4 + hash2(i, 92) * .6); const s = 1 + hash2(i, 93) * 3; g.fillRect(hash2(i, 94) * w, hash2(i, 95) * w, s, s); } g.globalAlpha = 1; }, rep); }
function arrowMesh(color, len = 1, parent = scene) {
  const s = new THREE.Shape(); s.moveTo(0, -.07); s.lineTo(len - .28, -.07); s.lineTo(len - .28, -.2); s.lineTo(len, 0); s.lineTo(len - .28, .2); s.lineTo(len - .28, .07); s.lineTo(0, .07); s.closePath();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.4), toneMapped: false, transparent: true, side: THREE.DoubleSide, depthTest: false }));
  m.renderOrder = 10; parent.add(m); return m;
}

const sets = {};
function set(name, x) { const g = G(); g.position.set(x, 0, 0); g.visible = false; sets[name] = g; return g; }

// ===================================================================================== THE BONECO (crash-test dummy rig)
const dummyYellow = new THREE.MeshPhysicalMaterial({ color: '#f2c21a', roughness: .38, clearcoat: .7, clearcoatRoughness: .25 });
const dummyOrange = new THREE.MeshPhysicalMaterial({ color: '#f0762a', roughness: .38, clearcoat: .7, clearcoatRoughness: .25 });
const jointMat = new THREE.MeshPhysicalMaterial({ color: '#1d1d22', roughness: .45, metalness: .3, clearcoat: .4 });
const knitTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = `rgba(0,0,0,${.05 + hash2(x, y) * .08})`; g.beginPath(); g.ellipse(x + 4, y + 4, 2.6, 4, ((x / 8) % 2 ? .5 : -.5), 0, TAU); g.fill(); } }, [3, 3]);
const hoodieMat = new THREE.MeshPhysicalMaterial({ color: '#2f63c9', roughness: .92, sheen: 1, sheenColor: new THREE.Color('#9fc0ff'), sheenRoughness: .6, map: knitTex });
const hoodie2Mat = new THREE.MeshPhysicalMaterial({ color: '#2a2a30', roughness: .92, sheen: .8, sheenColor: new THREE.Color('#888'), map: knitTex });
const decalTex = (base) => canvasTex(512, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (const cx of [128, 384]) { const cy = 118, r = 40; g.fillStyle = '#16161a'; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); g.fillStyle = base; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r - 5, 0, PI / 2); g.fill(); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r - 5, PI, PI * 1.5); g.fill(); } });
const headYellow = new THREE.MeshPhysicalMaterial({ map: decalTex('#f2c21a'), roughness: .35, clearcoat: .8, clearcoatRoughness: .2 });
const headOrange = new THREE.MeshPhysicalMaterial({ map: decalTex('#f0762a'), roughness: .35, clearcoat: .8, clearcoatRoughness: .2 });
const soleMat = M('#f4f1ea', { roughness: .6 }), shoeRed = new THREE.MeshPhysicalMaterial({ color: '#d8312b', roughness: .55, sheen: .4 });

function makeShoe(parent) { const g = G(parent); mk(RBOX(.13, .05, .3, .02), soleMat, 0, .025, .05, g); mk(RBOX(.12, .09, .24, .04), shoeRed, 0, .09, .03, g); mk(SPH(.062, 16, 10), shoeRed, 0, .075, .15, g).scale.set(1, .8, 1.1); return g; }
function makeDummy(bodyMat, headMat, topMat) {
  const root = G(); root.rotation.order = 'YXZ';
  const parts = {};
  mk(RBOX(.34, .18, .2, .07), topMat === hoodieMat ? M('#22324e', { roughness: .85 }) : M('#3a3a40'), 0, 0, 0, root); // pelvis / shorts
  const spine = G(root); parts.spine = spine;
  mk(CAP(.15, .28), topMat, 0, .28, 0, spine).scale.set(1.2, 1, .8); // torso
  mk(CYL(.05, .05, .1, 12), jointMat, 0, .53, 0, spine);
  const head = G(spine); head.position.set(0, .62, 0); parts.head = head;
  const hm = mk(SPH(.12, 32, 20), headMat, 0, .06, 0, head); hm.scale.set(.92, 1.1, 1); hm.rotation.y = PI / 2;
  mk(CYL(.13, .13, .02, 24), jointMat, 0, .17, 0, head).visible = false;
  for (const sd of [-1, 1]) {
    const sh = G(spine); sh.position.set(sd * .23, .47, 0); parts[sd < 0 ? 'shL' : 'shR'] = sh;
    mk(SPH(.06, 16, 12), jointMat, 0, 0, 0, sh);
    mk(CAP(.055, .2), topMat, 0, -.15, 0, sh);
    const el = G(sh); el.position.set(0, -.3, 0); parts[sd < 0 ? 'elL' : 'elR'] = el;
    mk(SPH(.045, 14, 10), jointMat, 0, 0, 0, el);
    mk(CAP(.045, .18), bodyMat, 0, -.13, 0, el);
    const hand = mk(SPH(.055, 14, 10), bodyMat, 0, -.3, 0, el); hand.scale.set(.8, 1.1, .6); parts[sd < 0 ? 'handL' : 'handR'] = hand;
    const hip = G(root); hip.position.set(sd * .1, -.06, 0); parts[sd < 0 ? 'hipL' : 'hipR'] = hip;
    mk(CAP(.075, .3), bodyMat, 0, -.22, 0, hip);
    const kn = G(hip); kn.position.set(0, -.45, 0); parts[sd < 0 ? 'knL' : 'knR'] = kn;
    mk(SPH(.065, 14, 10), jointMat, 0, 0, 0, kn);
    mk(CAP(.06, .3), bodyMat, 0, -.22, 0, kn);
    const ft = G(kn); ft.position.set(0, -.45, 0); parts[sd < 0 ? 'ftL' : 'ftR'] = ft;
    const shoe = makeShoe(ft); shoe.position.set(0, -.02, -.02); parts[sd < 0 ? 'shoeL' : 'shoeR'] = shoe;
  }
  return { root, parts };
}
// pose: {x,y,z,ry,rx,rz, sp, hd, hL,hR,kL,kR, aL,aR,azL,azR, eL,eR}  angles in rad, "forward" positive
const POSE0 = { x: 0, y: .95, z: 0, ry: 0, rx: 0, rz: 0, sp: 0, hd: 0, hL: 0, hR: 0, kL: 0, kR: 0, aL: 0, aR: 0, azL: .08, azR: .08, eL: .15, eR: .15, ftL: 0, ftR: 0 };
function mixPose(a, b, k) { const o = {}; for (const key in POSE0) o[key] = lerp(a[key] ?? POSE0[key], b[key] ?? POSE0[key], k); return o; }
function applyPose(d, p) {
  const q = { ...POSE0, ...p }, r = d.parts;
  d.root.position.set(q.x, q.y, q.z); d.root.rotation.set(q.rx, q.ry, q.rz);
  r.spine.rotation.x = q.sp; r.head.rotation.x = q.hd;
  r.shL.rotation.set(-q.aL, 0, -q.azL); r.shR.rotation.set(-q.aR, 0, q.azR);
  r.elL.rotation.x = -q.eL; r.elR.rotation.x = -q.eR;
  r.hipL.rotation.x = -q.hL; r.hipR.rotation.x = -q.hR; r.knL.rotation.x = q.kL; r.knR.rotation.x = q.kR;
  r.ftL.rotation.x = -q.ftL; r.ftR.rotation.x = -q.ftR;
}

// ===================================================================================== STREET (origin)
const ST = set('street', 0);
const SW_Y = .15; // sidewalk height
// asphalt
const asphaltTex = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#3b3a3d'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const v = 40 + hash2(i, 1) * 60; g.fillStyle = `rgba(${v},${v},${v + 4},${.35 + hash2(i, 2) * .4})`; const s = 1 + hash2(i, 3) * 2.5; g.fillRect(hash2(i, 4) * w, hash2(i, 5) * h, s, s); } for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(20,20,22,.5)'; g.lineWidth = 2 + hash2(i, 6) * 3; g.beginPath(); let x = hash2(i, 7) * w, y = hash2(i, 8) * h; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (hash2(i, 9 + k) - .5) * 120; y += (hash2(i, 30 + k) - .5) * 120; g.lineTo(x, y); } g.stroke(); } }, [24, 2]);
const groundMats = [];
function iceMat(o) { const m = new THREE.MeshPhysicalMaterial({ roughness: .9, clearcoat: 0, clearcoatRoughness: .04, ...o }); groundMats.push(m); return m; }
const asphalt = iceMat({ map: asphaltTex, color: '#d0d0d0' });
mk(new THREE.PlaneGeometry(240, 8), asphalt, 0, 0, 0, ST, false).rotation.x = -PI / 2;
// lane markings
const laneM = iceMat({ color: '#e8dfc8' });
for (let x = -110; x < 110; x += 6) mk(new THREE.PlaneGeometry(3, .14), laneM, x, .004, 0, ST, false).rotation.x = -PI / 2;
// calçada (portuguese wave pattern)
const calcTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#e9e3d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2a2c'; for (let y = -64; y < h + 64; y += 128) { g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, y + Math.sin(x / w * TAU) * 34); for (let x = w; x >= 0; x -= 4) g.lineTo(x, y + 46 + Math.sin(x / w * TAU) * 34); g.fill(); } g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 9000; i++) { const v = 170 + hash2(i, 11) * 85; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(hash2(i, 12) * w, hash2(i, 13) * h, 2, 2); } g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 1400; i++) { g.strokeRect(hash2(i, 14) * w, hash2(i, 15) * h, 9, 9); } }, [200, 3]);
const calc = iceMat({ map: calcTex });
const curbM = iceMat({ color: '#b9b4aa' });
for (const sd of [-1, 1]) {
  const sw = mk(BOX(240, SW_Y, 3.4), calc, 0, SW_Y / 2, sd * 5.7, ST); sw.material = [curbM, curbM, calc, curbM, curbM, curbM];
  mk(BOX(240, SW_Y + .01, .18), curbM, 0, SW_Y / 2, sd * 4.05, ST);
}
// cross street (x = -24, going toward -z) : remove back sidewalk there by an asphalt patch over it
const XS = -24;
mk(BOX(7, SW_Y + .02, 3.6), asphalt, XS, SW_Y / 2 - .005, -5.7, ST, false);
mk(new THREE.PlaneGeometry(7, 70), asphalt, XS, .002, -42, ST, false).rotation.x = -PI / 2;
// facades
const facCols = ['#e98d6b', '#5fb7a8', '#f1c45b', '#e7a7b9', '#8fb3d9', '#f3e3c3', '#c97a4c', '#9cc58a'];
const winTex = (wall) => canvasTex(256, 256, (g, w, h) => { g.fillStyle = wall; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${hash2(i, 41) * .05})`; g.fillRect(hash2(i, 42) * w, hash2(i, 43) * h, 3, 3); } });
const glassM = new THREE.MeshPhysicalMaterial({ color: '#4a6272', roughness: .06, metalness: 0, clearcoat: 1, emissive: '#3a2412', emissiveIntensity: .6, envMapIntensity: 1.6 });
const shutterTex = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#9aa0a6'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, w, 2); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, y + 2, w, 1); } });
const shutterM = new THREE.MeshStandardMaterial({ map: shutterTex, metalness: .6, roughness: .45 });
function facade(x0, w, h, col, k) {
  const g = G(ST); g.position.set(x0 + w / 2, 0, -7.4);
  const wallM = new THREE.MeshStandardMaterial({ color: '#ffffff', map: winTex(col), roughness: .85 });
  mk(BOX(w, h, 8), wallM, 0, h / 2, -4, g); // building block
  mk(BOX(w + .1, .25, .5), M('#f3efe6'), 0, h - .1, .1, g); // cornice
  if (k % 3 === 0) { mk(BOX(w * .55, 2.3, .08), shutterM, -w * .15, 1.3, .05, g, false); }
  else { mk(BOX(1, 2.2, .1), M('#5a3a2a', { roughness: .6 }), -w * .3, 1.25, .05, g); mk(BOX(w * .4, 1.4, .06), glassM, w * .15, 1.6, .05, g, false); mk(BOX(w * .4 + .12, .1, .2), M('#f3efe6'), w * .15, .85, .1, g); }
  for (let i = 0; i < Math.floor(w / 2.2); i++) { const wx = -w / 2 + 1.1 + i * 2.2; if (h > 4.5) { mk(BOX(1, 1.2, .06), glassM, wx, h - 1.6, .05, g, false); mk(BOX(1.2, .12, .25), M('#f3efe6'), wx, h - 2.25, .1, g); } }
  if (k % 2 === 1) { const aw = mk(BOX(w * .8, .06, 1.1), M(['#c0392b', '#2e7d6b', '#e1a32a'][k % 3], { roughness: .8 }), 0, 2.75, .55, g); aw.rotation.x = .25; }
  return g;
}
let fx = -70, fk = 0;
const PAD_X = -9; // padaria center
while (fx < 70) {
  const w = 5 + hash2(fk, 3) * 3;
  if (fx < XS + 3.5 && fx + w > XS - 3.5) { fx = XS + 3.5; continue; }
  if (fx < PAD_X + 3.5 && fx + w > PAD_X - 3.5) { fx = PAD_X + 3.5; continue; }
  facade(fx, w, 3.8 + hash2(fk, 4) * 3.4, facCols[fk % facCols.length], fk); fx += w; fk++;
}
// padaria
const padG = G(ST); padG.position.set(PAD_X, 0, -7.4);
mk(BOX(7, 5.6, 8), new THREE.MeshStandardMaterial({ map: winTex('#f6ead2'), roughness: .85 }), 0, 2.8, -4, padG);
mk(BOX(7.1, .25, .5), M('#8a5a3a'), 0, 5.5, .1, padG);
mk(BOX(2.6, 2.4, .06), glassM, -1.6, 1.4, .05, padG, false); mk(BOX(1.3, 2.3, .06), glassM, 1.6, 1.2, .05, padG, false);
const breadG = G(padG); for (let i = 0; i < 7; i++) { const b = mk(CAP(.08, .22), M('#d08a3a', { roughness: .6 }), -2.6 + i * .32, .9, .2, breadG); b.rotation.z = PI / 2; }
mk(BOX(2.8, .1, .35), M('#f3efe6'), -1.6, .8, .2, padG);
const signTexP = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#7a1f1f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f3d9a0'; g.lineWidth = 12; g.strokeRect(18, 18, w - 36, h - 36); g.font = '900 150px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f9e7b8'; g.fillText('PADARIA', w / 2, h / 2 + 4); });
const signG = G(padG); signG.position.set(0, 3.55, .14);
const signBoard = mk(BOX(4.2, 1.05, .08), [M('#5a1414'), M('#5a1414'), M('#5a1414'), M('#5a1414'), new THREE.MeshStandardMaterial({ map: signTexP, roughness: .55 }), M('#5a1414')], 0, 0, 0, signG);
const screwPos = [[-1.95, .38], [1.95, .38], [-1.95, -.38], [1.95, -.38]];
const screws = screwPos.map(([x, y]) => { const s = G(padG); s.position.set(x, 3.55 + y, .19); const head = mk(CYL(.05, .05, .025, 16), M('#c9ccd2', { metalness: .9, roughness: .25 }), 0, 0, 0, s, false); head.rotation.x = PI / 2; const shaft = mk(CYL(.018, .012, .3, 10), M('#aeb2b8', { metalness: .9, roughness: .3 }), 0, 0, -.15, s, false); shaft.rotation.x = PI / 2; const slot = mk(BOX(.07, .012, .01), M('#333'), 0, 0, .014, s, false); return { g: s, slot }; });
// lamp posts, poles + wires, trees
const poleM = M('#8d8a84', { roughness: .8 });
const POST_X = 3.4;
const postG = G(ST); postG.position.set(POST_X, SW_Y, -5.6); mk(CYL(.09, .11, 3.2, 16), M('#3d4a3f', { metalness: .4, roughness: .5 }), 0, 1.6, 0, postG); mk(BOX(.16, .3, .16), M('#d9d4c4'), 0, 2.2, .12, postG);
const poles = [];
for (let x = -60; x <= 60; x += 15) { const p = mk(CYL(.13, .17, 8, 14), poleM, x + 4, 4 + SW_Y, -4.6, ST); poles.push(p); mk(BOX(1.6, .1, .1), poleM, x + 4, 7.4, -4.6, ST); const lp = mk(BOX(.12, .12, 1.8), poleM, x + 4, 7, -3.8, ST); const bulb = mk(SPH(.14, 12, 8), glow('#ffe4b0', .9), x + 4, 6.85, -2.95, ST, false); }
const wireM = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: .6 });
for (const off of [-.6, 0, .6]) for (let x = -60; x < 60; x += 15) { const a = V(x + 4 + off * .0, 7.4, -4.6 + off), b = V(x + 19, 7.4, -4.6 + off); const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push(V(lerp(a.x, b.x, u), a.y - Math.sin(u * PI) * .45, a.z)); } mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .012, 5), wireM, 0, 0, 0, ST, false); }
const leafM = new THREE.MeshStandardMaterial({ color: '#4f7f3a', roughness: .85 });
for (const [x, z] of [[-16, 5.6], [-2, 6.2], [12, 5.8], [26, 6.0], [-34, 5.9], [20, -5.2], [-40, -5.2]]) { const g = G(ST); g.position.set(x, SW_Y, z); mk(CYL(.12, .18, 2.6, 10), M('#6b4a32'), 0, 1.3, 0, g); for (let i = 0; i < 6; i++) { const s = mk(SPH(.9 + hash2(x, i) * .5, 14, 10), leafM, (hash2(i, x) - .5) * 1.4, 2.8 + hash2(i, z) * 1.1, (hash2(z, i) - .5) * 1.4, g); } }
// front wall (other side of street) behind box pile
mk(BOX(240, 1.4, .3), M('#cfc6b4', { roughness: .9 }), 0, .7 + SW_Y, 7.55, ST);
// glossy ripple overlay (the "friction vanished" code)
const rippleU = { r: { value: 0 }, amt: { value: 0 }, c: { value: new THREE.Vector2(0, -5.6) } };
const ripple = mk(new THREE.PlaneGeometry(240, 16), new THREE.ShaderMaterial({ uniforms: rippleU, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float r;uniform float amt;uniform vec2 c;varying vec2 wp;void main(){float d=length(wp-c);float ring=exp(-pow((d-r)/.35,2.))+.35*exp(-pow((d-r*.82)/.25,2.));
  float inside=step(d,r)*.06;gl_FragColor=vec4(vec3(.45,.85,1.)*(ring*1.6+inside)*amt,1.);}` }), 0, .17, 0, ST, false);
ripple.rotation.x = -PI / 2; ripple.renderOrder = 2;
// soda can (slides to the gutter after friction vanishes)
const can = G(ST); mk(CYL(.033, .033, .12, 18), new THREE.MeshPhysicalMaterial({ color: '#c8102e', metalness: .7, roughness: .3, clearcoat: 1 }), 0, 0, 0, can);
const canTop = mk(CYL(.031, .031, .005, 18), M('#d8d8d8', { metalness: .9, roughness: .2 }), 0, .062, 0, can);
// the car
const carG = G(ST);
const carPaint = new THREE.MeshPhysicalMaterial({ color: '#1f5fa8', metalness: .5, roughness: .32, clearcoat: 1, clearcoatRoughness: .08 });
mk(RBOX(1.8, .7, 4.2, .18), carPaint, 0, .62, 0, carG);
mk(RBOX(1.56, .6, 2.2, .2), carPaint, 0, 1.18, -.2, carG);
mk(RBOX(1.6, .48, 2.0, .16), glassM, 0, 1.2, -.2, carG);
mk(BOX(1.4, .12, .05), glow('#fff6d8', 1.6), 0, .72, 2.11, carG, false);
const brakeL = mk(BOX(1.5, .1, .05), new THREE.MeshBasicMaterial({ color: '#550000', toneMapped: false }), 0, .78, -2.11, carG, false);
const wheels = [];
for (const [x, z] of [[-.85, 1.35], [.85, 1.35], [-.85, -1.35], [.85, -1.35]]) { const steer = G(carG); steer.position.set(x, .34, z); const wg = G(steer); const tire = mk(CYL(.34, .34, .24, 24), M('#1a1a1a', { roughness: .8 }), 0, 0, 0, wg); tire.rotation.z = PI / 2; const rim = mk(CYL(.2, .2, .25, 12), M('#c9ccd2', { metalness: .9, roughness: .25 }), 0, 0, 0, wg); rim.rotation.z = PI / 2; wheels.push({ steer, wg, front: z > 0 }); }
// intended curve (dashed) + real straight line
const dashM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#bfe9ff').multiplyScalar(1.5), toneMapped: false, transparent: true });
const dashes = []; for (let i = 0; i < 16; i++) { const u = i / 15, a = u * PI / 2, R = 6; const d = mk(BOX(.45, .02, .18), dashM, XS + R - Math.cos(a) * R, .06, -6 + Math.sin(a) * R * .0 + (-R + R * (1 - Math.sin(a))) * 0, ST, false); d.userData.u = u; dashes.push(d); }
const straightM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd21f').multiplyScalar(1.3), toneMapped: false, transparent: true });
const straight = mk(BOX(.22, .02, 1), straightM, XS, .07, 0, ST, false);
// box pile
const boxTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#b98a55'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(80,50,20,${hash2(i, 51) * .12})`; g.fillRect(hash2(i, 52) * w, hash2(i, 53) * h, 2, 2); } g.fillStyle = '#d9b98a'; g.fillRect(w * .44, 0, w * .12, h); g.strokeStyle = 'rgba(60,40,20,.5)'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = 'rgba(40,30,20,.7)'; g.font = '700 34px Inter'; g.fillText('↑↑', 30, 60); });
const boxM = new THREE.MeshStandardMaterial({ map: boxTex, roughness: .9 });
const BXR = rng(17);
const boxes = [...Array(7)].map((_, i) => { const s = .45 + BXR() * .25; const m = mk(BOX(s, s * .8, s), boxM, 0, 0, 0, ST); const lvl = i < 4 ? 0 : i < 6 ? 1 : 2; const p0 = V(XS + (i < 4 ? (i - 1.5) * .62 : i < 6 ? (i - 4.5) * .62 : 0), SW_Y + s * .4 + lvl * .5, 6.6 + (BXR() - .5) * .3); return { m, s, p0, ry0: (BXR() - .5) * .4, v: V((BXR() - .5) * 7, 2 + BXR() * 3.5, -(.5 + BXR() * 1.5)), w: (BXR() - .5) * 6 }; });
// violinist (second dummy) + violin + graph
const VIO_X = 8;
const vio = makeDummy(dummyOrange, headOrange, hoodie2Mat); ST.add(vio.root);
const hat = G(vio.parts.head); mk(CYL(.17, .17, .015, 24), M('#2b2b2b'), 0, .19, 0, hat); mk(CYL(.1, .11, .1, 20), M('#2b2b2b'), 0, .25, 0, hat);
const violin = G(ST); const vioWood = new THREE.MeshPhysicalMaterial({ color: '#8a3b12', roughness: .25, clearcoat: 1, clearcoatRoughness: .05 });
const vb = mk(SPH(.11, 20, 14), vioWood, 0, 0, 0, violin); vb.scale.set(1, .32, 1.6);
mk(SPH(.085, 20, 14), vioWood, 0, 0, .19, violin).scale.set(1, .32, 1.3);
mk(BOX(.035, .025, .3), M('#1a1210'), 0, .03, .38, violin);
mk(BOX(.04, .04, .07), vioWood, 0, .03, .56, violin);
const vStrings = mk(BOX(.03, .003, .62), M('#dddddd', { metalness: .8, roughness: .2 }), 0, .04, .22, violin, false);
const vibGlow = mk(BOX(.05, .004, .45), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c0').multiplyScalar(1.4), toneMapped: false, transparent: true, opacity: .0, depthWrite: false }), 0, .045, .15, violin, false);
const bowG = G(ST); mk(CYL(.007, .007, .72, 8), M('#3a2416'), 0, 0, 0, bowG).rotation.z = PI / 2; mk(BOX(.7, .012, .004), M('#f3eee0'), 0, -.02, 0, bowG);
const graph = dynTex(640, 360, (g, w, h, tt, flat) => {
  g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(16,16,22,.85)'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 34); g.fill(); g.strokeStyle = '#ffd21f'; g.lineWidth = 6; g.stroke();
  g.font = '900 46px Inter, DejaVu Sans'; g.fillStyle = flat > .5 ? '#ff5a4a' : '#ffd21f'; g.textAlign = 'center'; g.fillText(flat > .5 ? 'SEM ATRITO: NADA' : 'GRUDA E SOLTA', w / 2, 70);
  g.strokeStyle = '#7fe3ff'; g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath();
  for (let x = 40; x <= w - 40; x += 3) { const ph = (x / 70 - tt * 3) % 1, saw = (ph < 0 ? ph + 1 : ph); const yS = saw < .8 ? saw / .8 : 1 - (saw - .8) / .2; const y = 220 + (yS - .5) * 150 * (1 - flat); x === 40 ? g.moveTo(x, y) : g.lineTo(x, y); }
  g.stroke();
});
const graphM = mk(new THREE.PlaneGeometry(1.6, .9), new THREE.MeshBasicMaterial({ map: graph.tex, transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(.92, .92, .92) }), 0, 0, 0, ST, false);
// the Boneco
const bon = makeDummy(dummyYellow, headYellow, hoodieMat); ST.add(bon.root);
const thrownShoe = makeShoe(ST); thrownShoe.scale.setScalar(1);
// dust in air
const dustS = points(ST, 160, .05, '#ffe2b0', .5); const duR = rng(303), dustBase = [...Array(160)].map(() => [(duR() - .5) * 30, duR() * 6, -7 + duR() * 13, duR() * TAU]);
const bonkStars = [...Array(5)].map((_, i) => mk(new THREE.OctahedronGeometry(.07), glow('#ffe066', 2), 0, 0, 0, ST, false));

// ===================================================================================== MICRO (sole vs floor cross-section)
const MI = set('micro', 1000);
const MIW = 26;
function profile(seed, amp, n) { const pts = []; for (let i = 0; i <= n; i++) { const x = -MIW / 2 + MIW * i / n; pts.push([x, (fbm(x * .45 + seed, seed * 3.1) - .5) * amp * 2 + Math.sin(x * 1.3 + seed) * amp * .35]); } return pts; }
const floorP = profile(3.7, 1.0, 220), soleP0 = profile(9.1, 1.1, 220).map(([x, y]) => [x, -y]);
let minGap = 1e9; floorP.forEach(([x, y], i) => { minGap = Math.min(minGap, soleP0[i][1] - y); });
const SOLE_DY = -minGap; // shift so the highest peaks touch
const soleP = soleP0.map(([x, y]) => [x, y + SOLE_DY]);
const contacts = []; floorP.forEach(([x, y], i) => { const gap = soleP[i][1] - y; if (gap < .18 && i > 2 && i < 218 && (!contacts.length || x - contacts[contacts.length - 1][0] > 1.5)) contacts.push([x, (y + soleP[i][1]) / 2]); });
function slab(pts, yFar, mat, parent) { const s = new THREE.Shape(); s.moveTo(pts[0][0], yFar); pts.forEach(([x, y]) => s.lineTo(x, y)); s.lineTo(pts[pts.length - 1][0], yFar); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -2); return mk(g, mat, 0, 0, 0, parent); }
const floorMicroM = new THREE.MeshPhysicalMaterial({ color: '#46546b', roughness: .55, clearcoat: .3, map: noiseTex('#c8ced8', [['#5a6070', .5], ['#ffffff', .4]], 9000, 512, [3, 3]) });
const soleMicroM = new THREE.MeshPhysicalMaterial({ color: '#b06a3a', roughness: .6, sheen: .5, sheenColor: new THREE.Color('#ffc090'), map: noiseTex('#c98a5a', [['#5a2a18', .6], ['#ffd0a0', .3]], 9000, 512, [3, 3]) });
slab(floorP, -24, floorMicroM, MI);
const soleG = G(MI); slab(soleP, 10, soleMicroM, soleG);
const atomA = new THREE.MeshPhysicalMaterial({ color: '#9fd8ff', roughness: .15, clearcoat: 1, emissive: '#1a5a8a', emissiveIntensity: .4 });
const atomB = new THREE.MeshPhysicalMaterial({ color: '#d2a8ff', roughness: .15, clearcoat: 1, emissive: '#5a2a8a', emissiveIntensity: .4 });
const microAtoms = [], bonds = [];
contacts.forEach(([cx, cy], ci) => {
  for (let k = -2; k <= 2; k++) {
    const x = cx + k * .2;
    const yb = floorP[Math.round((x + MIW / 2) / MIW * 220)][1], yt = soleP[Math.round((x + MIW / 2) / MIW * 220)][1];
    const a = mk(SPH(.085, 16, 12), atomA, x, Math.max(yb, cy - .1) - .02, 2.12, MI, false), b = mk(SPH(.085, 16, 12), atomB, x, Math.min(yt, cy + .1) + .02, 2.12, soleG, false);
    microAtoms.push(a, b);
    const bd = mk(CYL(.022, .022, 1, 8), glow('#7fffd8', 1.6), x, cy, 2.15, MI, false); bd.userData = { a, b, ci }; bonds.push(bd);
  }
});
const microBg = mk(new THREE.PlaneGeometry(200, 120), new THREE.ShaderMaterial({ depthWrite: false, vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec2 vUv;void main(){vec3 a=vec3(.02,.05,.09),b=vec3(.10,.05,.16);float d=length(vUv-vec2(.5,.55));gl_FragColor=vec4(mix(b,a,clamp(d*1.6,0.,1.)),1.);}` }), 0, 0, -30, MI, false);
const microDust = points(MI, 140, .25, '#9fe0ff', .4); const mdR = rng(44), microDustB = [...Array(140)].map(() => [(mdR() - .5) * 30, (mdR() - .5) * 26, -8 + mdR() * 14, mdR() * TAU]);
const breakSparks = points(MI, 120, .22, '#bfffe8', .9); const bsR = rng(45), bsB = [...Array(120)].map(() => [Math.floor(bsR() * Math.max(1, contacts.length)), (bsR() - .5) * 2, bsR() * TAU, .5 + bsR() * 1.5]);
const microKey = new THREE.PointLight('#ffe2c0', 0, 80, 1.2); microKey.position.set(-8, 10, 16); MI.add(microKey);
const microRim = new THREE.PointLight('#5fd0ff', 0, 80, 1.2); microRim.position.set(10, -4, 10); MI.add(microRim);

// ===================================================================================== SHOE close-up (lace untying)
const SH = set('shoe', 2000);
const shoeBg = mk(new THREE.PlaneGeometry(200, 120), M('#9a9a9a', { map: asphaltTex.clone(), roughness: .85 }), 0, 0, 0, SH, false); shoeBg.rotation.x = -PI / 2; shoeBg.material.map.repeat.set(10, 6);
const bigShoe = G(SH); bigShoe.position.set(0, 0, 0);
const bigSole = mk(RBOX(4.4, .7, 11, .3), soleMat, 0, .35, 0, bigShoe);
const bigRed = new THREE.MeshPhysicalMaterial({ color: '#d8312b', roughness: .62, sheen: .6, sheenColor: new THREE.Color('#ffb0a0'), map: knitTex });
mk(RBOX(4.0, 3.0, 8.4, 1.2), bigRed, 0, 2.1, -1.2, bigShoe);
mk(SPH(2.0, 32, 20), bigRed, 0, 1.4, 3.2, bigShoe).scale.set(1, .62, 1.25);
const tongue = mk(RBOX(1.8, .3, 4.6, .14), M('#f0ece2', { roughness: .8 }), 0, 3.6, -.2, bigShoe); tongue.rotation.x = -.18;
const laceM = new THREE.MeshPhysicalMaterial({ color: '#d9d2c4', roughness: .85, sheen: .3, map: knitTex });
const eyelets = []; for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) { const z = 1.6 - i * 1.2; const e = mk(new THREE.TorusGeometry(.13, .05, 8, 16), M('#c9ccd2', { metalness: .9, roughness: .25 }), sd * 1.15, 3.45 + i * .18, z, bigShoe, false); e.rotation.x = PI / 2; eyelets.push(e); }
for (let i = 0; i < 3; i++) { const z = 1.6 - i * 1.2; for (const sd of [-1, 1]) { const a = V(sd * 1.15, 3.6 + i * .18, z), b = V(-sd * 1.15, 3.6 + (i + 1) * .18, z - 1.2); const m = V(0, 3.85 + i * .18, z - .6); mk(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 16, .1, 8), laceM, 0, 0, 0, bigShoe); } }
let laceMeshes = [];
function laceTube(pts) { const m = mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .1, 8), laceM, 0, 0, 0, bigShoe); laceMeshes.push(m); }
function drawBow(u) {
  for (const m of laceMeshes) { bigShoe.remove(m); m.geometry.dispose(); } laceMeshes = [];
  const K = V(0, 4.35 + .35 * u, -2.15); // knot center
  const loop = 2.1 * (1 - u), tail = .9 + 2.6 * u;
  for (const sd of [-1, 1]) {
    // from eyelet to knot
    laceTube([V(sd * 1.15, 4.14, -2.0), V(sd * .6, 4.3 + .3 * u, -2.1), K.clone().add(V(sd * .12, 0, 0))]);
    if (loop > .05) { // loop: out to the side and back
      const pts = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * PI; pts.push(K.clone().add(V(sd * Math.sin(a) * loop * 1.1, .1 + Math.sin(a) * .35 * (1 - u), -Math.cos(a) * loop * .45 + loop * .45 - .2 * sd * Math.sin(a)))); } laceTube(pts);
    }
    // tail: hangs over the side
    const tp = []; for (let i = 0; i <= 10; i++) { const s = i / 10; const along = s * tail; const x = sd * (.15 + Math.min(along, 2.0) * .75), droop = Math.max(0, along - 1.6); tp.push(K.clone().add(V(x, -droop * .9 - s * .2, .3 + s * .5 * (sd > 0 ? 1 : .6)))); } laceTube(tp);
  }
  const knot = mk(SPH(.22 * (1 - .6 * u), 16, 12), laceM, K.x, K.y, K.z, bigShoe); laceMeshes.push(knot);
}
drawBow(0);
//console.log('MICRO', JSON.stringify({SOLE_DY, n: contacts.length, contacts: contacts.map(c=>c.map(v=>+v.toFixed(2)))}));
const shoeKey = new THREE.PointLight('#fff0d8', 0, 60, 1.2); shoeKey.position.set(-6, 12, 8); SH.add(shoeKey);

// ===================================================================================== FABRIC macro (weave sliding apart)
const FB = set('fabric', 3000);
const fabBg = mk(new THREE.PlaneGeometry(200, 120), new THREE.ShaderMaterial({ depthWrite: false, vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec2 vUv;void main(){float d=length(vUv-vec2(.5,.5));gl_FragColor=vec4(mix(vec3(.08,.12,.24),vec3(.01,.02,.05),clamp(d*1.8,0.,1.)),1.);}` }), 0, -6, 0, FB, false); fabBg.rotation.x = -PI / 2;
const yarnTex = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let y = -64; y < h + 64; y += 10) { g.strokeStyle = 'rgba(0,0,30,.22)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 40); g.stroke(); } for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${hash2(i, 61) * .4})`; g.fillRect(hash2(i, 62) * w, hash2(i, 63) * h, 1, 4); } }, [1, 30]);
const yarnM = [new THREE.MeshPhysicalMaterial({ color: '#2f63c9', roughness: .85, sheen: 1, sheenColor: new THREE.Color('#a8c8ff'), sheenRoughness: .5, map: yarnTex }), new THREE.MeshPhysicalMaterial({ color: '#284fa8', roughness: .85, sheen: 1, sheenColor: new THREE.Color('#a8c8ff'), sheenRoughness: .5, map: yarnTex })];
const NW = 14, SP = .8, YL = 26;
const warps = [], wefts = [];
function yarnGeo(amp, phase) { const pts = []; for (let i = 0; i <= 160; i++) { const x = -YL / 2 + YL * i / 160; pts.push(V(x, Math.sin(x / SP * PI + phase) * amp, 0)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, .2, 10); }
const gWarp = [yarnGeo(.16, 0), yarnGeo(.16, PI)];
for (let i = 0; i < NW; i++) { const m = mk(gWarp[i % 2], yarnM[0], 0, 0, (i - NW / 2 + .5) * SP, FB); warps.push(m); }
for (let j = 0; j < NW; j++) { const m = mk(gWarp[(j + 1) % 2], yarnM[1], (j - NW / 2 + .5) * SP, 0, 0, FB); m.rotation.y = PI / 2; m.position.y = 0; wefts.push(m); }
const fuzz = points(FB, 200, .06, '#cfe0ff', .45); const fzR = rng(71), fuzzB = [...Array(200)].map(() => [(fzR() - .5) * 12, fzR() * 2 - .3, (fzR() - .5) * 12, fzR() * TAU]);
const fabKey = new THREE.PointLight('#fff1dc', 0, 60, 1.2); fabKey.position.set(-5, 9, 6); FB.add(fabKey);
const fabRim = new THREE.PointLight('#6fb0ff', 0, 60, 1.2); fabRim.position.set(6, 3, -6); FB.add(fabRim);

// ===================================================================================== shots, transitions, labels
const SHOT = { s1: 'street', s2: 'street', s3: 'street', s4: 'street', s5: 'micro', s6: 'shoe', s7: 'street', s8: 'fabric', s9: 'street', s10: 'street', s11: 'street' };
const CUTS = [{ t: T('s2'), k: 'whip', d: 1 }, { t: T('s3'), k: 'whip', d: -1 }, { t: T('s4'), k: 'whip', d: 1 }, { t: T('s5'), k: 'dive' }, { t: T('s6'), k: 'dive' }, { t: T('s7'), k: 'dive' },
  { t: T('s8'), k: 'dive' }, { t: T('s9'), k: 'dive' }, { t: T('s10'), k: 'whip', d: -1 }, { t: T('s11'), k: 'whip', d: 1 }];
const labs = [];
function label(text, posFn, t0, t1, opts = {}) { const el = document.createElement('div'); el.className = 'lab' + (opts.big ? ' big' : '') + (opts.cls ? ' ' + opts.cls : ''); el.textContent = text; document.getElementById('labs').appendChild(el); labs.push({ el, posFn: typeof posFn === 'function' ? posFn : () => posFn, t0, t1, rot: opts.rot ?? -4 }); }
const capEl = document.getElementById('capw'), flashEl = document.getElementById('flash');
const tMain = document.getElementById('tmain'), tDec = document.getElementById('tdec'), timerEl = document.getElementById('timer'), tLab = document.getElementById('tlab');
const allWords = NARR.lines.flatMap(l => l.words.map((w, i) => ({ ...w, end2: i < l.words.length - 1 ? l.words[i + 1].start : l.end + .12 })));
const cam = { p: V(0, 0, 10), l: V(), fov: 50 };
function setCam(p, l, fov = 50) { cam.p.copy(p); cam.l.copy(l); cam.fov = fov; }
const wp = (set, x, y, z) => () => V(sets[set].position.x + x, y, z);

// ---- Boneco timeline (street) ----
const BZ = -5.6;
const tStep = Wd('s2', 'tenta'), tSlip = Wd('s2', 'empurra') - .15, tSplit = Wd('s2', 'escorrega') + .2;
const tFall = T('s3') + .25, tLand = tFall + .55, V_SLIDE = 1.15;
const X_LAND = .35, X_STOP = POST_X - 1.02;
const tBonk = tLand + (X_STOP - X_LAND) / V_SLIDE;
const tThrow = Wd('s10', 'joga') + .2, V_SHOE = 10, V_BON = .07;
const STAND = { x: 0, y: .95 + SW_Y, z: BZ, ry: PI / 2, aL: .05, aR: -.05 };
function bonecoPose(t) {
  if (t < tStep) { const br = Math.sin(t * 2.2) * .02; return { ...STAND, sp: br, hd: -.05 + br, aL: .05 + br, aR: -.05 - br }; }
  if (t < tFall) {
    // step: left foot forward lifts, right (back) foot pushes and slides back -> legs split
    const k1 = eo(P(t, tStep, tSlip)), k2 = eio(P(t, tSlip, tSplit)), wob = Math.sin((t - tSlip) * 9) * .25 * P(t, tSlip, tSplit) * (1 - P(t, tSplit, tFall));
    const split = .75 * k2;
    return { ...STAND, x: .1 * k1 + .15 * k2, y: STAND.y - .32 * k2, hL: .35 * k1 + split, kL: .45 * k1 * (1 - k2) + .05, hR: -.15 * k1 - split, kR: .1 + .2 * k2, ftR: -.2 * k2,
      sp: .1 * k1 + wob * .3, aL: .4 * k1 + 1.6 * k2 + wob, aR: -.3 * k1 + 1.3 * k2 - wob, azL: .08 + 1.0 * k2, azR: .08 + 1.1 * k2, eL: .3, eR: .4, hd: -wob * .4 };
  }
  const kf = eio(P(t, tFall, tLand));
  const SPLITP = { ...STAND, x: .25, y: STAND.y - .32, hL: .75, kL: .05, hR: -.75, kR: .3, aL: 1.6, aR: 1.3, azL: 1.08, azR: 1.18, eL: .3, eR: .4 };
  // face-down, head toward +x, arms forward
  const xNow = t < tLand ? lerp(.25, X_LAND, kf) : t < tBonk ? X_LAND + (t - tLand) * V_SLIDE : X_STOP;
  const LIE = { x: xNow, y: SW_Y + .14, z: BZ, ry: PI / 2, rx: PI / 2 - .04, rz: 0, hL: .1, hR: -.05, kL: .4, kR: .25, aL: 2.9, aR: 2.8, azL: .25, azR: .25, eL: .1, eR: .15, hd: -.9, sp: 0, ftL: .5, ftR: .4 };
  if (t < tLand) return mixPose(SPLITP, LIE, kf);
  const spin = 0; // stays aligned
  if (t < T('s10')) { const bonkK = t > tBonk ? Math.exp(-(t - tBonk) * 6) * Math.sin((t - tBonk) * 30) * .15 : 0; const sw = Math.sin(t * 3) * .05; return { ...LIE, rz: spin, hd: -.9 + bonkK, aL: 2.9 + sw, aR: 2.8 - sw }; }
  // s10+: sitting on the ground facing -x, back to the post, throwing the shoe over the shoulder (+x)
  const drift = t > tThrow ? (t - tThrow) * V_BON : 0;
  const SIT = { x: X_STOP + .55 - drift, y: SW_Y + .1, z: BZ, ry: -PI / 2, rx: 0, sp: .12, hL: 1.45, hR: 1.45, kL: 1.1, kR: .9, aL: .45, aR: .6, azL: .25, azR: .2, eL: .8, eR: 1.0, hd: .05 };
  const wind = eio(P(t, tThrow - .55, tThrow - .05)), rel = eo(P(t, tThrow - .05, tThrow + .25));
  return { ...SIT, sp: .12 - .25 * wind + .3 * rel * (1 - P(t, tThrow + .6, tThrow + 1.4)), aR: .6 + 2.2 * wind - 3.6 * rel * 0 + (-.4) * rel, eR: 1.0 - .7 * wind + .2 * rel, azR: .2 + .3 * wind, hd: .05 - .2 * wind };
}
function shoeState(t) { // the right shoe leaves the foot at the throw
  if (t < tThrow) return null;
  const hand = V(X_STOP + .45, SW_Y + 1.2, BZ - .15), tt = t - tThrow; const vx = V_SHOE * .92, vy = 3.2;
  const y = hand.y + vy * tt - 4.9 * tt * tt; const tLandS = (vy + Math.sqrt(vy * vy + 4 * 4.9 * (hand.y - SW_Y - .05))) / 9.8;
  if (tt < tLandS) return { p: V(hand.x + vx * tt, y, hand.z), r: tt * 14 };
  return { p: V(hand.x + vx * tt, SW_Y + .05, hand.z), r: tLandS * 14 };
}
// car timeline
const tCar0 = T('s4') - .2, CAR_V = 13, CAR_Z0 = -40, Z_HIT = 3.3;
const tHit = tCar0 + (Z_HIT - CAR_Z0) / CAR_V;
function carZ(t) { if (t < tHit) return CAR_Z0 + (t - tCar0) * CAR_V; const u = t - tHit; return Z_HIT + 1.75 * (1 - Math.exp(-u * 7.4)) - .3 * Math.max(0, u - .35); }
function boxState(b, t) {
  if (t < tHit + .04) return { p: b.p0.clone(), ry: b.ry0, rx: 0 };
  const u = t - tHit - .04, g = 9.8, y0 = b.p0.y, yG = SW_Y + b.s * .4;
  const tl = (b.v.y + Math.sqrt(b.v.y * b.v.y + 2 * g * (y0 - yG))) / g;
  const vz = b.v.z, zClamp = z => Math.min(z, 7.3 - b.s / 2);
  if (u < tl) return { p: V(b.p0.x + b.v.x * u, y0 + b.v.y * u - .5 * g * u * u, zClamp(b.p0.z + vz * u)), ry: b.ry0 + b.w * u, rx: b.w * u * .7 };
  const sl = u - tl; // landed: keep sliding and spinning (no friction!)
  return { p: V(b.p0.x + b.v.x * u, yG, zClamp(b.p0.z + vz * tl + vz * .5 * sl)), ry: b.ry0 + b.w * u, rx: Math.round(b.w * tl * .7 / (PI / 2)) * PI / 2 };
}
// sign timeline
const tScrew = [0, 1, 2, 3].map(i => Wd('s7', 'parafuso') + .1 + i * .25), tSignFall = Wd('s7', 'despenca') - .05;
function signState(t) {
  const hang = P(t, tScrew[1] + .2, tSignFall); // after top-right screw leaves, swings on left screws
  if (t < tSignFall) return { p: V(0, 3.55, .14), rz: -.05 * hang, rx: 0 };
  const u = t - tSignFall, y0 = 3.55, yG = .04 - 0 + .53;
  const tl = Math.sqrt(2 * (y0 - .06) / 9.8);
  if (u < tl) return { p: V(.2 * u, y0 - 4.9 * u * u, .14 + .9 * u), rz: -.05 - .9 * eo(u / tl), rx: -1.2 * ei(u / tl) };
  const s = u - tl; return { p: V(.2 * u + .35 * s, .06, .14 + .9 * tl + .35 * s * .3), rz: -.95, rx: -PI / 2 };
}

// labels
label('PÉ EMPURRA', () => bon.parts.ftR.getWorldPosition(V()).add(V(-.35, .25, 0)), Wd('s2', 'empurra') - .05, T('s3') - .05, { cls: 'red', rot: -5 });
label('ATRITO = 0', () => bon.parts.ftL.getWorldPosition(V()).add(V(.5, .45, 0)), Wd('s2', 'escorrega') - .05, T('s3') - .05, { big: true, rot: 4 });
label('BONK!', () => V(POST_X, SW_Y + .9, BZ), tBonk, Math.min(tBonk + 1.2, T('s4') - .05), { rot: 8 });
label('QUERIA VIRAR', () => V(XS + 7.5, 0, -2), Wd('s4', 'curva') - .05, T('s5') - .1, { cls: 'blue', rot: -3 });
label('RETO', () => V(XS - 1.6, 0, 3.5), Wd('s4', 'reto') - .05, T('s5') - .1, { big: true, rot: 4 });
label('SOLA DO TÊNIS', wp('micro', -3.5, 3.0, 2), T('s5') + .3, Wd('s5', 'montanhas') - .1, { cls: 'blue', rot: -3 });
label('CHÃO', wp('micro', 4, -2.2, 2), T('s5') + .3, Wd('s5', 'montanhas') - .1, { cls: 'blue', rot: 3 });
label('MONTANHAS', wp('micro', 0, 2.6, 2), Wd('s5', 'montanhas') - .05, Wd('s5', 'átomos') - .15, { big: true });
label('ÁTOMOS GRUDAM', () => (contacts.length ? V(1000 + contacts[Math.floor(contacts.length / 2)][0], contacts[Math.floor(contacts.length / 2)][1] + 1.25, 2.2) : V(1000, 1, 2)), Wd('s5', 'átomos') - .05, Wd('s5', 'acabou') - .1, { rot: -4 });
label('SOLTOU!', () => V(1000 + (contacts.length ? contacts[Math.floor(contacts.length / 2)][0] : 0) + 2.2, 0, 2.2), Wd('s5', 'acabou') + .05, T('s6') - .1, { big: true, cls: 'red', rot: 5 });
label('NÓ', wp('shoe', 0, 6.4, -2.2), Wd('s6', 'nó') - .05, T('s7') - .1, { big: true, rot: -6 });
label('PARAFUSO', () => V(PAD_X + 1.95, 3.55 + .38 + .55, -7.2), Wd('s7', 'parafuso') - .05, tSignFall - .1, { rot: 4 });
label('FIO', wp('fabric', -1.2, 1.2, 0), Wd('s8', 'fio') - .05, T('s9') - .1, { big: true, rot: -5 });
label('ARCO', () => bowG.getWorldPosition(V()).add(V(-.3, .35, 0)), Wd('s9', 'arco') - .05, T('s10') - .1, { rot: -4 });
label('MUDO', () => V(VIO_X + .25, 2.35, -6.2), Wd('s9', 'mudo') - .05, T('s10') - .1, { big: true, cls: 'red', rot: 5 });
label('10 m/s', () => { const s = shoeState(Math.max(tThrow, curT)); return s ? s.p.clone().add(V(0, .35, 0)) : V(); }, tThrow + .15, tThrow + 1.6, { rot: -4 });
label('0,07 m/s', () => bon.root.getWorldPosition(V()).add(V(-.1, .95, 0)), tThrow + .6, T('s11') - .1, { cls: 'blue', rot: 4 });
let curT = 0;

const DOFK = { street: 1, micro: 1, shoe: 1, fabric: 1 }, DOFA = { street: .0007, micro: .0012, shoe: .0011, fabric: .0016 };
const arrowPush = arrowMesh('#ff4a3a', .9, ST), arrowFric = arrowMesh('#3dff7a', .9, ST), arrowShoe = arrowMesh('#ffd21f', .9, ST), arrowBon = arrowMesh('#7fe3ff', .5, ST);
const xMark = new THREE.Group(); ST.add(xMark); for (const r of [PI / 4, -PI / 4]) { const b = mk(BOX(.5, .09, .01), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2e4d').multiplyScalar(1.4), toneMapped: false, depthTest: false }), 0, 0, 0, xMark, false); b.rotation.z = r; b.renderOrder = 11; }

// ===================================================================================== state
function setState(t) {
  curT = t;
  const ln = lineOf(t), sn = SHOT[ln];
  for (const k in sets) sets[k].visible = k === sn;
  const u = P(t, T(ln), (IDS.indexOf(ln) < IDS.length - 1 ? T(IDS[IDS.indexOf(ln) + 1]) : DUR)); // progress in shot
  sky.visible = sn === 'street'; scene.fog.near = sn === 'street' ? 40 : 1e5; scene.fog.far = sn === 'street' ? 160 : 2e5;
  hemi.intensity = 1.0; sun.intensity = 3.4; keyLight.intensity = 0; rimLight.intensity = 0; scene.environmentIntensity = .55;
  [microKey, microRim, shoeKey, fabKey, fabRim].forEach(l => l.intensity = 0);
  let ext = 9;

  // ---------------- STREET world (always simulated) ----------------
  if (sn === 'street') {
    const tR = .12; const r = Math.max(0, (t - tR) * 22); rippleU.r.value = r; rippleU.amt.value = t < tR ? 0 : Math.max(0, 1 - (t - tR) / 3.2) + .0;
    const gloss = eo(P(t, tR + .1, tR + 1.4));
    for (const m of groundMats) { m.roughness = lerp(.9, .5, gloss); m.clearcoat = gloss; m.clearcoatRoughness = .04; }
    // Boneco
    applyPose(bon, bonecoPose(t));
    const ss = shoeState(t); bon.parts.shoeR.visible = !ss; thrownShoe.visible = !!ss;
    if (ss) { thrownShoe.position.copy(ss.p); thrownShoe.rotation.set(ss.r, .3, ss.r * .4); }
    // can: slides toward the road after the ripple, drops off the curb and keeps sliding
    { const t0 = tR + .25, v = .32; const zc = -5.1 + Math.max(0, t - t0) * v; let y = SW_Y + .06; const zCurb = -4.05; let z = zc;
      if (zc > zCurb) { const tt = (zc - zCurb) / v; y = Math.max(.06, SW_Y + .06 - 4.9 * tt * tt); }
      can.position.set(1.6, y, Math.min(z, 3.92)); can.rotation.set(0, t * .3, 0); }
    // car + boxes
    carG.position.set(XS, 0, carZ(t)); carG.rotation.y = 0;
    const steerA = .5 * eo(P(t, Wd('s4', 'curva') - .9, Wd('s4', 'curva') - .3));
    wheels.forEach(w => { w.steer.rotation.y = w.front ? steerA : 0; w.wg.rotation.x = (t < tHit ? (t - tCar0) * CAR_V : (tHit - tCar0) * CAR_V) / .34; });
    brakeL.material.color.set(t > Wd('s4', 'freia') - .1 ? '#ff2a1a' : '#550000'); brakeL.material.color.multiplyScalar(t > Wd('s4', 'freia') - .1 ? 2 : 1);
    boxes.forEach(b => { const s = boxState(b, t); b.m.position.copy(s.p); b.m.rotation.set(s.rx, s.ry, 0); });
    const dk = P(t, Wd('s4', 'curva') - .4, Wd('s4', 'curva') + .3);
    dashes.forEach((d, i) => { const a = d.userData.u * PI / 2, R = 6; const uu = d.userData.u * 1.4; if (uu <= 1) { const a2 = uu * PI / 2; d.position.set(XS + (1 - Math.cos(a2)) * 5, .06, -6.5 + Math.sin(a2) * 4.5); d.rotation.y = -Math.atan2(4.5 * Math.cos(a2), 5 * Math.sin(a2) + 1e-4); } else { d.position.set(XS + 5 + (uu - 1) * 10, .06, -2); d.rotation.y = 0; } d.visible = ln === 's4' && d.userData.u < dk * 1.05; });
    const sk = P(t, Wd('s4', 'reto') - .3, Wd('s4', 'reto') + .3); straight.visible = ln === 's4' && sk > 0; straight.scale.z = Math.max(.01, 15 * sk); straight.position.set(XS, .07, -10 + 7.5 * sk);
    // sign + screws
    signState(t); { const s = signState(t); signG.position.copy(s.p); signG.rotation.set(s.rx, 0, s.rz); }
    screws.forEach((sc, i) => { const k = P(t, tScrew[i], tScrew[i] + .35); sc.g.position.set(screwPos[i][0] + (i % 2 ? .2 : -.2) * k * 0, 3.55 + screwPos[i][1] - 3.5 * ei(P(t, tScrew[i] + .35, tScrew[i] + .9)), .19 + .28 * eo(k)); sc.g.rotation.z = k * 14; sc.g.visible = t < tScrew[i] + 1.0; });
    // violinist + bow
    const bowing = ln === 's9' ? Math.sin((t - T('s9')) * 3.2) : 0;
    applyPose(vio, { x: VIO_X, y: .95 + SW_Y, z: -6.4, ry: -.25, aL: 1.3, azL: .3, eL: .5, aR: .95, azR: .15 + bowing * .25, eR: 1.45, hd: .25, sp: .04 });
    vio.root.updateMatrixWorld(true);
    violin.position.set(VIO_X + .2, 1.55, -6.16); violin.rotation.set(-.15, .55, -.6);
    bowG.position.set(VIO_X + .02 + bowing * .2, 1.6, -6.0); bowG.rotation.set(0, .2, .1);
    const mute = P(t, Wd('s9', 'mudo') - .2, Wd('s9', 'mudo') + .4);
    vibGlow.material.opacity = ln === 's9' ? .0 + .35 * (1 - mute) * (Math.abs(bowing) > .1 ? 1 : .3) : 0;
    vibGlow.scale.y = 1 + 2 * (1 - mute) * (.5 + .5 * Math.sin(t * 90));
    graphM.visible = ln === 's9'; if (ln === 's9') { graph.draw(t, mute); graphM.position.set(VIO_X - .42, 1.88, -5.6); graphM.lookAt(camera.position); graphM.scale.setScalar(.75 * pop(t, T('s9') + .4, .5)); }
    // dust
    for (let i = 0; i < 160; i++) { const b = dustBase[i]; dustS.pos.set([b[0] + Math.sin(t * .3 + b[3]) * .5 + t * .05, b[1] + Math.sin(t * .5 + b[3] * 2) * .3, b[2]], i * 3); } dustS.g.attributes.position.needsUpdate = true;
    // bonk stars
    bonkStars.forEach((s, i) => { const k = P(t, tBonk, tBonk + 1.1); s.visible = k > 0 && k < 1 && ln === 's3'; const a = i / 5 * TAU + t * 5; s.position.set(POST_X - .35 + Math.cos(a) * .25, SW_Y + .45 + Math.sin(t * 7 + i) * .04, BZ + Math.sin(a) * .25); s.rotation.y = t * 6; });
    // arrows (s2, s10)
    arrowPush.visible = arrowFric.visible = xMark.visible = false; arrowShoe.visible = arrowBon.visible = false;
    if (ln === 's2') {
      const fR = bon.parts.ftR.getWorldPosition(V()), fL = bon.parts.ftL.getWorldPosition(V());
      const kp = pop(t, Wd('s2', 'empurra') - .1, .35); arrowPush.visible = kp > .01; arrowPush.position.set(fR.x + .75, SW_Y + .12, BZ + .35); arrowPush.rotation.set(0, PI, 0); arrowPush.scale.setScalar(kp);
      const kf = pop(t, Wd('s2', 'chão') - .1, .35); arrowFric.visible = kf > .01; arrowFric.position.set(fR.x + .1, SW_Y + .32, BZ + .35); arrowFric.rotation.set(0, 0, 0); arrowFric.scale.setScalar(kf * (1 - .6 * P(t, Wd('s2', 'escorrega'), Wd('s2', 'escorrega') + .3)));
      arrowFric.material.opacity = 1 - .7 * P(t, Wd('s2', 'escorrega'), Wd('s2', 'escorrega') + .3);
      const kx = pop(t, Wd('s2', 'escorrega') - .05, .3); xMark.visible = kx > .01; xMark.position.set(fR.x + .55, SW_Y + .32, BZ + .37); xMark.scale.setScalar(kx);
    }
    if (ln === 's10' && t > tThrow + .1) {
      const ss2 = shoeState(t); const ka = pop(t, tThrow + .1, .3); arrowShoe.visible = !!ss2; if (ss2) { arrowShoe.position.copy(ss2.p).add(V(.25, 0, .25)); arrowShoe.rotation.set(0, 0, 0); arrowShoe.scale.setScalar(ka); }
      const kb = pop(t, tThrow + .5, .3); const bp = bon.root.getWorldPosition(V()); arrowBon.visible = kb > .01; arrowBon.position.set(bp.x - .3, SW_Y + .6, BZ + .4); arrowBon.rotation.set(0, PI, 0); arrowBon.scale.setScalar(kb);
    }

    // ---- cameras ----
    const hand = (a, b) => V((fbm(t * .7, a) - .5) * .12, (fbm(t * .6, b) - .5) * .09, 0);
    if (ln === 's1') {
      const k = eio(P(t, 0, T('s2')));
      setCam(V(lerp(1.6, .9, k), lerp(1.55, 1.3, k), lerp(1.4, -1.3, k)).add(hand(1, 2)), V(.1, lerp(1.0, .95, k), BZ), lerp(46, 42, k));
    } else if (ln === 's2') {
      setCam(V(lerp(-.2, .4, u), 1.0, -1.2).add(hand(3, 4)), V(.15, .85, BZ), 44);
    } else if (ln === 's3') {
      const bx = bon.root.position.x; setCam(V(bx - 1.2 + u * .4, 3.6 - u * .5, -2.7), V(bx + .55, .1, BZ + .1), 46);
    } else if (ln === 's4') {
      { const lz = lerp(-13, 2.5, eio(P(t, T('s4'), tHit + .4))); setCam(V(XS + lerp(9, 6, u), lerp(19, 17, u), lz + 13), V(XS + 1, 0, lz), 48); } ext = 26;
    } else if (ln === 's7') {
      const k = eio(u); setCam(V(PAD_X + lerp(1.6, .8, k), lerp(2.2, 1.9, k), lerp(1.8, 1.2, k)).add(hand(5, 6)), V(PAD_X + .1, lerp(2.3, 1.2, P(t, tSignFall - .2, tSignFall + .8)), -7.3), 50);
    } else if (ln === 's9') {
      setCam(V(VIO_X + lerp(.6, .3, u), 1.6, lerp(-2.3, -2.6, u)).add(hand(7, 8)), V(VIO_X - .2, 1.3, -6.3), 46);
    } else if (ln === 's10') {
      const k = eio(P(t, tThrow, tThrow + 1.6)); const bx = bon.root.position.x;
      setCam(V(lerp(bx + .5, bx + 1.0, k), lerp(1.15, 1.6, k), lerp(-2.4, -1.4, k)).add(hand(9, 10)), V(lerp(bx + .25, bx + .9, k), .2, BZ), lerp(44, 50, k));
    } else if (ln === 's11') {
      const k = eio(u); setCam(V(lerp(3.5, 2.5, k), lerp(2.5, 10, k), lerp(-1.5, 5, k)), V(lerp(3, 4.5, k), lerp(.5, 0, k), lerp(-5.5, -5.2, k)), lerp(50, 56, k)); ext = 14;
    }
    aimSun(V(cam.l.x, 0, cam.l.z), ext);
  }

  // ---------------- MICRO ----------------
  if (sn === 'micro') {
    const O = 1000; hemi.intensity = .35; sun.intensity = 0; microKey.intensity = 120; microRim.intensity = 260; scene.environmentIntensity = .25;
    const tA = Wd('s5', 'átomos'), tGo = Wd('s5', 'acabou');
    const slide = t > tGo ? (t - tGo) * 2.2 + .6 * ei(P(t, tGo - .05, tGo + .4)) : 0;
    soleG.position.set(slide, .015 * Math.sin(t * 40) * P(t, tGo, tGo + .2) * (1 - P(t, tGo + .2, tGo + .8)) + .12 * eo(P(t, tGo, tGo + .3)), 0);
    const kb = eo(P(t, tA - .1, tA + .5));
    bonds.forEach((b, i) => { const pa = b.userData.a.position, pb = b.userData.b.getWorldPosition(V()).sub(MI.position); const brk = P(t, tGo - .05 + (b.userData.ci % 3) * .05, tGo + .1 + (b.userData.ci % 3) * .05);
      const len = Math.max(.01, pb.y - pa.y); b.position.set(pa.x, (pa.y + pb.y) / 2, 2.15); b.scale.set(1, len, 1); b.visible = kb > .01 && brk < 1; b.scale.x = b.scale.z = kb * (1 + .4 * Math.sin(t * 20 + i)) * (1 - brk); });
    microAtoms.forEach((a, i) => { a.scale.setScalar(.001 + kb * (1 + .08 * Math.sin(t * 18 + i * 1.7))); });
    for (let i = 0; i < 140; i++) { const b = microDustB[i]; microDust.pos.set([b[0] + Math.sin(t * .4 + b[3]) * .6, b[1] + Math.sin(t * .3 + b[3]) * .5, b[2]], i * 3); } microDust.g.attributes.position.needsUpdate = true;
    const bk = P(t, tGo, tGo + 1.0); breakSparks.p.visible = bk > 0 && bk < 1; for (let i = 0; i < 120; i++) { const b = bsB[i]; const c = contacts[b[0]] || [0, 0]; const rr = bk * b[3] * 1.3; breakSparks.pos.set([c[0] + Math.cos(b[2]) * rr, c[1] + Math.sin(b[2]) * rr, 2.3], i * 3); } breakSparks.g.attributes.position.needsUpdate = true; breakSparks.p.material.opacity = .9 * (1 - bk);
    const cc = contacts.length ? contacts[Math.floor(contacts.length / 2)] : [0, 0];
    const zin = eio(P(t, tA - .5, tA + .4)), zout = eio(P(t, Wd('s5', 'atrito', 1) - .2, tGo + .3));
    const k1 = eio(P(t, T('s5'), Wd('s5', 'montanhas') + .4));
    const cy = cc[1]; const far = V(O + 0, lerp(cy - .6, cy - 1.0, k1), lerp(28, 24, k1)), near = V(O + cc[0] + .3, cy - .05, 5.2);
    const p = lerpV(lerpV(far, near, zin), V(O + cc[0] + 2.5, cy - .8, 14), zout), l = lerpV(lerpV(V(O, cy - 3.2, 0), V(O + cc[0], cy - .35, 2), zin), V(O + cc[0] + 2.2, cy - 1.6, 1.5), zout);
    setCam(p, l, 40); aimSun(l, 20);
  }

  // ---------------- SHOE ----------------
  if (sn === 'shoe') {
    const O = 2000; hemi.intensity = 1.3; sun.intensity = 2.6; shoeKey.intensity = 35; sky.visible = false; scene.background = new THREE.Color('#1a1a1e');
    const tU = Wd('s6', 'desamarra') - .1; const raw = P(t, tU, tU + 2.2); const uu = eio(raw) * .85 + .15 * (Math.floor(raw * 6) / 6);
    drawBow(cl(uu));
    const k = eio(u); setCam(V(O + lerp(5.2, 4.2, k), lerp(9.8, 9.0, k), lerp(5.2, 4.0, k)), V(O + 0, 3.5, -2.4), 38);
  } else scene.background = null;

  // ---------------- FABRIC ----------------
  if (sn === 'fabric') {
    const O = 3000; hemi.intensity = .5; sun.intensity = 1.6; fabKey.intensity = 140; fabRim.intensity = 120; scene.environmentIntensity = .35;
    const tF = Wd('s8', 'sem') - .4; const k = eio(P(t, tF, tF + 2.2));
    wefts.forEach((m, j) => { const dir = j % 2 ? 1 : -1; m.position.set((j - NW / 2 + .5) * SP * (1 + .55 * k), .08 * k * Math.sin(j * 2.1), dir * k * (4 + (j * 7 % 5) * 2.6)); });
    warps.forEach((m, i) => { m.position.set(-(i % 2 ? 1 : -1) * k * (1.5 + (i * 3 % 4) * 2.2), -.05 * k, (i - NW / 2 + .5) * SP * (1 + .45 * k)); });
    for (let i = 0; i < 200; i++) { const b = fuzzB[i]; fuzz.pos.set([b[0] + Math.sin(t * .5 + b[3]) * .3, b[1] + Math.sin(t * .7 + b[3]) * .2, b[2]], i * 3); } fuzz.g.attributes.position.needsUpdate = true;
    const kc = eio(u); setCam(V(O + lerp(3.2, 2.2, kc), lerp(6.8, 9.5, kc), lerp(5.2, 6.5, kc)), V(O + .2, 0, lerp(.4, .2, kc)), lerp(42, 50, kc)); aimSun(V(O, 0, 0), 12);
  }

  // ------------- whip / dive -------------
  let whip = 0, blur = 0, flash = 0;
  for (const c of CUTS) { const d = t - c.t, k = 1 - Math.abs(d) / .17; if (k <= 0) continue; if (c.k === 'whip') { const e = k * k; whip += (d < 0 ? 1 : -1) * c.d * e * .55; blur = Math.max(blur, e); } else { flash = Math.max(flash, k * k); blur = Math.max(blur, k * .4); } }
  const dir = cam.l.clone().sub(cam.p); dir.applyAxisAngle(V(0, 1, 0), whip); cam.l.copy(cam.p).add(dir);
  camera.position.copy(cam.p);
  dofPass.uniforms.focus.value = cam.p.distanceTo(cam.l) * (DOFK[sn] ?? 1); dofPass.uniforms.aperture.value = DOFA[sn] ?? .0008; grain.uniforms.seed.value = Math.floor(t * 60) % 997;
  camera.fov = cam.fov; camera.updateProjectionMatrix(); camera.lookAt(cam.l);
  blurPass.uniforms.amount.value = blur * .09; flashEl.style.opacity = (flash * .85).toFixed(3);
  sky.position.copy(camera.position);
}

function timerAt(t) {
  let rem = Math.max(0, 60 - t); if (rem < .25) rem = 0;
  const s = Math.floor(rem + 1e-6), d = Math.floor((rem - s) * 10 + 1e-6);
  tMain.textContent = s >= 60 ? '1:00' : `0:${String(s).padStart(2, '0')}`; tDec.textContent = `.${s >= 60 ? 0 : d}`;
  const slam = t < .45 ? .55 + .45 * back(P(t, 0, .45)) : 1;
  const low = rem <= 5.0 ? 1 + .06 * Math.max(0, Math.cos((rem % 1) * TAU)) * (rem > 0 ? 1 : 0) : 1;
  const back2 = rem <= 0 ? 1 : 0;
  timerEl.style.transform = `translateX(-50%) scale(${(slam * low).toFixed(3)})`;
  tMain.style.color = back2 ? '#2fe36b' : '#ff3b30'; tDec.style.color = tMain.style.color;
  tLab.textContent = back2 ? 'ATRITO VOLTOU' : 'SEM ATRITO'; tLab.className = back2 ? 'back' : '';
}

function uiAt(t) {
  timerAt(t);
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
    const x2 = cl(x, lw / 2 + 50, W - lw / 2 - 150), y2 = cl(y, 470, 1060);
    l.el.style.transform = `translate(${x2.toFixed(1)}px,${y2.toFixed(1)}px) translate(-50%,-50%) rotate(${l.rot}deg) scale(${Math.max(s, 0).toFixed(3)})`;
  }
}

let autoHidden = [];
function hideCollapsed() {
  for (const o of autoHidden) o.visible = true; autoHidden = [];
  scene.traverseVisible(o => { if (o !== scene && !o.isSprite && Math.min(Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z)) < .003) { o.visible = false; autoHidden.push(o); } });
}
const isNoAO = o => o.isSprite || o.isPoints || (o.material && !Array.isArray(o.material) && (o.material.transparent || o.material.isShaderMaterial || o.material.isMeshBasicMaterial));
const _gtaoRender = gtao.render.bind(gtao);
gtao.render = (...a) => { const hid = []; scene.traverseVisible(o => { if (isNoAO(o)) hid.push(o); }); hid.forEach(o => o.visible = false); _gtaoRender(...a); hid.forEach(o => o.visible = true); };
window.renderAt = t => { setState(t); hideCollapsed(); uiAt(t); composer.render(); };
// overlay mode: only the timer, transparent page (for the last 2 s over the zuum. closing)
window.overlayAt = t => { document.body.classList.add('ovl'); document.documentElement.style.background = 'transparent'; timerAt(t); const k = t - 58; timerEl.style.top = '110px'; timerEl.style.transform = `translateX(-50%) scale(${(.62 * (k < .2 ? back(k / .2) : 1) * (60 - t < .25 ? 1 + .25 * Math.exp(-(t - 59.75) * 12) : 1)).toFixed(3)})`; };
window.DURATION = DUR;
await document.fonts.load('900 100px Inter');
window.renderAt(0);
window.READY = true;
