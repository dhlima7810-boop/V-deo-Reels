// Como um avião voa — RASCUNHO REALISTA. Céu físico (Preetham), reflexos por PMREM, avião detalhado (fuselagem torneada,
// asas com perfil real, motores com pás), nuvens volumétricas em sprites, túnel de vento com fumaça e mapa de pressão,
// DOF + bloom + grão + grade. Tudo é função pura do tempo t (determinístico).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const NARR = await (await fetch('./narracao.json')).json();
const L = Object.fromEntries(NARR.lines.map(l => [l.id, l]));
const S = id => L[id].start, E = id => L[id].end;
const Wd = (id, w, n = 0) => { const ws = L[id].words.filter(x => x.w.toLowerCase().startsWith(w)); return (ws[n] || ws[0]).start; };
const DUR = NARR.duration;

// ---------- math ----------
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, b) => cl((t - a) / (b - a));
const eo = x => 1 - Math.pow(1 - x, 3), ei = x => x * x * x, eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = x => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const elastic = x => x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -9 * x) * Math.sin((x * 10 - .75) * 2.0944) + 1;
const lerp = (a, b, x) => a + (b - a) * x;
const pop = (t, a, d = .4) => t < a ? 0 : back(P(t, a, a + d));
const win = (t, a, b, f = .3) => t < a || t > b ? 0 : Math.min(eo(P(t, a, a + f)), 1 - ei(P(t, b - f, b)));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
function hash2(i, j) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, z) { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j; const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz); return lerp(lerp(hash2(i, j), hash2(i + 1, j), sx), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), sx), sz); }
function fbm(x, z, o = 5) { let s = 0, a = .5, f = 1; for (let k = 0; k < o; k++) { s += a * vnoise(x * f, z * f); a *= .5; f *= 2.03; } return s; }
const vlerp = (a, b, k) => a.clone().lerp(b, k);

// ---------- renderer / post ----------
const W = 1080, H = 1920;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .5;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, .25, 20000);
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 10, aperture: .002, maxblur: .006 }); bokeh.enabled = false; composer.addPass(bokeh);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .16, .5, .96); composer.addPass(bloom);
const blurPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 }, dir: { value: new THREE.Vector2(1, 0) } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float amount;uniform vec2 dir;varying vec2 vUv;
  void main(){ if(amount<.001){gl_FragColor=texture2D(tDiffuse,vUv);return;} vec4 c=vec4(0.);float tw=0.;
    for(int i=-8;i<=8;i++){float f=float(i)/8.;float w=1.-abs(f)*.6;c+=texture2D(tDiffuse,vUv+dir*f*amount)*w;tw+=w;} gl_FragColor=c/tw;}`
}); composer.addPass(blurPass);
composer.addPass(new OutputPass());
const gradePass = new ShaderPass({ // film look after tone mapping: warm grade, vignette, chromatic fringe, grain
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vig: { value: .32 }, grain: { value: .035 } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float time,vig,grain;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec2 d=vUv-.5;float r2=dot(d,d);vec2 off=d*r2*.012;
    vec3 c=vec3(texture2D(tDiffuse,vUv+off).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-off).b);
    float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,1.08); c=c*vec3(1.03,1.0,.96)+vec3(.012,.006,.0);
    c=pow(c,vec3(.98)); c*=1.-vig*smoothstep(.12,.62,r2*1.6);
    c+=(h(vUv*vec2(1080.,1920.)+fract(time*7.31)*91.)-.5)*grain; gl_FragColor=vec4(c,1.);}`
}); composer.addPass(gradePass);

// ---------- sky + environment ----------
const sky = new Sky(); sky.scale.setScalar(15000); scene.add(sky);
const skyU = sky.material.uniforms;
Object.assign(skyU.turbidity, { value: 6 }); skyU.rayleigh.value = 1.6; skyU.mieCoefficient.value = .006; skyU.mieDirectionalG.value = .85;
skyU.cloudCoverage.value = .32; skyU.cloudDensity.value = .45; skyU.cloudScale.value = .00018; skyU.cloudElevation.value = .55;
const sunV = new THREE.Vector3();
function setSun(elev, azim) { const ph = THREE.MathUtils.degToRad(90 - elev), th = THREE.MathUtils.degToRad(azim); sunV.setFromSphericalCoords(1, ph, th); skyU.sunPosition.value.copy(sunV); }
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene(); const envSky = new Sky(); envSky.scale.setScalar(1000); envScene.add(envSky);
function makeEnv(elev, azim) { setSun(elev, azim); envSky.material.uniforms.sunPosition.value.copy(sunV); for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) envSky.material.uniforms[k].value = skyU[k].value; envSky.material.uniforms.showSunDisc.value = 0; envSky.material.uniforms.cloudCoverage.value = 0; return pmrem.fromScene(envScene, 0, .1, 2000).texture; }
const ENV = { gold: makeEnv(9, 205), low: makeEnv(4, 200), day: makeEnv(22, 210) };
const tunnelEnvScene = new THREE.Scene(); { tunnelEnvScene.background = new THREE.Color('#1b1f27'); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(4), side: THREE.DoubleSide })); m.position.set(-50 + i * 20, 30, 0); m.rotation.x = Math.PI / 2; tunnelEnvScene.add(m); } }
ENV.tunnel = pmrem.fromScene(tunnelEnvScene, 0, .1, 500).texture;
scene.fog = new THREE.FogExp2('#e7c9a8', .0006);
const hemi = new THREE.HemisphereLight('#bcd3ff', '#6e5a44', .5); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd3a0', 4.2); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 400 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; scene.add(sun); scene.add(sun.target);
function aimSun(p) { sun.position.copy(p).addScaledVector(sunV, 150); sun.target.position.copy(p); sun.target.updateMatrixWorld(); }
const fill = new THREE.PointLight('#ffffff', 0, 60, 1.5); scene.add(fill);

// ---------- builders ----------
const G = (parent = scene) => { const g = new THREE.Group(); parent.add(g); return g; };
function mk(geo, mat, x = 0, y = 0, z = 0, parent = scene, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; }
const CYL = (rt, rb, h, s = 24, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const tx = new THREE.CanvasTexture(c); if (srgb) tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx; }
const PM = (o) => new THREE.MeshPhysicalMaterial({ roughness: .4, metalness: 0, ...o });
const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
const sets = {}; function set(name, x) { const g = G(); g.position.set(x, 0, 0); g.visible = false; sets[name] = g; return g; }
const O = n => sets[n].position;
const YL = '#FFD21F';

// ===================================================================================== CLOUDS (lit billboard puffs)
function puffTex(seed) {
  return canvasTex(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h), r = rng(seed); const ox = r() * 50, oz = r() * 50;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2); const d = Math.sqrt(dx * dx + dy * dy);
      const n = fbm(x / 34 + ox, y / 34 + oz, 5); let a = cl(1 - d * (1.05 - .45 * (n - .5) * 2)); a = Math.pow(a, .85) * cl(n * 1.6 - .1);
      const lit = cl(.62 + (-dy) * .3 + (n - .5) * .5); // brighter on top
      const i = (y * w + x) * 4; img.data[i] = 255 * lit; img.data[i + 1] = 250 * lit; img.data[i + 2] = 246 * lit; img.data[i + 3] = 255 * cl(a * 1.25);
    }
    g.putImageData(img, 0, 0);
  });
}
const PUFFS = [11, 12, 13, 14].map(puffTex);
const cloudMats = PUFFS.map(tx => new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: true, color: '#fff1e4' }));
function cloudBank(parent, cx, cy, cz, sx, sy, sz, n, size, seed, tint = '#fff1e4', shade = .78) {
  const r = rng(seed), g = G(parent); g.position.set(cx, cy, cz);
  for (let i = 0; i < n; i++) {
    const m = cloudMats[i % 4].clone(); const yy = (r() - .5) * sy; const k = cl(.5 + yy / sy);
    m.color.set(tint).multiplyScalar(lerp(shade, 1.05, k)); m.rotation = r() * TAU; m.opacity = .75 + r() * .25;
    const s = new THREE.Sprite(m); const sc = size * (.6 + r() * .8) * (1 - .3 * Math.abs(yy / sy));
    s.position.set((r() - .5) * sx, yy, (r() - .5) * sz); s.scale.set(sc, sc * .8, 1); g.add(s);
  }
  return g;
}
// "sea of clouds" floor: big plane with fbm shader, lit by sun direction
const seaMat = new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, sunDir: { value: sunV }, tint: { value: new THREE.Color('#ffe3c8') }, shadow: { value: new THREE.Color('#8f8aa6') }, fogC: { value: new THREE.Color('#f0d2b4') } },
  transparent: true, depthWrite: false,
  vertexShader: `varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float t;uniform vec3 sunDir,tint,shadow,fogC;varying vec3 wp;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
  void main(){vec2 p=wp.xz*.012+vec2(t*.004,0.);float d=fb(p);float d2=fb(p+vec2(.03,.02)*1.5+sunDir.xz*.02);
    float lit=clamp(.55+(d-d2)*6.,0.,1.2);vec3 c=mix(shadow,tint,lit)*mix(.75,1.05,d);
    float a=smoothstep(.32,.6,d);float dist=length(wp.xz-cameraPosition.xz);float f=1.-exp(-dist*.0009);
    c=mix(c,fogC,f);gl_FragColor=vec4(c,a*(1.-f*.2));}`
});

