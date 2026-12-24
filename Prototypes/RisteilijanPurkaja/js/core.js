'use strict';
// Shared helpers, procedural PBR textures and material factories.
const CELL = 3, SEG = 5, FULL = 31, BASE = 1.9;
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

// steel plate shared by hull-type panels; hole(u,v) returns signed distance (<0 = opening)
function plateFn(hole) {
  return (u, v, o) => {
    const n = nz(u, v), n2 = nz(u * 3 + .3, v * 3), d = edgeD(u, v);
    const g = 232 + n * 24 - n2 * 14; put(o, g, g, g); o.ro = .42 + n2 * .25; o.me = .15;
    o.h = n * .15;
    // stiffener ribs
    const rb = Math.abs(((u * 3 + .5) % 1) - .5); if (rb < .025) { o.h += .25; }
    // rivets
    const rv = 14, along = (d === u || d === 1 - u) ? v : u, da = Math.abs(((along * rv) % 1) - .5) / rv, dr = Math.hypot(da, d - .045);
    if (dr < .011) { o.h += .9; mixc(o, 190, 186, 180, .5); }
    if (d < .014) { o.h += .55; mixc(o, 120, 105, 95, .55); o.ro = .75; }
    // rust streaks run downwards
    const st = nz(u * 4 + .13, v * .35 + .5), sp = nz(u * 2 + .7, v * 2 + .1);
    const ru = smooth(.62, .82, st) * smooth(0, .5, 1 - v) * .75 + smooth(.8, .92, sp) * .8;
    if (ru > 0) { const q = Math.min(1, ru); mixc(o, 150 - n2 * 50, 82 - n2 * 30, 44, q); o.ro = lerp(o.ro, .95, q); o.me *= 1 - q; o.h -= q * .2 * n2; }
    if (hole) {
      const s = hole(u, v);
      if (s < 0) { o.a = 0; put(o, 60, 60, 60); }
      else if (s < .03) { o.h = 1.4 - s * 20; put(o, 205, 200, 190); o.ro = .28; o.me = .9; }
      else if (s < .04) mixc(o, 70, 60, 55, .6);
    }
  };
}
const boxHole = (cx, cy, hx, hy, r) => (u, v) => { const x = Math.max(Math.abs(u - cx) - hx + r, 0), y = Math.max(Math.abs(v - cy) - hy + r, 0), m = Math.max(Math.abs(u - cx) - hx, Math.abs(v - cy) - hy); return m < -r ? m : Math.hypot(x, y) - r; };
const DOOR_W = .75, DOOR_H = 2.35; // half width, height (metres)
const doorHole = boxHole(.5, DOOR_H / 6 / 1 - .05, DOOR_W / CELL, DOOR_H / CELL / 2 + .05, .03);

