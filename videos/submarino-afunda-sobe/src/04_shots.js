// ===================================================================================== timeline
const ORDER = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12'];
const SHOT = { s1: 'sea', s2: 'tank', s3: 'tank', s4: 'cut', s5: 'cut', s6: 'cut', s7: 'sea', s8: 'cut', s9: 'sea', s10: 'deep', s11: 'deep', s12: 'sea' };
function lineOf(t) { let cur = 's1'; for (const id of ORDER) if (t >= S(id) - (id === 's1' ? 99 : 0)) cur = id; return cur; }
const CUTS = [{ t: S('s2'), k: 'whip', d: 1 }, { t: S('s3'), k: 'whip', d: -1 }, { t: S('s4'), k: 'dive' }, { t: S('s5'), k: 'whip', d: 1 }, { t: S('s6'), k: 'whip', d: -1 }, { t: S('s7'), k: 'dive' }, { t: S('s8'), k: 'whip', d: 1 }, { t: S('s9'), k: 'whip', d: -1 }, { t: S('s10'), k: 'dive' }, { t: S('s11'), k: 'whip', d: 1 }, { t: S('s12'), k: 'dive' }];
const DOFK = { sea: 1, tank: 1, cut: 1, deep: 1 }, DOFA = { sea: .0007, tank: .0010, cut: .0009, deep: .0008 };
let curT = 0;
const subY = d => -1.2 - d;
function depthAt(t) {
  if (t < S('s2')) return 12 * eio(P(t, 2.9, 3.8)) * (1 - eio(P(t, 3.8, 5.3)));
  if (t < S('s6') + .8) return 0;
  if (t < S('s8') + 2.7) return 28 * eio(P(t, S('s6') + .8, S('s7') + 1.2));
  if (t < S('s10')) return 28 * (1 - eio(P(t, S('s8') + 2.7, S('s10') - .3)));
  return 0;
}
// [peso, empuxo] arrow lengths
function forces(t) {
  const E = 12;
  if (t < S('s5')) return [10, E];
  if (t < S('s6')) return [lerp(10, 12.2, eio(P(t, 21.4, 23.9))), E];
  if (t < S('s7')) return [lerp(12.2, 14.4, eio(P(t, S('s6'), S('s6') + 2.4))), E];
  if (t < S('s8')) return [lerp(14.4, 12, eio(P(t, S('s7') + .3, S('s7') + 1.8))), E];
  if (t < S('s9')) return [lerp(12, 9.4, eio(P(t, 36.2, 38.4))), E];
  return [9.4, E];
}
function fillAt(t) {
  if (t < 21.4) return .03;
  if (t < S('s6')) return lerp(.03, .62, eio(P(t, 21.4, 23.9)));
  if (t < 36.2) return lerp(.62, .8, eio(P(t, S('s6'), S('s6') + 2.4)));
  return lerp(.8, .1, eio(P(t, 36.2, 38.6)));
}
const sw = (x, dy, z = 0) => () => V(x, subY(depthAt(curT)) + dy, z);
function setCamO(n, p, l, f) { const o = O(n).x; setCam(V(p.x + o, p.y, p.z), V(l.x + o, l.y, l.z), f); }
const wpt = (setName, x, y, z) => () => V(O(setName).x + x, y, z);