// ===================================================================================== AIRLINER
const NACA = (xc, m = .025, p = .4, tt = .12) => { const yt = 5 * tt * (.2969 * Math.sqrt(xc) - .126 * xc - .3516 * xc * xc + .2843 * xc ** 3 - .1036 * xc ** 4); const yc = xc < p ? m / (p * p) * (2 * p * xc - xc * xc) : m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * xc - xc * xc); return [yc + yt, yc - yt]; };
function liftingSurface({ span, root, tip, sweep, dihedral, thick = .12, camber = .025, NS = 16, NP = 28, x0 = 0, vertical = false, cuts = null }) {
  // airfoil loop around chord (LE at local x=0, aft toward -x); stations along +z (or +y if vertical)
  const pos = [], idx = [], ring = NP * 2;
  const af = []; for (let i = 0; i < NP; i++) { const xc = (1 - Math.cos(Math.PI * i / (NP - 1))) / 2; af.push([xc, NACA(xc, camber, .4, thick)[0]]); }
  for (let i = NP - 1; i >= 0; i--) { const xc = (1 - Math.cos(Math.PI * i / (NP - 1))) / 2; af.push([xc, NACA(xc, camber, .4, thick)[1]]); }
  for (let j = 0; j <= NS; j++) {
    const s = j / NS; const ch = lerp(root, tip, s); const le = x0 - sweep * s; const lift = Math.tan(dihedral) * span * s;
    for (const [xc, yc] of af) { const x = le - xc * ch, y = yc * ch; if (vertical) pos.push(x, span * s, y); else pos.push(x, y + lift, span * s); }
  }
  for (let j = 0; j < NS; j++) for (let i = 0; i < ring; i++) { const a = j * ring + i, b = j * ring + (i + 1) % ring, c = (j + 1) * ring + i, d = (j + 1) * ring + (i + 1) % ring; idx.push(a, c, b, b, c, d); }
  const base = pos.length / 3; for (const j of [0, NS]) { const cx = []; let sx = 0, sy = 0, sz = 0; for (let i = 0; i < ring; i++) { sx += pos[(j * ring + i) * 3]; sy += pos[(j * ring + i) * 3 + 1]; sz += pos[(j * ring + i) * 3 + 2]; } pos.push(sx / ring, sy / ring, sz / ring); }
  for (let i = 0; i < ring; i++) { idx.push(base, (i + 1) % ring, i); idx.push(base + 1, NS * ring + i, NS * ring + (i + 1) % ring); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (vertical) { /* winding flip for vertical */ const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const tmp = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = tmp; } g.computeVertexNormals(); }
  return g;
}
const liveryTex = canvasTex(2048, 1024, (g, w, h) => {
  // u = along length (tail 0 -> nose 1), v = angle (atan2(z,y): bottom 0/1, left .25, top .5, right .75); canvas y = (1-v)*h
  g.fillStyle = '#f4f5f7'; g.fillRect(0, 0, w, h);
  const Y = v => (1 - v) * h;
  g.fillStyle = '#b9bec8'; g.fillRect(0, Y(.12), w, Y(0) - Y(.12)); g.fillRect(0, 0, w, Y(.88));
  for (const side of [-1, 1]) {
    const vc = side < 0 ? .25 : .75, up = side < 0 ? 1 : -1; // toward top (.5)
    const vw = vc + up * .04, vl = vc - up * .022;
    g.fillStyle = '#0f8f88'; g.fillRect(0, Math.min(Y(vl), Y(vl - up * .03)), w * .93, Math.abs(Y(vl) - Y(vl - up * .03)));
    g.fillStyle = '#ff5a48'; g.fillRect(0, Math.min(Y(vl - up * .03), Y(vl - up * .042)), w * .93, Math.abs(Y(vl - up * .03) - Y(vl - up * .042)));
    g.fillStyle = '#1a1f2c';
    for (let i = 0; i < 58; i++) { const u = .17 + i * .0118; if (Math.abs(u - .52) < .008 || Math.abs(u - .3) < .008) continue; g.beginPath(); g.roundRect(u * w - 6, Y(vw) - 9, 12, 18, 5); g.fill(); }
    g.strokeStyle = '#9aa0aa'; g.lineWidth = 2; for (const u of [.885, .52, .3, .16]) { g.strokeRect(u * w - 13, Y(vw) - 30, 26, 52); }
  }
  g.strokeStyle = 'rgba(120,128,140,.35)'; g.lineWidth = 1.5; for (let i = 0; i < 40; i++) { g.beginPath(); g.moveTo(i * w / 40, 0); g.lineTo(i * w / 40, h); g.stroke(); }
  // cockpit windows (nose, upper sides)
  g.fillStyle = '#141824'; for (const side of [-1, 1]) { const vc = side < 0 ? .36 : .64; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(w * (.955 + k * .011), Y(vc) - 14); g.lineTo(w * (.965 + k * .011), Y(vc) - 14); g.lineTo(w * (.962 + k * .011), Y(vc) + 12); g.lineTo(w * (.953 + k * .011), Y(vc) + 12); g.fill(); } }
});
const roughTex = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, h); const r = rng(3); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${r() > .5 ? 255 : 0},${r() > .5 ? 255 : 0},${r() > .5 ? 255 : 0},.05)`; g.fillRect(r() * w, r() * h, 2 + r() * 6, 1); } }, false);
const paint = () => PM({ map: liveryTex, roughnessMap: roughTex, roughness: .5, metalness: .15, clearcoat: .4, clearcoatRoughness: .25, color: '#ecedf0' });
const alu = PM({ color: '#c9ced6', metalness: .9, roughness: .32 });
const darkAlu = PM({ color: '#5b616b', metalness: .85, roughness: .4 });
const white = PM({ color: '#e9ebee', roughness: .42, metalness: .1, clearcoat: .3, clearcoatRoughness: .3 });
const rubber = PM({ color: '#1b1c20', roughness: .9 });
function makeAirliner() {
  const root = G(), body = G(root), mats = [];
  // fuselage lathe (axis x), length 14 (x -7..7)
  const prof = []; const R = 1.0;
  for (let i = 0; i <= 120; i++) { const x = -7 + 14 * i / 120; let r = R; if (x > 4.6) r = R * Math.sqrt(cl(1 - Math.pow((x - 4.6) / 2.42, 2))); if (x < -3.2) r = R * (1 - .86 * Math.pow((-3.2 - x) / 3.8, 1.45)); prof.push(new THREE.Vector2(Math.max(r, .02), x)); }
  const fg = new THREE.LatheGeometry(prof, 64); fg.rotateZ(-Math.PI / 2); fg.scale(-1, 1, 1);
  { const p = fg.attributes.position, uv = fg.attributes.uv; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (x < -3.0) y += .85 * Math.pow((-3 - x) / 4, 1.8); if (x > 5.2) y -= .12 * Math.pow((x - 5.2) / 1.8, 2); y *= 1.06; p.setXYZ(i, x, y, z); const yy = y, zz = z; uv.setXY(i, (x + 7) / 14, Math.atan2(zz, yy - (x < -3 ? .85 * Math.pow((-3 - x) / 4, 1.8) : 0)) / TAU + .5); } fg.computeVertexNormals(); }
  const fus = mk(fg, paint(), 0, 0, 0, body);
  // wing-body fairing
  const fair = mk(new THREE.SphereGeometry(1, 24, 12), white, .2, -.7, 0, body); fair.scale.set(2.6, .42, .98);
  // wings
  const wingGeo = liftingSurface({ span: 7.6, root: 3.6, tip: .9, sweep: 3.4, dihedral: .1, thick: .13, x0: 1.7 });
  const wings = [], flaps = [], engines = [], fans = [];
  for (const k of [1, -1]) {
    const w = G(body); w.position.set(0, -.55, k * .6); w.scale.z = k; mk(wingGeo, white, 0, 0, 0, w);
    const wl = mk(liftingSurface({ span: 1.1, root: .75, tip: .35, sweep: .55, dihedral: 0, thick: .09, x0: -1.65, vertical: true }), white, 0, .76, 7.6, w); wl.rotation.x = -.25;
    // flaps: inboard trailing section, hinged
    const fp = G(w); fp.position.set(-1.65, .02, 2.6); fp.rotation.y = -.2;
    const flg = liftingSurface({ span: 2.8, root: .95, tip: .7, sweep: .3, dihedral: .1, thick: .08, x0: .1, NS: 4 }); mk(flg, PM({ color: '#dfe2e7', roughness: .35, metalness: .3 }), 0, 0, -1.4, fp); flaps.push(fp);
    // engine: pylon + nacelle + fan + spinner + exhaust cone
    const eg = G(w); eg.position.set(.7, -.95, 2.7);
    mk(new THREE.BoxGeometry(1.8, .55, .16), white, -.2, .55, 0, eg);
    const nacP = []; for (let i = 0; i <= 24; i++) { const s = i / 24; const x = lerp(1.35, -1.45, s); let r = .62 - .1 * Math.pow(s, 1.5) + .06 * Math.sin(Math.PI * cl(s * 1.6)); prof; nacP.push(new THREE.Vector2(r, x)); }
    const ng = new THREE.LatheGeometry(nacP, 40); ng.rotateZ(-Math.PI / 2); ng.scale(-1, 1, 1); const nac = mk(ng, white, 0, 0, 0, eg); nac.material = white;
    const lip = mk(new THREE.TorusGeometry(.6, .06, 10, 40), alu, 1.36, 0, 0, eg, false); lip.rotation.y = Math.PI / 2;
    const inner = mk(CYL(.58, .58, .9, 40, true), PM({ color: '#2a2d33', roughness: .6, side: THREE.BackSide }), .9, 0, 0, eg, false); inner.rotation.z = Math.PI / 2;
    const fan = G(eg); fan.position.x = .75; const bladeG = new THREE.BoxGeometry(.03, .5, .12); bladeG.translate(0, .3, 0);
    for (let i = 0; i < 22; i++) { const b = mk(bladeG, darkAlu, 0, 0, 0, fan, false); b.rotation.x = i / 22 * TAU; b.rotateY(.5); }
    const spin = mk(new THREE.ConeGeometry(.17, .42, 24), PM({ color: '#e9ecf0', metalness: 1, roughness: .15 }), .25, 0, 0, fan, false); spin.rotation.z = -Math.PI / 2; fans.push(fan);
    const ex = mk(new THREE.ConeGeometry(.3, .9, 24), darkAlu, -1.75, 0, 0, eg, false); ex.rotation.z = Math.PI / 2;
    engines.push(eg);
    // nav light
    mk(new THREE.SphereGeometry(.06, 8, 6), glow(k > 0 ? '#22ff66' : '#ff2a2a', 6), -2.0, .25, 7.5, w, false);
    wings.push(w);
  }
  // tail
  const vt = mk(liftingSurface({ span: 3.3, root: 2.6, tip: 1.0, sweep: 2.1, dihedral: 0, thick: .1, x0: -4.0, vertical: true }), white, 0, .55, 0, body);
  const finLogo = canvasTex(512, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ff5a48'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * .55, 0); g.lineTo(w, 0); g.lineTo(w, h); g.fill(); g.fillStyle = '#0f8f88'; g.beginPath(); g.moveTo(w * .25, h); g.lineTo(w * .7, 0); g.lineTo(w * .85, 0); g.lineTo(w * .45, h); g.fill(); g.fillStyle = '#fff'; g.font = '900 120px Inter, DejaVu Sans'; g.textAlign = 'center'; g.fillText('zuum.', w * .62, h * .62); });
  for (const k of [1, -1]) { const lg = mk(new THREE.PlaneGeometry(2.3, 2.6), new THREE.MeshStandardMaterial({ map: finLogo, transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2 }), -5.95, 2.05, k * .13, body, false); lg.rotation.y = k > 0 ? 0 : Math.PI; lg.rotation.z = 0; lg.scale.x = k > 0 ? 1 : 1; lg.material.side = THREE.FrontSide; const sh = lg.geometry.attributes.position; for (let i = 0; i < sh.count; i++) { const y = sh.getY(i); sh.setX(i, sh.getX(i) - (y + 1.3) * .62); } }
  for (const k of [1, -1]) { const h = G(body); h.position.set(0, .75, k * .25); h.scale.z = k; mk(liftingSurface({ span: 2.7, root: 1.7, tip: .6, sweep: 1.5, dihedral: .12, thick: .09, x0: -4.9 }), white, 0, 0, 0, h); }
  // landing gear
  const gear = G(body);
  for (const [x, z, n] of [[4.6, 0, 1], [-.4, 1.0, 2], [-.4, -1.0, 2]]) { mk(CYL(.07, .07, 1.3, 10), alu, x, -1.35, z, gear, false); for (let j = 0; j < n; j++) for (const dz of [-.18, .18]) { const wh = mk(CYL(.33, .33, .22, 24), rubber, x + (n > 1 ? (j - .5) * .75 : 0), -2.05, z + dz, gear); wh.rotation.x = Math.PI / 2; } }
  // strobe + beacon
  const strobe = [mk(new THREE.SphereGeometry(.07, 8, 6), glow('#ffffff', 0), 0, 1.15, 0, body, false), mk(new THREE.SphereGeometry(.07, 8, 6), glow('#ff3030', 0), 0, -1.12, 0, body, false)];
  return { root, body, wings, flaps, engines, fans, gear, strobe };
}
function animPlane(pl, t, { fan = 30, flap = 0, gear = true } = {}) {
  pl.fans.forEach((f, i) => f.rotation.x = t * fan + i);
  pl.flaps.forEach(f => { f.rotation.z = -flap * .55; f.position.x = -1.65 - flap * .4; f.position.y = .02 - flap * .1; });
  pl.gear.visible = gear;
  const bl = ((t * 1.1) % 1) < .06 ? 1 : 0; pl.strobe[0].material.color.set('#ffffff').multiplyScalar(bl * 8); pl.strobe[1].material.color.set('#ff3030').multiplyScalar((((t * 1.1) + .5) % 1) < .08 ? 6 : 0);
}

// ===================================================================================== shared ground textures
const grassTex = canvasTex(1024, 1024, (g, w, h) => { const img = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = fbm(x / 40, y / 40, 4), m = fbm(x / 7 + 9, y / 7, 2); const i = (y * w + x) * 4; img.data[i] = 70 + 50 * n + 20 * m; img.data[i + 1] = 96 + 55 * n + 18 * m; img.data[i + 2] = 38 + 25 * n; img.data[i + 3] = 255; } g.putImageData(img, 0, 0); });
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
const grassMat = rep => { const t = grassTex.clone(); t.needsUpdate = true; t.repeat.set(rep, rep); return new THREE.MeshStandardMaterial({ map: t, roughness: .95 }); };
const asphaltTex = canvasTex(1024, 256, (g, w, h) => { const img = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = fbm(x / 3, y / 3, 3) * .6 + fbm(x / 60, y / 30, 3) * .4; const i = (y * w + x) * 4; const v = 58 + 40 * n; img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v + 4; img.data[i + 3] = 255; } g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(245,245,240,.92)'; for (let i = 0; i < 8; i++) g.fillRect(i * 128 + 20, h / 2 - 4, 70, 8); g.fillRect(0, 10, w, 6); g.fillRect(0, h - 16, w, 6);
  g.fillStyle = 'rgba(20,20,20,.25)'; for (let i = 0; i < 60; i++) g.fillRect((i * 97) % w, h / 2 - 30 + (i % 7) * 9, 120, 5); });
asphaltTex.wrapS = THREE.RepeatWrapping;
function treeLine(parent, x0, x1, z0, z1, n, seed, hgt = 1) { const r = rng(seed); const geo = mergeGeometries([new THREE.ConeGeometry(1.6, 5, 7).translate(0, 4.5, 0), CYL(.25, .35, 2.2, 6).translate(0, 1.1, 0)].map(g => g.toNonIndexed())); const im = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 7, 7).translate(0, 3.5, 0), new THREE.MeshStandardMaterial({ color: '#3d5a2c', roughness: 1, flatShading: true }), n); const m4 = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const s = (.7 + r() * .8) * hgt; m4.compose(V(lerp(x0, x1, r()), 0, lerp(z0, z1, r())), new THREE.Quaternion(), V(s, s * (.8 + r() * .5), s)); im.setMatrixAt(i, m4); } im.castShadow = true; parent.add(im); return im; }

// ===================================================================================== APPROACH set (s1): under the approach path at golden hour
const AP = set('ap', 0);
const apGround = mk(new THREE.PlaneGeometry(3000, 3000), grassMat(300), 0, 0, 0, AP, false); apGround.rotation.x = -Math.PI / 2;
const apRw = mk(new THREE.PlaneGeometry(700, 46), new THREE.MeshStandardMaterial({ map: (() => { const t = asphaltTex.clone(); t.needsUpdate = true; t.repeat.set(10, 1); return t; })(), roughness: .9 }), 380, .18, 0, AP, false); apRw.rotation.x = -Math.PI / 2;
const thrTex = canvasTex(512, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(245,245,240,.95)'; for (let i = 0; i < 12; i++) if (i !== 5 && i !== 6) g.fillRect(16 + i * 40, 30, 24, 452); });
const thr = mk(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: thrTex, transparent: true, roughness: .8 }), 40, .24, 0, AP, false); thr.rotation.x = -Math.PI / 2; thr.rotation.z = Math.PI / 2;
const apLights = []; for (let i = 0; i < 18; i++) { const x = 25 - i * 14; const bar = G(AP); bar.position.set(x, 0, 0); mk(CYL(.08, .08, 2 + i * .05, 6), darkAlu, 0, 1 + i * .025, 0, bar); for (let k = -2; k <= 2; k++) apLights.push(mk(new THREE.SphereGeometry(.18, 8, 6), glow(i % 3 ? '#fff4d0' : '#ffffff', 6), 0, 2.1 + i * .05, k * 1.1, bar, false)); mk(new THREE.BoxGeometry(.12, .12, 5), darkAlu, 0, 2 + i * .05, 0, bar, false); }
{ const fence = G(AP); for (let i = 0; i < 60; i++) mk(CYL(.05, .05, 2.4, 6), darkAlu, 30 + (i % 2) * .01, 1.2, -60 + i * 2, fence, false); const fm = mk(new THREE.PlaneGeometry(120, 2.2), new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(180,185,190,.8)'; g.lineWidth = 1.2; for (let i = -64; i < w; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, h); g.moveTo(i + 64, 0); g.lineTo(i, h); g.stroke(); } }), transparent: true, side: THREE.DoubleSide, alphaTest: .1 }), 30, 1.2, 0, fence, false); fm.rotation.y = Math.PI / 2; fm.material.map.wrapS = THREE.RepeatWrapping; fm.material.map.repeat.set(30, 1); }
treeLine(AP, -900, 900, -260, -420, 500, 61); treeLine(AP, -900, 900, 260, 420, 400, 62);
cloudBank(AP, -300, 260, -900, 1400, 160, 200, 40, 260, 71, '#ffe2c6', .72);
const plAp = makeAirliner(); const landL = [-1, 1].map(k => { const l = new THREE.SpotLight('#fff4dd', 0, 300, .25, .5, 1.2); plAp.body.add(l); l.position.set(3.5, -1, k * 1.5); l.target.position.set(40, -12, k * 1.5); plAp.body.add(l.target); return l; });
const landBulbs = [-1, 1].map(k => mk(new THREE.SphereGeometry(.16, 10, 8), glow('#fff6e0', 30), 3.2, -1.0, k * 1.2, plAp.body, false));

// ===================================================================================== CRUISE set (s2, s10, s12)
const CR = set('cr', 6000);
const sea = mk(new THREE.PlaneGeometry(12000, 12000), seaMat, 0, -70, 0, CR, false); sea.rotation.x = -Math.PI / 2;
cloudBank(CR, 0, -48, -300, 1400, 40, 300, 90, 120, 81, '#ffe8d4', .7);
cloudBank(CR, 200, -40, 250, 1400, 30, 200, 50, 110, 82, '#ffe8d4', .7);
const towering = [cloudBank(CR, -260, -10, -520, 160, 120, 80, 40, 90, 83, '#fff0e2', .62), cloudBank(CR, 420, 0, -700, 200, 160, 90, 50, 110, 84, '#fff0e2', .62)];
const plCr = makeAirliner();
const wingHi = plCr.wings.map(w => { const m = mk(w.children[0].geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(YL).multiplyScalar(1.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, 0, 0, w, false); m.scale.setScalar(1.002); return m; });
const FXw = G(); // world-level effects
function vArrow(col, k = 1.6) { const g = G(FXw); const mat = glow(col, k); const shaft = mk(CYL(.12, .12, 1, 12), mat, 0, .5, 0, g, false); const head = mk(new THREE.ConeGeometry(.32, .75, 18), mat, 0, 1, 0, g, false); g.userData = { shaft, head }; g.visible = false; return g; }
function setArrow(a, from, dir, len, w = 1) { const d = dir.clone().normalize(); a.visible = len > .05; a.position.copy(from); a.quaternion.setFromUnitVectors(V(0, 1, 0), d); const Ls = Math.max(len - .75 * w, .01); a.userData.shaft.scale.set(w, Ls, w); a.userData.shaft.position.y = Ls / 2; a.userData.head.scale.setScalar(w); a.userData.head.position.y = Ls + .37 * w; }
function xMark() { const g = G(FXw); const m = glow('#ff2e4d', 2.2); for (const k of [-1, 1]) { const b = mk(new RoundedBoxGeometry(2.4, .32, .16, 2, .08), m, 0, 0, 0, g, false); b.rotation.z = k * Math.PI / 4; } g.visible = false; return g; }
const xMotor = xMark(), xUp = xMark(), upArrowE = vArrow('#ffffff', 1.4), fwdArrow = vArrow('#3dff9a', 1.6);
const heatMat = new THREE.SpriteMaterial({ map: PUFFS[0], transparent: true, depthWrite: false, opacity: .25, color: '#d8d8d8' });
const exhaust = []; for (let i = 0; i < 30; i++) { const s = new THREE.Sprite(heatMat.clone()); FXw.add(s); s.visible = false; exhaust.push(s); }
const liftDots = []; for (let i = 0; i < 40; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: PUFFS[1], color: new THREE.Color('#ffe6a8').multiplyScalar(1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 })); FXw.add(s); s.visible = false; liftDots.push(s); }
const contrail = []; for (let i = 0; i < 40; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: PUFFS[2], color: '#ffffff', transparent: true, depthWrite: false, opacity: .4 })); FXw.add(s); s.visible = false; contrail.push(s); }

// ===================================================================================== WIND TUNNEL set (s3..s7)
const TN = set('tn', 12000);
{ const panel = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#2b3038'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1a1d22'; g.lineWidth = 6; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, h); g.moveTo(0, i * 128); g.lineTo(w, i * 128); g.stroke(); } g.fillStyle = '#4a515c'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const [a, b] of [[10, 10], [118, 10], [10, 118], [118, 118]]) { g.beginPath(); g.arc(i * 128 + a, j * 128 + b, 3, 0, TAU); g.fill(); } });
  panel.wrapS = panel.wrapT = THREE.RepeatWrapping; panel.repeat.set(12, 3);
  const wallM = new THREE.MeshStandardMaterial({ map: panel, roughness: .55, metalness: .6, color: '#9aa3b0' });
  const floor = mk(new THREE.PlaneGeometry(120, 30), wallM, 0, -11, -6, TN, false); floor.rotation.x = -Math.PI / 2;
  const ceil = mk(new THREE.PlaneGeometry(120, 30), wallM, 0, 13, -6, TN, false); ceil.rotation.x = Math.PI / 2;
  const backW = mk(new THREE.PlaneGeometry(120, 24), new THREE.MeshStandardMaterial({ color: '#15181d', roughness: .3, metalness: .2 }), 0, 1, -21, TN, false);
  for (let i = 0; i < 10; i++) { mk(new THREE.BoxGeometry(5, .15, 1.2), glow('#eef6ff', 3.5), -45 + i * 10, 12.9, -6, TN, false); mk(new THREE.BoxGeometry(.6, 24, .6), PM({ color: '#3a4049', metalness: .7, roughness: .35 }), -45 + i * 10, 1, -20.6, TN); }
  // smoke rake (left)
  const rake = mk(new THREE.BoxGeometry(.5, 18, .8), PM({ color: '#6c737e', metalness: .8, roughness: .3 }), -19, 1, 1.5, TN);
  // grid lines on back wall
  const gridT = canvasTex(1024, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(140,200,255,.18)'; g.lineWidth = 2; for (let i = 0; i <= 32; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.stroke(); } for (let j = 0; j <= 8; j++) { g.beginPath(); g.moveTo(0, j * 32); g.lineTo(w, j * 32); g.stroke(); } });
  mk(new THREE.PlaneGeometry(96, 24), new THREE.MeshBasicMaterial({ map: gridT, transparent: true, depthWrite: false }), 0, 1, -20.9, TN, false);
}
const CH = 9, AOA = .1, SPAN = 14;
function naca4(x) { const xc = x / CH; const [u, l] = NACA(xc, .05, .4, .16); return { up: u * CH, lo: (l * .6 + .4 * NACA(xc, .05, .4, .0)[1]) * CH }; }
const foilShape = new THREE.Shape(); { const N = 70; for (let i = 0; i <= N; i++) { const x = CH * (1 - Math.cos(Math.PI * i / N)) / 2; const p = [x - CH / 2, naca4(x).up]; i ? foilShape.lineTo(...p) : foilShape.moveTo(...p); } for (let i = N; i >= 0; i--) { const x = CH * (1 - Math.cos(Math.PI * i / N)) / 2; foilShape.lineTo(x - CH / 2, naca4(x).lo); } }
const foil = G(TN); foil.rotation.z = AOA;
const pressU = { amt: { value: 0 }, top: { value: 0 }, bot: { value: 0 } };
const foilMat = new THREE.MeshPhysicalMaterial({ color: '#dfe3e8', metalness: .7, roughness: .28, clearcoat: .5 });
foilMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, pressU); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjN; varying vec3 vObjP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjN = normal; vObjP = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float amt, top, bot; varying vec3 vObjN; varying vec3 vObjP;').replace('#include <color_fragment>', `#include <color_fragment>
  float up = smoothstep(-.2, .5, vObjN.y), dn = smoothstep(-.2, .5, -vObjN.y); float xx = clamp((vObjP.x + 4.5) / 9., 0., 1.);
  vec3 lowP = mix(vec3(.05,.35,1.), vec3(.2,.8,1.), xx); vec3 hiP = mix(vec3(1.,.25,.08), vec3(1.,.7,.2), xx);
  diffuseColor.rgb = mix(diffuseColor.rgb, lowP, up * top * amt * (1. - .5 * xx)); diffuseColor.rgb = mix(diffuseColor.rgb, hiP, dn * bot * amt);`)
  .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += (up * top * vec3(.02,.15,.5) + dn * bot * vec3(.5,.12,.02)) * amt * .6;`); };
