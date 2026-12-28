// Base da série "60 segundos sem": renderer realista (IBL, GTAO, bloom, DOF, grão), o Boneco, cronômetro, legendas e rótulos.
// Tudo é função pura do tempo t. Cada episódio define window.CFG no index.html e os próprios cenários em scene.js.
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
const CFG = window.CFG;
const skyMat = (o = {}) => new THREE.ShaderMaterial({
  uniforms: { top: { value: new THREE.Color(o.top || CFG.sky.top) }, hor: { value: new THREE.Color(o.hor || CFG.sky.hor) }, gnd: { value: new THREE.Color(o.gnd || CFG.sky.gnd) }, sunDir: { value: V(...CFG.sky.sunDir).normalize() }, sunCol: { value: new THREE.Color(CFG.sky.sunCol) }, sunK: { value: CFG.sky.sunK ?? 1 }, cloud: { value: CFG.sky.cloud ?? 0 }, cloudCol: { value: new THREE.Color(CFG.sky.cloudCol || '#ffffff') }, cloudDark: { value: new THREE.Color(CFG.sky.cloudDark || '#9aa7b5') }, tm: { value: 0 } },
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vp;void main(){vp=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform vec3 top,hor,gnd,sunDir,sunCol,cloudCol,cloudDark;uniform float sunK,cloud,tm;varying vec3 vp;
  float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
  void main(){vec3 d=normalize(vp);float h=clamp(d.y,0.,1.);vec3 c=mix(hor,top,pow(h,.55));
  float s=max(dot(d,sunDir),0.);c+=sunCol*(pow(s,900.)*10.+pow(s,14.)*.35)*sunK;
  if(cloud>0.&&d.y>.015){vec2 q=d.xz/(d.y+.16)*1.25+vec2(tm*.01,0.);float n=fb(q),n2=fb(q+vec2(.12,.08));float a=smoothstep(1.-cloud,1.-cloud+.28,n)*smoothstep(.015,.16,d.y);
    vec3 cc=mix(cloudCol,cloudDark,clamp((n2-.35)*1.7,0.,1.));cc+=sunCol*pow(s,8.)*.3*sunK;c=mix(c,cc,a);}
  c=mix(c,gnd,clamp(-d.y*6.,0.,1.));gl_FragColor=vec4(c,1.);}`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), skyMat()); scene.add(sky);
const pmrem = new THREE.PMREMGenerator(renderer);
function envFrom(meshes, blur = .02) { const es = new THREE.Scene(); meshes.forEach(m => es.add(m)); return pmrem.fromScene(es, blur).texture; }
const skyEnv = envFrom([new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), skyMat())]);
// studio env for the dark macro sets: soft boxes on black
const softbox = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); return m; };
const studioEnv = envFrom([new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({ color: '#10161f', side: THREE.BackSide })), softbox('#ffffff', 9, 14, 8, -12, 16, 12), softbox('#9fd0ff', 6, 6, 18, 18, 4, -6), softbox('#ffd9b0', 4, 10, 6, -16, -2, -10)]);
scene.environment = skyEnv; scene.environmentIntensity = .6;
scene.fog = new THREE.Fog(new THREE.Color(CFG.fog || '#cfd8e0'), 40, 160);
const hemi = new THREE.HemisphereLight(CFG.hemi?.[0] || '#dfe9f5', CFG.hemi?.[1] || '#6a6a50', 1.0); scene.add(hemi);
const sun = new THREE.DirectionalLight(CFG.sunLight || '#fff4e0', 3); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 160 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 5; scene.add(sun); scene.add(sun.target);
const SUN_OFF = V(...CFG.sky.sunDir).normalize().multiplyScalar(60);
function aimSun(p, ext = 10, off = SUN_OFF) { sun.position.copy(p).add(off); sun.target.position.copy(p); sun.target.updateMatrixWorld(); const c = sun.shadow.camera; if (c.right !== ext) { c.left = c.bottom = -ext; c.right = c.top = ext; c.updateProjectionMatrix(); } sun.shadow.normalBias = ext * .003; }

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
function makeDummy(bodyMat, headMat, topMat, o = {}) {
  const root = G(); root.rotation.order = 'YXZ';
  const parts = {};
  mk(RBOX(.34, .18, .2, .07), o.pants || (topMat === hoodieMat ? M('#22324e', { roughness: .85 }) : M('#3a3a40')), 0, 0, 0, root); // pelvis / shorts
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
    mk(CAP(.045 + (o.fore ? .008 : 0), .18), o.fore || bodyMat, 0, -.13, 0, el);
    const hand = mk(SPH(.055, 14, 10), bodyMat, 0, -.3, 0, el); hand.scale.set(.8, 1.1, .6); parts[sd < 0 ? 'handL' : 'handR'] = hand;
    const hip = G(root); hip.position.set(sd * .1, -.06, 0); parts[sd < 0 ? 'hipL' : 'hipR'] = hip;
    mk(CAP(.075 + (o.legs ? .008 : 0), .3), o.legs || bodyMat, 0, -.22, 0, hip);
    const kn = G(hip); kn.position.set(0, -.45, 0); parts[sd < 0 ? 'knL' : 'knR'] = kn;
    mk(SPH(.065, 14, 10), jointMat, 0, 0, 0, kn);
    mk(CAP(.06 + (o.shins ? .012 : 0), .3), o.shins || bodyMat, 0, -.22, 0, kn);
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

const labs = [];
function label(text, posFn, t0, t1, opts = {}) { const el = document.createElement('div'); el.className = 'lab' + (opts.big ? ' big' : '') + (opts.cls ? ' ' + opts.cls : ''); el.textContent = text; document.getElementById('labs').appendChild(el); labs.push({ el, posFn: typeof posFn === 'function' ? posFn : () => posFn, t0, t1, rot: opts.rot ?? -4 }); }
const capEl = document.getElementById('capw'), flashEl = document.getElementById('flash');
const tMain = document.getElementById('tmain'), tDec = document.getElementById('tdec'), timerEl = document.getElementById('timer'), tLab = document.getElementById('tlab');
const allWords = NARR.lines.flatMap(l => l.words.map((w, i) => ({ ...w, end2: i < l.words.length - 1 ? l.words[i + 1].start : l.end + .12 })));
const cam = { p: V(0, 0, 10), l: V(), fov: 50 };
function setCam(p, l, fov = 50) { cam.p.copy(p); cam.l.copy(l); cam.fov = fov; }
const wp = (set, x, y, z) => () => V(sets[set].position.x + x, y, z);

// whip / dive transitions, applied after each scene sets the camera
function finishCam(t, cuts, dof = {}) {
  let whip = 0, blur = 0, flash = 0;
  for (const c of cuts) { const d = t - c.t, k = 1 - Math.abs(d) / .17; if (k <= 0) continue; if (c.k === 'whip') { const e = k * k; whip += (d < 0 ? 1 : -1) * c.d * e * .55; blur = Math.max(blur, e); } else { flash = Math.max(flash, k * k); blur = Math.max(blur, k * .4); } }
  const dir = cam.l.clone().sub(cam.p); dir.applyAxisAngle(V(0, 1, 0), whip); cam.l.copy(cam.p).add(dir);
  camera.position.copy(cam.p); camera.up.set(Math.sin(cam.roll || 0), Math.cos(cam.roll || 0), 0);
  dofPass.uniforms.focus.value = dof.focus ?? cam.p.distanceTo(cam.l); dofPass.uniforms.aperture.value = dof.ap ?? .0008; dofPass.uniforms.maxblur.value = dof.max ?? .006; grain.uniforms.seed.value = Math.floor(t * 60) % 997;
  camera.fov = cam.fov; camera.updateProjectionMatrix(); camera.lookAt(cam.l);
  blurPass.uniforms.amount.value = blur * .09; flashEl.style.opacity = (flash * .85).toFixed(3);
  sky.position.copy(camera.position); sky.material.uniforms.tm.value = t;
}
const handheld = (t, a = 1, k = 1) => V((fbm(t * .7, a) - .47) * .12 * k, (fbm(t * .6, a + 5.3) - .47) * .09 * k, (fbm(t * .5, a + 9.1) - .47) * .05 * k);
function timerAt(t) {
  let rem = Math.max(0, 60 - t); if (rem < .25) rem = 0;
  const s = Math.floor(rem + 1e-6), d = Math.floor((rem - s) * 10 + 1e-6);
  tMain.textContent = s >= 60 ? '1:00' : `0:${String(s).padStart(2, '0')}`; tDec.textContent = `.${s >= 60 ? 0 : d}`;
  const slam = t < .45 ? .55 + .45 * back(P(t, 0, .45)) : 1;
  const low = rem <= 5.0 ? 1 + .06 * Math.max(0, Math.cos((rem % 1) * TAU)) * (rem > 0 ? 1 : 0) : 1;
  const back2 = rem <= 0 ? 1 : 0;
  timerEl.style.transform = `translateX(-50%) scale(${(slam * low).toFixed(3)})`;
  tMain.style.color = back2 ? '#2fe36b' : '#ff3b30'; tDec.style.color = tMain.style.color;
  tLab.textContent = back2 ? CFG.back : CFG.label; tLab.className = back2 ? 'back' : '';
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
async function boot(setState) {
  window.renderAt = t => { setState(t); hideCollapsed(); uiAt(t); composer.render(); };
  // overlay mode: only the timer, transparent page (for the last 2 s over the zuum. closing)
  window.overlayAt = t => { document.body.classList.add('ovl'); document.documentElement.style.background = 'transparent'; timerAt(t); const k = t - 58; timerEl.style.top = '110px'; timerEl.style.transform = `translateX(-50%) scale(${(.62 * (k < .2 ? back(k / .2) : 1) * (60 - t < .25 ? 1 + .25 * Math.exp(-(t - 59.75) * 12) : 1)).toFixed(3)})`; };
  window.DURATION = DUR;
  await document.fonts.load('900 100px Inter');
  window.renderAt(0); window.READY = true;
}
export { THREE, RoundedBoxGeometry, NARR, L, IDS, S, Wd, DUR, T, lineOf, cl, P, eo, ei, eio, back, lerp, pop, rng, V, TAU, hash2, vnoise, fbm, lerpV, W, renderer, scene, camera, rt, composer, gtao, bloom, dofPass, blurPass, vig, grain, CFG, skyMat, sky, pmrem, envFrom, skyEnv, softbox, studioEnv, hemi, sun, SUN_OFF, aimSun, matCache, M, mk, G, BOX, RBOX, CYL, SPH, CAP, canvasTex, dynTex, softDot, glow, points, noiseTex, arrowMesh, sets, set, dummyYellow, dummyOrange, jointMat, knitTex, hoodieMat, hoodie2Mat, decalTex, headYellow, headOrange, soleMat, makeShoe, makeDummy, POSE0, mixPose, applyPose, labs, label, capEl, tMain, allWords, cam, setCam, wp, finishCam, handheld, timerAt, uiAt, hideCollapsed, isNoAO, _gtaoRender, boot, PI, E, flashEl, tDec, timerEl, tLab, H };
