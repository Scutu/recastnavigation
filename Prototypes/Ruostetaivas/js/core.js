'use strict';
// Shared helpers, procedural PBR textures, atmosphere, the hull material and post-processing.
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
function rng(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---- tileable noise table -------------------------------------------------
const NS = 256, NOISE = new Float32Array(NS * NS);
{
  const R = rng(7); let amp = 1, sum = 0;
  for (let per = 8; per <= 128; per *= 2) {
    const g = Float32Array.from({ length: per * per }, R), st = NS / per;
    for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) {
      const fx = x / st, fy = y / st, ix = fx | 0, iy = fy | 0;
      let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const jx = (ix + 1) % per, jy = (iy + 1) % per;
      NOISE[y * NS + x] += amp * lerp(lerp(g[iy * per + ix], g[iy * per + jx], tx), lerp(g[jy * per + ix], g[jy * per + jx], tx), ty);
    }
    sum += amp; amp *= 0.55;
  }
  let mn = 9, mx = -9;
  for (const v of NOISE) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  for (let i = 0; i < NOISE.length; i++) NOISE[i] = (NOISE[i] - mn) / (mx - mn);
}
function nz(u, v) {
  const x = (u - Math.floor(u)) * NS, y = (v - Math.floor(v)) * NS, ix = x | 0, iy = y | 0, tx = x - ix, ty = y - iy;
  const jx = (ix + 1) & 255, jy = (iy + 1) & 255, a = (iy & 255) * NS, b = jy * NS, i = ix & 255;
  return lerp(lerp(NOISE[a + i], NOISE[a + jx], tx), lerp(NOISE[b + i], NOISE[b + jx], tx), ty);
}