// ----- labels
label('MILHARES DE TONELADAS', sw(0, 9), Wd('s1', 'milhares') - .1, Wd('s1', 'mas') - .1, { big: true, rot: -3 });
label('DESCE', sw(-5, 9), Wd('s1', 'desce') - .05, Wd('s1', 'sobe') - .1, { big: true, rot: 3 });
label('SOBE', sw(5, 9), Wd('s1', 'sobe') - .05, S('s2') - .1, { big: true, rot: -3 });
label('EMPUXO', wpt('tank', 0, 21, 4), Wd('s2', 'empuxo') - .1, S('s3') - .1, { big: true, rot: 3 });
label('ÁGUA EMPURRA', wpt('tank', 0, 21, 4), Wd('s2', 'água') - .05, Wd('s2', 'empuxo') - .15, { rot: -3 });
label('PESO', wpt('tank', -7, 3, 5), Wd('s3', 'pesa') + .05, Wd('s3', 'afunda') - .05, { big: true, rot: -3 });
label('AFUNDA', wpt('tank', -7, 3, 5), Wd('s3', 'afunda') - .05, Wd('s3', 'pesa', 1) - .1, { big: true, rot: 3 });
label('FLUTUA', wpt('tank', 7, 20.5, 5), Wd('s3', 'flutua') - .05, S('s4') - .1, { big: true, rot: -3 });
label('CASCO', wpt('cut', 0, 7.2, 0), Wd('s4', 'casco') - .1, Wd('s4', 'tanques') - .1, { rot: -3 });
label('TANQUES DE LASTRO', wpt('cut', -1, 5.6, 0), Wd('s4', 'tanques') - .05, Wd('s4', 'vazios') - .05, { big: true, rot: 3 });
label('SÓ AR', wpt('cut', 8, 2, 0), Wd('s4', 'só') - .05, S('s5') - .1, { big: true, rot: -4 });
label('VÁLVULAS', wpt('cut', -6.6, 7, 0), Wd('s5', 'válvulas') - .1, Wd('s5', 'ar') - .15, { big: true, rot: 3 });
label('AR SAI', wpt('cut', -6.6, 8.2, 0), Wd('s5', 'ar') - .1, Wd('s5', 'água') - .1, { big: true, rot: -3 });
label('ÁGUA ENTRA', wpt('cut', -8, -7.2, 0), Wd('s5', 'água') - .05, S('s6') - .1, { big: true, rot: 3 });
label('PESO > EMPUXO', wpt('cut', 0, 13.5, 0), Wd('s6', 'pesa') - .05, Wd('s6', 'começa') - .1, { big: true, rot: -3 });
label('AFUNDANDO', wpt('cut', 0, 13.5, 0), Wd('s6', 'começa') - .05, S('s7') - .1, { big: true, rot: 3 });
label('PESO = EMPUXO', sw(0, 10), Wd('s7', 'peso') - .05, Wd('s7', 'ele') - .1, { big: true, rot: -3 });
label('PARADO', sw(0, 10), Wd('s7', 'ele') - .05, S('s8') - .1, { big: true, rot: 3 });
label('AR COMPRIMIDO', wpt('cut', 0, 6.4, 0), Wd('s8', 'comprimido') - .05, Wd('s8', 'tanques') - .1, { big: true, rot: -3 });
label('ÁGUA SAI', wpt('cut', 8, -7.2, 0), Wd('s8', 'empurra') - .05, S('s9') - .1, { big: true, rot: 3 });
label('MAIS LEVE', sw(0, 10), Wd('s9', 'leve') - .05, Wd('s9', 'empuxo') - .1, { big: true, rot: -3 });
label('EMPUXO VENCE', sw(0, 10), Wd('s9', 'empuxo') - .05, S('s10') - .1, { big: true, rot: 3 });
label('PRESSÃO', wpt('deep', 0, 28, 0), Wd('s10', 'só') - .05, Wd('s10', 'cada') - .1, { big: true, rot: -3 });
label('A CADA 10 m', wpt('deep', 0, 28, 0), Wd('s10', 'cada') - .05, Wd('s10', 'água') - .1, { big: true, rot: 3 });
label('+1 ATMOSFERA', wpt('deep', 0, 28, 0), Wd('s10', 'aperta') - .05, S('s11') - .1, { big: true, rot: -3 });
label('CASCO FINO', wpt('deep', -5.4, 14.6, 0), S('s11') + .15, Wd('s11', 'aço') - .1, { rot: -3 });
label('AÇO GROSSO', wpt('deep', 5.4, 14.6, 0), Wd('s11', 'aço') - .05, Wd('s11', 'pra') - .1, { big: true, rot: 3 });
label('NÃO AMASSA', wpt('deep', 5.4, 14.6, 0), Wd('s11', 'pra') - .05, S('s12') - .1, { big: true, rot: -3 });
label('TROCA AR POR ÁGUA', sw(0, 11, 0), Wd('s12', 'troca') - .05, Wd('s12', 'muda') - .1, { big: true, rot: -3 });
label('MUDA O PESO', sw(0, 11, 0), Wd('s12', 'muda') - .05, DUR - .15, { big: true, rot: 3 });