const foilGeo = new THREE.ExtrudeGeometry(foilShape, { depth: SPAN, bevelEnabled: false, curveSegments: 4 }); foilGeo.translate(0, 0, -SPAN);
const foilMain = mk(foilGeo, foilMat, 0, 0, 0, foil);
const capMat = new THREE.MeshPhysicalMaterial({ color: '#ff7a5c', roughness: .35, metalness: .2, emissive: '#ff4a2a', emissiveIntensity: .25, side: THREE.DoubleSide });
const cap = mk(new THREE.ShapeGeometry(foilShape, 4), capMat, 0, 0, .01, foil, false);
const sliceOff = G(foil); mk(new THREE.ExtrudeGeometry(foilShape, { depth: 3, bevelEnabled: false }), foilMat, 0, 0, 0, sliceOff);
const sting = mk(CYL(.25, .25, 10, 16), PM({ color: '#545b66', metalness: .9, roughness: .3 }), 0, -6, -7, TN);
const cutGlow = mk(new THREE.PlaneGeometry(14, .12), glow('#ffffff', 4), 0, 0, .05, foil, false);
function edgeLine(fn, col) { const pts = []; for (let i = 0; i <= 90; i++) { const x = CH * (1 - Math.cos(Math.PI * i / 90)) / 2; pts.push(V(x - CH / 2, fn(x), .06)); } return mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 140, .07, 8, false), glow(col, 3), 0, 0, 0, foil, false); }
const edgeTop = edgeLine(x => naca4(x).up, '#4fe4ff'), edgeBot = edgeLine(x => naca4(x).lo, '#ff9a3c');
// smoke streamlines: soft additive ribbons with scrolling puffs
const fUp = x => { const xx = x + CH / 2; return xx < 0 || xx > CH ? 0 : naca4(xx).up; }, fLo = x => { const xx = x + CH / 2; return xx < 0 || xx > CH ? 0 : naca4(xx).lo; };
const sm = (f, x) => (f(x - .7) + 2 * f(x) + f(x + .7)) / 4;
const smokeTex = canvasTex(512, 32, (g, w, h) => { const img = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.abs(y - h / 2) / (h / 2); const n = fbm(x / 18, y / 6, 4); const a = cl((1 - d * d) * (.45 + .9 * n)); const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = 255 * a; } g.putImageData(img, 0, 0); });
smokeTex.wrapS = THREE.RepeatWrapping;
const SL = []; const levels = [7.2, 5.6, 4.2, 3.0, 2.0, 1.25, -.95, -1.7, -2.7, -3.9, -5.3, -6.8];
for (const y0 of levels) {
  const top = y0 > 0, pts = [];
  for (let i = 0; i <= 160; i++) { const x = -19 + i * 40 / 160; const decay = Math.exp(-Math.abs(y0) / (top ? 3.3 : 2.5)); const rot = V(x, 0, 0).applyAxisAngle(V(0, 0, 1), AOA); let y = y0 + (top ? sm(fUp, x) * 1.12 : sm(fLo, x) * .95) * decay + x * Math.sin(AOA) * decay * .9;
    const xr = x - CH / 2 + 1.2; const down = xr > 0 ? (1 - Math.exp(-xr / 5.5)) * 2.6 * Math.exp(-Math.abs(y0) / 5.5) : 0; const up = x < -CH / 2 ? Math.exp((x + CH / 2) / 3) * .8 * Math.exp(-Math.abs(y0) / 5) : 0; pts.push(V(x, y + up - down, 0)); }
  const curve = new THREE.CatmullRomCurve3(pts), len = curve.getLength(); const near = Math.exp(-Math.abs(y0) / 2.6); const spd = top ? 1 + 1.0 * near : 1 - .5 * near;
  const mat = new THREE.MeshBasicMaterial({ map: smokeTex.clone(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color('#ffffff').multiplyScalar(.55), side: THREE.DoubleSide }); mat.map.needsUpdate = true; mat.map.repeat.set(len / 10, 1);
  const rib = mk(new THREE.TubeGeometry(curve, 240, .16, 6, false), mat, 0, 0, 1.2, TN, false);
  SL.push({ y0, top, curve, len, rib, spd });
}
const PN = 8, parts = [];
SL.forEach((s, li) => { for (let i = 0; i < PN; i++) { const m = mk(new THREE.CapsuleGeometry(.09, .9, 3, 8), glow(s.top ? '#56e3ff' : '#ffa45a', 2.4), 0, 0, 1.25, TN, false); parts.push({ s, m, ph: hash2(li, i) + i / PN }); } });
const pArrowsLo = [0, 1, 2, 3, 4].map(() => vArrow('#ff8a4a', 1.8)), pArrowsUp = [0, 1, 2, 3, 4].map(() => vArrow('#56e3ff', 1.6));
const liftArrow = vArrow(YL, 2.0), downArrow = vArrow('#ffffff', 1.6);
const downSmoke = []; for (let i = 0; i < 24; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: PUFFS[i % 4], color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .35 })); FXw.add(s); s.visible = false; downSmoke.push(s); }

