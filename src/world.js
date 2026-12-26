import * as THREE from 'three';
import { Field } from './field.js';
import { BIOMES } from './biomes.js';
import { terrainMaterial } from './terrainmat.js';
import { makeSky, makeWater } from './sky.js';
import { makeProp, foliageMaterial, grassGeometry } from './props.js';
import { U, V3 } from './shared.js';
import { Noise, rng, clamp, smooth, lerp } from './noise.js';

const smax = (a, b, k) => { const h = clamp(.5 + .5 * (a - b) / k); return lerp(b, a, h) + k * h * (1 - h); };
const smin = (a, b, k) => -smax(-a, -b, k);
const wait = () => new Promise(r => setTimeout(r, 0));

export class World {
  constructor(renderer, biomeId, flat, seed, quality, size) {
    this.k = { small: .74, large: 1.34 }[size] || 1; // island width compared with normal
    this.r = renderer; this.id = biomeId; this.b = BIOMES[biomeId]; this.flat = flat; this.seed = seed; this.q = quality;
    this.scene = new THREE.Scene(); this.rand = rng(seed); this.no = new Noise(seed); this.level = 0; this.targetLevel = 0; this.props = []; this.flying = [];
  }
  async build(progress = () => { }) {
    const b = this.b, S = this.scene;
    progress(.05, 'Arguing about the map'); await wait();
    U.uSunDir.value.set(Math.sin(b.sun[0]) * Math.cos(b.sun[1]), Math.sin(b.sun[1]), Math.cos(b.sun[0]) * Math.cos(b.sun[1])).normalize();
    if (this.flat) { U.uSunDir.value.z = Math.abs(U.uSunDir.value.z) + .25; U.uSunDir.value.normalize(); }
    U.uSunCol.value.set(b.sunCol).multiplyScalar(b.sunI); U.uCloud.value = b.sky.cloud;
    this.sky = makeSky(b, this.flat); this.sky.scale.setScalar(10);
    const ps = new THREE.Scene(), sk = this.sky.clone(); ps.add(sk); const pm = new THREE.PMREMGenerator(this.r); this.envRT = pm.fromScene(ps, .02, .1, 100); pm.dispose();
    S.environment = this.envRT.texture; S.environmentIntensity = b.amb; S.add(this.sky);
    const sun = this.sun = new THREE.DirectionalLight(b.sunCol, b.sunI), H = (this.flat ? 82 : 76) * this.k; sun.castShadow = true; sun.shadow.mapSize.setScalar(this.q.shadow);
    Object.assign(sun.shadow.camera, { left: -H, right: H, top: this.flat ? 51 : H * .95, bottom: this.flat ? -51 : -H * .95, near: 10, far: 330 }); sun.shadow.normalBias = .09; sun.shadow.bias = -.0004; sun.shadow.radius = 2.2;
    sun.position.copy(U.uSunDir.value).multiplyScalar(170); sun.target.position.set(0, this.flat ? 15 : 6, 0); sun.position.add(sun.target.position); S.add(sun, sun.target);
    S.add(new THREE.HemisphereLight(b.sky.hor, b.under.c[1], .35));
    progress(.15, 'Piling up dirt'); await wait();
    const N = Math.round((this.flat ? 292 : 150) * this.k), f = this.field = new Field(this.flat ? { nx: N, ny: 128, nz: 23, s: .55, ox: -(N - 1) * .275, oy: -8, oz: -6.05, flat: true } : { nx: N, ny: 56, nz: N, s: 1, ox: -(N - 1) / 2, oy: -8, oz: -(N - 1) / 2 });
    f.fill(this.flat ? this.shape2() : this.shape3()); this.ships = []; if (b.gen.ships && !this.stage) this.launchShips();
    this.half = (this.flat ? 74 : 66) * this.k; if (this.stage) this.level3();
    progress(.45, 'Baking the scenery'); await wait();
    this.mat = f.material = terrainMaterial(this.r, b, this.flat, this.q); this.ships.forEach((s, i) => { this.mat.userData.ships[i].set(s.p.x, s.p.z, s.turn ? 1 : 0, 0); }); this.rig(); f.buildAll(); S.add(f.group);
    this.makeHeight(); this.water = makeWater(b, this.hTex, new THREE.Vector4(f.ox, this.flat ? -8 : f.oz, f.nx * f.s, this.flat ? 16 : f.nz * f.s)); S.add(this.water);
    this.backdrop();
    progress(.65, 'Planting suspicious bushes'); await wait();
    this.plant(); this.makeGrass(); progress(.8, 'Waking the troops'); await wait();
  }
  // Ships are terrain too, so they can be blown full of holes and stood on
  launchShips() {
    const f = this.field, k = this.k, at = this.flat ? [[-61 * k, 0, 0], [61 * k, 0, 0]].concat(k > 1.2 ? [[0, 0, 0]] : []) : [[0, -57 * k, 0], [-57 * k, 8, 1], [30 * k, 52 * k, 0]];
    for (const [x, z, turn] of at) {
      const s = { p: V3(x, 0, z), turn, hp: 7.5, down: 0, t: 0 }; this.ships.push(s); f.region(s.p, 19, (i, d, wx, y, wz) => {
        let l = wx - x, w = wz - z; if (turn) [l, w] = [w, l]; if (Math.abs(l) > 19 || Math.abs(w) > 11) return; if (y < -2.6 || Math.abs(l) > 15 || (!this.flat && Math.abs(w) > 7)) { f.d[i] = Math.min(f.d[i], -1.5); if (y > -2.6) return; } if (Math.abs(l) > 16.5) return;
        const e = Math.abs(l) / 14.5, half = 5.4 * Math.sqrt(Math.max(.02, 1 - Math.pow(Math.max(0, l > 0 ? e : e * .72), 3))) * (.72 + .28 * Math.min(1, Math.max(0, (y + 3) / 6))), deck = l < -7.6 ? 6.4 : l > 10 ? 5.2 : 3.9, v = Math.min(deck - y, y + 2.6, 14.5 - Math.abs(l) - Math.max(0, 2 - y) * .5, this.flat ? 4 - Math.abs(w) : half - Math.abs(w)); f.d[i] = clamp(v, -4, 4);
      });
    }
    f.dirty.clear();
  }
  rig() { for (const s of this.ships) { const G = s.G = new THREE.Group(); for (const p of makeProp('rig', this.id, 7 + s.p.x | 0)) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = m.receiveShadow = true; G.add(m); } G.position.copy(s.p); if (s.turn) G.rotation.y = -Math.PI / 2; if (this.flat) G.position.z = -1.9; this.scene.add(G); } }
  aboard(x, z, y = 0) { return this.ships?.find(s => { let l = x - s.p.x, w = z - s.p.z; if (s.turn) [l, w] = [w, l]; return Math.abs(l) < 15.5 && Math.abs(w) < 7.5 && y < 10; }); }
  founder(s) { // one more voxel under the waves
    const f = this.field, a = f.nx, x0 = Math.max(1, Math.floor((s.p.x - (s.turn ? 7 : 16) - f.ox) / f.s)), x1 = Math.min(a - 2, Math.ceil((s.p.x + (s.turn ? 7 : 16) - f.ox) / f.s)), z0 = this.flat ? 0 : Math.max(1, Math.floor((s.p.z - (s.turn ? 16 : 7) - f.oz) / f.s)), z1 = this.flat ? f.nz - 1 : Math.min(f.nz - 2, Math.ceil((s.p.z + (s.turn ? 16 : 7) - f.oz) / f.s)), top = Math.min(f.ny - 2, Math.ceil((12 - f.oy) / f.s));
    for (let z = z0; z <= z1; z++) for (let y = 0; y <= top; y++) for (let x = x0; x <= x1; x++) { const i = x + a * (y + f.ny * z); f.d[i] = f.d[i + a]; f.dug[i] = f.dug[i + a]; }
    const c = v => Math.floor(v / 20); for (let z = c(z0 - 1); z <= c(z1 + 1); z++) for (let y = 0; y <= c(top + 1); y++) for (let x = c(x0 - 1); x <= c(x1 + 1); x++) f.dirty.add(x + ',' + y + ',' + z); f.flush(); s.down += f.s; this.hDirty = true;
    const q = this.mat.userData.ships[this.ships.indexOf(s)]; if (q) q.w = -s.down; s.G.position.y = -s.down; s.G.rotation.z = s.down * .022;
  }
  // Bowl with a raised lip. d is the distance from the middle, 1 at the lip
  crater(c, d) { return d < 1 ? c.h * (1.3 * d * d - 1) : d < 1.7 ? c.h * .3 * (1 - smooth(1, 1.7, d)) : 0; }
  shape3() {
    const n = this.no, g = this.b.gen, f = this.field, k = this.k * (g.isle || 1), R = 66 * k, hs = new Float32Array(f.nx * f.nz).fill(NaN), r = this.rand, arches = [], blobs = [], pits = Array.from({ length: Math.round((g.crater || 0) * k * k) }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * 54 * k, q = 4 + r() * r() * 12; return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: q, h: q * .42 }; });
    const H = (x, z) => {
      const rr = Math.hypot(x, z) / R + n.fbm2(x * .025, z * .025, 3) * .32, m = 1 - smooth(.5, 1, rr);
      const hill = n.fbm2(x * g.freq + 9, z * g.freq, 4) * 1.7 + .32, ri = Math.pow(Math.max(0, n.ridge2(x * .016 + 3, z * .016 - 8, 4)), 2.2);
      let h = -7 + m * (10 + Math.max(-.12, hill) * g.amp + ri * g.ridge * 1.6);
      if (g.mesa) { const t = 4.2, q = h / t, k = Math.floor(q); if (h > 2) h = lerp(h, (k + smooth(.55, .95, q - k)) * t + .6, .8); }
      for (const c of pits) { const d = Math.hypot(x - c.x, z - c.z) / c.r; if (d < 1.7) h = Math.max(Math.min(h, 1.6), h + this.crater(c, d) * m); }
      return h;
    };
    this.H = H;
    for (let i = 0; i < Math.round(g.arch * k * k); i++) { const a = r() * 6.28, d = (14 + r() * 30) * k, x = Math.cos(a) * d, z = Math.sin(a) * d; arches.push({ x, y: H(x, z) + .5, z, R: 5.5 + r() * 4, r: 1.5 + r() * .9, c: Math.cos(a + 1), s: Math.sin(a + 1) }); }
    for (let i = 0; i < Math.round(5 * k * k); i++) { const a = r() * 6.28, d = (10 + r() * 38) * k, x = Math.cos(a) * d, z = Math.sin(a) * d; blobs.push({ x, z, y: H(x, z) + 3, h: 6 + r() * 6, r: 3 + r() * 2.5 }); }
    return (x, y, z) => {
      const i = Math.round((x - f.ox) / f.s) + f.nx * Math.round((z - f.oz) / f.s); let h = hs[i]; if (h !== h) h = hs[i] = H(x, z);
      let v = (h - y) * .72;
      for (const b of blobs) { const d = Math.hypot(x - b.x, z - b.z); if (d < b.r + 6) v = smax(v, Math.min(b.r - d + n.n3(x * .2, y * .25, z * .2) * 1.8, (b.y + b.h * .5 - y)), 1.8); }
      for (const a of arches) { const dx = x - a.x, dz = z - a.z, u = dx * a.c + dz * a.s, w = -dx * a.s + dz * a.c, dy = y - a.y; const q = Math.hypot(u, dy * 1.05) - a.R; if (Math.abs(q) < 7 && Math.abs(w) < 7) v = smax(v, a.r + n.n3(x * .3, y * .3, z * .3) * .9 - Math.hypot(q, w), 1.6); }
      if (v > -6 && v < 6) v += n.fbm3(x * .11, y * .14, z * .11, 3) * 3.4 * (g.rough ?? 1) * smooth(-3, 6, y);
      return v;
    };
  }
  shape2() {
    const n = this.no, g = this.b.gen, r = this.rand, f = this.field, hs = [], isl = [], k = this.k * (g.isle || 1), L = 74 * k, ni = Math.max(2, Math.round((3 + g.arch * .6) * k)), pits = Array.from({ length: Math.round((g.crater || 0) * .55 * k) }, () => { const q = 4 + r() * 8; return { x: (r() * 2 - 1) * 58 * k, r: q, h: q * .5 }; });
    const H = x => {
      const e = Math.abs(x) / L, m = 1 - smooth(.8, 1, e + n.n2(x * .05, 3) * .06);
      let h = -7 + m * (17 + n.fbm2(x * g.freq * 1.1 + 5, 1.7, 4) * g.amp * 2.5 + Math.pow(Math.max(0, n.ridge2(x * .02 + 9, 4.4, 3)), 2) * g.ridge * 1.5);
      if (g.mesa) { const t = 5, q = h / t, k = Math.floor(q); if (h > 2) h = lerp(h, (k + smooth(.5, .95, q - k)) * t, .85); }
      for (const c of pits) { const d = Math.abs(x - c.x) / c.r; if (d < 1.7) h = Math.max(Math.min(h, 2), h + this.crater(c, d) * m); }
      return Math.min(h, 46);
    };
    this.H = H;
    for (let i = 0; i < ni; i++) { const x = lerp(-56 * k, 56 * k, (i + r()) / ni); isl.push({ x, y: Math.min(50, Math.max(H(x) + 9 + r() * 7, 18)), a: 6 + r() * 7, b: 2.2 + r() * 1.8 }); }
    return (x, y, z) => {
      const i = Math.round((x - f.ox) / f.s); let h = hs[i]; if (h === undefined) h = hs[i] = H(x);
      let v = (h - y) * .72;
      if (v > -6) v += n.fbm3(x * .1, y * .12, 5.5, 3) * 4.2 * (g.rough ?? 1) * smooth(-2, 6, y);
      if (v > -4 && y > 2) { const c = Math.abs(n.fbm2(x * .042 + 31, y * .062, 3)); v = Math.min(v, lerp(6, (c - .055) * 26, g.cave) + smooth(7, 2, y) * 6); }
      for (const q of isl) { const dx = (x - q.x) / q.a, dy = (y - q.y) / (y > q.y ? q.b * .7 : q.b * 1.7); const d = (1 - Math.hypot(dx, dy)) * q.b + n.n3(x * .25, y * .3, 2) * 1.1; if (d > v) v = d; }
      const w = 4.1 + n.n3(x * .16, y * .16, 9) * .8 + n.n3(x * .5, y * .5, 4) * .3 - Math.abs(z);
      return Math.min(smin(v, w, 1.5), v);
    };
  }
  level3() { // flatten a little podium for the menu line-up
    const f = this.field; let best = null; for (let i = 0; i < 60; i++) { const p = this.spot([], 0); let s = 0; for (let k = 0; k < 12; k++) { const q = k * .52; s += Math.abs(f.ground(p.x + Math.cos(q) * 7, p.y + 9, p.z + 3 + Math.sin(q) * 7, 30) - p.y); } if (!best || s < best.s) best = { p, s }; }
    const c = this.stage = best.p; f.region(V3(c.x, c.y, c.z + 4), 17, (i, d, x, y, z) => { const h = Math.hypot(x - c.x, (z - c.z - 4) * .85), k = 1 - smooth(8, 16, h); if (k > 0) f.d[i] = lerp(f.d[i], clamp((c.y - y) * .8, -4, 4), k); }); f.dirty.clear();
  }
  makeHeight() {
    const W = this.flat ? 256 : 160, D = this.flat ? 8 : 160; this.hd = { W, D, a: new Float32Array(W * D) };
    this.hTex = new THREE.DataTexture(this.hd.a, W, D, THREE.RedFormat, THREE.FloatType); this.hTex.minFilter = this.hTex.magFilter = this.r.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter; this.updateHeight();
  }
  updateHeight() {
    const { W, D, a } = this.hd, f = this.field;
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const x = f.ox + (i + .5) / W * f.nx * f.s, z = this.flat ? -8 + (j + .5) / D * 16 : f.oz + (j + .5) / D * f.nz * f.s; let y = this.level; if (f.at(x, y, z) <= 0) while (y > this.level - 8 && f.at(x, y, z) <= 0) y -= .5; a[i + j * W] = y; }
    this.hTex.needsUpdate = true;
  }
  backdrop() { // distant land so the horizon is never empty
    if (this.b.sky.tiles) { // somebody left the washing up out
      const K = ['mug', 'donut', 'berry', 'candle', 'fork', 'macaron', 'mug', 'donut', 'berry', 'mug', 'macaron', 'candle']; this.back = { geometry: { dispose() { } } }; K.forEach((k, i) => { const a = i / K.length * 6.283 + .3, d = (this.flat ? 175 : 185) + (i % 3) * 38, s = 15 + (i * 7 % 4) * 4; for (const p of makeProp(k, this.id, 31 + i * 7)) { const m = new THREE.Mesh(p.geo, p.mat); m.position.set(Math.sin(a) * d, -4, Math.cos(a) * d); m.scale.setScalar(s); m.rotation.y = i * 2.3; this.scene.add(m); } }); return;
    }
    const n = this.no, P = [], I = [], N = [], X = [], A = 220, R = 46, r0 = this.flat ? 120 : 190;
    const h = (r, a) => { const x = Math.cos(a) * r, z = Math.sin(a) * r, t = smooth(r0 * 1.1, r0 * 2.6, r), isle = n.fbm2(x * .004 + 40, z * .004, 3) * 2.2 + .12; return -9 + t * Math.max(0, isle + (r > 520 ? .35 : 0)) * (60 + 55 * Math.max(0, n.ridge2(x * .008, z * .008, 5))) * (this.b.sky.ring ? .3 : this.flat && this.b.sky.earth ? .42 : 1) + n.fbm2(x * .03, z * .03, 4) * 8 * t; };
    for (let i = 0; i <= R; i++) for (let j = 0; j < A; j++) { const r = r0 * Math.pow(6, i / R), a = j / A * 6.28318, y = h(r, a); P.push(Math.cos(a) * r, y, Math.sin(a) * r); X.push(0, 1, 0); }
    for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) { const a = i * A + j, q = i * A + (j + 1) % A; I.push(a, q, a + A, q, q + A, a + A); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(X, 3)); g.setIndex(I); g.computeVertexNormals();
    this.back = new THREE.Mesh(g, this.mat); this.back.frustumCulled = false; this.scene.add(this.back);
  }
  top(x, z) { const f = this.field, y = f.ground(x, f.oy + (f.ny - 2) * f.s, z, 90); return y; }
  plant() {
    const r = this.rand, f = this.field, dens = this.q.props;
    for (const [kind, count] of Object.entries(this.b.props)) {
      const small = ['flower', 'fern', 'shroomlet', 'shrub', 'bush'].includes(kind), tree = ['oak', 'jtree', 'palm', 'pine', 'deadtree', 'bigshroom', 'goldtree'].includes(kind), vars = small ? 3 : 4, n = Math.round(count * dens * (this.flat ? (small ? .6 : .75) * this.k : 1.15 * this.k * this.k));
      for (let v = 0; v < vars; v++) {
        const parts = makeProp(kind, this.id, this.seed % 1000 + v * 91 + kind.length), list = [];
        for (let i = 0, tries = 0; i < Math.ceil(n / vars) && tries < 400; tries++) {
          let x = (r() * 2 - 1) * this.half, z = this.flat ? (!small ? -1.7 - r() * 1.3 : (r() < .5 ? -1 : 1) * (1.1 + r() * 1.9)) : (r() * 2 - 1) * this.half; const y = this.top(x, z); if (y < 1.6 || this.aboard(x, z) || (this.stage && Math.hypot(x - this.stage.x, z - this.stage.z - 4) < (small ? 3.4 : 9))) continue;
          const no = f.normal(x, y, z, V3()); if (no.y < (small ? .72 : .84)) continue;
          const s = (this.flat && tree ? .72 : ['peppermill', 'spicejar', 'spiceheap'].includes(kind) && !this.flat ? 1.45 : 1) * (.75 + r() * .5), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(0, 1, 0).lerp(no, small ? .7 : .15).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), r() * 6.28));
          list.push({ p: V3(x, y - (small ? .03 : .16), z), q, s }); i++;
        }
        if (!list.length) continue;
        const ms = parts.map(p => { const m = new THREE.InstancedMesh(p.geo, p.mat, list.length); m.castShadow = kind !== 'flower' && kind !== 'shroomlet'; m.receiveShadow = true; if (p.mat.userData.depth) m.customDepthMaterial = p.mat.userData.depth; list.forEach((o, i) => m.setMatrixAt(i, new THREE.Matrix4().compose(o.p, o.q, V3(o.s, o.s, o.s)))); m.computeBoundingSphere(); m.boundingSphere.radius += 3; this.scene.add(m); return m; });
        this.props.push({ kind, ms, list, small, tall: { oak: 5, jtree: 7, palm: 5, pine: 3.4, deadtree: 3, bigshroom: 5, goldtree: 5, peppermill: 2, dish: 2, neon: 2.4, snailhut: 2, snailstatue: 2 }[kind] || 0 });
      }
    }
  }
  makeGrass() {
    this.grass = []; const g = this.b.grass; if (!g.n || !this.q.grass) return;
    const r = this.rand, f = this.field, geo = grassGeometry(), mat = foliageMaterial({ grass: true }), cells = new Map(), A = new THREE.Color(g.c0), B = new THREE.Color(g.c1), n = (this.flat ? 17000 * this.k : 100000 * this.k * this.k) * g.n * this.q.grass, CS = this.flat ? 20 : 17;
    mat.roughness = .8;
    for (let i = 0; i < n; i++) {
      const x = (r() * 2 - 1) * this.half, z = this.flat ? (r() * 2 - 1) * 4 : (r() * 2 - 1) * this.half; const y = this.top(x, z); if (y < 1.9 || this.aboard(x, z)) continue;
      const no = f.normal(x, y, z, V3()); if (no.y < .74) continue; if (this.stage && Math.hypot(x - this.stage.x, z - this.stage.z - 5) < 8 && r() < .93) continue; const pt = this.no.fbm2(x * .06, z * .06 + 8, 3); if (pt < -.2 + r() * .12) continue;
      const k = Math.floor(x / CS) + ',' + Math.floor(z / CS); let c = cells.get(k); if (!c) cells.set(k, c = []);
      c.push({ p: V3(x, y - .05, z), no, s: g.h * (.65 + r() * .7 + pt * .7), c: A.clone().lerp(B, clamp(.42 + pt * .9 + r() * .4)) });
    }
    for (const c of cells.values()) {
      const m = new THREE.InstancedMesh(geo, mat, c.length), up = V3(0, 1, 0); m.receiveShadow = true;
      c.forEach((o, i) => { const q = new THREE.Quaternion().setFromUnitVectors(up, o.no.lerp(up, .35).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(up, r() * 6.28)); m.setMatrixAt(i, new THREE.Matrix4().compose(o.p, q, V3(1.05, o.s * 1.35, 1.05))); m.setColorAt(i, o.c); });
      m.computeBoundingSphere(); m.userData = { pts: c.map(o => o.p), total: c.length }; m.layers.set(1); this.scene.add(m); this.grass.push(m);
    }
  }
  // Remove grass/props in a blast; big props go flying
  clear(c, R, push = 1) {
    const z = new THREE.Matrix4().makeScale(0, 0, 0), d = (p, q) => this.flat ? Math.hypot(p.x - q.x, p.y - q.y) : p.distanceTo(q);
    for (const m of this.grass) { const s = m.boundingSphere; if (s && s.center.distanceTo(c) > s.radius + R) continue; let ch = false; m.userData.pts.forEach((p, i) => { if (p.y > -900 && d(p, c) < R + .15) { m.setMatrixAt(i, z); p.y = -999; ch = true; } }); if (ch) m.instanceMatrix.needsUpdate = true; }
    for (const P of this.props) P.list.forEach((o, i) => {
      if (o.gone || d(o.p, c) > R + .7) return; o.gone = true;
      const G = new THREE.Group(); for (const m of P.ms) { m.setMatrixAt(i, z); m.instanceMatrix.needsUpdate = true; const f = new THREE.InstancedMesh(m.geometry, m.material, 1); f.setMatrixAt(0, new THREE.Matrix4()); f.castShadow = true; f.customDepthMaterial = m.customDepthMaterial; f.frustumCulled = false; G.add(f); }
      G.position.copy(o.p); G.quaternion.copy(o.q); G.scale.setScalar(o.s); this.scene.add(G);
      const v = o.p.clone().sub(c); if (this.flat) v.z = 0; v.normalize(); v.y = Math.abs(v.y) + .9; v.multiplyScalar((7 + Math.random() * 6) * push); if (this.flat) v.z += (Math.random() - .3) * 5;
      this.flying.push({ G, v, w: V3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(9), t: 0, s: o.s });
    });
  }
  explode(c, R, scorch = 1) { if (!this.noSink) { const s = this.aboard(c.x, c.z, c.y); if (s && !s.sunk) { s.hp -= R; if (s.hp <= 0) { s.sunk = 1; this.sinking = 1; this.onSink?.(s); } } } this.field.carve(c, R, scorch); this.clear(c, R); this.field.flush(); this.hDirty = true; U.uBlast.value.set(c.x, c.y, c.z, Math.min(2, R * .3)); }
  grow(c, R) { this.field.add(c, R); this.clear(c, R, .5); this.field.flush(); this.hDirty = true; }
  // Metres of dry land around p, up to max. In 2D only left and right count
  shore(p, max) {
    const f = this.field, n = this.flat ? 2 : 12; for (let r = 2; r <= max; r += 2) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, x = p.x + Math.cos(a) * r, z = this.flat ? p.z : p.z + Math.sin(a) * r; if (f.ground(x, p.y + 7, z, 90) < this.level + .5) return r - 2; } return max;
  }
  spot(used, min, dry = 0) { // a decent place to stand, dry metres from the water if the map has room
    const f = this.field, boat = Math.random() < .3; let wet = null, wd = -1;
    for (let t = 0; t < 900; t++) {
      const x = (Math.random() * 2 - 1) * this.half * .88, z = this.flat ? 0 : (Math.random() * 2 - 1) * this.half * .88; const y0 = this.flat && Math.random() < .3 ? 6 + Math.random() * 30 : f.oy + (f.ny - 2) * f.s; if (f.at(x, y0, z) > -1) continue;
      const y = f.ground(x, y0, z, 90); if (y < this.level + 2.2 || f.normal(x, y, z).y < .8 || f.at(x, y + 1.4, z) > -.8) continue;
      const p = V3(x, y, z), m = min * (1 - t / 1000); if (!used.every(u => u.distanceTo(p) > m)) continue; if (!dry) return p;
      if (this.aboard(x, z, y)) { if (boat) return p; continue; } const d = this.shore(p, dry); if (d >= dry * Math.min(1, 1.25 - t / 1000)) return p; if (d > wd) { wd = d; wet = p; }
    }
    return wet || V3(0, this.top(0, 0), 0);
  }
  update(dt, cam) {
    this.sky.position.copy(cam.position); U.uBlast.value.w *= Math.exp(-dt * 2.6);
    this.level += (this.targetLevel - this.level) * Math.min(1, dt * .8); this.water.position.y = this.level;
    if (Math.abs(this.level - (this.hLevel ?? 0)) > .3) { this.hLevel = this.level; this.hDirty = true; }
    if (this.sinking && !this.noSink) { this.sinking = 0; for (const s of this.ships) if (s.sunk && s.down < 9.5) { this.sinking = 1; if ((s.t += dt) > .3) { s.t = 0; this.founder(s); } } }
    if (this.hDirty) { this.hDirty = false; this.updateHeight(); }
    if (!this.flat) this.unblock(cam);
    if (!this.flat) for (const m of this.grass) { const d = Math.max(0, m.boundingSphere.center.distanceTo(cam.position) - m.boundingSphere.radius); m.count = Math.ceil(m.userData.total * clamp(1.15 - d / 95, .22, 1)); }
    for (let i = this.flying.length; i--;) { const o = this.flying[i]; o.t += dt; o.v.y -= 18 * dt; o.G.position.addScaledVector(o.v, dt); o.G.rotation.x += o.w.x * dt; o.G.rotation.y += o.w.y * dt; o.G.rotation.z += o.w.z * dt; if (o.t > .3 && this.field.at(o.G.position.x, o.G.position.y, o.G.position.z) > 0) { o.v.y = Math.abs(o.v.y) * .35; o.v.x *= .6; o.v.z *= .6; o.w.multiplyScalar(.5); } if (o.t > 2.4) o.G.scale.setScalar(o.s * Math.max(.001, 1 - (o.t - 2.4))); if (o.t > 3.4 || o.G.position.y < this.level - 4) { this.scene.remove(o.G); this.flying.splice(i, 1); } }
  }
  unblock(cam) {
    const a = cam.position, d = (this.lookAt || V3()).clone().sub(a), L = Math.max(.1, d.length()), q = V3(), Z = new THREE.Matrix4().makeScale(0, 0, 0); d.multiplyScalar(1 / L);
    for (const P of this.props) if (P.tall) P.list.forEach((o, i) => { if (o.gone) return; q.copy(o.p); q.y += P.tall * o.s; q.sub(a); const t = clamp(q.dot(d), 0, L - 1.5), near = q.addScaledVector(d, -t).length() < 2.7 * o.s; if (near !== !!o.hid) { o.hid = near; for (const m of P.ms) { m.setMatrixAt(i, near ? Z : new THREE.Matrix4().compose(o.p, o.q, V3(o.s, o.s, o.s))); m.instanceMatrix.needsUpdate = true; } } });
  }
  dispose() { this.field.dispose(); this.mat.userData.dispose(); this.envRT.dispose(); this.hTex.dispose(); this.back.geometry.dispose(); for (const p of this.props) p.ms.forEach(m => { m.geometry.dispose(); m.dispose(); }); for (const g of this.grass) g.dispose(); this.scene.clear(); }
}
