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
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .62;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, .05, 20000);
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 10, aperture: .002, maxblur: .006 }); bokeh.enabled = false; composer.addPass(bokeh);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .28, .6, .92); composer.addPass(bloom);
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
scene.fog = new THREE.FogExp2('#e7c9a8', .0012);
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
const paint = () => PM({ map: liveryTex, roughnessMap: roughTex, roughness: .5, metalness: .15, clearcoat: .8, clearcoatRoughness: .18 });
const alu = PM({ color: '#c9ced6', metalness: .9, roughness: .32 });
const darkAlu = PM({ color: '#5b616b', metalness: .85, roughness: .4 });
const white = PM({ color: '#f2f3f5', roughness: .35, metalness: .1, clearcoat: .6, clearcoatRoughness: .2 });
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
  const fair = mk(new THREE.SphereGeometry(1, 24, 12), white, .2, -.7, 0, body); fair.scale.set(3.2, .5, 1.05);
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