// ===================================================================================== CAR set (s8): POV from the back seat, hand out the window
const CA = set('ca', 18000);
const caGround = mk(new THREE.PlaneGeometry(4000, 1200), grassMat(200), 0, 0, 0, CA, false); caGround.rotation.x = -Math.PI / 2;
const caRoadT = asphaltTex.clone(); caRoadT.needsUpdate = true; caRoadT.repeat.set(200, 1);
const caRoad = mk(new THREE.PlaneGeometry(4000, 12), new THREE.MeshStandardMaterial({ map: caRoadT, roughness: .9 }), 0, .15, 0, CA, false); caRoad.rotation.x = -Math.PI / 2;
const caScroll = G(CA); // moving roadside (wraps)
{ const r = rng(91); for (let i = 0; i < 70; i++) { const g = G(caScroll); const far = r(); g.userData.x0 = r() * 600; g.userData.z = far > .5 ? -(9 + r() * 60) : (9 + r() * 30); const s = .8 + r() * 1.3; mk(new THREE.ConeGeometry(2 * s, 7 * s, 7).translate(0, 3.5 * s, 0), new THREE.MeshStandardMaterial({ color: r() > .4 ? '#3d5a2c' : '#55703a', roughness: 1, flatShading: true }), 0, 0, 0, g); }
  for (let i = 0; i < 20; i++) { const g = G(caScroll); g.userData.x0 = i * 30; g.userData.z = -7.5; mk(CYL(.12, .15, 7, 8), PM({ color: '#8a6f55', roughness: .9 }), 0, 3.5, 0, g); mk(new THREE.BoxGeometry(.12, .12, 1.8), PM({ color: '#8a6f55' }), 0, 6.6, 0, g); } }
