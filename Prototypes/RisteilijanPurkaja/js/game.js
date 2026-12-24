'use strict';
// Simulation: player, tools, loose scrap physics, collapses, helpers and economy.
const $ = (id) => document.getElementById(id);
const SAVE = 'risteilijan-purkaja-1', GRAV = 15;
const fmt = (n) => { n = Math.round(n); return n >= 1e7 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M€' : n.toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + ' €'; };
const fresh = () => ({ money: 0, earned: 0, xp: 0, rank: 1, ship: 0, shipsDone: 0, sold: 0, miles: 0, up: { torch: 1 }, st: { sold: 0, mass: 0, maxCol: 0, maxCombo: 0, seams: 0, duck: 0, hole: 0, hosp: 0, full: 0, time: 0, kinds: {} }, ach: {}, mem: {}, con: [], tut: 0 });
// Logical game viewport. `rot` = the page is drawn turned 90 degrees on an upright screen.
const VIEW = {
  w: 1, h: 1, rot: false, land: false,
  fit() { const W = innerWidth, H = innerHeight, a = $('app'); this.rot = this.land && W < H; this.w = this.rot ? H : W; this.h = this.rot ? W : H; a.classList.toggle('rot', this.rot); a.style.width = this.rot ? H + 'px' : ''; a.style.height = this.rot ? W + 'px' : ''; a.style.setProperty('--vw', W + 'px'); $('turn').lastElementChild.textContent = this.land ? 'Pelaa pystyssä' : 'Pelaa vaakatasossa'; },
  x(e) { return this.rot ? e.clientY : e.clientX; }, y(e) { return this.rot ? innerWidth - e.clientX : e.clientY; },
};
let G = fresh(), ship, renderer, scene, cam, vs, vcam, view, playing = false, dirty = false, solveT = 0, shake = 0, simT = 0;
const inp = { mx: 0, mz: 0, fire: false, alt: false, jump: false, jumpHit: false };
const pl = { p: new V3(), v: new V3(), yaw: 0, pitch: 0, ground: true, fuel: 1, hp: 100, hurtT: 0, bob: 0, fall: 0 };
const BOD = [], MAXB = 460, HELD = []; let POOL = {}, STAT = {}, tank = [], combo = 0, comboT = 0, scanOn = false, tool = 'torch';
const v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), v5 = new V3(), q1 = new Q4(), q2 = new Q4(), m1 = new M4(), m2 = new M4(), c1 = new THREE.Color(), ZERO = new M4().makeScale(0, 0, 0);
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);

// ---- instanced rendering ------------------------------------------------------
function buildMeshes() {
  for (const k in STAT) { scene.remove(STAT[k].mesh); STAT[k].mesh.geometry.dispose(); STAT[k].mesh.dispose(); }
  STAT = {}; const lists = {}; for (const p of ship.P) (lists[p.kind] ||= []).push(p); for (const it of ship.items) (lists[it.kind] ||= []).push(it);
  for (const k in lists) {
    const K = KINDS[k], l = lists[k], geo = K.geo.clone(), mesh = new THREE.InstancedMesh(geo, K.mS, l.length); mesh.position.y = BASE; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = K.panel || ['funnel', 'lifeboat', 'radar', 'parasol', 'deckchair', 'prop'].includes(k); mesh.customDepthMaterial = K.dm;
    const liv = K.liv ? new Float32Array(l.length * 4) : null, slots = new Map();
    l.forEach((o, s) => {
      slots.set(o.id, s); const on = K.panel ? ship.alive[o.id] : o.alive;
      if (K.panel) ship.matrix(o, m1); else { m1.makeRotationY(o.r).setPosition(o.x, o.y, o.z); o.wp = toWorld(new V3(o.x, o.y, o.z)); }
      mesh.setMatrixAt(s, on ? m1 : ZERO); if (liv) ship.livery(o, liv, s * 4); const t = .9 + ((s * 7919) % 13) / 90; o.tint = t; mesh.setColorAt(s, c1.setRGB(t, t, t));
    });
    if (liv) geo.setAttribute('aLiv', new THREE.InstancedBufferAttribute(liv, 4)); scene.add(mesh); STAT[k] = { mesh, slots };
  }
}
function hideStatic(kind, id) { const s = STAT[kind]; s.mesh.setMatrixAt(s.slots.get(id), ZERO); s.mesh.instanceMatrix.needsUpdate = true; }
function pool(k) {
  if (POOL[k]) return POOL[k]; const K = KINDS[k], cap = K.panel ? 900 : k === 'bale' ? 400 : 420, geo = K.geoD.clone(), mesh = new THREE.InstancedMesh(geo, K.mD, cap); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if (K.liv) geo.setAttribute('aLiv', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); if (k === 'bale') mesh.setColorAt(0, c1.set('#fff')); scene.add(mesh); return POOL[k] = { mesh, list: [], cap, liv: K.liv };
}
function putMat(b) { if (b.slot < 0) return; const p = b.pool; p.mesh.setMatrixAt(b.slot, m1.compose(b.p, b.q, b.s)); p.mesh.instanceMatrix.needsUpdate = true; }
function showBody(b) { const p = b.pool = pool(b.k); if (p.list.length >= p.cap) { b.slot = -1; return; } b.slot = p.list.length; p.list.push(b); p.mesh.count = p.list.length; if (p.liv) { const a = p.mesh.geometry.attributes.aLiv; a.set(b.liv || [.3, .02, .01, .01], b.slot * 4); a.needsUpdate = true; } putMat(b); }
function hideBody(b) { if (b.slot < 0) return; const p = b.pool, l = p.list.pop(); if (l !== b) { p.list[b.slot] = l; l.slot = b.slot; if (p.liv) { const a = p.mesh.geometry.attributes.aLiv; a.set(l.liv || [.3, .02, .01, .01], l.slot * 4); a.needsUpdate = true; } putMat(l); } p.mesh.count = p.list.length; b.slot = -1; }
function spawn(k, pos, quat, s, o = {}) {
  const K = KINDS[k], b = { k, K, p: pos.clone(), q: quat ? quat.clone() : new Q4(), s: s ? s.clone() : new V3(1, 1, 1), v: o.v ? o.v.clone() : new V3(), w: o.w ? o.w.clone() : new V3(), val: o.val ?? K.val, n: o.n ?? 1, m: o.m ?? K.mass, liv: o.liv, st: 0, sl: 0, t: 0, z: 0, slot: -1, mem: o.mem, air: 0 };
  b.hs = K.hs.clone().multiply(b.s); b.k2 = Math.max(.02, b.hs.lengthSq() * .42); const a = [b.hs.x, b.hs.y, b.hs.z].sort((x, y) => x - y); b.r = clamp(a[1] * .62, .14, .8); BOD.push(b); showBody(b); return b;
}
function removeBody(b) { hideBody(b); const i = BOD.indexOf(b); if (i >= 0) { BOD[i] = BOD[BOD.length - 1]; BOD.pop(); } const h = HELD.indexOf(b); if (h >= 0) HELD.splice(h, 1); b.st = -1; }
let lastBale = null;
function bale(pos, val, n, m, v) { // merge overflow scrap into bales so phones keep up
  if (lastBale && lastBale.st === 0 && lastBale.n < 10 && lastBale.p.distanceToSquared(pos) < 60) { lastBale.val += val; lastBale.n += n; lastBale.m += m; return lastBale; }
  return lastBale = spawn('bale', pos, q1.setFromEuler(new THREE.Euler(rnd(3), rnd(3), 0)), null, { val, n, m, v });
}
const loose = () => BOD.length;

