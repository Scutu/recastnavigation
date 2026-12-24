'use strict';
// First-person devices and yard machines, built from chamfered, worn-paint parts.
let MAT = null;
function makeMats() {
  const s = (t, o) => std(TEX[t], o), P = (o) => new THREE.MeshStandardMaterial(o);
  MAT = {
    red: s('red'), yellow: s('yellow'), teal: s('teal'), white: s('white'), dark: s('dark'), orange: s('orange'), violet: s('violet'), steel: s('steel'), brass: s('brass'), copper: s('copper'),
    chrome: P({ color: '#e9edf2', metalness: 1, roughness: .09 }), rubber: P({ color: '#16171a', roughness: .72, normalMap: TEX.grime.normalMap }), glove: P({ color: '#c79b58', roughness: .95, map: TEX.grime.map, normalMap: TEX.grime.normalMap }), sleeve: P({ color: '#ef6a1f', roughness: .9, map: TEX.grime.map }), reflect: P({ color: '#dfe6e6', roughness: .25, metalness: .6 }),
    glass: P({ color: '#a9d6e4', roughness: .05, metalness: .1, transparent: true, opacity: .28 }),
    cyan: P({ color: '#0a2a33', emissive: '#28e0ff', emissiveIntensity: 2.4 }), hot: P({ color: '#301000', emissive: '#ff7a1f', emissiveIntensity: 2.2 }), green: P({ color: '#02200a', emissive: '#48ff80', emissiveIntensity: 1.8 }), redled: P({ color: '#200', emissive: '#ff2a1a', emissiveIntensity: 2.4 }), purple: P({ color: '#12001f', emissive: '#a03cff', emissiveIntensity: 2.2 }),
    void: new THREE.MeshBasicMaterial({ color: '#020004' }), duck: P({ color: '#ffd21f', roughness: .32 }), beak: P({ color: '#f07a18', roughness: .4 }),
    flame: new THREE.MeshBasicMaterial({ color: '#6cc8ff', transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false }), flame2: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  for (const k in MAT) if (MAT[k].isMeshStandardMaterial) { MAT[k].envMapIntensity = ['steel', 'brass', 'copper', 'chrome'].includes(k) ? 2 : 1.35; if (MAT[k].normalMap) MAT[k].normalScale.setScalar(.45); }
}
class Dev { // small scene-graph builder
  constructor() { this.g = new THREE.Group(); this.cur = this.g; }
  in(name) { const n = new THREE.Group(); this.g.add(n); this.g.userData[name] = n; this.cur = n; return this; }
  m(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, typeof mat === 'string' ? MAT[mat] : mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); this.cur.add(m); this.last = m; return this; }
  box(w, h, d, mat, x, y, z, ...r) { return this.m(cbox(w, h, d, Math.min(w, h, d) * .11), mat, x, y, z, ...r); }
  cyl(a, b, h, mat, x, y, z, ...r) { return this.m(new THREE.CylinderGeometry(a, b, h, 28), mat, x, y, z, ...r); }
  // cylinder pointing along -z (forward)
  fwd(a, b, h, mat, x, y, z) { return this.cyl(a, b, h, mat, x, y, z, -Math.PI / 2); }
  lathe(pts, mat, x, y, z, ...r) { return this.m(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 32), mat, x, y, z, ...r); }
  tor(r, w, mat, x, y, z, ...ro) { return this.m(new THREE.TorusGeometry(r, w, 10, 32), mat, x, y, z, ...ro); }
  sph(r, mat, x, y, z) { return this.m(new THREE.SphereGeometry(r, 24, 16), mat, x, y, z); }
  bolt(x, y, z, r = .012, ...ro) { return this.m(new THREE.CylinderGeometry(r, r * 1.1, r * .9, 6), 'steel', x, y, z, ...ro).m(new THREE.CylinderGeometry(r * 1.55, r * 1.55, r * .3, 16), 'chrome', x, y, z, ...ro); }
  tube(pts, r, mat) { return this.m(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), 28, r, 10), mat); }
  // rubber bellows along -z
  bellows(r, len, n, x, y, z) { const p = []; for (let i = 0; i <= n * 4; i++) { const a = i / (n * 4), w = [0, .75, 1, .75][i % 4]; p.push([r * (.8 + .2 * w), a * len]); } return this.lathe(p, 'rubber', x, y, z, -Math.PI / 2); }
  label(w, h, draw, x, y, z, ...r) { const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 * h / w); draw(c.getContext('2d'), c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return this.m(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .5, metalness: .1, polygonOffset: true, polygonOffsetFactor: -2 }), x, y, z, ...r); }
  hand(x, y, z, rx = 0, ry = 0, rz = 0) { // gloved fist around a grip
    const g = new THREE.Group(), o = this.cur; g.position.set(x, y, z); g.rotation.set(rx, ry, rz); o.add(g); this.cur = g;
    this.box(.085, .1, .1, 'glove', 0, 0, .015); for (let i = 0; i < 4; i++) this.m(new THREE.CapsuleGeometry(.0165, .055, 4, 8), 'glove', -.012, .038 - i * .026, -.045, 0, 0, Math.PI / 2 + .1); this.m(new THREE.CapsuleGeometry(.018, .05, 4, 8), 'glove', -.045, .045, .0, .9, 0, .3);
    this.m(new THREE.CylinderGeometry(.05, .058, .06, 18), 'rubber', .01, -.02, .085, Math.PI / 2 - .2).m(new THREE.CylinderGeometry(.056, .085, .42, 18), 'sleeve', .03, -.075, .3, Math.PI / 2 - .25).m(new THREE.CylinderGeometry(.066, .07, .035, 18), 'reflect', .025, -.055, .22, Math.PI / 2 - .25); this.cur = o; return this;
  }
}
const stencil = (txt, col = '#f3efe4', bg) => (x, w, h) => { if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = h * .8; do { x.font = `${s}px "Saira Stencil One", Impact, sans-serif`; s *= .94; } while (x.measureText(txt).width > w * .92); x.fillText(txt, w / 2, h * .54); x.globalCompositeOperation = 'destination-out'; const R = rng(5); for (let i = 0; i < 26; i++) { x.globalAlpha = .5; x.fillRect(R() * w, R() * h, R() * 14, R() * 3); } };
const hazard = (x, w, h) => { x.fillStyle = '#f0b51d'; x.fillRect(0, 0, w, h); x.fillStyle = '#17181a'; for (let i = -h; i < w + h; i += 44) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + 22, h); x.lineTo(i + 22 + h, 0); x.lineTo(i + h, 0); x.fill(); } };

