// Two campaigns, up to three stars per mission: The Great Biscuit War, then Second Helping
import * as THREE from 'three';
import { V3 } from './shared.js';
import { TALK } from './lines.js';
import { model } from './weapons.js';
import { pick, clamp, rand } from './noise.js';
const RED = 0xff5d7a, C = [0x45b4ff, 0xffb82e, 0x6fdc4a];
// goal: kill (default), steal, collect, survive, escort, bounty, boss. par: your turns for the third star
export const MISSIONS = [
  { id: 'm1', name: 'Crumbs', biome: 'meadow', size: 'small', n: 2, foes: [['frog', 2]], diff: 'easy', par: 6, text: 'Defeat the frogs.' },
  { id: 'm2', name: 'Biscuit in the Bushes', biome: 'jungle', size: 'small', n: 2, foes: [['raccoon', 2]], diff: 'easy', goal: 'steal', par: 5, text: 'Reach the biscuit.' },
  { id: 'm3', name: 'Ruin the Picnic', biome: 'desert', size: 'small', n: 3, foes: [['croc', 3]], diff: 'easy', par: 9, text: 'Defeat the crocs.' },
  { id: 'm4', name: 'Slow and Steady', biome: 'arctic', size: 'normal', n: 2, foes: [['penguin', 2]], diff: 'easy', goal: 'escort', par: 7, text: 'Get Speedy Steve to the flag.' },
  { id: 'm5', name: "Grandma's Kitchen", biome: 'kitchen', size: 'small', n: 3, foes: [['hamster', 3]], diff: 'normal', party: { random: 1 }, par: 10, text: 'Defeat the hamsters with whatever you are handed.' },
  { id: 'm6', name: 'Hold the Tin', biome: 'volcano', size: 'small', n: 3, foes: [['kitten', 2], ['croc', 2]], diff: 'normal', goal: 'survive', turns: 5, par: 5, text: 'Stay alive for 5 turns.' },
  { id: 'm7', name: 'Sink the Boats', biome: 'pirate', size: 'normal', n: 3, foes: [['octopus', 4]], diff: 'normal', par: 10, text: 'Defeat the octopuses. Boats sink if you shoot them.' },
  { id: 'm8', name: 'Dead Crumby', biome: 'grave', size: 'small', n: 3, foes: [['goat', 3]], diff: 'normal', par: 14, text: 'Defeat the goats. Twice.' },
  { id: 'm9', name: 'One Giant Biscuit', biome: 'moon', size: 'normal', n: 3, foes: [['raccoon', 2], ['hamster', 2]], diff: 'normal', goal: 'steal', par: 6, text: 'Grab the biscuit. On the moon.' },
  { id: 'm10', name: "The Goosefather's Tank", biome: 'shroom', size: 'normal', n: 4, foes: [['goose', 3]], diff: 'normal', boss: 'tank', par: 12, text: 'Destroy the tank and everyone in it.' },
  { id: 'n1', act: 2, name: 'A Pinch of Trouble', biome: 'spice', size: 'small', n: 3, foes: [['frog', 3]], diff: 'normal', goal: 'steal', item: 'paprika', par: 6, text: 'Grab the legendary paprika.' },
  { id: 'n2', act: 2, name: 'The Baron of Beige', biome: 'spice', size: 'normal', n: 3, foes: [['octopus', 3]], diff: 'normal', goal: 'boss', boss: 'bland', par: 11, text: 'Defeat Baron von Bland. Spice barrels hurt him most.' },
  { id: 'n3', act: 2, name: 'No Refunds', biome: 'station', size: 'normal', n: 3, foes: [['raccoon', 4]], diff: 'normal', goal: 'survive', turns: 5, party: { rising: 1 }, par: 5, text: 'Stay alive for 5 turns while the coolant rises.' },
  { id: 'n4', act: 2, name: 'Overdue Books', biome: 'academy', size: 'normal', n: 3, foes: [['kitten', 3]], diff: 'normal', goal: 'collect', item: 'tome', count: 3, par: 9, text: 'Collect the three recipe books.' },
  { id: 'n5', act: 2, name: 'Detention', biome: 'academy', size: 'normal', n: 4, foes: [['kitten', 3]], diff: 'normal', goal: 'boss', boss: 'hiss', par: 11, text: 'Expel Professor Hiss. She vanishes when hit.' },
  { id: 'n6', act: 2, name: 'Three Small Favours', biome: 'bog', size: 'normal', n: 4, foes: [['goat', 2], ['croc', 2], ['hamster', 2]], diff: 'normal', goal: 'bounty', par: 10, text: 'Find and defeat the three on the wanted board.' },
  { id: 'n7', act: 2, name: 'One Sloth to Carry It', biome: 'quest', size: 'normal', n: 3, foes: [['goose', 3]], diff: 'normal', goal: 'escort', far: 46, par: 8, text: 'Get Speedy Steve and the dough to the flag.' },
  { id: 'n8', act: 2, name: 'The Dough Lord', biome: 'quest', size: 'normal', n: 4, foes: [['penguin', 3]], diff: 'normal', goal: 'boss', boss: 'dough', par: 13, text: 'Defeat the Dough Lord. He grows unless you hit him.' },
];
export const MAX = MISSIONS.length * 3;
// Bosses. big: how large, arms: what they shoot, wear: a hat from HATS
const BOSS = {
  tank: { called: 'The Goosefather', voice: 'boss', hp: 230, arms: ['tankgun', 'honk', 'egg', 'pickle'] },
  bland: { called: 'Baron von Bland', voice: 'bland', species: 'baron', hp: 280, big: 2, wear: 'salt', arms: ['salt', 'pickle', 'ink'], ammo: { ink: 3 } },
  hiss: { called: 'Professor Hiss', voice: 'hiss', hp: 180, big: 1.9, wear: 'spell', arms: ['exam', 'pickle', 'freeze'], ammo: { freeze: 2 } },
  dough: { called: 'The Dough Lord', voice: 'dough', species: 'dough', hp: 230, big: 1.9, arms: ['knead', 'corn', 'pickle'], ammo: { corn: 5 } },
};
export const total = c => MISSIONS.reduce((s, m) => s + (c.stars?.[m.id] || 0), 0);
export const unlocked = (c, i) => !i || MISSIONS[i].act !== MISSIONS[i - 1].act || (c.stars?.[MISSIONS[i - 1].id] || 0) > 0;
export function missionCfg(c, m) {
  const mine = c.hero || c.teams.find(t => t.human)?.species || 'pig', teams = [{ species: mine, human: true, color: RED, n: m.n }, ...m.foes.map(([species, n], i) => ({ species, human: false, color: C[i], n }))];
  if (m.goal === 'escort') { teams[0].n++; teams[0].each = []; teams[0].each[m.n] = { npc: 1, called: 'Speedy Steve', voice: 'sloth', species: 'sloth', hp: m.far ? 130 : 90 }; }
  if (m.boss) teams[1].each = [{ boss: 1, ...BOSS[m.boss] }];
  if (m.goal === 'bounty') for (const t of teams.slice(1)) t.each = [{ wanted: 1, hp: 120 }];
  return { ...c, biome: m.biome, mapsize: m.size, difficulty: m.diff, time: 45, sudden: m.goal === 'survive' ? 99 : 14, party: m.party || {}, teams };
}
export class Mission {
  constructor(G, def) {
    this.G = G; this.def = def; this.turns = 0; const mine = this.mine = G.teams[0]; G.mission = this;
    const far = (from, min) => { let b = null, s = -1; for (let i = 0; i < 40; i++) { const p = G.world.spot([], 0), d = Math.min(...from.map(q => q.distanceTo(p))), v = d > min * 1.5 ? min * 1.5 - (d - min) * .2 : d; if (v > s) { s = v; b = p; } } return b; }, us = mine.units.map(u => u.p); this.beams = [];
    if (def.goal === 'steal' || def.goal === 'collect') {
      const k = def.item || 'biscuit', at = []; this.loot = []; for (let i = 0; i < (def.count || 1); i++) { const p = def.count ? far([...us, ...at, ...at], G.flat ? 20 : 19) : far(us, G.flat ? 34 : 30), b = G.spawn(k, p.clone().add(V3(0, 1, 0)), V3(), { model: k, r: .12, crate: 'goal', grav: 1, bounce: .2 }, null); at.push(p); b.m.scale.setScalar(k === 'biscuit' ? 2.1 : 1.9); this.beam(b.p, k === 'tome' ? 0xc080ff : 0xffd060, b); this.loot.push(b); }
      this.mark = () => this.nearest(this.loot.filter(b => !b.gone)); this.count();
    }
    if (def.goal === 'bounty') { this.wanted = G.units.filter(u => u.wanted); for (const u of this.wanted) { const t = G.ui.tags.get(u); if (t) t.firstChild.textContent = 'WANTED: ' + u.name; } this.mark = () => this.nearest(this.wanted.filter(u => !u.dead)); }
    if (def.goal === 'escort') this.escort();
    if (def.boss) this.boss();
  }
  nearest(l) { const u = this.G.active, p = u && u.team === this.mine ? u.p : this.mine.units.find(x => !x.dead)?.p; return p && l.length ? l.reduce((a, b) => a.p.distanceTo(p) <= b.p.distanceTo(p) ? a : b).p : null; }
  count() { if (this.def.count) this.G.ui.goal(`Books: ${this.def.count - this.loot.filter(b => !b.gone).length} of ${this.def.count}`); }
  grab() { const n = this.loot.filter(b => !b.gone).length; if (!n) return this.finish(true); this.count(); this.G.voice.talk(TALK.bagged[n === 1 ? 1 : 0]); }
  beam(p, c, on) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.7, .9, 40, 20, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { c: { value: new THREE.Color(c) } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying vec2 u;void main(){gl_FragColor=vec4(c*pow(1.-u.y,2.5)*.55,1.);}' })); m.position.copy(p).add(V3(0, 19.5, 0)); this.G.world.scene.add(m); this.beams.push({ m, on }); }
  // Sloths climb anything and float nicely, they just do it slowly
  escort() {
    const G = this.G, s = this.sloth = this.mine.units.find(u => u.npc), W = G.world, dry = p => { const n = Math.ceil(p.distanceTo(s.p) / 2); let wet = 0; for (let i = 1; i <= n; i++) { const q = s.p.clone().lerp(p, i / n); if (W.top(q.x, q.z) < W.level + .6) wet++; } return wet / n; };
    let b = null, best = 1e9; for (let i = 0; i < 90; i++) { const p = W.spot([], 0), d = Math.hypot(p.x - s.p.x, p.z - s.p.z), v = Math.abs(d - (this.def.far || 38)) + dry(p) * 60 + Math.max(0, p.y - s.p.y) * .4 + (Math.abs(p.y - W.top(p.x, p.z)) > 1 ? 30 : 0); if (v < best) { best = v; b = p; } }
    this.goal = b; const f = this.flag = model('finish'); f.position.copy(b); f.scale.setScalar(1.25); G.raw.world.scene.add(f); this.beam(b, 0x70ff90); this.mark = () => this.goal; const d = () => Math.hypot(b.x - s.p.x, b.z - s.p.z); this.left = d; this.pace = clamp(d() / (this.def.par - 1.6), 5, 9);
  }
  crawl() { // his whole turn
    const G = this.G, s = this.sloth, W = G.raw.world, f = G.field; let gone = 0, t = 0; G.focus = s; s.led = 1; s.m.freeze(false); s.frozen = 0; G.state = 'action'; G.retreat = 0; G.stateT = 0; G.voice.say(s, 'walk', 1); G.ui.msg('Speedy Steve is moving!', 1800);
    G.anims.push(dt => {
      t += dt; const d = this.goal.clone().sub(s.p).setY(0), L = d.length(), q = d.multiplyScalar(1 / (L || 1)), n = s.p.clone().addScaledVector(q, 2.6 * dt), top = Math.max(f.ground(n.x, s.p.y + 1.3, n.z, 60), W.level - .1), wall = f.at(n.x + q.x * .5, s.p.y + 1, n.z + q.z * .5) > -.1; s.m.walkAmt = 1; s.m.walk += dt * 5;
      if (wall && t < 13) s.p.y += 4.5 * dt; else { s.p.x = n.x; s.p.z = n.z; gone += 2.6 * dt; s.p.y += clamp(top - s.p.y, -7 * dt, 6 * dt); }
      s.yaw = G.flat ? Math.sign(q.x || 1) * Math.PI / 2 : Math.atan2(q.x, q.z); const home = L < 1.4, dry = f.ground(s.p.x, s.p.y + 1, s.p.z, 3) > W.level + .3;
      if (home || (gone > this.pace && dry && Math.abs(s.p.y - top) < .4) || t > 15) { s.led = 0; s.m.walkAmt = 0; s.ground = false; s.v.set(0, 0, 0); if (home) { G.voice.say(s, 'win', 1); s.m.cheer = 1; G.after(1.4, () => this.finish(true)); } else G.after(.5, () => G.nextTurn()); return true; }
    });
  }
  boss() {
    const G = this.G, b = this.big = G.teams[1].units[0], W = G.raw.world; const p = b.p; W.explode(p.clone().add(V3(0, 5.2, 0)), 5, 0); p.y = G.field.ground(p.x, p.y + 3, p.z, 12); W.grow(p.clone().add(V3(0, -4.4, 0)), 4.5); p.y = G.field.ground(p.x, p.y + 3, p.z, 12);
    if (b.big) this.size(b.big); else { const t = model('tank'); t.scale.setScalar(1.15); b.m.root.add(t); b.m.tilt.position.y = 3.05; b.m.tilt.scale.setScalar(1.55); }
    G.teams[1].ammo = { ...G.teams[1].ammo, [b.arms[0]]: -1, ...b.ammo }; const k = this.def.boss; this.hp = b.hp; G.ui.refresh();
    if (k === 'bland') { b.shrug = n => { if (G.spicy) { G.ui.floatAt(b.center().add(V3(0, 3, 0)), 'SPICY!', '#ff6a30'); return n * 1.25; } G.ui.floatAt(b.center().add(V3(0, 3, 0)), 'BLAND...', '#d8d0c0'); return n * .55; }; this.barrels(3); }
  }
  size(k) { const b = this.big; b.tall = k; b.m.tilt.scale.setScalar(k); b.m.tilt.position.y = .7 * k; }
  // Spice barrels, helpfully delivered to the one person who hates them
  barrels(n) { const G = this.G, b = this.big, f = G.field; for (let i = 0; i < n; i++) for (let t = 0; t < 14; t++) { const a = rand(6.28), d = rand(3, 5.2), x = b.p.x + Math.cos(a) * d, z = G.flat ? 0 : b.p.z + Math.sin(a) * d, y = f.ground(x, b.p.y + 6, z, 14); if (y < G.world.level + .6 || G.objs.some(o => Math.hypot(o.p.x - x, o.p.z - z) < 1.3)) continue; G.spawn('barrel', V3(x, y + .4, z), V3(), { ...G.WEAPONS.barrel.proj, fuse: null, prop: 1, r: .1 }, null, { armed: 1, idle: 1 }); break; } }
  // What the big ones get up to between turns. Returns true if it needs a moment
  trick() {
    const G = this.G, b = this.big, k = this.def.boss, hit = b.hp < this.hp, on = V3(b.p.x, b.p.y, b.p.z); this.hp = b.hp;
    if (k === 'bland' && G.objs.filter(o => o.S.prop && o.p.distanceTo(b.p) < 7).length < 1) { this.barrels(2); G.ui.msg('More spice barrels, courtesy of the pigeons!', 2300); G.focus = b; return 1.6; }
    if (k === 'hiss' && hit) {
      const W = G.raw.world, p = W.spot(G.units.filter(x => !x.dead && x !== b).map(x => x.p), 12, 6); G.fx.puff(b.center(), 0x8a4ad0, 26, 2, 5); G.fx.stars(b.center(), 24, [0xc080ff, 0xffe070]); G.audio.sfx('pop', on); W.clear(p.clone(), 3); b.p.copy(p); b.v.set(0, 0, 0); b.ground = true; b.m.root.position.copy(p); G.fx.puff(b.center(), 0x8a4ad0, 26, 2, 5); G.fx.light(b.center(), 0xb070ff, 90); G.focus = b; G.ui.msg('Professor Hiss has changed classroom!', 2300); return 1.8;
    }
    if (k === 'dough' && !hit && b.tall < 2.7) { this.size(b.tall + .13); b.hp = this.hp = Math.min(320, b.hp + 14); b.max = Math.max(b.max, b.hp); b.m.bump(5); G.ui.float(b, 'RISING! +14', '#ffe6a0'); G.audio.sfx('pop', on); G.focus = b; return 1.4; }
  }
  // Runs before every turn. Returns true when it has taken over
  next() {
    const G = this.G; if (this.won !== undefined) return true; const u = G.active; if (u?.team === this.mine && this.seen !== G.turn && !G.again) { this.seen = G.turn; this.turns++; this.due = 1; }
    if (this.sloth?.dead) { this.finish(false); return true; } if (!G.teamAlive(this.mine)) { this.finish(false); return true; }
    if (this.wanted) { const n = this.wanted.filter(w => !w.dead).length; if (!n) { this.finish(true); return true; } G.ui.goal(`Wanted: ${n} left`); }
    if (this.def.goal === 'boss' && this.big.dead) { this.finish(true); return true; }
    if (this.big && this.def.goal === 'boss' && this.round !== this.turns) { this.round = this.turns; if (this.turns) { const t = this.trick(); if (t) { G.after(t, () => G.nextTurn()); return true; } } }
    if (this.def.goal === 'survive') { if (this.turns >= this.def.turns) { this.finish(true); return true; } G.ui.goal(`Turn ${this.turns + 1} of ${this.def.turns}`); }
    if (this.sloth && this.due) { this.due = 0; if (!this.sloth.frozen) { this.crawl(); return true; } this.sloth.frozen = 0; this.sloth.m.freeze(false); }
    if (this.sloth) G.ui.goal(`Steve has ${Math.ceil(this.left())} m to go`); return false;
  }
  tick() { for (const { m, on } of this.beams) if (on) { m.position.set(on.p.x, on.p.y + 19.5, on.p.z); m.visible = !on.gone; } }
  finish(won) {
    const G = this.G; if (this.won !== undefined) return; this.won = won; for (const b of this.beams) { b.m.visible = false; b.on = null; } const d = this.def, lost = this.mine.units.filter(u => u.dead || u.ghost).length, turns = this.turns + (G.active?.team === this.mine && this.seen !== G.turn ? 1 : 0);
    this.stars = won ? [1, lost === 0 ? 1 : 0, turns <= d.par ? 1 : 0] : [0, 0, 0]; this.took = turns; const c = G.app.cfg, n = this.stars.reduce((a, b) => a + b, 0), was = total(c); c.stars ||= {}; if (n > (c.stars[d.id] || 0)) c.stars[d.id] = n; this.was = was; this.now = total(c); G.app.save();
    for (const x of this.mine.units) x.led = 0; G.anims = []; if (G.active) G.active.jet = G.active.rope = null; G.charging = false; G.charge = 0; G.over(won ? this.mine : G.teams.find(t => !t.human && G.alive(t).length));
  }
  say() { return this.won ? ({ m10: TALK.finale, n8: TALK.finale2 }[this.def.id] || pick(TALK.won)) : pick(TALK.lost); }
}
