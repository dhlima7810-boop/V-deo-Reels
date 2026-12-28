
// ===================================================================================== timeline
const ORDER = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12'];
const SHOT = { s1: 'bench', s2: 'bench', s3: 'micro', s4: 'micro', s5: 'micro', s6: 'micro', s7: 'net', s8: 'net', s9: 'oven', s10: 'oven', s11: 'oven', s12: 'bench' };
function lineOf(t) { let cur = 's1'; for (const id of ORDER) if (t >= S(id) - (id === 's1' ? 99 : 0)) cur = id; return cur; }
const CUTS = [{ t: S('s3'), k: 'dive' }, { t: S('s4'), k: 'whip', d: 1 }, { t: S('s5'), k: 'whip', d: -1 }, { t: S('s6'), k: 'whip', d: 1 }, { t: S('s7'), k: 'dive' }, { t: S('s9'), k: 'whip', d: -1 }, { t: S('s11'), k: 'whip', d: 1 }, { t: S('s12'), k: 'dive' }];
const DOFK = { bench: 1, micro: .95, net: .98, oven: 1, crust: 1 }, DOFA = { bench: .0007, micro: .0016, net: .0013, oven: .0010, crust: .0016 };
const SKY = { bench: ['#2a1a10', '#7a4a28'], micro: ['#2a140a', '#8a4a20'], net: ['#26120a', '#8a4a1e'], oven: ['#0a0504', '#1a0a04'] };
const SUNS = { bench: [V(-42, 46, 34), '#ffcf9a', 3.2], micro: [V(30, 42, 40), '#ffd9b0', 1.8], net: [V(30, 42, 40), '#ffd9b0', 1.8], oven: [V(10, 40, 40), '#ff9a50', .9] };
const wpt = (setName, x, y, z) => () => V(O(setName).x + x, y, z);
const anim = {}; // scratch

// ----- labels (HTML overlays anchored to 3D points)
label('DOBRA DE TAMANHO', wpt('bench', 0, 9.5, 0), Wd('s1', 'dobra') - .1, S('s2') - .1, { big: true, rot: -3 });
label('FERMENTO', wpt('bench', 12.4, 9.8, 8), S('s2') + .1, Wd('s2', 'milhões') - .1, { big: true, rot: 3 });
label('LEVEDURAS', wpt('bench', 5.5, 5.2, 12.5), Wd('s2', 'leveduras') - .1, S('s3') - .1, { big: true });
label('DORMINDO', wpt('micro', 0, 9, 0), S('s3') + .3, Wd('s3', 'com') - .05, { rot: -3 });
label('ÁGUA MORNA', wpt('micro', 0, 11.6, 0), Wd('s3', 'com') - .05, Wd('s3', 'acordam') - .1, { big: true, rot: 3 });
label('FOME!', wpt('micro', 0, 9.6, 0), Wd('s3', 'fome') - .1, S('s4') - .1, { big: true, rot: -4 });
label('AÇÚCAR', wpt('micro', -3.4, 8.6, 0), Wd('s4', 'açúcar') - .05, S('s5') - .1, { big: true, rot: 4 });
label('FARINHA', wpt('micro', -3.4, .8, 0), Wd('s4', 'farinha') - .05, S('s5') - .1, { rot: -3 });
label('GÁS', wpt('micro', 0, 11, 0), Wd('s5', 'gás') - .05, Wd('s5', 'carbônico') - .05, { big: true });
label('CO₂', wpt('micro', 4, 12.4, 0), Wd('s5', 'carbônico') - .05, S('s6') - .1, { big: true, rot: -4 });
label('ESCAPA!', wpt('micro', 0, 8, 0), Wd('s6', 'solto') - .05, Wd('s6', 'ele') - .1, { big: true, rot: 4 });
label('PRESO', wpt('micro', 0, 7, 0), Wd('s6', 'preso') - .1, S('s7') - .1, { big: true, rot: -3 });
label('SOVAR', wpt('net', 0, 13.5, 0), Wd('s7', 'sova') - .05, Wd('s7', 'proteínas') - .1, { big: true, rot: 3 });
label('PROTEÍNAS', wpt('net', 0, 13.5, 0), Wd('s7', 'proteínas') - .05, Wd('s7', 'glúten') - .1, { big: true, rot: -3 });
label('GLÚTEN', wpt('net', 0, 13.5, 0), Wd('s7', 'glúten') - .05, Wd('s7', 'rede') - .1, { big: true, rot: 3 });
label('REDE ELÁSTICA', wpt('net', 0, 13.5, 0), Wd('s7', 'rede') - .05, S('s8') - .1, { big: true, rot: -3 });
label('GÁS EMPURRA', wpt('net', 0, 12.5, 0), Wd('s8', 'gás') - .05, Wd('s8', 'estica') - .1, { big: true });
label('ESTICA!', wpt('net', 5, 9, 0), Wd('s8', 'estica') - .05, Wd('s8', 'infla') - .45, { big: true, rot: 4 });
label('2×', wpt('net', 0, 18, 0), Wd('s8', 'infla') - .1, S('s9') - .1, { big: true, rot: -4 });
label('CALOR', wpt('oven', 0, 12, 0), Wd('s9', 'calor') - .05, Wd('s9', 'expandir') - .1, { big: true, rot: 3 });
label('GÁS SE EXPANDE', wpt('oven', 0, 12, 0), Wd('s9', 'expandir') - .1, S('s10') - .1, { big: true, rot: -3 });
label('60 °C', wpt('oven', -12, 12, 6), Wd('s10', 'sessenta') - .05, Wd('s10', 'leveduras') - .2, { big: true, rot: 3 });
label('FIRMA', wpt('oven', 0, 11, 0), Wd('s10', 'firma') - .1, S('s11') - .1, { big: true, rot: -4 });
label('AÇÚCAR', wpt('oven', -7, 11, 4), Wd('s11', 'açúcar') - .05, Wd('s11', 'proteína') - .05, { rot: -3 });
label('PROTEÍNA', wpt('oven', 7, 11, 4), Wd('s11', 'proteína') - .05, Wd('s11', 'reagem') - .05, { rot: 3 });
label('REAGEM', wpt('oven', 0, 11.5, 4), Wd('s11', 'reagem') - .05, Wd('s11', 'crosta') - .05, { big: true });
label('CROSTA', wpt('oven', 0, 12, 4), Wd('s11', 'crosta') - .05, S('s12') - .1, { big: true, rot: -3 });
label('SERES VIVOS', wpt('bench', -2, 17.2, 3), Wd('s12', 'seres') - .1, Wd('s12', 'rede') - .1, { big: true, rot: 3 });
label('REDE + GÁS', wpt('bench', 0, 17.2, 3), Wd('s12', 'rede') - .05, DUR - .15, { big: true, rot: -3 });

