'use strict';
// The yard: sky, sea, concrete, gantry crane, hoist, sell zones and scenery.
const SKY = `vec3 sky(vec3 d){float h=max(d.y,0.);vec3 c=mix(vec3(.93,.71,.52),vec3(.42,.62,.78),smoothstep(0.,.32,h));c=mix(c,vec3(.13,.31,.52),smoothstep(.25,1.,h));float s=max(dot(d,sunD),0.);c+=vec3(1.,.62,.3)*(pow(s,6.)*.28+pow(s,60.)*.5)+vec3(1.,.9,.7)*smoothstep(.9992,.9997,s)*9.;return c;}`;
const World = {
  sun: new V3(.64, .56, .4).normalize(), col: [], zones: [],
  init(scene) {
    this.scene = scene; const S = this.sun, nt = TEX.grime.map, noiseT = new THREE.DataTexture(new Uint8Array(NOISE.length * 4).map((_, i) => NOISE[i >> 2] * 255), NS, NS); noiseT.wrapS = noiseT.wrapT = THREE.RepeatWrapping; noiseT.magFilter = THREE.LinearFilter; noiseT.minFilter = THREE.LinearMipmapLinearFilter; noiseT.generateMipmaps = true; noiseT.needsUpdate = true; this.noiseT = noiseT;
    const sky = this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sunD: { value: S }, nt: { value: noiseT }, t: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec3 sunD;uniform sampler2D nt;uniform float t;varying vec3 d;${SKY}
void main(){vec3 n=normalize(d);vec3 c=sky(n);if(n.y>.01){vec2 p=n.xz/(n.y+.18)*.11;float a=texture2D(nt,p+t*.0012).r*.62+texture2D(nt,p*2.7-t*.0008).r*.38;float m=smoothstep(.5,.78,a)*smoothstep(.01,.16,n.y);float l=smoothstep(.45,.85,a);vec3 cl=mix(vec3(1.05,.93,.82),vec3(.55,.55,.62),l*.8)+vec3(.5,.28,.1)*pow(max(dot(n,sunD),0.),5.);c=mix(c,cl,m*.88);}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));
    scene.add(sky); scene.fog = new THREE.Fog('#c9b09a', 90, 620);
    this.hemi = new THREE.HemisphereLight('#cfe3f2', '#9a8570', 1.0); scene.add(this.hemi);
    const L = this.light = new THREE.DirectionalLight('#ffe0b4', 3.4); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -.0006; L.shadow.normalBias = .05; scene.add(L, L.target);
    this.group = new THREE.Group(); scene.add(this.group);
  },
  env(renderer) { const sc = new THREE.Scene(), m = this.sky.clone(); sc.add(m); const fl = new THREE.Mesh(new THREE.CircleGeometry(400, 24), new THREE.MeshBasicMaterial({ color: '#8f8577' })); fl.rotation.x = -Math.PI / 2; fl.position.y = -6; sc.add(fl); const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(sc, .02).texture; g.dispose(); return t; },
  build(ship) {
    const g = this.group, sc = this; g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); g.clear(); this.col = []; this.zones = [];
    const hw = ship.W * 1.5, hl = ship.L * 1.5, top = BASE + ship.H * 3, X = this.X = hw + 17; this.hw = hw; this.hl = hl; this.seaZ = -hl - 16;
    const mesh = (geo, mat, x, y, z, ry = 0, sh = true, par = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = sh; m.receiveShadow = true; par.add(m); return m; };
    const conc = std(TEX.concrete); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) { conc[k] = conc[k].clone(); conc[k].repeat.set(62, 62); conc[k].needsUpdate = true; } conc.metalnessMap = null; conc.metalness = 0;
    const gm = mesh(new THREE.PlaneGeometry(500, 500), conc, 0, 0, this.seaZ + 250, 0, false); gm.rotation.x = -Math.PI / 2;
    const qm = std(TEX.concrete); qm.metalness = 0; mesh(new THREE.BoxGeometry(500, 6, 1.4), qm, 0, -2.86, this.seaZ, 0, false);
    // sea
    this.seaU = { t: { value: 0 }, nt: { value: this.noiseT }, sunD: { value: this.sun }, fc: { value: new THREE.Color('#c9b09a') } };
    const sea = mesh(new THREE.PlaneGeometry(1800, 900), new THREE.ShaderMaterial({ uniforms: this.seaU, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: `uniform float t;uniform sampler2D nt;uniform vec3 sunD,fc;varying vec3 w;${SKY}
void main(){vec2 p=w.xz*.02;float e=.004;vec2 a=p+vec2(t*.006,t*.004),b=p*2.6-vec2(t*.009,-t*.005);
#define H(o) (texture2D(nt,a+o).r+texture2D(nt,b+o).r*.6)
float h=H(vec2(0));vec3 v=normalize(cameraPosition-w);float ds=length(cameraPosition-w);vec3 n=normalize(vec3((h-H(vec2(e,0)))*3.2,1.,(h-H(vec2(0,e)))*3.2)*vec3(1./(1.+ds*.004),1.,1./(1.+ds*.004)));
vec3 r=reflect(-v,n);r.y=abs(r.y);float f=.04+.96*pow(1.-max(dot(n,v),0.),5.);vec3 c=mix(vec3(.03,.15,.18)+h*.03,sky(r),f);c+=vec3(1.,.75,.45)*pow(max(dot(r,sunD),0.),180.)*2.;c=mix(c,fc*.95,smoothstep(150.,700.,ds)*.8);gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }), 0, -1.4, this.seaZ - 449, 0, false); sea.rotation.x = -Math.PI / 2; sea.receiveShadow = false;
    // keel blocks
    this.blocks = new THREE.InstancedMesh(cbox(1.5, BASE - .08, 1, .08), std(TEX.concrete), ship.sup.length); this.blocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.blocks.castShadow = this.blocks.receiveShadow = true; g.add(this.blocks); this.blocks.frustumCulled = false;
    const m = new M4(), p = new V3(); ship.sup.forEach((id, i) => { const q = ship.P[id]; p.set((q.i + .5 - ship.W / 2) * 3, 0, (q.k + .5 - ship.L / 2) * 3); toWorld(p); this.blocks.setMatrixAt(i, ship.alive[id] ? m.makeTranslation(p.x, BASE / 2 - .04, p.z) : m.makeScale(0, 0, 0)); });
    // dock rails, floor markings
    const flat = (w, h, draw, x, z, ry = 0, res = 512) => { const c = document.createElement('canvas'); c.width = res; c.height = Math.round(res * h / w); draw(c.getContext('2d'), c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const q = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), x, .02, z, 0, false); q.rotation.set(-Math.PI / 2, 0, ry); return q; };
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(.16, .14, 300), MAT.steel, s === 1 ? X + 11 : -hw - 8, .07, hl * .2, 0, false);
    // sell zones
    const zone = (x, z, flip) => {
      flat(12, 12, (c, w, h) => { c.lineWidth = 34; c.strokeStyle = '#f2b51c'; c.strokeRect(17, 17, w - 34, h - 34); c.save(); c.beginPath(); c.rect(0, 0, w, h); c.rect(34, 34, w - 68, h - 68); c.clip('evenodd'); c.fillStyle = '#1a1a1a'; for (let i = -h; i < w + h; i += 64) { c.beginPath(); c.moveTo(i, h); c.lineTo(i + 32, h); c.lineTo(i + 32 + h, 0); c.lineTo(i + h, 0); c.fill(); } c.restore(); c.fillStyle = 'rgba(242,181,28,.16)'; c.fillRect(34, 34, w - 68, h - 68); c.fillStyle = '#f2b51c'; c.font = '104px "Saira Stencil One", Impact, sans-serif'; c.textAlign = 'center'; c.fillText('MYYNTI', w / 2, h * .56); c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 340; i++) { c.globalAlpha = Math.random() * .7; c.fillRect(Math.random() * w, Math.random() * h, Math.random() * 16, Math.random() * 4); } }, x, z, flip ? -Math.PI / 2 : Math.PI / 2);
      const s = new THREE.Group(), d = flip ? -1 : 1, sx = x + d * 8.4; g.add(s); s.position.set(sx, 0, z); const B = (w, h, dd, mat, a, b, c, rz = 0) => { const q = mesh(cbox(w, h, dd, .08), MAT[mat], a * d, b, c, 0, true, s); q.rotation.z = rz * d; return q; };
      B(4, 2.6, 6.4, 'yellow', 0, 1.6, 0); B(4.4, .4, 6.8, 'dark', 0, .22, 0); B(.3, 1.8, 6.6, 'red', -2.35, 3.55, 0, .42); B(.3, 1.8, 6.6, 'red', 2.35, 3.55, 0, -.42); B(4.4, 1.7, .3, 'red', 0, 3.5, -3.3); B(4.4, 1.7, .3, 'red', 0, 3.5, 3.3); B(2.4, 1.6, 2, 'dark', 3, .9, 1.5); B(.7, 3.4, .7, 'steel', 3, 2.6, 2.3);
      const drums = []; for (const q of [-.8, .8]) { const dr = new THREE.Group(); dr.position.set(q, 3, 0); s.add(dr); drums.push(dr); mesh(new THREE.CylinderGeometry(.62, .62, 6, 16).rotateX(Math.PI / 2), MAT.steel, 0, 0, 0, 0, true, dr); const teeth = new THREE.InstancedMesh(cbox(.22, .5, .22, .04), MAT.steel, 48); let n = 0; for (let k = 0; k < 8; k++) for (let a = 0; a < 6; a++) { const an = a * 1.047 + k * .3; m.makeRotationZ(an - Math.PI / 2).setPosition(Math.cos(an) * .75, Math.sin(an) * .75, -2.6 + k * .74); teeth.setMatrixAt(n++, m); } dr.add(teeth); }
      const lab = new Dev(); lab.label(5.4, 1.1, stencil('ROMUMYLLY 4000', '#1c1c1c'), 0, 0, 0); lab.g.position.set(-2.03 * d, 1.9, 0); lab.g.rotation.y = -Math.PI / 2 * d; s.add(lab.g); const hz = new Dev(); hz.label(6.2, .4, hazard, 0, 0, 0); hz.g.position.set(-2.03 * d, .72, 0); hz.g.rotation.y = -Math.PI / 2 * d; s.add(hz.g);
      this.col.push([sx - 2.4, sx + 2.4, 0, 3.6, z - 3.5, z + 3.5]); this.zones.push({ x, z, h: 6, mouth: new V3(sx, 3.6, z), drums, k: 0 });
    };
    zone(X, 0, false); if (this.gate2) zone(-hw - 19, 0, true);
    // hoist
    const hx = hw + 1.55, hz = (ship.kE + .5 - ship.L / 2) * 3; this.lift = { x: hx, z: hz, y: 0, to: 0, max: (ship.H - 1), hw: 1.45 };
    const mast = new Kit(), ht = top + 3; for (const [a, b] of [[-.35, -.35], [.35, -.35], [-.35, .35], [.35, .35]]) mast.b(.1, ht, .1, a, ht / 2, b, '#d8a21f', .5, .45); for (let y = 0; y < ht; y += .9) mast.b(.7, .06, .06, 0, y, -.35, '#d8a21f', .5, .45).b(.06, .06, .7, -.35, y, 0, '#d8a21f', .5, .45).b(.06, 1.14, .06, .35, y + .45, 0, '#d8a21f', .5, .45, 0, .68).b(1.14, .06, .06, 0, y + .45, .35, '#d8a21f', .5, .45, 0, 0, 0, .9);
    mesh(mast.done(false), KINDS.chair.mD, hx + 1.9, 0, hz); this.col.push([hx + 1.5, hx + 2.3, 0, ht, hz - .4, hz + .4]);
    const cage = this.cage = new THREE.Group(); g.add(cage); cage.position.set(hx, 0, hz); mesh(cbox(2.9, .16, 2.8, .04), MAT.yellow, 0, .02, 0, 0, true, cage); for (const z of [-1.35, 1.35]) { mesh(cbox(2.8, .08, .08), MAT.red, 0, 1.1, z, 0, true, cage); mesh(cbox(2.8, .06, .06), MAT.red, 0, .6, z, 0, true, cage); for (const x of [-1.35, 1.35]) mesh(cbox(.08, 1.1, .08), MAT.red, x, .55, z, 0, true, cage); } const hzl = new Dev(); hzl.label(2.7, .16, hazard, 0, .02, 1.41); cage.add(hzl.g);
    // gantry crane spanning dock and yard
    const y = top + 9, x0 = -hw - 8, x1 = X + 11, w = x1 - x0, gc = this.gantry = new THREE.Group(); g.add(gc); gc.position.z = -hl * .55;
    const k = new Kit(), c1 = '#c8372a', c2 = '#e9e4d8'; for (const x of [x0, x1]) { for (const s of [-1, 1]) k.b(1, y, 1, x, y / 2, s * 3.2, c1, .35, .45, 0, s * -.05).b(1.6, 1, 2.6, x, .7, s * 3.8, '#2a2c30', .5, .5); k.b(.8, .8, 8, x, y * .35, 0, c1, .35, .45).b(.6, .6, 7, x, y * .7, 0, c1, .35, .45); }
    k.b(w + 6, 1.8, 1, (x0 + x1) / 2, y, -1.7, c1, .35, .45).b(w + 6, 1.8, 1, (x0 + x1) / 2, y, 1.7, c1, .35, .45); for (let i = 0; i < w / 4; i++) k.b(.3, .3, 3, x0 + i * 4, y + .7, 0, c2, .4, .4); k.b(2.2, 2, 2.4, x1 - 3, y - 2, 0, c2, .3, .4).b(1.9, .9, 2.45, x1 - 3.2, y - 1.8, 0, '#223744', .5, .1); mesh(k.done(false), KINDS.chair.mD, 0, 0, 0, 0, true, gc).frustumCulled = false;
    const sg = new Dev(); sg.label(18, 1.7, stencil('YKSINYRITTÄJÄN TELAKKA'), (x0 + x1) / 2, y, 2.22).label(18, 1.7, stencil('YKSINYRITTÄJÄN TELAKKA'), (x0 + x1) / 2, y, -2.22, 0, Math.PI); gc.add(sg.g);
    const tr = this.trolley = new THREE.Group(); gc.add(tr); tr.position.set(X, y - 1, 0); mesh(cbox(2.6, .8, 3.2, .08), MAT.dark, 0, .3, 0, 0, true, tr); this.cable = mesh(new THREE.CylinderGeometry(.05, .05, 1, 6), MAT.rubber, 0, 0, 0, 0, false, tr); this.magnet = DEVICES.magnet(); this.magnet.traverse(o => { o.castShadow = true; }); tr.add(this.magnet); this.gy = y; this.hook = 6;
    // containers, sheds, lamps
    const R = rng(ship.idx + 5), cols = ['#b1392c', '#2a5f8a', '#d08a24', '#3f7a52', '#8a8f94', '#6a3a5e'], cm = std(TEX.corr), cont = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 2.7, 7), cm, 60); let n = 0; const col = new THREE.Color();
    const stack = (x, z, h, r) => { for (let i = 0; i < h && n < 60; i++) { cont.setMatrixAt(n, m.makeRotationY(r + (R() - .5) * .05).setPosition(x, 1.35 + i * 2.72, z)); cont.setColorAt(n++, col.set(cols[R() * 6 | 0])); } const a = r ? 3.6 : 1.4, b = r ? 1.4 : 3.6; this.col.push([x - a, x + a, 0, h * 2.72, z - b, z + b]); };
    for (let i = 0; i < 9; i++) stack(X + 20 + (i % 3) * 3.1, -hl * .6 + Math.floor(i / 3) * 9, 1 + R() * 3 | 0, 0); for (let i = 0; i < 6; i++) stack(X - 2 + i * 8, hl + 14, 1 + R() * 3 | 0, Math.PI / 2); cont.count = n; cont.castShadow = cont.receiveShadow = true; g.add(cont); cont.frustumCulled = false;
    const shed = (x, z, w2, h, d2, ry) => { const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = ry; g.add(s); const cw = std(TEX.corr); for (const q of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) { cw[q] = cw[q].clone(); cw[q].repeat.set(5, 1); cw[q].needsUpdate = true; } cw.color.set('#7f8d92'); mesh(new THREE.BoxGeometry(w2, h, d2), cw, 0, h / 2, 0, 0, true, s); const rf = new THREE.Shape([new THREE.Vector2(-w2 / 2 - .5, 0), new THREE.Vector2(0, h * .3), new THREE.Vector2(w2 / 2 + .5, 0)]); mesh(new THREE.ExtrudeGeometry(rf, { depth: d2 + 1, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: '#5b3a33', roughness: .8 }), 0, h, -d2 / 2 - .5, 0, true, s); mesh(new THREE.BoxGeometry(w2 * .4, h * .7, .3), MAT.dark, 0, h * .35, d2 / 2, 0, false, s); const l = new Dev(); l.label(w2 * .6, 2.4, stencil('PURKUHALLI ' + (1 + (x > 0 ? 1 : 0))), 0, h * .85, d2 / 2 + .05); s.add(l.g); };
    shed(X + 52, 10, 40, 14, 60, -Math.PI / 2); shed(-hw - 60, 20, 36, 12, 70, Math.PI / 2); shed(10, hl + 80, 70, 16, 30, Math.PI);
    // distant harbour skyline and hills
    const far = new Kit(); for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2, r = 330 + R() * 90, h = 8 + R() * 30; if (Math.cos(a) < -.35) continue; far.b(14 + R() * 26, h, 14, Math.sin(a) * r, h / 2 - 2, Math.cos(a) * r, '#6d7580', 0, 1); } for (let i = 0; i < 7; i++) { const x = -260 + i * 80; far.c(2, 60 + R() * 50, 24 + R() * 26, x * 1.7, 8, -560 - R() * 60, '#76838c', 0, 1); } for (let i = 0; i < 4; i++) { const x = 170 + i * 34; far.b(2.4, 58, 2.4, x, 29, -90, '#a5563f', .2, .8).b(46, 2.4, 2.4, x + 8, 56, -90, '#a5563f', .2, .8); } mesh(far.done(false), KINDS.chair.mD, 0, 0, 0, 0, false).frustumCulled = false;
    const lp = new Kit(); for (const [x, z] of [[X + 13, -14], [X + 13, 16], [-hw - 11, -20], [-hw - 11, 18], [X - 8, hl + 10]]) lp.c(.1, .16, 10, x, 5, z, '#4a5258', .7, .4).b(1.8, .16, .5, x - .6, 10, z, '#4a5258', .7, .4).b(1.4, .05, .4, x - .7, 9.9, z, '#fff2cf', 0, .3, 1.5); mesh(lp.done(false), KINDS.chair.mD, 0, 0, 0).frustumCulled = false;
    this.spawn = new V3(X - 6, 0, 9);
  },
  hideBlock(ship, id) { const i = ship.sup.indexOf(id); if (i >= 0) { this.blocks.setMatrixAt(i, new M4().makeScale(0, 0, 0)); this.blocks.instanceMatrix.needsUpdate = true; } },
  setHook(len) { this.hook = len; this.cable.scale.y = len; this.cable.position.y = -len / 2; this.magnet.position.y = -len; },
};
