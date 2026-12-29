
// ===================================================================================== SHOT: micro
const starchMatF = starchMat.clone(); starchMatF.emissive = new THREE.Color('#ffb020'); starchMatF.emissiveIntensity = 0; starchTop.material = starchMatF; starchBot.material = starchMatF;
const xSp = sprite(xTex2, sMicro, 1), lockSp = sprite(lockTex, sMicro, 1);
const T_NET = 26.5, Y_CEIL = 16.3;
const LEVI_P = V(3.4, 2.8, 0);
const bubSeed = Array.from({ length: 72 }, (_, i) => ({ e: i % 6, t0: 20.5 + Math.floor(i / 6) * .55 + (i % 6) * .09 + hash2(i, 9) * .15, v: 3.0 + hash2(i, 3) * 1.6, r: .55 + hash2(i, 4) * .55, ph: hash2(i, 8) * 6 }));
bubSeed[0].t0 = 21.8; bubSeed[0].r = 1.5; bubSeed[0].e = 0;
function microShot(t, ln) {
  const ox = 300, sn = 'micro';
  hemi.intensity = 1.5; hemi.color.set('#ffe0bb'); hemi.groundColor.set('#6a3a1e');
  camLight.position.set(ox + 5, 10, 22); camLight.intensity = 90; camLight.distance = 90; camLight.color.set('#ffe6c8');
  bgGran.forEach(g => g.position.set(g.userData.base.x + Math.sin(t * .15 + g.userData.ph) * 2.5, g.userData.base.y + Math.cos(t * .12 + g.userData.ph) * 2, g.userData.base.z));
  const dp = microDust.geo.attributes.position; for (let i = 0; i < microDust.n; i++) { const b = microDust.base[i]; dp.setXYZ(i, b[0] + Math.sin(t * .3 + b[3]) * 3, b[1] + Math.cos(t * .27 + b[3]) * 2 + (t * .6 * (.3 + b[3] / 8)) % 4, b[2]); } dp.needsUpdate = true;
  const s3 = ln === 's3', s4 = ln === 's4', s5 = ln === 's5', s6 = ln === 's6';
  const tw = Wd('s3', 'com');
  // cells
  const wake = eo(P(t, 14.3, 15.4)), fl = eo(P(t, 15.0, 16.4)), hungry = t > 14.9;
  const lp = s3 ? V(0, 2.2, 0) : LEVI_P.clone();
  const chew = (t > 19.0 && t < 22.2) ? .3 + .3 * Math.sin(t * 9.5) : 0;
  const mood = t < 14.9 ? 'sleep' : t < 16.9 ? 'hungry' : (t > 19.0 && t < 22.2) ? 'eat' : t < 19.0 ? 'happy' : 'joy';
  const grow = 1 + .28 * wake + .12 * eo(P(t, 21, 23));
  const growl = (t > 15.55 && t < 16.4) ? 1 + .09 * Math.sin((t - 15.55) * 38) : 1;
  const base = s3 ? 1.15 : 1.05;
  applyCell(levi, { vis: true, pos: lp.clone().add(V(0, Math.sin(t * 1.6) * .25, 0)), s: base * grow, dry: 1 - wake, flush: fl * .9, mood, open: mood === 'eat' ? chew + .1 : mood === 'hungry' ? .55 : mood === 'joy' ? .5 : undefined, ry: s3 ? .0 + Math.sin(t * .7) * .12 : s4 ? -.6 : s5 ? -.2 + Math.sin(t * .8) * .2 : -.1, rz: Math.sin(t * 2.1) * .05 * wake, sq: (1 + .04 * Math.sin(t * 3)) * growl * (1 + (mood === 'eat' ? .03 * Math.sin(t * 9.5) : 0)), px: s4 ? -.12 : 0, py: 0, ph: 0, glow: .5 * fl }, t);
  friends.forEach((f, i) => { const q = FR[i]; const dr = 1 - eo(P(t, 14.0 + (i % 5) * .13, 15.2 + (i % 5) * .13)); const x = Math.cos(q.a + t * .04) * q.rad, y = q.y + Math.sin(t * .6 + q.ph) * .8; applyCell(f, { vis: true, pos: V(x, y, q.z), s: q.sc * (1 + .25 * (1 - dr)), dry: dr, flush: fl * .8, mood: t < 14.9 + (i % 4) * .1 ? 'sleep' : 'happy', ph: q.ph, ry: -x * .02 + .2, rz: Math.sin(t + q.ph) * .08, sq: 1 + .04 * Math.sin(t * 2.5 + q.ph) }, t); });
  // z z z
  zSp.forEach((z, i) => { const a = i < 3 ? lp.clone().add(V(1.3 + i * .4, 3.2, 1)) : friends[i - 3].root.position.clone().add(V(1.0, 2.6, 2)); const f = (t * .45 + i / 6) % 1; const on = (1 - sstep(14.3, 15.0, t)); z.visible = on > .01 && s3; z.position.copy(a).add(V(f * 1.6, f * 3.6, 0)); z.scale.setScalar(1.1 * (.5 + f * .8)); z.material.opacity = on * Math.sin(f * Math.PI); });
  // water drops
  for (let i = 0; i < 16; i++) { const t0 = 13.35 + i * .115, tt = t - t0, tx = i % 4 === 0 ? (hash2(i, 1) - .5) * 1.6 : (hash2(i, 2) - .5) * 17, ty = i % 4 === 0 ? 3.2 : 1 + hash2(i, 6) * 6, tz = i % 4 === 0 ? 1.2 : (hash2(i, 7) - .5) * 12 - 4; if (!s3 || tt < 0 || tt > 2) { dropPool.hide(i); continue; } const y = 28 - 24 * tt - 14 * tt * tt * .0; const land = (28 - ty) / 24; if (tt < land) dropPool.put(i, tx, y, tz, .9, 0, 0, 0, 1.25 + tt * .0, .9); else { const k = (tt - land) / .35; if (k > 1) dropPool.hide(i); else dropPool.put(i, tx, ty, tz, .9 * (1 + k * 1.4), 0, 0, 0, .9 * (1 - k * .85), .9 * (1 + k * 1.4)); } }
  dropPool.commit(); dropPool.im.visible = s3;
  // starch granule + sugar
  const gP = V(-3.6, 4.3, 0), sep = eo(P(t, 18.1, 19.0)), gv = (s4 || s5);
  starchTop.visible = starchBot.visible = starchCore.visible = gv;
  starchMatF.emissiveIntensity = (1 - sep) * (.2 + .25 * Math.sin(t * 6)) * sstep(17.3, 17.7, t);
  starchTop.position.set(gP.x, gP.y + sep * 2.6, gP.z); starchTop.rotation.z = -sep * .6; starchBot.position.set(gP.x, gP.y - sep * 1.3, gP.z); starchBot.rotation.z = sep * .5;
  starchTop.scale.setScalar(.78); starchBot.scale.setScalar(.78); starchCore.position.copy(gP); starchCore.scale.setScalar(Math.max(.001, sep * .8 * (1 - .8 * P(t, 19.6, 21.5)))); starchCore.visible = gv && sep > .02;
  const lm = lp.clone().add(V(0, -.7, 2.7));
  for (let j = 0; j < 40; j++) {
    const t0 = 18.4 + j * .035, u = (t - t0) / 1.15;
    if (!gv || u < 0 || u > 1) { sugarPool.hide(j); continue; }
    const a = gP.clone().add(V((hash2(j, 3) - .5) * 1.2, (hash2(j, 4) - .5) * 1.2, (hash2(j, 5) - .2) * 1.5)), c = a.clone().lerp(lm, .5).add(V(0, 5 + hash2(j, 6) * 2, 1));
    const e = eio(u), p = a.clone().multiplyScalar((1 - e) * (1 - e)).add(c.clone().multiplyScalar(2 * e * (1 - e))).add(lm.clone().multiplyScalar(e * e));
    sugarPool.put(j, p.x, p.y, p.z, 1 - .5 * e * e, t * 4 + j, t * 5 + j * 2, t * 3, null, null);
  }
  sugarPool.commit(); sugarPool.im.visible = gv;
  // co2 bubbles
  const ceilK = sstep(T_NET - .6, T_NET + .5, t);
  for (let i = 0; i < 72; i++) {
    const b = bubSeed[i], tau = t - b.t0; if (!(s5 || s6) || tau < 0) { gasPool.hide(i); popPool.hide(i); continue; }
    const em = b.e === 0 ? lp.clone().add(V(.4, .2, 2.0)) : friends[b.e - 1].root.position.clone().add(V(0, .6, 2));
    const x0 = em.x + (b.e === 0 ? 0 : 0), y0 = em.y, rad = b.r * back(P(tau, 0, .5)), x = x0 + Math.sin(t * 1.3 + b.ph) * (.7 + tau * .12), z = em.z + Math.cos(t * 1.1 + b.ph) * .8 + tau * .15;
    const ta = b.t0 + (Y_CEIL - y0) / b.v; let y = y0 + b.v * tau, sy = 1;
    if (ta < T_NET) { if (t > ta) { gasPool.hide(i); const k = (t - ta) / .38; if (k < 1) popPool.put(i, x, Y_CEIL, z, b.r * (1.2 + 2.6 * k) * (1 - k * .7), -1.1, 0, 0); else popPool.hide(i); continue; } popPool.hide(i); }
    else { popPool.hide(i); if (y > Y_CEIL - rad * .8) { y = Y_CEIL - rad * .8; sy = .78; } }
    gasPool.put(i, x, y, z, rad, 0, 0, 0, rad * sy, rad);
  }
  gasPool.commit(); popPool.commit(); gasPool.im.visible = popPool.im.visible = s5 || s6;
  film.material.opacity = .16 * sstep(23.9, 24.6, t) * (s6 ? 1 : 0); film.position.y = 17 + Math.sin(t * 3) * .12;
  netLines.material.opacity = .85 * ceilK * (s6 ? 1 : 0) * (.8 + .2 * Math.sin(t * 5)); netLines.visible = s6 && ceilK > .01;
  const xk = s6 ? pop(t, Wd('s6', 'crescer') - .1, .4) * (1 - sstep(26.0, 26.3, t)) : 0; xSp.visible = xk > .01; xSp.position.set(-1, 11.5, 2); xSp.scale.setScalar(5 * xk); xSp.material.rotation = Math.sin(t * 5) * .1;
  const lk = s6 ? pop(t, Wd('s6', 'preso') - .15, .45) : 0; lockSp.visible = lk > .01; lockSp.position.set(0, 12.5, 4); lockSp.scale.setScalar(5.2 * lk); lockSp.material.rotation = Math.sin(t * 6) * .12;
  heartSp.visible = false;
  // cameras
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1]));
  if (s3) setCam(V(ox + lerp(-5, 1.5, eio(u)), lerp(4, 5, u), lerp(32, 25, eio(u))), V(ox, 3.2, 0), 46);
  if (s4) setCam(V(ox + lerp(4, .5, eio(u)), lerp(5, 6, u), lerp(31, 26, eio(u))), V(ox + .2, 3.6, 0), 48);
  if (s5) { const a = lerp(-.45, .25, u); setCam(V(ox + 3.4 + Math.sin(a) * 24, lerp(3, 8.5, eio(u)), Math.cos(a) * 24), V(ox + 2.2, lerp(3.6, 8.5, eio(u)), 0), 50); }
  if (s6) setCam(V(ox + lerp(-5, 2.5, eio(u)), lerp(4, 11.5, eio(u)), lerp(38, 33, u)), V(ox + 1, lerp(6.5, 12, eio(u)), 0), 52);
}