const DEVICES = {
  torch() {
    const d = new Dev(); // cutting torch: brass mixer, twin gas tubes, bent copper tip
    d.fwd(.03, .034, .3, 'dark', 0, -.01, .06).box(.05, .16, .06, 'red', 0, -.08, .1, .25); for (let i = 0; i < 7; i++) d.tor(.034, .005, 'rubber', 0, -.01, -.05 + i * .035);
    d.fwd(.038, .038, .09, 'brass', 0, 0, -.14).box(.075, .06, .07, 'brass', 0, 0, -.2).fwd(.012, .012, .42, 'steel', -.02, .018, -.44).fwd(.012, .012, .42, 'steel', .02, .018, -.44).fwd(.01, .01, .4, 'copper', 0, -.016, -.43);
    d.box(.07, .05, .05, 'brass', 0, .005, -.65).bolt(.036, .0, -.2, .01, 0, 0, -Math.PI / 2).bolt(-.036, .0, -.2, .01, 0, 0, Math.PI / 2);
    d.cyl(.026, .026, .022, 'red', .062, 0, -.2, 0, 0, Math.PI / 2).cyl(.026, .026, .022, 'teal', -.062, 0, -.2, 0, 0, Math.PI / 2);
    d.tube([[0, 0, -.66], [0, .004, -.72], [0, -.02, -.79], [0, -.06, -.83]], .017, 'copper').lathe([[.012, 0], [.026, .01], [.026, .05], [.02, .09]], 'brass', 0, -.1, -.865, .95);
    d.tube([[-.02, -.01, .2], [-.03, -.1, .38], [-.16, -.35, .5], [-.4, -.6, .5]], .014, 'rubber').tube([[.02, -.01, .2], [.05, -.1, .36], [.0, -.4, .5], [-.2, -.7, .5]], .014, 'red');
    d.fwd(.036, .036, .05, 'chrome', .0, .05, -.12).label(.05, .05, (x, w, h) => { x.fillStyle = '#f6f3ea'; x.beginPath(); x.arc(w / 2, h / 2, w / 2, 0, 7); x.fill(); x.strokeStyle = '#c22'; x.lineWidth = 16; x.beginPath(); x.arc(w / 2, h / 2, w * .36, 0, 1.4); x.stroke(); x.strokeStyle = '#111'; x.lineWidth = 9; x.beginPath(); x.moveTo(w / 2, h / 2); x.lineTo(w * .75, h * .3); x.stroke(); }, 0, .05, -.094);
    d.hand(0, -.05, .1, .2, 0, 0).in('flame'); d.cur.position.set(0, -.105, -.875); d.cur.rotation.x = -.75; d.m(new THREE.ConeGeometry(.02, .22, 14), 'flame', 0, 0, -.11, -Math.PI / 2).m(new THREE.ConeGeometry(.009, .1, 10), 'flame2', 0, 0, -.05, -Math.PI / 2); d.cur.visible = false;
    d.g.userData.muzzle = new V3(0, -.12, -.93); return d.g;
  },
  punch() {
    const d = new Dev(); // NYRKKI-3000: hydraulic ram, inspired by the player's reference picture
    d.box(.3, .26, .52, 'red', 0, -.04, .12).box(.24, .06, .4, 'red', 0, .115, .12).box(.33, .1, .16, 'dark', 0, -.16, .2).box(.06, .3, .3, 'red', -.17, -.02, -.02).box(.06, .3, .3, 'red', .17, -.02, -.02);
    for (const s of [-1, 1]) { for (const [y, z] of [[.09, -.13], [-.13, -.13], [.09, .09], [-.13, .09]]) d.bolt(s * .202, y, z, .017, 0, 0, -s * Math.PI / 2); d.tube([[s * .12, .15, .3], [s * .2, .2, .1], [s * .18, .12, -.18], [s * .1, .06, -.24]], .017, 'rubber').fwd(.028, .028, .05, 'brass', s * .1, .07, -.2); }
    for (const [x, z] of [[-.09, 0], [.09, 0], [-.09, .25], [.09, .25]]) d.bolt(x, .148, z, .014);
    d.fwd(.155, .155, .1, 'dark', 0, -.02, -.18).bellows(.145, .2, 5, 0, -.02, -.22).fwd(.165, .165, .02, 'steel', 0, -.02, -.235);
    d.cyl(.026, .026, .2, 'chrome', -.13, .17, .12, Math.PI / 2).cyl(.032, .032, .04, 'brass', -.13, .17, .22, Math.PI / 2).box(.05, .05, .3, 'steel', 0, .175, .1).label(.2, .06, stencil('NYRKKI-3000'), -.202, .02, .14, 0, -Math.PI / 2).label(.22, .05, hazard, 0, .1465, -.06, -Math.PI / 2).label(.2, .07, stencil('3000'), 0, .1466, .27, -Math.PI / 2, 0, 0);
    d.cyl(.03, .03, .012, 'redled', .08, .15, .13).cyl(.03, .03, .012, 'green', -.08, .15, .13);
    d.hand(.16, -.24, .28, .1, .1, 0).in('ram');
    d.fwd(.07, .07, .34, 'chrome', 0, -.02, -.34).lathe([[.0, 0], [.17, 0], [.182, .015], [.182, .1], [.165, .115], [.12, .12], [.11, .1], [0, .1]], 'steel', 0, -.02, -.44, -Math.PI / 2).fwd(.105, .105, .05, 'rubber', 0, -.02, -.555);
    d.box(.17, .15, .13, 'steel', 0, -.02, -.63); for (let i = 0; i < 4; i++) d.box(.04, .066, .1, 'steel', -.066 + i * .044, .02, -.71).box(.04, .05, .06, 'steel', -.066 + i * .044, -.035, -.7); d.box(.055, .05, .13, 'steel', -.1, -.07, -.66, 0, .4);
    d.g.userData.muzzle = new V3(0, -.02, -.75); return d.g;
  },
  vac() {
    const d = new Dev(); // scrap hoover: tank with visible contents, corrugated intake, flared mouth
    d.box(.26, .2, .34, 'teal', 0, -.06, .16).box(.2, .05, .26, 'teal', 0, .06, .16).box(.3, .07, .12, 'dark', 0, -.17, .2).fwd(.105, .105, .24, 'glass', 0, .16, .1).fwd(.112, .112, .035, 'brass', 0, .16, -.03).fwd(.112, .112, .035, 'brass', 0, .16, .23).fwd(.07, .11, .05, 'steel', 0, .16, .27);
    d.bellows(.1, .3, 9, 0, -.03, -.0).lathe([[.085, 0], [.1, .03], [.1, .09], [.2, .26], [.215, .27], [.215, .3], [.195, .3], [.09, .11]], 'yellow', 0, -.03, -.3, -Math.PI / 2).tor(.208, .012, 'rubber', 0, -.03, -.59);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; d.bolt(Math.cos(a) * .115, -.03 + Math.sin(a) * .115, -.37, .011, -Math.PI / 2); } for (const s of [-1, 1]) { for (const z of [.04, .28]) d.bolt(s * .132, -.02, z, .013, 0, 0, -s * Math.PI / 2); d.tube([[s * .1, .14, .26], [s * .19, .05, .24], [s * .16, -.02, .05], [s * .09, -.03, -.06]], .018, 'rubber'); }
    d.label(.2, .06, stencil('IMURI XL'), -.1315, -.07, .16, 0, -Math.PI / 2).label(.16, .035, hazard, 0, .0862, .16, -Math.PI / 2).hand(.13, -.23, .26, .1, .1, 0);
    d.in('fan').cur.position.set(0, -.03, -.4); for (let i = 0; i < 6; i++) d.box(.13, .012, .045, 'steel', Math.cos(i * 1.047) * .06, Math.sin(i * 1.047) * .06, 0, .6, 0, i * 1.047); d.fwd(.03, .03, .05, 'red', 0, 0, 0);
    d.in('junk').cur.position.set(0, .16, .1); const R = rng(4); for (let i = 0; i < 14; i++) d.box(.03, .03, .03, ['steel', 'red', 'brass', 'orange', 'white'][i % 5], (R() - .5) * .12, (R() - .5) * .12, (R() - .5) * .18, R() * 3, R() * 3); d.g.userData.muzzle = new V3(0, -.03, -.62); return d.g;
  },
  bomb() {
    const d = new Dev(); // shaped charge in one hand
    d.lathe([[0, 0], [.15, 0], [.165, .015], [.165, .05], [.13, .1], [.07, .12], [0, .125]], 'orange', 0, .0, -.3, -Math.PI / 2 + .25).tor(.166, .014, 'rubber', 0, .008, -.315, .25).box(.12, .07, .05, 'dark', 0, .035, -.17, .25);
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + .5; d.bolt(Math.cos(a) * .145, Math.sin(a) * .145 + .012, -.25, .012, Math.PI / 2 + .25); } for (let i = 0; i < 3; i++) d.cyl(.025, .025, .12, 'red', -.06 + i * .06, -.05, -.19, 0, 0, Math.PI / 2);
    d.tube([[-.05, .03, -.15], [-.1, .1, -.18], [-.12, .04, -.24]], .007, 'red').tube([[.05, .03, -.15], [.11, .08, -.2], [.12, -.02, -.24]], .007, 'yellow').label(.1, .05, (x, w, h) => { x.fillStyle = '#1b0503'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff4a2a'; x.font = `bold ${h * .8}px monospace`; x.textAlign = 'center'; x.fillText('00:03', w / 2, h * .8); }, 0, .043, -.143, .25).hand(.13, -.1, -.13, .5, .3, .4);
    d.in('led').m(new THREE.SphereGeometry(.014, 12, 8), 'redled', .045, .085, -.15); d.g.userData.muzzle = new V3(0, 0, -.4); return d.g;
  },
  laser() {
    const d = new Dev(); // VALOSAHA 9000
    d.box(.2, .18, .5, 'white', 0, -.04, .12).box(.13, .05, .42, 'dark', 0, .07, .1).box(.22, .06, .2, 'dark', 0, -.14, .18); for (let i = 0; i < 9; i++) d.box(.24, .14, .012, 'steel', 0, -.03, -.02 + i * .03);
    d.fwd(.06, .075, .5, 'dark', 0, -.02, -.36).fwd(.045, .045, .56, 'chrome', 0, -.02, -.38); for (let i = 0; i < 4; i++) d.tor(.075, .012, 'cyan', 0, -.02, -.2 - i * .1).tor(.09, .009, 'steel', 0, -.02, -.25 - i * .1);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + Math.PI / 2; d.box(.02, .035, .5, 'white', Math.cos(a) * .1, -.02 + Math.sin(a) * .1, -.37, 0, 0, a - Math.PI / 2); } d.lathe([[.05, 0], [.07, .02], [.07, .06], [.05, .08], [.03, .05]], 'brass', 0, -.02, -.61, -Math.PI / 2).sph(.03, 'cyan', 0, -.02, -.64);
    d.fwd(.05, .05, .2, 'glass', 0, .13, .1).fwd(.022, .022, .18, 'cyan', 0, .13, .1).fwd(.055, .055, .02, 'brass', 0, .13, 0).fwd(.055, .055, .02, 'brass', 0, .13, .2).label(.2, .05, stencil('VALOSAHA', '#24303a'), -.1015, -.09, .2, 0, -Math.PI / 2);
    d.tube([[.08, .0, .3], [.16, .1, .2], [.12, .08, -.05], [.06, .02, -.14]], .015, 'orange').hand(.1, -.2, .26, .1, .1, 0); d.g.userData.muzzle = new V3(0, -.02, -.68); return d.g;
  },
  hole() {
    const d = new Dev(); // MUSTA AUKKO -PURKKI
    d.box(.22, .16, .34, 'violet', 0, -.1, .14).fwd(.12, .12, .06, 'brass', 0, -.02, -.06).fwd(.12, .12, .06, 'brass', 0, -.02, -.42); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78; d.fwd(.012, .012, .34, 'chrome', Math.cos(a) * .115, -.02 + Math.sin(a) * .115, -.24); }
    d.fwd(.1, .1, .3, 'glass', 0, -.02, -.24).lathe([[.11, 0], [.12, .02], [.15, .12], [.14, .13], [.1, .03]], 'brass', 0, -.02, -.44, -Math.PI / 2).box(.12, .06, .12, 'dark', 0, .0, .14).cyl(.03, .03, .03, 'purple', 0, .04, .14).bolt(.113, -.08, .05, .013, 0, 0, -Math.PI / 2).bolt(.113, -.08, .24, .013, 0, 0, -Math.PI / 2).bolt(-.113, -.08, .05, .013, 0, 0, Math.PI / 2).bolt(-.113, -.08, .24, .013, 0, 0, Math.PI / 2);
    d.label(.2, .05, stencil('ÄLÄ AVAA'), -.1115, -.11, .14, 0, -Math.PI / 2).tube([[.05, -.02, .28], [.17, .03, .2], [.15, .02, 0], [.09, .02, -.06]], .014, 'copper').hand(.12, -.22, .26, .1, .1, 0);
    d.in('core').cur.position.set(0, -.02, -.24); d.sph(.045, 'void').tor(.065, .006, 'purple').tor(.08, .004, 'purple', 0, 0, 0, 1.2).tor(.055, .004, 'cyan', 0, 0, 0, 0, 1.2); d.g.userData.muzzle = new V3(0, -.02, -.6); return d.g;
  },
  duck() {
    const d = new Dev(); // orbital duck remote
    d.box(.2, .07, .3, 'yellow', 0, -.05, -.1, .5).box(.17, .03, .2, 'dark', 0, -.015, -.12, .5).cyl(.045, .045, .03, 'redled', 0, .01, -.08, .5).tor(.05, .008, 'chrome', 0, .003, -.078, Math.PI / 2 + .5).label(.13, .05, stencil('ANKKA', '#ffd21f', '#1a1a1c'), 0, .057, -.17, -Math.PI / 2 + .5).cyl(.006, .008, .3, 'chrome', .08, .17, -.2); for (const x of [-.08, .08]) for (const z of [-.02, .12]) d.bolt(x, .0 - z * .5, -.03 - z * 1.0 + .04, .008, .5);
    d.hand(.1, -.12, -.02, .6, .3, .3).in('mini'); const k = DEVICES.duckBody(); k.scale.setScalar(.05); k.position.set(.08, .33, -.2); d.cur.add(k); d.g.userData.muzzle = new V3(0, .1, -.3); return d.g;
  },
  duckBody() { const d = new Dev(); d.sph(1, 'duck', 0, 0, 0); d.last.scale.set(1, .78, 1.3); d.sph(.62, 'duck', 0, 1.0, -.65).m(new THREE.ConeGeometry(.4, .9, 20), 'duck', 0, .35, 1.25, .9).sph(.5, 'duck', .85, .1, .15); d.last.scale.set(.4, .7, 1.4); d.sph(.5, 'duck', -.85, .1, .15); d.last.scale.set(.4, .7, 1.4); d.sph(.28, 'beak', 0, .9, -1.28); d.last.scale.set(1.1, .4, 1); for (const s of [-1, 1]) d.sph(.1, 'void', s * .3, 1.2, -1.14).sph(.035, 'reflect', s * .28, 1.24, -1.23); return d.g; },
  bot() {
    const d = new Dev(); d.box(1.1, .4, 1.5, 'orange', 0, .5, 0).box(.9, .16, .8, 'dark', 0, .76, .15).cyl(.26, .3, .28, 'white', 0, .94, -.15).sph(.12, 'cyan', 0, 1, -.42).box(1.3, .4, .12, 'yellow', 0, .3, -.95, -.2).label(1.26, .3, hazard, 0, .3, -1.03, -.2, Math.PI);
    for (const s of [-1, 1]) { d.box(.26, .42, 1.6, 'rubber', s * .62, .24, 0); for (const z of [-.55, 0, .55]) d.cyl(.17, .17, .06, 'steel', s * .76, .24, z, 0, 0, Math.PI / 2); for (const z of [-.6, .6]) d.bolt(s * .45, .71, z, .03); } d.label(.7, .2, stencil('ROUSKU'), 0, .845, .35, -Math.PI / 2).cyl(.02, .02, .5, 'chrome', .35, 1.0, .5).sph(.05, 'redled', .35, 1.27, .5).cyl(.45, .5, .12, 'red', 0, 1.14, -.15); return d.g;
  },
  drone() {
    const d = new Dev(); d.box(.5, .22, .7, 'yellow', 0, 0, 0).box(.36, .1, .4, 'dark', 0, .15, 0).sph(.13, 'cyan', 0, -.02, -.36).fwd(.03, .04, .35, 'brass', 0, -.2, -.35).box(.1, .16, .1, 'steel', 0, -.14, -.2).label(.3, .1, stencil('LK-1', '#222'), 0, .02, .352);
    for (const x of [-1, 1]) for (const z of [-1, 1]) d.box(.06, .05, .5, 'steel', x * .36, .04, z * .36, 0, x * z * .78).cyl(.06, .07, .14, 'dark', x * .52, .1, z * .52).tor(.26, .02, 'orange', x * .52, .14, z * .52, Math.PI / 2);
    d.in('rot'); for (const x of [-1, 1]) for (const z of [-1, 1]) d.box(.48, .008, .04, 'steel', x * .52, .18, z * .52); return d.g;
  },
  magnet() { const d = new Dev(); d.cyl(1.1, 1.25, .5, 'red', 0, 0, 0).cyl(1.05, 1.05, .12, 'steel', 0, -.3, 0).cyl(.35, .5, .3, 'dark', 0, .4, 0).tor(1.2, .06, 'yellow', 0, -.05, 0, Math.PI / 2); for (let i = 0; i < 8; i++) d.bolt(Math.cos(i * .785) * .85, .28, Math.sin(i * .785) * .85, .07); return d.g; },
  boots() { const d = new Dev(); for (const s of [-1, 1]) d.box(.16, .2, .2, 'brass', s * .14, .16, .06).box(.17, .1, .36, 'dark', s * .14, .05, -.03).box(.18, .04, .38, 'rubber', s * .14, -.01, -.03).cyl(.03, .04, .09, 'chrome', s * .14, .05, .19, Math.PI / 2).box(.18, .03, .21, 'red', s * .14, .2, .06); return d.g; },
  jet() { const d = new Dev(); d.box(.24, .34, .12, 'dark', 0, 0, 0).box(.18, .1, .16, 'yellow', 0, .1, .0).label(.18, .07, hazard, 0, -.05, .064); for (const s of [-1, 1]) d.cyl(.085, .085, .38, 'red', s * .17, .02, .02).sph(.085, 'red', s * .17, .21, .02).lathe([[.04, .06], [.05, .04], [.08, -.06], [.07, -.06], [.03, .04]], 'steel', s * .17, -.24, .02).tor(.088, .008, 'chrome', s * .17, .1, .02, Math.PI / 2).tube([[s * .1, .15, .08], [s * .15, .0, .14], [s * .17, -.15, .06]], .012, 'copper'); return d.g; },
  scan() { const d = new Dev(); d.box(.3, .22, .07, 'dark', 0, 0, 0).box(.34, .05, .09, 'orange', 0, .12, 0).box(.34, .05, .09, 'orange', 0, -.12, 0).label(.26, .17, (x, w, h) => { x.fillStyle = '#04140c'; x.fillRect(0, 0, w, h); ['#3bd16f', '#3bd16f', '#e8c23a', '#ef7a28', '#ee3325', '#e8c23a', '#3bd16f'].forEach((c, i) => { x.fillStyle = c; x.fillRect(14 + i * 33, h - 20 - [60, 80, 95, 120, 140, 90, 50][i], 26, [60, 80, 95, 120, 140, 90, 50][i]); }); }, 0, 0, .037).cyl(.01, .01, .16, 'chrome', .13, .2, 0); return d.g; },
  helmet() { const d = new Dev(); d.m(new THREE.SphereGeometry(.2, 32, 16, 0, 7, 0, Math.PI / 2), 'yellow').box(.05, .03, .4, 'yellow', 0, .2, 0).cyl(.24, .245, .02, 'yellow', 0, 0, -.02).cyl(.05, .05, .05, 'steel', 0, .1, .2, Math.PI / 2 - .3).cyl(.04, .04, .02, 'cyan', 0, .11, .235, Math.PI / 2 - .3); return d.g; },
  glove() { const d = new Dev(); d.hand(0, 0, 0).tor(.068, .012, 'brass', .02, -.045, .17, -.25).box(.09, .03, .06, 'steel', 0, .06, .02); return d.g; },
  scale() { const d = new Dev(); d.box(.5, .07, .36, 'steel', 0, -.12, 0).cyl(.03, .03, .4, 'brass', 0, .1, -.12).box(.3, .2, .06, 'brass', 0, .28, -.1).label(.26, .14, (x, w, h) => { x.fillStyle = '#0b1d10'; x.fillRect(0, 0, w, h); x.fillStyle = '#5dff8e'; x.font = `bold ${h * .7}px monospace`; x.textAlign = 'center'; x.fillText('€€€', w / 2, h * .74); }, 0, .28, -.068).box(.16, .12, .14, 'red', -.08, -.02, 0, 0, .3).box(.1, .1, .1, 'orange', .12, -.03, .05, 0, .8); return d.g; },
  till() { const d = new Dev(); d.box(.42, .14, .36, 'red', 0, -.1, 0).box(.38, .16, .2, 'red', 0, .04, -.06, -.3).box(.24, .11, .08, 'brass', 0, .2, -.1); for (let i = 0; i < 9; i++) d.cyl(.02, .02, .03, 'white', -.08 + (i % 3) * .08, .06 - (i / 3 | 0) * .012, .02 + (i / 3 | 0) * .05, .5); d.label(.2, .08, stencil('1000€', '#5dff8e', '#0b1d10'), 0, .2, -.058); return d.g; },
  gate() { const d = new Dev(); d.box(.6, .3, .4, 'yellow', 0, -.05, 0).cyl(.09, .09, .5, 'steel', -.1, .14, 0, 0, 0, Math.PI / 2).cyl(.09, .09, .5, 'steel', .02, .14, .15, 0, 0, Math.PI / 2).label(.56, .1, hazard, 0, -.12, .202).label(.4, .12, stencil('MYYNTI', '#222'), 0, .0, .202); for (let i = 0; i < 8; i++) d.box(.03, .06, .03, 'steel', -.28 + i * .07, .23, 0); return d.g; },
};
function thumbs(renderer, env) { // product shots for the shop and the tool belt
  const out = {}, sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .01, 50), key = new THREE.DirectionalLight('#fff2de', 3.2), rim = new THREE.DirectionalLight('#8fc8ff', 2.2); key.position.set(-2, 3, 2.5); rim.position.set(3, 1, -3); sc.add(key, rim); sc.environment = env;
  const old = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(220, 220, false); renderer.setClearColor(0, 0);
  for (const k of ['torch', 'punch', 'vac', 'bomb', 'laser', 'hole', 'duck', 'bot', 'drone', 'magnet', 'boots', 'jet', 'scan', 'helmet', 'glove', 'scale', 'till', 'gate']) {
    const g = DEVICES[k](), bx = new THREE.Box3(), hand = []; g.traverse(o => { if (o.isMesh && (o.material === MAT.sleeve || o.material === MAT.reflect || (k !== 'glove' && o.material === MAT.glove))) { o.visible = false; } }); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && o.visible && !(k === 'torch' && o.geometry.type === 'TubeGeometry')) bx.expandByObject(o); });
    const c = bx.getCenter(new V3()), r = bx.getSize(new V3()).length() / 2; const dir = new V3(...(['scan', 'scale', 'till', 'gate', 'boots', 'jet'].includes(k) ? [.5, .45, 1] : [-1, .55, -.42])).normalize(); cam.position.copy(c).addScaledVector(dir, r / Math.sin(.235) * .82); cam.lookAt(c); sc.add(g); renderer.clear(); renderer.render(sc, cam); out[k] = renderer.domElement.toDataURL('image/png'); sc.remove(g);
  }
  renderer.setPixelRatio(old); return out;
}
