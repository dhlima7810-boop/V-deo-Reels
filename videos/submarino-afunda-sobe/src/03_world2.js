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