// ----- env helper
const C_ = c => new THREE.Color(c);
function setEnv(u, depth) {
  const dk = cl(depth / 110);
  skyU.top.value.copy(C_('#2f86d6')).lerp(C_('#04304d').lerp(C_('#010f18'), dk), u);
  skyU.hor.value.copy(C_('#d6eeff')).lerp(C_('#0b7aa6').lerp(C_('#021a28'), dk), u);
  skyU.sunAmt.value = (1 - u); scene.fog.color.copy(skyU.hor.value);
  scene.fog.near = lerp(260, 3, u); scene.fog.far = lerp(1200, lerp(150, 70, dk), u);
  hemi.color.set('#cfe8ff').lerp(C_('#7fd8ff'), u); hemi.groundColor.set('#5a6b76').lerp(C_('#0a3a52'), u); hemi.intensity = lerp(1.15, lerp(.85, .38, dk), u);
  sun.color.set('#fff0d0').lerp(C_('#9fe6ff'), u); sun.intensity = lerp(2.8, lerp(2.1, .4, dk), u); SUN_OFF.set(20, 60, 25);
}
const stuffOff = o => { o.shafts.forEach(m => m.visible = false); };
function animShafts(arr, t, op, y0) { arr.forEach((m, i) => { m.visible = op > .01; m.material.opacity = op * (.7 + .3 * Math.sin(t * .6 + m.userData.ph)); if (y0 != null) m.position.y = y0 - 60; }); }
function flowWater(pool, grates, t, t0, t1, rate, dirUp) {
  // spheres streaming through the grates (up = flooding in, down = being blown out)
  const act = sstep(t0, t0 + .3, t) * (1 - sstep(t1 - .3, t1, t)); let k = 0;
  for (const gx of grates) for (let i = 0; i < 20; i++, k++) {
    if (act < .02) { pool.hide(k); continue; }
    const ph = (t * rate + i / 20) % 1, y = dirUp ? lerp(-8, -3.4, ph) : lerp(-3.4, -8.5, ph);
    pool.put(k, gx + (hash2(i, 3 + gx) - .5) * 1.6, y, -1.8 + (hash2(i, 5) - .5) * 1.4, (.55 + hash2(i, 7) * .6) * act * (dirUp ? 1 : 1.1));
  }
  for (; k < pool.n; k++) pool.hide(k); pool.commit();
}
function ventBubbles(pool, vents, t, t0, t1, rate) {
  const act = sstep(t0, t0 + .3, t) * (1 - sstep(t1 - .3, t1, t)); let k = 0;
  for (const vx of vents) for (let i = 0; i < 40; i++, k++) {
    if (act < .02) { pool.hide(k); continue; }
    const ph = (t * rate + i / 40) % 1, y = 4.6 + ph * 18, x = vx + Math.sin(ph * 9 + i) * .8 * ph + (hash2(i, 11) - .5) * .7;
    pool.put(k, x, y, 1.2 + (hash2(i, 2) - .5) * 1.2, (.5 + hash2(i, 9) * 1.1) * act * (1 - ph * .4));
  }
  for (; k < pool.n; k++) pool.hide(k); pool.commit();
}