// ---- detaching ------------------------------------------------------------------
const blasts = [];
function panelXf(p, pos, quat, scl) {
  ship.matrix(p, m1); const K = KINDS[p.kind], e = .5; v1.copy(K.off).applyMatrix4(m1); pos.copy(v1); toWorld(pos); const ax = [v2, v3, v4], l = [];
  for (let i = 0; i < 3; i++) { ax[i].setFromMatrixColumn(m1, i).multiplyScalar(e).add(v1); toWorld(ax[i]).sub(pos).divideScalar(e); l[i] = ax[i].length(); }
  v2.normalize(); v4.crossVectors(v2, v3).normalize(); v3.crossVectors(v4, v2); m2.makeBasis(v2, v3, v4); quat.setFromRotationMatrix(m2); scl.set(clamp(l[0], .15, 1.3), clamp(l[1], .15, 1.3), clamp(l[2], .15, 1.3));
}
const nP = new V3(), nQ = new Q4(), nS = new V3();
function dropPanel(id, o = {}) {
  const p = ship.P[id]; if (!ship.alive[id]) return; ship.alive[id] = 0; ship.live--; hideStatic(p.kind, id); if (p.t === 0 && p.j === 0) World.hideBlock(ship, id); for (const e of p.e) Marks.clean(e);
  panelXf(p, nP, nQ, nS); const liv = KINDS[p.kind].liv ? [0, 0, 0, 0] : null; if (liv) ship.livery(p, liv, 0); const K = KINDS[p.kind], val = K.val, v = o.v ? o.v.clone() : new V3(); let bl = 0;
  for (const b of blasts) { const d = b.p.distanceTo(nP); if (d < b.r * 1.6) { v.add(v5.copy(nP).sub(b.p).normalize().multiplyScalar(b.f * (1.2 - d / (b.r * 1.7)))); v.y += b.f * .25; bl = 1; } }
  if (!o.chunk && !bl && p.t) { v5.set(0, 0, 1).applyQuaternion(nQ); if (!ship.cell(p.i, p.j, p.k) === (p.t === 1 ? v5.x < 0 : v5.z < 0)) 0; v.addScaledVector(v5, 1.1); }
  if (p.items) for (const it of p.items) if (it.alive) freeItem(it, o.chunk ? null : v);
  const count = loose(), sh = (bl || o.shard) && !o.chunk && !p.kind.startsWith('b') && count < MAXB * .7;
  if (count > MAXB && !o.chunk) return bale(nP, val, 1, K.mass, v);
  if (!sh) return spawn(p.kind, nP, nQ, nS, { v, liv, w: v5.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(bl ? 5 : .5) });
  let r; for (let i = 0; i < 3; i++) { v1.set(i === 0 ? -.8 : i === 1 ? .8 : 0, 0, 0); if (K.floor) v1.z = i === 2 ? .8 : -.6; else v1.y = i === 2 ? .8 : -.6; v1.applyQuaternion(nQ).add(nP); const s = v3.copy(nS).multiplyScalar(.5); K.floor ? s.y *= 2 : s.z *= 2; if (i === 2) s.x *= 1.5; r = spawn(p.kind, v1, nQ, s, { v: v2.copy(v).add(v4.set(rnd(-1.5, 1.5), rnd(0, 2), rnd(-1.5, 1.5))), w: v5.set(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)), liv, val: val / 3, n: 1 / 3, m: K.mass / 3 }); }
  return r;
}
function freeItem(it, v, chunk) {
  if (!it.alive) return null; it.alive = false; ship.liveItems--; hideStatic(it.kind, it.id); const K = KINDS[it.kind]; if (it.cell) it.gone = true;
  if (loose() > MAXB && !['memory', 'statue', 'safe', 'funnel', 'lifeboat'].includes(it.kind)) return bale(it.wp, K.val, 1, K.mass, v);
  const b = spawn(it.kind, it.wp, q1.setFromAxisAngle(v5.set(0, 1, 0), it.r), null, { mem: it.mem, v, w: v5.set(rnd(-.6, .6), rnd(-.6, .6), rnd(-.6, .6)) }); return b;
}
// ---- weld seams -------------------------------------------------------------------
const Marks = { // glowing, cooling cut lines
  N: 2600, i: 0, hot: new Map(), by: new Map(), owner: [],
  init() { const m = this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.62, .05, .1), new THREE.MeshBasicMaterial({ toneMapped: false }), this.N); m.frustumCulled = false; for (let i = 0; i < this.N; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, c1.set('#000')); } scene.add(m); },
  reset() { this.hot.clear(); this.by.clear(); this.owner = []; for (let i = 0; i < this.N; i++) this.mesh.setMatrixAt(i, ZERO); this.mesh.instanceMatrix.needsUpdate = true; },
  add(e, s, heat = 1) { const a = ship.edgePos(e, s + .5, v1), i = this.i = (this.i + 1) % this.N; v2.copy(v1); if (a === 0) v2.x += .3; else if (a === 1) v2.y += .3; else v2.z += .3; toWorld(v1); toWorld(v2).sub(v1).normalize(); q1.setFromUnitVectors(v3.set(1, 0, 0), v2); this.mesh.setMatrixAt(i, m1.compose(v1, q1, v3.set(1, 1, 1))); this.mesh.instanceMatrix.needsUpdate = true; const o = this.owner[i]; if (o !== undefined) { const l = this.by.get(o); if (l) { const x = l.indexOf(i); if (x >= 0) l.splice(x, 1); } } this.owner[i] = e; let l = this.by.get(e); if (!l) this.by.set(e, l = []); l.push(i); this.hot.set(i, heat); return v1; },
  clean(e) { for (let m = e * 4; m < e * 4 + 4; m++) { const o = ship.ep[m]; if (o >= 0 && ship.alive[o]) return; } const l = this.by.get(e); if (l) { for (const i of l) { this.mesh.setMatrixAt(i, ZERO); this.hot.delete(i); } this.by.delete(e); this.mesh.instanceMatrix.needsUpdate = true; } },
  step(dt) { if (!this.hot.size) return; for (const [i, h] of this.hot) { const n = h - dt * .28; if (n <= 0) { this.mesh.setColorAt(i, c1.setRGB(.012, .01, .01)); this.hot.delete(i); } else { this.hot.set(i, n); this.mesh.setColorAt(i, c1.setRGB(.03 + 3 * Math.pow(n, .8), .02 + 1.9 * n * n, 1.3 * n * n * n * n)); } } this.mesh.instanceColor.needsUpdate = true; },
};
function cutSeg(e, s, heat = 1) { const m = 1 << s; if (ship.mask[e] & m) return false; ship.mask[e] |= m; G.st.seams++; track('seam', 1); if (heat) Marks.add(e, s, heat); if (ship.mask[e] === FULL) { dirty = true; Snd.cut(); } return true; }
function sever(e, heat = .7) { for (let s = 0; s < SEG; s++) cutSeg(e, s, s % 2 ? 0 : heat); }
function nearestSeam(id, at) { // at: ship space
  let best = null, bd = 1e9; const p = ship.P[id];
  for (const e of p.e) { if (ship.mask[e] === FULL || !ship.jointed(id, e)) continue; for (let s = 0; s < SEG; s++) if (!(ship.mask[e] & 1 << s)) { ship.edgePos(e, s + .5, v1); const d = v1.distanceToSquared(at); if (d < bd) { bd = d; best = [e, s]; } } } return best;
}
function settle() { // run the structural solver and drop everything that lost support
  dirty = false; const groups = ship.loose(); let creak = 0;
  for (const g of groups) {
    if (g.length === 1) { dropPanel(g[0]); Snd.clank(3, .22); if (!G.tut1) G.tut1 = 1; continue; }
    if (g.length <= 3 && loose() < MAXB) { for (const id of g) dropPanel(id, { shard: Math.random() < .3 }); Snd.creak(); continue; }
    startChunk(g);
  }
  if (groups.length) { World.dirtyShadow = true; wakeNear(null); }
  for (let i = 0; i < ship.n; i += 7) if (ship.alive[i] && ship.cost[i] - ship.base[i] >= ship.margin - 1) creak++; if (creak > 2 && Math.random() < .5) { Snd.creak(); shake = Math.max(shake, .12); }
  if (scanOn) paintScan(); blasts.length = 0;
}
function paintScan() { for (const p of ship.P) { if (!ship.alive[p.id]) continue; const S = STAT[p.kind], c = clamp((ship.cost[p.id] - ship.base[p.id]) / ship.margin, 0, 1); if (scanOn) c1.setHSL(.36 - c * .36, .95, .5); else c1.setRGB(p.tint, p.tint, p.tint); S.mesh.setColorAt(S.slots.get(p.id), c1); } for (const k in STAT) if (KINDS[k].panel) STAT[k].mesh.instanceColor.needsUpdate = true; }

const CHUNKS = [];
function startChunk(ids) {
  let gap = 1e9; const c = new V3(); for (const id of ids) { const p = ship.P[id]; ship.alive[id] = 1; let g = p.j * 3 + BASE; for (let j = p.j - (p.t === 0 ? 1 : 0); j >= 0; j--) { const f = ship.f(Math.min(p.i, ship.W - 1), j, Math.min(p.k, ship.L - 1)); if (f >= 0 && ship.alive[f] && ship.cost[f] < 255) { g = (p.j - j) * 3; break; } } if (g > .1) gap = Math.min(gap, g); }
  const set = []; for (const id of ids) { const p = ship.P[id]; const its = p.items ? p.items.filter(i => i.alive) : []; p.items = null; for (const it of its) { it.alive = false; ship.liveItems--; hideStatic(it.kind, it.id); it.gone = true; const b = spawn(it.kind, it.wp, q1.setFromAxisAngle(v5.set(0, 1, 0), it.r), null, { mem: it.mem }); b.st = 2; b.p0 = b.p.clone(); b.q0 = b.q.clone(); set.push(b); } const b = dropPanel(id, { chunk: true }); if (!b) continue; b.st = 2; b.p0 = b.p.clone(); b.q0 = b.q.clone(); c.add(b.p); set.push(b); b.pid = id; }
  c.multiplyScalar(1 / Math.max(1, ids.length)); CHUNKS.push({ set, ids, c, gap: gap > 1e8 ? 1.2 : clamp(gap, 1.2, 30), y: 0, vy: 0, a: 0, ax: new V3(rnd(-1, 1), 0, rnd(-1, 1)).normalize(), va: rnd(.015, .05), n: ids.length }); Snd.creak(); shake = Math.max(shake, Math.min(.8, ids.length / 120)); wakeNear(null);
}
function stepChunks(dt) {
  for (let i = CHUNKS.length - 1; i >= 0; i--) {
    const h = CHUNKS[i]; h.vy += GRAV * .85 * dt; h.y += h.vy * dt; h.va += h.va * dt * 1.6; h.a += h.va * dt; q1.setFromAxisAngle(h.ax, h.a);
    for (const b of h.set) { b.p.copy(b.p0).sub(h.c).applyQuaternion(q1).add(h.c); b.p.y -= h.y; b.q.copy(q1).multiply(b.q0); putMat(b); }
    if (h.y >= h.gap) landChunk(h, i);
  }
}
function landChunk(h, i) {
  CHUNKS.splice(i, 1); const n = h.n, spd = h.vy; Snd.boom(Math.min(1, .35 + n / 150)); shake = Math.max(shake, Math.min(1.6, .25 + n / 90)); const free = Math.max(30, MAXB - (loose() - h.set.length)); let kept = 0; h.set.sort(() => Math.random() - .5);
  const hit = new Set(), near = [];
  for (const b of h.set) {
    if (b.p.distanceTo(pl.p) < 2.4) near.push(b); if (Math.random() < 26 / h.set.length) FX.dust(b.p, 3);
    const rare = ['memory', 'statue', 'safe', 'funnel', 'lifeboat', 'piano'].includes(b.k);
    if (kept < free || rare) { kept++; b.st = 0; b.sl = 0; b.v.set(rnd(-2, 2), rnd(0, 2.5) - spd * .15, rnd(-2, 2)); b.w.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)); } else { const p = b.p.clone(), { val, n: k, m } = b; removeBody(b); p.y = Math.max(p.y, .8); bale(p, val, k, m, v5.set(rnd(-2, 2), 1, rnd(-2, 2))); }
  }
  // impact breaks the deck underneath: progressive collapse
  if (n > 8) for (const id of h.ids) { const p = ship.P[id]; if (p.t) continue; for (let j = p.j - 1; j >= 0; j--) { const f = ship.f(p.i, j, p.k); if (f >= 0 && ship.alive[f]) { if (!hit.has(f) && Math.random() < Math.min(.6, n / 140)) { hit.add(f); for (const e of ship.P[f].e) sever(e, 0); } break; } } }
  if (near.length) hurt(Math.min(85, 25 + near.length * 9 + n * .1));
  G.st.maxCol = Math.max(G.st.maxCol, n); track('collapse', n, true); if (n >= 8) { const bonus = Math.round(n * 7 * ship.d.mult); earn(bonus); UI.banner(n >= 200 ? 'MEGAROMAHDUS!' : n >= 60 ? 'SUURROMAHDUS!' : 'ROMAHDUS!', `${n} palaa · +${fmt(bonus)}`); }
  FX.dust(h.c.clone().setY(Math.max(.5, h.c.y - h.y)), Math.min(40, 8 + n / 6), 5); dirty = true; World.dirtyShadow = true;
}
function wakeNear(p, r = 5) { for (const b of BOD) if (b.st === 0 && (!p || b.p.distanceToSquared(p) < r * r)) { b.sl = 0; } }
function explode(p, r, f = 9) {
  blasts.push({ p: p.clone(), r, f }); Snd.boom(); shake = Math.max(shake, .8); FX.fire(p, r); const s = toShip(p.clone());
  for (const q of ship.P) { if (!ship.alive[q.id]) continue; v1.set((q.i + (q.t === 1 ? 0 : .5) - ship.W / 2) * 3, (q.j + (q.t ? .5 : 0)) * 3, (q.k + (q.t === 2 ? 0 : .5) - ship.L / 2) * 3); if (v1.distanceToSquared(s) < r * r) for (const e of q.e) sever(e, Math.random() < .4 ? 1 : 0); }
  for (const it of ship.items) if (it.alive && it.wp.distanceTo(p) < r) { if (it.kind === 'gas') { setTimeout(() => { if (it.alive) { freeItem(it); gasBoom(it.wp); } }, rnd(80, 300)); continue; } freeItem(it, v5.copy(it.wp).sub(p).normalize().multiplyScalar(f * .7).setY(f * .5).clone()); }
  for (const b of BOD) if (b.st === 0) { const d = b.p.distanceTo(p); if (d < r * 1.7) { b.sl = 0; b.v.add(v5.copy(b.p).sub(p).normalize().multiplyScalar(f * (1 - d / (r * 1.8)) * 1.3)); b.v.y += f * .3; } }
  const d = pl.p.distanceTo(p); if (d < r * 1.4) { hurt(45 * (1.4 - d / r)); pl.v.add(v5.copy(pl.p).sub(p).normalize().multiplyScalar(8)); pl.v.y += 3; } dirty = true; solveT = 0;
}
function gasBoom(p) { for (const b of BOD) if (b.k === 'gas' && b.p.distanceTo(p) < .4) { removeBody(b); G.sold++; break; } explode(p, 3.4, 9); }

