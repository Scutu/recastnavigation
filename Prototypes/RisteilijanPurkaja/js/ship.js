'use strict';
// Panel kinds, furniture catalogue, ship generator and the structural solver.
const T = .14;
function panelGeo(type) { // type 0 floor, 1 wall
  const g = new THREE.BoxGeometry(type ? CELL : CELL, type ? CELL : T, type ? T : CELL).toNonIndexed(), uv = g.attributes.uv, n = g.attributes.normal, inn = new Float32Array(uv.count);
  for (let i = 0; i < uv.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz_ = n.getZ(i);
    if (type) { if (Math.abs(nz_) < .5) uv.setXY(i, uv.getX(i) * .01 + .004, .2 + uv.getY(i) * .2); if (nz_ < -.5) { uv.setX(i, 1 - uv.getX(i)); inn[i] = 1; } if (Math.abs(nz_) < .5) inn[i] = .5; }
    else { if (Math.abs(ny) < .5) uv.setXY(i, uv.getX(i), .004 + uv.getY(i) * .01); else uv.setY(i, uv.getY(i) * .49 + (ny > 0 ? .005 : .505)); if (ny > -.5) inn[i] = 1; }
  }
  g.setAttribute('aIn', new THREE.BufferAttribute(inn, 1)); g.computeBoundingBox(); return g;
}
const WHITE = '#eceae4', STEEL = '#9aa0a6', GOLD = '#d9a441', WOOD = '#7a4a2a', DARK = '#26282c';
// name, value €, mass kg, shape
const PK = {
  hull: ['Kylkilevy', 42, 900], keel: ['Pohjalevy', 48, 1100], port: ['Ikkunalevy', 40, 750], wind: ['Ikkunaseinä', 36, 500], balc: ['Parveke', 62, 800],
  fsteel: ['Kansilevy', 36, 800], fteak: ['Teak-kansi', 52, 600], fcarpet: ['Hyttikansi', 28, 500], wall: ['Väliseinä', 18, 180], walldoor: ['Oviseinä', 20, 160], bulk: ['Laipio', 34, 700], bulkdoor: ['Laipio-ovi', 36, 650], rail: ['Kaide', 16, 90],
};
const HARD = { hull: 1.25, keel: 1.4, port: 1.1, bulk: 1, bulkdoor: 1, wall: .45, walldoor: .45, rail: .4, wind: .8, balc: 1.1, fsteel: 1, fteak: .9, fcarpet: .75 };
const IK = {
  bed: ['Hytin sänky', 45, 60, 0, k => k.b(1.7, .3, 2, 0, .2, 0, WOOD, 0, .5).b(1.6, .22, 1.9, 0, .46, 0, '#f2efe8', 0, .95).b(1.62, .1, 1.1, 0, .56, .4, '#8d2536', 0, .95).b(.6, .14, .36, -.38, .62, -.7, '#fff', 0, .95).b(.6, .14, .36, .38, .62, -.7, '#fff', 0, .95).b(1.75, 1.05, .1, 0, .52, -1.02, WOOD, 0, .4)],
  sofa: ['Sohva', 55, 50, 0, k => { k.b(2, .32, .85, 0, .28, 0, '#1f5f63', 0, .9).b(2, .6, .22, 0, .7, -.36, '#1f5f63', 0, .9); for (const s of [-1, 1]) k.b(.2, .5, .85, s * .98, .5, 0, '#174a4e', 0, .9).b(.86, .14, .7, s * .44, .5, .05, '#2b7a7f', 0, .9).c(.03, .03, .14, s * .85, .07, .3, GOLD, 1, .3); }],
  chair: ['Ravintolatuoli', 14, 8, 0, k => { k.b(.46, .07, .46, 0, .46, 0, '#96293a', 0, .9).b(.44, .55, .06, 0, .8, -.22, '#96293a', 0, .9); for (const x of [-1, 1]) for (const z of [-1, 1]) k.c(.02, .02, .46, x * .19, .23, z * .19, GOLD, 1, .3); }],
  table: ['Ravintolapöytä', 26, 25, 0, k => k.c(.62, .62, .05, 0, .76, 0, '#f4f1ea', 0, .8).c(.05, .05, .72, 0, .38, 0, STEEL, 1, .3).c(.3, .34, .05, 0, .03, 0, STEEL, 1, .35).c(.12, .1, .02, .25, .8, .1, '#fff', 0, .2).c(.04, .03, .14, -.1, .86, -.15, '#b9d8df', .2, .1)],
  tv: ['Taulu-TV', 80, 12, 0, k => k.b(1.3, .76, .06, 0, .9, 0, DARK, .3, .3).b(1.22, .68, .02, 0, .9, .035, '#3d7fb8', 0, .1, .7).c(.03, .03, .5, 0, .3, 0, DARK, .5, .4).b(.6, .04, .3, 0, .03, 0, DARK, .5, .4)],
  wardrobe: ['Vaatekaappi', 40, 70, 0, k => k.b(1.1, 2, .6, 0, 1, 0, WOOD, 0, .45).b(.5, 1.85, .03, -.27, 1, .31, '#93603a', 0, .4).b(.5, 1.85, .03, .27, 1, .31, '#93603a', 0, .4).b(.03, .3, .05, -.05, 1, .34, GOLD, 1, .25).b(.03, .3, .05, .05, 1, .34, GOLD, 1, .25)],
  toilet: ['Vakuumi-WC', 32, 30, 0, k => k.c(.2, .14, .4, 0, .2, 0, '#fff', 0, .12).c(.24, .22, .07, 0, .43, .02, '#fff', 0, .1).b(.44, .42, .18, 0, .62, -.24, '#fff', 0, .12).c(.035, .035, .02, 0, .84, -.24, STEEL, 1, .2)],
  lamp: ['Kattokruunu', 95, 20, 0, k => { k.c(.02, .02, .5, 0, .75, 0, GOLD, 1, .2).t(.42, .025, 0, .45, 0, GOLD, 1, .2, 0, Math.PI / 2); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.s(.075, Math.cos(a) * .42, .4, Math.sin(a) * .42, '#fff0c4', 0, .1, 1.6); } k.s(.13, 0, .34, 0, '#fff0c4', 0, .1, 1.4); }],
  slot: ['Peliautomaatti', 160, 90, 0, k => k.r(.75, 1.1, .7, 0, .55, 0, '#a01f4a', .4, .3).r(.75, .75, .4, 0, 1.45, -.12, '#a01f4a', .4, .3).b(.6, .42, .03, 0, 1.45, .09, '#ffd35c', 0, .2, 1.3).b(.16, .24, .04, -.2, 1.45, .1, '#fff', 0, .3, .9).b(.16, .24, .04, 0, 1.45, .1, '#fff', 0, .3, .9).b(.16, .24, .04, .2, 1.45, .1, '#fff', 0, .3, .9).b(.65, .05, .3, 0, 1.08, .24, GOLD, 1, .2, 0, .3).c(.02, .02, .5, .44, 1.25, 0, STEEL, 1, .2).s(.06, .44, 1.52, 0, '#e02020', 0, .15).b(.7, .16, .1, 0, 1.92, 0, '#51e0ff', 0, .3, 1.5)],
  roulette: ['Rulettipöytä', 260, 140, 0, k => k.b(2.4, .16, 1.2, 0, .82, 0, WOOD, 0, .3).b(2.25, .02, 1.05, 0, .91, 0, '#136b3c', 0, .95).c(.42, .42, .08, -.72, .95, 0, WOOD, 0, .25).c(.34, .3, .05, -.72, .99, 0, '#b52020', .2, .3).c(.05, .08, .16, -.72, 1.06, 0, GOLD, 1, .15).b(.3, .8, .8, -.7, .4, 0, WOOD, 0, .4).b(.3, .8, .8, .7, .4, 0, WOOD, 0, .4)],
  piano: ['Flyygeli', 420, 350, 0, k => { k.r(1.5, .34, 1.7, 0, .85, 0, '#0c0c0e', .1, .06).b(1.4, .05, .3, 0, .82, 1, '#f5f2ea', 0, .3).b(1.5, .04, 1.4, .3, 1.42, -.1, '#0c0c0e', .1, .06, 0, 0, 0, .7); for (let i = 0; i < 14; i++) k.b(.04, .03, .17, -.6 + i * .092, .86, .95, '#111', 0, .3); for (const p of [[-.6, .7], [.6, .7], [0, -.7]]) k.c(.07, .04, .7, p[0], .35, p[1], '#0c0c0e', .1, .1); }],
  speaker: ['PA-kaiutin', 120, 45, 0, k => k.b(.7, 1.6, .6, 0, .8, 0, '#17181a', 0, .8).c(.27, .2, .05, 0, .45, .31, '#33363b', .2, .5, 0, Math.PI / 2).c(.27, .2, .05, 0, 1.02, .31, '#33363b', .2, .5, 0, Math.PI / 2).s(.09, 0, .45, .31, '#0b0b0c', 0, .3).s(.09, 0, 1.02, .31, '#0b0b0c', 0, .3).b(.4, .12, .03, 0, 1.45, .31, STEEL, 1, .3)],
  disco: ['Diskopallo', 220, 15, 0, k => k.add(new THREE.IcosahedronGeometry(.42, 2), 0, .42, 0, '#e8eef5', 1, .06).c(.02, .02, .4, 0, 1, 0, STEEL, 1, .3)],
  stove: ['Laivakeittiön liesi', 130, 120, 0, k => { k.r(1.2, .88, .8, 0, .44, 0, '#c4c8cc', 1, .3).b(1, .5, .03, 0, .4, .41, '#1a1b1d', .3, .15); for (const x of [-.3, .3]) for (const z of [-.18, .18]) k.c(.15, .15, .03, x, .9, z, '#17181a', .4, .5); for (let i = 0; i < 5; i++) k.c(.03, .03, .05, -.4 + i * .2, .76, .42, '#17181a', .2, .4, 0, Math.PI / 2); }],
  fridge: ['Kylmäkaappi', 110, 100, 0, k => k.r(.95, 2, .8, 0, 1, 0, '#d2d6da', 1, .28).b(.03, .7, .06, -.36, 1.2, .43, '#55595e', 1, .3).b(.9, .01, .02, 0, .7, .405, '#333', 0, .5)],
  barrel: ['Öljytynnyri', 24, 40, 0, k => k.c(.3, .3, .9, 0, .45, 0, '#245a9c', .5, .45).t(.3, .018, 0, .3, 0, '#1b4676', .5, .4, 0, Math.PI / 2).t(.3, .018, 0, .6, 0, '#1b4676', .5, .4, 0, Math.PI / 2).c(.04, .04, .03, .15, .91, 0, STEEL, 1, .3)],
  crate: ['Rahtilaatikko', 30, 50, 0, k => { k.b(1, 1, 1, 0, .5, 0, '#b1824c', 0, .85); for (const s of [-1, 1]) for (const y of [.07, .93]) k.b(1.05, .12, .05, 0, y, s * .51, '#8d6236', 0, .85).b(.05, .12, 1.05, s * .51, y, 0, '#8d6236', 0, .85); }],
  gas: ['Kaasupullo', 20, 35, 0, k => k.c(.2, .2, 1.1, 0, .55, 0, '#c22a1d', .3, .35).s(.2, 0, 1.1, 0, '#c22a1d', .3, .35).c(.05, .05, .16, 0, 1.34, 0, GOLD, 1, .3).b(.3, .1, .02, 0, .75, .2, '#ffd21c', 0, .5)],
  engine: ['Dieselmoottori', 950, 9000, 3, k => { k.r(1.7, 1.3, 4, 0, .75, 0, '#5d7f74', .4, .4).r(1.1, .5, 3.7, 0, 1.6, 0, '#486359', .4, .4); for (let i = 0; i < 6; i++) k.c(.2, .2, .5, -.45, 1.95, -1.5 + i * .6, STEEL, 1, .3).c(.2, .2, .5, .45, 1.95, -1.5 + i * .6, STEEL, 1, .3).c(.05, .05, .9, .9, 1.3, -1.5 + i * .6, '#c9824a', 1, .25); k.c(.2, .2, 3.8, 0, 2.3, 0, '#b8bcc0', 1, .3, 0, Math.PI / 2).c(.6, .6, .2, 0, .8, 2.1, '#d59a2a', .5, .35, 0, Math.PI / 2); }],
  boiler: ['Höyrykattila', 480, 4000, 2, k => { k.c(.95, .95, 2.4, 0, 1.05, 0, '#87603f', .6, .45, 0, 0, 0, Math.PI / 2); for (const x of [-1, 0, 1]) k.t(.96, .04, x * .8, 1.05, 0, GOLD, 1, .3, 0, 0, Math.PI / 2); k.c(.15, .15, .8, .4, 2.2, 0, STEEL, 1, .3).b(.3, .5, 1.6, -.8, .2, 0, DARK, .4, .6).b(.3, .5, 1.6, .8, .2, 0, DARK, .4, .6).c(.14, .14, .06, 0, 1.4, .92, '#fff', 0, .2, .2, Math.PI / 2 - .4); }],
  gener: ['Generaattori', 360, 2500, 1.5, k => k.r(1.3, 1.1, 1.8, 0, .65, 0, '#d08b1e', .4, .4).c(.45, .45, .7, 0, .7, 1.1, STEEL, 1, .35, 0, Math.PI / 2).b(.9, .5, .04, 0, .75, -.92, '#222', .3, .4).b(.2, .1, .03, -.2, .85, -.95, '#4dff88', 0, .4, 1.2)],
  pipes: ['Putkinippu', 58, 200, .5, k => { ['#b8bcc0', '#c23b2a', '#c9824a', '#3b7d4d'].forEach((c, i) => k.c(.09, .09, 2.8, -.36 + i * .24, 2.5, 0, c, .8, .35, 0, Math.PI / 2)); k.b(1, .06, .08, 0, 2.38, -1, DARK, .5, .5).b(1, .06, .08, 0, 2.38, 1, DARK, .5, .5); }],
  hottub: ['Poreallas', 380, 400, 1, k => k.c(1.15, 1.1, .8, 0, .4, 0, WOOD, 0, .5).c(1.2, 1.2, .08, 0, .82, 0, '#e8e4da', 0, .2).c(1.0, 1.0, .04, 0, .85, 0, '#4fc4d8', .1, .05, .25)],
  deckchair: ['Aurinkotuoli', 16, 7, 0, k => { k.b(.6, .05, 1.25, 0, .34, .2, '#f7f5ee', 0, .8).b(.6, .05, .75, 0, .6, -.62, '#2d7fc1', 0, .8, 0, .9); for (const x of [-.28, .28]) k.b(.05, .34, .05, x, .17, .7, STEEL, .8, .4).b(.05, .34, .05, x, .17, -.35, STEEL, .8, .4); }],
  parasol: ['Aurinkovarjo', 28, 10, 0, k => k.c(.025, .025, 2.2, 0, 1.1, 0, WHITE, .3, .4).c(.03, 1.2, .45, 0, 2.2, 0, '#e25a2c', 0, .85).c(.25, .28, .1, 0, .05, 0, '#777', 0, .8)],
  palm: ['Muovipalmu', 34, 14, 0, k => { k.c(.28, .2, .45, 0, .22, 0, '#b5512f', 0, .7).c(.05, .08, 1.3, 0, 1.05, 0, '#81603b', 0, .9); for (let i = 0; i < 7; i++) { const a = i * .9; k.b(.2, .02, .95, Math.sin(a) * .42, 1.72, Math.cos(a) * .42, i & 1 ? '#2f7d3c' : '#3f9a48', 0, .7, 0, .45, a, 0); } }],
  statue: ['Kultainen kapteeni', 900, 300, 1, k => k.r(.9, .5, .9, 0, .25, 0, '#2a2622', 0, .15).c(.2, .26, .9, 0, .95, 0, GOLD, 1, .14).r(.62, .66, .34, 0, 1.6, 0, GOLD, 1, .14).s(.19, 0, 2.1, 0, GOLD, 1, .14).c(.25, .2, .12, 0, 2.27, 0, GOLD, 1, .14).b(.13, .6, .14, .4, 1.75, .12, GOLD, 1, .14, 0, -.9).b(.13, .6, .14, -.38, 1.5, 0, GOLD, 1, .14)],
  safe: ['Kassakaappi', 650, 500, 1.5, k => { k.r(.9, 1, .8, 0, .5, 0, '#39453f', .7, .35).b(.76, .84, .04, 0, .5, .41, '#4b5a52', .7, .3).t(.14, .02, .1, .5, .47, STEEL, 1, .2).c(.07, .07, .06, -.18, .5, .45, GOLD, 1, .2, 0, Math.PI / 2); }],
  bridge: ['Ohjauskonsoli', 520, 180, 1, k => { k.r(2.4, .85, .8, 0, .42, 0, '#c9ccd0', .3, .4).b(2.3, .06, .6, 0, .93, .05, '#22262b', .3, .35, 0, .35); for (let i = 0; i < 4; i++) k.b(.46, .3, .04, -.84 + i * .56, 1.2, -.2, i & 1 ? '#2fd08a' : '#38a5e8', 0, .2, .9); k.t(.28, .03, 0, .95, .5, WOOD, 0, .3); }],
  radar: ['Tutkamasto', 380, 500, 1, k => { for (const x of [-.3, .3]) for (const z of [-.3, .3]) k.c(.05, .06, 4, x, 2, z, WHITE, .4, .4); for (let i = 0; i < 6; i++) k.b(.66, .05, .66, 0, .4 + i * .66, 0, WHITE, .4, .4); k.b(2.6, .22, .2, 0, 3.3, .3, WHITE, .3, .3).b(.2, .22, 1.8, 0, 4.1, 0, '#c23b2a', .3, .4).s(.4, 0, 4.6, 0, '#f2f2f2', 0, .3); }],
  lifeboat: ['Pelastusvene', 460, 1500, 1.5, k => { k.add(new THREE.SphereGeometry(1, 18, 12), 0, .75, 0, '#ee6a1c', .1, .4); const g = k.p[k.p.length - 1][0]; g.translate(0, -.75, 0); g.scale(.95, .8, 2.3); g.translate(0, .8, 0); g.computeVertexNormals(); k.r(1.1, .55, 1.8, 0, 1.6, -.1, '#f2efe6', .1, .4).b(1.14, .2, 1.3, 0, 1.68, -.1, '#1f2a33', .3, .1).b(1.94, .08, 3.4, 0, .85, 0, '#f5f3ee', .1, .5).c(.03, .03, 1.7, 0, 2.5, -1.2, DARK, 1, .4).c(.03, .03, 1.7, 0, 2.5, 1.2, DARK, 1, .4); }],
  funnel: ['Savupiippu', 1600, 6000, 4, k => { k.c(1.25, 1.5, 4.6, 0, 2.3, 0, '#d8402c', .3, .4).c(1.31, 1.36, .9, 0, 3, 0, '#f4f1ea', .3, .4).c(1.27, 1.29, .5, 0, 4.5, 0, '#191a1c', .3, .5); for (let i = 0; i < 3; i++) k.c(.25, .25, 1.1, Math.cos(i * 2.1) * .6, 4.9, Math.sin(i * 2.1) * .6, '#33353a', 1, .4); const g = k.p; for (const p of g) p[0].scale(1, 1, 1.5); }],
  prop: ['Potkuri', 1200, 5000, 3, k => { k.c(.35, .5, 1.1, 0, 0, 0, '#c99a3e', 1, .22, 0, Math.PI / 2); for (let i = 0; i < 5; i++) { const g = new THREE.SphereGeometry(1, 12, 8); g.scale(.42, .95, .07); g.rotateY(.6); g.translate(0, 1.0, 0); g.rotateZ(i * Math.PI * .4); k.add(g, 0, 0, 0, '#d2a548', 1, .2); } }],
  anchor: ['Ankkuri', 300, 2500, 1, k => k.r(.3, 2.2, .3, 0, 1.2, 0, '#33383d', .7, .5).r(1.7, .3, .4, 0, .2, 0, '#33383d', .7, .5).b(.3, .9, .25, -.8, .55, 0, '#33383d', .7, .5, 0, 0, 0, .35).b(.3, .9, .25, .8, .55, 0, '#33383d', .7, .5, 0, 0, 0, -.35).t(.25, .06, 0, 2.5, 0, '#33383d', .7, .5)],
  stairs: ['Portaikko', 70, 300, 1, k => { for (let i = 0; i < 10; i++) k.b(1.5, .06, .32, 0, .15 + i * .3, -1.35 + i * .3, '#8c9197', .9, .4); for (const s of [-1, 1]) k.b(.07, .26, 4.2, s * .78, 1.45, 0, '#c4372a', .4, .4, 0, -Math.PI / 4).b(.05, .05, 4.2, s * .78, 2.4, 0, GOLD, 1, .25, 0, -Math.PI / 4); }],
  memory: ['Muistoesine', 250, 5, 0, k => k.r(.5, .34, .34, 0, .2, 0, '#6b3f22', .1, .35).b(.52, .05, .36, 0, .3, 0, GOLD, 1, .2).b(.09, .12, .02, 0, .26, .18, GOLD, 1, .15).s(.09, 0, .5, 0, '#ffe08a', 0, .2, 2.5)],
  bale: ['Romupaali', 0, 900, 0, null],
};
const KINDS = {};
function buildKinds() {
  const fg = panelGeo(0), wg = panelGeo(1), item = (d) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: TEX.grime.map, normalMap: TEX.grime.normalMap, roughnessMap: TEX.grime.orm, roughness: 1 }), { mr: true, deform: d });
  const iS = item(true), iD = item(false), dS = depthMat(null, false);
  for (const n in PK) {
    const [name, val, mass] = PK[n], floor = n[0] === 'f' || n === 'keel', liv = ['hull', 'port', 'wind', 'keel'].includes(n);
    let geo = floor ? fg : wg, mS, mD, dm = dS;
    if (n === 'rail') {
      const k = new Kit(); for (let i = 0; i < 6; i++) k.c(.025, .025, 1.05, -1.25 + i * .5, -.97, 0, '#e9e7e0', .5, .35); for (const y of [.35, .65]) k.b(3, .03, .03, 0, -1.5 + y, 0, '#e9e7e0', .5, .35); k.b(3, .07, .12, 0, -.42, 0, '#8a5530', 0, .4); geo = k.done(false); mS = iS; mD = iD;
    } else if (n === 'balc') {
      const k = new Kit(), w = '#f1efe9';
      k.b(.35, 3, T, -1.325, 0, 0, w, .05, .5).b(.35, 3, T, 1.325, 0, 0, w, .05, .5).b(2.3, .6, T, 0, 1.2, 0, w, .05, .5).b(.08, 2.4, .08, 0, -.3, 0, '#b9bec4', .9, .3)
        .b(3, .12, 1.3, 0, -1.42, .7, w, .05, .5).b(2.96, .72, .04, 0, -.86, 1.32, '#79b7c9', .3, .06).b(3, .06, .09, 0, -.47, 1.32, '#8a5530', 0, .4).b(.07, 2.8, 1.25, 1.46, 0, .68, w, .05, .5)
        .c(.22, .22, .03, -.6, -.75, .75, w, .1, .3).c(.02, .02, .6, -.6, -1.06, .75, STEEL, 1, .3).b(.42, .05, .42, .5, -1, .7, '#2d7fc1', 0, .8).b(.42, .5, .05, .5, -.75, .48, '#2d7fc1', 0, .8);
      geo = k.done(false); mS = iS; mD = iD;
    } else {
      const t = TEX[n === 'keel' ? 'hull' : n], alpha = ['port', 'wind', 'walldoor', 'bulkdoor'].includes(n), ex = alpha ? { alphaTest: .5 } : {}, ei = liv ? {} : { envMapIntensity: .55 };
      mS = patch(std(t, { ...ex, ...ei }), { deform: true, livery: liv }); mD = patch(std(t, { ...ex, ...ei }), { livery: liv }); if (alpha) dm = depthMat(t, true);
    }
    geo.computeBoundingBox(); const off = geo.boundingBox.getCenter(new V3()), hs = geo.boundingBox.getSize(new V3()).multiplyScalar(.5), geoD = geo.clone(); if (off.length() > .02) geoD.translate(-off.x, -off.y, -off.z);
    KINDS[n] = { id: n, name, val, mass, panel: true, floor, liv, geo, geoD, off, mS, mD, dm, hs };
  }
  for (const n in IK) {
    const [name, val, mass, bolt, fn] = IK[n]; let geo, mD = iD, mS = iS;
    if (fn) { const k = new Kit(); fn(k); geo = k.done(); } else { geo = cbox(1.1, 1.1, 1.1, .1); geo.computeBoundingBox(); geo.userData.c = new V3(); mD = std(TEX.bale); }
    KINDS[n] = { id: n, name, val, mass, bolt, panel: false, geo, geoD: geo, mS, mD, dm: dS, hs: geo.boundingBox.getSize(new V3()).multiplyScalar(.5), c: geo.userData.c };
  }
}