// ===================================================================================== SHOT: net
const bump = (t, c, w) => Math.exp(-Math.pow((t - c) / w, 2));
const NP = NODES.map(p => p.clone()), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = V(0, 1, 0);
const protBase = Array.from({ length: 18 }, (_, i) => V((hash2(i, 31) - .5) * 20, (hash2(i, 32) - .5) * 14, (hash2(i, 33) - .5) * 14));
function netShot(t, ln) {
  const ox = 600; const s7 = ln === 's7', s8 = ln === 's8';
  hemi.intensity = 1.5; hemi.color.set('#ffe0bb'); hemi.groundColor.set('#6a3a1e');
  camLight.position.set(ox + 6, 12, 26); camLight.intensity = 110; camLight.distance = 110; camLight.color.set('#ffe6c8');
  const pr = bump(t, 28.78, .22) + bump(t, 29.46, .22);
  const R = 5.6 * eio(P(t, 33.65, 36.4)) + (t > 33.6 ? .12 * Math.sin(t * 7) * eo(P(t, 33.7, 34.4)) : 0);
  const elas = sstep(32.0, 32.5, t), amp = .12 + .5 * elas * (1 - sstep(36, 37, t) * .3);
  NODES.forEach((b, i) => {
    let x = b.x * (1 - .17 * pr), y = b.y * (1 + .08 * pr), z = b.z * (1 + .08 * pr);
    x += Math.sin(t * 2.3 + i * 1.7) * amp * .8; y += Math.sin(t * 1.9 + i * 2.3) * amp * .8; z += Math.sin(t * 2.7 + i) * amp * .8;
    const d = Math.hypot(x, y, z) + 1e-6, dn = Math.sqrt(d * d + 1.25 * R * R) * (1 + .018 * R);
    NP[i].set(x / d * dn, y / d * dn, z / d * dn);
  });
  const showNet = s7 || s8;
  for (let i = 0; i < NODES.length; i++) { const k = pop(t, 29.45 + hash2(i, 41) * 2.2, .4); k > .01 && showNet ? beadPool.put(i, NP[i].x, NP[i].y, NP[i].z, k * (1 + .5 * Math.exp(-0))) : beadPool.hide(i); }
  beadPool.commit();
  EDGES.forEach(([a, b], e) => {
    const A = NP[a], B = NP[b], mid = A.clone().add(B).multiplyScalar(.5), te = 29.8 + mid.length() / 11 * 1.5 + hash2(e, 17) * .6, g = showNet ? eo(P(t, te, te + .6)) : 0;
    if (g < .01) { _m.makeScale(0, 0, 0); strandIM.setMatrixAt(e, _m); return; }
    const dir = B.clone().sub(A), len = dir.length(), L = len * g, rad = .13 * cl(Math.sqrt(8 / len), .45, 1.2) * (1 + .5 * Math.exp(-Math.pow((t - Wd('s7', 'glúten')) / .35, 2)));
    _q.setFromUnitVectors(_up, dir.clone().normalize()); const c = A.clone().add(dir.clone().normalize().multiplyScalar(L / 2)); _m.compose(c, _q, _s.set(rad, L, rad)); strandIM.setMatrixAt(e, _m);
  });
  strandIM.instanceMatrix.needsUpdate = true; strandIM.material.emissiveIntensity = .3 + .5 * bump(t, Wd('s7', 'glúten') + .2, .5) + .25 * bump(t, Wd('s7', 'elástica'), .6);
  // proteins
  for (let i = 0; i < 18; i++) { const f = eo(P(t, 29.55, 30.4)), p = protBase[i].clone().lerp(NP[i], f), sc = pop(t, 29.15 + i * .02, .4) * (1 - sstep(30.25, 30.6, t)) * .95 * (s7 ? 1 : 0); if (sc > .01) protPool.put(i, p.x + Math.sin(t * 2 + i) * .4 * (1 - f), p.y + Math.cos(t * 2.3 + i) * .4 * (1 - f), p.z, sc, t * 1.3 + i, t * .9, 0); else protPool.hide(i); }
  protPool.commit();
  // hands + kneaded dough
  const hk = win(t, 28.4, 29.95, .35), side = (s) => s * (lerp(26, 13.2, hk) - 4.2 * pr * hk);
  handL.visible = handR.visible = hk > .01 && s7; handL.position.set(-side(1) * 1, -1, 0); handL.rotation.set(0, 0, -Math.PI / 2); handR.position.set(side(1), -1, 0); handR.rotation.set(0, 0, Math.PI / 2);
  const kb = hk > .01 && s7 ? 1 - sstep(29.5, 30.2, t) : 0; kneadBlob.visible = kb > .01; kneadBlob.scale.set(Math.max(.001, 7.4 * (1 - .17 * pr)) * kb, 6.2 * (1 + .08 * pr) * kb, 5.8 * (1 + .08 * pr) * kb);
  // gas ball, skin, balloon, block
  gasBall.visible = R > .05 && showNet; gasBall.scale.setScalar(Math.max(R * .96, .001)); gasBall.material.emissiveIntensity = .2 + .1 * Math.sin(t * 5);
  const sk = sstep(34.8, 35.5, t) * (1 - sstep(36.3, 36.8, t)); skin.visible = sk > .01; skin.scale.setScalar(R + .75 + .08 * Math.sin(t * 9)); skin.material.opacity = .26 * sk;
  const bk = s8 ? pop(t, Wd('s8', 'balão') - .1, .45) * (1 - sstep(36.2, 36.5, t)) : 0; balloonSp.visible = bk > .01; balloonSp.position.set(-11, 9, 4); balloonSp.scale.setScalar(8.5 * bk); balloonSp.material.rotation = Math.sin(t * 3) * .15;
  const bl = sstep(36.4, 37.2, t) * (s8 ? 1 : 0), ex = eio(P(t, 36.4, 38.3));
  blockMat.opacity = .34 * bl; doughBlock.visible = bl > .01; doughBlock.scale.set(1.0 + .05 * ex, .78 + .36 * ex, 1.0 + .05 * ex); doughBlock.position.y = -15 * (1 - (.78 + .36 * ex)) * -1 + 0;
  BB.forEach((b, i) => { if (bl < .02) { blkBub.hide(i); return; } blkBub.put(i, b[0] * (1 + .05 * ex), b[1] * (.78 + .36 * ex), b[2], b[3] * (.6 + 1.1 * ex) * bl); }); blkBub.commit(); blkBub.im.material.opacity = .5 * bl; blkBub.im.visible = bl > .02;
  netLevi.root.visible = false; applyCell(netLevi, { vis: showNet, pos: V(-12.5, -11, 12), s: 1.9, mood: s8 && t > 36.3 ? 'wow' : 'happy', ry: .4, rz: Math.sin(t * 2) * .06, ph: 2, flush: .8, open: s8 && t > 36.3 ? .8 : undefined, px: .1, py: .05 }, t);
  // cameras
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1])), a7 = lerp(-.3, .45, P(t, S('s7'), S('s8')));
  if (s7) setCam(V(ox + Math.sin(a7) * lerp(56, 47, eio(u)), lerp(3, 5, u), Math.cos(a7) * lerp(56, 47, eio(u))), V(ox, 0, 0), 46);
  if (s8) { const a = lerp(.45, .85, u), pull = eio(P(t, 36.2, 38.3)), d = lerp(46, 108, pull); setCam(V(ox + Math.sin(a) * d, lerp(5, 16, pull), Math.cos(a) * d), V(ox, lerp(0, 3, pull), 0), lerp(46, 44, pull)); }
}

