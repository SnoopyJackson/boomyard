// Characters are sculpted from signed-distance blobs, meshed once, and skinned automatically.
import * as THREE from 'three';
import { U, GLSL, V3 } from './shared.js';
import { M, bake, sph, cyl, tor, lathe, box, tube } from './props.js';
export const BONES = { hips: 0, chest: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, legL: 7, legR: 8, tail: 9, earL: 10, earR: 11, jaw: 12, tail2: 13 };
const B = BONES;
const JOINT = o => ({ hips: [0, .5, 0], chest: [0, .74, 0], head: [0, 1.12, 0], armL: [.27, .95, 0], foreL: [.5, .74, .04], armR: [-.27, .95, 0], foreR: [-.5, .74, .04], legL: [.17, .42, 0], legR: [-.17, .42, 0], tail: [0, .5, -.28], earL: [.3, 1.68, 0], earR: [-.3, 1.68, 0], jaw: [0, 1.27, .2], tail2: [0, .55, -.75], ...o });
const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 0, 0, 2, 2, 2, 9];
// prim: k 'e' ellipsoid | 'c' capsule ; b bone ; c colour ; j blend ; f fur ; g gloss
const E = (b, p, r, c, o = {}) => ({ t: 0, b, p, r: Array.isArray(r) ? r : [r, r, r], c, j: .07, f: 1, ...o });
const K = (b, p, q, r1, r2, c, o = {}) => ({ t: 1, b, p, q, r1, r2, c, j: .07, f: 1, ...o });
const mir = a => a.flatMap(p => { const q = { ...p, p: [-p.p[0], p.p[1], p.p[2]], b: { [B.armL]: B.armR, [B.foreL]: B.foreR, [B.legL]: B.legR, [B.earL]: B.earR }[p.b] ?? p.b }; if (p.q) q.q = [-p.q[0], p.q[1], p.q[2]]; if (p.rot) q.rot = [p.rot[0], -p.rot[1], -p.rot[2]]; return [p, q]; });
function body(c, o = {}) {
  const { hand = c, foot = c, belly = 1, limb = c, fr = 1, ar = 1 } = o;
  return [E(B.hips, [0, .5, 0], [.34 * belly, .3, .31 * belly], c, { j: .12 }), E(B.chest, [0, .8, 0], [.3 * belly, .29, .27 * belly], c, { j: .14 }), K(B.chest, [0, .95, 0], [0, 1.12, 0], .22, .24, c, { j: .1 }),
  ...mir([K(B.armL, [.25, .95, 0], [.5, .74, .04], .115 * ar, .1 * ar, limb), K(B.foreL, [.5, .74, .04], [.63, .54, .1], .1 * ar, .085 * ar, limb), E(B.foreL, [.65, .5, .12], [.115, .115, .115], hand), E(B.foreL, [.58, .5, .2], [.045, .05, .06], hand, { j: .03 }),
  K(B.legL, [.17, .42, 0], [.19, .15, 0], .155, .13, limb), E(B.legL, [.2, .085, .08], [.135 * fr, .085, .2 * fr], foot, { j: .05 })])];
}
const PINK = 0xf29a9a, DPINK = 0xd96a74;
export const SPECIES = {
  pig: { name: 'Pigs', squad: 'The Hamfisted', color: 0xff6f91, eye: { x: .165, y: 1.5, z: .335, r: .098, iris: 0x4b2d14 }, mouth: [0, 1.2, .42, .15], rough: .52, sss: 0xff5a4a, fur: 0, height: 2.1,
    joints: { earL: [.27, 1.76, .02], earR: [-.27, 1.76, .02] },
    prims: [...body(PINK, { belly: 1.17, foot: 0x6b3f38, hand: DPINK }), E(B.head, [0, 1.43, .02], [.45, .41, .4], PINK, { j: .1 }), ...mir([E(B.head, [.24, 1.3, .2], [.17, .15, .16], 0xf08a90, { j: .1 })]), K(B.head, [0, 1.36, .34], [0, 1.355, .54], .175, .165, 0xe9838b, { j: .06 }),
    ...mir([E(B.earL, [.32, 1.83, .06], [.16, .21, .045], PINK, { rot: [.5, .15, -.5], j: .05 }), E(B.earL, [.38, 1.84, .16], [.1, .09, .035], PINK, { rot: [1.25, .2, -.5], j: .05 })]),
    K(B.tail, [0, .55, -.33], [.07, .62, -.44], .045, .035, DPINK, { j: .03 }), K(B.tail, [.07, .62, -.44], [-.05, .69, -.47], .035, .03, DPINK, { j: .01 }), K(B.tail, [-.05, .69, -.47], [.02, .6, -.52], .03, .018, DPINK, { j: .01 })],
    paint: [[[.07, 1.375, .7], [.042, .062, .06], 0x5a1f26], [[-.07, 1.375, .7], [.042, .062, .06], 0x5a1f26], [[0, .62, .4], [.27, .33, .24], 0xf9b8b2], [[.33, 1.84, .12], [.09, .13, .05], 0xd8606c], [[-.33, 1.84, .12], [.09, .13, .05], 0xd8606c]] },
  frog: { name: 'Frogs', squad: 'The Croak Unit', color: 0x7ed957, eye: { x: .27, y: 1.73, z: .17, r: .15, iris: 0xffb01c, slit: 2 }, mouth: [0, 1.24, .42, .22], rough: .22, clear: 1, sss: 0x8aff3a, fur: 0, bump: 1, height: 2,
    prims: [...body(0x4f9e2f, { belly: 1.1, foot: 0x7ab83a, hand: 0x86c442, ar: .88, fr: 1.32 }), E(B.head, [0, 1.36, .04], [.53, .33, .43], 0x4f9e2f, { j: .1 }), E(B.head, [0, 1.22, .1], [.46, .2, .38], 0xd8e08a, { j: .05 }), ...mir([E(B.head, [.27, 1.68, .1], [.185, .18, .175], 0x5aac34, { j: .07 }), E(B.legL, [.33, .07, .27], [.06, .045, .12], 0x8ac846, { rot: [0, .5, 0], j: .03 }), E(B.legL, [.2, .07, .33], [.055, .045, .12], 0x8ac846, { j: .03 }), E(B.legL, [.09, .07, .28], [.055, .045, .1], 0x8ac846, { rot: [0, -.4, 0], j: .03 })])],
    paint: [[[0, .68, .38], [.27, .36, .28], 0xe6e8a4], [[0, 1.315, .5], [.47, .014, .32], 0x274f18], [[.2, 1.5, -.3], [.12, .09, .12], 0x2f6d1f], [[-.22, 1.42, -.34], [.1, .1, .1], 0x2f6d1f], [[0, .9, -.3], [.12, .1, .1], 0x2f6d1f], [[.16, .6, -.33], [.1, .12, .1], 0x2f6d1f], [[-.17, .66, -.3], [.08, .08, .1], 0x2f6d1f], [[.05, 1.4, .47], [.018, .018, .03], 0x274f18], [[-.05, 1.4, .47], [.018, .018, .03], 0x274f18]] },
  raccoon: { name: 'Raccoons', squad: 'The Bin Bandits', color: 0x5fb4ff, eye: { x: .17, y: 1.47, z: .325, r: .088, iris: 0x2a1a10 }, mouth: [0, 1.17, .4, .1], rough: .75, sss: 0x553322, fur: 1, height: 2.1,
    joints: { earL: [.27, 1.7, 0], earR: [-.27, 1.7, 0] },
    prims: [...body(0x85807c, { hand: 0x2a2726, foot: 0x2a2726, belly: 1.06 }), E(B.head, [0, 1.42, .02], [.45, .37, .37], 0x8b8682, { j: .1 }), ...mir([E(B.head, [.3, 1.33, .1], [.19, .15, .15], 0xd8d2ca, { j: .08 }), E(B.earL, [.3, 1.78, 0], [.125, .15, .06], 0x5a5553, { rot: [0, .2, -.35], j: .05 })]), K(B.head, [0, 1.31, .3], [0, 1.29, .5], .165, .095, 0xe4ded6, { j: .07 }), E(B.head, [0, 1.335, .59], [.06, .048, .05], 0x141214, { j: .01, f: 0, g: 1 }),
    K(B.tail, [0, .5, -.27], [0, .52, -.75], .13, .2, 0x7a7572, { j: .08, tail: 1 }), K(B.tail2, [0, .52, -.75], [0, .88, -1.08], .2, .19, 0x7a7572, { j: .08 }), K(B.tail2, [0, .88, -1.08], [0, 1.2, -1.13], .19, .07, 0x7a7572, { j: .08 })],
    paint: [[[.19, 1.45, .36], [.17, .105, .17], 0x211d1e], [[-.19, 1.45, .36], [.17, .105, .17], 0x211d1e], [[0, .66, .36], [.23, .32, .2], 0xb9b1a8], [[.3, 1.79, .06], [.075, .1, .05], 0xd8cfc8], [[-.3, 1.79, .06], [.075, .1, .05], 0xd8cfc8]],
    pattern: (p, c) => { if (p.z < -.42) { const t = Math.sin((p.z * -.75 + Math.max(0, p.y - .55) * 1.05) * 19); return t > 0 ? 0x24201f : null; } } },
  kitten: { name: 'Kittens', squad: 'The Purr-petrators', color: 0xffa94d, eye: { x: .185, y: 1.46, z: .325, r: .122, iris: 0x46c46a, slit: 1 }, mouth: [0, 1.2, .385, .09], rough: .75, sss: 0x884411, fur: 1, height: 2.15,
    joints: { earL: [.27, 1.72, 0], earR: [-.27, 1.72, 0] },
    prims: [...body(0xe8923e, { hand: 0xfff2e2, foot: 0xfff2e2, belly: .98, ar: .95 }), E(B.head, [0, 1.44, .02], [.47, .4, .38], 0xea963f, { j: .1 }), ...mir([E(B.head, [.075, 1.29, .35], [.1, .08, .085], 0xfff4e8, { j: .05 }), K(B.earL, [.28, 1.7, 0], [.355, 1.98, 0], .135, .022, 0xe08a36, { j: .05 })]), E(B.head, [0, 1.355, .43], [.036, .026, .03], 0xf07a86, { j: .01, f: 0, g: 1 }),
    K(B.tail, [0, .46, -.26], [0, .5, -.75], .075, .07, 0xe8923e, { j: .06 }), K(B.tail2, [0, .5, -.75], [0, .92, -.95], .07, .066, 0xe8923e, { j: .06 }), K(B.tail2, [0, .92, -.95], [0, 1.22, -.82], .066, .055, 0xfff2e2, { j: .06 })],
    paint: [[[0, .7, .33], [.2, .34, .2], 0xfff1e0], [[.31, 1.8, .07], [.06, .11, .06], 0xf4a4a0], [[-.31, 1.8, .07], [.06, .11, .06], 0xf4a4a0], [[0, 1.27, .38], [.17, .1, .14], 0xfff4e8]],
    pattern: (p) => { const s = p.y > 1.15 ? Math.sin(p.x * 21) * (p.y > 1.62 ? 1 : p.z < .05 ? .9 : 0) : Math.sin((p.y + Math.abs(p.x) * .4 + p.z * .3) * 24) * (p.z < .18 ? 1 : 0); return s > .42 ? 0xb4581c : null; } },
  croc: { name: 'Crocs', squad: 'The Snap Judgement', color: 0x2fbf8f, eye: { x: .2, y: 1.66, z: .2, r: .1, iris: 0xe8d020, slit: 1 }, mouth: [0, 1.24, .35, .12], rough: .5, sss: 0x336622, fur: 0, bump: 2, height: 2.05,
    joints: { jaw: [0, 1.28, .2] },
    prims: [...body(0x5a7a34, { belly: 1.12, foot: 0x4c6a2c, hand: 0x4c6a2c, ar: 1.12 }), E(B.head, [0, 1.42, 0], [.38, .32, .35], 0x5f8038, { j: .1 }), K(B.head, [0, 1.42, .28], [0, 1.385, .86], .215, .15, 0x5f8038, { j: .1 }), ...mir([E(B.head, [.075, 1.52, .9], [.055, .05, .06], 0x54742f, { j: .04 }), E(B.head, [.2, 1.63, .13], [.125, .11, .13], 0x54742f, { j: .06 })]), K(B.jaw, [0, 1.23, .18], [0, 1.2, .82], .165, .115, 0xc3b878, { j: .015 }),
    K(B.tail, [0, .46, -.2], [0, .3, -.75], .23, .15, 0x5a7a34, { j: .12 }), K(B.tail2, [0, .3, -.75], [0, .13, -1.4], .15, .035, 0x5a7a34, { j: .1 }),
    ...[[1.7, -.22, 2], [1.42, -.36, 2], [1.05, -.27, 1], [.86, -.31, 1], [.66, -.33, 0], [.5, -.48, 9], [.44, -.68, 9], [.36, -.88, 13], [.28, -1.08, 13]].map(([y, z, b]) => K(b, [0, y - .05, z + .04], [0, y + .07, z - .07], .07, .012, 0x3d5522, { j: .03 }))],
    paint: [[[0, .66, .4], [.25, .4, .27], 0xd6c98a], [[.075, 1.555, .95], [.02, .02, .03], 0x1c2410], [[-.075, 1.555, .95], [.02, .02, .03], 0x1c2410]] },
  penguin: { name: 'Penguins', squad: 'The Cold Shoulder', color: 0xb48bff, eye: { x: .155, y: 1.5, z: .335, r: .085, iris: 0x16161c }, mouth: null, rough: .42, sss: 0x224488, fur: 0, height: 2.05,
    prims: [E(B.hips, [0, .48, 0], [.39, .34, .35], 0x1d222e, { j: .14 }), E(B.chest, [0, .83, 0], [.34, .34, .3], 0x1d222e, { j: .14 }), K(B.chest, [0, .95, 0], [0, 1.15, 0], .25, .27, 0x1d222e), ...mir([K(B.armL, [.28, .96, 0], [.5, .74, .03], .085, .1, 0x1d222e, { j: .05 }), K(B.foreL, [.5, .74, .03], [.67, .47, .08], .1, .05, 0x1d222e, { j: .05 }), K(B.legL, [.16, .32, 0], [.18, .12, .02], .12, .08, 0x1d222e), E(B.legL, [.2, .06, .14], [.15, .055, .21], 0xff9420, { j: .02, g: 1 })]), E(B.head, [0, 1.44, .02], [.41, .38, .37], 0x1a1f2a, { j: .1 }), K(B.head, [0, 1.38, .32], [0, 1.35, .62], .1, .028, 0xff9a1f, { j: .02, g: 1 }), K(B.jaw, [0, 1.31, .32], [0, 1.29, .53], .068, .022, 0xe87a10, { j: .008, g: 1 }), K(B.tail, [0, .3, -.3], [0, .18, -.5], .1, .03, 0x1d222e)],
    paint: [[[.15, 1.44, .34], [.18, .21, .16], 0xf7f7f2], [[-.15, 1.44, .34], [.18, .21, .16], 0xf7f7f2], [[0, .64, .36], [.3, .44, .27], 0xf7f5ec], [[0, .99, .32], [.2, .1, .16], 0xffc34a]], paintSkip: 0xff9a1f },
  goose: { name: 'Geese', squad: 'The Honk Mafia', color: 0xf2f0e6, eye: { x: .135, y: 1.725, z: .25, r: .085, iris: 0x1a1208 }, mouth: null, rough: .62, sss: 0xffb890, fur: 0, height: 2.1,
    joints: { head: [0, 1.2, .04], jaw: [0, 1.57, .26] },
    prims: [E(B.hips, [0, .5, 0], [.37, .31, .4], 0xf3efe4, { j: .14 }), E(B.chest, [0, .78, .04], [.33, .31, .31], 0xf6f3ea, { j: .14 }), K(B.chest, [0, .92, .03], [0, 1.2, .04], .25, .165, 0xf6f3ea, { j: .1 }), K(B.head, [0, 1.2, .04], [0, 1.55, .07], .16, .15, 0xf8f5ee, { j: .1 }), E(B.head, [0, 1.67, .1], [.25, .23, .27], 0xf8f5ee, { j: .1 }),
    K(B.head, [0, 1.635, .28], [0, 1.6, .58], .125, .062, 0xff8a14, { j: .025, g: 1 }), K(B.jaw, [0, 1.545, .26], [0, 1.53, .5], .085, .042, 0xe06c08, { j: .008, g: 1 }),
    ...mir([K(B.armL, [.27, .93, 0], [.49, .73, .03], .1, .12, 0xf0ece0, { j: .06 }), K(B.foreL, [.49, .73, .03], [.65, .47, .08], .12, .05, 0xc9c3b4, { j: .06 }), E(B.hips, [.3, .55, -.12], [.12, .2, .3], 0xd8d2c4, { j: .06 }), K(B.legL, [.15, .32, 0], [.17, .1, .02], .085, .055, 0xff8a14, { j: .03 }), E(B.legL, [.19, .055, .13], [.155, .05, .21], 0xff8a14, { j: .02, g: 1 })]), K(B.tail, [0, .52, -.28], [0, .76, -.62], .2, .045, 0xf3efe4, { j: .1 })],
    paint: [[[.045, 1.665, .5], [.016, .016, .05], 0x6a3000], [[-.045, 1.665, .5], [.016, .016, .05], 0x6a3000]] },
  goat: { name: 'Goats', squad: 'The Screaming Eagles', color: 0xc9a878, eye: { x: .2, y: 1.55, z: .245, r: .1, iris: 0xf0b83a, slit: 2 }, mouth: [0, 1.215, .43, .11], rough: .78, sss: 0x885533, fur: 1, height: 2.1,
    joints: { earL: [.33, 1.5, 0], earR: [-.33, 1.5, 0], jaw: [0, 1.25, .16] },
    prims: [...body(0xe6dccb, { hand: 0x2f2723, foot: 0x2f2723, belly: 1.08 }), E(B.head, [0, 1.45, 0], [.37, .36, .36], 0xe8dfcf, { j: .1 }), K(B.head, [0, 1.4, .24], [0, 1.325, .5], .205, .15, 0xf2e6d8, { j: .09 }), E(B.head, [0, 1.4, .625], [.075, .045, .04], 0xc77a72, { j: .015, f: 0, g: 1 }), K(B.jaw, [0, 1.2, .2], [0, 1.165, .47], .12, .1, 0xeadfce, { j: .015 }), K(B.jaw, [0, 1.12, .47], [0, .9, .5], .07, .018, 0xb99a72, { j: .04 }),
    ...mir([K(B.earL, [.32, 1.5, 0], [.64, 1.37, .03], .095, .05, 0xa87848, { j: .05 }), K(B.head, [.14, 1.72, .02], [.2, 1.97, -.1], .08, .058, 0x6f604c, { j: .02, f: 0, g: .4 }), K(B.head, [.2, 1.97, -.1], [.28, 2.03, -.36], .058, .018, 0x574a3a, { j: .02, f: 0, g: .4 })]), K(B.tail, [0, .56, -.3], [0, .78, -.46], .085, .035, 0xe6dccb, { j: .05 })],
    paint: [[[.045, 1.4, .66], [.018, .02, .03], 0x3a1814], [[-.045, 1.4, .66], [.018, .02, .03], 0x3a1814]],
    pattern: p => { const n = Math.sin(p.x * 5 + 1.2) * Math.sin(p.y * 6.3 + p.z * 3) + Math.sin(p.z * 6 + p.y * 2) * .5; return (p.y > 1.42 && p.x > .06 && p.z > .02 && p.z < .36) || (p.y < 1.15 && p.z < .25 && n > .55) ? 0x9a6a3c : null; } },
  hamster: { name: 'Hamsters', squad: 'The Caffeinated Few', color: 0xffc46b, eye: { x: .175, y: 1.51, z: .33, r: .1, iris: 0x140c08 }, mouth: [0, 1.15, .44, .075], rough: .75, sss: 0x995533, fur: 1, height: 2.05,
    joints: { earL: [.27, 1.74, 0], earR: [-.27, 1.74, 0] },
    prims: [...body(0xdf9c48, { hand: 0xf4b8a8, foot: 0xf4b8a8, belly: 1.25, ar: .86, fr: .9 }), E(B.head, [0, 1.42, .02], [.46, .39, .39], 0xe2a354, { j: .1 }), ...mir([E(B.head, [.25, 1.26, .18], [.215, .19, .18], 0xfff3e0, { j: .1 }), E(B.earL, [.3, 1.81, -.01], [.125, .135, .045], 0xc98a48, { rot: [0, .3, -.35], j: .04 })]), K(B.head, [0, 1.31, .32], [0, 1.3, .42], .13, .09, 0xfff3e0, { j: .07 }), E(B.head, [0, 1.36, .53], [.046, .034, .035], 0xe8808a, { j: .01, f: 0, g: 1 }), E(B.head, [0, 1.215, .5], [.052, .055, .022], 0xfffdf4, { j: .008, f: 0, g: 1 }), K(B.tail, [0, .5, -.36], [0, .55, -.48], .05, .03, 0xf4b8a8, { j: .03, f: 0 })],
    paint: [[[0, .64, .4], [.28, .36, .27], 0xfff3e0], [[.31, 1.82, .05], [.075, .085, .05], 0xf0a49a], [[-.31, 1.82, .05], [.075, .085, .05], 0xf0a49a]],
    pattern: p => p.z < -.08 && Math.abs(p.x) < .1 + .03 * Math.sin(p.y * 17) && p.y > .4 ? 0x8a5626 : null },
  octopus: { name: 'Octopuses', squad: 'The Arms Dealers', color: 0xc05bff, eye: { x: .2, y: 1.42, z: .275, r: .12, iris: 0xf2c230, slit: 2 }, mouth: [0, 1.14, .345, .085], rough: .24, clear: 1, sss: 0xff5a8a, fur: 0, bump: 1, height: 2.1,
    prims: [E(B.hips, [0, .55, 0], [.31, .28, .29], 0x8d3fb0, { j: .14 }), E(B.chest, [0, .85, 0], [.28, .27, .25], 0x9444b8, { j: .14 }), K(B.chest, [0, .95, 0], [0, 1.12, 0], .22, .25, 0x9444b8, { j: .1 }), E(B.head, [0, 1.33, .02], [.39, .29, .34], 0x9c49c2, { j: .12 }), E(B.head, [0, 1.68, -.1], [.41, .42, .43], 0x9c49c2, { j: .14 }), ...mir([E(B.head, [.21, 1.4, .2], [.16, .16, .13], 0xa854cc, { j: .07 }),
      K(B.armL, [.2, .92, .02], [.5, .72, .05], .13, .105, 0x8d3fb0, { j: .08 }), K(B.foreL, [.5, .72, .05], [.67, .5, .14], .105, .07, 0x9444b8, { j: .05 }), K(B.foreL, [.67, .5, .14], [.6, .47, .28], .07, .04, 0xc77ad8, { j: .03 }),
      K(B.legL, [.15, .45, .03], [.2, .13, .06], .15, .1, 0x8d3fb0, { j: .08 }), K(B.legL, [.2, .1, .06], [.31, .075, .33], .1, .045, 0xc77ad8, { j: .05 }),
      K(B.hips, [.2, .5, -.08], [.52, .13, -.14], .13, .085, 0x8d3fb0, { j: .08 }), K(B.hips, [.52, .11, -.14], [.74, .1, .06], .085, .035, 0xc77ad8, { j: .05 }),
      K(B.tail, [.1, .46, -.2], [.2, .12, -.5], .13, .085, 0x8d3fb0, { j: .08 }), K(B.tail, [.2, .1, -.5], [.4, .1, -.74], .085, .035, 0xc77ad8, { j: .05 })])],
    paint: [[[0, .72, .3], [.19, .36, .2], 0xe0a0dc], [[.2, 1.88, .05], [.075, .07, .3], 0x6d2a90], [[-.16, 1.98, 0], [.09, .08, .25], 0x6d2a90], [[-.3, 1.72, .1], [.06, .08, .3], 0x6d2a90], [[.05, 1.7, -.5], [.12, .12, .2], 0x6d2a90]] },
  sloth: { name: 'Sloth', squad: 'Speedy Steve', hidden: 1, color: 0xb8a888, eye: { x: .15, y: 1.45, z: .345, r: .072, iris: 0x1a1208 }, mouth: [0, 1.2, .385, .1], rough: .8, sss: 0x665533, fur: 1, height: 2.05,
    prims: [...body(0x94856a, { hand: 0x6a5c46, foot: 0x6a5c46, belly: 1.1, ar: 1.12 }), E(B.head, [0, 1.42, .02], [.4, .37, .36], 0xa09074, { j: .1 }), E(B.head, [0, 1.38, .19], [.31, .27, .2], 0xe8dcc0, { j: .08 }), E(B.head, [0, 1.36, .41], [.078, .052, .05], 0x2a2220, { j: .015, f: 0, g: 1 }), ...mir([-.05, 0, .05].map(o => K(B.foreL, [.65 + o, .43, .16], [.68 + o, .27, .25], .028, .01, 0xf0e4c4, { j: .01, f: 0, g: .6 })))],
    paint: [[[.17, 1.44, .36], [.13, .085, .14], 0x5a4630], [[-.17, 1.44, .36], [.13, .085, .14], 0x5a4630], [[0, .68, .36], [.22, .32, .22], 0xc8b898]] },
  // What happens when you leave dough with a sloth
  dough: { name: 'Dough', squad: 'The Dough Lord', hidden: 1, color: 0xf0dcae, eye: { x: .17, y: 1.44, z: .345, r: .095, iris: 0x8a3a10 }, mouth: [0, 1.16, .44, .17], rough: .48, sss: 0xffb060, fur: 0, bump: 0, height: 2.05,
    prims: [E(B.hips, [0, .42, 0], [.56, .4, .5], 0xe9cf98, { j: .2 }), E(B.chest, [0, .82, .02], [.47, .34, .4], 0xefd8a6, { j: .2 }), E(B.head, [0, 1.36, .02], [.45, .4, .4], 0xf3e0b4, { j: .16 }), ...mir([E(B.head, [.3, 1.16, .16], [.17, .16, .17], 0xefd8a6, { j: .14 }), K(B.armL, [.34, .92, 0], [.56, .74, .06], .17, .15, 0xefd8a6, { j: .12 }), K(B.foreL, [.56, .74, .06], [.66, .5, .14], .15, .13, 0xe9cf98, { j: .1 }), E(B.foreL, [.67, .46, .18], [.15, .14, .15], 0xf3e0b4), E(B.legL, [.27, .13, .1], [.25, .14, .3], 0xe4c78c, { j: .14 }), E(B.hips, [.46, .16, -.16], [.2, .13, .22], 0xe4c78c, { j: .14 }), K(B.legL, [.2, .42, 0], [.25, .15, .04], .2, .19, 0xe9cf98, { j: .14 })]), E(B.tail, [0, .3, -.44], [.22, .18, .2], 0xe4c78c, { j: .14 }), E(B.head, [.13, 1.7, -.14], [.17, .13, .16], 0xf7e8c4, { j: .1 })],
    paint: [[[.3, 1.6, .2], [.09, .07, .12], 0xd8a860], [[-.26, 1.24, .34], [.06, .05, .08], 0xd8a860], [[.2, .72, .38], [.1, .08, .1], 0xd8a860], [[-.28, .5, .42], [.11, .08, .12], 0xd8a860], [[-.36, .92, .12], [.08, .08, .14], 0xd8a860]] },
};
// The Baron: an octopus with all the colour politely removed
const BEIGE = { 0x8d3fb0: 0xc9b894, 0x9444b8: 0xd0c09c, 0x9c49c2: 0xd8c9a6, 0xa854cc: 0xdfd2b2, 0xc77ad8: 0xe9dfc6, 0xe0a0dc: 0xeee6d2, 0x6d2a90: 0xb9a680 }, beige = c => BEIGE[c] ?? c;
SPECIES.baron = { ...SPECIES.octopus, name: 'Baron', squad: 'Baron von Bland', hidden: 1, sss: 0x806040, eye: { ...SPECIES.octopus.eye, iris: 0x9a8f7a }, prims: SPECIES.octopus.prims.map(p => ({ ...p, c: beige(p.c) })), paint: SPECIES.octopus.paint.map(([p, r, c]) => [p, r, beige(c)]) };
export const SPECIES_IDS = Object.keys(SPECIES).filter(k => !SPECIES[k].hidden);