const SHIPS = [
  { name: 'M/S PIKKU-AALLOTAR', W: 6, h1: 3, h2: 3, L: 20, mult: 1, main: '#1d3f66', stripe: '#e8b23a', info: 'Väsynyt saaristoristeilijä vuodelta 1974. Sopiva ensimmäiseksi.' },
  { name: 'M/S BALTIC PRINSESSA', W: 6, h1: 4, h2: 4, L: 26, mult: 1.7, main: '#f0ede6', stripe: '#b3202c', info: 'Tanssilattia kului puhki kolmessa vuosikymmenessä.' },
  { name: 'M/S KULTAHIPPU', W: 8, h1: 4, h2: 5, L: 30, mult: 2.9, main: '#26211c', stripe: '#d9a441', info: 'Kelluva kasino. Kapteenin patsaat ovat aitoa kultausta.' },
  { name: 'M/S HAAMULAIVA', W: 8, h1: 5, h2: 5, L: 34, mult: 5, main: '#39504a', stripe: '#8fd6b4', info: 'Ajelehti 11 vuotta ilman miehistöä. Valot palavat yhä.' },
  { name: 'M/S KOLOSSI', W: 10, h1: 5, h2: 7, L: 42, mult: 9, main: '#7c1f2b', stripe: '#f0ede6', info: 'Maailman suurin. Kukaan ei ole purkanut tällaista yksin.' },
];
function shipDef(i) { if (i < SHIPS.length) return SHIPS[i]; const n = i - SHIPS.length, hues = ['#234d3c', '#4a2a66', '#1f5d70', '#8a4a1c']; return { ...SHIPS[4], name: 'M/S LEVIATAN ' + ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n % 9], main: hues[n % 4], mult: 9 * Math.pow(1.7, n + 1), info: 'Telakan loputon tilauskirja jatkuu.' }; }