// ----- helpers
const flourMouth = V(), waterMouth = V(), yeastMouth = V();
function stream(pl, n, mouth, t, t0, t1, rate, vx, jit, surfY, sc, life = .6, gg = 60) {
  const fade = sstep(t0, t0 + .25, t) * (1 - sstep(t1 - .25, t1, t));
  for (let i = 0; i < n; i++) {
    if (fade < .01) { pl.hide(i); continue; }
    const ph = (t * rate + i / n) % 1, tau = ph * life;
    const x = mouth.x + vx * tau + (hash2(i, 1) - .5) * jit, y = mouth.y - .5 * gg * tau * tau, z = mouth.z + (hash2(i, 2) - .5) * jit;
    if (y < surfY) { pl.hide(i); continue; }
    pl.put(i, x, y, z, sc * (.7 + hash2(i, 5) * .6) * fade);
  }
  pl.commit();
}
function pourPose(g, t, ta, tb, pose, rz, ry0 = 0) {
  const k = eio(P(t, ta, ta + .6)) * (1 - eio(P(t, tb - .6, tb)));
  g.position.lerpVectors(g.userData.rest.p, pose, k); g.rotation.set(0, lerp(g.userData.rest.ry ?? ry0, 0, k), lerp(g.userData.rest.rz ?? 0, rz, k) + Math.sin(t * 15) * .03 * k);
  return k;
}
function lighting(sn) {
  const [off, col, inten] = SUNS[sn]; SUN_OFF.copy(off); sun.color.set(col); sun.intensity = inten;
}

