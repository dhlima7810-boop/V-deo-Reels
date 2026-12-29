
// ===================================================================================== SET: micro (dentro da massa)
const starchMat = new THREE.MeshPhysicalMaterial({ color: '#e3cfa8', roughness: .38, clearcoat: .5, sheen: .5, sheenColor: new THREE.Color('#fff'), bumpMap: noiseTex, bumpScale: .25 });
const bgGran = []; { const r = rng(44); for (let i = 0; i < 20; i++) { const g = mk(new THREE.SphereGeometry(1, 40, 28), starchMat, (r() - .5) * 150, (r() - .5) * 80 + 4, -34 - r() * 50, sMicro, false); const s = 6 + r() * 10; g.scale.set(s, s * (.8 + r() * .3), s); g.userData = { base: g.position.clone(), s, ph: r() * 6 }; bgGran.push(g); } }
bokeh(sMicro, ['#ffd27a', '#ffb870', '#ffe9c0', '#ff9a6a'], [120, 70], 4, -30, 20, [[60, 3.2, .45], [26, 7, .22]], 31);
const microDust = (() => { const n = 120, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: .5, map: softDot, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffe3b0', sizeAttenuation: true })); pts.frustumCulled = false; sMicro.add(pts); return { geo, n, base: Array.from({ length: n }, (_, i) => { const r = rng(i * 5 + 9); return [(r() - .5) * 70, (r() - .5) * 50, -14 + r() * 40, r() * 6]; }) }; })();
const levi = makeCell(true, sMicro);
const friends = Array.from({ length: 16 }, (_, i) => makeCell(i < 9, sMicro));
const FR = (() => { const r = rng(61); return friends.map((f, i) => { const side = i % 2 ? 1 : -1; return { a: side > 0 ? r() * .6 : Math.PI - r() * .6, rad: 9 + r() * 12, y: (r() - .5) * 20, z: -4 - r() * 26, sc: .45 + r() * .4, ph: r() * 6 }; }); })();
const zSp = Array.from({ length: 6 }, () => sprite(zTex, sMicro, 1.4));
const starchTop = mk(new THREE.SphereGeometry(3.4, 48, 32, 0, TAU, 0, Math.PI / 2), starchMat, 0, 0, 0, sMicro, true), starchBot = mk(new THREE.SphereGeometry(3.4, 48, 32, 0, TAU, Math.PI / 2, Math.PI / 2), starchMat, 0, 0, 0, sMicro, true);
const starchCore = mk(new THREE.SphereGeometry(2.7, 28, 20), glow(SUGAR, 2.2), 0, 0, 0, sMicro, false);
const sugarPool = pool(RBOX(.7, .7, .7, .12), new THREE.MeshPhysicalMaterial({ color: SUGAR, roughness: .2, clearcoat: 1, emissive: '#ff9a00', emissiveIntensity: .75 }), 40, sMicro);
const dropPool = pool(new THREE.SphereGeometry(.6, 20, 14), new THREE.MeshPhysicalMaterial({ color: WATERC, roughness: .03, clearcoat: 1, transparent: true, opacity: .55 }), 16, sMicro);
const gasMat = new THREE.MeshPhysicalMaterial({ color: GASC, roughness: .05, clearcoat: 1, transparent: true, opacity: .42, emissive: '#6ab0ff', emissiveIntensity: .12 });
const gasPool = pool(new THREE.SphereGeometry(1, 24, 18), gasMat, 72, sMicro);
const popPool = pool(new THREE.TorusGeometry(1, .05, 6, 24), new THREE.MeshBasicMaterial({ color: '#dff4ff', transparent: true, opacity: .85, toneMapped: false }), 40, sMicro);
// ceiling film + gold net lines (s6)
const film = mk(new THREE.PlaneGeometry(90, 64), new THREE.MeshPhysicalMaterial({ color: '#ffe9b8', roughness: .2, clearcoat: 1, transparent: true, opacity: .0, side: THREE.DoubleSide, depthWrite: false }), 0, 17, -8, sMicro, false); film.rotation.x = Math.PI / 2;
const netLines = (() => { const pts = []; for (let i = -6; i <= 6; i++) { pts.push(V(i * 7, 0, -36), V(i * 7, 0, 28)); } for (let j = -9; j <= 4; j++) { pts.push(V(-45, 0, j * 7), V(45, 0, j * 7)); } const g = new THREE.BufferGeometry().setFromPoints(pts); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(1.8), transparent: true, opacity: 0, toneMapped: false })); l.position.set(0, 17, -8); sMicro.add(l); return l; })();
const heartSp = sprite(heartTex, sMicro, 2);