// floor atlases: v<.5 = walking surface, v>.5 = underside
const under = (kind) => (u, v, o) => {
  const n = nz(u, v), d = edgeD(u, v);
  if (kind) { // ceiling tiles with a lamp
    const tx = Math.abs(((u * 4) % 1) - .5), ty = Math.abs(((v * 4) % 1) - .5), e = .5 - Math.max(tx, ty);
    const g = 205 + n * 25; put(o, g, g - 4, g - 14); o.h = e < .03 ? -.6 : 0; if (e < .03) mixc(o, 90, 85, 80, .7); o.ro = .85;
    if (Math.abs(u - .5) < .1 && Math.abs(v - .5) < .1) { put(o, 255, 246, 220); o.h = .4; o.ro = .3; }
    const s = smooth(.74, .9, nz(u * 1.5, v * 1.5 + .4)); mixc(o, 150, 124, 86, s * .5);
  } else {
    put(o, 126 + n * 30, 130 + n * 28, 128 + n * 24); o.ro = .65; o.me = .5;
    const b = Math.min(Math.abs(((u * 2 + .5) % 1) - .5), Math.abs(((v * 3 + .5) % 1) - .5)); if (b < .06) { o.h = 1; mixc(o, 170, 168, 160, .4); }
    const s = smooth(.55, .8, nz(u * 2 + .2, v * 2)); mixc(o, 120, 66, 38, s); o.me *= 1 - s;
  }
  if (d < .012) { mixc(o, 40, 35, 32, .7); o.h -= .4; }
};
const atlas = (top, und) => (u, v, o) => v < .5 ? top(u, v * 2, o) : und(u, v * 2 - 1, o);
function steelTop(u, v, o) {
  const n = nz(u, v), n2 = nz(u * 4, v * 4), d = edgeD(u, v);
  put(o, 118 + n * 36, 122 + n * 34, 126 + n * 32); o.ro = .38 + n2 * .3; o.me = .8;
  const a = u * 14, b = v * 14, c = (Math.floor(a) + Math.floor(b)) & 1, x = a % 1 - .5, y = b % 1 - .5, p = c ? x + y : x - y, q = c ? x - y : x + y;
  if (Math.hypot(p * .9, q * 3) < .42) { o.h = .7; mixc(o, 200, 202, 205, .35); o.ro -= .12; }
  const s = smooth(.58, .82, nz(u * 2 + .5, v * 2 + .1)); mixc(o, 128, 72, 40, s * .9); o.me *= 1 - s; o.ro = lerp(o.ro, .95, s);
  if (d < .014) { o.h += .5; mixc(o, 80, 70, 64, .7); }
}
function teakTop(u, v, o) {
  const pl = u * 16, pi = Math.floor(pl), f = pl % 1, off = nz(pi * .137, .5), gr = nz(pi * .21 + u * 2, v * .5 + off), n = nz(u, v);
  const t = .75 + off * .35; put(o, (176 + gr * 50) * t, (118 + gr * 42) * t, (68 + gr * 28) * t); o.ro = .62 + gr * .2; o.h = .4 + gr * .3;
  if (f < .07 || f > .95) { put(o, 34, 28, 24); o.h = -.4; o.ro = .9; }
  if (Math.abs(((v * 2 + off) % 1) - .5) < .006) { mixc(o, 34, 28, 24, .9); o.h = -.3; }
  mixc(o, 120, 116, 108, smooth(.5, .85, n) * .5);
}
function carpetTop(u, v, o) {
  const n = nz(u * 6, v * 6), a = Math.abs(((u * 3 + .5) % 1) - .5), b = Math.abs(((v * 3 + .5) % 1) - .5), d = a + b;
  put(o, 120 + n * 24, 28 + n * 14, 38 + n * 14); o.ro = .95; o.h = n * .6;
  if (d < .12 || (d > .4 && d < .45)) mixc(o, 214, 166, 78, .8); else if (d > .45) mixc(o, 62, 20, 46, .7);
  mixc(o, 74, 62, 52, smooth(.6, .85, nz(u * 1.3 + .1, v * 1.3)) * .7);
}
const wallFn = (hole) => (u, v, o) => {
  const n = nz(u, v), n2 = nz(u * 5, v * 5);
  if (v < .32) { // wainscot
    const gr = nz(u * .6, v * 5), px = Math.abs(((u * 4) % 1) - .5), e = Math.min(.5 - px, v * 3, (.32 - v) * 3);
    put(o, 128 + gr * 50, 74 + gr * 34, 40 + gr * 20); o.ro = .35 + gr * .2; if (e < .07) { o.h = .6; mixc(o, 90, 48, 26, .5); }
  } else {
    const s = Math.abs(((u * 10) % 1) - .5) < .25 ? 1 : 0; put(o, 214 + s * 14 + n * 10, 202 + s * 14 + n * 10, 170 + s * 12); o.ro = .8;
    const a = (u * 10) % 1 - .5, b = (v * 10) % 1 - .5; if (Math.hypot(a, b) < .13) mixc(o, 176, 138, 74, .7);
    mixc(o, 142, 112, 74, smooth(.6, .85, nz(u * 1.5 + .4, v * .8)) * .55);
  }
  if (Math.abs(v - .32) < .014 || v > .97) { put(o, 196, 152, 74); o.h = 1; o.ro = .3; o.me = .8; }
  if (edgeD(u, v) < .008) mixc(o, 40, 30, 24, .8);
  o.h += n2 * .08;
  if (hole) { const s = hole(u, v); if (s < 0) o.a = 0; else if (s < .035) { put(o, 104 + n2 * 30, 58, 32); o.h = 1.2; o.ro = .35; } }
};
const bulkFn = (hole) => (u, v, o) => {
  plateFn()(u, v, o); o.r *= .56; o.g *= .7; o.b *= .66;
  if (v > .44 && v < .5) { const s = ((u * 8 + v * 8) % 1) < .5; mixc(o, s ? 230 : 30, s ? 178 : 30, s ? 30 : 30, .75); }
  if (hole) { const s = hole(u, v); if (s < 0) o.a = 0; else if (s < .04) { put(o, 210, 150, 40); o.h = 1.5; } }
};
// painted equipment: colour coat chipped to bare metal along panel edges
const paintFn = (R, G, B, wear = 1) => (u, v, o) => {
  const n = nz(u * 1.5, v * 1.5), n2 = nz(u * 4 + .2, v * 4 + .6), n3 = nz(u * 9, v * 9), d = edgeD(u, v);
  const sh = .8 + n * .3; put(o, R * sh, G * sh, B * sh); o.ro = .34 + n2 * .28; o.me = .25; o.h = .6 + n3 * .05;
  mixc(o, 32, 26, 24, smooth(.45, .8, n2) * .38); // grime
  const w = smooth(.052, .0, d + (n3 - .5) * .07) * wear + smooth(.79, .84, n2 * .75 + n3 * .32) * wear;
  const sc = Math.abs(((u * 1.1 + v * 2.3 + n * .05) * 3 % 1) - .5) < .005 && n > .5 ? .7 : 0;
  const q = Math.min(1, Math.max(w, sc)); if (q > .05) { const m = 150 + n3 * 40; mixc(o, m, m * .97, m * .93, q); o.me = lerp(o.me, 1, q); o.ro = lerp(o.ro, .32, q); o.h -= q * .5; }
};
const metalFn = (R, G, B, ro) => (u, v, o) => {
  const br = nz(u * .5, v * 11), n = nz(u * 2, v * 2), n3 = nz(u * 7, v * 7), s = .95 + br * .07; put(o, R * s, G * s, B * s); o.me = .88; o.ro = ro + br * .08 + smooth(.6, .9, n) * .2; o.h = br * .02;
  mixc(o, 70, 58, 46, smooth(.66, .95, n * .7 + n3 * .3) * .5);
};
const concreteFn = (u, v, o) => {
  const n = nz(u, v), n2 = nz(u * 5, v * 5), n3 = nz(u * 2 + .3, v * 2 + .3), g = 142 + n * 30 + n2 * 14; put(o, g, g * .985, g * .945); o.ro = .92 - smooth(.55, .75, n3) * .5; o.h = n2 * .5;
  mixc(o, 84, 82, 80, smooth(.5, .95, n3) * .5); // damp stains
  const j = Math.min(Math.abs(((u * 2) % 1) - .5), Math.abs(((v * 2) % 1) - .5)); if (.5 - Math.max(Math.abs(((u * 2) % 1) - .5), Math.abs(((v * 2) % 1) - .5)) < .006) { mixc(o, 40, 40, 40, .8); o.h = -1; }
  if (Math.abs(nz(u * .7, v * .7) - .5) < .0016) { mixc(o, 80, 76, 72, .5); o.h -= .6; }
};
const corrFn = (u, v, o) => { const c = Math.abs(((u * 14) % 1) - .5) * 2, n = nz(u, v), g = 205 + n * 45; o.h = smooth(.3, .7, c) * 1.6; put(o, g, g, g); o.ro = .55; o.me = .2; const s = smooth(.62, .82, nz(u * 2, v * .6 + .3)); mixc(o, 130, 70, 38, s); if (edgeD(u, v) < .03) { o.h = 1.6; mixc(o, 90, 90, 90, .4); } };
const baleFn = (u, v, o) => { const a = nz(u * 2, v * 7), b = nz(u * 8, v * 3), n = Math.abs(a - b); put(o, 110 + n * 230 * a, 112 + n * 190 * b, 118 + n * 170 * (1 - a)); if (a > .6) mixc(o, 176, 52, 44, .6); else if (b > .62) mixc(o, 210, 160, 60, .5); o.h = n * 2.6; o.ro = .4 + a * .3; o.me = .7; if (Math.abs(v - .3) < .03 || Math.abs(v - .7) < .03) { put(o, 60, 60, 64); o.h = 1.4; } };

