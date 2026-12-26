'use strict';
// Geometry kernel. A wreck is a set of convex solids glued together by contact patches.
// A cut splits every solid it crosses along the cut plane, but only the burned part of the
// new contact patch is removed. Uncut remainder keeps holding, so any hand-drawn line works.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (P) => { const c = [0, 0, 0]; for (const p of P) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } return mul(c, 1 / P.length); };
function polyN(P) { let x = 0, y = 0, z = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); } return [x / 2, y / 2, z / 2]; } // length = area
const polyA = (P) => P.length < 3 ? 0 : len(polyN(P));
function clipPoly(P, n, d) { // keep n.p >= d
  const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], x = dot(a, n) - d, y = dot(b, n) - d; if (x >= -1e-6) o.push(a); if ((x > 1e-6 && y < -1e-6) || (x < -1e-6 && y > 1e-6)) { const t = x / (x - y); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } } return o;
}
const face = (p, m, t = -99) => { const n = nrm(polyN(p)); return { p, n, d: dot(n, p[0]), m, t }; };
let SID = 0;
function finish(s) { // volume, centroid, bounds
  const o = mid(s.f[0].p); let v = 0, c = [0, 0, 0]; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const f of s.f) { const a = sub(f.p[0], o); for (const p of f.p) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } for (let i = 1; i + 1 < f.p.length; i++) { const b = sub(f.p[i], o), e = sub(f.p[i + 1], o), w = dot(a, cross(b, e)) / 6; v += w; for (let k = 0; k < 3; k++) c[k] += w * (a[k] + b[k] + e[k]) / 4; } }
  s.v = Math.abs(v); s.c = v ? add(o, mul(c, 1 / v)) : o; s.lo = lo; s.hi = hi; return s;
}
// polygons -> solid with outward faces
function solid(polys, props, mats) {
  const c = mid(polys.flat()), f = []; polys.forEach((p, i) => { if (polyA(p) < 1e-5) return; let q = face(p, mats ? mats[i] : props.m || 0); if (dot(q.n, c) > q.d) q = face(p.slice().reverse(), q.m); f.push(q); });
  return finish({ id: ++SID, f, j: new Set(), deco: [], b: 0, k: 'hull', col: [120, 128, 138], rho: 2.2, val: 1, ...props });
}
// 8 points: 0-3 one end, 4-7 other end (same winding); mats: [end0, end1, side01, side12, side23, side30]
const hexa = (q, props, mats) => solid([[q[0], q[1], q[2], q[3]], [q[4], q[5], q[6], q[7]], [q[0], q[1], q[5], q[4]], [q[1], q[2], q[6], q[5]], [q[2], q[3], q[7], q[6]], [q[3], q[0], q[4], q[7]]], props, mats);
const box = (x0, x1, y0, y1, z0, z1, props, mats) => hexa([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], props, mats);
function joint(a, b, polys, n) { let A = 0; for (const p of polys) A += polyA(p); if (A < 1e-4) return null; const j = { a, b, polys, n, A }; a.j.add(j); b.j.add(j); return j; }
const unjoin = (j) => { j.a.j.delete(j); j.b.j.delete(j); };
const bbHit = (a, b, e) => a.lo[0] < b.hi[0] + e && b.lo[0] < a.hi[0] + e && a.lo[1] < b.hi[1] + e && b.lo[1] < a.hi[1] + e && a.lo[2] < b.hi[2] + e && b.lo[2] < a.hi[2] + e;
function weldAll(S) { // find touching faces; overlapping solids are glued through their overlap
  const L = S.slice().sort((a, b) => a.lo[2] - b.lo[2]);
  for (let i = 0; i < L.length; i++) for (let k = i + 1; k < L.length && L[k].lo[2] < L[i].hi[2] + .2; k++) {
    const a = L[i], b = L[k]; if (!bbHit(a, b, .15)) continue; let best = null, bA = .02, bn;
    for (const f of a.f) for (const g of b.f) { if (dot(f.n, g.n) > -.985 || Math.abs(f.d + g.d) > .16) continue; let P = f.p; const G = g.p; for (let q = 0; q < G.length && P.length > 2; q++) { const e = sub(G[(q + 1) % G.length], G[q]), n = nrm(cross(g.n, e)); P = clipPoly(P, n, dot(n, G[q])); } const A = polyA(P); if (A > bA) { bA = A; best = P; bn = f.n; } }
    if (!best) { let c = a.f.map(f => f.p); let v = { f: a.f }; for (const g of b.f) { v = splitSolid(v, mul(g.n, -1), -g.d)[0]; if (!v) break; } if (v) for (const f of v.f) { const A = polyA(f.p); if (A > Math.max(bA, .1)) { bA = A; best = f.p; bn = f.n; } } }
    if (best) joint(a, b, [best], bn);
  }
}
// returns [front, back] raw {f}; null when that side is empty
function splitSolid(s, n, d, m = 3, t = -99) {
  let mx = -1e9, mn = 1e9; for (const f of s.f) for (const p of f.p) { const x = dot(p, n) - d; if (x > mx) mx = x; if (x < mn) mn = x; }
  if (mx < 1e-3) return [null, s]; if (mn > -1e-3) return [s, null];
  const A = [], B = [], cap = [], nn = mul(n, -1);
  for (const f of s.f) { const a = clipPoly(f.p, n, d), b = clipPoly(f.p, nn, -d); if (a.length > 2 && polyA(a) > 1e-6) A.push({ p: a, n: f.n, d: f.d, m: f.m, t: f.t }); if (b.length > 2 && polyA(b) > 1e-6) B.push({ p: b, n: f.n, d: f.d, m: f.m, t: f.t }); for (const p of a) if (Math.abs(dot(p, n) - d) < 2e-4) cap.push(p); }
  const u = nrm(Math.abs(n[1]) < .9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), w = cross(n, u), c = mid(cap), P = [];
  cap.map(p => { const q = sub(p, c); return [Math.atan2(dot(q, w), dot(q, u)), p]; }).sort((x, y) => x[0] - y[0]).forEach(([, p]) => { if (!P.length || len(sub(p, P[P.length - 1])) > 2e-3) P.push(p); }); if (P.length > 1 && len(sub(P[0], P[P.length - 1])) < 2e-3) P.pop();
  if (P.length > 2) { A.push({ p: P.slice().reverse(), n: nn, d: -d, m, t }); B.push({ p: P, n: n.slice(), d, m, t }); }
  return [{ f: A }, { f: B, cap: P }];
}
// Divide one solid and hand its contact patches to the halves, which stay glued along the new face.
function splitJoined(s, n, d, t, hooks) {
  let mx = -1e9, mn = 1e9; for (const f of s.f) for (const p of f.p) { const x = dot(p, n) - d; if (x > mx) mx = x; if (x < mn) mn = x; } if (mx < .012) return [null, s]; if (mn > -.012) return [s, null];
  const [A, B] = splitSolid(s, n, d, 3, t); if (!A || !B) return [A && s, B && s]; const mk = (r) => finish({ ...s, o: s.o ?? s.id, id: ++SID, f: r.f, j: new Set(), deco: [] }), x = mk(A), y = mk(B), nn = mul(n, -1);
  for (const j of [...s.j]) { unjoin(j); const o = j.a === s ? j.b : j.a, fp = [], bp = []; for (const p of j.polys) { const r = clipPoly(p, n, d), q = clipPoly(p, nn, -d); if (r.length > 2 && polyA(r) > 1e-3) fp.push(r); if (q.length > 2 && polyA(q) > 1e-3) bp.push(q); } if (fp.length) joint(x, o, fp, j.n); if (bp.length) joint(y, o, bp, j.n); }
  if (B.cap && B.cap.length > 2) joint(x, y, [B.cap], n); hooks.split(s, x, y, n, d); return [x, y];
}
// One burned stretch: from p0 to p1 on the surface, reaching `D` metres along `dir`, in plane (n, d).
// The torch really removes a slot of width 2w; whatever lies in line with the slot but outside the burn stays.
function cutSolids(list, op, hooks) {
  const { p0, p1, dir, D, n, d } = op, w = op.w ?? .035, t = op.t ?? -99, u = nrm(sub(p1, p0)), e = op.ext ?? .1, a = sub(sub(p0, mul(u, e)), mul(dir, .5)), b = sub(add(p1, mul(u, e)), mul(dir, .5)), Q = [a, b, add(b, mul(dir, D + .5)), add(a, mul(dir, D + .5))], q = { lo: [0, 1, 2].map(k => Math.min(...Q.map(p => p[k])) - .05), hi: [0, 1, 2].map(k => Math.max(...Q.map(p => p[k])) + .05) };
  const touched = new Set(), lo = dot(a, u), hi = dot(b, u), z1 = dot(a, dir) + D + .5; let burned = 0;
  for (const s of list.slice()) {
    if (!bbHit(s, q, 0)) continue; let P = Q; for (const f of s.f) { P = clipPoly(P, mul(f.n, -1), -f.d - w); if (P.length < 3) break; } if (P.length < 3 || polyA(P) < 1e-4) continue;
    let m, r; const keep = (x) => { if (x) touched.add(x); }; for (const j of s.j) touched.add(j.a === s ? j.b : j.a);
    [r, m] = splitJoined(s, n, d + w, t, hooks); keep(r); if (!m) continue; [m, r] = splitJoined(m, n, d - w, t, hooks); keep(r); if (!m) continue;
    for (const [pn, pd] of [[u, lo], [mul(u, -1), -hi], [mul(dir, -1), -z1]]) { [m, r] = splitJoined(m, pn, pd, t, hooks); keep(r); if (!m) break; }
    if (m) { burned += m.v; for (const j of [...m.j]) unjoin(j); touched.delete(m); hooks.burn(m); }
  } return { touched, burned };
}
// Halves of one original plate that again form a convex whole are fused back, so repeated cutting stays cheap.
function hullPoly(pts, n) { // ordered outline of coplanar points, or null if they are not in convex position
  const c = mid(pts), u = nrm(Math.abs(n[1]) < .9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), w = cross(n, u), Q = pts.map(p => { const q = sub(p, c); return [dot(q, u), dot(q, w), p]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (L) => { const h = []; for (const q of L) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1], ex = q[0] - a[0], ey = q[1] - a[1]; if (((b[0] - a[0]) * ey - (b[1] - a[1]) * ex) * -1 > -2e-4 * (Math.hypot(ex, ey) || 1)) h.pop(); else break; } h.push(q); } h.pop(); return h; };
  return half(Q).concat(half(Q.slice().reverse())).map(q => q[2]);
}
function fusePolys(L, n) { for (let i = 0; i < L.length; i++) for (let k = i + 1; k < L.length; k++) { const h = hullPoly(L[i].concat(L[k]), n), a = polyA(L[i]) + polyA(L[k]); if (h.length > 2 && Math.abs(polyA(h) - a) < 2e-3 * a + 1e-5) { L[i] = h; L.splice(k, 1); k = i; } } return L; }
function fuse(x, y, j) {
  const n = j.a === x ? j.n : mul(j.n, -1); let fx, fy; for (const f of x.f) if (Math.abs(dot(f.n, n)) > .9999 && (!fx || Math.abs(dot(f.p[0], n) - dot(j.polys[0][0], n)) < Math.abs(dot(fx.p[0], n) - dot(j.polys[0][0], n)))) fx = f; if (!fx) return null; for (const f of y.f) if (dot(f.n, fx.n) < -.9999 && Math.abs(f.d + fx.d) < 1e-3) fy = f; if (!fy) return null;
  const A = polyA(fx.p); if (Math.abs(A - polyA(fy.p)) > .003 * A + 1e-4 || Math.abs(A - j.A) > .01 * A + 1e-4) return null; const T = 6e-4, inside = (a, b, skip) => a.f.every(f => f.p.every(p => b.f.every(g => g === skip || dot(g.n, p) < g.d + T))); if (!inside(x, y, fy) || !inside(y, x, fx)) return null;
  const F = [], left = y.f.filter(f => f !== fy); for (const f of x.f) { if (f === fx) continue; const i = left.findIndex(g => dot(g.n, f.n) > .99999 && Math.abs(g.d - f.d) < T * 2); if (i < 0) { F.push(f); continue; } const g = left.splice(i, 1)[0]; if (g.m !== f.m) return null; const p = hullPoly(f.p.concat(g.p), f.n); if (p.length < 3) return null; if (dot(polyN(p), f.n) < 0) p.reverse(); F.push({ p, n: f.n, d: f.d, m: f.m, t: Math.max(f.t, g.t) }); }
  const z = finish({ ...x, id: ++SID, f: F.concat(left), j: new Set(), deco: x.deco.concat(y.deco) }); if (Math.abs(z.v - x.v - y.v) > .004 * z.v + 1e-4) return null;
  const by = new Map(); for (const s of [x, y]) for (const k of [...s.j]) { unjoin(k); const o = k.a === s ? k.b : k.a; if (o === x || o === y) continue; const e = by.get(o); if (e && Math.abs(dot(e.n, k.n)) > .999) e.p.push(...k.polys); else if (e) joint(z, o, k.polys, k.n); else by.set(o, { p: k.polys.slice(), n: k.n }); } for (const [o, e] of by) joint(z, o, fusePolys(e.p, e.n), e.n); return z;
}
function fuseAll(seed, hooks) { const q = [...seed], dead = new Set(); while (q.length) { const x = q.pop(); if (dead.has(x) || x.o == null) continue; for (const j of x.j) { const y = j.a === x ? j.b : j.a; if (y.o !== x.o) continue; const z = fuse(x, y, j); if (!z) continue; dead.add(x); dead.add(y); hooks.fuse(x, y, z); q.push(z); break; } } }
// Components that no longer hold. `anchored(s)` marks solids fixed to the ground; strength in t/m2.
function findLoose(S, anchored, strength, only, maxM = 1e9) {
  const out = []; for (const thr of [.0, .12, .5, 1.6]) {
    const seen = new Set(out.flat()), comps = []; for (const s of S) { if (seen.has(s)) continue; const c = [s]; seen.add(s); let anc = false, M = 0; for (let i = 0; i < c.length; i++) { const x = c[i]; if (anchored(x)) anc = true; M += x.v * x.rho; for (const j of x.j) if (j.A > thr) { const o = j.a === x ? j.b : j.a; if (!seen.has(o)) { seen.add(o); c.push(o); } } } comps.push({ c, anc, M }); }
    if (comps.length < 2) continue; const main = comps.reduce((a, b) => a.M > b.M ? a : b); // whatever is cut clean off is loose, even when it rests on the ground
    for (const k of comps) { if ((k.anc && thr > 0) || k === main || (anchored.held && (k.c.some(anchored.held) || (thr > 0 && k.M > 60))) || k.M > maxM || (only && !k.c.some(x => only.has(x)))) continue; const set = new Set(k.c); let A = 0; const cut = []; for (const x of k.c) for (const j of x.j) { const o = j.a === x ? j.b : j.a; if (!set.has(o)) { A += j.A; cut.push(j); } } if (A < .02 || A * strength < k.M) { cut.forEach(unjoin); out.push(k.c); } }
  } return out;
}
// A patch of plating cut free on every side also lets go of the frames behind it.
function freeSkin(touched, cap = 45) {
  const done = new Set(); for (const s0 of touched) { if (done.has(s0) || (s0.k !== 'hull' && s0.k !== 'moottori')) continue; const c = [s0], set = new Set(c), back = []; let M = 0, ok = true; for (let i = 0; i < c.length && ok; i++) { const x = c[i]; M += x.v * x.rho; if (M > cap || c.length > 90) ok = false; for (const j of x.j) { const o = j.a === x ? j.b : j.a; if (o.k !== s0.k) back.push(j); else if (j.A > .1 && !set.has(o)) { set.add(o); c.push(o); } } } c.forEach(x => done.add(x)); if (ok) back.forEach(unjoin); }
}
