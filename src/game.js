import * as THREE from 'three';
import { V3, U } from './shared.js';
import { CritterModel } from './critter.js';
import { SPECIES } from './sculpt.js';
import { WEAPONS, SIGNATURE, arsenal, model } from './weapons.js';
import { think } from './ai.js';
import { rand, clamp, pick, damp } from './noise.js';
import { NAMES } from './lines.js';
const GR = 20, HP = 100;

class Unit {
  constructor(G, team, name, p) {
    this.G = G; this.team = team; this.name = name; this.hp = HP; this.shown = HP; this.p = p.clone(); this.v = V3(); this.ground = true; this.yaw = rand(-3, 3); this.m = new CritterModel(team.species, team.color); this.m.root.position.copy(p); this.move = V3(); this.frozen = 0; this.still = 0; this.tum = 0; this.stepT = 0; this.dmgT = 0;
    if (G.flat) this.yaw = Math.random() < .5 ? Math.PI / 2 : -Math.PI / 2; this.vy = this.yaw;
  }
  center() { return this.p.clone().add(V3(0, .85, 0)); }
  muzzle(d) { return this.center().addScaledVector(d, .95); }
  launch(v, tumble = 1) { this.v.addScaledVector(v, this.G.world.b.grav ? .78 : 1); /* low gravity carries further by itself */ this.ground = false; this.still = 0; if (tumble) this.tum = 1; this.p.y += .08; }
  hurt(n, src) {
    if (this.dead || n < 1) return; n = Math.round(n); this.hp = Math.max(0, this.hp - n); this.m.hurt = 1; this.m.bump(-3); const G = this.G; G.ui.float(this, '-' + n, this.team.color); G.stats(src, this, n);
    if (this.frozen) { this.frozen = 0; this.m.freeze(false); G.fx.puff(this.center(), 0xcff4ff, 12, .8, 3); }
    if (this === G.active && G.state === 'play') G.endAction(0); this.lastHit = src;
  }
  update(dt) {
    if (this.dead) return; const G = this.G, f = G.field, m = this.m; this.still += dt;
    if (this.ground) {
      const sp = this.move.length();
      if (sp > .01 && !this.frozen) {
        const D = this.move.clone().multiplyScalar(5.2 * dt), nx = this.p.x + D.x, nz = G.flat ? 0 : this.p.z + D.z, wall = f.at(nx + D.x * 3, this.p.y + 1.15, nz + D.z * 3) > -.12, gy = f.ground(nx, this.p.y + 1, nz, 2.3);
        const sea = gy > -900 && gy < G.world.level - .2 && gy <= this.p.y; // critters refuse to paddle to their doom
        if (!wall && !sea && gy - this.p.y < Math.max(.12, D.length() * 2.1) + .02) { if (gy < this.p.y - .55) { this.ground = false; this.v.copy(this.move).multiplyScalar(4.6); this.p.x = nx; this.p.z = nz; } else { this.p.set(nx, gy, nz); } }
        this.yaw = G.flat ? (this.move.x > 0 ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(this.move.x, this.move.z); m.walk += dt * 13; this.still = 0;
        if ((this.stepT += dt) > .24) { this.stepT = 0; G.audio.step(this.p); G.fx.add(0, this.p, V3(rand(-.4, .4), .5, rand(-.4, .4)), .5, .1, .34, G.world.b.under.c[2], .3); }
      }
      m.walkAmt = damp(m.walkAmt, sp > .01 ? 1 : 0, 12, dt);
      if (sp <= .01 || !this.ground) { const gy = f.ground(this.p.x, this.p.y + .7, this.p.z, 1.6); if (gy < this.p.y - .3) { this.ground = false; this.still = 0; } else if (this.ground && gy > -900) this.p.y = damp(this.p.y, gy, 20, dt); }
    } else {
      this.still = 0; m.walkAmt = 0; if (!this.jet) this.v.y -= G.gr * dt; if (this.rope) G.swing(this, dt); const n = Math.ceil(this.v.length() * dt / .25) || 1, h = dt / n;
      for (let i = 0; i < n; i++) {
        this.p.addScaledVector(this.v, h); if (G.flat) this.p.z = 0; const c = V3(this.p.x, this.p.y + .55, this.p.z), d = f.at(c.x, c.y, c.z);
        if (d > -.55) {
          const N = f.normal(c.x, c.y, c.z, V3()), vn = this.v.dot(N); this.p.addScaledVector(N, Math.min(.5, d + .55));
          if (vn < 0) { const hit = -vn; this.v.addScaledVector(N, hit * (this.tum ? 1.38 : 1)); if (this.tum) this.v.multiplyScalar(.74); if (hit > 5) { m.bump(-hit * .35); G.audio.thud(this.p, hit); G.fx.puff(this.p, G.world.b.under.c[2], 6, .6, 2); } const soft = this.hooked ? 25 : 16; if (hit > soft && !this.jet && !this.rope) this.hurt((hit - soft) * 2.6, null); }
          // Paws grip: a controlled landing sticks at once, only blast victims skid and roll
          if (N.y > .42 && vn < .5 && !this.rope && (!this.tum || this.v.length() < 3.4)) { if (this.hooked) G.unhooked(this); this.ground = true; this.v.set(0, 0, 0); if (this.tum) m.dizzy = 1.4; this.tum = 0; const gy = f.ground(this.p.x, this.p.y + .9, this.p.z, 2.4); if (gy > -900) this.p.y = gy; break; }
          else if (N.y <= .42) { if (vn < 0) this.v.addScaledVector(N, .6); if (!this.tum) this.v.multiplyScalar(Math.exp(-3 * h)); }
        }
      }
      if (Math.abs(this.p.x) > G.world.half + 45 || Math.abs(this.p.z) > G.world.half + 45) this.p.y = -20;
    }
    if (this.p.y < G.world.level - .35) return this.drown();
    m.air = this.ground || this.jet || this.rope ? 0 : (this.tum || this.v.y < -9 ? 1 : 0); m.dizzy = Math.max(0, m.dizzy - dt);
    const want = G.flat ? Math.sign(Math.sin(this.yaw)) * 1.12 : this.yaw; let dy = want - this.vy; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.vy += dy * (1 - Math.exp(-14 * dt));
    m.root.position.copy(this.p); m.root.rotation.y = this.vy; if (this.tum) { m.tilt.rotation.x += dt * this.v.length() * .8; } else m.tilt.rotation.x = damp(Math.atan2(Math.sin(m.tilt.rotation.x), Math.cos(m.tilt.rotation.x)), this.jet ? .25 : this.dash ? .75 : 0, 9, dt);
    m.scared = this.hp > 0 && G.projs.some(p => p.p.distanceTo(this.p) < 9 && p.owner !== this) ? 1 : damp(m.scared, 0, 4, dt); m.update(dt);
  }
  drown() { const G = this.G; if (this.dead) return; G.fx.splash(V3(this.p.x, G.world.level, this.p.z), 1.4); G.audio.splash(this.p); this.hp = 0; G.say(this, 'drown', 1); G.stats(this.lastHit, this, 0); this.kill(); if (this === G.active && G.state !== 'settle') G.endAction(0); }
  kill() { this.dead = true; this.G.world.scene.remove(this.m.root); this.G.kills(this); }
}

export class Game {
  constructor(o) {
    Object.assign(this, o); // cfg world fx ui audio voice pipe
    this.gr = GR * (this.world.b.grav ?? 1); this.flat = this.cfg.mode === '2d'; this.field = this.world.field; this.units = []; this.projs = []; this.objs = []; this.sched = []; this.time = 0; this.turn = 0; this.state = 'intro'; this.stateT = 0; this.wind = V3(); this.slow = 1; this.weapon = 'drain'; this.charge = 0; this.fuse = 3; this.aimDir = V3(1, .3, 0); this.focus = null; this.tIdx = -1; this.graves = [];
    const used = [];
    this.teams = this.cfg.teams.map((t, i) => ({ ...t, i, units: [], next: 0, frags: 0, dmg: 0, ammo: Object.fromEntries(arsenal(t.species).map(w => [w, WEAPONS[w].ammo])) }));
    for (let k = 0; k < this.cfg.size; k++) for (const t of this.teams) { t.names ||= [...NAMES[t.species]].sort(() => Math.random() - .5); const p = this.world.spot(used, (this.flat ? 9 : 17) * this.world.k); used.push(p); const u = new Unit(this, t, t.names[k], p); t.units.push(u); this.units.push(u); this.world.scene.add(u.m.root); }
    for (let i = 0; i < 4; i++) { const p = this.world.spot(used, 7); used.push(p); this.spawn(i % 2 ? 'barrel' : 'mine', p.clone().add(V3(0, .3, 0)), V3(), i % 2 ? { ...WEAPONS.barrel.proj, fuse: null, prop: 1, r: .1 } : WEAPONS.mine.proj, null, { armed: 1, idle: 1 }); }
    this.ui.setGame(this);
  }
  after(t, fn, busy = 1) { this.sched.push({ t: this.time + t, fn, busy }); }
  dirFrom(yaw, el) { return this.flat ? V3(Math.sign(Math.sin(yaw)) * Math.cos(el), Math.sin(el), 0) : V3(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)); }
  yawTo(a, b) { return this.flat ? (b.x >= a.x ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(b.x - a.x, b.z - a.z); }
  say(u, ev, force) { return this.voice.say(u, ev, force); }
  stats(src, u, n) { if (src && src.team !== u.team) src.team.dmg += n; if (this.turnHits) this.turnHits.push([src, u, n]); }
  kills(u) { if (u.lastHit && u.lastHit.team !== u.team) u.lastHit.team.frags++; this.ui.refresh(); this.ui.feed(u.lastHit && u.lastHit !== u ? `${u.lastHit.name} retired ${u.name}` : `${u.name} left the war`, u.lastHit?.team.color || u.team.color); }

  // ---------- turn flow ----------
  alive(t) { return t.units.filter(u => !u.dead); }
  nextTurn() {
    const live = this.teams.filter(t => this.alive(t).length); if (live.length <= 1) return this.over(live[0]);
    for (let g = 0; g < 9; g++) { this.tIdx = (this.tIdx + 1) % this.teams.length; const t = this.teams[this.tIdx], a = this.alive(t); if (!a.length) continue; let u = null; for (let i = 0; i < t.units.length && !u; i++) { const c = t.units[t.next++ % t.units.length]; if (c.dead) continue; if (c.frozen) { c.frozen--; if (!c.frozen) c.m.freeze(false); else { continue; } if (a.length > 1) continue; } u = c; } if (u) { this.begin(u); return; } }
    this.begin(this.units.find(u => !u.dead));
  }
  begin(u) {
    this.turn++; this.active = u; this.state = 'play'; this.stateT = 0; this.clock = this.cfg.time; this.charge = 0; this.charging = false; this.shots = 0; this.fired = false; this.retreat = 0; this.turnHits = []; this.heckled = 0; this.focus = null; this.plan = null; this.ap = null; this.human = u.team.human; u.jet = u.rope = null; u.hooked = 0; u.m.look = 0;
    const w = rand(-1, 1) * 7, a = rand(6.28); this.wind.set(this.flat ? w : Math.cos(a) * Math.abs(w), 0, this.flat ? 0 : Math.sin(a) * Math.abs(w)); U.uWind.value.set(this.wind.x * .22 + .12, 0, this.wind.z * .22 + .05);
    if (!u.team.ammo[this.weapon]) this.weapon = 'drain'; this.select(u.team.last && u.team.ammo[u.team.last] ? u.team.last : 'drain', 1); this.ui.turn(u); this.audio.turn(); this.after(.5, () => this.say(u, u.hp < 35 ? 'low' : 'start'), 0); this.cam.onTurn(u);
  }
  select(w, quiet) { const u = this.active; if (!u || u.rope || !u.team.ammo[w]) return; this.weapon = w; const W = WEAPONS[w]; u.m.hold(model(W.held)); u.m.gunIn.children[0]?.scale.setScalar(W.held === 'barrel' ? .7 : 1); if (!quiet) this.audio.click(); this.ui.weapon(w); }
  spend(w) { const a = this.active.team.ammo; if (a[w] > 0) a[w]--; this.ui.weapon(this.weapon); }
  get canFire() { return this.state === 'play' && !this.fired && this.active && !this.active.dead && (this.active.ground || WEAPONS[this.weapon].kind === 'drop' || this.active.jet || (this.active.hooked && WEAPONS[this.weapon].kind === 'hook')); }
  endAction(retreat) { if (this.state !== 'play') { this.retreat = Math.min(this.retreat, retreat); return; } this.state = 'action'; this.stateT = 0; this.retreat = retreat; this.fired = true; if (this.active) { this.active.jet = this.active.rope = null; this.active.m.hold(null); } this.charging = false; this.charge = 0; }
  // Called each frame by whoever controls the active unit
  fire(power, target) {
    if (this.active?.rope && this.state === 'play') return this.letGo(this.active); if (!this.canFire) return; const u = this.active, w = this.weapon, W = WEAPONS[w], d = this.aimDir.clone().normalize(); this.charge = 0; this.charging = false;
    if (W.kind === 'target' && !target) return this.audio.deny(); if (W.kind === 'hook') return this.hook(u, d, W);
    if (W.script === 'teleport') { const g = this.field.ground(target.x, target.y + 1.5, target.z, 40); if (g < this.world.level + .6 || this.field.at(target.x, g + 1.4, target.z) > 0) return this.audio.deny(); }
    if (W.kind !== 'jet' && !(W.kind === 'gun' && this.shots > 0)) this.spend(w); u.team.last = w; if (W.sfx) this.audio.sfx(W.sfx, u.p); u.m.recoil = 1;
    if (W.kind !== 'jet' && W.kind !== 'skip' && !W.free && this.shots === 0) this.say(u, 'fire');
    if (W.kind === 'shot') {
      const n = W.burst || 1, gap = W.burstGap ?? .16; for (let i = 0; i < n; i++) this.after(i * gap, () => { const q = d.clone(); if (W.spread) { q.x += rand(-1, 1) * W.spread; q.y += rand(-1, 1) * W.spread; if (!this.flat) q.z += rand(-1, 1) * W.spread; q.normalize(); } const spec = W.fuse ? { ...W.proj, fuse: this.fuse } : W.proj; const p = this.spawn(W.proj.model, u.muzzle(q), q.multiplyScalar(W.proj.speed * power * (W.spread ? rand(.85, 1.1) : 1)), spec, u); if (!i || W.burst > 1) this.focus = p; if (i) { this.audio.sfx(W.sfx, u.p); u.m.recoil = 1; } if (W.sfx === 'launch') this.fx.puff(u.muzzle(d), 0xdddddd, 7, .8, 2); });
      this.endAction(4.5);
    } else if (W.kind === 'gun') {
      this.shots++; this.shoot(u, d, W); this.fx.light(u.muzzle(d), 0xffc060, 70); for (let i = 0; i < 6; i++) this.fx.add(1, u.muzzle(d), d.clone().multiplyScalar(rand(3, 9)), .18, .2, .5, 0x555555, 1); this.fx.puff(u.muzzle(d), 0xbbbbbb, 6, .7, 2); this.fx.shake += .25; if (this.shots >= W.shots) this.endAction(3.5);
    } else if (W.kind === 'melee') {
      u.m.swing = 1; this.after(.14, () => { let hit = 0; for (const x of this.units) if (x !== u && !x.dead) { const q = x.center().sub(u.center()); if (q.length() < 3 && q.normalize().dot(d) > .25) { hit = 1; x.hurt(W.dmg, u); x.launch(d.clone().setY(0).normalize().multiplyScalar(W.push * .8).add(V3(0, W.push * .5, 0))); this.fx.stars(x.center(), 14); this.focus = x; } } for (const o of this.objs) if (o.p.distanceTo(u.p) < 3) { o.v.copy(d).multiplyScalar(15).add(V3(0, 6, 0)); o.rest = 0; } if (hit) { this.audio.sfx('bonk', u.p); this.hitStop = .11; this.fx.shake += .5; } }); this.endAction(3);
    } else if (W.kind === 'tongue') this.tongue(u, d, W);
    else if (W.kind === 'wave' || W.kind === 'cone') this.shout(u, d, W);
    else if (W.kind === 'dash') this.dash(u, d, W);
    else if (W.kind === 'drop') { const p = this.spawn(W.proj.model, u.center().addScaledVector(d, .7), d.clone().multiplyScalar(2.5), W.proj, u); p.arm = 2.5; this.endAction(5.5); this.say(u, 'fire'); }
    else if (W.kind === 'jet') { if (u.jet) { u.jet = null; u.ground = false; return; } this.spend(w); u.jet = { fuel: 5.5 }; u.ground = false; u.v.set(0, 4, 0); u.p.y += .2; this.audio.sfx('fart', u.p); }
    else if (W.kind === 'skip') { this.say(u, 'idle', 1); this.endAction(0); }
    else if (W.kind === 'target') this.strike(W.script, target, u, W);
  }
  strike(s, t, u, W) {
    const f = this.field, L = this.world.level; if (!W.free) this.endAction(s === 'teleport' ? .5 : 4); const look = t.clone();
    if (s !== 'teleport' && s !== 'hill') this.focus = { p: look, hold: 1 };
    const sx = this.flat ? Math.sign(t.x - u.p.x) || 1 : 1;
    if (s === 'tubs') { const d = this.flat ? V3(sx, 0, 0) : t.clone().sub(u.p).setY(0).normalize(); for (let i = -2; i <= 2; i++) this.after(.9 + (i + 2) * .24, () => { const p = this.spawn('tub', t.clone().addScaledVector(d, i * 3.1 - 5).add(V3(0, 34, 0)), d.clone().multiplyScalar(4), { model: 'tub', r: .5, impact: 1, grav: 1, trail: 'puff', spin: 1.5, boom: { R: 3.3, dmg: 32, push: 14, style: 'water' } }, u); if (i === 0) this.focus = p; }); }
    if (s === 'dumpster') this.after(.8, () => { this.focus = this.spawn('dumpster', t.clone().add(V3(0, 34, 0)), V3(this.flat ? 0 : 0, -8, 0), { model: 'dumpster', r: 1, bounce: .55, grav: 1.3, trail: 'none', spin: .6, slams: 3, boom: { R: 4, dmg: 30, push: 17, style: 'junk' } }, u); });
    if (s === 'laser') { const top = V3(t.x + 3, t.y + 70, t.z - 4), dot = () => this.fx.add(4, t.clone().add(V3(rand(-1, 1), .3, rand(-1, 1) * (this.flat ? 0 : 1))), V3(), .12, .5, .4, 0xff1030, 2); for (let i = 0; i < 12; i++) this.after(i * .07, dot); for (let i = 0; i < 7; i++) this.after(.95 + i * .15, () => { const p = V3(t.x + (i - 3) * .75, 0, t.z + (this.flat ? 0 : Math.sin(i) * 1)); p.y = Math.max(L, f.ground(p.x, t.y + 6, p.z, 30)); this.fx.beam(top, p, 0xff2040, .75, .3); this.audio.sfx('zap', p); this.boom(p, { R: 2.4, dmg: 13, push: 8, style: 'laser' }, u); }); }
    if (s === 'sardines') for (let i = 0; i < 6; i++) this.after(i * .15, () => { const p = this.spawn('sardine', u.center().add(V3(0, .9, 0)), V3(rand(-3, 3), 17, this.flat ? 0 : rand(-3, 3)), { model: 'sardine', r: .16, grav: .25, impact: 1, home: t.clone().add(V3(rand(-1.6, 1.6), 0, this.flat ? 0 : rand(-1.6, 1.6))), trail: 'rocket', fuse: 7, boom: { R: 2.3, dmg: 16, push: 9, style: 'fire' } }, u); if (i === 3) this.focus = p; if (i) this.audio.sfx('launch', u.p); });
    if (s === 'geyser') { for (let i = 0; i < 9; i++) this.after(i * .1, () => this.fx.puff(t, 0x9ad0c0, 3, .6, 3)); this.after(1, () => { this.world.explode(t.clone().add(V3(0, -.4, 0)), 1.7, .6); this.audio.sfx('geyser', t); this.fx.shake += .9; this.pipe.shock(t, .7); for (const x of this.units) if (!x.dead) { const d = Math.hypot(x.p.x - t.x, this.flat ? 0 : x.p.z - t.z); if (d < 3.9 && Math.abs(x.p.y - t.y) < 5) { x.hurt(34 * (1 - d / 8), u); x.launch(V3((x.p.x - t.x) * 1.4 + rand(-2, 2), 24, this.flat ? 0 : (x.p.z - t.z) * 1.4)); this.focus = x; } } }); for (let i = 0; i < 34; i++) this.after(1 + i * .028, () => { for (let k = 0; k < 7; k++) this.fx.add(5, t, V3(rand(-2.4, 2.4), rand(13, 28), rand(-2.4, 2.4)), rand(1, 1.9), rand(.1, .3), .05, 0xc4f2ea, 1, { g: 19, drag: .1 }); this.fx.add(0, t, V3(rand(-1, 1), rand(8, 18), rand(-1, 1)), 1.1, .5, 2, 0xd8fff4, .5); }); }
    if (s === 'hill') { const c = t.clone().add(V3(0, .6, 0)); for (const x of this.units) if (!x.dead && x.p.distanceTo(c) < 3.4) { x.p.y = c.y + 3.2; x.ground = false; } this.world.grow(c, 2.9); this.audio.sfx('pop', t); this.fx.puff(t, this.world.b.under.c[2], 20, 2, 5); this.fx.stars(t.clone().add(V3(0, 3, 0)), 10, [0x9fe060, 0xffffff]); this.select('drain', 1); }
    if (s === 'teleport') { const g = f.ground(t.x, t.y + 1.5, t.z, 40); this.fx.stars(u.center(), 18, [0x7ab8ff, 0xffffff]); this.audio.sfx('pop', u.p); u.p.set(t.x, g, this.flat ? 0 : t.z); this.fx.stars(u.center(), 18, [0x7ab8ff, 0xffffff]); this.fx.light(u.center(), 0x60a0ff, 90); }
  }
  shoot(u, d, W) {
    const o = u.muzzle(d), max = 40, h = this.field.ray(o, d, max), L = h ? h.t : max; let best = null, bt = L;
    for (const x of this.units) { if (x === u || x.dead) continue; const q = x.center().sub(o), t = q.dot(d); if (t < 0 || t > bt + .6) continue; if (q.addScaledVector(d, -t).length() < .75 + t * .03) { best = x; bt = t; } }
    for (const x of this.objs) { const q = x.p.clone().sub(o), t = q.dot(d); if (t > 0 && t < bt && q.addScaledVector(d, -t).length() < .7) x.fuseNow = .1; }
    const e = o.clone().addScaledVector(d, bt); for (let i = 0; i < 12; i++) this.fx.add(2, o, d.clone().multiplyScalar(60).add(this.fx.dir(6)), .16, .04, .02, 0xffe0a0, 1); 
    if (best) { const k = bt < 14 ? 1 : .55; best.hurt(W.dmg * k, u); best.launch(d.clone().multiplyScalar(W.push).add(V3(0, 5, 0))); this.fx.stars(e, 7); this.focus = best; } else if (h) { this.world.explode(e, .95, .7); this.fx.puff(e, this.world.b.under.c[2], 9, .8, 3); this.fx.chunks(e, 7, 7, 1); }
  }
  tongue(u, d, W) {
    const o = u.center().add(V3(0, .4, 0)), h = this.field.ray(o, d, W.range), L = h ? h.t : W.range; let best = null, bt = L + .8;
    for (const x of this.units) { if (x === u || x.dead) continue; const q = x.center().sub(o), t = q.dot(d); if (t > 0 && t < bt && q.addScaledVector(d, -t).length() < 1.15) { best = x; bt = t; } }
    const e = best ? best.center() : o.clone().addScaledVector(d, L), m = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, 1, 10), this.tm ||= new THREE.MeshPhysicalMaterial({ color: 0xf0609a, roughness: .2, clearcoat: 1 })), tip = new THREE.Mesh(new THREE.SphereGeometry(.2, 14, 10), this.tm); this.world.scene.add(m, tip); let t = 0; this.tick = dt => { t += dt; const k = t < .13 ? t / .13 : Math.max(0, 1 - (t - .13) / .22), q = o.clone().lerp(e, k); tip.position.copy(q); m.position.copy(o).lerp(q, .5); const v = q.clone().sub(o); m.scale.y = Math.max(.01, v.length()); m.quaternion.setFromUnitVectors(V3(0, 1, 0), v.normalize()); if (t > .36) { this.world.scene.remove(m, tip); this.tick = null; } };
    if (best) this.after(.13, () => { best.hurt(W.dmg, u); best.launch(d.clone().setY(0).normalize().multiplyScalar(-clamp(bt * 1.25, 9, 17)).add(V3(0, 12, 0))); this.audio.sfx('bonk', best.p); this.fx.stars(best.center(), 10, [0xff8ac0, 0xffffff]); this.focus = best; }); this.endAction(3);
  }
  // Grappling hook: a rope is a one-way distance limit, everything else is ordinary falling
  hook(u, d, W) {
    const h = this.field.ray(u.center(), d, W.range); if (!h || h.t < 2) { this.audio.deny(); this.ui.msg(h ? 'Too close!' : 'Nothing to grab there!', 1200); return; }
    if (!u.hooked) this.spend('hook'); u.hooked = 1; u.rope = { a: V3(h.x, h.y, h.z), L: h.t, want: Math.max(2, h.t * .62), t: 0 }; if (u.ground) { u.ground = false; u.p.y += .1; u.v.set(0, 4, 0); } u.tum = 0; this.audio.sfx('hook', u.p); this.fx.puff(u.rope.a, this.world.b.under.c[2], 7, .6, 2); u.m.bump(3);
    if (u.team.human && !this.hookTip) { this.hookTip = 1; this.ui.msg(this.cam.touch ? 'Stick swings, hold Jump to climb, Fire to let go' : 'Swing with A and D, hold Space to climb, click to let go', 3800); }
  }
  swing(u, dt) {
    const r = u.rope, q = u.center().sub(r.a), D = q.length() || 1; q.multiplyScalar(1 / D); r.t += dt; const pull = r.L > r.want && r.t < 1.3 ? 13 : (u.reel || 0) * 9; r.L = clamp(r.L - pull * dt, 1.5, WEAPONS.hook.range); u.v.addScaledVector(u.move, 12 * dt);
    if (D > r.L) { const vr = u.v.dot(q), go = -Math.min(15, (D - r.L) * 11); if (vr > go) u.v.addScaledVector(q, go - vr); }
    u.v.multiplyScalar(Math.exp(-.22 * dt)); if (u.v.length() > 24) u.v.setLength(24); if (r.t > 10) this.letGo(u);
  }
  letGo(u) { u.rope = null; u.v.y += 3; u.ground = false; this.audio.sfx('jump', u.p); }
  unhooked(u) { u.hooked = 0; if (u === this.active && this.state === 'play' && this.weapon === 'hook' && !u.team.ammo.hook) this.select('drain', 1); }
  drawRope() {
    const u = this.active, r = u && !u.dead && u.rope; if (!r) { if (this.rm) this.rm.visible = false; return; }
    if (!this.rm) { const g = this.rm = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1, 8), new THREE.MeshStandardMaterial({ color: 0xd8b070, roughness: .9 })), model('claw')); g.children[0].castShadow = true; this.world.scene.add(g); }
    this.rm.visible = true; const [c, k] = this.rm.children, o = u.center().add(V3(0, .25, 0)), v = r.a.clone().sub(o), L = v.length(); c.position.copy(o).addScaledVector(v, .5); c.scale.y = L; c.quaternion.setFromUnitVectors(V3(0, 1, 0), v.normalize()); k.position.copy(r.a); k.lookAt(r.a.clone().add(v)); k.scale.setScalar(1.7);
  }
  // Honks reach all round, screams go where they are pointed. Neither cares about hills
  shout(u, d, W) {
    const o = u.center(), cone = W.kind === 'cone'; u.m.talk = 1.2; u.m.bump(5); this.fx.shake += .6; this.pipe.shock(o, .9); this.world.clear(cone ? o.clone().addScaledVector(d, 3.5) : u.p.clone(), cone ? 3 : 4);
    for (let i = 0; i < 10; i++) this.after(i * .05, () => { const p = cone ? o.clone().addScaledVector(d, 1 + i * W.range * .1) : o.clone(), s = cone ? .5 + i * .42 : 1 + i * .9; this.fx.add(3, p, cone ? d.clone().multiplyScalar(5) : V3(), .35, s, s * 1.7, 0xfff0c0, .5); for (let k = 0; k < 5; k++) { const v = cone ? d.clone().multiplyScalar(14).add(this.fx.dir(4)) : this.fx.dir(16); this.fx.add(0, p.clone().addScaledVector(v, .05), v, .6, .2, .9, this.world.b.under.c[2], .35, { drag: 2 }); } });
    this.after(.15, () => { let hit = 0; const reach = cone ? W.range : W.R, away = x => { const q = x.sub(o), L = q.length(); q.multiplyScalar(1 / (L || 1)); return L > reach || (cone && q.dot(d) < (L < 3 ? .5 : .84)) ? null : [cone ? q.lerp(d, .6).normalize() : q, 1 - L / reach * .5]; };
      for (const x of this.units) { if (x === u || x.dead) continue; const r = away(x.center()); if (!r) continue; const [q, k] = r; if (this.flat) q.z = 0; q.y = Math.max(q.y, .1) + .45; x.launch(q.normalize().multiplyScalar(W.push * k)); x.hurt(W.dmg * k, u); this.fx.stars(x.center(), 8); this.focus = x; hit++; }
      for (const b of this.objs) { const r = away(b.p.clone()); if (r) { b.v.addScaledVector(r[0], 13 * r[1]).add(V3(0, 5, 0)); b.rest = 0; } } if (hit) this.hitStop = .06; });
    this.endAction(3.2);
  }
  // A goat, a direction, and no second thoughts
  dash(u, d, W) {
    const q = this.flat ? V3(Math.sign(d.x) || 1, 0, 0) : d.clone().setY(0).normalize(), hit = new Set(), last = u.p.clone(); let t = 0, stuck = 0, walls = 0; u.dash = 1; this.endAction(3.4); this.focus = u;
    this.tick = dt => {
      t += dt; if (u.dead || t > 1.2) { u.dash = 0; u.move.set(0, 0, 0); this.tick = null; return; } u.move.copy(q).multiplyScalar(3); if (Math.random() < .5) this.fx.puff(u.p, this.world.b.under.c[2], 1, 1.1, 1);
      const go = u.p.clone().sub(last).dot(q); last.copy(u.p); stuck = u.ground && go < dt * 4 ? stuck + dt : 0;
      if (stuck > .04 && walls < 5) { stuck = 0; walls++; const c = u.center().addScaledVector(q, 1.3); this.world.explode(c, 1.55, .5); this.fx.chunks(c, 8, 12, 1.4); this.fx.puff(c, this.world.b.under.c[2], 8, 1.2, 3); this.audio.thud(c, 15); this.fx.shake += .3; }
      for (const x of this.units) if (x !== u && !x.dead && !hit.has(x) && x.center().distanceTo(u.center()) < 1.75) { hit.add(x); t = Math.max(t, 1.08); x.hurt(W.dmg, u); x.launch(q.clone().multiplyScalar(W.push * .8).add(V3(0, W.push * .5, 0))); this.audio.sfx('bonk', x.p); this.fx.stars(x.center(), 16); this.hitStop = .12; this.fx.shake += .6; this.focus = x; }
      for (const b of this.objs) if (!hit.has(b) && b.p.distanceTo(u.p) < 1.9) { hit.add(b); b.v.copy(q).multiplyScalar(16).add(V3(0, 7, 0)); b.rest = 0; }
    };
  }
  // ---------- bodies ----------
  spawn(mo, p, v, S, owner, o = {}) {
    const m = model(mo); m.position.copy(p); this.world.scene.add(m); const b = { p: p.clone(), v: v.clone(), S, owner, m, t: 0, fuse: S.fuse ?? null, age: 0, r: S.r, bounces: 0, arm: 0, slams: S.slams, ang: V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), ...o };
    if (S.mine || S.prop || S.crate) this.objs.push(b); else this.projs.push(b); return b;
  }
  physics(b, S, dt, sim) { // returns 'hit' | 'water' | undefined
    const f = this.field; b.age += dt; if (b.rest) { if (f.at(b.p.x, b.p.y - b.r - .25, b.p.z) > -.15) return; b.rest = 0; }
    b.v.y -= this.gr * (S.grav ?? 1) * dt; if (S.wind) b.v.addScaledVector(this.wind, S.wind * dt);
    const n = Math.min(12, Math.ceil(b.v.length() * dt / .35) || 1), h = dt / n;
    for (let i = 0; i < n; i++) {
      b.p.addScaledVector(b.v, h); if (this.flat) b.p.z = 0; if (b.p.y < this.world.level - .2) return 'water'; const d = f.at(b.p.x, b.p.y, b.p.z);
      if (S.drill) { if (d > 0 && !sim) { if ((b.dig = (b.dig || 0) + h) > .05) { b.dig = 0; this.world.explode(b.p, .95, .8); } b.inside = 1; } if (sim && b.age > 1.6) return 'hit'; continue; }
      if (d > -b.r) {
        if (S.impact) return 'hit'; const N = f.normal(b.p.x, b.p.y, b.p.z), vn = b.v.dot(N); b.p.addScaledVector(N, d + b.r);
        if (vn < 0) { b.v.addScaledVector(N, -vn * (1 + (S.bounce || 0))); const tv = b.v.clone().addScaledVector(N, -b.v.dot(N)); b.v.addScaledVector(tv, -(S.roll ? .002 : .16)); if (-vn > 3) { b.bounces++; if (!sim) { b.hitV = -vn; } } if (S.slams && -vn > 4 && !sim) return 'slam'; }
        if (!S.roll && !S.hop && N.y > .6 && b.v.length() < .9) { b.v.set(0, 0, 0); b.rest = 1; return; } b.onG = b.age;
      }
    }
  }
  simulate(S, p, v) { const b = { p: p.clone(), v: v.clone(), r: S.r, age: 0, bounces: 0 }, T = S.fuse ?? 7, dt = 1 / 36; if (this.field.at(p.x, p.y, p.z) > -.05) return p; while (b.age < T) { const r = this.physics(b, S, dt, true); if (r === 'water') return null; if (r === 'hit') return b.p; if (b.rest) return b.p; if (b.age > .3 && (S.impact || S.touch)) for (const x of this.units) if (!x.dead && x.p.x - b.p.x < 1 && x.p.x - b.p.x > -1 && x.center().distanceTo(b.p) < .9) return b.p; } return b.p; }
  stepProj(b, dt) {
    const S = b.S; b.t += dt;
    if (S.home && b.age > .55) { const d = S.home.clone().sub(b.p), sp = clamp(12 + b.age * 14, 12, 34); d.normalize().multiplyScalar(sp); b.v.lerp(d, 1 - Math.exp(-dt * 4.5)); b.v.y += this.gr * .25 * dt; }
    if (S.roll) { b.r = Math.min(.95, S.r + b.age * .15); const h = V3(b.v.x, 0, b.v.z); if (b.onG && b.age - b.onG < .1 && h.length() < 13) b.v.addScaledVector(h.normalize(), 9 * dt); }
    if (S.hop && b.onG && b.age - b.onG < .05 && b.age - (b.lastHop || 0) > .35) { b.lastHop = b.age; const foe = this.units.filter(x => !x.dead && x.team !== b.owner?.team).sort((a, c) => a.p.distanceTo(b.p) - c.p.distanceTo(b.p))[0]; if (foe) { const d = foe.p.clone().sub(b.p), L = d.length(); d.setY(0).normalize().multiplyScalar(Math.min(8, 2 + L)); b.v.set(d.x, 7.5 + clamp(foe.p.y - b.p.y, 0, 4), d.z); this.audio.sfx('ribbit', b.p); } }
    const r = this.physics(b, S, dt); if (b.hitV) { this.audio.bounce(b.p, b.hitV); b.hitV = 0; }
    if (r === 'water') { this.fx.splash(V3(b.p.x, this.world.level, b.p.z), .8 + b.r); this.audio.splash(b.p); return this.remove(b); }
    if (r === 'slam') { this.boom(b.p.clone().add(V3(0, -.6, 0)), S.boom, b.owner); b.v.y = Math.max(b.v.y, 9); b.v.x += rand(-3, 3); if (--b.slams <= 0) return this.remove(b); return; }
    let touch = false; if (S.impact || S.touch) for (const x of this.units) if (!x.dead && (x !== b.owner || b.age > .4) && (S.impact || x !== b.owner) && x.center().distanceTo(b.p) < .72 + b.r) touch = true;
    if (b.fuse !== null) b.fuse -= dt; if (r === 'hit' || touch || (b.fuse !== null && b.fuse <= 0)) return this.detonate(b);
    const far = this.world.half + 100; if (Math.abs(b.p.x) > far || Math.abs(b.p.z) > far) return this.remove(b);
    this.pose(b, dt); if (S.trail && S.trail !== 'none' && (b.tr = (b.tr || 0) + dt) > .022) { b.tr = 0; this.fx.trail(b.p, S.trail, b.v); }
  }
  pose(b, dt) { const S = b.S; b.m.position.copy(b.p); if (S.roll) b.m.scale.setScalar(b.r / .34); if (S.model === 'mine' || S.model === 'barrel' || S.crate) { b.m.position.y -= S.model === 'mine' ? .05 : b.r; return; } if (S.spin && !b.rest) b.m.rotateOnAxis(b.ang, S.spin * dt); else if (S.roll) { const a = V3(b.v.z, 0, -b.v.x); if (a.length() > .1) b.m.rotateOnWorldAxis(a.normalize(), b.v.length() * dt / b.r); } else if (b.v.length() > .5) b.m.lookAt(b.p.clone().add(b.v)); }
  remove(b) { this.world.scene.remove(b.m); b.gone = 1; let i = this.projs.indexOf(b); if (i >= 0) this.projs.splice(i, 1); i = this.objs.indexOf(b); if (i >= 0) this.objs.splice(i, 1); if (this.focus === b) this.focus = { p: b.p.clone(), hold: 1 }; }
  detonate(b) { const S = b.S, C = S.cluster; this.remove(b); this.boom(b.p, S.boom, b.owner); if (C) for (let i = 0; i < C.n; i++) { const a = i / C.n * 6.28; this.spawn(C.spec.model, b.p.clone().add(V3(0, .5, 0)), V3((this.flat ? (i / (C.n - 1) * 2 - 1) * 1.1 : Math.cos(a)) * C.spread, rand(8, 13), this.flat ? 0 : Math.sin(a) * C.spread), C.spec, b.owner); } }
  boom(p, B, src) {
    this.world.explode(p, B.dig ?? B.R, B.style === 'mud' || B.style === 'water' ? .55 : 1); this.fx.boom(p, B.R, B.style); this.audio.boom(p, B.R, B.style); this.pipe.shock(p, clamp(B.R / 4, .3, 1.5)); if (B.R > 5.5) { this.pipe.flash = .7; this.slowT = .9; }
    const reach = B.R * 1.45 + .4; let hits = 0;
    for (const x of this.units) { if (x.dead) continue; const c = x.center(), d = c.distanceTo(p); if (d > reach) continue; const k = 1 - Math.max(0, d - .6) / reach, q = c.sub(p); if (this.flat) q.z = 0; if (q.length() < .05) q.set(0, 1, 0); q.normalize(); q.y = Math.max(q.y, .25) + .35; x.launch(q.normalize().multiplyScalar(B.push * (.35 + .75 * k))); x.hurt(Math.max(1, B.dmg * Math.min(1, k * 1.15)), src); if (B.freeze && x.hp > 0 && x !== src) { x.frozen = 2; x.m.freeze(true); } if (x === this.active) this.cam.hurt(); hits++; }
    for (const o of [...this.objs]) { const d = o.p.distanceTo(p); if (d < reach + .3) { if (o.S.crate) { this.fx.chunks(o.p, 7, 6, 1); this.remove(o); } else { o.fuseNow = Math.min(o.fuseNow ?? 9, .22 + d * .04); o.v.add(o.p.clone().sub(p).normalize().multiplyScalar(5)); o.rest = 0; } } }
    if (hits) this.hitStop = Math.max(this.hitStop || 0, .045);
  }
  crate(kind) {
    const live = this.units.filter(u => !u.dead).map(u => u.p), t = this.world.spot(live, 6), c = this.spawn(kind === 'hp' ? 'medkit' : 'crate', t.clone().add(V3(0, 26, 0)), V3(0, -5, 0), { model: kind === 'hp' ? 'medkit' : 'crate', r: .1, bounce: 0, crate: kind, grav: .16 }, null);
    const ch = new THREE.Mesh(new THREE.SphereGeometry(1.5, 26, 10, 0, 6.2832, 0, 1.25), new THREE.MeshStandardMaterial({ color: kind === 'hp' ? 0xff5a5a : 0xffc23a, side: THREE.DoubleSide, roughness: .7 })); ch.position.y = 2.1; ch.castShadow = true; c.m.add(ch); c.chute = ch; this.focus = c; this.audio.sfx('whistle', t); this.ui.msg(pick(kind === 'hp' ? ['Snacks incoming!', 'Room service!', 'Bandages, slightly used!'] : ['Special delivery!', 'Free stuff! Fight about it!', 'Somebody ordered trouble!'])); return c;
  }
  stepObj(b, dt) {
    if (b.chute && !b.rest) { b.v.y = Math.max(b.v.y, -7); b.m.rotation.y += dt * .5; }
    const r = this.physics(b, b.S, dt); if (r === 'water') { this.fx.splash(V3(b.p.x, this.world.level, b.p.z), 1); this.audio.splash(b.p); return this.remove(b); } if (b.rest && b.chute) { b.m.remove(b.chute); b.chute = null; this.audio.thud(b.p, 6); this.fx.puff(b.p, 0xd8c8a8, 8, .8, 2); } this.pose(b, dt); b.arm = Math.max(0, (b.arm || 0) - dt);
    if (b.fuseNow !== undefined) { b.fuseNow -= dt; if (b.fuseNow <= 0 && !b.S.crate) return this.detonate(b); return; }
    if (b.S.mine && b.arm <= 0) { const near = this.units.some(x => !x.dead && x.center().distanceTo(b.p) < 2.4 && x.still < .5); if (near) { b.fuseNow = 1.1; this.audio.sfx('beep', b.p); this.ui.floatAt(b.p, 'GRRR!', '#ff5040'); } }
    if (b.S.crate) for (const x of this.units) if (!x.dead && x.center().distanceTo(b.p.clone().add(V3(0, .5, 0))) < 1.6) { this.remove(b); this.fx.stars(x.center(), 16); this.audio.sfx('crate', x.p); if (b.S.crate === 'hp') { x.hp = Math.min(150, x.hp + 35); this.ui.float(x, '+35', '#7dff8a'); } else { const w = pick(SIGNATURE), a = x.team.ammo; a[w] = Math.max(0, a[w] || 0) + 1; this.ui.msg(`${x.name} found: ${WEAPONS[w].name}!`); } this.say(x, 'crate'); this.ui.refresh(); break; }
  }
  // ---------- main update ----------
  update(rdt) {
    if (this.hitStop > 0) { this.hitStop -= rdt; rdt *= .06; } if (this.slowT > 0) { this.slowT -= rdt; rdt *= .4; }
    const dt = Math.min(rdt, .05); this.acc = (this.acc || 0) + dt; const h = 1 / 60; let n = 0; while (this.acc >= h && n++ < 4) { this.acc -= h; this.step(h); } if (n >= 4) this.acc = 0;
  }
  busy() { return this.projs.length || this.tick || this.sched.some(s => s.busy) || this.objs.some(o => o.fuseNow !== undefined || (!o.rest && o.age > .02 && o.age < 14)); }
  step(dt) {
    this.time += dt; this.stateT += dt; const u = this.active;
    for (let i = this.sched.length; i--;) if (this.sched[i].t <= this.time) { const s = this.sched.splice(i, 1)[0]; s.fn(); } this.tick?.(dt);
    for (const x of this.units) if (x !== u || (this.state !== 'play' && !(this.state === 'action' && this.retreat > 0))) x.move.set(0, 0, 0);
    if (u?.jet) this.jet(u, dt);
    for (const x of this.units) x.update(dt); for (const b of [...this.projs]) if (!b.gone) this.stepProj(b, dt); for (const b of [...this.objs]) if (!b.gone) this.stepObj(b, dt); this.drawRope();
    if (this.state === 'intro') { if (this.stateT > 5.2) this.nextTurn(); return; }
    if (this.state === 'play') {
      if (this.fired) return; this.clock -= dt; if (!u.team.human) this.aiStep(u, dt);
      if (u.team.human && !this.heckled && !this.charging && this.stateT > Math.min(16, this.cfg.time * .5)) { this.heckled = 1; const foes = this.units.filter(x => !x.dead && x.team !== u.team); if (foes.length) this.say(pick(foes), 'heckle'); }
      if (this.state === 'play') { u.m.aim = Math.asin(clamp(this.aimDir.y, -1, 1)); if (u.move.length() < .01 && u.ground) u.yaw = this.flat ? (this.aimDir.x >= 0 ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(this.aimDir.x, this.aimDir.z); if (u.rope) { const q = u.rope.a.clone().sub(u.center()), h = Math.hypot(q.x, q.z); u.m.aim = Math.min(1.35, Math.atan2(q.y, h)); if (h > .8) u.yaw = this.flat ? Math.sign(q.x) * Math.PI / 2 : Math.atan2(q.x, q.z); } }
      if (this.clock <= 0) { this.ui.msg('Time is up!'); this.audio.deny(); this.endAction(0); } else if (this.clock < 5.05 && Math.ceil(this.clock) !== this.lastTick) { this.lastTick = Math.ceil(this.clock); this.audio.tick(); }
    } else if (this.state === 'action') { this.retreat -= dt; if (this.retreat <= 0 && !this.busy()) this.settle(); else if (this.stateT > 24) { this.sched = this.sched.filter(s => !s.busy); [...this.projs].forEach(p => this.remove(p)); this.settle(); } }
    else if (this.state === 'settle') { if (!this.busy() && (this.units.every(x => x.dead || (x.ground && x.still > .45)) || this.stateT > 9)) this.resolve(); }
  }
  settle() { this.state = 'settle'; this.stateT = 0; if (this.active) this.active.move.set(0, 0, 0); }
  resolve() {
    this.state = 'resolve'; const dying = this.units.find(u => !u.dead && u.hp <= 0);
    if (dying) { this.focus = dying; this.after(.35, () => { const d = this.say(dying, 'death', 1); dying.m.scared = 1; this.after(clamp(d + .1, 1.6, 6), () => { const c = dying.center(), p = dying.p.clone(); dying.kill(); this.boom(c, { R: 2.1, dmg: 14, push: 10, style: 'yarn' }, dying.lastHit); const g = this.spawn('grave', p.clone().add(V3(0, .6, 0)), V3(0, 6, 0), { model: 'grave', r: .1, bounce: .2, prop: 1, crate: 'grave', grav: 1 }, null); g.S = { ...g.S, crate: undefined }; this.objs.splice(this.objs.indexOf(g), 1); this.graves.push(g); this.state = 'settle'; this.stateT = 0; }); }); return; }
    const hits = this.turnHits || [], me = this.active; let wait = .5;
    if (hits.length && !hits.done) { const foe = hits.filter(([s, x]) => s && s.team !== x.team && !x.dead), own = hits.filter(([s, x]) => s && s !== x && s.team === x.team), self = hits.some(([s, x]) => s === x && x === me) && !me.dead; let d = 0; if (own.length && !own[0][1].dead) d = this.say(own[0][1], 'friendly', 1); else if (self) { d = this.say(me, 'self', 1); this.focus = me; } else if (foe.length) { const good = me && !me.dead && Math.random() < .5; if (good) { me.m.cheer = 1; this.after(1.6, () => me.m.cheer = 0, 0); d = this.say(me, 'hit', 1); this.focus = me; } else { d = this.say(foe[0][1], 'hurt', 1); this.focus = foe[0][1]; } } wait = clamp(d + .2, 1.5, 6); } else if (this.fired && me && !me.dead && this.weapon !== 'skip' && this.weapon !== 'door' && this.weapon !== 'mine') { wait = clamp(this.say(me, 'miss', 1) + .2, 1.5, 6); }
    this.turnHits = null; const live = this.teams.filter(t => this.alive(t).length); if (live.length <= 1) return this.after(wait, () => this.over(live[0]));
    const round = this.turn / this.teams.length;
    this.after(wait, () => {
      if (round > this.cfg.sudden && this.turn % this.teams.length === 0) { this.world.targetLevel += this.flat ? 1.6 : 1.1; this.ui.msg(this.world.b.rise || 'The water is rising!'); this.audio.sfx('horn'); this.after(1.6, () => this.nextTurn()); }
      else if (Math.random() < .38) { const c = this.crate(Math.random() < .5 ? 'hp' : 'gun'); let t = 0; const w = () => { t += .3; if (c.gone || c.rest || t > 6) this.after(.5, () => this.nextTurn()); else this.after(.3, w); }; w(); }
      else this.nextTurn();
    });
  }
  jet(u, dt) { const j = u.jet; j.fuel -= dt * (u.jetUp ? 1 : .35); u.v.y += (u.jetUp ? 15 : -13) * dt; u.v.y = clamp(u.v.y, -9, 9); u.v.x = damp(u.v.x, u.move.x * 8, 3, dt); u.v.z = damp(u.v.z, u.move.z * 8, 3, dt); if (u.move.length() > .1) u.yaw = this.flat ? Math.sign(u.move.x) * Math.PI / 2 : Math.atan2(u.move.x, u.move.z); if (u.jetUp) { this.fx.trail(u.p.clone().add(V3(0, .3, 0)), 'jet'); if ((j.s = (j.s || 0) + dt) > .22) { j.s = 0; this.audio.sfx('fart', u.p); } } this.ui.fuel(j.fuel / 5.5); if (j.fuel <= 0 || (u.ground && j.fuel < 5.2)) { u.jet = null; this.ui.fuel(0); this.select('drain', 1); } }
  aiStep(u, dt) {
    const a = this.ap ||= { t: 0, phase: 0, walk: rand() < .55 ? rand(.5, 1.6) : 0, dir: rand() < .5 ? -1 : 1 }; a.t += dt;
    if (a.phase === 0) { if (a.t < 1.3) return; if (a.t < 1.3 + a.walk) { const foe = this.units.filter(x => !x.dead && x.team !== u.team).sort((x, y) => x.p.distanceTo(u.p) - y.p.distanceTo(u.p))[0]; const d = foe.p.clone().sub(u.p).setY(0); if (this.flat) d.z = 0; d.normalize(); const ah = u.p.clone().addScaledVector(d, 1.7), g = this.field.ground(ah.x, u.p.y + 1.5, ah.z, 5); if (g > this.world.level + 1.5 && g > u.p.y - 2.4 && d.length() > .5 && foe.p.distanceTo(u.p) > 2.2 && !this.objs.some(o => o.S.mine && o.p.distanceTo(ah) < 4)) u.move.copy(d); else { u.move.set(0, 0, 0); a.walk = 0; } return; } u.move.set(0, 0, 0); a.phase = 1; a.t = 0; return; }
    if (a.phase === 1) { if (!u.ground || a.t < .25) return; const p = this.plan = think(this, u); this.select(p.w, 1); a.to = p.dir ? p.dir.clone().add(V3(0, (p.el - Math.asin(p.dir.y)), 0)).normalize() : this.dirFrom(p.yaw ?? u.yaw, p.el ?? 0); a.phase = 2; a.t = 0; this.audio.click(); return; }
    if (a.phase === 2) { const cur = this.aimDir; if (this.flat && Math.sign(cur.x) !== Math.sign(a.to.x)) cur.x = Math.abs(cur.x) * Math.sign(a.to.x) || .1; cur.lerp(a.to, 1 - Math.exp(-dt * 6)).normalize(); if (a.t > 1.15) { cur.copy(a.to); a.phase = 3; a.t = 0; } return; }
    if (a.phase === 3) { const p = this.plan, W = WEAPONS[p.w]; if (W.kind === 'shot') { this.charging = true; this.charge = Math.min(p.pw, a.t * .85); if (this.charge >= p.pw) { if (W.fuse) this.fuse = 3; this.fire(p.pw); } } else { if (a.t < .35) return; if (W.kind === 'gun' && this.shots > 0 && a.t < 1.3) return; if (W.kind === 'gun') { const f = this.units.filter(x => !x.dead && x.team !== u.team).sort((x, y) => x.p.distanceTo(u.p) - y.p.distanceTo(u.p))[0]; if (this.shots > 0 && f) this.aimDir.copy(f.center().sub(u.center()).normalize()); a.t = .3; } const s = this.shots; this.fire(1, p.target); if (this.state === 'play') { if (W.kind === 'gun' && this.shots > s) a.t = .36; else if (a.fails = (a.fails || 0) + 1, a.fails > 5) this.endAction(0); } } }
  }
  over(t) { if (this.state === 'over') return; this.state = 'over'; this.winner = t; this.focus = t ? this.alive(t)[0] : null; if (t) { this.alive(t).forEach(u => u.m.cheer = 1); this.after(.6, () => this.say(this.focus, 'win', 1), 0); } this.audio.fanfare(!!t); this.after(3.4, () => this.ui.over(t), 0); }
}