// ---- scrap physics ------------------------------------------------------------------
const GRID = new Map(), rr = new V3(), vp = new V3(), imp = new V3(), CORN = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) CORN.push([x, y, z]);
const solidDoor = (id) => { const k = ship.P[id].kind; return k !== 'walldoor' && k !== 'bulkdoor' && k !== 'rail'; };
function stepBodies(dt) {
  GRID.clear(); for (const b of BOD) if (b.st === 0) { const k = (Math.floor(b.p.x / 2) + 512) * 1048576 + (Math.floor(b.p.y / 2) + 64) * 1024 + Math.floor(b.p.z / 2) + 512; const l = GRID.get(k); if (l) l.push(b); else GRID.set(k, [b]); }
  const { W, L, H } = ship, bx = W * 1.5 + .2, bz = L * 1.5 + 6;
  for (let n = BOD.length - 1; n >= 0; n--) {
    const b = BOD[n]; if (b.st !== 0) continue; b.t += dt; if (b.sl > 36) continue; const oy = b.p.y, ox = b.p.x, oz = b.p.z;
    b.v.y -= GRAV * dt; const sp = b.v.length(); if (sp > 32) b.v.multiplyScalar(32 / sp); b.p.addScaledVector(b.v, dt);
    const wl = b.w.length(); if (wl > 1e-3) { if (wl > 14) b.w.multiplyScalar(14 / wl); q1.set(b.w.x * dt * .5, b.w.y * dt * .5, b.w.z * dt * .5, 0).multiply(b.q); b.q.set(b.q.x + q1.x, b.q.y + q1.y, b.q.z + q1.z, b.q.w + q1.w).normalize(); }
    let inS = Math.abs(b.p.x) < bx + 1 && Math.abs(b.p.z) < bz && b.p.y > BASE - .8 && b.p.y < BASE + H * 3 + 1.5, f = 1, jc = -1, ci = 0, ck = 0;
    if (inS) {
      v1.set(ox, oy, oz); toShip(v1); const oi = Math.floor(v1.x / 3 + W / 2), ok = Math.floor(v1.z / 3 + L / 2); jc = Math.floor((v1.y + .06) / 3); v2.copy(b.p); toShip(v2); ci = v2.x / 3 + W / 2; ck = v2.z / 3 + L / 2; f = widthAt(v2.y, v2.z); const ni = Math.floor(ci), nk = Math.floor(ck), jw = Math.floor(v2.y / 3);
      if (ni !== oi) { const w = ship.x(Math.max(ni, oi), jw, ok); if (w >= 0 && ship.alive[w] && solidDoor(w)) { b.p.x = ox; b.v.x *= -.3; ci = v1.x / 3 + W / 2; } }
      if (nk !== ok) { const w = ship.z(oi, jw, Math.max(nk, ok)); if (w >= 0 && ship.alive[w] && solidDoor(w)) { b.p.z = oz; b.v.z *= -.3; ck = v1.z / 3 + L / 2; } }
    }
    let pen = 0, hit = 0; m2.makeRotationFromQuaternion(b.q); const e = m2.elements;
    for (const c of CORN) {
      const x = c[0] * b.hs.x, y = c[1] * b.hs.y, z = c[2] * b.hs.z; rr.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z); const py = b.p.y + rr.y; let g = 0;
      if (jc >= 0) { const id = ship.f(Math.floor(ci + rr.x / (3 * f)), jc, Math.floor(ck + rr.z / 3)); if (id >= 0 && ship.alive[id]) g = BASE + jc * 3 + T / 2; }
      if (py >= g) continue; const d = g - py; if (d > pen) pen = d; vp.crossVectors(b.w, rr).add(b.v); hit = Math.max(hit, -vp.y);
      if (vp.y < 0) { const ryz = (rr.x * rr.x + rr.z * rr.z) / b.k2, j = -vp.y * (vp.y < -1.5 ? 1.22 : 1) / (1 + ryz), ft = Math.hypot(vp.x, vp.z), fr = ft > 1e-3 ? Math.min(.55 * j, ft / (1 + rr.lengthSq() / b.k2)) / ft : 0; imp.set(-vp.x * fr, j, -vp.z * fr); b.v.add(imp); b.w.addScaledVector(vp.crossVectors(rr, imp), 1 / b.k2); }
    }
    if (pen > 0) { b.p.y += pen * .7; b.v.multiplyScalar(.985); b.w.multiplyScalar(.93); if (hit > 3) { b.m > 120 ? Snd.clank(b.m / 300, Math.min(.4, hit / 30)) : Snd.thud(Math.min(.35, hit / 25)); if (hit > 6 && Math.random() < .5) FX.dust(b.p, 2); if (b.k === 'gas' && hit > 9) { const p = b.p.clone(); removeBody(b); G.sold++; explode(p, 3.2); continue; } } b.air = 0; } else b.air += dt;
    // crude sphere contacts give believable heaps
    const gx = Math.floor(b.p.x / 2) + 512, gy = Math.floor(b.p.y / 2) + 64, gz = Math.floor(b.p.z / 2) + 512; let c2 = 0;
    for (let X = gx - 1; X <= gx + 1 && c2 < 8; X++) for (let Y = gy - 1; Y <= gy + 1; Y++) for (let Z = gz - 1; Z <= gz + 1; Z++) { const l = GRID.get(X * 1048576 + Y * 1024 + Z); if (!l) continue; for (const o of l) { if (o === b || o.st !== 0) continue; const R = b.r + o.r; vp.copy(b.p).sub(o.p); const d2 = vp.lengthSq(); if (d2 >= R * R || d2 < 1e-6) continue; const d = Math.sqrt(d2); vp.divideScalar(d); const pd = (R - d) * .35, mr = o.m / (o.m + b.m); b.p.addScaledVector(vp, pd * (o.sl > 36 ? 1 : mr + .2)); const rv = (b.v.x - o.v.x) * vp.x + (b.v.y - o.v.y) * vp.y + (b.v.z - o.v.z) * vp.z; if (rv < 0) { b.v.addScaledVector(vp, -rv * 1.1 * clamp(mr, .2, .9)); if (rv < -2) { o.v.addScaledVector(vp, rv * .8 * (1 - mr)); o.sl = 0; } } if (++c2 > 7) break; } }
    if (c2) { b.v.multiplyScalar(.97); b.w.multiplyScalar(.95); }
    if (b.p.z < World.seaZ + 1) { b.p.z = World.seaZ + 1; b.v.z = 3; } const xm = World.X + 40; if (Math.abs(b.p.x) > xm) { b.p.x = clamp(b.p.x, -xm, xm); b.v.x *= -.3; } if (b.p.z > World.hl + 50) { b.p.z = World.hl + 50; b.v.z *= -.3; }
    if (b.v.lengthSq() < .22 && b.w.lengthSq() < .3 && (pen > 0 || c2)) b.sl++; else b.sl = Math.max(0, b.sl - 1); if (b.sl > 36) { b.v.set(0, 0, 0); b.w.set(0, 0, 0); }
    if (hit > 5 || sp > 7) { v5.copy(pl.p); v5.y += 1.6; if (v5.distanceTo(b.p) < b.r + .5 && b.v.y < -5 && b.t > .5 && !b.mine) { hurt(clamp(b.m * .05, 4, 34)); b.v.y *= -.2; } }
    putMat(b);
  }
}
// ---- selling ------------------------------------------------------------------------
const price = (b) => b.val * ship.d.mult * (1 + lv('scale') * .1) * (1 + (G.rank - 1) * .03) * (1 + Object.keys(G.mem).length * .01);
function stepZones(dt) {
  for (const z of World.zones) { z.k = Math.max(0, z.k - dt); const s = z.k > 0 ? 7 : .6; z.drums[0].rotation.z -= dt * s; z.drums[1].rotation.z += dt * s; }
  for (let i = BOD.length - 1; i >= 0; i--) {
    const b = BOD[i];
    if (b.st === 0) { for (const z of World.zones) if (Math.abs(b.p.x - z.x) < z.h && Math.abs(b.p.z - z.z) < z.h && b.p.y < 4) { b.z += dt; if (b.z > .35 || (b.air > .3 && b.z > .05)) { if (b.air > .3 && b.mine) track('fly', 1); b.st = 3; b.zn = z; b.z = 0; b.p0 = b.p.clone(); b.s0 = b.s.clone(); } } }
    else if (b.st === 3) { b.z += dt * 2.6; const t = Math.min(1, b.z); b.p.lerpVectors(b.p0, b.zn.mouth, t); b.p.y += Math.sin(t * Math.PI) * 2.4; b.q.multiply(q1.setFromAxisAngle(v1.set(.6, .8, 0), dt * 9)); const s = 1 - t * t * .72; b.s.copy(b.s0).multiplyScalar(s); putMat(b); if (t >= 1) sell(b); }
  }
  if (combo && (comboT -= dt) <= 0) { combo = 0; UI.combo(); }
}
function sell(b) {
  combo++; comboT = 2.4 + lv('till') * .25; const mx = 1.5 + lv('till') * .25, cm = Math.min(mx, 1 + (combo - 1) * (.015 + lv('till') * .004)); const e = price(b) * cm; b.zn.k = .7; FX.shred(b.zn.mouth); Snd.coin(combo); if (combo % 3 === 1) Snd.clank(2, .12);
  earn(e); G.sold += b.n; G.st.sold += b.n; G.st.mass += b.m; G.st.maxCombo = Math.max(G.st.maxCombo, combo); G.st.kinds[b.k] = (G.st.kinds[b.k] || 0) + b.n; track('sell:' + b.k, b.n); track('any', b.n); track('tonne', b.m / 1000); track('combo', combo, true); UI.float('+' + fmt(e), b.zn.mouth, combo); UI.combo(cm);
  if (b.mem !== undefined) { const id = Math.min(ship.idx, 4) * 4 + b.mem; if (!G.mem[id]) { G.mem[id] = 1; UI.memory(MEMS[id]); } }
  removeBody(b); if (G.tut === 3) UI.tut(4); progress();
}
function earn(e) { G.money += e; G.earned += e; G.xp += e / Math.pow(ship.d.mult, .55); while (G.xp >= rankXp(G.rank)) { G.rank++; const r = Math.round(120 * Math.pow(G.rank, 1.9)); G.money += r; Snd.fanfare(); UI.banner('Ylennys: ' + rankName(G.rank), `Bonus ${fmt(r)} · myyntihinnat +3 %`); } UI.dirty = true; }
function track(ev, n, abs) { for (const c of G.con) if (c.ev === ev && c.have < c.need) { c.have = abs ? Math.max(c.have, n) : c.have + n; UI.dirty = true; if (c.have >= c.need - 1e-6) { earn(c.pay); Snd.buy(); UI.toast(`Urakka valmis: ${c.text} · +${fmt(c.pay)}`); c.done = 1; } } }
function newContracts() { G.con = G.con.filter(c => !c.done); while (G.con.length < 3) { const have = new Set(G.con.map(c => c.ev)), cand = CON.filter(c => !have.has(c[0])), [ev, tx, base] = cand[Math.random() * cand.length | 0], f = rnd(.8, 1.6) * (1 + Math.min(4, G.rank * .13)), need = Math.max(1, Math.round(base * f)); G.con.push({ ev, need, have: 0, text: tx(need), pay: Math.round((90 + 60 * G.rank) * rnd(.8, 1.3) * ship.d.mult / 10) * 10 }); } UI.dirty = true; }
const pct = () => clamp(G.sold / ship.total, 0, 1);
function progress() {
  const p = pct(), M = [.05, .1, .25, .5, .75, .9]; while (G.miles < M.length && p >= M[G.miles]) { const b = Math.round(160 * (G.miles + 1) * (G.miles + 1) * ship.d.mult); earn(b); UI.banner(`Laivasta purettu ${Math.round(M[G.miles] * 100)} %`, 'Välitavoitebonus ' + fmt(b)); Snd.fanfare(); G.miles++; }
  if (p >= .999 && !G.fullDone) { G.fullDone = 1; G.st.full++; const b = Math.round(9000 * ship.d.mult); earn(b); UI.banner('Ei ruuviakaan jäljellä!', 'Täydellinen purku · +' + fmt(b)); Snd.fanfare(); } UI.dirty = true;
}
function checkAch() { for (const [id, n, d, f] of ACH) if (!G.ach[id] && f(G)) { G.ach[id] = 1; const b = 150 * Object.keys(G.ach).length; earn(b); UI.toast(`Saavutus: ${n} · +${fmt(b)}`); Snd.buy(); } }
function buy(k) { const u = UP[k], l = lv(k); if (l >= u.max) return; const c = cost(k); if (G.money < c) { Snd.deny(); return; } G.money -= c; G.up[k] = l + 1; Snd.buy(); if (u.cat === 0 && l === 0) setTool(k); if (k === 'gate') { World.gate2 = true; World.build(ship); syncHelpers(true); } syncHelpers(); if (G.tut === 4) UI.tut(5); UI.dirty = true; save(); }