// ===================================================================================== SHOT: bench
function benchShot(t, ln) {
  const ox = 0; const end = ln === 's12';
  hemi.intensity = 1.05; hemi.color.set('#ffe9d0'); hemi.groundColor.set('#6a4a30');
  sBench.userData.rays.forEach((r, i) => { r.material.opacity = (.13 + .05 * Math.sin(t * .8 + i * 1.7)) * (end ? 1.1 : 1); });
  // motes
  const mp = moteGeo.attributes.position; for (let i = 0; i < moteN; i++) { const b = moteBase[i]; mp.setXYZ(i, b[0] + Math.sin(t * .3 + b[3]) * 2, (b[1] + t * .35 * (.4 + b[3] / 6)) % 36, b[2] + Math.cos(t * .25 + b[3]) * 1.6); } mp.needsUpdate = true;
  // props rest + poses
  sackG.rotation.set(0, .5, .08); sackG.position.copy(sackG.userData.rest.p); jugG.position.copy(jugG.userData.rest.p); jugG.rotation.set(0, 0, 0); packG.position.copy(packG.userData.rest.p); packG.rotation.set(0, .22, 0);
  bowl.visible = bowlStripe.visible = contactBowl.visible = !end; board.visible = loafB.root.visible = contactBoard.visible = end; leviB.root.visible = end;
  sackG.visible = jugG.visible = ln === 's1'; spill.visible = !end;
  if (!end) {
    const sk = pourPose(sackG, t, .5, 3.1, V(-4.2, 14, 0), -2.05); sackG.userData.k = sk;
    sackG.updateMatrixWorld(); flourMouth.copy(sackG.localToWorld(V(0, 5.6, 0)));
    const jk = pourPose(jugG, t, 1.5, 3.7, V(9.6, 14, 0), 2.1);
    jugG.updateMatrixWorld(); waterMouth.copy(jugG.localToWorld(V(0, 9.3, 0)));
    jugWater.scale.y = 1 - .6 * eio(P(t, 1.8, 3.4));
    const pk = pourPose(packG, t, 2.5, 4.1, V(3.8, 13.2, 2), 2.3); packG.updateMatrixWorld(); yeastMouth.copy(packG.localToWorld(V(0, 3.7, 0)));
    if (ln === 's1') {
      stream(flourPool, 190, flourMouth, t, .95, 2.7, 3.4, .2, .9, 1.3 + 1.6 * P(t, .95, 2.6), 1);
      stream(waterStream, 170, waterMouth, t, 1.95, 3.3, 3.0, -.1, .35, 1.5, 1);
      stream(yeastStream, 120, yeastMouth, t, 2.9, 3.8, 3.0, -.3, .7, 2.6, 1);
    } else { flourPool.im.visible = waterStream.im.visible = yeastStream.im.visible = false; }
    flourPool.im.visible = waterStream.im.visible = yeastStream.im.visible = ln === 's1';
    // pile → dough
    const gr = eo(P(t, .95, 2.6)), toDough = eo(P(t, 3.0, 3.45)), dbl = elastic(P(t, Wd('s1', 'dobra') - .1, Wd('s1', 'dobra') + .85));
    flourPile.visible = t < 3.5; flourPile.scale.set(4.9 * gr, 1.7 * gr * (1 - toDough), 4.9 * gr * (1 - toDough * .8)); flourPile.position.y = 1.0 + .0;
    waterPool.visible = t < 3.6; waterPool.scale.set(5.2 * eo(P(t, 1.95, 3.1)) * (1 - toDough) + .001, 1, 5.2 * eo(P(t, 1.95, 3.1)) * (1 - toDough) + .001);
    const r0 = 3.25 * back(P(t, 3.0, 3.5)), r1 = r0 * lerp(1, 1.265, dbl);
    dough.visible = t >= 3.0; const wob = 1 + .03 * Math.sin(t * 9) * (1 - P(t, 3.3, 4.2)); dough.scale.set(r1 * wob, r1 / wob, r1 * wob); dough.position.y = 1.2 + r1 * .72;
    const gh = win(t, Wd('s1', 'dobra') + .5, S('s2') + .4, .3); ghostRing.visible = gh > .01; ghostRing.scale.setScalar(4.7 / 3.3 * (1 + .015 * Math.sin(t * 6))); ghostRing.material.opacity = .9 * gh; ghostRing.position.y = 1.2 + 1.72 * 3.25;
    // camera
    if (ln === 's1') { const e = eio(u1(t, 's1')); setCam(V(lerp(9, 3.5, e), lerp(19, 14.5, e), lerp(41, 31, e)), V(lerp(0, .5, e), lerp(5, 5.2, e), 0), 46); }
    if (ln === 's2') {
      const u = P(t, S('s2'), S('s3')), a = eio(P(u, 0, .55)), b = eio(P(u, .45, 1));
      setCam(V(lerp(lerp(3.5, 12, a), 7.4, b), lerp(lerp(14.5, 9, a), 3.6, b), lerp(lerp(31, 28, a), 19.5, b)), V(lerp(lerp(.5, 8.4, a), 5.6, b), lerp(lerp(5.2, 3.4, a), 1.2, b), lerp(lerp(0, 8, a), 12.5, b)), lerp(lerp(46, 42, a), 36, b));
    }
  }
  steam.visible = end;
  if (end) {
    const k = P(t, S('s12'), S('s12') + 1.2);
    loafB.crust.color.set('#c98a3e'); loafB.crumb.draw({ sc: 1.1, firm: 1, cook: 1, seed: 12 }); loafB.slits.forEach(s => s.material.color.set('#f1dcae'));
    const hk = pop(t, S('s12') + .15, .5), beat = t * 100 / 60 * Math.PI;
    applyCell(leviB, { vis: hk > .01, pos: V(-.5, 10.4 + Math.abs(Math.sin(beat)) * .6 * hk, 4.2), s: 1.0 * hk, mood: 'joy', ry: .15 + Math.sin(beat * .5) * .25, rz: Math.sin(beat) * .12, sq: 1 + .08 * Math.cos(beat * 2), ph: 1, flush: 1, hat: true, open: .5 }, t);
    for (let i = 0; i < steamN; i++) { const b = steamBase[i], life = (t * .3 + b[1]) % 1, r = 1.5 + b[2] * 3 * life; steamGeo.attributes.position.setXYZ(i, Math.cos(b[0] + t * .3) * r - 1, 7 + life * 16, 3 + Math.sin(b[0] + t * .3) * r * .7); } steamGeo.attributes.position.needsUpdate = true; steam.material.opacity = .22 * sstep(0, 1, k);
    const e = eio(P(t, S('s12'), DUR)); setCam(V(lerp(2, 5, e), lerp(11.5, 15.5, e), lerp(37, 49, e)), V(0, lerp(7.2, 7.8, e), 3), 44);
  }
}
const u1 = (t, id) => P(t, S(id), E(id) + .2);
