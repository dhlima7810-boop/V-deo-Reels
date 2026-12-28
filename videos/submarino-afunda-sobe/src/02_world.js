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
