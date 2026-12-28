
// ===================================================================================== framework (sets, labels, captions, camera, frame finish)
renderer.localClippingEnabled = true;
const sets = {};
function set(name, x) { const g = G(); g.position.set(x, 0, 0); g.visible = false; sets[name] = g; return g; }
const O = n => sets[n].position;
function sprite(tex, parent, s = 1) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); sp.scale.setScalar(s); parent.add(sp); return sp; }
const iconTex = (draw, w = 256, h = 256) => canvasTex(w, h, draw);
const labs = [];
function label(text, posFn, t0, t1, opts = {}) {
  const el = document.createElement('div'); el.className = 'lab' + (opts.big ? ' big' : ''); el.textContent = text; document.getElementById('labs').appendChild(el);
  const o = { el, posFn: typeof posFn === 'function' ? posFn : () => posFn, t0, t1, rot: opts.rot ?? 0 }; labs.push(o); return o;
}
const capEl = document.getElementById('capw'), flashEl = document.getElementById('flash');
const allWords = NARR.lines.flatMap(l => l.words.map((w, i) => ({ ...w, end2: i < l.words.length - 1 ? l.words[i + 1].start : l.end + .12 })));
const cam = { p: V(0, 0, 10), l: V(), fov: 50 };
function setCam(p, l, fov = 50) { cam.p.copy(p); cam.l.copy(l); cam.fov = fov; }
const VIEW_SHIFT = 190; // px: pushes the subject up so the caption (y~1150) never covers it
// whip / dive transitions + camera finish. cuts: [{t,k:'whip'|'dive',d}], returns nothing
function finishFrame(t, shot, cuts, DOFK, DOFA) {
  let whip = 0, blur = 0, flash = 0;
  for (const c of cuts) { const d = t - c.t, k = 1 - Math.abs(d) / .17; if (k <= 0) continue; if (c.k === 'whip') { const e = k * k; whip += (d < 0 ? 1 : -1) * c.d * e * .55; blur = Math.max(blur, e); } else { flash = Math.max(flash, k * k); blur = Math.max(blur, k * .4); } }
  const dir = cam.l.clone().sub(cam.p); dir.applyAxisAngle(V(0, 1, 0), whip); cam.l.copy(cam.p).add(dir);
  camera.position.copy(cam.p); camera.position.x += (fbm(t * .7, 3.1) - .5) * .35; camera.position.y += (fbm(t * .6, 7.7) - .5) * .25;
  dofPass.uniforms.focus.value = cam.p.distanceTo(cam.l) * (DOFK[shot] ?? 1); dofPass.uniforms.aperture.value = DOFA[shot] ?? .0008; grain.uniforms.seed.value = Math.floor(t * 60) % 997;
  camera.fov = cam.fov; camera.setViewOffset(W, H, 0, VIEW_SHIFT, W, H); camera.updateProjectionMatrix(); camera.lookAt(cam.l);
  blurPass.uniforms.amount.value = blur * .09; flashEl.style.opacity = (flash * .9).toFixed(3);
  sky.position.copy(camera.position);
  aimSun(cam.l.clone());
}
function uiAt(t) {
  let cur = null; for (const w of allWords) if (t >= w.start && t < w.end2) cur = w;
  if (cur) {
    const word = cur.w.charAt(0).toUpperCase() + cur.w.slice(1);
    capEl.textContent = word; capEl.style.color = cur.hl ? '#FFD21F' : '#ffffff';
    const s = .7 + .3 * back(P(t, cur.start, cur.start + .12)); capEl.style.transform = `scale(${s.toFixed(3)}) rotate(${(cur.hl ? -2 : 0)}deg)`;
    capEl.style.fontSize = word.length > 9 ? '104px' : '124px';
  } else capEl.textContent = '';
  camera.updateMatrixWorld();
  for (const l of labs) {
    if (t < l.t0 || t > l.t1) { l.el.style.display = 'none'; continue; }
    const v = l.posFn().clone().project(camera);
    if (v.z > 1) { l.el.style.display = 'none'; continue; }
    const s = pop(t, l.t0, .35) * (1 - ei(P(t, l.t1 - .18, l.t1)));
    const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
    l.el.style.display = 'block';
    const lw = l.el.offsetWidth;
    const x2 = cl(x, lw / 2 + 50, W - lw / 2 - 50), y2 = cl(y, 230, 1060);
    l.el.style.transform = `translate(${x2.toFixed(1)}px,${y2.toFixed(1)}px) translate(-50%,-50%) rotate(${l.rot}deg) scale(${Math.max(s, 0).toFixed(3)})`;
  }
}
let autoHidden = [];
function hideCollapsed() {
  for (const o of autoHidden) o.visible = true; autoHidden = [];
  scene.traverseVisible(o => { if (o !== scene && !o.isSprite && Math.min(Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z)) < .003) { o.visible = false; autoHidden.push(o); } });
}
// pooled instanced spheres/boxes: set(i, pos, scale, color?) then commit
function pool(geo, mat, n, parent) {
  const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; parent.add(im);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), c = new THREE.Color();
  const api = { im, n, put(i, x, y, z, s, rx = 0, ry = 0, rz = 0, sy = null, sz = null) { q.setFromEuler(e.set(rx, ry, rz)); sc.set(s, sy ?? s, sz ?? s); m4.compose(V(x, y, z), q, sc); im.setMatrixAt(i, m4); }, hide(i) { this.put(i, 0, -9999, 0, 0.0001); }, col(i, col) { im.setColorAt(i, c.set(col)); }, commit() { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } };
  for (let i = 0; i < n; i++) api.hide(i); api.commit(); return api;
}
function bootRender(shotFn, extraHide = []) {
  const noAO = []; scene.traverse(o => { if (o.isSprite || o.isPoints || o.isLine || (o.material && !Array.isArray(o.material) && o.material.transparent)) noAO.push(o); });
  const _gtaoRender = gtao.render.bind(gtao);
  gtao.render = (...a) => { const vis = noAO.map(o => o.visible); noAO.forEach(o => o.visible = false); _gtaoRender(...a); noAO.forEach((o, i) => o.visible = vis[i]); };
  window.renderAt = t => { shotFn(t); hideCollapsed(); uiAt(t); composer.render(); };
  window.DURATION = DUR;
}
