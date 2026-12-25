// Records every shot, keeps the best one, and plays it back in slow motion at the end of the match
import { V3 } from './shared.js';
import { model } from './weapons.js';
import { clamp, lerp } from './noise.js';
const LOG = { fx: ['boom', 'chunks', 'splash', 'puff', 'trail', 'stars', 'beam', 'add', 'light'], audio: ['boom', 'splash', 'thud', 'bounce', 'sfx'], world: ['explode', 'grow', 'clear'], pipe: ['shock'] }, N = 11, MAX = 400;
// Wraps a shared object so calls made by the game are noted while a shot is being recorded
export function tap(G, name, obj) {
  const cache = {}; return new Proxy(obj, {
    get(t, k) { const v = t[k]; if (typeof v !== 'function') return v; return cache[k] ||= LOG[name].includes(k) ? (...a) => { G.rec?.log(name, k, a); return t[k](...a); } : v.bind(t); },
    set(t, k, v) { t[k] = v; return true; },
  });
}
const spare = []; // terrain snapshots are a few megabytes each, so reuse them
const snap = f => { const s = spare.pop(), ok = s && s.d.length === f.d.length, o = ok ? s : { d: new Float32Array(f.d.length), g: new Uint8Array(f.d.length) }; o.d.set(f.d); o.g.set(f.dug); return o; };
export const forget = r => { if (r?.f) { spare.push(r.f); if (spare.length > 3) spare.shift(); r.f = null; } };
function restore(f, s) { // put a snapshot back, rebuilding only the chunks that differ
  const { nx, ny } = f, C = 20, d = f.d, e = s.d; for (let i = 0; i < d.length; i++) if (d[i] !== e[i]) { const x = i % nx, y = (i / nx | 0) % ny, z = i / (nx * ny) | 0; d[i] = e[i]; for (let c = (z - 1) / C | 0; c <= (z + 1) / C; c++) for (let b = (y - 1) / C | 0; b <= (y + 1) / C; b++) for (let a = (x - 1) / C | 0; a <= (x + 1) / C; a++) f.dirty.add(a + ',' + b + ',' + c); }
  f.dug.set(s.g); f.flush();
}
export class Recorder {
  constructor(G) { this.G = G; this.f = snap(G.field); this.frames = []; this.calls = []; this.bodies = new Map(); this.mo = []; this.u = G.active; this.held = G.weapon; this.level = G.world.level; this.graves = G.graves.length; this.n = 0; }
  log(o, k, a) { if (this.calls.length < 6000 && this.frames.length < MAX) this.calls.push([this.n / 60, o, k, a.map(x => x?.isVector3 ? x.clone() : x)]); }
  frame() {
    if (this.n++ % 2 || this.frames.length >= MAX) return; const G = this.G, u = new Float32Array(G.units.length * N), b = [];
    G.units.forEach((x, i) => { const m = x.m; u.set([x.p.x, x.p.y, x.p.z, x.vy, m.tilt.rotation.x, m.walk, m.walkAmt, m.air, m.aim, x.dead ? 0 : 1, x.ice ? 1 : 0], i * N); });
    for (const x of [...G.projs, ...G.objs]) { let id = this.bodies.get(x); if (id === undefined) { this.bodies.set(x, id = this.mo.length); this.mo.push({ mo: x.mo, shot: G.projs.includes(x) }); } const q = x.m.quaternion, p = x.m.position; b.push([id, p.x, p.y, p.z, q.x, q.y, q.z, q.w, x.m.scale.x]); } this.frames.push({ u, b });
  }
  judge() { // how good was that?
    const G = this.G; let s = 0, own = 0, kind = 'replay'; const h = G.turnHits || [], hit = new Set();
    for (const [src, x, n] of h) { if (!src) continue; hit.add(x); if (x === src) own += n * .7; else if (x.team === src.team) own += n * 1.2; else s += n; }
    let wet = 0; G.units.forEach((x, i) => { const was = this.frames[0]?.u[i * N + 9]; if (!was || (!x.dead && x.hp > 0)) return; const foe = x.team !== this.u.team; if (foe) s += 45; else own += 40; if (x.dead) wet++; });
    if (own > s) kind = 'own'; else if (wet) kind = 'drown'; this.kind = kind; return this.score = Math.max(s, own) + hit.size * 6;
  }
}
export class Replay {
  constructor(G, rec, done) {
    this.G = G; this.r = rec; this.done = done; this.t = -.35; this.c = 0; this.app = G.cam; const W = G.raw.world, sc = W.scene; this.now = snap(G.field); this.keep = { level: W.level, target: W.targetLevel, focus: G.focus, u: G.units.map(x => ({ p: x.p.clone(), vy: x.vy, on: !!x.m.root.parent, a: x.m.armed, cheer: x.m.cheer })) };
    restore(G.field, rec.f); W.level = W.targetLevel = rec.level; W.noSink = 1; G.graves.forEach((g, i) => { if (i >= rec.graves) g.m.visible = false; }); for (const b of [...G.projs, ...G.objs]) b.m.visible = false;
    for (const x of G.units) { sc.add(x.m.root); x.m.cheer = 0; x.m.scared = 0; x.m.hold(null); } rec.u.m.hold(model(G.WEAPONS[rec.held].held)); this.ms = rec.mo.map(b => { const m = model(b.mo); m.visible = false; sc.add(m); return m; });
    const big = rec.calls.find(c => c[2] === 'explode' || c[2] === 'splash'); this.hot = big ? big[0] : rec.frames.length / 60; this.len = Math.min((rec.frames.length - 1) / 30, this.hot + 5); this.F = { p: rec.u.p.clone(), v: V3() }; G.focus = this.F; this.pose(0, 0); G.cam.cut = 1;
  }
  pose(t, dt) {
    const R = this.r, G = this.G, q = clamp(t * 30, 0, R.frames.length - 1), i = q | 0, k = q - i, a = R.frames[i], b = R.frames[Math.min(i + 1, R.frames.length - 1)]; let far = null, fd = 1.2;
    G.units.forEach((x, n) => { const o = n * N, m = x.m, A = a.u, B = b.u; m.root.visible = !!A[o + 9]; const p = V3(lerp(A[o], B[o], k), lerp(A[o + 1], B[o + 1], k), lerp(A[o + 2], B[o + 2], k)); m.root.position.copy(p); m.root.rotation.y = lerp(A[o + 3], B[o + 3], k); m.tilt.rotation.x = Math.abs(B[o + 4] - A[o + 4]) > 3 ? A[o + 4] : lerp(A[o + 4], B[o + 4], k); m.walk = A[o + 5]; m.walkAmt = A[o + 6]; m.air = A[o + 7]; m.aim = A[o + 8]; m.update(dt); const z = R.frames[0].u, d = Math.hypot(p.x - z[o], p.y - z[o + 1], p.z - z[o + 2]); if (A[o + 9] && x !== R.u && d > fd) { fd = d; far = p; } });
    for (const m of this.ms) m.visible = false; let shot = null; for (const s of a.b) { const m = this.ms[s[0]], e = b.b.find(z => z[0] === s[0]) || s; m.visible = true; m.position.set(lerp(s[1], e[1], k), lerp(s[2], e[2], k), lerp(s[3], e[3], k)); m.quaternion.set(s[4], s[5], s[6], s[7]); m.scale.setScalar(s[8]); if (R.mo[s[0]].shot && !shot) shot = { p: m.position, v: V3(e[1] - s[1], e[2] - s[2], e[3] - s[3]).multiplyScalar(30) }; }
    const to = shot?.p || far || (t > this.hot ? this.F.p : R.u.m.root.position); this.F.p.copy(to); if (shot) this.F.v.copy(shot.v); else this.F.v.set(0, 0, 0);
  }
  step(dt) {
    const rate = this.t < 0 ? 1 : Math.abs(this.t - this.hot - .2) < .45 ? .2 : .62, W = this.G.raw; this.t += dt * rate; const c = this.r.calls; for (; this.c < c.length && c[this.c][0] <= this.t; this.c++) { const [, o, k, a] = c[this.c]; if (o === 'G') this.G[k](...a); else W[o][k](...a); }
    this.pose(this.t, dt * rate); const late = this.t > this.len; if (late) this.hold = (this.hold || 0) + dt; if (this.skip || (late && (!this.G.voice.talking || this.hold > 5))) this.end();
  }
  abort() { if (this.over) return; try { this.end(); } catch (e) { console.error(e); if (!this.told) this.done(); } }
  end() {
    if (this.over) return; this.over = 1;
    const G = this.G, W = G.raw.world, K = this.keep; restore(G.field, this.now); spare.push(this.now); W.level = K.level; W.targetLevel = K.target; W.noSink = 0; W.hDirty = true; for (const m of this.ms) W.scene.remove(m); G.graves.forEach(g => { g.m.visible = true; }); for (const b of [...G.projs, ...G.objs]) b.m.visible = true;
    G.units.forEach((x, i) => { const k = K.u[i]; x.p.copy(k.p); x.vy = k.vy; x.m.root.position.copy(k.p); x.m.root.visible = true; x.m.tilt.rotation.x = 0; x.m.air = x.m.walkAmt = 0; x.m.cheer = k.cheer; x.m.hold(null); if (!k.on) W.scene.remove(x.m.root); }); G.focus = K.focus; G.cam.cut = 1; G.cos = []; this.told = 1; this.done();
  }
}