// ===================================================================================== SET: net (rede de glúten)
const NODES = (() => { const r = rng(88), pts = []; while (pts.length < 52) { const p = V((r() - .5) * 2, (r() - .5) * 2, (r() - .5) * 2); if (p.length() <= 1 && p.length() > .12) pts.push(p.multiplyScalar(11)); } return pts; })();
const EDGES = (() => { const E = new Set(), out = []; NODES.forEach((p, i) => { NODES.map((q, j) => [j, p.distanceTo(q)]).filter(a => a[0] !== i).sort((a, b) => a[1] - b[1]).slice(0, 3).forEach(([j]) => { const k = Math.min(i, j) + '-' + Math.max(i, j); if (!E.has(k)) { E.add(k); out.push([i, j]); } }); }); return out; })();
const strandIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshPhysicalMaterial({ color: '#ffe6a0', roughness: .3, clearcoat: .9, emissive: '#ff9a20', emissiveIntensity: .35 }), EDGES.length);
strandIM.frustumCulled = false; sNet.add(strandIM);
const beadPool = pool(new THREE.SphereGeometry(.55, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#fff3c4', roughness: .3, clearcoat: .8 }), NODES.length, sNet);
NODES.forEach((_, i) => beadPool.col(i, i % 3 === 0 ? '#ffd27a' : i % 3 === 1 ? '#fff3c4' : '#ffb870'));
const protPool = pool(new THREE.TorusKnotGeometry(.5, .16, 40, 8, 2, 3), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .3, clearcoat: .8 }), 18, sNet);
for (let i = 0; i < 18; i++) protPool.col(i, ['#fff3c4', '#ffd8a0', '#ffe9b8'][i % 3]);
const gasBall = mk(new THREE.SphereGeometry(1, 48, 36), new THREE.MeshPhysicalMaterial({ color: GASC, roughness: .04, clearcoat: 1, transparent: true, opacity: .4, emissive: '#6ab0ff', emissiveIntensity: .22 }), 0, 0, 0, sNet, false);
const skin = mk(new THREE.SphereGeometry(1, 48, 36), new THREE.MeshPhysicalMaterial({ color: '#ffe9b8', roughness: .15, clearcoat: 1, transparent: true, opacity: .0, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, sNet, false);
const balloonSp = sprite(balloonTex, sNet, 6);
const skinTone = new THREE.Color();
function makeHand(side) {
  const g = G(sNet), skinM = new THREE.MeshPhysicalMaterial({ color: '#e8b48a', roughness: .5, clearcoat: .15, sheen: .6, sheenColor: new THREE.Color('#ffd0b0') });
  mk(RBOX(3.6, 4.4, 1.5, .7), skinM, 0, 0, 0, g, true);
  [[-1.3, 3, 1.6], [-.45, 3.5, 1.8], [.45, 3.4, 1.7], [1.3, 2.9, 1.5]].forEach(([x, y, h]) => mk(new THREE.CapsuleGeometry(.42, h, 6, 12), skinM, x, y, 0, g, true));
  const th = mk(new THREE.CapsuleGeometry(.5, 1.5, 6, 12), skinM, side * -2.1, 0, 0, g, true); th.rotation.z = side * 1.0;
  g.visible = false; return g;
}
const handL = makeHand(1), handR = makeHand(-1);
const blockMat = new THREE.MeshPhysicalMaterial({ color: '#fff0cc', roughness: .25, clearcoat: .6, transparent: true, opacity: 0, depthWrite: false });
const doughBlock = mk(RBOX(40, 30, 26, 3), blockMat, 0, 0, 0, sNet, false);
const blkBub = pool(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshPhysicalMaterial({ color: '#fffaf0', roughness: .15, clearcoat: 1, transparent: true, opacity: .0, depthWrite: false }), 150, sNet);
const BB = (() => { const r = rng(17), a = []; while (a.length < 150) { const q = [(r() - .5) * 36, (r() - .5) * 26, (r() - .5) * 22, .6 + r() * 1.6]; if (Math.hypot(q[0], q[1], q[2]) > 15) a.push(q); } return a; })();
const kneadBlob = mk(new THREE.SphereGeometry(1, 48, 36), new THREE.MeshPhysicalMaterial({ color: '#d9bd8a', roughness: .6, sheen: .3, sheenColor: new THREE.Color('#fff0d0'), bumpMap: noiseTex, bumpScale: 1.0 }), 0, 0, 0, sNet, true);
bokeh(sNet, ['#ffd27a', '#ffb870', '#ffe9c0'], [140, 80], 0, -40, -10, [[40, 4, .35], [14, 9, .2]], 47);
const netLevi = makeCell(true, sNet);
const sugarSp = sprite(heartTex, sNet, 1);

// ===================================================================================== SET: oven (forno)
const OVEN_BOX = mk(new THREE.BoxGeometry(200, 90, 150), new THREE.MeshStandardMaterial({ color: '#3a3430', roughness: .45, metalness: .75, side: THREE.BackSide }), 0, 24, -20, sOven, false);
const coilMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(FLAME).multiplyScalar(2.4), toneMapped: false });
function coil(y, zspan, zc) { const pts = []; for (let i = 0; i <= 80; i++) { const u = i / 80; pts.push(V(-42 + u * 84, y, Math.sin(u * 22) * zspan)); } return mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, .5, 8, false), coilMat, 0, 0, zc, sOven, false); }
const coilTop = coil(38, 24, -8), coilBot = coil(-12, 8, -22);
const backGlow = mk(new THREE.PlaneGeometry(190, 110), new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h * .55, 4, w / 2, h * .55, w * .62); gr.addColorStop(0, 'rgba(255,150,60,1)'); gr.addColorStop(.45, 'rgba(150,60,20,1)'); gr.addColorStop(1, 'rgba(25,12,8,1)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), toneMapped: false, color: new THREE.Color(.7, .7, .7) }), 0, 16, -62, sOven, false);
const tray = mk(RBOX(44, .7, 28, .2), new THREE.MeshStandardMaterial({ color: '#4a4642', roughness: .4, metalness: .9 }), 0, -.4, 0, sOven, true);
const loafO = makeLoaf(0, sOven); loafO.root.scale.setScalar(.58);
// full (outside) loaf for the crust close-up
const loafFull = (() => { const l = makeLoaf(999, sOven); l.root.scale.setScalar(.58); l.disc.visible = false; return l; })();
loafFull.crust.clippingPlanes = [];
const ovenLights = [0, 1, 2].map(i => { const l = new THREE.PointLight('#ff8a3a', 0, 90, 1.5); l.position.set(-22 + i * 22, 30, 12); sOven.add(l); return l; });
const thermo = (() => { const g = G(sOven); const tube = mk(new THREE.CylinderGeometry(.9, .9, 14, 20), new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .05, clearcoat: 1, transparent: true, opacity: .3 }), 0, 0, 0, g, false); const bulb = mk(new THREE.SphereGeometry(1.7, 24, 18), M('#ff3b2e', { roughness: .25, clearcoat: 1, emissive: '#ff2a10', emissiveIntensity: .5 }), 0, -7.6, 0, g, false); const fill = mk(new THREE.CylinderGeometry(.55, .55, 1, 16), M('#ff3b2e', { emissive: '#ff2a10', emissiveIntensity: .6 }), 0, -7, 0, g, false); g.visible = false; return { g, fill, bulb }; })();
const tempTex = dynTex(256, 128, (g, w, h, txt) => { g.clearRect(0, 0, w, h); g.font = '900 96px Inter, DejaVu Sans'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 22; g.strokeStyle = '#1a1a1a'; g.strokeText(txt, w / 2, h / 2 + 4); g.fillStyle = '#fff'; g.fillText(txt, w / 2, h / 2 + 4); });
const tempSp = sprite(tempTex.tex, sOven, 1); tempSp.scale.set(10, 5, 1);
const leviO = makeCell(true, sOven);
const reactPool1 = pool(RBOX(.95, .95, .95, .16), new THREE.MeshPhysicalMaterial({ color: SUGAR, emissive: '#ff9a00', emissiveIntensity: .7, clearcoat: 1 }), 28, sOven);
const reactPool2 = pool(new THREE.SphereGeometry(.65, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#dfeaff', roughness: .3, clearcoat: .8, emissive: '#3a5aff', emissiveIntensity: .2 }), 28, sOven);
const brownSpots = Array.from({ length: 10 }, () => { const s = sprite(softDot, sOven, 4); s.material.color.set('#ff7a1f'); s.material.opacity = 0; return s; });
const steamO = (() => { const n = 70, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 3.2, map: softDot, transparent: true, opacity: 0, depthWrite: false, color: '#ffe6c8', sizeAttenuation: true })); pts.frustumCulled = false; sOven.add(pts); return { geo, n, pts }; })();
bokeh(sOven, ['#ff9a4a', '#ffb870', '#ffd09a'], [110, 50], 12, -60, -30, [[20, 5, .4]], 71);