treeLine(CA, -2000, 2000, -150, -400, 600, 93, 1.3);
cloudBank(CA, 0, 220, -900, 2400, 140, 200, 36, 300, 94, '#ffcfb0', .66);
const carIn = G(); // world-level car interior around the camera (camera is at its origin looking +z out of the window)
const trimM = PM({ color: '#2a2c31', roughness: .75 }), trim2 = PM({ color: '#3b3e45', roughness: .6 }), chrome = PM({ color: '#d8dce2', metalness: 1, roughness: .12 });
{ // door panel + window frame (window opening centered ahead)
  const frame = new THREE.Shape(); frame.moveTo(-6, -6); frame.lineTo(6, -6); frame.lineTo(6, 6); frame.lineTo(-6, 6); frame.closePath();
  const hole = new THREE.Path(); hole.moveTo(-2.3, -.6); hole.lineTo(2.6, -.6); hole.quadraticCurveTo(2.9, -.6, 2.85, -.2); hole.lineTo(2.1, 1.75); hole.quadraticCurveTo(1.95, 2.05, 1.6, 2.05); hole.lineTo(-1.9, 2.05); hole.quadraticCurveTo(-2.3, 2.05, -2.32, 1.7); hole.closePath(); frame.holes.push(hole);
  const fr = mk(new THREE.ExtrudeGeometry(frame, { depth: .35, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 3 }), trimM, 0, 0, 2.4, carIn);
  mk(new THREE.BoxGeometry(5.4, .12, .5), chrome, .2, -.62, 2.7, carIn, false);
  const sill = mk(new THREE.BoxGeometry(6, .5, 1.4), trim2, .2, -.95, 2.2, carIn); const arm = mk(new THREE.BoxGeometry(3, .4, .9), PM({ color: '#4a3b33', roughness: .7 }), -.6, -1.6, 1.7, carIn);
  const mirror = G(carIn); mirror.position.set(3.0, -.2, 3.0); mk(new THREE.SphereGeometry(.45, 16, 12), PM({ color: '#16766f', roughness: .3, clearcoat: 1 }), .25, 0, .3, mirror).scale.set(1, .7, .5);
}
const hand = G(carIn); const skinM = new THREE.MeshPhysicalMaterial({ color: '#d79a74', roughness: .55, sheen: .6, sheenColor: '#ffb08a', sheenRoughness: .5 });
const sleeveM = PM({ color: '#3a4f8f', roughness: .85 });
const fore = mk(CYL(.24, .3, 3.2, 20), skinM, 0, 0, 0, hand); fore.rotation.x = Math.PI / 2; fore.position.z = -1.6; const sleeve = mk(CYL(.34, .38, 2.2, 20), sleeveM, 0, 0, -3.4, hand); sleeve.rotation.x = Math.PI / 2;
const palmG = G(hand); palmG.position.z = .1;
const palm = mk(new RoundedBoxGeometry(.95, .26, 1.05, 4, .12), skinM, 0, 0, .55, palmG);
const fingers = []; for (let i = 0; i < 4; i++) { const f = G(palmG); f.position.set(-.33 + i * .22, 0, 1.08); const l = [.44, .5, .48, .38][i]; mk(new THREE.CapsuleGeometry(.085, l, 4, 10), skinM, 0, 0, l / 2, f).rotation.x = Math.PI / 2; const f2 = G(f); f2.position.z = l + .05; mk(new THREE.CapsuleGeometry(.078, l * .6, 4, 10), skinM, 0, 0, l * .3, f2).rotation.x = Math.PI / 2; fingers.push([f, f2]); }
const thumb = G(palmG); thumb.position.set(-.5, -.02, .5); thumb.rotation.y = .9; mk(new THREE.CapsuleGeometry(.1, .45, 4, 10), skinM, 0, 0, .3, thumb).rotation.x = Math.PI / 2;
const windS = []; for (let i = 0; i < 26; i++) { const m = mk(new THREE.CapsuleGeometry(.02, 1.6, 3, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .4, depthWrite: false }), 0, 0, 0, carIn, false); windS.push(m); }
const handLift = vArrow(YL, 2.0);

// ===================================================================================== RUNWAY set (s9, s11)
const RW = set('rw', 24000);
const rwGround = mk(new THREE.PlaneGeometry(5000, 3000), grassMat(400), 0, 0, 0, RW, false); rwGround.rotation.x = -Math.PI / 2;
const rwT = asphaltTex.clone(); rwT.needsUpdate = true; rwT.repeat.set(36, 1);
const RWL = 1400; const rw = mk(new THREE.PlaneGeometry(RWL, 46), new THREE.MeshStandardMaterial({ map: rwT, roughness: .88 }), RWL / 2 - 100, .18, 0, RW, false); rw.rotation.x = -Math.PI / 2;
const twy = mk(new THREE.PlaneGeometry(RWL, 22), new THREE.MeshStandardMaterial({ color: '#4c4f55', roughness: .95 }), RWL / 2 - 100, .14, -70, RW, false); twy.rotation.x = -Math.PI / 2;
const edgeL = new THREE.InstancedMesh(new THREE.SphereGeometry(.22, 6, 5), glow('#fff2c0', 5), 300); { const m4 = new THREE.Matrix4(); for (let i = 0; i < 150; i++) for (const k of [0, 1]) { m4.makeTranslation(-100 + i * 9.5, .25, k ? 24 : -24); edgeL.setMatrixAt(i * 2 + k, m4); } RW.add(edgeL); }
{ const r = rng(101); const bm = PM({ color: '#d9d3c7', roughness: .7 }), gl = PM({ color: '#28374f', roughness: .1, metalness: .6 });
  for (let i = 0; i < 6; i++) { const b = mk(new THREE.BoxGeometry(60, 12 + r() * 6, 30), bm, -60 + i * 75, 7, -150, RW); mk(new THREE.BoxGeometry(60.2, 4, 30.2), gl, -60 + i * 75, 9, -150, RW, false); }
  const tw = G(RW); tw.position.set(120, 0, -120); mk(CYL(2.2, 3, 34, 16), bm, 0, 17, 0, tw); mk(CYL(5, 4, 5, 16), gl, 0, 36, 0, tw); mk(CYL(5.4, 5.4, .8, 16), bm, 0, 38.8, 0, tw);
  const parked = makeAirliner(); RW.add(parked.root); parked.root.position.set(40, 2.4, -165); parked.root.rotation.y = Math.PI / 2; animPlane(parked, 0, { fan: 0 });
  treeLine(RW, -1500, 2500, 200, 500, 700, 102, 1.2); treeLine(RW, -1500, 2500, -260, -600, 700, 103, 1.2); }
cloudBank(RW, 300, 300, -1400, 3000, 180, 300, 44, 380, 104, '#fff0e0', .92);
const plRw = makeAirliner();
const cabinWin = G(); // oval window seen from inside the cabin (world-level, placed in front of camera)
{ const sh = new THREE.Shape(); sh.moveTo(-3, -4); sh.lineTo(3, -4); sh.lineTo(3, 4); sh.lineTo(-3, 4); sh.closePath(); const hole = new THREE.Path(); hole.absellipse(0, 0, .62, .9, 0, TAU, true); sh.holes.push(hole);
  mk(new THREE.ExtrudeGeometry(sh, { depth: .25, bevelEnabled: true, bevelSize: .12, bevelThickness: .1, bevelSegments: 6, curveSegments: 48 }), PM({ color: '#e8e4dc', roughness: .65 }), 0, 0, 0, cabinWin, false);
  const shade = mk(new THREE.PlaneGeometry(1.5, 1.2), PM({ color: '#dcd6cc', roughness: .7 }), 0, 1.45, .05, cabinWin, false); }
const smoke = []; for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: PUFFS[i % 4], color: '#e8e8e8', transparent: true, depthWrite: false, opacity: .5 })); FXw.add(s); s.visible = false; smoke.push(s); }