// ===================================================================================== SHOT: sea (s1, s7, s9, s12)
function seaShot(t, ln) {
  const d = depthAt(t), sub = sea.sub.root, s12 = ln === 's12';
  const vel = (depthAt(t + .06) - depthAt(t - .06)) / .12; sub.rotation.order = 'YZX';
  sub.position.set(0, subY(d) + Math.sin(t * 1.3) * .12, 0); sub.rotation.set(0, -.5, -cl(vel * .035, -.3, .3) + Math.sin(t * .9) * .015);
  sea.sub.prop.rotation.x = t * (ln === 's7' ? 1.2 : 7);
  surface.visible = true; waveSurface(t, 0);
  // camera
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1] || 's12') + (s12 ? 6 : 0)), e = eio(u);
  let cp, cl_, fov = 46;
  if (ln === 's1') { cp = V(lerp(-12, 11, e), lerp(3.5, -.4, sstep(2.6, 4.2, t)) - d * .8, lerp(66, 60, e)); cl_ = V(0, subY(d) + .4, 0); }
  else if (ln === 's7') { cp = V(lerp(-9, 10, e), subY(d) + lerp(3, -1, e), lerp(62, 56, e)); cl_ = V(0, subY(d) + 1, 0); }
  else if (ln === 's9') { cp = V(lerp(9, -7, e), subY(d) + lerp(-9, -5.5, e), lerp(62, 56, e)); cl_ = V(0, subY(d) + 3, 0); }
  else { cp = V(lerp(11, -5, e), lerp(5.5, 4, e), lerp(62, 56, e)); cl_ = V(0, 2.3, 0); fov = 44; }
  setCam(cp, cl_, fov);
  const uw = sstep(.6, -.7, cp.y), dk = cl(d / 110);
  setEnv(uw, d + (cp.y < 0 ? 0 : 0)); rimLight.intensity = 0;
  scene.fog.far = lerp(scene.fog.far, scene.fog.far, 1);
  animShafts(sea.shafts, t, uw * .17 * (1 - dk) * (ln === 's12' ? 0 : 1)); sea.shafts.forEach(m => { m.position.y = -60; });
  updSnow(sea.snow, t, cp.x, cp.y, 0); sea.snow.p.visible = uw > .05; sea.snow.p.material.opacity = .5 * uw;
  surfMat.color.set(uw > .5 ? '#2b9fd0' : '#1d93c8'); surfMat.opacity = lerp(.88, .78, uw);
  subLight.position.set(cp.x * .2 + 6, subY(d) + 3, 12); subLight.intensity = uw * 160; subLight.color.set('#ffd9a0');
  seabed.visible = false;
  // forces arrows (s7, s9)
  const [W_, E_] = forces(t), showA = ln === 's7' || ln === 's9';
  const a0 = sea.arr[0], a1 = sea.arr[1]; a0.position.set(-4, subY(d) - 4.4, 1.5); a0.rotation.set(0, 0, Math.PI); a1.position.set(-5, subY(d) + 4.4, 1.5); a1.rotation.set(0, 0, 0);
  setArrow(a0, W_ * .95, showA); setArrow(a1, E_ * .95, showA);
  // bubbles trailing from the sub at s9 / s12
  const bp = sea.bub; let k = 0; const rise = ln === 's9' || ln === 's12';
  for (let i = 0; i < 60; i++, k++) { if (!rise && !(ln === 's1')) { bp.hide(k); continue; } const ph = (t * .5 + i / 60) % 1, y0 = subY(d) + 4.5; bp.put(k, -3 + Math.sin(i * 7.1 + ph * 5) * 5, y0 + ph * (ln === 's12' ? 0 : 14), 1 + hash2(i, 4) * 2, (.35 + hash2(i, 6)) * (ln === 's12' ? 0 : 1) * (1 - ph * .5)); }
  for (; k < bp.n; k++) bp.hide(k); bp.commit();
  // guide fish
  const fp = V(lerp(-12.5, -9, e), subY(d) + 7.4 + Math.sin(t) * .3, 7);
  if (ln === 's1') poseFish(sea.fish, t, { vis: t > 3.2, pos: V(-9, subY(d) + 8, 6), s: pop(t, 3.2, .5) * 1.0, ry: -.8, mood: 'wow' });
  else if (ln === 's7') poseFish(sea.fish, t, { pos: V(-10.5, subY(d) + 5.5, 6), s: pop(t, S('s7') + .3, .5) * 1.05, ry: -.9, mood: 'happy', swim: .4 });
  else if (ln === 's9') poseFish(sea.fish, t, { pos: V(-10, subY(d) + 5, 6), s: 1.05, ry: -.9, mood: 'happy' });
  else poseFish(sea.fish, t, { pos: V(1.2, 7.2 + Math.sin(t * 2) * .2, 1.2), s: 1.15 * pop(t, S('s12') + .2, .5), ry: -.6, rz: .0, mood: 'happy', hat: true, swim: .2 });
  const onTower = s12; if (onTower) { sea.fish.root.position.set(2.2, 6.3 + Math.sin(t * 2) * .12, 0); }
}

