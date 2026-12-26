import { Brain } from './ai.js';
// Handy for debugging from the console: import('./src/devtools.js')
export function setup(app) {
  const errs = []; const ce = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 900)); ce(...a); }; addEventListener('error', e => errs.push(`${e.message} ${e.filename}:${e.lineno}:${e.colno}`));
  const run = (s, dt = 1 / 30) => { for (let t = 0; t < s; t += dt) app.tick(dt); };
  const start = async (mode, biome, teams, o = {}) => { Object.assign(app.cfg, { mode, biome, size: 3, difficulty: 'normal' }, o, { teams: teams.map((t, i) => ({ species: t.replace('*', ''), human: t.includes('*'), color: [0xff5d7a, 0x45b4ff, 0xffb82e, 0x6fdc4a][i] })) }); await app.startGame(); return app.game; };
  return { errs, run, start };
}
// Lets the computer play the human side too, heading for whatever the mission wants
export function bot(app) {
  const G = app.game, b0 = G.begin.bind(G); G.begin = u => { b0(u); if (!u.team.human) return; const b = G.brain = new Brain(G, u), m = G.mission?.loot && G.mission.mark?.(); if (m) { const o = G.mission.loot.find(x => x.p === m); b.to = o; b.away = 0; b.walk = 9; b.stop = .3; } };
  return h => { const u = G.active, b = G.brain; if (!b || !u?.team.human || G.state !== 'play' || G.fired) return; if (b.phase === 'fire') G.aimDir.copy(b.aim); b.step(h); };
}
// Fast-forward a match without drawing it. Returns a log of how it went.
export function* sim(app, max = 600, play) {
  const G = app.game, h = 1 / 30, log = { turns: 0, t: 0, weapons: {}, maxTurn: 0, slow: 0 }; let turn = 0, tt = 0, w0 = G.fire.bind(G);
  G.fire = (p, t) => { const f = G.fired, s = G.shots; w0(p, t); if (G.fired !== f || G.shots !== s) log.weapons[G.weapon] = (log.weapons[G.weapon] || 0) + 1; };
  while (G.state !== 'over' && log.t < max) { const a = performance.now(); app.ctl.update(h); play?.(h); G.update(h); app.world.update(h, app.ctl.cam); app.fx.update(h, app.ctl.cam); app.ui.update(h, app.ctl.cam); log.slow = Math.max(log.slow, performance.now() - a); log.t += h; tt += h; if (G.turn !== turn) { turn = G.turn; log.turns++; log.maxTurn = Math.max(log.maxTurn, tt); tt = 0; } if (log.t % 5 < h) yield log; }
  log.state = G.state; log.left = G.teams.map(t => G.alive(t).length); log.end = true; yield log;
}