// ===================================================================================== LABELS / OVERLAYS
const labs = [];
function label(text, posFn, t0, t1, opts = {}) { const el = document.createElement('div'); el.className = 'lab' + (opts.big ? ' big' : ''); el.textContent = text; document.getElementById('labs').appendChild(el); labs.push({ el, posFn, t0, t1, rot: opts.rot ?? -3 }); }
const OS = (n, x, y, z) => () => O(n).clone().add(V(x, y, z));
const wposOf = (obj, dx = 0, dy = 0, dz = 0) => () => obj.getWorldPosition(V(0, 0, 0)).add(V(dx, dy, dz));
label('MOTOR', wposOf(plCr.engines[0], 0, 1.6, 0), Wd('s2', 'motor') - .05, Wd('s2', 'tá', 1) + .1);
label('ASA', wposOf(plCr.wings[0], -2.5, 1.0, 4.5), Wd('s2', 'asa') - .05, E('s2') + .3, { big: true });
label('CURVADA', OS('tn', -1, 4.6, 0), Wd('s3', 'curvada') - .05, Wd('s3', 'esse') + .1);
label('RETA', OS('tn', 0, -2.6, 0), Wd('s3', 'reta') - .05, Wd('s3', 'esse') + .1, { rot: 3 });
label('AEROFÓLIO', OS('tn', 0, 6.2, 0), Wd('s3', 'aerofólio') - .1, E('s3') + .3, { big: true });
label('RÁPIDO', OS('tn', -5.5, 7.2, 0), Wd('s4', 'rápido') - .05, E('s4') + .3, { big: true });
label('MENOS PRESSÃO', OS('tn', 2, 5.2, 0), Wd('s4', 'menos') - .05, E('s4') + .3, { rot: 3 });
label('DEVAGAR', OS('tn', -5.5, -6.2, 0), Wd('s5', 'devagar') - .05, E('s5') + .3, { big: true, rot: 3 });
label('MAIS PRESSÃO', OS('tn', 2, -4.6, 0), Wd('s5', 'mais') - .1, E('s5') + .3);
label('SUSTENTAÇÃO', OS('tn', 0, 10.5, 0), Wd('s6', 'sustentação') - .1, E('s6') + .3, { big: true });
label('AR PRA BAIXO', OS('tn', 6, -6.5, 0), Wd('s7', 'baixo') - .05, E('s7') + .3);
label('AVIÃO PRA CIMA', OS('tn', -1, 10, 0), Wd('s7', 'cima') - .1, E('s7') + .3, { rot: 3 });
label('VENTO', () => carIn.localToWorld(V(-1.5, 1.4, 5.5)), Wd('s8', 'vento') - .05, E('s8') + .3, { big: true });
label('300 km/h', wposOf(plRw.body, 0, 4.5, 0), Wd('s9', 'trezentos') - .05, Wd('s9', 'pista') - .2, { big: true });
label('PISTA: 3 km', OS('rw', 600, 0, 0), Wd('s9', 'pista') - .1, E('s9') + .3, { big: true });
label('FRENTE', wposOf(plCr.engines[0], 6, 1.2, 0), Wd('s10', 'empurram') - .05, E('s10') + .3, { big: true });
label('FLAPS', wposOf(plRw.flaps[0], -.6, .4, -1.4), Wd('s11', 'flaps') - .05, E('s11') + .3, { big: true });

const capEl = document.getElementById('capw'), flashEl = document.getElementById('flash');
const hudEl = document.getElementById('hud'), hudC = hudEl.getContext('2d');
const elEl = document.getElementById('eleph'), elC = elEl.getContext('2d');
const allWords = NARR.lines.flatMap(l => l.words.map((w, i) => ({ ...w, end2: i < l.words.length - 1 ? l.words[i + 1].start : l.end + .15 })));
function drawHud(kmh, a) {
  hudEl.style.opacity = a.toFixed(3); if (a <= 0) return;
  const g = hudC; g.clearRect(0, 0, 440, 440);
  g.fillStyle = 'rgba(12,14,22,.72)'; g.beginPath(); g.arc(220, 220, 205, 0, TAU); g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke();
  const a0 = Math.PI * .75, a1 = Math.PI * 2.25; for (let i = 0; i <= 30; i++) { const an = lerp(a0, a1, i / 30); const r1 = i % 5 ? 168 : 158; g.strokeStyle = i % 5 ? 'rgba(255,255,255,.5)' : '#fff'; g.lineWidth = i % 5 ? 2 : 4; g.beginPath(); g.moveTo(220 + Math.cos(an) * r1, 220 + Math.sin(an) * r1); g.lineTo(220 + Math.cos(an) * 182, 220 + Math.sin(an) * 182); g.stroke(); }
  const k = cl(kmh / 300); g.lineWidth = 10; g.strokeStyle = k >= .999 ? '#3dff9a' : YL; g.beginPath(); g.arc(220, 220, 140, a0, a0 + (a1 - a0) * k); g.stroke();
  const an = lerp(a0, a1, k); g.strokeStyle = '#ff5a48'; g.lineWidth = 6; g.beginPath(); g.moveTo(220, 220); g.lineTo(220 + Math.cos(an) * 150, 220 + Math.sin(an) * 150); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(220, 220, 10, 0, TAU); g.fill();
  g.font = '800 96px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(Math.round(kmh)), 220, 300); g.font = '700 34px Inter, DejaVu Sans'; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('km/h', 220, 360);
}
function elephantPath(g, x, y, s) { g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.ellipse(0, 0, 22, 14, 0, 0, TAU); g.ellipse(20, -6, 11, 10, 0, 0, TAU); g.moveTo(28, -2); g.quadraticCurveTo(36, 8, 30, 18); g.lineTo(26, 17); g.quadraticCurveTo(30, 8, 24, 2); for (const lx of [-14, -6, 6, 13]) g.rect(lx - 3.5, 6, 7, 14); g.ellipse(14, -8, 7, 9, -.3, 0, TAU); g.restore(); }
function drawEleph(t) {
  const t0 = Wd('s1', 'toneladas') - .1, tE = Wd('s1', 'tipo') - .1, t1 = Wd('s1', 'mesmo') + .15; const a = win(t, t0, t1, .3);
  elEl.style.opacity = a.toFixed(3); if (a <= 0) return;
  const g = elC; g.clearRect(0, 0, 1080, 720);
  const ton = Math.round(400 * eo(P(t, t0, t0 + .9)));
  g.fillStyle = 'rgba(10,12,20,.55)'; g.beginPath(); g.roundRect(70, 30, 940, 640, 40); g.fill();
  g.fillStyle = '#fff'; g.font = '900 150px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(`${ton} t`, 540, 190);
  g.font = '700 40px Inter, DejaVu Sans'; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText('peso máximo de um jumbo', 540, 245);
  let n = 0; for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) { const i = r * 10 + c; const ti = tE + i / 80 * 1.5; const k = t < ti ? 0 : back(P(t, ti, ti + .25)); if (k <= 0) continue; n++; g.fillStyle = YL; elephantPath(g, 145 + c * 88, 305 + r * 44, .9 * k); g.fill(); }
  if (n > 0) { g.fillStyle = YL; g.font = '900 54px Inter, DejaVu Sans'; g.fillText(`= ${n} elefantes`, 540, 668 - 20); }
}

// ===================================================================================== TIMELINE
const SHOTS = [['ap', 0], ['cr1', S('s2')], ['tn', S('s3')], ['ca', S('s8')], ['rw1', S('s9')], ['cr2', S('s10')], ['rw2', S('s11')], ['end', S('s12')]];
const CUTS = [{ t: S('s2'), k: 'whip', d: 1 }, { t: S('s3'), k: 'dive' }, { t: S('s8'), k: 'whip', d: -1 }, { t: S('s9'), k: 'whip', d: 1 }, { t: S('s10'), k: 'whip', d: -1 }, { t: S('s11'), k: 'whip', d: 1 }, { t: S('s12'), k: 'dive' }];
function shotOf(t) { let s = 'ap'; for (const [n, a] of SHOTS) if (t >= a - 1e-4) s = n; return s; }
const SET_OF = { ap: 'ap', cr1: 'cr', tn: 'tn', ca: 'ca', rw1: 'rw', cr2: 'cr', rw2: 'rw', end: 'cr' };
const PLANES = [plAp, plCr, plRw];
let cam = { p: V(0, 0, 0), l: V(0, 0, 0), fov: 40, up: V(0, 1, 0) };
function setCam(p, l, fov = 40) { cam.p.copy(p); cam.l.copy(l); cam.fov = fov; }
function placePlane(pl, pos, yaw = 0, pitch = 0, roll = 0) { pl.root.visible = true; pl.root.position.copy(pos); pl.root.rotation.set(roll, yaw, pitch, 'YZX'); pl.root.updateMatrixWorld(true); }
const PL = (pl, x, y, z) => pl.root.localToWorld(V(x, y, z));
function drawRange(mesh, k) { const n = mesh.geometry.index.count; mesh.geometry.setDrawRange(0, Math.floor(n * cl(k) / 3) * 3); mesh.visible = k > .002; }
const SKY = { ap: [6, 200, 'gold', '#e9c7a2', .0007, .5], cr: [16, 25, 'gold', '#f0d6bc', .0001, .46], tn: [30, 200, 'tunnel', '#0d1015', .004, .62], ca: [10, 200, 'gold', '#eccbaa', .0011, .52], rw: [12, 205, 'gold', '#ead0b4', .0005, .5], end: [3.5, 200, 'low', '#f2b88a', .00012, .4] };
const orient = (obj) => obj.quaternion.copy(camera.quaternion);