const cache = {};
// How many shells of fur to draw
let FUR = 13, VOX = .036; export const setDetail = v => { VOX = v; }; // before the first sculpt
const shells = g => { const a = g.attributes.shell; for (let i = 0; i < a.count; i++) a.array[i] = Math.min(1, (i + 1) / FUR); a.needsUpdate = true; g.instanceCount = FUR; };
export function setFur(n) { if (n === FUR) return; FUR = n; for (const k in cache) if (cache[k].fur) shells(cache[k].fur); }
export function sculpt(id, vox = VOX) {
  if (cache[id]) return cache[id];
  const S = SPECIES[id], tmp = new THREE.Color(), col = h => { tmp.set(h); return [tmp.r, tmp.g, tmp.b]; };
  const P = S.prims.map(p => { const o = { ...p, col: col(p.c) }; if (p.rot) o.m = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).transpose()).elements; if (p.t) { o.ab = [p.q[0] - p.p[0], p.q[1] - p.p[1], p.q[2] - p.p[2]]; o.l2 = o.ab[0] ** 2 + o.ab[1] ** 2 + o.ab[2] ** 2; } return o; });
  const one = (p, x, y, z) => {
    x -= p.p[0]; y -= p.p[1]; z -= p.p[2];
    if (p.t) { const a = p.ab, h = Math.max(0, Math.min(1, (x * a[0] + y * a[1] + z * a[2]) / p.l2)); return Math.hypot(x - a[0] * h, y - a[1] * h, z - a[2] * h) - (p.r1 + (p.r2 - p.r1) * h); }
    if (p.m) { const m = p.m, X = m[0] * x + m[3] * y + m[6] * z, Y = m[1] * x + m[4] * y + m[7] * z; z = m[2] * x + m[5] * y + m[8] * z; x = X; y = Y; }
    const r = p.r, k0 = Math.hypot(x / r[0], y / r[1], z / r[2]), k1 = Math.hypot(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2])); return k1 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
  };
  const sdf = (x, y, z) => { let d = 9; for (const p of P) { const e = one(p, x, y, z), k = p.j, h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; } return d; };
  const x0 = -.86, y0 = -.06, z0 = -1.5, nx = Math.ceil(1.72 / vox), ny = Math.ceil(2.2 / vox), nz = Math.ceil(2.72 / vox), G = new Float32Array(nx * ny * nz), ST = 4;
  for (let k = 0; k < nz; k += ST) for (let j = 0; j < ny; j += ST) for (let i = 0; i < nx; i += ST) {
    const c = ST * vox / 2, d = sdf(x0 + i * vox + c, y0 + j * vox + c, z0 + k * vox + c), far = Math.abs(d) > ST * vox * 1.35;
    for (let c2 = k; c2 < Math.min(nz, k + ST); c2++) for (let b = j; b < Math.min(ny, j + ST); b++) for (let a = i; a < Math.min(nx, i + ST); a++) G[a + nx * (b + ny * c2)] = far ? d : sdf(x0 + a * vox, y0 + b * vox, z0 + c2 * vox);
  }
  const pos = [], nor = [], cl = [], ex = [], si = [], sw = [], idx = [], vi = new Int32Array(G.length).fill(-1), oa = nx, ob = nx * ny, co = [0, 1, oa, oa + 1, ob, ob + 1, oa + ob, oa + ob + 1];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + oa * j + ob * k; let m = 0; for (let q = 0; q < 8; q++) if (G[o + co[q]] < 0) m |= 1 << q; if (!m || m === 255) continue;
    let px = 0, py = 0, pz = 0, c = 0; for (let q = 0; q < 8; q++) for (let ax = 1; ax < 8; ax <<= 1) { if (q & ax) continue; const r = q | ax; if (((m >> q) & 1) === ((m >> r) & 1)) continue; const A = G[o + co[q]], t = A / (A - G[o + co[r]]); px += (q & 1) + (ax === 1 ? t : 0); py += ((q >> 1) & 1) + (ax === 2 ? t : 0); pz += ((q >> 2) & 1) + (ax === 4 ? t : 0); c++; }
    let x = x0 + (i + px / c) * vox, y = y0 + (j + py / c) * vox, z = z0 + (k + pz / c) * vox; const e = .012;
    let gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    const d0 = sdf(x, y, z); x -= gx * d0; y -= gy * d0; z -= gz * d0;
    vi[o] = pos.length / 3; pos.push(x, y, z); nor.push(gx, gy, gz);
    let W = 0, R = 0, Gc = 0, Bc = 0, F = 0, GL = 0, near = 9, nc = 0; const bw = new Float32Array(14);
    for (const p of P) { const d = one(p, x, y, z), w = Math.exp(-Math.max(0, d) * 55), w2 = Math.exp(-Math.max(0, d) * 30); W += w; R += w * p.col[0]; Gc += w * p.col[1]; Bc += w * p.col[2]; F += w * p.f; GL += w * (p.g || 0); bw[p.b] += w2; if (d < near) { near = d; nc = p.c; } }
    R /= W; Gc /= W; Bc /= W; F /= W; GL /= W;
    const mixc = (h, t) => { const q = col(h); R += (q[0] - R) * t; Gc += (q[1] - Gc) * t; Bc += (q[2] - Bc) * t; };
    if (S.pattern && F > .5) { const h = S.pattern({ x, y, z }); if (h) mixc(h, .85); }
    if (nc !== S.paintSkip) for (const [p, r, h] of S.paint || []) { const d = Math.hypot((x - p[0]) / r[0], (y - p[1]) / r[1], (z - p[2]) / r[2]); const t = 1 - THREE.MathUtils.smoothstep(d, .86, 1.1); if (t > 0) mixc(h, t); }
    cl.push(R, Gc, Bc); ex.push(F * (y > 1.36 && z > .27 && Math.abs(x) < .3 ? .35 : 1), GL);
    const ord = [...bw.keys()].sort((a, b) => bw[b] - bw[a]).slice(0, 4), s = ord.reduce((a, q) => a + bw[q], 0); for (const q of ord) { si.push(q); sw.push(bw[q] / s); }
  }
  const quad = (a, b, c, d, f) => { a = vi[a]; b = vi[b]; c = vi[c]; d = vi[d]; if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = i + oa * j + ob * k, A = G[o] < 0; if (A !== G[o + 1] < 0) quad(o - oa - ob, o - ob, o, o - oa, A); if (A !== G[o + oa] < 0) quad(o - 1 - ob, o - 1, o, o - ob, A); if (A !== G[o + ob] < 0) quad(o - 1 - oa, o - oa, o, o - 1, A); }
  const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  F('position', pos, 3); F('normal', nor, 3); F('color', cl, 3); F('ex', ex, 2); F('skinWeight', sw, 4); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setIndex(idx);
  let fur = null;
  if (S.fur) { fur = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) fur.setAttribute(k, g.attributes[k]); fur.setIndex(g.index); const n = 13; fur.instanceCount = n; fur.setAttribute('shell', new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); shells(fur); }
  return cache[id] = { geo: g, fur, joints: JOINT(S.joints), mat: skinMat(S, false), furMat: S.fur ? skinMat(S, true) : null };
}
function skinMat(S, shell) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: S.rough, clearcoat: S.clear || 0, clearcoatRoughness: .18, side: THREE.FrontSide, envMapIntensity: 1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { sss: { value: new THREE.Color(S.sss) } });
    s.vertexShader = `attribute vec2 ex;varying vec3 vO;varying vec2 vEx;${shell ? 'attribute float shell;varying float vSh;' : ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvO=position;vEx=ex;${shell ? 'vSh=shell;transformed+=normal*shell*.062*ex.x+vec3(0.,-.034,-.012)*shell*shell*ex.x;' : ''}`);
    s.fragmentShader = `varying vec3 vO;varying vec2 vEx;uniform vec3 sss,uSunDir,uSunCol;uniform float uTime;${shell ? 'varying float vSh;' : ''}\n` + GLSL + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bh=vn3(vO*9.)*.5+vn3(vO*24.)*.3+vn3(vO*60.)*.2;float bk=.012;
        ${shell ? `vec3 q=vO*92.;float cell=h31(floor(q));vec3 fq=fract(q)-.5;float len=.45+.55*cell;if(vEx.x<.08||vSh>len||length(fq)>.62*(1.-vSh/len*.8))discard;diffuseColor.rgb*=mix(.5,1.28,vSh)*(.82+.36*cell);`
        : S.bump === 2 ? `vec3 q=vO*10.;vec3 iq=floor(q);float dm=9.,d2=9.;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){vec3 g=vec3(a,b,c);vec3 o=vec3(h31(iq+g),h31(iq+g+7.),h31(iq+g+13.));float dd=length(g+o-fract(q));if(dd<dm){d2=dm;dm=dd;}else if(dd<d2)d2=dd;}float cr=smoothstep(.0,.3,d2-dm);diffuseColor.rgb*=mix(.55,1.12,cr)*(.85+.3*bh);bh=cr*.7+bh*.15;bk=.011;`
        : S.bump === 1 ? `float sp=smoothstep(.62,.74,vn3(vO*13.));diffuseColor.rgb*=(.84+.32*bh)*(1.+.18*sp);bh+=sp*.6;bk=.012;` : `diffuseColor.rgb*=${S.fur ? '.55*(.8+.4*bh)' : '(.86+.28*bh)'};bk=${S.fur ? '.004' : '.007'};`}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(roughness+(bh-.5)*.2,.18,vEx.y),.05,1.);')
      .replace('#include <normal_fragment_maps>', shell ? '' : `{vec3 q=dFdx(vViewPosition),w=dFdy(vViewPosition);float fd=1.-smoothstep(.006,.03,length(fwidth(vO)));float hx=dFdx(bh)*fd,hy=dFdy(bh)*fd;vec3 r1=cross(w,normal),r2=cross(normal,q);float dt=dot(q,r1);vec3 gr=sign(dt)*(hx*r1+hy*r2);normal=normalize(abs(dt)*normal-gr*bk);}`)
      .replace('#include <aomap_fragment>', `{vec3 V=normalize(vViewPosition);float rim=pow(1.-max(dot(normal,V),0.),3.2);vec3 L=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);float wrap=max(0.,(dot(normal,L)+.45)/1.45)-max(0.,dot(normal,L));
        reflectedLight.directDiffuse+=diffuseColor.rgb*sss*uSunCol*wrap*.11;reflectedLight.indirectDiffuse+=(diffuseColor.rgb*.75+.06)*rim*(.35+uSunCol*.17)*(.35+.65*max(normal.y,0.));${shell ? 'reflectedLight.indirectDiffuse*=.4+.6*vSh;reflectedLight.directDiffuse*=.55+.45*vSh;' : ''}}`);
  };
  m.customProgramCacheKey = () => ['skin', S.bump, S.fur, shell].join(); return m;
}
const ghosts = {}; export const ghostMat = S => { if (ghosts[S.name]) return ghosts[S.name]; const m = skinMat({ ...S, fur: 0 }, false); m.transparent = true; m.opacity = .5; m.color.set(0x9fd8ff); m.emissive.set(0x2a6a9a); m.emissiveIntensity = .55; return ghosts[S.name] = m; };
let eyeMats = {};
export function eyeMaterial(S) {
  const id = S.name; if (eyeMats[id]) return eyeMats[id];
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#f6f2ea'; x.fillRect(0, 0, 512, 256);
  const ir = '#' + new THREE.Color(S.eye.iris).getHexString(), cx = 128, cy = 128, R = S.eye.slit ? 62 : 47; // u=.25 faces +Z on a three.js sphere
  const g = x.createRadialGradient(cx, cy, 4, cx, cy, R); g.addColorStop(0, ir); g.addColorStop(.7, ir); g.addColorStop(1, '#0b0806'); x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, R, R, 0, 0, 7); x.fill();
  x.globalAlpha = .3; x.strokeStyle = '#fff'; for (let i = 0; i < 44; i++) { const a = i * .143; x.beginPath(); x.moveTo(cx + Math.cos(a) * R * .4, cy + Math.sin(a) * R * .4); x.lineTo(cx + Math.cos(a) * R * .85, cy + Math.sin(a) * R * .85); x.stroke(); } x.globalAlpha = 1;
  x.fillStyle = '#050405'; x.beginPath(); S.eye.slit === 1 ? x.ellipse(cx, cy, R * .34, R * .82, 0, 0, 7) : S.eye.slit === 2 ? x.ellipse(cx, cy, R * .7, R * .38, 0, 0, 7) : x.ellipse(cx, cy, R * .62, R * .62, 0, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + R * .32, cy - R * .36, R * .19, 0, 7); x.fill(); x.beginPath(); x.arc(cx - R * .3, cy + R * .3, R * .08, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return eyeMats[id] = new THREE.MeshPhysicalMaterial({ map: t, roughness: .12, clearcoat: 1, clearcoatRoughness: .03 });
}
// Headgear, in team colour. Returns vertex-coloured geometry in head space (bind pose).
export function hatGeo(id, team, swap) {
  if (HATS[swap]) { const [y, z, r] = FIT[id] || FIT.raccoon, m = M(0, y, z, 0, 0, 0, r); return bake(HATS[swap].make(new THREE.Color(team))).applyMatrix4(m); }
  const t = new THREE.Color(team), dk = t.clone().multiplyScalar(.5), S = [], steel = new THREE.Color(0x8d949c), lea = new THREE.Color(0x6b4426), gold = new THREE.Color(0xe8b53a), dome = (r, y, sy, c, z = 0) => [new THREE.SphereGeometry(r, 32, 16, 0, 6.2832, 0, 1.62), c, M(0, y, z, 0, 0, 0, 1, sy, 1)];
  if (id === 'pig') S.push(dome(.45, 1.55, .8, t), [tor(.452, .035, 8, 40), dk, M(0, 1.545, 0, Math.PI / 2)], [tor(.445, .022, 6, 30, Math.PI), lea, M(0, 1.52, .02, Math.PI, Math.PI / 2, 0, 1, .95, 1)], [box(.13, .13, .03), gold, M(0, 1.74, .39, -.45, 0, Math.PI / 4)]);
  if (id === 'frog') for (const k of [-1, 1]) S.push([tor(.17, .042, 10, 26), t, M(k * .27, 1.93, -.02, -1.1, k * .2, 0)], [cyl(.155, .155, .05, 22), 0x9fe8ff, M(k * .27, 1.93, -.02, -1.1 + Math.PI / 2, 0, 0)], [box(.2, .05, .04), dk, M(0, 1.92, -.03)], [tor(.44, .03, 6, 30, Math.PI), lea, M(0, 1.62, -.03, Math.PI / 2 + .55, 0, 0, 1, 1, 1)]);
  if (id === 'raccoon') S.push(dome(.4, 1.6, .72, t, -.03), [tor(.4, .06, 10, 36), dk, M(0, 1.61, -.03, Math.PI / 2)], [sph(.09), 0xffffff, M(0, 1.93, -.03)]);
  if (id === 'kitten') { S.push(dome(.36, 1.68, .72, steel), [tor(.36, .04, 8, 36), t, M(0, 1.68, 0, Math.PI / 2)], [box(.06, .03, .7), t, M(0, 1.94, 0)]); for (const k of [-1, 1]) S.push([tube([V3(k * .34, 1.76, .12), V3(k * .55, 1.82, .14), V3(k * .62, 2.05, .16)], .075, .012, 10, 9), v => new THREE.Color(0xf4e8cc).lerp(new THREE.Color(0x8a6a3a), Math.max(0, (v.y - 1.95) * 5))]); }
  if (id === 'croc') S.push([lathe([[0, 2.02], [.2, 2.03], [.29, 1.95], [.33, 1.72], [.34, 1.7], [.62, 1.69], [.64, 1.715], [.6, 1.72], [.35, 1.735]], 40), v => Math.hypot(v.x, v.z) < .5 && v.y < 1.8 ? t : new THREE.Color(0xa9814e), M(0, .03, -.06, -.12)], [cyl(.012, .012, .42, 5), 0xffffff, M(.32, 1.98, -.1, -.3, 0, -.4)], [sph(.06, 8, 8), t, M(.4, 2.16, -.16, 0, 0, -.4, .7, 2.4, .4)]);
  if (id === 'penguin') S.push([cyl(.44, .34, .2, 34), t, M(0, 1.86, -.02)], [cyl(.35, .35, .09, 34), dk, M(0, 1.74, -.02)], [new THREE.CylinderGeometry(.42, .44, .03, 24, 1, false, -1, 2), 0x15161a, M(0, 1.7, .1, .22)], [box(.1, .1, .03), gold, M(0, 1.84, .37, -.2, 0, Math.PI / 4)], [tor(.35, .014, 6, 30), gold, M(0, 1.77, -.02, Math.PI / 2)]);
  if (id === 'goose') S.push(dome(.235, 1.8, 1.05, t, .07), [tor(.245, .03, 10, 36), dk, M(0, 1.83, .07, Math.PI / 2)], [cyl(.35, .35, .025, 40), t, M(0, 1.8, .07, -.06)], [tor(.35, .022, 8, 40), dk, M(0, 1.8, .07, Math.PI / 2 - .06)]); // a bowler, like every criminal mastermind
  if (id === 'goat') S.push(dome(.385, 1.6, .74, t, -.06), [tor(.388, .035, 8, 40), dk, M(0, 1.6, -.06, Math.PI / 2)], [box(.09, .3, .03), 0xfff4dc, M(0, 1.79, .2, -.85)], [box(.09, .3, .03), 0xfff4dc, M(0, 1.79, -.32, .85)]);
  if (id === 'hamster') S.push([tor(.44, .055, 10, 44), t, M(0, 1.63, .01, Math.PI / 2 - .16, 0, 0, 1, .92, 1.4)], [box(.12, .1, .02), 0xfff4dc, M(0, 1.7, .425, -.2)], [cyl(.1, .075, .17, 18), 0xfffaf0, M(.1, 1.88, .02, 0, 0, -.12)], [tor(.05, .014, 6, 14), 0xfffaf0, M(.21, 1.87, .02, 0, 0, 0)], [cyl(.088, .088, .02, 18), 0x4a2410, M(.11, 1.963, .02, 0, 0, -.12)], [cyl(.103, .09, .06, 18), t, M(.1, 1.88, .02, 0, 0, -.12)]); // sweatband, plus an emergency coffee
  if (id === 'octopus') S.push([cyl(.17, .235, .27, 30), t, M(.03, 2.17, -.12, -.12, 0, -.1)], [cyl(.04, .04, .03, 8), 0x1a1410, M(.045, 2.31, -.135)], [tube([V3(.045, 2.32, -.13), V3(.2, 2.33, -.08), V3(.25, 2.12, -.05)], .012, .012, 8, 6), 0x1a1410], [cyl(.03, .045, .12, 8), 0x1a1410, M(.25, 2.06, -.05)]); // the fez of a man with excellent prices
  if (id === 'sloth') S.push(dome(.36, 1.62, .62, t, -.02), [new THREE.CylinderGeometry(.36, .4, .03, 24, 1, false, -1, 2), dk, M(0, 1.66, .16, .15)], [box(.2, .1, .02), 0xfff4dc, M(0, 1.74, .325, -.35)]);
  if (id === 'dough') return hatGeo(id, team, 'chef'); if (id === 'baron') return hatGeo(id, team, 'salt');
  return bake(S);
}
// Campaign hats. Built one unit wide and sat on whatever kind of head turns up.
const FIT = { pig: [1.78, 0, .4], frog: [1.64, -.02, .34], raccoon: [1.73, -.03, .36], kitten: [1.77, 0, .33], croc: [1.7, -.04, .32], penguin: [1.75, -.02, .35], goose: [1.83, .07, .23], goat: [1.76, -.06, .3], hamster: [1.75, 0, .37], octopus: [2.0, -.12, .31], dough: [1.7, -.04, .37], baron: [2.0, -.12, .31] };
const PI = Math.PI;
export const HATS = {
  cone: { name: 'Traffic Cone', stars: 3, make: () => [[box(2.3, .16, 2.3), 0xff6a1a, M(0, .02, 0)], [cyl(.2, .95, 2.1, 30, 24), v => new THREE.Color((v.y > .55 && v.y < 1.02) || (v.y > 1.4 && v.y < 1.75) ? 0xffffff : 0xff6a1a), M(0, 1.1, 0)]] },
  party: { name: 'Party Hat', stars: 6, make: t => [[cyl(.02, .9, 2, 30, 12), v => { const a = Math.sin(Math.atan2(v.z, v.x) * 2 + v.y * 8); return a > .3 ? new THREE.Color(0xffe14a) : t; }, M(0, .95, 0)], [sph(.26, 14, 10), 0xffffff, M(0, 2, 0)], [tor(.92, .08, 8, 30), 0xffffff, M(0, .02, 0, PI / 2)]] },
  chef: { name: "Chef's Hat", stars: 9, make: () => [[cyl(.98, .95, .95, 34), 0xfafaf4, M(0, .42, 0)], ...[0, 1, 2, 3, 4, 5].map(i => [sph(.62, 18, 14), 0xffffff, M(Math.cos(i * 1.047) * .68, 1.2, Math.sin(i * 1.047) * .68)]), [sph(.85, 20, 14), 0xffffff, M(0, 1.42, 0)]] },
  loo: { name: 'Toilet Roll', stars: 12, make: () => [[cyl(.95, .95, 1.45, 36), v => new THREE.Color(0xffffff).multiplyScalar(.93 + .07 * Math.sin(v.y * 30)), M(0, .74, 0)], [cyl(.36, .36, 1.47, 20), 0xb08a58, M(0, .74, 0)], [cyl(.3, .3, 1.49, 20), 0x2a1c10, M(0, .74, 0)], [box(.9, 1.7, .04), 0xffffff, M(.5, .1, .86, .08, .5, 0)]] },
  prop: { name: 'Propeller Beanie', stars: 16, make: () => [[new THREE.SphereGeometry(1.06, 36, 16, 0, 6.2832, 0, 1.6), v => new THREE.Color([0xff4a4a, 0xffd23a, 0x3a8cff, 0x4ad06a][Math.floor((Math.atan2(v.z, v.x) / 6.2832 + .5) * 7.99) % 4]), M(0, -.05, 0, 0, 0, 0, 1, .8, 1)], [cyl(.05, .05, .5, 8), 0x8d949c, M(0, 1, 0)], [box(1.7, .05, .3), 0xff4a4a, M(0, 1.24, 0, .3, .5, 0)], [sph(.12), 0xffd23a, M(0, 1.28, 0)], [new THREE.CylinderGeometry(1.05, 1.15, .07, 24, 1, false, -1, 2), 0x3a8cff, M(0, 0, .45, .15)]] },
  pine: { name: 'Pineapple', stars: 20, make: () => [[sph(1, 30, 22), v => new THREE.Color(0xe89a1a).multiplyScalar(.7 + .45 * Math.abs(Math.sin(v.y * 7 + Math.atan2(v.z, v.x) * 5) * Math.sin(v.y * 7 - Math.atan2(v.z, v.x) * 5))), M(0, .95, 0, 0, 0, 0, .95, 1.2, .95)], ...Array.from({ length: 13 }, (_, i) => [new THREE.ConeGeometry(.16, 1.2, 5), i % 2 ? 0x3f8a2c : 0x67b03c, M(Math.cos(i * 2.4) * .06 * (i % 5), 2.45, Math.sin(i * 2.4) * .06 * (i % 5), Math.sin(i * 2.4) * .09 * (i % 5 + 1), 0, -Math.cos(i * 2.4) * .09 * (i % 5 + 1))])] },
  crown: { name: 'Slightly Stolen Crown', stars: 25, make: () => [[cyl(1.02, .95, .6, 36, 1), 0xf0b428, M(0, .3, 0)], ...Array.from({ length: 8 }, (_, i) => [new THREE.ConeGeometry(.3, .75, 4), 0xffc83a, M(Math.cos(i * .785) * .92, .85, Math.sin(i * .785) * .92, 0, -i * .785, 0, 1, 1, 1)]), ...Array.from({ length: 8 }, (_, i) => [sph(.13, 12, 8), [0xff3a5a, 0x3a9cff, 0x4ae07a][i % 3], M(Math.cos(i * .785) * 1, .32, Math.sin(i * .785) * 1)]), [sph(.85, 20, 12), 0x8a1a3a, M(0, .3, 0, 0, 0, 0, 1, .7, 1)]] },
  biscuit: { name: 'The Great Biscuit', stars: 30, make: () => [[cyl(1.35, 1.35, .34, 40), 0xe0a458, M(0, 1.05, 0, 1.25)], [tor(1.32, .13, 8, 44), 0xc98a40, M(0, 1.05, 0, 1.25 + PI / 2)], ...Array.from({ length: 11 }, (_, i) => [sph(.15, 10, 8), 0x3a1c0c, M(0, 1.05, 0, 1.25).multiply(M(Math.cos(i * 2.4) * .33 * Math.sqrt(i + .3), .17, Math.sin(i * 2.4) * .33 * Math.sqrt(i + .3)))]), [cyl(.06, .3, .4, 10), 0xffd23a, M(0, -.02, 0)]] },
  salt: { name: 'Salt Shaker', stars: 34, make: () => [[cyl(.72, .98, 1.7, 8, 6), v => new THREE.Color(v.y < .1 ? 0xffffff : 0xcfe2ec), M(0, .82, 0)], [cyl(.8, .8, .22, 8), 0x8d949c, M(0, 1.68, 0)], [new THREE.SphereGeometry(.78, 26, 12, 0, 6.2832, 0, 1.57), 0xa8b0b8, M(0, 1.76, 0, 0, 0, 0, 1, .7, 1)], ...[0, 1, 2, 3, 4, 5].map(i => [sph(.08, 8, 6), 0x1a1c20, M(i ? Math.cos(i * 1.257) * .36 : 0, i ? 2.21 : 2.3, i ? Math.sin(i * 1.257) * .36 : 0)])] },
  spell: { name: 'Misspelled Hat', stars: 40, make: t => [[cyl(1.55, 1.6, .1, 40), t.clone().multiplyScalar(.6), M(0, .05, 0)], [cyl(.45, 1, 1.4, 32, 10), t.clone().multiplyScalar(.6), M(0, .75, 0)], [cyl(.03, .45, 1.2, 24, 8), t.clone().multiplyScalar(.6), M(.22, 1.93, -.05, 0, 0, -.42)], [cyl(1.02, 1.05, .3, 32), 0xffd23a, M(0, .26, 0)], ...Array.from({ length: 7 }, (_, i) => [new THREE.OctahedronGeometry(.13), 0xffe88a, M(Math.cos(i * 2.2) * (.92 - i * .06), .6 + i * .13, Math.sin(i * 2.2) * (.92 - i * .06))])] },
  colander: { name: 'Space Colander', stars: 47, make: () => [[new THREE.SphereGeometry(1.08, 36, 18, 0, 6.2832, 0, 1.6), v => new THREE.Color(Math.sin(Math.atan2(v.z, v.x) * 14) * Math.sin(v.y * 19) > .45 ? 0x22262c : 0xb4bcc6), M(0, -.02, 0, 0, 0, 0, 1, .95, 1)], [tor(1.09, .09, 8, 36), 0x8d949c, M(0, 0, 0, PI / 2)], ...[-1, 1].map(s => [tor(.28, .07, 8, 18), 0x8d949c, M(s * 1.25, .02, 0, PI / 2)]), [cyl(.04, .04, .9, 8), 0x8d949c, M(0, 1.4, 0)], [sph(.17, 14, 10), 0x4af0ff, M(0, 1.9, 0)]] },
  loaf: { name: 'Loaf of Destiny', stars: 54, make: () => [[new THREE.CapsuleGeometry(.78, 1.5, 10, 28), v => new THREE.Color(0xd08a38).lerp(new THREE.Color(0xf6dca4), Math.max(0, Math.sin(v.y * 6.5) - .72) * 3 * (v.x > 0 ? 1 : 0)), M(0, .55, 0, 0, 0, PI / 2, 1, 1, 1)], [cyl(1.0, 1.0, .16, 34), 0xffc83a, M(0, .02, 0)], ...Array.from({ length: 8 }, (_, i) => [sph(.1, 10, 8), 0xff3a5a, M(Math.cos(i * .785) * 1, .03, Math.sin(i * .785) * 1)])] },
};
export const scarfGeo = team => bake([[tor(.255, .07, 10, 28), new THREE.Color(team), M(0, 1.09, .015, Math.PI / 2 + .1, 0, 0, 1, 1, .8)], [box(.13, .32, .04), new THREE.Color(team).multiplyScalar(.8), M(.12, .93, -.28, .35, 0, .25)], [tor(.355, .035, 6, 34), new THREE.Color(0x5a3a20), M(0, .76, 0, 1.05, .55, 0, 1, 1, 1)], ...[0, 1, 2, 3].map(i => [box(.09, .1, .07), new THREE.Color(0x7a5230), M(-.17 + i * .11, .93 - i * .1, .3 + (i === 1 || i === 2 ? .05 : 0), 0, 0, .7)])]);
export { PARENT };