// ===================================================================================== SHOT: tank (s2, s3)
function tankShot(t, ln) {
  setEnv(1, 0); skyU.top.value.set('#0d2a35'); skyU.hor.value.set('#16414f'); scene.fog.near = 1e5; scene.fog.far = 2e5; hemi.intensity = .8; hemi.color.set('#d8f2ff'); hemi.groundColor.set('#1a3f4d'); sun.intensity = 1.1; sun.color.set('#e8f6ff'); SUN_OFF.set(14, 40, 30);
  subLight.intensity = 0;
  const ox = 0, wob = Math.sin(t * 1.7) * .15;
  const s2 = ln === 's2', sa = Wd('s3', 'afunda'), sf = Wd('s3', 'flutua');
  ball.visible = s2; ironB.visible = corkB.visible = !s2;
  tArr.b.forEach(a => a.visible = false); tArr.iw.visible = tArr.ie.visible = tArr.cw.visible = tArr.ce.visible = false;
  if (s2) {
    const rise = eio(P(t, Wd('s2', 'empurra') + .1, Wd('s2', 'cima') + .5)), by = lerp(4.6, 17.4, rise) + (rise > .98 ? Math.sin(t * 2.4) * .12 : 0);
    ball.position.set(0, by, 0); ball.rotation.y = t * .8; ball.rotation.z = Math.sin(t * 1.3) * .1;
    const aOn = win(t, Wd('s2', 'água') - .05, Wd('s2', 'chama') + .5, .3);
    tArr.b.forEach((a, i) => { const xx = (i - 2) * 1.35; a.position.set(xx, by - 2.6 - 1.2 * Math.abs(i - 2) * .25, 3); a.rotation.set(0, 0, 0); setArrow(a, (4.6 - Math.abs(i - 2) * .7) * (.85 + .15 * Math.sin(t * 8 + i)) * (rise < .98 ? 1 : .6), aOn > .02); a.scale.setScalar(.7 * Math.max(aOn, .001)); });
    poseFish(fishT, t, { pos: V(-10.6, 9.5 + Math.sin(t * 1.4) * .5, 5), s: 1.5, ry: -.75, mood: t > Wd('s2', 'empuxo') ? 'wow' : 'happy', look: [0, 0] });
  } else {
    const ky = lerp(10, 2.9, eio(P(t, sa, sa + 1.3))), ky2 = lerp(10, 16.2, eio(P(t, sf, sf + 1.5))) + (t > sf + 1.5 ? Math.sin(t * 2.2) * .14 : 0);
    const ibob = t < sa ? Math.sin(t * 2) * .05 : 0; ironB.position.set(-7, ky + ibob, 0); ironB.rotation.set(0, t * .2 * (t < sa ? 1 : 0) + .2, Math.sin(t * 1.2) * .04 * (t < sa ? 1 : 0));
    corkB.position.set(7, ky2, 0); corkB.rotation.set(0, .3, Math.sin(t * 1.9) * .06 * (t > sf + 1.2 ? 1 : .3));
    const pw = Wd('s3', 'pesa'), pw2 = Wd('s3', 'pesa', 1);
    const aI = win(t, pw, sa + .9, .25), aC = win(t, pw2, sf + 1.0, .25);
    tArr.iw.position.set(-7, ky - 2.6, 3.4); tArr.iw.rotation.set(0, 0, Math.PI); setArrow(tArr.iw, 8.5 * (t < sa ? 1 : .9), aI > .02); tArr.iw.scale.setScalar(Math.max(aI, .001));
    tArr.ie.position.set(-9.6, ky + 2.6, 3.4); tArr.ie.rotation.set(0, 0, 0); setArrow(tArr.ie, 4.6, aI > .02); tArr.ie.scale.setScalar(Math.max(aI, .001));
    tArr.cw.position.set(7, ky2 - 2.6, 3.4); tArr.cw.rotation.set(0, 0, Math.PI); setArrow(tArr.cw, 3.2, aC > .02); tArr.cw.scale.setScalar(Math.max(aC, .001));
    tArr.ce.position.set(9.6, ky2 + 2.6, 3.4); tArr.ce.rotation.set(0, 0, 0); setArrow(tArr.ce, 8.6, aC > .02); tArr.ce.scale.setScalar(Math.max(aC, .001));
    poseFish(fishT, t, { pos: V(lerp(-11, 0, sstep(sf - 1, sf + .5, t)) * 0 + 0, 20.2 + Math.sin(t * 1.6) * .4, 6.5), s: 1.25 * pop(t, S('s3') + .2, .4), ry: -.9, mood: t > sa ? 'wow' : 'happy' });
  }
  // bubbles
  let k = 0; for (let i = 0; i < 40; i++, k++) { const ph = (t * .3 + i / 40) % 1; tankBub.put(k, (hash2(i, 1) - .5) * 25, .8 + ph * 16.5, -3 + hash2(i, 2) * 6, (.2 + hash2(i, 3) * .5) * Math.sin(ph * 3.1)); } for (; k < tankBub.n; k++) tankBub.hide(k); tankBub.commit();
  tankSurf.position.y = 18 + Math.sin(t * 2) * .05;
  const e = eio(P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1])));
  setCamO('tank', V(lerp(s2 ? -6 : 7, s2 ? 3 : -3, e), lerp(14, 12, e), lerp(64, 58, e)), V(0, 11, 0), 46);
}

