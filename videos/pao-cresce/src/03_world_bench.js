
// ===================================================================================== SET: bench (padaria, manhã dourada)
const bowlGeo = new THREE.LatheGeometry([[0, 0], [2.5, 0], [2.9, .3], [5.2, 1.3], [6.4, 3.3], [6.9, 5.3], [6.6, 5.45], [6.3, 5.2], [6.0, 3.4], [4.9, 1.9], [2.6, 1.1], [0, .95]].map(a => new THREE.Vector2(a[0], a[1])), 72);
const bowl = mk(bowlGeo, new THREE.MeshPhysicalMaterial({ color: COBALT, roughness: .18, clearcoat: 1, clearcoatRoughness: .05, side: THREE.DoubleSide }), 0, 0, 0, sBench);
const bowlStripe = mk(new THREE.TorusGeometry(6.55, .22, 10, 72), M('#fff4dc', { roughness: .3 }), 0, 4.6, 0, sBench, false); bowlStripe.rotation.x = Math.PI / 2;
mk(BOX(140, 70, 2), new THREE.MeshStandardMaterial({ map: brickTex, roughness: .92, color: '#d8c8c0' }), 0, 28, -26, sBench, false);
mk(BOX(96, 2.6, 46), new THREE.MeshStandardMaterial({ map: woodTex, roughness: .6 }), 0, -1.3, 2, sBench);
mk(BOX(96, 1.4, 1.6), M('#5a3a20', { roughness: .7 }), 0, -2.9, 25, sBench, false);
// window + god rays
{
  const win = G(sBench); win.position.set(-24, 27, -24.6);
  mk(BOX(24, 31, 1.4), M('#4a2f1c', { roughness: .6 }), 0, 0, 0, win, false);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(20, 27), glow('#ffe2a0', 2.6)); pane.position.z = .75; win.add(pane);
  mk(BOX(.9, 27, .7), M('#4a2f1c'), 0, 0, 1, win, false); mk(BOX(20, .9, .7), M('#4a2f1c'), 0, 4, 1, win, false); mk(BOX(20, .9, .7), M('#4a2f1c'), 0, -5, 1, win, false);
  for (let i = 0; i < 5; i++) { const ray = new THREE.Mesh(new THREE.PlaneGeometry(5 + i, 70), new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffd9a0', toneMapped: false })); ray.position.set(-14 + i * 4.5, 18, -12 + i * 1.5); ray.rotation.z = .62; ray.rotation.y = .25; ray.userData.i = i; sBench.add(ray); sBench.userData.rays = (sBench.userData.rays || []).concat(ray); }
}
// shelf with jars
{
  mk(BOX(60, 1.2, 5), M('#5a3a20', { roughness: .65 }), 14, 30, -22, sBench, false);
  const cols = ['#e9c46a', '#e76f51', '#8ab17d', '#f4a261', '#c9ada7'];
  for (let i = 0; i < 6; i++) { const h = 7 + (i % 3) * 2, x = -6 + i * 8.5; mk(new THREE.CylinderGeometry(2.6, 2.6, h, 24), new THREE.MeshPhysicalMaterial({ color: '#eaf3f8', roughness: .08, clearcoat: 1, transparent: true, opacity: .32 }), x, 30.6 + h / 2, -22, sBench, false); mk(new THREE.CylinderGeometry(2.3, 2.3, h * .62, 20), M(cols[i % 5], { roughness: .7 }), x, 30.9 + h * .31, -22, sBench, false); }
  for (let i = 0; i < 3; i++) mk(new THREE.CylinderGeometry(.45, .45, 30, 10), M('#7a5230'), 4 + i * 12, 20, -22.5, sBench, false).rotation.x = .0;
}
// props
const sackG = G(sBench); sackG.userData.rest = { p: V(-17, 5.2, -7), rz: .08, ry: .5 };
const sackBody = mk(RBOX(8.6, 11, 4.4, 1.2), new THREE.MeshStandardMaterial({ map: sackTex, roughness: .92 }), 0, 0, 0, sackG, true);
mk(RBOX(8.6, 1.4, 4.4, .6), M('#c9a56a', { roughness: .95 }), 0, 5.6, 0, sackG, false);
const jugG = G(sBench); jugG.userData.rest = { p: V(15.5, 0, -5), rz: 0 };
const jugGeo = new THREE.LatheGeometry([[0, 0], [2.6, 0], [3.1, .5], [3.2, 4], [2.3, 7.2], [2.0, 8.6], [2.5, 9.2], [2.1, 9.15], [1.8, 8.5], [2.0, 7.2], [2.9, 4], [2.8, .9], [0, .8]].map(a => new THREE.Vector2(a[0], a[1])), 40);
mk(jugGeo, new THREE.MeshPhysicalMaterial({ color: '#f1f6f8', roughness: .06, clearcoat: 1, transparent: true, opacity: .35, side: THREE.DoubleSide }), 0, 0, 0, jugG, false);
const jugWater = mk(new THREE.CylinderGeometry(2.7, 2.9, 4.6, 32), new THREE.MeshPhysicalMaterial({ color: WATERC, roughness: .05, clearcoat: 1, transparent: true, opacity: .75 }), 0, 2.6, 0, jugG, false);
mk(new THREE.TorusGeometry(2.1, .32, 10, 24, Math.PI), new THREE.MeshPhysicalMaterial({ color: '#f1f6f8', roughness: .1, clearcoat: 1, transparent: true, opacity: .4 }), 3.1, 5.3, 0, jugG, false).rotation.z = -Math.PI / 2;
const packG = G(sBench); packG.userData.rest = { p: V(12.4, 3.4, 8), rz: .0 };
mk(RBOX(5.4, 7.2, 1.4, .35), new THREE.MeshStandardMaterial({ map: packTex, roughness: .55, metalness: .2 }), 0, 0, 0, packG, true);
mk(RBOX(5.4, .9, 1.5, .25), M('#d0d0d0', { metalness: .6, roughness: .3 }), 0, 3.7, 0, packG, false);
// wooden spoon with granules (macro target of s2)
const spoonG = G(sBench); spoonG.position.set(5.5, .55, 12.5); spoonG.rotation.y = -.3;
mk(new THREE.SphereGeometry(2.2, 28, 16), M('#c88a4a', { roughness: .6 }), 0, 0, 0, spoonG, true).scale.set(1.1, .32, 1.4);
mk(new THREE.CylinderGeometry(.5, .6, 12, 12), M('#c88a4a', { roughness: .6 }), 0, 0, 7.4, spoonG, true).rotation.x = Math.PI / 2;
const granulePool = pool(new THREE.SphereGeometry(.2, 8, 6), new THREE.MeshStandardMaterial({ color: '#b07a3e', roughness: .5 }), 220, spoonG);
{ const r = rng(2); for (let i = 0; i < 220; i++) { const a = r() * TAU, rr = Math.sqrt(r()) * 2.0; granulePool.put(i, Math.cos(a) * rr * 1.05, .3 + (1 - rr / 2.2) * .8 + r() * .15, Math.sin(a) * rr * 1.35, .5 + r() * .5); } granulePool.commit(); }
mk(CYL(4.6, 4.6, 1.0, 40), new THREE.MeshPhysicalMaterial({ color: '#d8cdb8', roughness: .4, clearcoat: .6 }), -9, .5, 10, sBench, false);
// flour spill + pile
const spill = mk(new THREE.CylinderGeometry(1, 1, .08, 40), M('#d9d2c4', { roughness: 1 }), -4, .06, 11, sBench, false); spill.scale.set(5.5, 1, 3);
{ const sp2 = mk(new THREE.CylinderGeometry(1, 1, .08, 30), M('#d9d2c4', { roughness: 1 }), 14, .06, 9, sBench, false); sp2.scale.set(3, 1, 2.2); }
// dough + flour pile + water pool inside bowl
const doughGeo = new THREE.SphereGeometry(1, 80, 56), dpa = doughGeo.attributes.position;
for (let i = 0; i < dpa.count; i++) { const x = dpa.getX(i), y = dpa.getY(i), z = dpa.getZ(i); const n = 1 + .07 * (fbm(x * 2.1 + 5, z * 2.1 + y * 1.3) - .5) + .03 * Math.sin(x * 5 + z * 4); dpa.setXYZ(i, x * n, y * n * (y < 0 ? .5 : 1), z * n); } doughGeo.computeVertexNormals();
const doughMat = new THREE.MeshPhysicalMaterial({ color: '#dfc28f', roughness: .6, sheen: .35, sheenColor: new THREE.Color('#fff0d0'), bumpMap: noiseTex, bumpScale: .9 });
const dough = mk(doughGeo, doughMat, 0, 2.6, 0, sBench, true);
const flourPile = mk(new THREE.SphereGeometry(1, 40, 24), M('#e6dfd0', { roughness: 1 }), 0, 1.15, 0, sBench, true);
const waterPool = mk(new THREE.CylinderGeometry(1, 1, .12, 40), new THREE.MeshPhysicalMaterial({ color: WATERC, roughness: .05, clearcoat: 1, transparent: true, opacity: .8 }), 0, 1.25, 0, sBench, false);
const ghostRing = mk(new THREE.TorusGeometry(3.3, .06, 8, 80), new THREE.MeshBasicMaterial({ color: '#fff4dc', transparent: true, opacity: .8, toneMapped: false }), 0, 2.6, 0, sBench, false); ghostRing.rotation.x = Math.PI / 2;
const flourPool = pool(new THREE.SphereGeometry(.17, 8, 6), M('#e6dfd0', { roughness: 1 }), 190, sBench);
const waterStream = pool(new THREE.SphereGeometry(.2, 10, 8), new THREE.MeshPhysicalMaterial({ color: WATERC, roughness: .04, clearcoat: 1, transparent: true, opacity: .7 }), 170, sBench);
const yeastStream = pool(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshStandardMaterial({ color: '#b07a3e', roughness: .5 }), 120, sBench);
// final loaf on a board
const board = mk(RBOX(34, 1.5, 20, .5), new THREE.MeshStandardMaterial({ map: woodTex, roughness: .55 }), 0, .75, 3, sBench, true);
const loafB = makeLoaf(3, sBench); loafB.root.position.set(0, 1.5, 3); loafB.root.scale.setScalar(.78);
const leviB = makeCell(true, sBench);
// dust motes + steam
const moteN = 140, moteBase = Array.from({ length: moteN }, (_, i) => { const r = rng(i * 7 + 1); return [(r() - .5) * 60, r() * 36, (r() - .5) * 30, r() * 6]; });
const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(moteN * 3), 3));
const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ size: .42, map: softDot, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffe9c0', sizeAttenuation: true })); motes.frustumCulled = false; sBench.add(motes);
const steamN = 90, steamBase = Array.from({ length: steamN }, (_, i) => { const r = rng(i * 13 + 5); return [r() * TAU, r(), r(), r()]; });
const steamGeo = new THREE.BufferGeometry(); steamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(steamN * 3), 3));
const steam = new THREE.Points(steamGeo, new THREE.PointsMaterial({ size: 3.6, map: softDot, transparent: true, opacity: .0, depthWrite: false, color: '#fff3e0', sizeAttenuation: true })); steam.frustumCulled = false; sBench.add(steam);
bokeh(sBench, ['#ffd27a', '#ffb870', '#fff0c8'], [140, 60], 26, -34, -26, [[30, 4, .5], [14, 8, .25]], 11);

// contact shadows (soft dark discs under objects)
const contactTex = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.65)'); gr.addColorStop(.6, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
function contact(parent, x, y, z, rx, rz) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, y + .03, z); m.scale.set(rx, rz, 1); parent.add(m); return m; }
const contactBowl = contact(sBench, 0, 0, 0, 8.4, 8.4), contactSpoon = contact(sBench, 5.5, 0, 12.5, 5, 3.5), contactPack = contact(sBench, 12.4, 0, 8, 3.8, 1.6), contactBoard = contact(sBench, 0, 0, 3, 19, 12);