// ---- PBR texture baker: fn(u, v, o) fills colour, height, roughness, metalness
function pbr(w, h, fn, bump = 3, wrap = THREE.RepeatWrapping) {
  const col = new Uint8Array(w * h * 4), orm = new Uint8Array(w * h * 4), nor = new Uint8Array(w * h * 4), H = new Float32Array(w * h);
  const o = { r: 0, g: 0, b: 0, a: 255, h: 0, ro: 0.6, me: 0 };
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    o.a = 255; o.h = 0; o.ro = 0.6; o.me = 0;
    fn((x + 0.5) / w, (y + 0.5) / h, o);
    const k = i * 4;
    col[k] = clamp(o.r, 0, 255); col[k + 1] = clamp(o.g, 0, 255); col[k + 2] = clamp(o.b, 0, 255); col[k + 3] = o.a;
    orm[k] = 255; orm[k + 1] = clamp(o.ro * 255, 0, 255); orm[k + 2] = clamp(o.me * 255, 0, 255); orm[k + 3] = 255;
    H[i] = o.h;
  }
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const dx = (H[y * w + (x + w - 1) % w] - H[y * w + (x + 1) % w]) * bump, dy = (H[((y + h - 1) % h) * w + x] - H[((y + 1) % h) * w + x]) * bump;
    const l = 1 / Math.hypot(dx, dy, 1), k = i * 4;
    nor[k] = (dx * l * .5 + .5) * 255; nor[k + 1] = (dy * l * .5 + .5) * 255; nor[k + 2] = (l * .5 + .5) * 255; nor[k + 3] = 255;
  }
  const mk = (d, srgb) => {
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
    t.wrapS = t.wrapT = wrap; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return { map: mk(col, true), normalMap: mk(nor), orm: mk(orm) };
}
const edgeD = (u, v) => Math.min(u, 1 - u, v, 1 - v);
const put = (o, r, g, b) => { o.r = r; o.g = g; o.b = b; };
const mixc = (o, r, g, b, t) => { o.r = lerp(o.r, r, t); o.g = lerp(o.g, g, t); o.b = lerp(o.b, b, t); };
function cbox(w, h, d, b = Math.min(w, h, d) * .12) {
  const H = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [];
  const cor = (s, a) => s.map((x, i) => x * (H[i] - (i === a ? 0 : b)));
  const A = new V3(), B = new V3(), C = new V3(), N = new V3();
  const tri = (p, q, r, uvs) => {
    A.fromArray(p); B.fromArray(q); C.fromArray(r); N.copy(B).sub(A).cross(C.clone().sub(A)).normalize();
    if (N.dot(A.clone().add(B).add(C)) < 0) { [q, r] = [r, q]; uvs = [uvs[0], uvs[2], uvs[1]]; N.negate(); }
    pos.push(...p, ...q, ...r); for (let i = 0; i < 3; i++) nor.push(N.x, N.y, N.z); uv.push(...uvs.flat());
  };
  const quad = (a, b2, c, e, u) => { tri(a, b2, c, [u[0], u[1], u[2]]); tri(a, c, e, [u[0], u[2], u[3]]); };
  const sg = [-1, 1];
  for (let a = 0; a < 3; a++) for (const s of sg) {
    const p = (a + 1) % 3, q = (a + 2) % 3, v = (x, y) => { const r = [0, 0, 0]; r[a] = s; r[p] = x; r[q] = y; return cor(r, a); };
    const U = a === 0 ? (x, y) => [y > 0 ? .985 : .015, x > 0 ? .985 : .015] : a === 1 ? (x, y) => [y > 0 ? .985 : .015, x > 0 ? .985 : .015] : (x, y) => [x > 0 ? .985 : .015, y > 0 ? .985 : .015];
    quad(v(-1, -1), v(1, -1), v(1, 1), v(-1, 1), [U(-1, -1), U(1, -1), U(1, 1), U(-1, 1)]);
  }
  for (let c = 0; c < 3; c++) { const a = (c + 1) % 3, e = (c + 2) % 3; for (const x of sg) for (const y of sg) { const m = (z) => { const r = [0, 0, 0]; r[a] = x; r[e] = y; r[c] = z; return r; }; quad(cor(m(-1), a), cor(m(1), a), cor(m(1), e), cor(m(-1), e), [[.03, .2], [.03, .5], [.055, .5], [.055, .2]]); } }
  for (const x of sg) for (const y of sg) for (const z of sg) tri(cor([x, y, z], 0), cor([x, y, z], 1), cor([x, y, z], 2), [[.04, .3], [.05, .3], [.04, .31]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
// ---- layered surface textures: A = albedo + roughness, B = normal.xy + metal + emissive ----
const TS = 512;
function bakeLayers(fns) {
  const A = new Uint8Array(TS * TS * 4 * fns.length), B = new Uint8Array(A.length), H = new Float32Array(TS * TS), o = { r: 0, g: 0, b: 0, h: 0, ro: .6, me: 0, em: 0 };
  fns.forEach(([fn, bump], L) => {
    const off = L * TS * TS * 4;
    for (let y = 0, i = 0; y < TS; y++) for (let x = 0; x < TS; x++, i++) { o.h = 0; o.ro = .6; o.me = 0; o.em = 0; fn((x + .5) / TS, (y + .5) / TS, o, i); const k = off + i * 4; A[k] = clamp(o.r, 0, 255); A[k + 1] = clamp(o.g, 0, 255); A[k + 2] = clamp(o.b, 0, 255); A[k + 3] = clamp(o.ro * 255, 0, 255); B[k + 2] = clamp(o.me * 255, 0, 255); B[k + 3] = clamp(o.em * 255, 0, 255); H[i] = o.h; }
    for (let y = 0, i = 0; y < TS; y++) for (let x = 0; x < TS; x++, i++) { const dx = (H[y * TS + ((x - 1) & (TS - 1))] - H[y * TS + ((x + 1) & (TS - 1))]) * bump, dy = (H[((y - 1) & (TS - 1)) * TS + x] - H[((y + 1) & (TS - 1)) * TS + x]) * bump, l = 1 / Math.hypot(dx, dy, 1), k = off + i * 4; B[k] = (dx * l * .5 + .5) * 255; B[k + 1] = (dy * l * .5 + .5) * 255; }
  });
  const mk = (d) => { const t = new THREE.DataArrayTexture(d, TS, TS, fns.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return [mk(A), mk(B)];
}
// recursive panel layout -> per pixel tone, height, seam distance, panel id
function panels(seed, min, stop) {
  const R = rng(seed), T = { tone: new Float32Array(TS * TS), h: new Float32Array(TS * TS), e: new Float32Array(TS * TS), id: new Float32Array(TS * TS), u: new Float32Array(TS * TS), v: new Float32Array(TS * TS) };
  const go = (x, y, w, h, d) => {
    if ((w > min * 2 || h > min * 2) && (d < 2 || R() > stop)) { const f = [.5, .33, .67, .4][R() * 4 | 0]; if (w > h * (.8 + R() * .7)) { const c = Math.round(w * f); go(x, y, c, h, d + 1); go(x + c, y, w - c, h, d + 1); } else { const c = Math.round(h * f); go(x, y, w, c, d + 1); go(x, y + c, w, h - c, d + 1); } return; }
    const t = R(), hh = (R() - .5) * .8, id = R(); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const k = j * TS + i; T.tone[k] = t; T.h[k] = hh; T.id[k] = id; T.e[k] = Math.min(i - x, x + w - 1 - i, j - y, y + h - 1 - j); T.u[k] = i - x; T.v[k] = j - y; }
  }; go(0, 0, TS, TS, 0); return T;
}
function makeLayers() {
  const P0 = panels(11, 22, .22), P1 = panels(23, 30, .3), P2 = panels(37, 34, .15), P5 = panels(51, 18, .1), R = rng(9), dab = Float32Array.from({ length: 4096 }, R);
  const plate = (P, u, v, o, i) => {
    const n = nz(u, v), n2 = nz(u * 4 + .3, v * 4), n3 = nz(u * 11, v * 11), e = P.e[i], g = 150 + P.tone[i] * 62 + n * 26 - n2 * 18; put(o, g, g * 1.0, g * 1.01); o.ro = .42 + n2 * .22 + P.tone[i] * .12; o.me = .55; o.h = P.h[i] + n3 * .05;
    if (P.id[i] > .82) { const q = (P.v[i] >> 2) & 1; o.h += q ? .5 : -.4; if (!q) mixc(o, 46, 48, 52, .6); } // louvres
    else if (P.id[i] < .12) { const a = P.u[i] % 16 - 8, b = P.v[i] % 16 - 8; if (a * a + b * b < 14) { o.h -= .9; mixc(o, 40, 42, 46, .8); } }
    if (e < 1) { o.h -= 1.6; mixc(o, 26, 27, 30, .8); o.ro = .85; } else if (e < 3) { o.h += .25; mixc(o, 205, 208, 212, .22 * n3); }
    if (e === 5 && ((P.u[i] + P.v[i]) % 13) < 2) { o.h += .6; mixc(o, 90, 88, 86, .5); }
    const st = nz(u * 7 + .13, v * .4 + .5), ru = smooth(.6, .84, st) * smooth(.3, .7, n) * .6 + smooth(.77, .92, nz(u * 2 + .7, v * 2 + .1) * .8 + n3 * .2) * .9; if (ru > 0) { const q = Math.min(1, ru); mixc(o, 124 - n3 * 56, 66 - n3 * 30, 36, q); o.ro = lerp(o.ro, .94, q); o.me *= 1 - q; }
    mixc(o, 24, 25, 28, smooth(.5, .9, nz(u * 5 + .4, v * .7)) * .5); // soot runs
  };
  const hull = (u, v, o, i) => plate(P0, u, v, o, i);
  const windows = (u, v, o, i) => { plate(P1, u, v, o, i); const row = v * 16, col = u * 64, ry = row % 1, rx = col % 1, r = row | 0, c = col | 0; if ([2, 3, 7, 12].includes(r) && ry > .38 && ry < .62) { o.h = -.5; const on = rx > .2 && rx < .8; put(o, 22, 24, 28); o.ro = .15; if (on) { const l = dab[(r * 97 + c * 13) & 4095]; if (l > .66) { o.em = .35 + l * .6; put(o, 255, l > .9 ? 226 : 182, l > .9 ? 200 : 112); } } } };
  const inner = (u, v, o, i) => {
    const n = nz(u, v), n2 = nz(u * 6, v * 6), g = 78 + n * 40 + P2.tone[i] * 26; put(o, g, g * .98, g * .94); o.ro = .6 + n2 * .25; o.me = .5; o.h = P2.h[i];
    if (P2.e[i] < 5) { o.h += 1.1; mixc(o, 150, 146, 138, .25); } if (P2.e[i] === 5) { o.h -= 1; mixc(o, 14, 14, 16, .8); }
    if (P2.id[i] > .45) { const w = P2.id[i] > .72 ? P2.u[i] : P2.v[i], k = w % 11, c = Math.abs(k - 5) / 5; if (P2.e[i] > 9) { o.h += (1 - c * c) * 1.5; if (k > 8 || k < 1) mixc(o, 10, 10, 12, .8); else { const t = dab[(w / 11 | 0) + (P2.id[i] * 900 | 0)]; if (t > .82) mixc(o, 168, 74, 34, .7); else if (t < .14) mixc(o, 178, 142, 60, .7); else if (t < .3) mixc(o, 60, 96, 104, .6); } } }
    const s = smooth(.55, .85, nz(u * 2 + .2, v * 2)); mixc(o, 104, 58, 34, s * .75); o.me *= 1 - s; mixc(o, 16, 16, 18, smooth(.55, .9, nz(u * 3, v * 1.2 + .4)) * .6);
  };
  const cut = (u, v, o) => { const a = nz(u * 9, v * .8), b = nz(u * 3, v * 3), c = nz(u * 14, v * 14), g = 96 + a * 90 - b * 30; put(o, g, g * .96, g * .9); o.h = a * 2.4 + c * .5; o.ro = .34 + c * .3; o.me = .85; mixc(o, 52, 58, 96, smooth(.5, .8, b) * .45); mixc(o, 128, 84, 46, smooth(.62, .9, c * .5 + a * .5) * .5); };
  const engine = (u, v, o, i) => { const n = nz(u, v), a = nz(u * .6, v * 9), g = 128 + a * 50; put(o, g, g * .93, g * .86); o.me = .95; o.ro = .3 + nz(u * 5, v * 5) * .25; const h = nz(u * 1.3 + .4, v * 1.3); mixc(o, 96, 70, 128, smooth(.35, .55, h) * smooth(.75, .55, h) * .6); mixc(o, 164, 104, 44, smooth(.55, .8, h) * .55); mixc(o, 22, 20, 20, smooth(.5, .85, n) * .6); const r = (v * 16) % 1; if (r < .08) { o.h = -1.6; mixc(o, 14, 14, 14, .7); } if (P0.e[i] < 1) o.h -= .6; };
  const mach = (u, v, o, i) => { const n = nz(u, v), n3 = nz(u * 10, v * 10), g = 150 + P5.tone[i] * 70; put(o, g, g * .98, g * .95); o.ro = .4 + n * .25; o.me = .3; o.h = P5.h[i] * 2 + n3 * .05; if (P5.e[i] < 2) { o.h -= 1.5; mixc(o, 20, 20, 22, .85); } if (P5.id[i] > .7) { const q = P5.u[i] % 6 < 3; o.h += q ? .6 : -.6; if (!q) mixc(o, 18, 18, 20, .7); } const w = smooth(.62, .74, n3 * .5 + n * .5); mixc(o, 176, 174, 170, w * .6); o.me = lerp(o.me, .95, w); mixc(o, 20, 18, 16, smooth(.5, .9, nz(u * 3 + .5, v * 3)) * .6); if (P5.id[i] < .03 && P5.e[i] > 3) { o.em = .9; put(o, 255, 120, 60); } };
  const mud = (u, v, o) => { const n = nz(u, v), n2 = nz(u * 4 + .2, v * 4), n3 = nz(u * 13, v * 13), tr = Math.abs(((u * 2 + n * .22) % 1) - .5); put(o, 60 + n * 24 + n3 * 14, 55 + n * 21 + n3 * 12, 50 + n * 17 + n3 * 10); o.h = n * 3 + n2 * 1.6 + n3 * .7; o.ro = .78 - n2 * .3; if (tr < .09) { o.h -= .8 - ((v * 40) % 1 < .5 ? .5 : 0); mixc(o, 34, 31, 29, .5); } const s = smooth(.72, .78, n3 * .6 + n2 * .4); mixc(o, 112, 108, 102, s * .6); o.h += s * 1.4; };
  const slab = (u, v, o) => { const n = nz(u, v), n3 = nz(u * 9, v * 9), a = (u * 2) % 1, b = (v * 2) % 1, e = Math.min(a, 1 - a, b, 1 - b), g = 84 + n * 34 + n3 * 20; put(o, g, g * .99, g * .96); o.ro = .72 - smooth(.5, .7, n) * .35; o.h = n3 * .5; if (e < .012) { o.h = -2; mixc(o, 16, 16, 18, .85); } mixc(o, 26, 24, 24, smooth(.55, .85, nz(u * 2 + .6, v * 2)) * .65); };
  const fine = (u, v, o) => { const n = nz(u * 2, v * 2), n2 = nz(u * 9, v * 9), s = Math.abs(((u * 5.1 + v * 8.3 + n * .3) % 1) - .5) < .006 ? 1 : 0; const g = 112 + n * 26 + n2 * 28 + s * 50; put(o, g, g, g); o.h = n2 * 1.1 + n * .5 - s * .6; o.ro = .4 + n2 * .3; };
  return bakeLayers([[hull, 1.7], [windows, 1.7], [inner, 1.9], [cut, 1.6], [engine, 1.5], [mach, 1.7], [mud, 1.5], [slab, 1.7], [fine, 1.4]]);
}
// ---- dusk: an overcast lid with one open strip of light on the horizon ----
const uT = { value: 0 }, uFlash = { value: 0 }, uNoise = { value: null }, uLA = { value: null }, uLB = { value: null }, uWet = { value: 1 }, uHull = { value: new THREE.Vector4(0, 1, 0, 0) }; // uHull: ship x, scale, how closed the hull still is
const SUN = new V3(.80, .30, .52).normalize();
const AIR = `
const vec2 SUNH=vec2(.8384,.5450);
vec3 hazeCol(vec3 d,float fl){float s=max(dot(normalize(d.xz+1e-4),SUNH),0.);float e=max(d.y,0.);
  vec3 c=mix(vec3(.040,.062,.098),vec3(.105,.115,.150),s*s);c+=vec3(.50,.31,.25)*pow(s,5.)*exp(-e*7.)*.62;c+=vec3(.16,.13,.14)*exp(-e*9.);return c+vec3(.34,.30,.52)*fl;}`;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogV=mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogDensity;varying vec3 vFogV;' + AIR + '\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{float fd=length(vFogV);vec3 fr=(vFogV/fd)*mat3(viewMatrix);float fy=cameraPosition.y+fr.y*fd;float ff=1.-exp(-fd*fogDensity*mix(1.,.45,clamp(fy/260.,0.,1.)));ff=min(ff,.93);
#ifdef ADDFOG
gl_FragColor.rgb*=1.-ff;
#else
gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeCol(fr,fogColor.r),ff);
#endif
}
#endif`;
const SKYF = AIR + `
uniform sampler2D uNoise;uniform float uT,uFlash;uniform vec3 uBolt;varying vec3 vD;
float fb(vec2 p){float a=0.,w=.5;for(int i=0;i<5;i++){a+=w*texture2D(uNoise,p).r;p=p*2.03+.17;w*=.5;}return a;}
void main(){vec3 d=normalize(vD);float e=d.y;float s=max(dot(normalize(d.xz+1e-4),SUNH),0.);
  vec2 q=d.xz/(max(e,0.)+.16);float az=atan(d.z,d.x);
  float n=fb(q*.055+vec2(uT*.0011,0.)),m=fb(q*.13+vec2(-uT*.0016,.3)+n*.12);
  vec3 open=mix(vec3(.10,.15,.22),vec3(.72,.55,.50),pow(s,1.6));open=mix(open,vec3(1.35,.86,.62),pow(s,14.)*exp(-abs(e-.045)*16.));open*=mix(1.,.5,smoothstep(.1,.32,e));
  float edge=.135+.10*(fb(vec2(az*.35,.2)+vec2(uT*.0006,0.))-.5)*2.+.05*(m-.5);
  float lid=smoothstep(edge-.035,edge+.075,e+(m-.5)*.10);
  vec3 cl=mix(vec3(.018,.026,.044),vec3(.085,.108,.150),smoothstep(.34,.72,m)*.75+n*.12);
  cl+=vec3(.42,.24,.22)*pow(s,2.)*smoothstep(.42,.05,e)*smoothstep(.42,.7,m)*.75;cl+=vec3(.14,.09,.10)*smoothstep(.3,.08,e)*m*.7;
  float wisp=smoothstep(.52,.72,fb(vec2(az*1.1+uT*.0008,e*7.)))*.55*smoothstep(.0,.05,e);
  vec3 c=mix(mix(open,cl*1.5+.02,wisp),cl,lid);
  float rn=smoothstep(.45,.8,fb(vec2(az*2.2+e*.5,.4+e*.12)));c=mix(c,vec3(.06,.08,.115),rn*.5*smoothstep(.22,.0,e)*(1.-s*.6));
  float bd=max(dot(d,normalize(uBolt)),0.);c+=vec3(.55,.48,.95)*uFlash*(pow(bd,9.)*1.8+.12)*(.3+m*1.3);
  c=mix(c,hazeCol(d,uFlash*.25),exp(-max(e,0.)*34.)*.85);
  gl_FragColor=vec4(c,1.);}`;
const uBolt = { value: new V3(-.6, .4, .4) };
function skyMesh() { const m = new THREE.Mesh(new THREE.SphereGeometry(3000, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { uNoise, uT, uFlash, uBolt }, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKYF })); m.frustumCulled = false; m.renderOrder = -10; return m; }

// ---- the one material that draws ships, scrap, yard and ground ----
function uber(ground) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: !ground, roughness: 1, metalness: 1 }); if (ground) m.defines = { ...m.defines, GROUND: 1 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLA, uLB, uT, uWet, uNoise, uHull });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aL;varying vec2 vL;varying vec2 vUW;varying vec3 vWP;varying vec3 vWN;`).replace('#include <project_vertex>', `#include <project_vertex>
vec4 wq=vec4(transformed,1.);vec3 wn=objectNormal;
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;wn=mat3(instanceMatrix)*wn;
#endif
vWP=(modelMatrix*wq).xyz;vWN=mat3(modelMatrix)*wn;vL=aL;vUW=uv;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;uniform sampler2DArray uLA,uLB;uniform sampler2D uNoise;uniform float uT,uWet;uniform vec4 uHull;varying vec2 vL;varying vec2 vUW;varying vec3 vWP;varying vec3 vWN;
vec4 tA,tB;vec2 pn;float puddle;
vec3 bumpN(vec3 N,vec2 n){vec3 p=dFdx(vViewPosition),q=dFdy(vViewPosition);vec2 a=dFdx(vUW),b=dFdy(vUW);vec3 u=cross(N,p),w=cross(q,N);vec3 T=w*a.x+u*b.x,B=w*a.y+u*b.y;float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));return normalize(N-(T*k*n.x+B*k*n.y)*-1.);}
float indoor(vec3 p,vec3 n){vec3 q=vec3(abs(p.x-uHull.x),p.y+.35,p.z)/uHull.y;float s=q.z<-75.?mix(24.,33.,clamp((q.z+130.)/45.,0.,1.)):q.z<-15.?33.:mix(32.,21.,clamp((q.z+15.)/90.,0.,1.));float v=q.y/s-.5,w=(v<-.1?.62+(v+.5)*.95:1.-(v+.1)/.52*.4)*s-1.;float a=smoothstep(0.,3.,w-q.x)*smoothstep(.42,.38,v)*smoothstep(-131.,-128.,q.z)*smoothstep(75.,73.,q.z)*step(0.,q.y);return a*uHull.z;}
vec2 ripple(vec2 p){vec2 r=vec2(0.);for(int k=0;k<2;k++){vec2 q=p+float(k)*vec2(.37,.71),c=floor(q),f=fract(q)-.5;float h=fract(sin(dot(c,vec2(12.9,78.2))+float(k)*3.)*4375.5),t=fract(uT*1.3+h);vec2 o=f-(vec2(fract(h*57.),fract(h*91.))-.5)*.5;float d=length(o);r+=o/max(d,.01)*sin(clamp((d-t*.5)*46.,-3.14,3.14))*(1.-t)*smoothstep(.5,.2,d);}return r;}`)
      .replace('#include <map_fragment>', `float lay=min(vL.x,7.);
