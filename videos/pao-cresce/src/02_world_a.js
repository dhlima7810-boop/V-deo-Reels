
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