// ===================================================================================== SHOT: cutaway (s4, s5, s6, s8)
function cutShot(t, ln) {
  const d = depthAt(t), c = cutw.sub, vel = (depthAt(t + .06) - depthAt(t - .06)) / .12, uw = 1;
  c.root.rotation.order = 'YZX'; c.root.position.set(0, Math.sin(t * 1.2) * .12, 0); c.root.rotation.set(0, 0, -cl(vel * .012, -.1, .1) + Math.sin(t * .8) * .01);
  c.prop.rotation.x = t * 5;
  const surfY = 1.5 + d; bdCut.userData.u.surfY.value = surfY; bdCut.userData.u.deepK.value = cl(d / 110); surfLine.position.y = surfY; surfLine.visible = d < 18; surfLine.material.opacity = .5 * (1 - sstep(8, 18, d));
  const camX = (ln === 's4') ? lerp(-6, 7, eio(P(t, S('s4'), S('s5')))) : ln === 's5' ? -6 : ln === 's8' ? lerp(5, -1, eio(P(t, S('s8'), S('s9')))) : 0;
  bdCut.position.set(camX, 0, -34);
  setEnv(1, d); skyU.top.value.set('#04304d'); scene.fog.near = 1e5; scene.fog.far = 2e5; hemi.intensity = .5; sun.intensity = .55; sun.color.set('#cfeeff');
  subLight.position.set(800 + camX + 3, 5, 20); subLight.intensity = 120; subLight.color.set('#fff0d0');
  animShafts(cutw.shafts, t, .12 * (1 - cl(d / 50)), 40); cutw.shafts.forEach(m => { m.position.y = surfY - 55; m.position.x = camX + (m.position.x % 40); });
  updSnow(cutw.snow, t, camX, 0, d * .9); cutw.snow.p.material.opacity = .5;
  ruler(t, d, camX);
  // tanks
  const f = fillAt(t);
  c.tanks.forEach(tk => { const f2 = f; tk.water.scale.y = Math.max(f2, .001); tk.water.position.y = -3.9 + 1.15 * f2 + .02; tk.water.visible = f2 > .015; tk.airBox.visible = true; });
  const vOpen = eio(P(t, Wd('s5', 'abre') + .1, Wd('s5', 'válvulas') + .5)) * (1 - eio(P(t, S('s6') + .2, S('s6') + .9)));
  const vOpen2 = eio(P(t, Wd('s8', 'comprimido'), Wd('s8', 'entra'))) * (1 - eio(P(t, 38.2, 38.8)));
  c.tanks.forEach(tk => { tk.wheel.rotation.z = (vOpen * 3.6 + vOpen2 * 3.6) * (tk.s); });
  ventBubbles(cutw.bub, [-6.6, 6.6], t, Wd('s5', 'ar') - .1, 23.9, 1.3);
  flowWater(cutw.flow, [-8.1, 8.1], t, Wd('s5', 'água') - .1, 24.4, 1.5, true);
  // s8: compressed air pushes water out (flow downward)
  if (ln === 's8') flowWater(cutw.flow, [-8.1, 8.1], t, Wd('s8', 'empurra') - .1, 38.5, 1.7, false);
  c.bottles.forEach((b, i) => { b.material = b.material; });
  const pulse = ln === 's8' ? win(t, Wd('s8', 'comprimido') - .1, 38.4, .3) : 0;
  c.screen.material.color.set('#7ff0ff').multiplyScalar(.9 + .6 * pulse * (.5 + .5 * Math.sin(t * 16)));
  // forces arrows (s6 and s8)
  const [W_, E_] = forces(t), showA = ln === 's6' || ln === 's8';
  const a0 = cutw.arr[0], a1 = cutw.arr[1]; a0.position.set(-3.8, -4.6, 2); a0.rotation.set(0, 0, Math.PI); a1.position.set(3.8, 4.6, 2); a1.rotation.set(0, 0, 0);
  setArrow(a0, W_ * 1.15, showA); setArrow(a1, E_ * 1.15, showA);
  // fish
  const fx = ln === 's4' ? camX + 3.6 : ln === 's5' ? -1.2 : ln === 's6' ? 8.6 : camX + 3.6;
  poseFish(cutw.fish, t, { pos: V(fx, ln === 's6' ? 13 : 8.8 + Math.sin(t * 1.5) * .3, 5), s: ln === 's6' ? 1.25 : .9, ry: -.85, mood: ln === 's6' ? 'wow' : 'happy', swim: .6 });
  // camera
  const u = P(t, S(ln), S(ORDER[ORDER.indexOf(ln) + 1])), e = eio(u);
  if (ln === 's4') setCamO('cut', V(camX, lerp(2.4, 1, e), lerp(30, 32, e)), V(camX, 0, 0), 44);
  if (ln === 's5') setCamO('cut', V(lerp(-2, -5.4, e), lerp(2.6, 3.2, e), lerp(35, 30, e)), V(-7, 0, 0), 44);
  if (ln === 's6') setCamO('cut', V(lerp(-3, 2, e), lerp(2.5, -1, e), lerp(64, 58, e)), V(0, 1.5, 0), 46);
  if (ln === 's8') setCamO('cut', V(camX, lerp(1.5, 3, e), lerp(33, 36, e)), V(camX, 0, 0), 44);
}