// ---- ray casting ----------------------------------------------------------------------
const rO = new V3(), rD = new V3(), rP = new V3();
function boxHit(o, d, c, q, hs, max) { v3.copy(o).sub(c); v4.copy(d); if (q) { q2.copy(q).invert(); v3.applyQuaternion(q2); v4.applyQuaternion(q2); } let t0 = 0, t1 = max; for (const a of ['x', 'y', 'z']) { const h = Math.max(hs[a], .12), i = 1 / (v4[a] || 1e-9); let a0 = (-h - v3[a]) * i, a1 = (h - v3[a]) * i; if (a0 > a1) [a0, a1] = [a1, a0]; t0 = Math.max(t0, a0); t1 = Math.min(t1, a1); if (t0 > t1) return 1e9; } return t0; }
function cast(max, skipBodies) {
  cam.getWorldPosition(rO); cam.getWorldDirection(rD); let best = { d: max, type: null };
  if (rD.y < 0) { const t = -rO.y / rD.y; if (t < best.d) best = { d: t, type: 'ground' }; }
  if (!skipBodies) for (const b of BOD) if (b.st === 0) { const R = b.hs.length() + .1; v1.copy(b.p).sub(rO); const t = v1.dot(rD); if (t < -R || t - R > best.d || v1.lengthSq() - t * t > R * R) continue; const d = boxHit(rO, rD, b.p, b.q, b.hs, best.d); if (d < best.d) best = { d, type: 'body', b }; }
  for (const it of ship.items) if (it.alive) { const hs = KINDS[it.kind].hs, R = hs.length(); v1.copy(it.wp).sub(rO); const t = v1.dot(rD); if (t < -R || t - R > best.d || v1.lengthSq() - t * t > R * R) continue; q1.setFromAxisAngle(v2.set(0, 1, 0), it.r); const d = boxHit(rO, rD, it.wp, q1, hs, best.d); if (d < best.d) best = { d, type: 'item', it }; }
  const { W, L, H } = ship, st = .09; rP.copy(rO); toShip(rP); let i = Math.floor(rP.x / 3 + W / 2), j = Math.floor(rP.y / 3), k = Math.floor(rP.z / 3 + L / 2);
  for (let t = st; t < best.d; t += st) {
    v1.copy(rO).addScaledVector(rD, t); if (Math.abs(v1.x) > W * 1.5 + 1 || v1.y > BASE + H * 3 + 1.2 || Math.abs(v1.z) > L * 1.5 + 6) { rP.copy(v1); toShip(rP); i = Math.floor(rP.x / 3 + W / 2); j = Math.floor(rP.y / 3); k = Math.floor(rP.z / 3 + L / 2); continue; }
    rP.copy(v1); toShip(rP); const a = Math.floor(rP.x / 3 + W / 2), b = Math.floor(rP.y / 3), c = Math.floor(rP.z / 3 + L / 2); let id = -1; const ok = (q) => q >= 0 && ship.alive[q];
    if (a !== i) { const q = ship.x(Math.max(a, i), j, k); if (ok(q) && !gap(q, rP)) id = q; } if (id < 0 && b !== j) { const q = ship.f(a, Math.max(b, j), k); if (ok(q)) id = q; } if (id < 0 && c !== k) { const q = ship.z(a, b, Math.max(c, k)); if (ok(q) && !gap(q, rP)) id = q; }
    i = a; j = b; k = c; if (id >= 0) { best = { d: t, type: 'panel', id, sp: rP.clone() }; break; }
  }
  best.p = rO.clone().addScaledVector(rD, best.d); return best;
}
function gap(id, s) { const p = ship.P[id], ly = s.y - p.j * 3; if (p.kind === 'rail') return ly > 1.1; if (p.kind !== 'walldoor' && p.kind !== 'bulkdoor') return false; const u = p.t === 1 ? s.z - (p.k - ship.L / 2) * 3 : s.x - (p.i - ship.W / 2) * 3; return Math.abs(u - 1.5) < DOOR_W && ly < DOOR_H; }

// ---- player --------------------------------------------------------------------------------
function hurt(d) { if (pl.hurtT > 0 && d < 20) return; d *= 1 - lv('helmet') * .16; pl.hp -= d; pl.hurtT = .7; shake = Math.max(shake, .5); UI.hurt(d); Snd.thud(.6); if (pl.hp <= 0) { const fee = Math.round(Math.min(G.money * .05, 20000 * ship.d.mult)); G.money -= fee; G.st.hosp++; pl.hp = 100; dropHeld(false); respawn(); UI.banner('Työtapaturma', fee ? `Sairaalalasku ${fmt(fee)}. Kypärä olisi auttanut.` : 'Teippi ja takaisin töihin.'); } }
function respawn() { pl.p.copy(World.spawn); pl.v.set(0, 0, 0); pl.yaw = Math.PI / 2 - .32; pl.pitch = .16; pl.fall = 0; World.lift.to = World.lift.y = 0; }
function wallAt(id, lat, y, jy) { if (id < 0 || !ship.alive[id]) return false; const k = ship.P[id].kind; if (k === 'rail') return y < jy + 1; if (k === 'walldoor' || k === 'bulkdoor') return Math.abs(lat - 1.5) > DOOR_W - .12; return true; }
function stepPlayer(dt) {
  const sp = 5.2 + lv('boots') * .7, heavy = HELD.reduce((a, b) => a + b.m, 0), slow = 1 / (1 + heavy / (2600 + lv('hands') * 2200)), sy = Math.sin(pl.yaw), cy = Math.cos(pl.yaw), wx = (inp.mx * cy - inp.mz * sy) * sp * slow, wz = (-inp.mx * sy - inp.mz * cy) * sp * slow, ac = pl.ground ? 12 : 4;
  pl.v.x += (wx - pl.v.x) * Math.min(1, ac * dt); pl.v.z += (wz - pl.v.z) * Math.min(1, ac * dt); pl.v.y -= GRAV * dt;
  const jl = lv('jet'); let jet = false; if (inp.jump) { if (pl.ground && inp.jumpHit) { pl.v.y = 6.2 + lv('boots') * .28; pl.ground = false; inp.jumpHit = false; } else if (jl && pl.fuel > 0 && !pl.ground) { pl.v.y = Math.min(7.5, pl.v.y + (GRAV + 16) * dt); pl.fuel -= dt / (1.2 + jl * .9); jet = true; v1.copy(pl.p); v1.y += .5; FX.jet(v1); } } if (pl.ground) pl.fuel = Math.min(1, pl.fuel + dt * 1.2); Snd.set('jet', jet ? .3 : 0);
  const lift = World.lift, ly0 = lift.y; { const ty = lift.to ? BASE + lift.to * 3 + T / 2 - .1 : 0; lift.y += clamp(ty - lift.y, -7 * dt, 7 * dt); World.cage.position.y = lift.y; } const on = Math.abs(pl.p.x - lift.x) < lift.hw + .2 && Math.abs(pl.p.z - lift.z) < 1.5; if (on && Math.abs(pl.p.y - ly0 - .1) < .3 && pl.v.y <= 0) pl.p.y = lift.y + .1;
  for (let n = 0; n < 2; n++) {
    const h = dt / 2, oy = pl.p.y; pl.p.addScaledVector(pl.v, h); let g = 0, was = pl.ground; pl.ground = false; const { W, L, H } = ship;
    if (Math.abs(pl.p.x) < W * 1.5 + 1 && Math.abs(pl.p.z) < L * 1.5 + 6 && pl.p.y < BASE + H * 3 + 3) {
      const s = v1.copy(pl.p); toShip(s); const f = widthAt(s.y, s.z), r = Math.min(1.4, .36 / f); let i = Math.floor(s.x / 3 + W / 2), k = Math.floor(s.z / 3 + L / 2); let lx = s.x - (i - W / 2) * 3, lz = s.z - (k - L / 2) * 3;
      for (const yy of [s.y + .45, s.y + 1.55]) { const j = Math.floor(yy / 3), jy = j * 3; if (j < 0) continue; if (lx < r && wallAt(ship.x(i, j, k), lz, s.y, jy)) lx = r; if (lx > 3 - r && wallAt(ship.x(i + 1, j, k), lz, s.y, jy)) lx = 3 - r; if (lz < .36 && wallAt(ship.z(i, j, k), lx, s.y, jy)) lz = .36; if (lz > 2.64 && wallAt(ship.z(i, j, k + 1), lx, s.y, jy)) lz = 2.64; }
      s.x = lx + (i - W / 2) * 3; s.z = lz + (k - L / 2) * 3; const sy0 = s.y; const jf = Math.floor((s.y + .42) / 3), fl = jf >= 0 ? ship.f(i, jf, k) : -1; if (fl >= 0 && ship.alive[fl]) g = BASE + jf * 3 + T / 2;
      for (const j of [Math.floor(s.y / 3), Math.floor(s.y / 3) - 1]) { const st = ship.stair?.get(i + ',' + j + ',' + k); if (st && st.alive) { const hh = j * 3 + clamp(lz, 0, 3) + T / 2, d = hh - s.y; if (d > (was ? -.4 : -.05) && d < .85) { g = BASE + hh; if (was && pl.v.y <= 0) pl.p.y = Math.min(pl.p.y, g); } } }
      const jh = Math.floor((s.y + 1.75) / 3); if (pl.v.y > 0 && jh > Math.floor(s.y / 3)) { const c = ship.f(i, jh, k); if (c >= 0 && ship.alive[c]) { pl.v.y = 0; s.y = jh * 3 - 1.76; } }
      const y = pl.p.y + (s.y - sy0); toWorld(s); pl.p.x = s.x; pl.p.z = s.z; pl.p.y = y;
    }
    if (on && pl.p.y > lift.y - .35) g = Math.max(g, lift.y + .1);
    for (const c of World.col) if (pl.p.x > c[0] - .35 && pl.p.x < c[1] + .35 && pl.p.z > c[4] - .35 && pl.p.z < c[5] + .35 && pl.p.y < c[3]) { if (oy >= c[3] - .3) { g = Math.max(g, c[3]); continue; } const a = [pl.p.x - c[0] + .35, c[1] + .35 - pl.p.x, pl.p.z - c[4] + .35, c[5] + .35 - pl.p.z], m = Math.min(...a), q = a.indexOf(m); if (q === 0) pl.p.x -= m; else if (q === 1) pl.p.x += m; else if (q === 2) pl.p.z -= m; else pl.p.z += m; }
    if (pl.p.y <= g && pl.v.y <= 0) { if (pl.v.y < -16.5) hurt((-pl.v.y - 15) * 6); if (pl.v.y < -4) { Snd.thud(.2); pl.dip = Math.min(.25, -pl.v.y * .018); } pl.p.y = g; pl.v.y = 0; pl.ground = true; }
  }
  pl.p.z = clamp(pl.p.z, World.seaZ + .9, World.hl + 56); pl.p.x = clamp(pl.p.x, -World.hw - 45, World.X + 38); pl.p.y = Math.min(pl.p.y, World.gy + 14);
  const hs = Math.hypot(pl.v.x, pl.v.z); if (pl.ground && hs > .6) { const o = pl.bob; pl.bob += dt * hs * 1.5; if (Math.floor(o / Math.PI) !== Math.floor(pl.bob / Math.PI) && Snd.ctx && Snd.on) Snd.noise(.05, .06, 'lowpass', pl.p.y > .5 ? 1500 : 700); }
  pl.dip = (pl.dip || 0) * Math.exp(-dt * 8); pl.hurtT -= dt; if (pl.hurtT < -4) pl.hp = Math.min(100, pl.hp + dt * 9);
}
// ---- carrying -----------------------------------------------------------------------------------
function grab() {
  const cap = 1 + lv('hands'), h = aim; if (HELD.length && (HELD.length >= cap || !(h.type === 'body' || h.type === 'item') || h.d > 4.6)) return dropHeld(true);
  let b = null; if (h.d <= 4.6) { if (h.type === 'body') b = h.b; else if (h.type === 'item') { const K = KINDS[h.it.kind]; if (K.bolt && lv('hands') < 4) { UI.toast(`${K.name} on pultattu kiinni. Irrota ensin leikkurilla.`); Snd.deny(); return; } b = freeItem(h.it); } }
  if (!b || b.st !== 0) { if (HELD.length) dropHeld(true); return; } b.st = 1; b.sl = 0; b.mine = 1; HELD.push(b); Snd.pop(); if (G.tut <= 2) UI.tut(3);
}
function dropHeld(thr) { cam.getWorldDirection(v1); const f = thr ? 8 + lv('hands') * 1.6 : 0; for (const b of HELD) { b.st = 0; b.sl = 0; b.t = 0; b.v.copy(v1).multiplyScalar(f / Math.max(1, Math.pow(b.m / 700, .25))); if (thr) b.v.y += 2.4; b.w.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)); } if (HELD.length) Snd.thud(.2); HELD.length = 0; }
function stepHeld(dt) { HELD.forEach((b, i) => { const s = 1.5 + Math.min(1.4, b.hs.length() * .55); v1.set((i % 2 ? .5 : -.5) * Math.ceil(i / 2) * .7, -.75 - (b.hs.length() > 1.4 ? .25 : 0) + (i >> 1) * .22, -s - i * .08).applyMatrix4(cam.matrixWorld); if (v1.y < .3) v1.y = .3; b.p.lerp(v1, Math.min(1, dt * 14)); q1.setFromEuler(new THREE.Euler(KINDS[b.k].panel && !KINDS[b.k].floor ? -1.15 : 0, pl.yaw + i * .5, 0, 'YXZ')); b.q.slerp(q1, Math.min(1, dt * 8)); b.v.set(0, 0, 0); putMat(b); }); }