let TEX = null;
function makeTextures() {
  const C = THREE.ClampToEdgeWrapping;
  TEX = {
    hull: pbr(256, 256, plateFn(), 3, C),
    port: pbr(256, 256, plateFn((u, v) => Math.min(Math.hypot(u - .27, v - .56), Math.hypot(u - .73, v - .56)) - .115), 3, C),
    wind: pbr(256, 256, plateFn((u, v) => boxHole(u < .5 ? .27 : .73, .55, .19, .24, .05)(u, v)), 3, C),
    fsteel: pbr(256, 512, atlas(steelTop, under(0)), 3, C),
    fteak: pbr(256, 512, atlas(teakTop, under(1)), 2, C),
    fcarpet: pbr(256, 512, atlas(carpetTop, under(1)), 2, C),
    wall: pbr(256, 256, wallFn(), 2, C), walldoor: pbr(256, 256, wallFn(doorHole), 2, C),
    bulk: pbr(256, 256, bulkFn(), 3, C), bulkdoor: pbr(256, 256, bulkFn(doorHole), 3, C),
    red: pbr(256, 256, paintFn(176, 34, 28), 3), yellow: pbr(256, 256, paintFn(236, 168, 24), 3), teal: pbr(256, 256, paintFn(22, 120, 124), 3),
    white: pbr(256, 256, paintFn(222, 218, 208, .8), 3), dark: pbr(256, 256, paintFn(44, 46, 52, .8), 3), orange: pbr(256, 256, paintFn(226, 92, 22), 3), violet: pbr(256, 256, paintFn(84, 50, 128), 3),
    steel: pbr(256, 256, metalFn(196, 200, 206, .26), 2), brass: pbr(256, 256, metalFn(222, 166, 82, .24), 2), copper: pbr(256, 256, metalFn(208, 118, 80, .28), 2),
    concrete: pbr(512, 512, concreteFn, 2), corr: pbr(256, 256, corrFn, 2), bale: pbr(256, 256, baleFn, 2),
    grime: pbr(256, 256, (u, v, o) => { const n = nz(u, v), n2 = nz(u * 4, v * 4), g = 255 - smooth(.5, .85, n) * 60 - n2 * 26; put(o, g, g * .98, g * .95); o.ro = .8 + n2 * .2; o.h = n2 * .25; }, 2),
  };
}

