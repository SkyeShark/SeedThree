// The midrib of a fern's frond, for the fern that stands as a fountain on a crown (fern.js) and the ones that cover the ground from a creeping root
// (fern-patch.js): it carries its own weight, bends over the more the more level it already runs, and where it meets the ground, or what lies on it, eases
// down onto it and goes on along it, never into it.

import { Vector3 } from 'three/webgpu';

export const RAD = Math.PI / 180, STEPS = 30, UP = new Vector3(0, 1, 0);
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** The ground, and what lies on it already: how high up the next frond may rest. Squares of two centimetres. */
export class Floor {
  constructor(ground) { this.ground = ground; this.cells = new Map(); }
  key(x, z) { return (Math.round(x / 0.02) + 4096) * 8192 + Math.round(z / 0.02) + 4096; }
  at(x, z) { return this.cells.get(this.key(x, z)) ?? this.ground; }
  lay(x, y, z) { if (y - this.ground < 0.05) { const k = this.key(x, z); if ((this.cells.get(k) ?? this.ground) < y) this.cells.set(k, y); } }
}

const bending = (t) => 0.25 + 2.2 * t * (1 - 0.45 * t);  // how a frond's bend is shared out along it: stiff below, most of it in the middle
const nodding = ([at, wide]) => (t) => 0.2 + (1.55 / wide) * Math.exp(-(((t - at) / wide) ** 2)) * 0.36;  // ... or most of it at one place: a blade that nods over on a stiff stalk

/**
 * One frond's midrib, step by step from its foot to its tip, bending by its own weight and coming to rest on the floor.
 * @param w      what is wanted: { top, thick: where it rises, az, lean, arch, bow, wave, roll, twist (deg; az in radians), length (m), state 0 green .. 2 dead, a, fertile, rooted: it comes out of the soil, not off a crown }
 * @param c      { nod: [where along it, over how much of it] a stiff stalk bends over, ground, stalk: the share of it that is bare, at least `least` (0.12), sway, stout: how thick against a Christmas fern's (1), tip: [from, to] its last piece as a share of it }
 */
export function layFrond(w, c, floor, rng) {
  const L = w.length, dead = w.state === 2, h = L / STEPS, wide = L / 0.56, P = [], T = [], N = [], side = [], near = [], dir = new Vector3(), p = new Vector3();
  const tone = clamp(0.7 + rng.vary(0, 0.17), 0.45, 0.95), ease = dead ? 0.05 : 0.17 * wide, phase = rng.next(), lift = rng.range(0.3, 1);
  const share = c.nod ? nodding(c.nod) : bending; let th = w.lean * RAD, psi = w.az, touch = 1;                // its angle from the upright, the way it runs, where along it first touches down
  const head = () => dir.set(Math.sin(th) * Math.cos(psi), Math.cos(th), Math.sin(th) * Math.sin(psi));
  p.set(w.top.x + Math.cos(psi) * w.thick * 0.7, w.rooted ? c.ground : Math.max(c.ground + 0.004, lerp(w.top.y, c.ground + 0.005, dead ? 0.8 : 0.75 * w.a)), w.top.z + Math.sin(psi) * w.thick * 0.7);
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS, air = 0.0035 + (dead ? 0.004 : 0.012 * lift) * Math.max(0, Math.sin(2 * Math.PI * (t * 1.7 + phase))) ** 2; head();
    const under = Math.max(floor.at(p.x, p.z), floor.at(p.x + dir.x * h, p.z + dir.z * h)) + air, high = p.y - under;
    if (i) {                                                   // it eases down on a curve no tighter than `ease`, and runs on along the floor
      const most = high > 0 ? Math.acos(Math.max(-1, 1 - high / ease)) : -Math.atan(Math.min(0.5, -high / 0.03));
      if (th - Math.PI / 2 > most) { th = Math.PI / 2 + most; head(); }
    }
    const lying = 1 - smooth(0.004, 0.03, high);
    if (i > STEPS * 0.2 && lying > 0.5 && touch === 1) touch = t;
    near.push(lying); P.push(p.clone()); T.push(dir.clone());
    N.push(new Vector3(-Math.cos(th) * Math.cos(psi), Math.sin(th), -Math.cos(th) * Math.sin(psi))); side.push(new Vector3(-Math.sin(psi), 0, Math.cos(psi)));
    p.addScaledVector(dir, h);
    const low = floor.at(p.x, p.z) + 0.0025; if (p.y < low) p.y = low;
    th = Math.min(th + (w.arch * RAD * share(t) * (0.3 + 0.7 * Math.sin(Math.min(th, Math.PI)))) / STEPS, 175 * RAD);
    psi += ((w.bow * (0.4 + 1.2 * t) + w.wave * Math.cos(9 * t + phase * 6)) * RAD) / STEPS;
  }
  for (let i = 0; i <= STEPS; i++) {                           // it turns about itself on its way; what lies on the ground lies flat
    const roll = (w.roll + w.twist * (i / STEPS) ** 1.4) * RAD * lerp(1, dead ? 0.5 : 0.2, near[i]), n = N[i], s = side[i], ca = Math.cos(roll), sa = Math.sin(roll);
    const x = n.x * ca + s.x * sa, y = n.y * ca + s.y * sa, z = n.z * ca + s.z * sa;
    s.set(s.x * ca - n.x * sa, s.y * ca - n.y * sa, s.z * ca - n.z * sa); n.set(x, y, z);
  }
  const bare = clamp(c.stalk + rng.vary(0, c.least ? 0.01 : 0.05), c.least ?? 0.12, 0.5) * L, tip = L * rng.range(...(c.tip ?? [0.058, 0.072])) * (w.fertile ? 0.5 : 1), up = clamp(P[STEPS].y / (0.7 * L), 0, 1);
  return {
    P, T, N, side, L, bare, tip, wide, touch, tone, state: w.state, fertile: w.fertile, lean: w.lean, foot: P[0], leaflets: 0, scales: [],
    // where the near rung has a ring of its stalk
    rings: [0, 0.3, 0.68, 1].map((t) => t * bare).concat([0.15, 0.31, 0.47, 0.64, 0.82, 1].map((t) => lerp(bare, L - tip * 0.75, t))),
    radius: (s) => (s < bare ? lerp(0.0027, 0.0017, s / bare) : lerp(0.0016, 0.0005, (s - bare) / (L - bare))) * Math.sqrt(wide) * (dead ? 0.8 : 1) * (c.stout ?? 1),
    // how much the wind moves it: from its foot on more and more; between its foot and where it lies down like a bridge; what lies, not at all
    sway: (s) => { const t = s / L; return touch < 1 ? 0.35 * c.sway * (t >= touch ? 0 : 4 * (t / touch) * (1 - t / touch)) * touch : c.sway * t ** 1.6 * (0.45 + 0.55 * up); },
    anchor: [w.top.x + 4 * Math.cos(w.az), 0, w.top.z + 4 * Math.sin(w.az)],
  };
}

export const spot = () => ({ p: new Vector3(), t: new Vector3(), n: new Vector3(), s: new Vector3() });
/** The midrib `s` metres from its foot: place, direction, the side its face looks to, and across. */
export function at(frond, s, out) {
  const x = clamp(s / frond.L, 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(x)), g = x - i;
  out.p.lerpVectors(frond.P[i], frond.P[i + 1], g); out.t.lerpVectors(frond.T[i], frond.T[i + 1], g).normalize(); out.n.lerpVectors(frond.N[i], frond.N[i + 1], g).normalize(); out.s.lerpVectors(frond.side[i], frond.side[i + 1], g).normalize();
  return out;
}