// ---- tools ----------------------------------------------------------------------------------------
let aim = { d: 0, type: null }, cutAcc = 0, cd = { punch: 0, bomb: 0, hole: 0, duck: 0 }, ammo = 0, kick = 0, suck = 0, blowT = 0, seg = null; const BOMBS = [], HOLES = [], DUCKS = [];
function setTool(k) { if (!lv(k)) return; tool = k; for (const c of view.children) c.visible = c.name === k; kick = .6; UI.tools(); }
function muzzle(o) { // device and world use different lenses: match the muzzle on screen, about a metre out
  o.copy(view.children.find(c => c.name === tool).userData.muzzle).applyMatrix4(view.matrixWorld).project(vcam); o.z = .5; return o.unproject(cam).sub(cam.position).normalize().multiplyScalar(1.05).add(cam.position); }
function cutWith(rate, dt, far) {
  if (aim.type === 'panel') { const p = ship.P[aim.id], hard = HARD[p.kind]; cutAcc += rate * dt / hard; seg = nearestSeam(aim.id, aim.sp); if (!seg) { if (!ship.isolated(aim.id)) return; dirty = true; solveT = 0; return; } let n = 0; while (cutAcc >= 1 && n++ < 14) { cutAcc -= 1; seg = nearestSeam(aim.id, aim.sp); if (!seg) { cutAcc = 0; break; } cutSeg(seg[0], seg[1]); } if (seg) { ship.edgePos(seg[0], seg[1] + .5, v2); toWorld(v2); v3.copy(v2).lerp(cam.position, .04); FX.sparks(v3, far ? 3 : 2, 4.5); return v2; } }
  else if (aim.type === 'item') { const it = aim.it, K = KINDS[it.kind]; it.prog += rate * dt / 9; FX.sparks(aim.p, 2, 4); if (it.kind === 'gas' && it.prog > .45) { freeItem(it); gasBoom(it.wp.clone()); } else if (it.prog >= Math.max(.25, K.bolt)) { freeItem(it, v5.set(0, 1.5, 0)); Snd.clank(2); if (!K.bolt) 0; } UI.prog(it.prog / Math.max(.25, K.bolt)); return aim.p; }
  else if (aim.type === 'body') { FX.sparks(aim.p, 1, 3); if (aim.b.k === 'gas') { aim.b.heat = (aim.b.heat || 0) + dt; if (aim.b.heat > .5) { const p = aim.b.p.clone(); removeBody(aim.b); G.sold++; explode(p, 3.2); } } return aim.p; }
}
function stepTools(dt) {
  for (const k in cd) cd[k] = Math.max(0, cd[k] - dt); if (lv('bomb')) { const mx = 2 + lv('bomb'); if (ammo < mx) ammo = Math.min(mx, ammo + dt / 5.5); }
  const range = tool === 'laser' ? 16 + lv('laser') * 5 : tool === 'duck' ? 90 : tool === 'hole' ? 40 : 5.2; aim = cast(Math.max(range, 5.2), false); const near = aim.d <= (tool === 'torch' ? 3.4 + lv('torch') * .08 : range); seg = null; UI.prog(0);
  const dev = view.children.find(c => c.name === tool), u = dev.userData; let tl = 0, ll = 0, vl = 0; beam.visible = false; suck += ((tool === 'vac' && (inp.fire || inp.alt) ? 1 : 0) - suck) * Math.min(1, dt * 6);
  if (tool === 'torch') { const f = u.flame; f.visible = inp.fire; if (inp.fire) { tl = .1; f.scale.setScalar(.9 + rnd(.3)); if (near && cutWith(stat.torch(lv('torch')), dt)) { tl = .26; if (G.tut === 1) UI.tut(2); torchL.position.copy(aim.p).lerp(cam.position, .15); torchL.intensity = 22 + rnd(16); } } }
  else if (tool === 'laser') { if (inp.fire) { ll = .14; muzzle(v4); const e = aim.p; beam.visible = true; beam.position.copy(v4).lerp(e, .5); beam.scale.set(1 + rnd(.5), v4.distanceTo(e), 1 + rnd(.5)); beam.quaternion.setFromUnitVectors(v5.set(0, 1, 0), v3.copy(e).sub(v4).normalize()); torchL.position.copy(e).lerp(cam.position, .06); torchL.intensity = 40; if (near) cutWith(stat.laser(lv('laser')), dt, true); FX.sparks(e, 1, 5); } }
  else if (tool === 'punch') { if (inp.fire && cd.punch <= 0) { cd.punch = .52; kick = 1; u.hit = .09; Snd.punch(); } if (u.hit > 0 && (u.hit -= dt) <= 0) punch(); u.ram.position.z = -.34 * Math.sin(clamp((cd.punch - .12) / .4, 0, 1) * Math.PI); }
  else if (tool === 'vac') { u.fan.rotation.z += dt * (2 + suck * 40); u.junk.rotation.z -= dt * suck * 14; u.junk.visible = tank.length > 0; u.junk.scale.setScalar(.5 + .5 * Math.min(1, tank.length / stat.vac(lv('vac')))); if (inp.fire) { vl = .5; vacuum(dt); } else if (inp.alt) { vl = .3; blow(dt); } }
  else if (tool === 'bomb') { u.led.visible = Math.floor(simT * 3) % 2 === 0; if (inp.fire && !inp.fireWas) { if (ammo >= 1 && aim.type && aim.d < 5.2) { ammo -= 1; const m = DEVICES.bomb(); m.children.forEach(c => { if (c.isGroup && !c.children.some(x => x.material === MAT.redled)) c.visible = false; }); m.position.copy(aim.p); m.lookAt(rO); m.rotateY(Math.PI); m.translateZ(.28); m.scale.setScalar(1.25); scene.add(m); BOMBS.push({ m, p: aim.p.clone(), at: aim }); kick = .8; Snd.clank(.5, .2); } else Snd.deny(); } if (inp.alt && !inp.altWas) detonate(); }
  else if (tool === 'hole') { u.core.rotation.y += dt * 4; u.core.rotation.x += dt * 2.6; if (inp.fire && !inp.fireWas) { if (cd.hole <= 0) { cd.hole = 26; kick = 1.4; muzzle(v4); openHole(v4, rD.clone().multiplyScalar(18)); Snd.punch(); } else Snd.deny(); } }
  else if (tool === 'duck') { u.mini.rotation.y = Math.sin(simT * 3) * .2; if (inp.fire && !inp.fireWas) { if (cd.duck <= 0 && aim.type) { cd.duck = 45; dropDuck(aim.p); } else Snd.deny(); } }
  if (!tl && !ll) torchL.intensity *= Math.exp(-dt * 20); Snd.set('torch', tl); Snd.set('laser', ll); Snd.set('vac', vl); inp.fireWas = inp.fire; inp.altWas = inp.alt;
}
function punch() {
  const l = lv('punch'); shake = Math.max(shake, .25); if (aim.d > 4.2 || !aim.type) return; const p = aim.p.clone(), dir = rD.clone(); FX.sparks(p, 14, 7); FX.dust(p, 3); Snd.clank(4, .4); const shove = 9 + l * 1.1;
  if (aim.type === 'panel') { const ids = [aim.id]; if (l >= 4) { const R = 1.5 + l * .35; for (const q of ship.P) if (ship.alive[q.id] && q.id !== aim.id && q.t === ship.P[aim.id].t) { v1.set((q.i + (q.t === 1 ? 0 : .5) - ship.W / 2) * 3, (q.j + (q.t ? .5 : 0)) * 3, (q.k + (q.t === 2 ? 0 : .5) - ship.L / 2) * 3); if (v1.distanceTo(aim.sp) < R) ids.push(q.id); } } ids.forEach((id, i) => { let n = Math.ceil(stat.punch(l) / HARD[ship.P[id].kind] * (i ? .5 : 1)); while (n-- > 0) { const s = nearestSeam(id, aim.sp); if (!s) break; cutSeg(s[0], s[1], n % 2 ? .5 : 0); } if (!nearestSeam(id, aim.sp)) dirty = true; }); if (dirty) { blasts.push({ p: p.clone().addScaledVector(dir, -1.6), r: 2.6, f: shove }); settle(); } }
  else if (aim.type === 'item') { const K = KINDS[aim.it.kind]; aim.it.prog += .5 + l * .3; if (aim.it.kind === 'gas') { freeItem(aim.it); gasBoom(aim.it.wp.clone()); return; } if (aim.it.prog >= K.bolt) { const b = freeItem(aim.it, dir.clone().multiplyScalar(shove).setY(3)); if (b) b.mine = 1; } }
  for (const b of BOD) if (b.st === 0 && b.p.distanceTo(p) < 2.2) { b.sl = 0; b.mine = 1; b.t = 0; b.v.addScaledVector(dir, shove * 1.5 / Math.max(1, Math.pow(b.m / 500, .3))); b.v.y += 4; b.w.set(rnd(-7, 7), rnd(-7, 7), rnd(-7, 7)); }
}
function vacuum(dt) {
  const cap = stat.vac(lv('vac')), R = 6 + lv('vac') * .8, pw = 26 + lv('vac') * 7; muzzle(v4); if (Math.random() < .7) FX.suck(v4, rD); if (tank.length >= cap) { UI.toast('Säiliö täynnä. Vie romu myyntialueelle ja puhalla.'); return; }
  for (const it of ship.items) if (it.alive && !KINDS[it.kind].bolt && it.kind !== 'gas') { v1.copy(it.wp).sub(v4); const d = v1.length(); if (d < R * .7 && v1.dot(rD) / d > .86) { freeItem(it); break; } }
  for (let i = BOD.length - 1; i >= 0; i--) { const b = BOD[i]; if (b.st !== 0) continue; v1.copy(v4).sub(b.p); const d = v1.length(); if (d > R || -v1.dot(rD) / d < .72 && d > 1.4) continue; b.sl = 0; b.mine = 1; v1.divideScalar(d); b.v.addScaledVector(v1, pw * dt); b.v.y += GRAV * dt * .9; b.v.multiplyScalar(1 - dt * 2.4); b.w.set(v1.z * 5, 3, -v1.x * 5); if (d < 1.5 + b.hs.length() * .35 && tank.length < cap) { tank.push({ k: b.k, val: b.val, n: b.n, m: b.m, s: b.s.clone(), liv: b.liv, mem: b.mem }); removeBody(b); Snd.pop(); kick = Math.max(kick, .35); if (G.tut <= 2) UI.tut(3); } }
}
function blow(dt) {
  blowT -= dt; muzzle(v4); if (tank.length) { if (blowT <= 0) { blowT = Math.max(.03, .13 - lv('vac') * .012); const o = tank.pop(), b = spawn(o.k, v1.copy(v4).addScaledVector(rD, .8), q1.setFromEuler(new THREE.Euler(rnd(6), rnd(6), 0)), o.s, { ...o, v: v2.copy(rD).multiplyScalar(13 + lv('vac')).add(v3.set(rnd(-1, 1), rnd(.5, 2), rnd(-1, 1))), w: v5.set(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)) }); b.mine = 1; kick = Math.max(kick, .5); Snd.pop(); } }
  else for (const b of BOD) if (b.st === 0) { v1.copy(b.p).sub(v4); const d = v1.length(); if (d < 7 && v1.dot(rD) / d > .75) { b.sl = 0; b.mine = 1; b.v.addScaledVector(v1.divideScalar(d), 34 * dt); b.v.y += 6 * dt; } }
}
function detonate() { if (!BOMBS.length) return Snd.deny(); BOMBS.splice(0).forEach((b, i) => setTimeout(() => { scene.remove(b.m); explode(b.p, 3.4 + lv('bomb') * .45, 9); }, i * 130)); }
function openHole(p, v) { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(.5, 24, 16), MAT.void)); for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.8 + i * .28, .03, 6, 40), i % 2 ? MAT.cyan : MAT.purple); t.rotation.set(rnd(3), rnd(3), 0); g.add(t); } g.scale.setScalar(.2); g.position.copy(p); scene.add(g); G.st.hole++; HOLES.push({ g, v, t: 0, open: 0, val: 0, n: 0, m: 0 }); }
function stepHoles(dt) {
  for (let i = HOLES.length - 1; i >= 0; i--) {
    const h = HOLES[i]; h.t += dt; h.g.rotation.y += dt * 5; h.g.rotation.x += dt * 2;
    if (!h.open) { h.v.y -= 6 * dt; h.g.position.addScaledVector(h.v, dt); const s = toShip(v1.copy(h.g.position)), id = ship.f(Math.floor(s.x / 3 + ship.W / 2), Math.round(s.y / 3), Math.floor(s.z / 3 + ship.L / 2)); if (h.g.position.y < 2 || h.t > 1.6 || (id >= 0 && ship.alive[id] && Math.abs(s.y - Math.round(s.y / 3) * 3) < .7)) { h.open = 1; h.t = 0; h.g.position.y += 1.6; Snd.boom(.5); } continue; }
    const R = 9 + lv('hole') * 2, P = h.g.position, e = Math.min(1, h.t * 2) * (h.t > 4.4 ? Math.max(.01, (5 - h.t) / .6) : 1); h.g.scale.setScalar(e * (1.2 + .1 * Math.sin(h.t * 20))); shake = Math.max(shake, .15); if (Math.random() < .8) FX.orbit(P, R);
    for (const it of ship.items) if (it.alive && !KINDS[it.kind].bolt && it.wp.distanceTo(P) < R * .8 && Math.random() < dt * 4) freeItem(it);
    for (let n = BOD.length - 1; n >= 0; n--) { const b = BOD[n]; if (b.st !== 0) continue; v1.copy(P).sub(b.p); const d = v1.length(); if (d > R) continue; b.sl = 0; v1.divideScalar(d); b.p.addScaledVector(v1, dt * 5); b.v.addScaledVector(v1, 60 * dt); b.v.addScaledVector(v2.set(-v1.z, .15, v1.x), 24 * dt); b.v.multiplyScalar(1 - dt * 2); if (d < 1.5) { h.val += b.val; h.n += b.n; h.m += b.m; if (b.mem !== undefined) h.mem = b.mem; removeBody(b); Snd.pop(); } }
    if (h.t > 5) { scene.remove(h.g); HOLES.splice(i, 1); FX.fire(P, 2); Snd.boom(.6); let k = Math.min(8, Math.ceil(h.n / 8)); const z = World.zones[0]; for (let q = 0; q < k; q++) spawn('bale', v1.set(z.x + rnd(-3, 3), 9 + q * 1.6, z.z + rnd(-3, 3)), null, v2.set(1.2, 1.2, 1.2), { val: h.val * (1.2 + lv('hole') * .1) / k, n: h.n / k, m: h.m / k, mem: q ? undefined : h.mem }); if (h.n) UI.toast(`Aukko nielaisi ${Math.round(h.n)} kappaletta.`); }
  }
}
function dropDuck(p) { const m = DEVICES.duckBody(), r = (5 + lv('duck') * .9) * .62; m.scale.setScalar(r); m.position.set(p.x, p.y + 95, p.z); m.rotation.y = rnd(6); m.traverse(o => { o.castShadow = true; }); scene.add(m); DUCKS.push({ m, p: p.clone(), r: r / .62, v: 0, t: 0, hit: 0 }); G.st.duck++; Snd.quack(); UI.toast('Ankka irrotettu kiertoradalta. Väistä.'); }
function stepDucks(dt) {
  for (let i = DUCKS.length - 1; i >= 0; i--) { const d = DUCKS[i], m = d.m; d.t += dt; d.v -= 24 * dt; m.position.y += d.v * dt; m.rotation.z = Math.sin(d.t * 3) * .12; const fl = d.p.y + d.r * .5;
    if (m.position.y < fl && d.v < 0) { m.position.y = fl; d.hit++; Snd.quack(); shake = 1.6; m.scale.y = d.r * .62 * .6; if (d.hit === 1) { for (let k = 0; k < 2 + lv('duck'); k++) { const y = d.p.y - k * 3; if (y < .3 && k) break; explode(v4.set(d.p.x, Math.max(.4, y), d.p.z).clone(), d.r, 8); } FX.dust(d.p, 40, d.r); } d.v = 16 / d.hit; }
    m.scale.y += (d.r * .62 - m.scale.y) * Math.min(1, dt * 9); if (d.hit > 2) { m.scale.multiplyScalar(1 - dt * 3); if (d.t > 9 || m.scale.x < .3) { scene.remove(m); DUCKS.splice(i, 1); FX.dust(m.position, 8); } } }
}
// ---- yard helpers --------------------------------------------------------------------------------------
const BOTS = [], DRONES = [], CR = { s: 0, t: 0, load: [], tx: 0, tz: 0, ty: 0 };
function syncHelpers(reset) {
  if (reset) { for (const b of BOTS) { b.load.forEach(x => { x.st = 0; }); scene.remove(b.m); } for (const d of DRONES) scene.remove(d.m); BOTS.length = DRONES.length = 0; CR.load.forEach(x => { x.st = 0; }); CR.load = []; CR.s = 0; World.setHook(6); }
  while (BOTS.length < lv('bot')) { const m = DEVICES.bot(); m.traverse(o => { o.castShadow = true; }); scene.add(m); m.position.set(World.X - 7 + BOTS.length * 1.6, 0, -9); BOTS.push({ m, load: [], tgt: null, w: 0 }); }
  while (DRONES.length < lv('drone')) { const m = DEVICES.drone(); m.scale.setScalar(1.5); m.traverse(o => { o.castShadow = true; }); scene.add(m); m.position.set(World.X, 6, DRONES.length * 2 - 8); DRONES.push({ m, id: -1, acc: 0, ph: rnd(9) }); }
}
const sky = (b) => { if (b.p.y < BASE + 1 && Math.abs(b.p.x) > ship.W * 1.5) return true; v1.copy(b.p); toShip(v1); const i = Math.floor(v1.x / 3 + ship.W / 2), k = Math.floor(v1.z / 3 + ship.L / 2); for (let j = Math.max(0, Math.floor(v1.y / 3) + 1); j <= ship.H; j++) { const f = ship.f(i, j, k); if (f >= 0 && ship.alive[f]) return false; } return true; };
function stepHelpers(dt) {
  for (const b of BOTS) {
    const p = b.m.position, cap = 4 + lv('bot'); b.load = b.load.filter(x => x.st === 4); if (b.tgt && b.tgt.st !== 0) b.tgt = null;
    if (!b.tgt && b.load.length < cap && (b.w -= dt) <= 0) { b.w = .4; let bd = b.load.length ? 100 : 1e9; for (const x of BOD) if (x.st === 0 && x.p.y < 1.9 && !x.bot && x.t > 1) { const d = x.p.distanceToSquared(p); if (d < bd) { bd = d; b.tgt = x; } } if (b.tgt) b.tgt.bot = 1; }
    const z = World.zones.reduce((a, c) => Math.abs(c.x - p.x) < Math.abs(a.x - p.x) ? c : a), go = b.tgt ? b.tgt.p : b.load.length ? v2.set(z.x, 0, z.z) : null; if (go) { const dx = go.x - p.x, dz = go.z - p.z, d = Math.hypot(dx, dz), ta = Math.atan2(-dx, -dz); let da = ta - b.m.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); b.m.rotation.y += clamp(da, -4 * dt, 4 * dt); const s = 4.6 * dt * (Math.abs(da) < 1 ? 1 : .2); if (d > .1) { p.x += dx / d * Math.min(d, s); p.z += dz / d * Math.min(d, s); } if (d < 1.7) { if (b.tgt) { b.tgt.st = 4; b.tgt.bot = 0; b.load.push(b.tgt); b.tgt = null; Snd.pop(); } else { for (const x of b.load) { x.st = 0; x.sl = 0; x.v.set(rnd(-2, 2), 3, rnd(-2, 2)); } b.load = []; } } }
    b.load.forEach((x, i) => { v1.set(0, 1.35 + i * .28, .1).applyAxisAngle(v3.set(0, 1, 0), b.m.rotation.y).add(p); x.p.lerp(v1, Math.min(1, dt * 10)); q1.setFromEuler(new THREE.Euler(KINDS[x.k].panel && !KINDS[x.k].floor ? Math.PI / 2 : 0, b.m.rotation.y + i, 0, 'YXZ')); x.q.slerp(q1, .2); putMat(x); });
  }
  for (const d of DRONES) {
    d.m.userData.rot.children.forEach(c => { c.rotation.y += dt * 40; }); const p = d.m.position;
    if (d.id < 0 || !ship.alive[d.id]) { d.w = (d.w || 0) - dt; if (d.w <= 0) { d.w = 1; let bj = -1, c = []; for (const q of ship.P) if (ship.alive[q.id]) { const j = q.j * 2 + (q.t ? 1 : 0); if (j > bj) { bj = j; c = []; } if (j === bj) c.push(q.id); } d.id = c.length ? c[Math.random() * c.length | 0] : -1; } }
    if (d.id >= 0) { const q = ship.P[d.id]; v2.set((q.i + .5 - ship.W / 2) * 3, q.j * 3 + 2.6, (q.k + .5 - ship.L / 2) * 3); toWorld(v2); v2.y += Math.sin(simT * 2 + d.ph) * .3; const dist = p.distanceTo(v2); p.addScaledVector(v3.copy(v2).sub(p).normalize(), Math.min(dist, 7 * dt)); if (dist < .8) { d.acc += dt * (1.3 + lv('drone') * .3); v4.set((q.i + .5 - ship.W / 2) * 3, q.j * 3, (q.k + .5 - ship.L / 2) * 3); const sp = v4.clone(); while (d.acc >= 1) { d.acc--; const s = nearestSeam(d.id, sp); if (!s) { dirty = true; d.id = -1; break; } cutSeg(s[0], s[1]); ship.edgePos(s[0], s[1] + .5, v5); toWorld(v5); d.m.lookAt(v3.copy(p).multiplyScalar(2).sub(v5).setY(p.y)); FX.sparks(v5, 3, 3); } } }
  }
  if (lv('crane')) {
    const l = lv('crane'), g = World.gantry.position, t = World.trolley.position, sp = 5 + l * 1.2; const goTo = (x, z, y) => { const a = x - t.x, b = z - g.z; t.x += clamp(a, -sp * dt, sp * dt); g.z += clamp(b, -sp * dt, sp * dt); const len = World.gy - 1 - y, near = Math.abs(a) + Math.abs(b) < .6; const c = (near ? len : 6) - World.hook; World.setHook(World.hook + clamp(c, -sp * 2 * dt, sp * 2 * dt)); return near && Math.abs(len - World.hook) < .3; };
    v5.set(t.x, World.gy - 1 - World.hook, g.z); CR.load = CR.load.filter(x => x.st === 5); CR.load.forEach((x, i) => { v1.copy(v5); v1.y -= .55 + i * .2; v1.x += (i % 3 - 1) * .5; x.p.lerp(v1, Math.min(1, dt * 12)); putMat(x); });
    if (CR.s === 0) { CR.t -= dt; if (CR.t <= 0) { CR.t = 1; let b = null, bs = 0; for (const x of BOD) if (x.st === 0 && x.sl > 10 && !x.bot && Math.abs(x.p.x - World.zones[0].x) > 6.5) { const s = x.val * rnd(.5, 1); if (s > bs && sky(x)) { bs = s; b = x; } } if (b) { CR.s = 1; CR.b = b; } } else goTo(t.x, g.z, World.gy - 7); }
    else if (CR.s === 1) { const b = CR.b; if (b.st !== 0) CR.s = 0; else if (goTo(b.p.x, b.p.z, b.p.y + .8)) { const near = BOD.filter(x => x.st === 0 && x.p.distanceTo(b.p) < 4.5).slice(0, 2 + l * 2); for (const x of near) { x.st = 5; CR.load.push(x); } CR.s = 2; Snd.clank(5, .2); } }
    else if (CR.s === 2) { const z = World.zones[0]; if (goTo(z.x, z.z, 5)) { for (const x of CR.load) { x.st = 0; x.sl = 0; x.v.set(rnd(-2, 2), 0, rnd(-2, 2)); } CR.load = []; CR.s = 0; CR.t = .3; } }
  }
}
// ---- particles ---------------------------------------------------------------------------------------------
class PSys { constructor(n, add) { this.n = n; this.i = 0; const g = this.g = new THREE.BufferGeometry(); this.P = new Float32Array(n * 3); this.C = new Float32Array(n * 4); this.S = new Float32Array(n); this.V = new Float32Array(n * 3); this.L = new Float32Array(n); this.M = new Float32Array(n); this.gr = new Float32Array(n); this.gw = new Float32Array(n); this.A = new Float32Array(n); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.C, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.S, 1)); this.u = { h: { value: 800 } }; const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: 'attribute vec4 col;attribute float size;uniform float h;varying vec4 c;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=size*h/max(.3,-p.z);}', fragmentShader: add ? 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c.rgb*(1.-smoothstep(.2,1.,d))*c.a,1.);}' : 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c.rgb,c.a*(1.-smoothstep(.1,1.,d)));}' }); this.m = new THREE.Points(g, m); this.m.frustumCulled = false; scene.add(this.m); }
  add(p, vx, vy, vz, r, g, b, a, size, life, grav, grow = 0) { const i = this.i = (this.i + 1) % this.n; this.P.set([p.x, p.y, p.z], i * 3); this.V.set([vx, vy, vz], i * 3); this.C.set([r, g, b, a], i * 4); this.A[i] = a; this.S[i] = size; this.L[i] = this.M[i] = life; this.gr[i] = grav; this.gw[i] = grow; }
  step(dt) { for (let i = 0; i < this.n; i++) { if (this.L[i] <= 0) continue; const k = i * 3; this.L[i] -= dt; if (this.L[i] <= 0) { this.S[i] = 0; continue; } this.V[k + 1] -= this.gr[i] * dt; this.P[k] += this.V[k] * dt; this.P[k + 1] += this.V[k + 1] * dt; this.P[k + 2] += this.V[k + 2] * dt; if (this.P[k + 1] < .03 && this.gr[i] > 0) { this.P[k + 1] = .03; this.V[k + 1] *= -.4; } this.S[i] += this.gw[i] * dt; this.C[i * 4 + 3] = this.A[i] * this.L[i] / this.M[i]; } for (const a of ['position', 'col', 'size']) this.g.attributes[a].needsUpdate = true; } }