// ===================================================================================== SHOT: oven
const leviOP = V(5.4, 2.2, 8.5);
const reactSeed = Array.from({ length: 28 }, (_, k) => { const x = (hash2(k, 51) - .5) * 9, ph = hash2(k, 52); return { x, t0: 47.1 + hash2(k, 53) * 2.1, side: k % 2 ? 1 : -1, spot: k % 10, ph }; });
let lastTemp = -1;
function ovenShot(t, ln) {
  const ox = 900, s9 = ln === 's9', s10 = ln === 's10', s11 = ln === 's11';
  hemi.intensity = s11 ? .3 : .55; hemi.color.set('#ffb070'); hemi.groundColor.set('#4a2410');
  coilMat.color.set(FLAME).multiplyScalar(2.1 + .35 * Math.sin(t * 7) + .25 * Math.sin(t * 13.3));
  ovenLights.forEach((l, i) => l.intensity = (s11 ? 170 : 330) * (.85 + .15 * Math.sin(t * 5 + i * 2)));
  camLight.position.set(ox, 8, 34); camLight.intensity = s11 ? 12 : 22; camLight.distance = 90; camLight.color.set('#ffb26a');
  loafO.root.visible = s9 || s10; loafFull.root.visible = s11;
  const spring = eo(P(t, 38.9, 41.8)); loafO.root.scale.setScalar(.58 * (1 + .07 * spring));
  loafO.crumb.draw({ sc: lerp(.8, 1.5, spring), firm: eo(P(t, 45.0, 46.0)), cook: 0, seed: 12 });
  loafO.crust.color.set('#e9d4a2').lerp(new THREE.Color('#d9aa62'), eo(P(t, 39, 46)) * .5);
  const cook = eo(P(t, 48.3, 51.2)); loafFull.crust.color.set('#e9d4a2').lerp(new THREE.Color('#d99a48'), cook).lerp(new THREE.Color('#a8631f'), Math.pow(cook, 2.2) * .8);
  loafFull.slits.forEach(s => s.material.color.set('#f1dcae').lerp(new THREE.Color('#e6c07c'), cook)); loafFull.root.scale.setScalar(.58 * 1.07);
  // thermometer
  const temp = lerp(24, 60, eio(P(t, 38.45, 42.4))), th = cl((temp - 20) / 44);
  thermo.g.visible = tempSp.visible = s9 || s10; thermo.g.position.set(-4.6, 3.6, 8.5); thermo.g.scale.setScalar(.5); const fh = .8 + 12.4 * th; thermo.fill.scale.y = fh; thermo.fill.position.y = -7 + fh / 2;
  const ti = Math.round(temp); if (ti !== lastTemp && (s9 || s10)) { tempTex.draw(`${ti}°C`); lastTemp = ti; } tempSp.position.set(-3.8, 9.4, 8.5); tempSp.scale.set(5, 2.5, 1);
  // Levi in the oven
  const bye = s10 ? eo(P(t, Wd('s10', 'leveduras') + .1, Wd('s10', 'leveduras') + 1.4)) : 0, gone = 1 - sstep(44.7, 45.2, t);
  applyCell(leviO, { vis: (s9 || s10) && gone > .01, pos: leviOP.clone().add(V(0, Math.sin(t * 2) * .2 + .3 * bye, 0)), s: .78 * gone * pop(t, 38.7, .5), mood: s10 && t > 43.2 ? 'bye' : 'happy', pale: bye, dry: bye * .5, flush: .6 * (1 - bye), ry: -.5, rz: Math.sin(t * 8 * (1 - bye)) * .1, ph: 3, open: bye > .1 ? .15 : .4 }, t);
  // chemistry particles + browning (s11)
  const surf = x => (2.45 * 1 + 7 * Math.sqrt(Math.max(0, 1 - Math.pow(x / 12, 2)))) * .62;
  brownSpots.forEach(s => s.material.opacity = 0);
  reactSeed.forEach((r, k) => {
    const u = (t - r.t0) / 1.2; if (!s11 || u < 0 || u > 1) { reactPool1.hide(k); reactPool2.hide(k); if (s11 && u >= 1 && u < 2.6) { const s = brownSpots[r.spot]; s.position.set(r.x * .6, surf(r.x * .6 / .58 * .58) + .35, hash2(k, 7) * 3 - 1); s.scale.setScalar(2.8 + 1.2 * Math.sin(t * 4 + k)); s.material.opacity = Math.max(s.material.opacity, .55 * (1 - (u - 1) / 1.6)); } return; }
    const e = eio(u), tx = r.x * .6, ty = surf(tx) + .6, tz = 1.5, sx = tx + r.side * 12, sy = ty + 7 + hash2(k, 8) * 3, sz = 6 + hash2(k, 9) * 4, wob = Math.sin(u * 9 + k) * .5 * (1 - e);
    const x = lerp(sx, tx + r.side * .35, e), y = lerp(sy, ty, e) + wob, z = lerp(sz, tz, e);
    if (r.side < 0) { reactPool1.put(k, x, y, z, (1 - .3 * e) * 1, t * 3 + k, t * 2, 0); reactPool2.hide(k); } else { reactPool2.put(k, x, y, z, 1 - .3 * e); reactPool1.hide(k); }
  });
  reactPool1.commit(); reactPool2.commit(); reactPool1.im.visible = reactPool2.im.visible = s11; brownSpots.forEach(s => s.visible = s11);
  // cameras
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1]));
  if (s9) setCam(V(ox + lerp(-7, 2, eio(u)), lerp(8, 6.5, u), lerp(47, 41, eio(u))), V(ox, 4.0, 0), 46);
  if (s10) setCam(V(ox + lerp(2, -3, eio(u)), lerp(6.5, 5.5, u), lerp(41, 33, eio(u))), V(ox, 3.8, 0), 46);
  if (s11) setCam(V(ox + lerp(-14, 7, eio(u)), lerp(12, 9, u), lerp(24, 19, eio(u))), V(ox, 4.2, 0), 46);
}

// ===================================================================================== state + boot
function setState(t) {
  const ln = lineOf(t), sn = SHOT[ln];
  for (const k in sets) sets[k].visible = k === sn;
  const sc = SKY[sn]; skyU.top.value.set(sc[0]); skyU.hor.value.set(sc[1]); skyU.sunAmt.value = 0;
  lighting(sn); camLight.intensity = 0;
  if (sn === 'bench') benchShot(t, ln); if (sn === 'micro') microShot(t, ln); if (sn === 'net') netShot(t, ln); if (sn === 'oven') ovenShot(t, ln);
  finishFrame(t, ln === 's11' ? 'crust' : sn, CUTS, DOFK, DOFA);
}
bootRender(setState);
await document.fonts.load('900 100px Inter');
window.renderAt(0);
window.READY = true;
