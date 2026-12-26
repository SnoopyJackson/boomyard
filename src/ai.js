// Computer players. Every team has a temper: it picks who to bother, how to walk and which weapons it loves.
// The planning is brute force (simulate lots of shots, keep the best), spread over many frames so phones stay smooth.
import { V3 } from './shared.js';
import { WEAPONS } from './weapons.js';
import { rand, pick, clamp } from './noise.js';
const WOB = { easy: .1, normal: .048, hard: .012 }, SLIP = { easy: .26, normal: .12, hard: .03 }, WARM = { easy: [1.5, 1.15, .85], normal: [1.35, 1, .75], hard: [1.2, 1, .8] };
const LOB = Math.PI / 2;
// tag: shown in the team list. go: how they walk. like: weapon fondness. want: how much they fancy hitting f.
// care: how much friends matter. slip: how often they fluff it. fast: thinking speed. mood: when they shout about it
export const TEMPER = {
  pig: { tag: 'Picks on the strongest', go: 'near', like: { truffle: 1.4, barrel: 1.4, mudz: 1.2 }, want: (f, u, G, all) => f.hp >= Math.max(...all.map(x => x.hp)) ? 1.6 : 1, slip: 1.2, mood: 'FOR GLORY!', when: (u, G, all) => all.some(f => f.hp > u.hp + 15) },
  frog: { tag: 'Calm, until you hurt a friend', go: 'near', angry: 'charge', like: { tadpole: 1.3, tongue: 1.3 }, steady: t => (t.anger || 0) > 70 ? .45 : 1, mood: 'NOT CALM!', when: u => (u.team.anger || 0) > 70 },
  raccoon: { tag: 'Loots crates, robs the weak', go: 'crates', like: { trash: 1.3, dumpster: 1.3, swap: 2 }, want: (f, u, G, all) => f.hp <= Math.min(...all.map(x => x.hp)) ? 1.6 : 1, mood: 'SHINY!', when: (u, G) => !!loot(G, u, 24) },
  kitten: { tag: 'Holds grudges forever', go: 'stay', like: { pointer: 1.4, yarn: 1.2 }, want: (f, u) => f === u.team.grudge ? 2.6 : 1, sulk: .05, mood: 'GRUDGE!', when: u => !!u.team.grudge && !u.team.grudge.dead },
  croc: { tag: 'Charges in, says sorry', go: 'charge', like: { blunder: 1.5, pan: 1.6, geyser: 1.3, chomper: 1.3 }, want: (f, u) => 1 + .8 * Math.max(0, 1 - f.p.distanceTo(u.p) / 14), slip: 1.1, mood: 'HUG TIME!', when: (u, G, all) => all.some(f => f.p.distanceTo(u.p) < 20) },
  penguin: { tag: 'By the book, from far away', go: 'away', like: { freeze: 1.3, sardines: 1.2, blunder: .7, pan: .8 }, care: 1.5, slip: .4, aim: .75, shield: .5, mood: 'AS PLANNED.', when: (u, G, all) => all.every(f => f.p.distanceTo(u.p) > 12) },
  goose: { tag: 'Picks one victim and stalks them', go: 'stalk', like: { honk: 1.5, egg: 1.3 }, want: (f, u) => f === u.team.victim ? 2.2 : 1, aim: .85, mood: 'YOU.', when: () => true },
  goat: { tag: 'No plan. No fear. No brakes', go: 'charge', like: { headbutt: 2.2, scream: 1.6, barrel: 1.5 }, care: .35, slip: 1.9, fast: 1.3, mood: 'AAAAH!', when: () => true },
  hamster: { tag: 'Runs about, thinks later', go: 'wander', like: { wheel: 1.5, corn: 1.2 }, slip: 1.3, fast: 1.9, mood: 'COFFEE!', when: () => true },
  octopus: { tag: 'Shows off a new weapon every turn', go: 'near', like: { ink: 1.3, slap: 1.5 }, variety: .3, shield: .25, mood: 'TODAY ONLY!', when: u => (u.team.tried?.length || 0) > 1 },
};
const foesOf = (G, u) => G.units.filter(x => !x.dead && x.team !== u.team), near = (u, l) => [...l].sort((a, b) => a.p.distanceTo(u.p) - b.p.distanceTo(u.p))[0];
const loot = (G, u, R) => G.objs.filter(o => ['hp', 'gun'].includes(o.S.crate) && o.p.distanceTo(u.p) < R && Math.abs(o.p.y - u.p.y) < 7).sort((a, b) => a.p.distanceTo(u.p) - b.p.distanceTo(u.p))[0];
// Would this shove end in the sea? Easier opponents hardly think of it
const SEA = { easy: .1, normal: .3, hard: 1 };
function dunk(G, x, v) {
  if (x.boss) return 0; const W = SEA[G.cfg.difficulty], p = x.p.clone(), q = v.clone(), h = .06, f = G.field; if (G.world.b.grav) q.multiplyScalar(.78); p.y += .3;
  for (let t = 0; t < 4; t += h) { q.y -= G.gr * h; p.addScaledVector(q, h); if (p.y < G.world.level - .3) return W; if (t > .12 && f.at(p.x, p.y + .5, p.z) > -.4) return f.ground(p.x, p.y + 1.5, p.z, 6) < G.world.level + .5 ? .6 * W : 0; } return 0;
}
export class Brain {
  constructor(G, u) {
    this.G = G; this.u = u; this.t = 0; this.phase = 'go'; const T = this.T = TEMPER[u.team.species] || {}, all = foesOf(G, u), t = u.team, D = G.cfg.difficulty;
    this.fast = (T.fast || 1); this.wob = WOB[D] * (T.aim || 1) * (T.steady?.(t) || 1) * (u.blind ? 5 : 1); this.slip = !u.boss && rand() < SLIP[D] * (T.slip || 1) ? pick(['strong', 'wind', 'fuse']) : null; this.nap = !u.boss && D !== 'hard' && rand() < (T.sulk || 0);
    if (T.go === 'stalk' && (!t.victim || t.victim.dead) && all.length) t.victim = pick(all); if (t.grudge?.dead) t.grudge = null;
    this.mood = !u.boss && all.length && T.when?.(u, G, all) ? T.mood : null; this.dance = !u.boss && rand() < .09 ? 2.7 : 0; this.plan = null; this.jumps = 0; this.stuck = 0; this.free = 0; this.route();
  }
  // ---- walking ----
  route() {
    const { G, u, T } = this; this.to = null; this.walk = 0; if (u.boss) return; const all = foesOf(G, u); if (!all.length) return; const go = T.angry && this.mood ? T.angry : T.go, c = loot(G, u, go === 'crates' ? 24 : u.hp < 60 ? 13 : 7), n = near(u, all), D = n.p.distanceTo(u.p);
    if (c) { this.to = c; this.walk = 5; this.stop = .3; return; }
    if (go === 'charge') { if (D < 28) { this.to = n; this.walk = 3.6; this.stop = 2.1; } } else if (go === 'stalk') { this.to = u.team.victim; this.walk = 2.2; this.stop = 6; }
    else if (go === 'away') { if (D < 11) { this.to = n; this.away = 1; this.walk = 2; this.stop = 0; } } else if (go === 'wander') { const a = G.flat ? (rand() < .5 ? 0 : Math.PI) : rand(6.28); this.to = { p: u.p.clone().add(V3(Math.cos(a) * 9, 0, Math.sin(a) * 9)) }; this.walk = rand(.8, 1.8); this.stop = 1; }
    else if (go !== 'stay' && rand() < .6) { this.to = n; this.walk = rand(.5, 1.6); this.stop = 2.2; }
  }
  safe(d, k = 1.7) { const { G, u } = this, p = u.p.clone().addScaledVector(d, k), g = G.field.ground(p.x, u.p.y + 1.6, p.z, 6); return g > G.world.level + .9 && g > u.p.y - 2.4 && !G.objs.some(o => o.S.mine && o.p.distanceTo(p) < 3.6); }
  hop(d) { // jump only if the landing is dry
    const { G, u } = this, p = u.p.clone(), v = d.clone().multiplyScalar(5.4), f = G.field; v.y = 9.6; let ok = 0;
    for (let t = 0; t < 2.4; t += .04) { v.y -= G.gr * .04; p.addScaledVector(v, .04); if (p.y < G.world.level) return false; if (v.y < 0 && f.at(p.x, p.y + .5, p.z) > -.55) { ok = f.normal(p.x, p.y + .5, p.z).y > .5 && p.y > G.world.level + .9; break; } }
    if (!ok || G.objs.some(o => o.S.mine && o.p.distanceTo(p) < 3.6)) return false; u.ground = false; u.v.copy(d).multiplyScalar(5.4); u.v.y = 9.6; u.m.bump(3); G.audio.sfx('jump', u.p); return true;
  }
  steer(dt) { // true once there is nowhere left to walk
    const { G, u } = this; if (!u.ground) return false; u.move.set(0, 0, 0); if (!this.to || this.walk <= 0 || this.to.gone || this.to.dead) return true; this.walk -= dt;
    const d = this.to.p.clone().sub(u.p).setY(0); if (G.flat) d.z = 0; const L = d.length(); if (L < this.stop) return true; d.multiplyScalar(1 / (L || 1)); if (this.away) d.negate(); if (L < .05 || !this.safe(d)) return true;
    this.stuck = this.at && this.at.distanceTo(u.p) < dt * 1.5 ? this.stuck + dt : 0; this.at = u.p.clone(); if (this.stuck > .16) { this.stuck = 0; if (this.jumps++ > 3 || !this.hop(d)) return true; return false; } u.move.copy(d); return false;
  }
  // After shooting: step away from whatever is about to go off
  retreat() {
    const { G, u } = this; if (!u.ground || u.dead || u.boss || u.dash) return; const c = u.p, bad = [...G.projs, ...G.objs].filter(b => b.S.boom && !b.idle && (b.S.mine ? b.owner === u : b.fuse !== null || b.fuseNow !== undefined) && b.p.distanceTo(c) < (b.S.boom.R * 1.5 + 2.5)).sort((a, b) => a.p.distanceTo(c) - b.p.distanceTo(c))[0]; u.move.set(0, 0, 0); if (!bad) return;
    const d = c.clone().sub(bad.p).setY(0); if (G.flat) d.z = 0; if (d.length() < .05) d.set(1, 0, 0); d.normalize(); for (const a of G.flat ? [0] : [0, .7, -.7, 1.3, -1.3]) { const q = d.clone().applyAxisAngle(V3(0, 1, 0), a); if (this.safe(q, 1.3)) { u.move.copy(q); return; } }
  }
  // ---- the turn, frame by frame ----
  step(dt) {
    const { G, u, T } = this; this.t += dt * this.fast; if (this.dance > 0) { if (!this.danced) { this.danced = 1; G.taunt(); } this.dance -= dt; this.t = Math.min(this.t, .9); return; }
    if (this.phase === 'go') { if (this.t < 1.25) return; if (this.mood && !this.told) { this.told = 1; G.ui.floatAt(u.center().add(V3(0, 1.8, 0)), this.mood, '#ffe070'); } if (this.steer(dt)) this.next('think'); }
    else if (this.phase === 'think') { u.move.set(0, 0, 0); if (!u.ground || this.t < .2) return; this.gen ||= this.search(); const t0 = performance.now(); let r; do r = this.gen.next(); while (!r.done && performance.now() - t0 < 4); if (!r.done) return; this.gen = null; const p = this.plan = r.value; G.select(p.w, 1); this.aim = p.dir ? p.dir.clone().add(V3(0, (p.el - Math.asin(clamp(p.dir.y, -1, 1))), 0)).normalize() : G.dirFrom(p.yaw ?? u.yaw, p.el ?? 0); this.next('aim'); G.audio.click(); }
    else if (this.phase === 'aim') { const c = G.aimDir; if (G.flat && Math.sign(c.x) !== Math.sign(this.aim.x)) c.x = Math.abs(c.x) * Math.sign(this.aim.x) || .1; c.lerp(this.aim, 1 - Math.exp(-dt * 6 * this.fast)).normalize(); if (this.t > 1.1) { c.copy(this.aim); this.next('fire'); } }
    else this.shoot();
  }
  next(p) { this.phase = p; this.t = 0; }
  shoot() {
    const { G, u, plan: p } = this, W = WEAPONS[p.w], t = u.team;
    if (W.kind === 'shot') { G.charging = true; G.charge = Math.min(p.pw, this.t / this.fast * .85); if (G.charge < p.pw) return; if (W.fuse) G.fuse = p.fuse || 3; this.note(p); return G.fire(p.pw); }
    if (this.t < .35 || (W.kind === 'gun' && G.shots > 0 && this.t < 1.2)) return;
    if (W.kind === 'gun' && G.shots > 0) { const f = p.foe && !p.foe.dead ? p.foe : near(u, foesOf(G, u)); if (f) G.aimDir.copy(f.center().sub(u.center()).normalize()); }
    const s = G.shots; if (!s) this.note(p); G.fire(1, p.target); if (G.state !== 'play') return;
    if (W.kind === 'gun' && G.shots > s) { this.t = .36; return; } // second barrel
    if (W.free && this.free < 4) { this.free++; this.next('think'); this.t = -.7; return; } // coffee, swap or landscaping: carry on with the turn
    this.t = .3; if ((this.fails = (this.fails || 0) + 1) > 3) { if (p.w !== 'drain' && !this.plainB && t.ammo.drain) { this.plainB = 1; this.fails = 0; this.next('think'); } else G.endAction(0); }
  }
  note(p) { const t = this.u.team, f = p.foe; if (WEAPONS[p.w].free) return; t.tried = [...(t.tried || []).slice(-5), p.w]; if (!f) return; const m = t.shots ||= new Map(), o = m.get(f); m.set(f, o && o.p.distanceTo(f.p) < 4 && o.from.distanceTo(this.u.p) < 6 ? { p: f.p.clone(), from: this.u.p.clone(), n: o.n + 1 } : { p: f.p.clone(), from: this.u.p.clone(), n: 1 }); }
  // ---- choosing ----
  *search() {
    const { G, u, T } = this, t = u.team, inv = t.ammo, foes = foesOf(G, u), o = u.center(), f = G.field, L = G.world.level; if (!foes.length || this.nap) return { w: 'skip' }; foes.sort((a, b) => a.p.distanceTo(o) - b.p.distanceTo(o)); const n0 = foes[0], D0 = n0.p.distanceTo(u.p), care = T.care ?? 1;
    const has = w => (inv[w] || 0) !== 0, open = p => !f.ray(p.clone().add(V3(0, 2.5, 0)), V3(0, 1, 0), 32), ground = (p, up = 6) => f.ground(p.x, p.y + up, p.z, 40);
    if (!u.boss && this.free < 2) { // things that do not end the turn
      if (has('espresso') && rand() < .6) return { w: 'espresso', yaw: u.yaw, el: 0 };
      if (has('swap') && !G.party.random && rand() < (T.like?.swap ? .5 : .2)) { const x = foes.find(x => !x.boss && x.p.y > u.p.y + 3 && !x.frozen && !f.ray(o, x.center().sub(o).normalize(), x.center().distanceTo(o) - 1)); if (x) { const d = x.center().sub(o).normalize(); return { w: 'swap', dir: d, yaw: G.yawTo(o, x.p), el: Math.asin(d.y) }; } }
      if (has('can') && T.shield && u.hp < 90 && D0 > 13 && rand() < T.shield) { const d = n0.p.clone().sub(u.p).setY(0).normalize(), q = u.p.clone().addScaledVector(d, 5.2); q.y = ground(q); if (q.y > L + .5 && Math.abs(q.y - u.p.y) < 3 && !G.units.some(x => !x.dead && x !== u && x.p.distanceTo(q) < 4)) return { w: 'can', target: q, yaw: G.yawTo(o, q), el: .1 }; }
    }
    const want = new Map(foes.map(x => [x, (T.want && !u.boss ? T.want(x, u, G, foes) : 1)])), lk = w => (T.like?.[w] || 1) * (T.variety && t.tried?.includes(w) ? T.variety : 1) * (WEAPONS[w].ammo > 0 ? .88 : 1), opts = [], add = p => { p.s *= lk(p.w) * rand(.9, 1.1); opts.push(p); };
    // What a blast at p is worth. The careful version also asks who ends up in the sea
    const worth = (p, B, deep) => {
      let s = 0; for (const x of G.units) {
        if (x.dead) continue; const c = x.center(), d = Math.max(0, c.distanceTo(p) - (x.boss ? 1.6 : .5)), reach = B.R * 1.35; if (d > reach) continue; const k = 1 - d / reach; let v = Math.min(x.hp, B.dmg * k) + (B.dmg * k >= x.hp ? 25 : 0) + (B.freeze && !x.frozen && !x.boss ? 14 : 0) + (B.ink && !x.inked ? 12 : 0);
        if (deep) { const q = c.sub(p); if (G.flat) q.z = 0; if (q.length() < .05) q.set(0, 1, 0); q.normalize(); q.y = Math.max(q.y, .25) + .35; v += dunk(G, x, q.normalize().multiplyScalar(B.push * (.35 + .75 * k))) * (18 + x.hp * .7); }
        s += x.team === t ? (x === u ? -2 * Math.max(care, .6) : -1.4 * care) * v : v * want.get(x);
      } return s;
    };
    const all = Object.keys(WEAPONS).filter(w => has(w) && (u.arms ? u.arms.includes(w) : WEAPONS[w].sp !== 'boss') && !(this.plainB && w !== 'drain')); let n = 0;
    for (const w of all) {
      const W = WEAPONS[w];
      if (W.kind === 'shot') {
        if (rand() < .25 && w !== 'drain' && all.length > 4 && !u.boss) continue; const S = this.slip === 'wind' ? { ...W.proj, wind: 0 } : W.proj; let best = null; const mult = W.burst ? Math.min(W.burst, 3) * .75 : S.cluster ? 1.8 : S.hole ? 1.3 : 1;
        const shot = (yaw, el, pw, fuse, deep, foe) => { const d = G.dirFrom(yaw, el), e = G.simulate(W.fuse ? { ...S, fuse } : S, u.muzzle(d), d.clone().multiplyScalar(S.speed * pw)); if (!e) return; let s = worth(e, S.boom, deep) * mult; if (s <= 0) { const m = foes.reduce((m, x) => Math.min(m, x.p.distanceTo(e)), 99); s = -m * .15 - (e.distanceTo(o) < S.boom.R * 1.5 ? 60 : 0); } if (!best || s > best.s) best = { s, yaw, el, pw, fuse, foe, e }; };
        const marks = [...foes].sort((a, b) => want.get(b) / (12 + b.p.distanceTo(o)) - want.get(a) / (12 + a.p.distanceTo(o))).slice(0, 4);
        for (const x of marks) { const yaw = G.yawTo(o, x.p); for (let e = -.35; e < 1.4; e += .17) { for (let p = .3; p <= 1.001; p += .1) shot(yaw, e, p, 3, 0, x); yield; } }
        if (best) { best.s = -99; for (let i = 0; i < 40; i++) { const b = best; shot(b.yaw + (G.flat || !i ? 0 : rand(-.05, .05)), b.el + (i ? rand(-.08, .08) : 0), clamp(b.pw + (i ? rand(-.05, .05) : 0), .15, 1), W.fuse && i ? pick([2, 3, 4]) : b.fuse, 1, b.foe); if (++n % 6 === 0) yield; } best.foe = near({ p: best.e }, foes); add({ w, ...best }); }
      } else if (W.kind === 'gun' || W.kind === 'tongue') {
        for (const x of foes) { const d = x.center().sub(o), R = d.length(); if (R > (W.range || 22)) continue; d.normalize(); if (f.ray(o, d, R - .4)) continue; if (G.units.some(y => !y.dead && y !== u && y.team === t && Math.abs(y.center().sub(o).dot(d) - R / 2) < R / 2 && y.center().sub(o).cross(d).length() < 1)) continue; const v = W.kind === 'gun' ? d.clone().multiplyScalar(W.push).add(V3(0, 5, 0)) : d.clone().setY(0).normalize().multiplyScalar(-clamp(R * 1.25, 9, 17)).add(V3(0, 12, 0)), dm = W.dmg * (W.shots || 1) * (R < 14 ? .95 : .5); add({ w, foe: x, s: (Math.min(x.hp, dm) + (dm >= x.hp ? 25 : 0) + dunk(G, x, v) * (15 + x.hp * .8)) * want.get(x), dir: d, yaw: G.yawTo(o, x.p), el: Math.asin(d.y) }); }
      } else if (W.kind === 'melee') { for (const x of foes) { const d = x.center().sub(o); if (d.length() > 2.6) continue; d.normalize(); add({ w, foe: x, s: (Math.min(x.hp, W.dmg) + (W.dmg >= x.hp ? 25 : 0) + 14 + dunk(G, x, d.clone().setY(0).normalize().multiplyScalar(W.push * .8).add(V3(0, W.push * .5, 0))) * (25 + x.hp)) * want.get(x), yaw: G.yawTo(o, x.p), el: .3, dir: d }); } }
      else if (W.kind === 'wave' || W.kind === 'slap') { let s = 0, best = n0; for (const x of G.units) { const q = x.center().sub(o), d = q.length(); if (x.dead || x === u || d > W.R * .85) continue; if (G.flat) q.z = 0; q.normalize(); q.y = Math.max(q.y, .1) + .45; const v = W.dmg * (W.kind === 'slap' ? 8 : 1 - d / W.R * .5), k = Math.min(x.hp, v) + (v >= x.hp ? 25 : 0) + 6 + dunk(G, x, q.normalize().multiplyScalar(W.push * (1 - d / W.R * .5))) * (20 + x.hp * .8); s += x.team === t ? -1.4 * care * k : k * want.get(x); } if (s > 0) add({ w, s, foe: best, yaw: u.yaw, el: 0 }); }
      else if (W.kind === 'cone') { for (const x of foes) { const d = x.center().sub(o), R = d.length(); if (R > W.range * .85) continue; d.normalize(); if (care > .5 && G.units.some(y => !y.dead && y !== u && y.team === t && y.center().distanceTo(o) < W.range && y.center().sub(o).normalize().dot(d) > .8)) continue; const k = 1 - R / W.range * .5, q = d.clone(); q.y = Math.max(q.y, .1) + .45; add({ w, foe: x, s: (Math.min(x.hp, W.dmg * k) + 8 + dunk(G, x, q.normalize().multiplyScalar(W.push * k)) * (20 + x.hp * .8)) * want.get(x), dir: d, yaw: G.yawTo(o, x.p), el: Math.asin(d.y) }); } }
      else if (W.kind === 'dash') { for (const x of foes) { const d = x.p.clone().sub(u.p), R = Math.hypot(d.x, d.z); if (R > 13 || Math.abs(d.y) > 2.5) continue; d.setY(0).normalize(); let ok = 1; for (let i = 1; i <= R + 1; i++) if (f.ground(u.p.x + d.x * i, u.p.y + 3, u.p.z + d.z * i, 12) < L + .5) ok = 0; if (ok || (care < .5 && rand() < .15)) add({ w, foe: x, s: (Math.min(x.hp, W.dmg) + 8 + dunk(G, x, d.clone().multiplyScalar(W.push * .8).add(V3(0, W.push * .5, 0))) * (20 + x.hp * .8)) * want.get(x), dir: d, yaw: G.yawTo(o, x.p), el: 0 }); } }
      else if (W.kind === 'drop') { const B = W.proj.boom; if (D0 > B.R * .8 || u.boss) continue; const d = u.p.clone().sub(n0.p).setY(0); if (G.flat) d.z = 0; d.normalize(); let run = 0; while (run < 9 && f.ground(u.p.x + d.x * (run + 1), u.p.y + 2, u.p.z + d.z * (run + 1), 7) > L + .8) run++; if (run < B.R * 1.1 && care > .5) continue; const s = Math.max(0, worth(n0.p, { ...B, dmg: B.dmg * .8 }, 0) + (n0.p.distanceTo(u.p) < B.R * 1.35 ? 0 : 0)) + B.dmg * .5; add({ w, foe: n0, s, dir: d.negate(), yaw: G.yawTo(o, n0.p), el: -.1 }); }
      else if (W.kind === 'target' && AREA[W.script]) { const [R, dmg, sky, lift] = AREA[W.script]; for (const x of foes) { let s = worth(x.p, { R, dmg, push: lift || 9 }, !lift) + (lift ? dunk(G, x, V3(rand(-2, 2), lift, 0)) * 40 : 0); if (sky && !open(x.p)) s *= .3; if (W.script === 'sardines' && !open(u.p)) s *= .3; if (s > 0) add({ w, foe: x, s, target: x.p.clone(), yaw: G.yawTo(o, x.p), el: .5 }); } yield; }
      else if (W.script === 'teleport' && !u.boss) { const c = T.go === 'crates' && G.objs.find(b => b.rest && ['hp', 'gun'].includes(b.S.crate) && b.p.y > L + 1); if (c) add({ w, s: 32, target: c.p.clone().add(V3(0, .3, 0)), yaw: G.yawTo(o, c.p), el: 0 }); else if ((u.p.y < L + 1.6 || (u.hp < 40 && D0 < 9)) && care > .5) { const q = G.world.spot(G.units.filter(x => !x.dead).map(x => x.p), 9, 8); add({ w, s: 26, target: q, yaw: G.yawTo(o, q), el: 0 }); } }
      yield;
    }
    opts.sort((a, b) => b.s - a.s); const b = opts[0]; if (!b) return { w: 'skip' };
    if (b.s < 1 && has('door') && !u.boss && rand() < .5) { const q = G.world.spot(G.units.filter(x => !x.dead).map(x => x.p), 5); return { w: 'door', target: q, yaw: G.yawTo(o, q), el: 0 }; }
    return this.fumble(b);
  }
  // Nobody is perfect: hands shake, first shots are ranging shots, and now and then somebody forgets how grenades work
  fumble(b) {
    const { G, u } = this, m = u.team.shots?.get(b.foe), W = WEAPONS[b.w], n = m && m.p.distanceTo(b.foe.p) < 4 && m.from.distanceTo(u.p) < 6 ? m.n : 0, wob = this.wob * WARM[G.cfg.difficulty][Math.min(2, n)]; b.dir = b.dir?.clone();
    if (b.w === 'door') return b; if (b.target) { b.target.x += rand(-1, 1) * wob * 30; if (!G.flat) b.target.z += rand(-1, 1) * wob * 30; const g = G.field.ground(b.target.x, b.target.y + 5, b.target.z, 30); if (g > -900) b.target.y = Math.max(g, G.world.level); return b; }
    b.el = clamp(b.el + rand(-1, 1) * wob, -LOB, LOB); if (!G.flat) { const a = rand(-1, 1) * wob * .7; b.yaw += a; b.dir?.applyAxisAngle(V3(0, 1, 0), a); } if (b.pw) b.pw = clamp(b.pw + rand(-1, 1) * wob * .8, .15, 1);
    if (this.slip === 'strong' && b.pw) { b.pw = Math.min(1, b.pw * 1.35); u.fluff = 1; } if (this.slip === 'fuse' && W.fuse) { b.fuse = pick([1, 5]); u.fluff = 1; } if (this.slip === 'wind' && W.proj?.wind && G.wind.length() > 3) u.fluff = 1; return b;
  }
}
// Strikes from above: [radius, damage, needs open sky, how hard it throws people upwards]
const AREA = { tubs: [6, 52, 1], dumpster: [5, 48, 1], laser: [3.4, 58, 0], sardines: [3.6, 56, 1], geyser: [3.8, 32, 0, 24], magnet: [6, 30, 1, 10] };
