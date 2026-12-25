// CPU brain: brute-forces simulated shots, then adds human-like wobble
import * as THREE from 'three';
import { V3 } from './shared.js';
import { WEAPONS } from './weapons.js';
import { rand, pick } from './noise.js';
const WOB = { easy: .11, normal: .05, hard: .012 };
export function think(G, u) {
  const foes = G.units.filter(x => !x.dead && x.team !== u.team), wob = WOB[G.cfg.difficulty] * (u.blind ? 5 : 1), o = u.center(), inv = u.team.ammo; if (!foes.length) return { w: 'skip' };
  foes.sort((a, b) => a.p.distanceTo(u.p) - b.p.distanceTo(u.p)); if (inv.espresso && rand() < .4) return { w: 'espresso', yaw: u.yaw, el: 0 };
  const have = Object.keys(WEAPONS).filter(w => (inv[w] || 0) !== 0 && !(u.boss && !['tankgun', 'honk', 'egg', 'pickle'].includes(w)) && !(w === 'tankgun' && !u.boss)), opts = [];
  const score = (p, b) => { let s = 0; for (const x of G.units) { if (x.dead) continue; const d = Math.max(0, x.center().distanceTo(p) - .5), reach = b.R * 1.35; if (d > reach) continue; const k = 1 - d / reach, v = Math.min(x.hp, b.dmg * k) + (b.dmg * k >= x.hp ? 25 : 0) + (b.freeze && !x.frozen ? 14 : 0) + (b.ink && !x.inked ? 12 : 0); s += x.team === u.team ? (x === u ? -2.1 : -1.4) * v : v; } return s; };
  for (const w of have) {
    const W = WEAPONS[w], ammoBias = W.ammo > 0 ? .86 : 1;
    if (W.kind === 'shot') {
      if (rand() < .3 && w !== 'drain') continue; const S = W.proj; let best = null;
      const mult = W.burst ? Math.min(W.burst, 3) * .75 : W.proj.cluster ? 2 : S.hole ? 1.3 : 1;
      const tryShot = (yaw, el, pw) => { const d = G.dirFrom(yaw, el), e = G.simulate(S, u.muzzle(d), d.clone().multiplyScalar(S.speed * pw)); if (!e) return; let s = score(e, S.boom) * mult; if (s <= 0) { const n = foes.reduce((m, f) => Math.min(m, f.p.distanceTo(e)), 99); s = -n * .15 - (e.distanceTo(o) < S.boom.R * 1.5 ? 60 : 0); } if (!best || s > best.s) best = { s, yaw, el, pw }; };
      for (const f of foes.slice(0, 4)) { const yaw = G.yawTo(o, f.p); for (let e = -.35; e < 1.4; e += .17) for (let p = .3; p <= 1.001; p += .1) tryShot(yaw, e, p); }
      if (best) for (let i = 0; i < 34; i++) tryShot(best.yaw + (G.flat ? 0 : rand(-.05, .05)), best.el + rand(-.08, .08), Math.min(1, best.pw + rand(-.05, .05)));
      if (best) opts.push({ w, ...best, s: best.s * ammoBias });
    } else if (W.kind === 'gun' || W.kind === 'tongue') { for (const f of foes) { const d = f.center().sub(o), L = d.length(); if (L > (W.range || 22)) continue; const h = G.field.ray(o, d.normalize(), L); if (h) continue; const toWater = W.kind === 'tongue' ? 8 : 0; opts.push({ w, s: (W.dmg * (W.shots || 1) * (L < 14 ? .9 : .5) + toWater), dir: d, yaw: G.yawTo(o, f.p), el: Math.asin(d.y) }); break; } }
    else if (W.kind === 'melee') { const f = foes[0], d = f.center().distanceTo(o); if (d < 2.5) opts.push({ w, s: 52, yaw: G.yawTo(o, f.p), el: .3, dir: f.center().sub(o).normalize() }); }
    else if (W.kind === 'wave' || W.kind === 'slap') { let s = 0; for (const x of G.units) { const d = x.center().distanceTo(o); if (x.dead || x === u || d > W.R * .8) continue; s += (x.team === u.team ? -1.4 : 1) * (W.dmg + 26); } if (s > 0) opts.push({ w, s, yaw: u.yaw, el: 0 }); }
    else if (W.kind === 'cone') { for (const f of foes) { const d = f.center().sub(o), L = d.length(); if (L > W.range * .85) continue; d.normalize(); if (G.units.some(x => !x.dead && x !== u && x.team === u.team && x.center().sub(o).length() < W.range && x.center().sub(o).normalize().dot(d) > .8)) continue; opts.push({ w, s: W.dmg * (1.1 - L / W.range * .5) + 26, dir: d, yaw: G.yawTo(o, f.p), el: Math.asin(d.y) }); break; } }
    else if (W.kind === 'dash') { for (const f of foes) { const d = f.p.clone().sub(u.p), L = Math.hypot(d.x, d.z); if (L > 12 || Math.abs(d.y) > 2.5) continue; d.setY(0).normalize(); let ok = 1; for (let i = 1; i <= L + 1; i++) { const g = G.field.ground(u.p.x + d.x * i, u.p.y + 3, u.p.z + d.z * i, 12); if (g < G.world.level + .5) ok = 0; } if (ok) { opts.push({ w, s: W.dmg + 20, dir: d, yaw: G.yawTo(o, f.p), el: 0 }); break; } } }
    else if (W.kind === 'target' && !W.free && W.script !== 'teleport') { const f = pick(foes.slice(0, 3)); const near = G.units.some(x => !x.dead && x.team === u.team && x.p.distanceTo(f.p) < 8); if (!near && rand() < .5) opts.push({ w, s: rand(22, 48), target: f.p.clone(), yaw: G.yawTo(o, f.p), el: .5 }); }
  }
  opts.sort((a, b) => b.s - a.s); const b = opts[0];
  if (!b || b.s < 1) { if (inv.door && !u.boss && rand() < .5) { const f = pick(foes), t = G.world.spot(G.units.filter(x => !x.dead).map(x => x.p), 5); return { w: 'door', target: t, yaw: G.yawTo(o, t), el: 0 }; } if (!b) return { w: 'skip' }; }
  if (b.target) { b.target.x += rand(-1, 1) * wob * 40; if (!G.flat) b.target.z += rand(-1, 1) * wob * 40; }
  else { b.el += rand(-1, 1) * wob; if (!G.flat) b.yaw += rand(-1, 1) * wob * .7; if (b.pw) b.pw = Math.max(.15, Math.min(1, b.pw + rand(-1, 1) * wob * .8)); }
  return b;
}