// ---- materials --------------------------------------------------------------
const uD = { value: new THREE.Vector4(60, 9, 5, 0) }, uLiv = { value: null };
const DEFORM = `
uniform vec4 uD;
vec3 dfm(vec3 p){
  float t=p.z/uD.x+.5,h=clamp(p.y/uD.y,0.,1.),s=clamp((t-.7)/.3,0.,1.),q=clamp((.1-t)/.1,0.,1.),b=1.-clamp(p.y/3.,0.,1.);
  p.x*=(1.-.93*pow(s+1e-5,mix(1.25,2.3,h)))*(1.-.22*q*q*(1.-h*.6))*(1.-.16*b*b);
  p.z+=s*s*h*uD.z; return p;
}`;
// JS twin of the shader deformation (ship space -> hull shape) and its inverse
function widthAt(y, z) {
  const t = z / uD.value.x + .5, h = clamp(y / uD.value.y, 0, 1), s = clamp((t - .7) / .3, 0, 1), q = clamp((.1 - t) / .1, 0, 1), b = 1 - clamp(y / 3, 0, 1);
  return (1 - .93 * Math.pow(s, lerp(1.25, 2.3, h))) * (1 - .22 * q * q * (1 - h * .6)) * (1 - .16 * b * b);
}
function rakeAt(y, z) { const s = clamp((z / uD.value.x + .5 - .7) / .3, 0, 1); return s * s * clamp(y / uD.value.y, 0, 1) * uD.value.z; }
function toWorld(p) { const f = widthAt(p.y, p.z), r = rakeAt(p.y, p.z); p.x *= f; p.z += r; p.y += BASE; return p; }
function toShip(p) { p.y -= BASE; const Z = p.z; let z = Z; if (Z > uD.value.x * .2) for (let i = 0; i < 7; i++) z = Z - rakeAt(p.y, z); p.z = z; p.x /= widthAt(p.y, z); return p; }