const FX = {
  init() { this.a = new PSys(900, true); this.s = new PSys(420, false); }, step(dt) { this.a.step(dt); this.s.step(dt); },
  sparks(p, n, v) { for (let i = 0; i < n; i++) { const q = rnd(); this.a.add(p, rnd(-v, v), rnd(-v * .3, v), rnd(-v, v), 3, 1.4 + q, .4 + q * .8, 1, rnd(.025, .07), rnd(.25, .8), 14); } if (Math.random() < .25) this.s.add(p, rnd(-.3, .3), rnd(.5, 1.1), rnd(-.3, .3), .5, .5, .52, .22, .25, 1.4, 0, .6); },
  dust(p, n, r = 1) { for (let i = 0; i < n; i++) { v5.set(p.x + rnd(-r, r), p.y + rnd(-.3, .6), p.z + rnd(-r, r)); this.s.add(v5, rnd(-1.4, 1.4) * r * .6, rnd(.1, 1.2), rnd(-1.4, 1.4) * r * .6, .62, .55, .48, .34, rnd(.6, 1.6), rnd(1, 2.6), 0, rnd(.6, 1.6)); } },
  fire(p, r) { for (let i = 0; i < 46; i++) this.a.add(p, rnd(-1, 1) * r * 2.4, rnd(-.3, 1.4) * r * 2, rnd(-1, 1) * r * 2.4, 3, rnd(.7, 1.6), .3, .8, rnd(.3, 1.3), rnd(.25, .7), 2); this.sparks(p, 40, 11); this.dust(p, 16, r * .7); for (let i = 0; i < 9; i++) this.s.add(p, rnd(-2, 2), rnd(1, 4), rnd(-2, 2), .12, .11, .11, .6, 1.4, rnd(1.2, 2.6), 0, 1.6); },
  shred(p) { this.sparks(p, 7, 5); this.dust(p, 1); }, jet(p) { this.a.add(p, rnd(-.5, .5), -7, rnd(-.5, .5), 2.6, 1.2, .4, .8, .22, .25, 0); if (Math.random() < .4) this.s.add(p, rnd(-.6, .6), -2, rnd(-.6, .6), .7, .7, .7, .3, .3, 1, 0, .8); },
  suck(p, d) { v5.copy(p).addScaledVector(d, rnd(2, 4)); v5.x += rnd(-1, 1); v5.y += rnd(-1, 1); v5.z += rnd(-1, 1); this.s.add(v5, (p.x - v5.x) * 3, (p.y - v5.y) * 3, (p.z - v5.z) * 3, .8, .85, .85, .3, .1, .33, 0); },
  orbit(p, R) { const a = rnd(6.28), r = rnd(2, R * .7); v5.set(p.x + Math.cos(a) * r, p.y + rnd(-1, 1), p.z + Math.sin(a) * r); this.a.add(v5, (p.x - v5.x) * 1.4 - Math.sin(a) * 6, (p.y - v5.y), (p.z - v5.z) * 1.4 + Math.cos(a) * 6, .9, .35, 2, .9, .18, .7, 0); },
};
// ---- persistence ----------------------------------------------------------------------------------------------
const pack = (a) => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }, bits = (f, n) => { const a = new Uint8Array(Math.ceil(n / 8)); for (let i = 0; i < n; i++) if (f(i)) a[i >> 3] |= 1 << (i & 7); return pack(a); }, unpack = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function save() { if (!ship || !playing) return; try { let v = 0, n = 0; for (const b of BOD) { v += price(b); n += b.n; } for (const b of tank) { v += price(b); n += b.n; } localStorage.setItem(SAVE, JSON.stringify({ G, v, n, tool, P: bits(i => ship.alive[i], ship.n), I: bits(i => ship.items[i].alive, ship.items.length), M: pack(ship.mask) })); } catch { /* storage unavailable: play without saving */ } }
function readSave() { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } }
function loadShip(idx, sv) {
  for (const b of BOD.slice()) removeBody(b); HELD.length = 0; tank = []; CHUNKS.length = 0; for (const b of BOMBS.splice(0)) scene.remove(b.m); for (const h of HOLES.splice(0)) scene.remove(h.g); for (const d of DUCKS.splice(0)) scene.remove(d.m); lastBale = null;
  const d = shipDef(idx); uD.value.set(d.L * 3, d.h1 * 3, 5, 0); ship = new Ship(idx); if (uLiv.value) uLiv.value.dispose(); uLiv.value = drawLivery(ship.d); ship.stair = new Map(); for (const it of ship.items) if (it.cell) ship.stair.set(it.cell.join(), it);
  if (sv) { const P = unpack(sv.P), I = unpack(sv.I), M = unpack(sv.M); if (M.length === ship.mask.length) { ship.mask.set(M); ship.live = 0; for (let i = 0; i < ship.n; i++) { ship.alive[i] = P[i >> 3] >> (i & 7) & 1; ship.live += ship.alive[i]; } for (const it of ship.items) it.alive = !!(I[it.id >> 3] >> (it.id & 7) & 1); ship.liveItems = ship.items.filter(i => i.alive).length; } }
  World.gate2 = !!lv('gate'); World.build(ship); buildMeshes(); Marks.reset(); if (sv) for (let e = 0; e < ship.nE; e++) if (ship.mask[e] && [0, 1, 2, 3].some(m => { const o = ship.ep[e * 4 + m]; return o >= 0 && ship.alive[o]; })) for (let s = 0; s < SEG; s++) if (ship.mask[e] >> s & 1) Marks.add(e, s, .01);
  syncHelpers(true); respawn(); dirty = true; scanOn = false; World.dirtyShadow = true; UI.dirty = true;
}
function nextShip() { G.ship++; G.shipsDone++; G.sold = 0; G.miles = 0; G.fullDone = 0; const b = Math.round(3500 * ship.d.mult); earn(b); loadShip(G.ship); G.con = []; newContracts(); save(); }

