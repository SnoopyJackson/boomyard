// Silly prizes handed out after a match. [title, how to score a critter, least score that counts, what to say]
const A = [
  ['Most Damage to Own Team', s => s.own, 12, n => `${n} damage. To friends.`],
  ['Best Swimmer (Deceased)', (s, u) => s.swim, 1, () => 'Lovely entry. No exit.'],
  ['Self-Inflicted Injury of the Year', s => s.self, 10, n => `${n} damage to themselves`],
  ['Most Unnecessary Dancing', s => s.taunts, 1, n => n > 1 ? `${n} dances. Zero reasons.` : 'One dance. Zero reasons.'],
  ['Employee of the War', s => s.dealt, 40, n => `${n} damage dealt`],
  ['Human Resources Has Questions', s => s.kos, 2, n => `${n} knockouts`],
  ['Frequent Flyer', s => Math.round(s.fly), 16, n => `Flew ${n} metres without a plane`],
  ['Official Punching Bag', s => s.taken, 60, n => `Absorbed ${n} damage with their face`],
  ["Nature's Greatest Enemy", s => s.miss, 2, n => `${n} shots, straight into the scenery`],
  ['Professional Box Opener', s => s.crates, 1, n => n > 1 ? `Opened ${n} crates` : 'Opened a crate. Very brave.'],
  ['Most Likely to Nap', s => s.naps, 1, () => 'Refreshed. Useless.'],
];
export function awards(G, max = 4) {
  const out = [], won = new Map(); for (const [title, f, min, say] of A) { let b = null, v = min; for (const u of G.units) { if (u.npc) continue; const x = f(u.s, u); if (x >= v && (!b || x > v) && (won.get(u) || 0) < 1) { b = u; v = x; } } if (b) { won.set(b, 1); out.push({ title, u: b, text: say(v) }); } if (out.length >= max) break; } return out;
}