function drawLivery(d) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d'), H = (d.h1 + d.h2) * 3;
  for (let s = 0; s < 2; s++) {
    x.save(); x.beginPath(); x.rect(0, s * 512, 2048, 512); x.clip(); x.translate(0, s * 512);
    const Y = (m) => 512 - m / H * 512, hh = d.h1 * 3; if (s) { x.translate(2048, 0); x.scale(-1, 1); } // bow to the right
    x.fillStyle = WHITE; x.fillRect(0, 0, 2048, 512); x.fillStyle = d.main; x.fillRect(0, Y(hh), 2048, 512);
    x.fillStyle = '#8c2f22'; x.fillRect(0, Y(2.2), 2048, 512); x.fillStyle = '#efece4'; x.fillRect(0, Y(2.45), 2048, Y(2.2) - Y(2.45));
    x.strokeStyle = d.stripe; x.lineWidth = 14; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(1050 + i * 40, Y(hh) - 4); x.bezierCurveTo(1400, Y(hh) + 10 + i * 24, 1500, Y(3) - i * 14, 2048, Y(hh - 1.2) + i * 22); x.stroke(); }
    x.fillStyle = d.stripe; x.fillRect(0, Y(hh), 2048, 5);
    const px = 512 / H; x.fillStyle = d.main === '#f0ede6' ? '#1b2836' : '#f6f3ea'; x.font = `400 ${Math.round(px * 2.1)}px "Saira Stencil One", Impact, sans-serif`; x.textBaseline = 'middle'; const ty = Y(hh - 1.55), w = x.measureText(d.name).width, tx = 1500;
    x.save(); if (s) { x.translate(tx, 0); x.scale(-1, 1); x.translate(-tx, 0); } x.textAlign = 'center'; x.scale(1, 1); x.fillText(d.name, tx, ty); x.restore();
    const R = rng(3 + s); for (let i = 0; i < 90; i++) { const rx = R() * 2048, ry = R() * 420, l = 40 + R() * 170, g = x.createLinearGradient(0, ry, 0, ry + l); g.addColorStop(0, `rgba(122,62,30,${.15 + R() * .4})`); g.addColorStop(1, 'rgba(122,62,30,0)'); x.fillStyle = g; x.fillRect(rx, ry, 3 + R() * 14, l); }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