// ---- frame ----------------------------------------------------------------------------------------------------------
let beam, torchL, lamp, seamL, acc = 0, shT = 0, saveT = 0, achT = 0, last = 0, fpsA = 0, fpsN = 0, dpr = 1, titleA = 0;
function init3d() {
  renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(70, 1, .08, 1400); cam.rotation.order = 'YXZ'; scene.add(cam); makeTextures(); makeMats(); buildKinds(); World.init(scene); const env = World.env(renderer); scene.environment = env; for (const k in KINDS) { const K = KINDS[k]; if (K.panel === false) { K.mS.envMapIntensity = .7; } }
  vs = new THREE.Scene(); vs.environment = env; vcam = new THREE.PerspectiveCamera(52, 1, .01, 10); const a = new THREE.DirectionalLight('#ffe2b8', 2.6), b = new THREE.DirectionalLight('#86b8e8', 1.3); a.position.set(-2, 3, 1.5); b.position.set(3, 0, 1); const c = new THREE.DirectionalLight('#fff4e2', 1.5); c.position.set(-.3, .7, 3); vs.add(a, b, c); view = new THREE.Group(); vs.add(view); for (const k of TOOLS) { const g = DEVICES[k](); g.name = k; g.visible = k === 'torch'; view.add(g); }
  FX.init(); Marks.init(); lamp = new THREE.SpotLight('#fff1d6', 11, 26, .62, .7, 1.5); cam.add(lamp, lamp.target); lamp.position.set(0, .15, 0); lamp.target.position.set(0, -.1, -5); torchL = new THREE.PointLight('#ffa552', 0, 11, 1.8); scene.add(torchL);
  beam = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 1, 8), new THREE.MeshBasicMaterial({ color: '#7df3ff', transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); beam.visible = false; scene.add(beam);
  seamL = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(20 * 6), 3)), new THREE.LineBasicMaterial({ color: '#ffd23a', toneMapped: false, depthTest: false, transparent: true, opacity: .75 })); seamL.frustumCulled = false; scene.add(seamL); return env;
}
function resize() { VIEW.fit(); const w = VIEW.w, h = VIEW.h; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = vcam.aspect = w / h; cam.fov = w < h ? 80 : 66; vcam.fov = w < h ? 58 : 46; cam.updateProjectionMatrix(); vcam.updateProjectionMatrix(); FX.a.u.h.value = FX.s.u.h.value = h * dpr / 2 / Math.tan(cam.fov * Math.PI / 360) * 1; }
function showSeams() { let n = 0; if (aim.type === 'panel' && aim.d < (tool === 'laser' ? 60 : 4.8) && (tool === 'torch' || tool === 'laser' || tool === 'punch')) { const a = seamL.geometry.attributes.position; for (const e of ship.P[aim.id].e) if (ship.mask[e] !== FULL && ship.jointed(aim.id, e)) for (let s = 0; s < SEG; s++) if (!(ship.mask[e] >> s & 1)) { ship.edgePos(e, s + .08, v1); toWorld(v1); ship.edgePos(e, s + .92, v2); toWorld(v2); a.setXYZ(n++, v1.x, v1.y, v1.z); a.setXYZ(n++, v2.x, v2.y, v2.z); } a.needsUpdate = true; } seamL.geometry.setDrawRange(0, n); seamL.visible = n > 0; }
function step(dt) {
  simT += dt; G.st.time += dt; stepPlayer(dt); placeCam(dt); stepTools(dt); stepHeld(dt); stepBodies(dt); stepChunks(dt); stepHoles(dt); stepDucks(dt); stepHelpers(dt); stepZones(dt); solveT -= dt; if (dirty && solveT <= 0) { solveT = .22; settle(); }
}
const POSE = { punch: [.09, .0, -.34, -.26, .36], vac: [.03, -.03, -.26, -.2, .1], laser: [.04, .02, -.2, -.2, .2], hole: [.02, .02, -.14, -.2, .1] }; // x, y, z, pitch, yaw per device
function placeCam(dt) { shake *= Math.exp(-dt * 4.5); const s = shake * .09, b = Math.abs(Math.sin(pl.bob)) * .045; cam.position.set(pl.p.x + rnd(-s, s), pl.p.y + 1.66 - (pl.dip || 0) + b + rnd(-s, s), pl.p.z + rnd(-s, s)); cam.rotation.set(pl.pitch + rnd(-s, s) * .2, pl.yaw, rnd(-s, s) * .3); cam.updateMatrixWorld(true);
  kick *= Math.exp(-dt * 9); const port = VIEW.w < VIEW.h, use = inp.fire && (tool === 'torch' || tool === 'laser' || tool === 'vac') ? 1 : 0, j = use * .0025; view.position.set((port ? .1 : .26) + Math.sin(pl.bob) * .008 + rnd(-j, j), (port ? -.17 : -.22) - Math.abs(Math.cos(pl.bob)) * .008 - (HELD.length ? .22 : 0) + rnd(-j, j), (port ? -.78 : -.52) + kick * .09); const tp = POSE[tool] || [0, 0, 0, 0, 0]; view.position.x += tp[0]; view.position.y += tp[1]; view.position.z += tp[2]; view.rotation.set(kick * .12 - .02 + tp[3], (port ? .24 : .17) + tp[4], 0); view.scale.setScalar(port ? .72 : .85); view.updateMatrixWorld(true); }
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(.1, (now - last) / 1000); last = now; if (!ship || document.hidden) return;
  if (playing && !UI.open) { acc = Math.min(acc + dt, .07); while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; } showSeams(); }
  else { if (!playing) { titleA += dt * .06; const r = ship.L * 1.5 + 14, port = VIEW.w < VIEW.h; cam.position.set(Math.cos(titleA + .5) * r * (port ? 1.25 : .95), 9 + Math.sin(titleA) * 3, Math.sin(titleA + .5) * r * (port ? 1.25 : .95) + 6); if (cam.position.z < World.seaZ + 4) cam.position.y = Math.max(cam.position.y, 7); cam.lookAt(0, port ? 13 : 9, 4); } stepZones(0); for (const k of ['torch', 'laser', 'vac', 'jet']) Snd.set(k, 0); }
  World.sky.position.copy(cam.position); World.sky.material.uniforms.t.value = World.seaU.t.value = now / 1000; Marks.step(dt); FX.step(dt); const L = World.light, tx = playing ? pl.p.x * .8 : 0, tz = playing ? pl.p.z : 0, R = playing ? 42 : 60; if (L.shadow.camera.right !== R) { const c = L.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 260; c.updateProjectionMatrix(); }
  if ((shT -= dt) <= 0 || World.dirtyShadow) { shT = .05; World.dirtyShadow = false; const g = R * 2 / 2048 * 16; L.target.position.set(Math.round(tx / g) * g, 8, Math.round(tz / g) * g); L.position.copy(L.target.position).addScaledVector(World.sun, 120); renderer.shadowMap.needsUpdate = true; }
  lamp.visible = playing; renderer.clear(); renderer.render(scene, cam); if (playing && !UI.photo) { renderer.clearDepth(); const s = renderer.shadowMap.enabled; renderer.render(vs, vcam); }
  if (playing) { UI.frame(dt); if ((saveT += dt) > 12) { saveT = 0; save(); } if ((achT += dt) > 1) { achT = 0; checkAch(); } }
  fpsA += dt; if (++fpsN === 90) { const f = fpsN / fpsA; fpsN = fpsA = 0; if (f < 33 && dpr > .8) { dpr = Math.max(.8, dpr * .85); resize(); } else if (f > 57 && dpr < Math.min(devicePixelRatio, 2) * .95) { dpr = Math.min(Math.min(devicePixelRatio, 2), dpr * 1.08); resize(); } }
}