#ifdef GROUND
float sl=smoothstep(.46,.54,texture2D(uNoise,vWP.xz*.0043).r+(1.-smoothstep(40.,120.,length(vWP.xz*vec2(.8,.7))))*.34-.1);
tA=mix(texture(uLA,vec3(vUW,6.)),texture(uLA,vec3(vUW,7.)),sl);tB=mix(texture(uLB,vec3(vUW,6.)),texture(uLB,vec3(vUW,7.)),sl);
#else
tA=texture(uLA,vec3(vUW,lay));tB=texture(uLB,vec3(vUW,lay));
#endif
vec4 dA=texture(uLA,vec3(vUW*7.3,8.)),dB=texture(uLB,vec3(vUW*7.3,8.));float mac=texture2D(uNoise,vUW*.11).r;
vec3 alb=tA.rgb*tA.rgb;alb*=mix(.7,1.35,dA.g*dA.g*2.2)*mix(.55,1.3,mac);
diffuseColor.rgb*=alb;`).replace('#include <color_fragment>', `vec3 vc=vec3(1.);
#ifndef GROUND
vc=vColor.rgb*vColor.rgb*3.1;
#endif
diffuseColor.rgb*=vL.x>8.5?vec3(.1):vc;float up=clamp(normalize(vWN).y,0.,1.);float wet=uWet*(.35+.65*up)*(1.-.8*indoor(vWP,vWN));diffuseColor.rgb*=1.-.42*wet;
puddle=0.;
#ifdef GROUND
{float pw=texture2D(uNoise,vWP.xz*.019).r*.62+texture2D(uNoise,vWP.xz*.11).r*.22+(1.-tA.g)*.2;puddle=smoothstep(.50,.585,pw);diffuseColor.rgb*=mix(1.,.28,puddle);}
#endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(tA.a+(dA.a-.5)*.5,.12+dA.a*.18,wet*.62),.05,1.);roughnessFactor=mix(roughnessFactor,.045,puddle);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=tB.b*(vL.x>8.5?0.:.8);')
      .replace('#include <normal_fragment_maps>', `pn=(tB.xy-.5)*2.;pn+=(dB.xy-.5)*.7;float dd=length(vViewPosition);pn*=mix(1.25,.5,smoothstep(20.,160.,dd));
#ifdef GROUND
vec2 rp=ripple(vWP.xz*2.1)*smoothstep(26.,4.,dd)*.22;pn=mix(pn,rp,puddle);
#endif
normal=bumpN(normal,pn);`)
      .replace('#include <emissivemap_fragment>', `vec3 em=vec3(0.);em+=tA.rgb*tA.rgb*tB.a*2.6*step(.5,abs(vL.x-3.));
if(vL.x>8.5)em=vc*3.2;
if(vL.y>-90.){float a=max(uT-vL.y,0.),h=exp(-a*.16)*(.75+dA.g*.6);em+=vec3(6.5,1.55,.22)*pow(h,2.2)+vec3(3.,2.,1.1)*pow(h,9.);}
totalEmissiveRadiance+=em;`).replace('#include <aomap_fragment>', `#include <aomap_fragment>
float ind=1.-.90*indoor(vWP,vWN);reflectedLight.indirectDiffuse*=ind;reflectedLight.indirectSpecular*=ind;`);
  };
  m.customProgramCacheKey = () => 'uber' + !!ground; m.envMapIntensity = 1; return m;
}
// solids (+ surface details) -> geometry relative to `o`
function buildGeo(list, decos, o = [0, 0, 0], tx = .125) {
  let nv = 0, ni = 0; for (const s of list) { for (const f of s.f) { nv += f.p.length; ni += (f.p.length - 2) * 3; } nv += s.deco.length * 20; ni += s.deco.length * 30; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Uint8Array(nv * 3), L = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, k = 0;
  const poly = (p, n, m, t, c, sc = tx) => { const a = Math.abs(n[0]), b = Math.abs(n[1]), z = Math.abs(n[2]), ax = b > .7 ? 0 : a > z ? 1 : 2, st = v; for (const q of p) { P[v * 3] = q[0] - o[0]; P[v * 3 + 1] = q[1] - o[1]; P[v * 3 + 2] = q[2] - o[2]; N[v * 3] = n[0]; N[v * 3 + 1] = n[1]; N[v * 3 + 2] = n[2]; U[v * 2] = (ax === 1 ? q[2] : q[0]) * sc; U[v * 2 + 1] = (ax === 0 ? q[2] : q[1]) * sc; C[v * 3] = c[0]; C[v * 3 + 1] = c[1]; C[v * 3 + 2] = c[2]; L[v * 2] = m; L[v * 2 + 1] = t; v++; } for (let i = 1; i + 1 < p.length; i++) { I[k++] = st; I[k++] = st + i; I[k++] = st + i + 1; } };
  for (const s of list) { for (const f of s.f) poly(f.p, f.n, f.m, f.t, s.col); for (const di of s.deco) { const d = decos[di], a = mul(d.u, d.s[0]), b = mul(d.w, d.s[1]), h = mul(d.n, d.s[2]), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => add(d.p, add(mul(a, x), mul(b, y)))), e = q.map(x => add(add(x, h), mul(sub(d.p, x), d.k))); poly(e, d.n, d.m, -99, d.c, .3); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; poly([q[i], q[j], e[j], e[i]], nrm(cross(sub(q[j], q[i]), sub(e[i], q[i]))), d.m, -99, d.c, .3); } } }
  const g = new THREE.BufferGeometry(), at = (n, a, s, z) => g.setAttribute(n, new THREE.BufferAttribute(a, s, z)); at('position', P, 3); at('normal', N, 3); at('uv', U, 2); at('color', C, 3, true); at('aL', L, 2); g.setIndex(new THREE.BufferAttribute(k === ni ? I : I.slice(0, k), 1)); g.computeBoundingSphere(); return g;
}
// surface clutter: housings, conduits, vents and running lights scattered over outer faces
function decorate(S, seed, cap = 3200) {
  const R = rng(seed), D = []; for (const s of S) { if (D.length > cap) break; for (const f of s.f) { if (f.m > 1 && f.m !== 4) continue; const A = polyA(f.p); if (A < 5) continue; const n = Math.min(12, A / 7 * (.5 + R())); let e0 = 0, ed; f.p.forEach((p, i) => { const e = sub(f.p[(i + 1) % f.p.length], p), l = len(e); if (l > e0) { e0 = l; ed = e; } }); const u0 = nrm(ed), w0 = cross(f.n, u0);
    for (let q = 0; q < n; q++) { const i = 1 + (R() * (f.p.length - 2) | 0); let a = R(), b = R(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const fc = .5 + R() * .5, p = add(f.p[0], add(mul(sub(f.p[i], f.p[0]), a), mul(sub(f.p[i + 1], f.p[0]), b))), t = R(); let sz, m = 5, c = s.col.map(x => x * fc), k = .06 + R() * .3; if (t < .3) sz = [.8 + R() * 2.6, .07 + R() * .1, .1 + R() * .16]; else if (t < .72) sz = [.25 + R() * .9, .2 + R() * .6, .12 + R() * .4]; else if (t < .93) sz = [.1 + R() * .2, .1 + R() * .2, .3 + R() * .8]; else { sz = [.09, .09, .1]; m = 9; k = 0; c = R() < .6 ? [205, 40, 26] : [190, 200, 220]; }
      const r = Math.min(Math.hypot(sz[0], sz[1]), 3), sw = R() < .3; let ok = true; f.p.forEach((x, j) => { const e = nrm(cross(f.n, sub(f.p[(j + 1) % f.p.length], x))); if (dot(e, p) - dot(e, x) < r + .12) ok = false; }); if (!ok) continue; s.deco.push(D.length); D.push({ p, n: f.n, u: sw ? w0 : u0, w: sw ? u0 : w0, s: sz, k, m, c }); } } } return D;
}
// ---- bloom + grade ----
const Post = {
  init(r) { this.r = r; const q = this.q = new THREE.Mesh(new THREE.BufferGeometry(), null); q.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(q); this.c = new THREE.Camera();
    const vs = 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', mk = (f, u) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 v;' + f, uniforms: u, depthTest: false, depthWrite: false });
    this.br = mk('uniform sampler2D t;uniform vec2 p;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);vec3 x=min(texture2D(t,v+o*p).rgb,vec3(12.));c+=x*smoothstep(.42,1.5,max(x.r,max(x.g,x.b)));}gl_FragColor=vec4(c*.25,1.);}', { t: { value: null }, p: { value: new THREE.Vector2() } });
    this.bl = mk('uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+p*1.385).rgb+texture2D(t,v-p*1.385).rgb)*.316;c+=(texture2D(t,v+p*3.231).rgb+texture2D(t,v-p*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, p: { value: new THREE.Vector2() } });
    this.fi = mk(`uniform sampler2D t,a,b;uniform float T,W,E,F,asp;float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 u=v,o=vec2(0.);if(W>.01){vec2 g=vec2(asp,1.)*7.;vec2 q=v*g;q.y+=T*.06;vec2 c=floor(q),f=fract(q)-.5;float h=hs(c),l=fract(h*7.+T*(.05+h*.09));vec2 d=f-(vec2(hs(c+3.),hs(c+7.))-.5)*.6;d.y*=.8;float r=.05+.09*hs(c+1.);float m=smoothstep(r,r*.55,length(d))*step(.80,h)*smoothstep(0.,.1,l)*smoothstep(1.,.5,l)*W;o=-d*m*.55;}
u+=o;vec2 z=(v-.5);float ca=dot(z,z)*.0035;vec3 c=vec3(texture2D(t,u+z*ca).r,texture2D(t,u).g,texture2D(t,u-z*ca).b);c+=texture2D(a,u).rgb*.42+texture2D(b,u).rgb*.62;
c*=E*(1.-dot(z,z)*.85);c=aces(c);float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.08);c=mix(c*vec3(.93,1.,1.09),c*vec3(1.05,1.,.95),smoothstep(.1,.7,l));c=pow(c,vec3(1./2.2));c+=(hs(v*917.+fract(T))-.5)*.028;gl_FragColor=vec4(c*(1.-F),1.);}`, { t: { value: null }, a: { value: null }, b: { value: null }, T: uT, W: { value: 0 }, E: { value: 1.25 }, F: { value: 0 }, asp: { value: 1 } }); },
  size(w, h, ms) { for (const k of ['rt', 'a0', 'a1', 'b0', 'b1']) this[k]?.dispose(); const mk = (x, y, s = 0, d = false) => new THREE.WebGLRenderTarget(Math.max(2, x | 0), Math.max(2, y | 0), { type: THREE.HalfFloatType, samples: s, depthBuffer: d }); this.rt = mk(w, h, ms, true); this.a0 = mk(w / 4, h / 4); this.a1 = mk(w / 4, h / 4); this.b0 = mk(w / 16, h / 16); this.b1 = mk(w / 16, h / 16); this.w = w; this.h = h; this.fi.uniforms.asp.value = w / h; },
  pass(m, src, dst, x, y) { m.uniforms.t.value = src.texture; m.uniforms.p?.value.set(x || 0, y || 0); this.q.material = m; this.r.setRenderTarget(dst); this.r.render(this.s, this.c); },
  run() { const { w, h } = this, r = this.r; r.autoClear = false; this.pass(this.br, this.rt, this.a0, 1 / w, 1 / h); this.pass(this.bl, this.a0, this.a1, 4 / w, 0); this.pass(this.bl, this.a1, this.a0, 0, 4 / h); this.pass(this.bl, this.a0, this.b1, 16 / w, 0); this.pass(this.bl, this.b1, this.b0, 0, 16 / h); this.pass(this.bl, this.b0, this.b1, 30 / w, 0); this.pass(this.bl, this.b1, this.b0, 0, 30 / h); this.fi.uniforms.a.value = this.a0.texture; this.fi.uniforms.b.value = this.b0.texture; this.pass(this.fi, this.rt, null); },
};