class Ship {
  constructor(idx) {
    const d = this.d = shipDef(idx), { W, L } = d, H = d.h1 + d.h2; Object.assign(this, { idx, W, L, H, h1: d.h1 });
    const R = rng(1000 + idx * 77); this.R = R;
    const nF = W * L * (H + 1), nX = (W + 1) * H * L, nZ = W * H * (L + 1);
    this.F = new Int32Array(nF).fill(-1); this.X = new Int32Array(nX).fill(-1); this.Z = new Int32Array(nZ).fill(-1);
    this.oEy = W * (H + 1) * (L + 1); this.oEz = this.oEy + (W + 1) * H * (L + 1); this.nE = this.oEz + (W + 1) * (H + 1) * L;
    this.mask = new Uint8Array(this.nE); this.ep = new Int32Array(this.nE * 4).fill(-1);
    this.P = []; this.items = []; this.kS = Math.floor(L * .42); this.kE = this.kS + 2; this.sI = W / 2 - 1;
    this.memN = 0; this.gen(R); this.n = this.P.length; this.alive = new Uint8Array(this.n).fill(1); this.cost = new Uint8Array(this.n); this.total = this.n + this.items.length;
    this.margin = 5; this.limit = 120; this.allow = new Uint8Array(this.n).fill(120); this.solve(); this.base = this.cost.slice(); let m = 0; for (let p = 0; p < this.n; p++) { if (this.base[p] === 255) this.base[p] = 120; m = Math.max(m, this.base[p]); this.allow[p] = this.base[p] + this.margin; } this.limit = m + this.margin;
    this.live = this.n; this.liveItems = this.items.length;
  }
  cell(i, j, k) {
    const { W, L, H, h1 } = this; if (i < 0 || i >= W || j < 0 || j >= H || k < 0 || k >= L) return false; if (j < h1) return true;
    const u = j - h1, inset = u >= 3 && W >= 8 ? 1 : 0; return k >= 1 + u && k < Math.floor(L * .76) - Math.floor(u * 1.2) && i >= inset && i < W - inset;
  }
  iF(i, j, k) { return (j * this.L + k) * this.W + i; } iX(i, j, k) { return (j * this.L + k) * (this.W + 1) + i; } iZ(i, j, k) { return (j * (this.L + 1) + k) * this.W + i; }
  f(i, j, k) { return i < 0 || i >= this.W || j < 0 || j > this.H || k < 0 || k >= this.L ? -1 : this.F[this.iF(i, j, k)]; }
  x(i, j, k) { return i < 0 || i > this.W || j < 0 || j >= this.H || k < 0 || k >= this.L ? -1 : this.X[this.iX(i, j, k)]; }
  z(i, j, k) { return i < 0 || i >= this.W || j < 0 || j >= this.H || k < 0 || k > this.L ? -1 : this.Z[this.iZ(i, j, k)]; }
  ex(i, j, k) { return (j * (this.L + 1) + k) * this.W + i; } ey(i, j, k) { return this.oEy + (j * (this.L + 1) + k) * (this.W + 1) + i; } ez(i, j, k) { return this.oEz + (j * this.L + k) * (this.W + 1) + i; }
  add(t, i, j, k, kind) {
    const id = this.P.length, e = t === 0 ? [this.ex(i, j, k), this.ex(i, j, k + 1), this.ez(i, j, k), this.ez(i + 1, j, k)] : t === 1 ? [this.ez(i, j, k), this.ez(i, j + 1, k), this.ey(i, j, k), this.ey(i, j, k + 1)] : [this.ex(i, j, k), this.ex(i, j + 1, k), this.ey(i, j, k), this.ey(i + 1, j, k)];
    this.P.push({ id, t, i, j, k, kind, e, items: null }); (t === 0 ? this.F : t === 1 ? this.X : this.Z)[t === 0 ? this.iF(i, j, k) : t === 1 ? this.iX(i, j, k) : this.iZ(i, j, k)] = id;
    for (const q of e) for (let m = 0; m < 4; m++) if (this.ep[q * 4 + m] < 0) { this.ep[q * 4 + m] = id; break; }
    return id;
  }
  deck(j) { if (j === 0) return 'engine'; if (j === 1) return 'crew'; if (j === this.H - 1) return 'bridge'; return j % 2 ? 'public' : 'cabin'; }
  gen(R) {
    const { W, L, H, h1, kS, kE, sI } = this, c = (i, j, k) => this.cell(i, j, k);
    const stair = (i, k) => (i === sI || i === sI + 1) && k >= kS - 1 && k <= kS + 1;
    const hole = (i, j, k) => j > 0 && k === kS && i === sI + ((j - 1) & 1) && c(i, j, k) && c(i, j - 1, k);
    for (let j = 0; j <= H; j++) for (let k = 0; k < L; k++) for (let i = 0; i < W; i++) if ((c(i, j, k) || c(i, j - 1, k)) && !hole(i, j, k)) this.add(0, i, j, k, j === 0 ? 'keel' : !c(i, j, k) ? 'fteak' : j <= 1 ? 'fsteel' : 'fcarpet');
    for (let j = 0; j < H; j++) {
      const dk = this.deck(j), hw = dk === 'engine' || dk === 'crew';
      for (let k = 0; k < L; k++) for (let i = 0; i <= W; i++) {
        const a = c(i - 1, j, k), b = c(i, j, k);
        if (a !== b) { if (i === W && k === kE && j > 0) continue; const far = k > L * .72; this.add(1, i, j, k, j < h1 ? (j < 2 || (k % 4 === 3 && !far) ? 'hull' : far && k > L * .86 ? 'hull' : 'port') : dk === 'public' || dk === 'bridge' || k % 7 === 0 ? 'wind' : 'balc'); }
        else if (a && b && dk === 'cabin' && (i === 2 || i === W - 2) && k < L * .86) this.add(1, i, j, k, k % 2 === 0 || k === kE ? 'walldoor' : 'wall');
        else if (a && b && dk === 'crew' && (i === 2 || i === W - 2) && k < L * .8) this.add(1, i, j, k, k % 3 === 0 || k === kE ? 'bulkdoor' : 'bulk');
        else if (!a && !b && i > 0 && i < W && 0) 0;
        // railings on open decks
        const fa = !a && this.f(i - 1, j, k) >= 0, fb = !b && this.f(i, j, k) >= 0; if (!a && !b && fa !== fb) this.add(1, i, j, k, 'rail');
      }
      for (let k = 0; k <= L; k++) for (let i = 0; i < W; i++) {
        const a = c(i, j, k - 1), b = c(i, j, k);
        if (a !== b) this.add(2, i, j, k, j < h1 ? 'hull' : (i === sI || i === sI + 1) ? 'walldoor' : 'wind');
        else if (a && b && k !== kS && k !== kS + 1 || a && b && !stair(i, k)) {
          const mid = i === sI || i === sI + 1;
          if (dk === 'cabin' && k % 2 === 0 && (i < 2 || i >= W - 2)) this.add(2, i, j, k, 'wall');
          else if (dk === 'crew' && k % 3 === 0 && (i < 2 || i >= W - 2)) this.add(2, i, j, k, 'bulk');
          else if (dk === 'engine' && k % 4 === 0) this.add(2, i, j, k, mid ? 'bulkdoor' : 'bulk');
          else if ((dk === 'public' || dk === 'bridge') && k % 5 === 0) this.add(2, i, j, k, mid ? 'walldoor' : 'wall');
        }
        const fa = !a && this.f(i, j, k - 1) >= 0, fb = !b && this.f(i, j, k) >= 0; if (!a && !b && fa !== fb) this.add(2, i, j, k, 'rail');
      }
    }
    for (let j = 1; j <= H; j++) for (let k = 0; k < L; k++) for (let i = 0; i < W; i++) if (!c(i, j, k) && 0) 0;
    this.sup = []; for (let k = 1; k < L - 1; k += 3) for (const i of W >= 10 ? [1, W / 2, W - 2] : [1, W - 2]) this.sup.push(this.f(i, 0, k));
    // ---- fittings
    const lim = L * .8, put_ = (kind, i, j, k, dx = 0, dz = 0, rot = 0, sup) => { const s = sup ?? this.f(i, j, k); if (s < 0) return; const K = KINDS[kind], ca = Math.cos(rot), sa = Math.sin(rot), it = { id: this.items.length, kind, x: (i + .5 - W / 2) * 3 + dx, y: j * 3 + T / 2 + K.hs.y, z: (k + .5 - L / 2) * 3 + dz, r: rot, sup: s, alive: true, prog: 0 }; if (kind === 'pipes') it.y = j * 3 + K.c.y; if (kind === 'lamp' || kind === 'disco') it.y = j * 3 + 3 - T / 2 - K.hs.y; this.items.push(it); (this.P[s].items ||= []).push(it); return it; };
    const pick = (a) => a[R() * a.length | 0], q = Math.PI / 2, publics = ['ravintola', 'kasino', 'disko', 'spa', 'salonki'], gold = this.idx === 2 ? 2 : 1;
    for (let j = 0; j < H; j++) {
      const dk = this.deck(j);
      for (let k = 0; k < lim; k++) for (let i = 0; i < W; i++) {
        if (!c(i, j, k)) { if (j >= h1 && this.f(i, j, k) >= 0 && k > 0) { const r = R(); if (r < .3) put_('deckchair', i, j, k, 0, 0, R() * .4); else if (r < .36) put_('parasol', i, j, k); else if (r < .39) put_('palm', i, j, k); } continue; }
        if (stair(i, k) || (k === kE && i >= W / 2)) continue;
        const L2 = i < W / 2, rot = L2 ? q : -q;
        if (dk === 'engine') {
          const s = Math.floor(k / 4) % 4, kk = k % 4;
          if (s === 0 || s === 2) { if (kk === 1 && (i === 1 || i === W - 2)) put_(s === 0 ? 'engine' : 'boiler', i, j, k, 0, .8, s === 0 ? 0 : 0); else if (R() < .22) put_(pick(['barrel', 'gas', 'barrel']), i, j, k, R() - .5, R() - .5, R() * 6); }
          else if (s === 1) { if (kk === 2 && i % 2 === 0) put_('gener', i, j, k); else if (R() < .2) put_('barrel', i, j, k, R() - .5, R() - .5); }
          else if (R() < .55) { put_('crate', i, j, k, R() * .8 - .4, R() * .8 - .4, R() * .5); }
          if (R() < .18) put_('pipes', i, j, k, 0, 0, R() < .5 || i === 0 || i === W - 1 ? 0 : q);
        } else if (dk === 'crew') {
          if (i < 2 || i >= W - 2) { const s = Math.floor(k / 3) % 3; if (s === 0) put_(pick(['stove', 'fridge', 'stove', 'crate']), i, j, k, 0, 0, rot); else if (s === 1) { if (R() < .7) put_(pick(['crate', 'barrel', 'crate', 'gas']), i, j, k, R() - .5, R() - .5, R()); } else if (R() < .8) put_(pick(['bed', 'wardrobe', 'toilet']), i, j, k, 0, 0, rot); }
          else if (R() < .25) put_('pipes', i, j, k);
        } else if (dk === 'cabin') {
          if (i === 0 || i === W - 1) { if (k % 2 === 0) put_('bed', i, j, k, 0, 0, rot); else put_(R() < .6 ? 'sofa' : 'wardrobe', i, j, k, 0, 0, rot); }
          else if (i === 1 || i === W - 2) { if (k % 2 && !(k === kE)) put_(pick(['toilet', 'tv', 'toilet', 'wardrobe']), i, j, k, 0, .3, rot); }
          else if (R() < .1) put_('palm', i, j, k); else if (R() < .1) put_('lamp', i, j, k);
        } else if (dk === 'public') {
          const s = publics[(Math.floor(k / 5) + j + this.idx) % 5], r = R(); if (k % 5 === 0 && (i === sI || i === sI + 1)) continue;
          if (s === 'ravintola') { put_('table', i, j, k); for (const [x, z, a] of [[.95, 0, -q], [-.95, 0, q]]) put_('chair', i, j, k, x, z, a); if (r < .12) put_('lamp', i, j, k); }
          else if (s === 'kasino') { if (r < .55) put_('slot', i, j, k, 0, 0, k & 1 ? 0 : Math.PI); else if (r < .7) put_('roulette', i, j, k); else if (r < .76 * gold) put_('statue', i, j, k); }
          else if (s === 'disko') { if (r < .16) put_('speaker', i, j, k, 0, 0, rot); else if (r < .28) put_('disco', i, j, k); else if (r < .5) put_('sofa', i, j, k, 0, 0, rot); }
          else if (s === 'spa') { if (r < .16) put_('hottub', i, j, k); else if (r < .55) put_('deckchair', i, j, k, 0, 0, rot); else if (r < .7) put_('palm', i, j, k); }
          else { if (r < .3) put_('sofa', i, j, k, 0, 0, rot); else if (r < .36) put_('piano', i, j, k); else if (r < .45) put_('tv', i, j, k, 0, 0, rot); else if (r < .55) put_('lamp', i, j, k); }
        } else {
          const front = !c(i, j, k + 1); if (front && i % 2 === 0) put_('bridge', i, j, k, 1.2, .4, Math.PI); else if (R() < .18) put_(pick(['sofa', 'tv', 'chair', 'safe', 'palm']), i, j, k, 0, 0, rot);
        }
      }
    }
    // roof: funnel, mast, sun deck
    let ks = [], j = H; for (let k = 0; k < L; k++) if (c(W / 2, H - 1, k)) ks.push(k);
    const f0 = ks[Math.floor(ks.length * .3)], m0 = ks[ks.length - 2]; put_('funnel', W / 2, j, f0, -1.5, 0); if (ks.length > 9) put_('funnel', W / 2, j, f0 + 3, -1.5, 0); put_('radar', W / 2, j, m0, -1.5, 0);
    for (const k of ks) for (let i = 0; i < W; i++) if (Math.abs(i + .5 - W / 2) > 1.6 && c(i, H - 1, k) && R() < .5) put_(pick(['deckchair', 'deckchair', 'parasol', 'palm', 'hottub']), i, j, k, 0, 0, R() < .5 ? 0 : q);
    // lifeboats hang over the side from superstructure walls
    for (let k = 3; k < L * .7; k += 3) for (const s of [0, 1]) { if (s && Math.abs(k - kE) < 2) continue; const w = this.x(s ? W : 0, h1, k); if (w >= 0) { const bx = this.deck(h1) === 'cabin' ? 3.9 : 3; put_('lifeboat', s ? W - 1 : 0, h1, k, s ? bx : -bx, 0, 0, w); } }
    put_('anchor', 1, h1, Math.floor(L * .82)); put_('anchor', W - 2, h1, Math.floor(L * .82));
    for (const i of [1, W - 2]) { const s = this.z(i, 0, 0), it = put_('prop', i, 0, 0, 0, -2.3, 0, s); if (it) it.y = 1.2; }
    for (let i = 0; i < W; i++) for (let j2 = 0; j2 < H; j2++) for (let k = 0; k < L; k++) { const lv = (j2 & 1); if (k === kS && i === sI + lv && c(i, j2, k) && this.f(i, j2, k) >= 0) { const it = put_('stairs', i, j2, k); if (it) { it.y = j2 * 3 + KINDS.stairs.c.y; it.cell = [i, j2, k]; } } }
    for (let m = 0; m < 4; m++) for (let t = 0; t < 200; t++) { const i = R() * W | 0, j2 = R() * H | 0, k = R() * lim | 0; if (c(i, j2, k) && !stair(i, k) && this.f(i, j2, k) >= 0) { const it = put_('memory', i, j2, k, 1.1, 1.1, R() * 6); if (it) { it.mem = m; break; } } }
  }
  // Cheapest load path from the keel blocks (Dial's algorithm). Resting on something is free, hanging or cantilevering costs.
  // A panel gives way once its path is `margin` worse than it was in the intact ship.
  solve() {
    const { cost: c, P, ep, mask, alive, limit, allow } = this, B = []; c.fill(255); for (let l = 0; l <= limit; l++) B.push([]);
    for (const s of this.sup) if (s >= 0 && alive[s]) { c[s] = 0; B[0].push(s); }
    for (let l = 0; l <= limit; l++) { const b = B[l]; for (let q = 0; q < b.length; q++) { const p = b[q]; if (c[p] !== l) continue; const pp = P[p], e = pp.e; for (let y = 0; y < 4; y++) { const g = e[y]; if (mask[g] === FULL) continue; for (let m = g * 4; m < g * 4 + 4; m++) { const o = ep[m]; if (o < 0 || o === p || !alive[o]) continue; const O = P[o], w = O.t === 0 ? (pp.t === 0 ? 2 : 1) : O.e[0] === g ? 0 : 2, nc = l + w; if (nc < c[o] && nc <= allow[o]) { c[o] = nc; B[nc].push(o); } } } } }
  }
  // groups of panels that lost their load path
  loose() {
    this.solve(); const { cost: c, P, ep, mask, alive } = this, seen = new Uint8Array(this.n), out = [];
    for (const s of this.sup) if (s >= 0 && alive[s] && this.isolated(s)) { seen[s] = 1; out.push([s]); }
    for (let p = 0; p < this.n; p++) { if (!alive[p] || c[p] < 255 || seen[p]) continue; const g = [p]; seen[p] = 1; for (let q = 0; q < g.length; q++) for (const e of P[g[q]].e) if (mask[e] !== FULL) for (let m = e * 4; m < e * 4 + 4; m++) { const o = ep[m]; if (o >= 0 && alive[o] && !seen[o] && c[o] === 255) { seen[o] = 1; g.push(o); } } out.push(g); }
    return out;
  }
  jointed(p, e) { for (let m = e * 4; m < e * 4 + 4; m++) { const o = this.ep[m]; if (o >= 0 && o !== p && this.alive[o]) return true; } return false; }
  isolated(p) { for (const e of this.P[p].e) if (this.mask[e] !== FULL && this.jointed(p, e)) return false; return true; }
  // ship-space endpoint data of a grid edge
  edgePos(e, s, out) {
    const { W, L } = this; let i, j, k, a;
    if (e < this.oEy) { i = e % W; const r = (e - i) / W; k = r % (L + 1); j = (r - k) / (L + 1); a = 0; } else if (e < this.oEz) { const q = e - this.oEy; i = q % (W + 1); const r = (q - i) / (W + 1); k = r % (L + 1); j = (r - k) / (L + 1); a = 1; } else { const q = e - this.oEz; i = q % (W + 1); const r = (q - i) / (W + 1); k = r % L; j = (r - k) / L; a = 2; }
    out.set((i - W / 2) * 3, j * 3, (k - L / 2) * 3); const o = s * 3 / SEG; if (a === 0) out.x += o; else if (a === 1) out.y += o; else out.z += o; return a;
  }
  // instance matrix in undeformed ship space
  matrix(p, m) {
    const { W, L } = this, x = (p.i - W / 2) * 3, y = p.j * 3, z = (p.k - L / 2) * 3;
    if (p.t === 0) return m.makeTranslation(x + 1.5, y, z + 1.5);
    if (p.t === 1) { const out = this.cell(p.i, p.j, p.k) || (p.kind === 'rail' && this.f(p.i, p.j, p.k) >= 0); return m.makeRotationY(out ? -Math.PI / 2 : Math.PI / 2).setPosition(x, y + 1.5, z + 1.5); }
    return m.makeRotationY(this.cell(p.i, p.j, p.k) ? Math.PI : 0).setPosition(x + 1.5, y + 1.5, z);
  }
  livery(p, a, o) {
    const { L, H } = this; let u, du, v = p.j / H, dv = 1 / H, half = 0;
    if (p.t === 1) { if (this.cell(p.i, p.j, p.k)) { u = p.k / L; du = 1 / L; half = 1; } else { u = 1 - (p.k + 1) / L; du = 1 / L; half = 0; } } else if (p.t === 2) { u = .02; du = .008; half = 1; } else { u = .3; du = .01; v = .01; dv = .02; half = 1; }
    a[o] = u; a[o + 1] = v * .5 + half * .5; a[o + 2] = du; a[o + 3] = dv * .5;
  }
}