function setState(t) {
  const shot = shotOf(t), setN = SET_OF[shot];
  for (const k in sets) sets[k].visible = k === setN;
  for (const pl of PLANES) pl.root.visible = false;
  for (const c of FXw.children) c.visible = false;
  carIn.visible = shot === 'ca'; cabinWin.visible = false;
  const sk = SKY[shot === 'end' ? 'end' : setN];
  setSun(sk[0], sk[1]); scene.environment = ENV[sk[2]]; scene.fog.color.set(sk[3]); scene.fog.density = sk[4]; renderer.toneMappingExposure = sk[5];
  const inTn = setN === 'tn'; sky.visible = !inTn; scene.background = inTn ? new THREE.Color('#0d1015') : null;
  sun.intensity = inTn ? 1.2 : 4.2; hemi.intensity = inTn ? .25 : .5; fill.intensity = 0; bokeh.enabled = false;
  gradePass.uniforms.time.value = t; gradePass.uniforms.vig.value = .32;
  hudEl.style.opacity = 0;

  if (shot === 'ap') {
    // ---- s1: low by the airport fence; jumbo on final approach, lights blazing, roars overhead
    const o = O('ap'); const k = t / S('s2');
    const pp = o.clone().add(V(lerp(-520, 70, k), lerp(52, 13.5, k), 4));
    placePlane(plAp, pp, 0, .045, Math.sin(t * .7) * .015); animPlane(plAp, t, { fan: 25, flap: 1, gear: true });
    landL.forEach(l => l.intensity = 2500); 
    const cp = o.clone().add(V(27, 1.6, 15));
    const look = vlerp(o.clone().add(V(-200, 14, 0)), pp.clone().add(V(0, -6, 0)), eio(P(t, 0, 2.5)));
    look.lerp(pp.clone().add(V(4, 2, 0)), eio(P(t, 5.6, 7.6)));
    setCam(cp, look, lerp(26, 52, eio(P(t, 4.8, 7.8))));
  } else if (shot === 'cr1' || shot === 'cr2' || shot === 'end') {
    const o = O('cr');
    if (shot === 'cr1') {
      // ---- s2: air-to-air over the cloud sea; X on the engine, glow on the wing
      const tl = t - S('s2'); const pp = o.clone().add(V(-60 + tl * 22, 75, 0));
      placePlane(plCr, pp, 0, .02, Math.sin(t * .9) * .03); animPlane(plCr, t, { fan: 30, gear: false });
      const eng = plCr.engines[0].getWorldPosition(V(0, 0, 0)), wingC = PL(plCr, -1.2, -.4, 5.2);
      const a = eio(P(t, Wd('s2', 'motor') - .5, Wd('s2', 'motor') + .3)), b = eio(P(t, Wd('s2', 'asa') - .7, Wd('s2', 'asa') + .4));
      let cp = pp.clone().add(V(16, 2, 24)), lk = pp.clone().add(V(0, -1.5, 0));
      cp.lerp(eng.clone().add(V(7, .6, 7)), a); lk.lerp(eng.clone().add(V(0, -1.4, 0)), a);
      cp.lerp(pp.clone().add(V(-12, 11, 21)), b); lk.lerp(wingC.clone().add(V(0, -2.2, 0)), b);
      setCam(cp, lk, 40);
      const tx = Wd('s2', 'motor') + .35; xMotor.visible = t > tx && t < Wd('s2', 'asa') - .1; xMotor.position.copy(eng).add(V(1.2, 0, .6)); xMotor.scale.setScalar(.6 * pop(t, tx, .3)); xMotor.userData.face = true;
      wingHi.forEach(w => w.material.opacity = .55 * eo(P(t, Wd('s2', 'asa'), Wd('s2', 'asa') + .3)) * (.8 + .2 * Math.sin(t * 9)));
    } else if (shot === 'cr2') {
      // ---- s10: engine close-up: they don't lift, they push forward
      wingHi.forEach(w => w.material.opacity = 0);
      const tl = t - S('s10'); const pp = o.clone().add(V(300 + tl * 22, 80, 120));
      placePlane(plCr, pp, 0, .02, Math.sin(t * .8) * .02); animPlane(plCr, t, { fan: 42, gear: false });
      const eng = plCr.engines[0].getWorldPosition(V(0, 0, 0));
      const a = eio(P(t, S('s10'), Wd('s10', 'empurram') + .2));
      const cp = vlerp(eng.clone().add(V(5.5, -.5, 3.6)), eng.clone().add(V(.6, -.2, 8.5)), a);
      const lk = vlerp(eng.clone().add(V(.2, -.2, 0)), eng.clone().add(V(1.6, -.9, 0)), a);
      setCam(cp, lk, lerp(38, 46, a));
      const tu = Wd('s10', 'levantam'); setArrow(upArrowE, eng.clone().add(V(0, .9, 0)), V(0, 1, 0), 3.2 * eo(P(t, tu - .1, tu + .35)), .7);
      xUp.visible = t > tu + .35; xUp.position.copy(eng).add(V(0, 2.8, .2)); xUp.scale.setScalar(.55 * pop(t, tu + .35, .3)); xUp.userData.face = true;
      const te = Wd('s10', 'empurram'); setArrow(fwdArrow, eng.clone().add(V(1.6, 0, .2)), V(1, 0, 0), 5.5 * back(P(t, te - .1, te + .45)), .9);
      exhaust.forEach((s, i) => { const u = ((t * 1.6 + i / exhaust.length) % 1); s.visible = true; s.position.copy(PL(plCr, -1.4 - u * 22, -1.5 + u * .4, 3.3 + Math.sin(i * 7.1) * u * .8)); s.scale.setScalar(.6 + u * 3); s.material.opacity = .22 * (1 - u) * cl(u * 8); });
    } else {
      // ---- s12: sunset above the clouds, the plane rides into the sun
      wingHi.forEach(w => w.material.opacity = 0);
      const tl = t - S('s12'); const pp = o.clone().add(V(-120, 70, -100 - tl * 22));
      placePlane(plCr, pp, Math.PI / 2, .03, Math.sin(t * .6) * .04); animPlane(plCr, t, { fan: 30, gear: false });
      const a = eio(P(t, S('s12'), DUR));
      const cp = pp.clone().add(V(lerp(4, 22, a), lerp(-1.2, 7, a), lerp(16, 38, a)));
      setCam(cp, pp.clone().add(V(0, lerp(1.5, -3, a), -6)), lerp(42, 36, a));
      liftDots.forEach((s, i) => { const r = hash2(i, 3), q = hash2(i, 9); const u = ((t * .5 + r) % 1); s.visible = true; const side = i % 2 ? 1 : -1; s.position.copy(PL(plCr, lerp(1.5, -3, q), -3 + u * 2.6, side * lerp(1.5, 7.5, r))); s.scale.setScalar(.35 + .3 * q); s.material.opacity = .55 * Math.sin(u * Math.PI) * eo(P(t, S('s12') + .4, S('s12') + 1.2)); });
      contrail.forEach((s, i) => { const u = i / contrail.length; s.visible = true; const side = i % 2 ? 1 : -1; s.position.copy(PL(plCr, -3 - u * 60, -1.4 + u * .5, side * 3.3 * (1 + u * .2))); s.scale.setScalar(.5 + u * 5); s.material.opacity = .35 * (1 - u) * cl(u * 10); });
    }
  } else if (shot === 'tn') {
    // ---- s3..s7: wind tunnel
    const o = O('tn'); fill.intensity = 60; fill.position.copy(o).add(V(4, 8, 14));
    const tc = Wd('s3', 'corta');
    // slice
    const sk2 = eio(P(t, tc + .15, tc + 1.1)); sliceOff.visible = sk2 < .999; sliceOff.position.set(sk2 * 3, sk2 * 5, sk2 * 9); sliceOff.rotation.set(sk2 * .8, -sk2 * .9, sk2 * .4);
    cap.visible = t > tc + .15; cutGlow.visible = t > tc - .05 && t < tc + .6; cutGlow.material.color.set('#ffffff').multiplyScalar(5 * (1 - P(t, tc, tc + .6)));
    cutGlow.scale.x = eo(P(t, tc - .05, tc + .15)); cutGlow.rotation.z = Math.PI / 2; cutGlow.position.set(0, 0, .02);
    drawRange(edgeTop, P(t, Wd('s3', 'curvada') - .1, Wd('s3', 'curvada') + .6) * (t < S('s4') ? 1 : 1 - P(t, S('s4'), S('s4') + .4)));
    drawRange(edgeBot, P(t, Wd('s3', 'reta') - .1, Wd('s3', 'reta') + .6) * (t < S('s4') ? 1 : 1 - P(t, S('s4'), S('s4') + .4)));
    // pressure colormap
    pressU.amt.value = eo(P(t, S('s4') + .3, S('s4') + 1.2)); pressU.top.value = eo(P(t, Wd('s4', 'menos') - .2, Wd('s4', 'menos') + .5)); pressU.bot.value = eo(P(t, Wd('s5', 'mais') - .2, Wd('s5', 'mais') + .5));
    // lift: foil rises
    const ts6 = Wd('s6', 'pra'); const rise = .9 * elastic(P(t, ts6 - .1, ts6 + 1.2)); foil.position.y = rise;
    // smoke + particles
    const sOn = eo(P(t, S('s4') - .2, S('s4') + .6)); const hiTop = P(t, S('s4'), S('s4') + .5) * (1 - P(t, S('s5'), S('s5') + .4)), hiBot = P(t, S('s5'), S('s5') + .4) * (1 - P(t, S('s6'), S('s6') + .4));
    for (const s of SL) { s.rib.visible = sOn > 0; s.rib.position.y = rise * Math.exp(-Math.abs(s.y0) / 3); const emph = s.top ? hiTop : hiBot, dim = s.top ? hiBot : hiTop; s.rib.material.color.set('#ffffff').multiplyScalar(sOn * (.16 + .34 * emph - .1 * dim)); s.rib.material.map.offset.x = -t * s.spd * 1.3; }
    for (const q of parts) { const s = q.s; const u = (q.ph + t * s.spd * 6 / s.len) % 1; q.m.visible = sOn > .3; const p = s.curve.getPointAt(u), tg = s.curve.getTangentAt(u); q.m.position.set(o.x + p.x, p.y + s.rib.position.y, 1.25); q.m.quaternion.setFromUnitVectors(V(0, 1, 0), tg); const emph = s.top ? hiTop : hiBot; q.m.scale.setScalar(sOn * (.7 + .6 * emph) * Math.sin(u * Math.PI) ** .3); }
    const fw = (x, y) => foil.localToWorld(V(x, y, 1.0));
    foil.updateMatrixWorld(true);
    const ku = eo(P(t, Wd('s4', 'aperta') - .1, Wd('s4', 'aperta') + .4)) * (1 - P(t, S('s6'), S('s6') + .4));
    pArrowsUp.forEach((a, i) => { const x = -3 + i * 1.5; const top = naca4(x + CH / 2).up; setArrow(a, fw(x, top + 1.9), V(Math.sin(AOA), -1, 0), 1.2 * ku, .55); });
    const kl = eo(P(t, Wd('s5', 'empurra') - .1, Wd('s5', 'empurra') + .4)) * (1 - P(t, S('s6'), S('s6') + .4));
    pArrowsLo.forEach((a, i) => { const x = -3 + i * 1.5; const lo = naca4(x + CH / 2).lo; setArrow(a, fw(x, lo - 3.6), V(-Math.sin(AOA), 1, 0), 2.9 * kl * back(P(t, Wd('s5', 'empurra') + i * .06, Wd('s5', 'empurra') + .4 + i * .06)), .8); });
    const kL = back(P(t, ts6 - .1, ts6 + .5)) * (1 + .12 * Math.sin(t * 6) * P(t, ts6 + .5, ts6 + 1));
    setArrow(liftArrow, fw(-.5, 1.4), V(0, 1, 0), 6.2 * kL * (t > Wd('s7', 'aí') ? 1 + .25 * eo(P(t, Wd('s7', 'cima') - .2, Wd('s7', 'cima') + .3)) : 1), 1.25);
    const td = Wd('s7', 'baixo') - .4; const kd = eo(P(t, td, td + .6));
    setArrow(downArrow, fw(5.2, -1.2), V(.75, -1, 0), 4.2 * kd, .9);
    downSmoke.forEach((s, i) => { const u = ((t * .55 + i / downSmoke.length) % 1); s.visible = t > S('s7') - .3; s.position.copy(o).add(V(4.8 + u * 9, -.5 - u * 6.5 + rise * .4, .5 + Math.sin(i * 3.1) * 1.5)); s.scale.setScalar(1 + u * 3); s.material.opacity = .28 * Math.sin(u * Math.PI) * eo(P(t, S('s7') - .3, S('s7') + .5)); });
    // camera choreography
    const cam0 = { p: V(15, 7, 21), l: V(0, -1.4, -4) }, camF = { p: V(0, 1, 27), l: V(0, -1.8, -2) };
    const kF = eio(P(t, tc + .6, Wd('s3', 'curvada')));
    let cp = vlerp(cam0.p, camF.p, kF), lk = vlerp(cam0.l, camF.l, kF);
    cp.x += Math.sin(t * .4) * .6 * (1 - kF) + (t - S('s3')) * -.25 * (1 - kF);
    const k4 = eio(P(t, S('s4') - .1, S('s4') + .9)) * (1 - eio(P(t, S('s5') - .2, S('s5') + .6)));
    const k5 = eio(P(t, S('s5') - .2, S('s5') + .6)) * (1 - eio(P(t, S('s6') - .2, S('s6') + .6)));
    const k6 = eio(P(t, S('s6') - .2, S('s6') + .6)) * (1 - eio(P(t, S('s7') - .2, S('s7') + .7)));
    const k7 = eio(P(t, S('s7') - .2, S('s7') + .7));
    cp.add(V(-2, 3.5, -6).multiplyScalar(k4)); lk.add(V(-1, 3, 0).multiplyScalar(k4));
    cp.add(V(-2, -2.5, -5).multiplyScalar(k5)); lk.add(V(-1, -3.2, 0).multiplyScalar(k5));
    cp.add(V(0, 2.5, 4).multiplyScalar(k6)); lk.add(V(0, 2.4, 0).multiplyScalar(k6));
    cp.add(V(4, 1.5, 5).multiplyScalar(k7)); lk.add(V(3.5, 1.6, 0).multiplyScalar(k7));
    setCam(cp.add(o), lk.add(o), 40);
  } else if (shot === 'ca') {
    // ---- s8: hand out of the car window
    const o = O('ca'); const tl = t - S('s8');
    carIn.position.copy(o).add(V(0, 1.4, -2)); carIn.rotation.set(Math.sin(t * 11) * .002, 0, Math.sin(t * 7.3) * .003); carIn.updateMatrixWorld(true);
    caScroll.children.forEach(g => { g.position.x = (((g.userData.x0 - t * 26) % 600) + 600) % 600 - 300; g.position.z = g.userData.z; });
    caRoadT.offset.x = t * 26 / 4000 * 200;
    const ti = Wd('s8', 'inclina'), tv = Wd('s8', 'levanta');
    const out = eio(P(t, S('s8') + .3, S('s8') + 1.6));
    const tilt = .38 * eio(P(t, ti - .1, ti + .5)); const lift = 1.0 * eo(P(t, tv - .05, tv + .7)) + .06 * Math.sin(t * 13) * out;
    hand.position.set(.4 + Math.sin(t * 5) * .03 * out, -.15 + lift, lerp(-1.5, 4.1, out)); hand.rotation.set(-.05 - lift * .18, -.12, 0); palmG.rotation.z = tilt + Math.sin(t * 17) * .015 * out;
    fingers.forEach(([f, f2], i) => { f.rotation.x = .04 + Math.sin(t * 15 + i) * .03 * out; f2.rotation.x = .06; });
    windS.forEach((m, i) => { const r = hash2(i, 1), q = hash2(i, 2); const u = ((t * (1.6 + r) + q) % 1); m.visible = tl > .8; m.position.set(lerp(5, -5, u), -.4 + r * 2.8 + (Math.abs(lerp(5, -5, u) - .4) < 1.2 ? tilt * 1.2 : 0), 3.2 + q * 3.5); m.rotation.z = Math.PI / 2; m.material.opacity = .45 * Math.sin(u * Math.PI) * P(tl, .8, 1.4); });
    const hp = carIn.localToWorld(V(.4, -.15 + lift + .4, 4.6));
    setArrow(handLift, hp, V(0, 1, 0), 2.4 * back(P(t, tv, tv + .5)), .55);
    const cp = carIn.localToWorld(V(-.2, .55, -3.6)), lk = carIn.localToWorld(V(.6, .5 + lift * .25, 6));
    setCam(cp, lk, 50);
  } else if (shot === 'rw1') {
    // ---- s9: takeoff roll, 300 km/h, then crane up over the huge runway
    const o = O('rw'); const tl = t - S('s9'); const tLO = Wd('s9', 'hora') + .1 - S('s9');
    const v0 = 8, v1 = 17, acc = (v1 - v0) / tLO; const x = tl < tLO ? v0 * tl + .5 * acc * tl * tl : v0 * tLO + .5 * acc * tLO * tLO + v1 * (tl - tLO);
    const climb = Math.max(0, tl - tLO); const pitch = .16 * eo(P(tl, tLO - .3, tLO + .6)); const y = 2.4 + climb * climb * 1.6 + climb * 2.2;
    const pp = o.clone().add(V(150 + x, y, 0)); placePlane(plRw, pp, 0, pitch); animPlane(plRw, t, { fan: 55, flap: .45, gear: climb < 1.6 });
    const kmh = lerp(150, 300, cl(tl / tLO)); hudEl.style.opacity = win(t, S('s9') + .1, Wd('s9', 'pista') - .2, .3).toFixed(3); drawHud(kmh, +hudEl.style.opacity);
    const tp = Wd('s9', 'pista'); const c = eio(P(t, tp - .4, tp + 1.6));
    const cpA = o.clone().add(V(150 + x - 9, 1.1, 21)), lkA = pp.clone().add(V(2, -.5, 0));
    const cpB = o.clone().add(V(150 + x - 55, 45, 55)), lkB = pp.clone().add(V(22, -6, 0));
    setCam(vlerp(cpA, cpB, c), vlerp(lkA, lkB, c), lerp(44, 50, c));
    smoke.forEach((s, i) => { const u = ((t * 1.2 + i / smoke.length) % 1); s.visible = climb < .3; s.position.copy(PL(plRw, -1 - u * 14, -2.2 + u * .8, (i % 2 ? 1 : -1) * (1 + u))); s.scale.setScalar(1 + u * 3); s.material.opacity = .06 * (1 - u); s.material.color.set('#f2eee8'); });
  } else if (shot === 'rw2') {
    // ---- s11: through the cabin window, flaps extend on final approach
    const o = O('rw'); const tl = t - S('s11'); const dur = S('s12') - S('s11'); const k = tl / dur;
    const pp = o.clone().add(V(lerp(-420, -150, k), lerp(42, 14, k), 0)); placePlane(plRw, pp, 0, .03, Math.sin(t * .9) * .02);
    const tf = Wd('s11', 'flaps'); animPlane(plRw, t, { fan: 22, flap: eio(P(t, tf - .1, tf + 1.1)), gear: true });
    const kk = eio(P(t, S('s11'), S('s12'))); const cpL = V(lerp(-10, -8, kk), lerp(4.6, 3.6, kk), lerp(8.5, 7.5, kk)), lkL = V(-2.2, -.9, 3.6);
    const cp = PL(plRw, ...cpL), lk = PL(plRw, ...lkL); const shake = V(Math.sin(t * 23) * .006, Math.sin(t * 31) * .006, 0);
    setCam(cp.add(shake), lk, 44);
    const dir = lk.clone().sub(cp).normalize(); cabinWin.userData.d = dir; cabinWin.scale.setScalar(.55);
  }

  // whip / dive cuts
  let whip = 0, blur = 0, flash = 0;
  for (const c of CUTS) { const d = t - c.t, k = 1 - Math.abs(d) / .17; if (k <= 0) continue; if (c.k === 'whip') { const e = k * k; whip += (d < 0 ? 1 : -1) * c.d * e * .55; blur = Math.max(blur, e); } else { flash = Math.max(flash, k * k); blur = Math.max(blur, k * .4); } }
  const dir = cam.l.clone().sub(cam.p); dir.applyAxisAngle(V(0, 1, 0), whip); cam.l.copy(cam.p).add(dir);
  camera.position.copy(cam.p); camera.fov = cam.fov; camera.updateProjectionMatrix(); camera.lookAt(cam.l); camera.updateMatrixWorld();
  blurPass.uniforms.amount.value = blur * .09; flashEl.style.opacity = (flash * .9).toFixed(3);
  sky.position.copy(camera.position);
  aimSun(setN === 'tn' ? cam.l.clone() : cam.l.clone());
  for (const x of [xMotor, xUp]) if (x.visible) orient(x);
  if (shot === 'rw2') { const d = V(0, 0, -1).applyQuaternion(camera.quaternion); cabinWin.position.copy(camera.position).addScaledVector(d, 1.6); cabinWin.quaternion.copy(camera.quaternion); }
  drawEleph(t);
}

function uiAt(t) {
  let cur = null; for (const w of allWords) if (t >= w.start && t < w.end2) cur = w;
  if (cur) {
    const word = cur.w.charAt(0).toUpperCase() + cur.w.slice(1);
    capEl.textContent = word; capEl.style.color = cur.hl ? '#FFD21F' : '#ffffff';
    const s = .7 + .3 * back(P(t, cur.start, cur.start + .12)); capEl.style.transform = `scale(${s.toFixed(3)}) rotate(${(cur.hl ? -2 : 0)}deg)`;
    capEl.style.fontSize = word.length > 9 ? '104px' : '124px';
  } else capEl.textContent = '';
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
window.renderAt = t => { setState(t); uiAt(t); composer.render(); };
window.DURATION = DUR;
await document.fonts.load('900 100px Inter');
window.renderAt(0);
window.READY = true;