function patch(mat, o) {
  mat.onBeforeCompile = (sh) => {
    let v = sh.vertexShader, f = sh.fragmentShader, vh = '', fh = '';
    if (o.deform) {
      sh.uniforms.uD = uD; vh += DEFORM;
      v = v.replace('#include <project_vertex>', `vec4 shp=vec4(transformed,1.);
#ifdef USE_INSTANCING
shp=instanceMatrix*shp;
#endif
vec4 mvPosition=modelViewMatrix*vec4(dfm(shp.xyz),1.);gl_Position=projectionMatrix*mvPosition;`)
        .replace('#include <worldpos_vertex>', `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
vec4 worldPosition=modelMatrix*vec4(dfm(shp.xyz),1.);
#endif`)
        .replace('#include <defaultnormal_vertex>', `vec3 n0=objectNormal;vec3 p0=transformed0;
#ifdef USE_INSTANCING
n0=mat3(instanceMatrix)*n0;p0=(instanceMatrix*vec4(p0,1.)).xyz;
#endif
vec3 dc=dfm(p0),dX=dfm(p0+vec3(.05,0,0))-dc,dY=dfm(p0+vec3(0,.05,0))-dc,dZ=dfm(p0+vec3(0,0,.05))-dc;
vec3 transformedNormal=normalMatrix*normalize(n0.x*cross(dY,dZ)+n0.y*cross(dZ,dX)+n0.z*cross(dX,dY));`)
        .replace('#include <beginnormal_vertex>', 'vec3 transformed0=position;\n#include <beginnormal_vertex>');
    }
    if (o.livery) {
      sh.uniforms.uLiv = uLiv; vh += '\nattribute vec4 aLiv;attribute float aIn;varying vec3 vLiv;'; fh += '\nuniform sampler2D uLiv;varying vec3 vLiv;';
      v = v.replace('#include <uv_vertex>', '#include <uv_vertex>\nvLiv=vec3(aLiv.xy+uv*aLiv.zw,aIn);');
      f = f.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=mix(texture2D(uLiv,vLiv.xy).rgb,vec3(.42,.47,.43),vLiv.z);');
    }
    if (o.mr) {
      vh += '\nattribute vec3 aMR;varying vec3 vMR;'; fh += '\nvarying vec3 vMR;';
      v = v.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMR=aMR;');
      f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(vMR.y*roughnessFactor*1.15,.04,1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMR.x;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vMR.z;');
    }
    sh.vertexShader = v.replace('#include <common>', '#include <common>' + vh);
    sh.fragmentShader = f.replace('#include <common>', '#include <common>' + fh);
  };
  mat.customProgramCacheKey = () => (o.deform ? 'd' : '') + (o.livery ? 'l' : '') + (o.mr ? 'm' : '');
  return mat;
}
const std = (t, extra = {}) => new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, ...extra });
const depthMat = (t, alpha) => patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...(alpha ? { map: t.map, alphaTest: .5 } : {}) }), { deform: true });

// ---- geometry helpers -------------------------------------------------------
// chamfered box; every face maps 0..1 so the paint textures wear at real edges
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
const colTmp = new THREE.Color();
// Part list -> one merged geometry with vertex colour + (metal, rough, glow)
class Kit {
  constructor() { this.p = []; }
  add(g, x, y, z, col, me = 0, ro = .6, em = 0, rx = 0, ry = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new M4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); this.p.push([g, colTmp.set(col).clone(), me, ro, em]); return this;
  }
  b(w, h, d, x, y, z, ...m) { return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, ...m); }
  r(w, h, d, x, y, z, ...m) { return this.add(cbox(w, h, d), x, y, z, ...m); }
  c(r1, r2, h, x, y, z, ...m) { return this.add(new THREE.CylinderGeometry(r1, r2, h, 14), x, y, z, ...m); }
  s(r, x, y, z, ...m) { return this.add(new THREE.SphereGeometry(r, 14, 10), x, y, z, ...m); }
  t(r, w, x, y, z, ...m) { return this.add(new THREE.TorusGeometry(r, w, 8, 18), x, y, z, ...m); }
  done(centre = true) {
    let n = 0; for (const p of this.p) n += p[0].attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3), M = new Float32Array(n * 3); let o = 0;
    for (const [g, c, me, ro, em] of this.p) { const k = g.attributes.position.count; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); for (let i = o; i < o + k; i++) { C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; M[i * 3] = me; M[i * 3 + 1] = ro; M[i * 3 + 2] = em; } o += k; }
    const g = new THREE.BufferGeometry(), A = (a, s) => new THREE.BufferAttribute(a, s);
    g.setAttribute('position', A(P, 3)); g.setAttribute('normal', A(N, 3)); g.setAttribute('uv', A(U, 2)); g.setAttribute('color', A(C, 3)); g.setAttribute('aMR', A(M, 3));
    g.computeBoundingBox(); const c = g.boundingBox.getCenter(new V3()); if (centre) g.translate(-c.x, -c.y, -c.z); g.computeBoundingBox(); g.userData.c = c; return g;
  }
}