// ===================================================================================== SHOT: deep (s10 pressure, s11 hull)
function deepShot(t, ln) {
  const ox = 0; bdDeep.userData.u.surfY.value = 22; bdDeep.userData.u.deepK.value = .55; bdDeep.position.set(0, 12, -30);
  setEnv(1, 90); skyU.top.value.set('#031d30'); scene.fog.near = 1e5; scene.fog.far = 2e5; hemi.intensity = .5; hemi.color.set('#8fdcff'); sun.intensity = .5; sun.color.set('#bff3ff'); SUN_OFF.set(10, 40, 40);
  subLight.position.set(1205, 2, 16); subLight.intensity = 90; subLight.color.set('#fff0d0');
  const s10 = ln === 's10'; deepSub.root.visible = s10; dial.visible = s10; ringThin.im.visible = ringThick.im.visible = pressArr2.im.visible = !s10; pressArr.im.visible = s10; slabs.forEach(s => s.visible = s10); plusSp.forEach(sp => sp.visible = s10);
  if (s10) {
    deepSub.root.position.y = -5.5 + Math.sin(t * 1.1) * .12; deepSub.prop.rotation.x = t * 3;
    let n = 0;
    slabs.forEach((s, i) => { const tk = 43.95 + i * .36, p = back(P(t, tk, tk + .35)), on = t >= tk; s.visible = on; s.scale.set(1, Math.max(p, .01), 1); s.position.y = s.userData.base + 1.2; s.material.opacity = .22 + .02 * i; plusSp[i].visible = on && t < tk + .9; plusSp[i].position.set(i % 2 ? 8 : -8, s.position.y, 7); plusSp[i].material.opacity = 1 - sstep(tk + .5, tk + .9, t); plusSp[i].scale.set(5 * p, 1.9 * p, 1); if (on) n++; });
    const atm = 1 + n, ang = Math.PI * .8 + ((atm - 1) / 11) * Math.PI * 1.4;
    if (dial.userData.last !== atm) { dialTex.draw(atm); dial.userData.last = atm; }
    needle.rotation.z = -ang - Math.PI / 2 + Math.sin(t * 25) * .012 * (atm > 4 ? 1 : 0);
    dial.scale.setScalar(pop(t, S('s10') + .4, .5));
    for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, rx = lerp(12, 8.7, atm / 11) + 1.2 * Math.sin(t * 6 + i) * .15, ry = lerp(7.6, 5.2, atm / 11); const x = Math.cos(a) * rx, y = -5.5 + Math.sin(a) * ry; pressArr.put(i, x, y, 2 + Math.sin(i * 2) * 2, (.3 + .05 * atm) * (n > 0 ? 1 : 0), 0, 0, a + Math.PI / 2 - Math.PI); }
    pressArr.commit();
    poseFish(fishD, t, { pos: V(-8, -12.8, 5), s: 1.2, ry: -.8, mood: n > 6 ? 'wow' : 'happy', swim: .5 });
    const e = eio(P(t, S('s10'), S('s11')));
    setCamO('deep', V(lerp(-4, 3, e), lerp(11, 9, e), lerp(60, 54, e)), V(0, lerp(5.5, 7, e), 0), 48);
  } else {
    const k = eio(P(t, Wd('s11', 'casco') + .2, Wd('s11', 'amassar') + .9)), R = 4.0, yc = 8.2, cx = [-5.3, 5.3];
    const rr = (th, kk) => R * (1 - .36 * kk * Math.cos(2 * th + .3) + .1 * kk * Math.cos(4 * th) - .06 * kk);
    for (let ri = 0; ri < 2; ri++) {
      const pl = ri ? ringThick : ringThin, kk = ri ? 0 : k;
      for (let i = 0; i < 96; i++) {
        const a = i / 96 * TAU, a2 = (i + 1) / 96 * TAU, x = cx[ri] + Math.cos(a) * rr(a, kk), y = yc + Math.sin(a) * rr(a, kk) * (1 + .12 * kk), x2 = cx[ri] + Math.cos(a2) * rr(a2, kk), y2 = yc + Math.sin(a2) * rr(a2, kk) * (1 + .12 * kk);
        pl.put(i, (x + x2) / 2, (y + y2) / 2, 0, Math.hypot(x2 - x, y2 - y) * 1.12, 0, 0, Math.atan2(y2 - y, x2 - x), ri ? 1.5 : .09, 2.6);
      } pl.commit();
      const act = pop(t, S('s11') + .25, .4);
      for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, rad = rr(a, kk) + (ri ? .6 : .25) + 1.8 + .45 * Math.sin(t * 7 + i) - 1.6 * k * (ri ? 0 : 1) * 0; pressArr2.put(ri * 32 + i, cx[ri] + Math.cos(a) * rad * 1.0 + Math.cos(a) * 1.6, yc + Math.sin(a) * rad * 1.0 + Math.sin(a) * 1.6, 0, .5 * act, 0, 0, a + Math.PI / 2 + Math.PI); }
    }
    pressArr2.commit();
    poseFish(fishD, t, { pos: V(0, 1.2, 5), s: 1.35, ry: -.7, mood: t > Wd('s11', 'amassar') ? 'wow' : 'happy', swim: .5 });
    const e = eio(P(t, S('s11'), S('s12')));
    setCamO('deep', V(lerp(-2, 2, e), lerp(9, 8.2, e), lerp(46, 41, e)), V(0, 7.5, 0), 46);
  }
}

// ===================================================================================== state + boot
function setState(t) {
  const ln = lineOf(t), sn = SHOT[ln]; curT = t;
  for (const k in sets) sets[k].visible = k === sn;
  rimLight.intensity = 0; subLight.intensity = 0;
  if (sn === 'sea') seaShot(t, ln); if (sn === 'tank') tankShot(t, ln); if (sn === 'cut') cutShot(t, ln); if (sn === 'deep') deepShot(t, ln);
  finishFrame(t, sn, CUTS, DOFK, DOFA);
}
bootRender(setState);
await document.fonts.load('900 100px Inter');
window.renderAt(0);
window.READY = true;
