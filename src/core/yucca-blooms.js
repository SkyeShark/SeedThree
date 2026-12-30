// The clusters a Joshua tree carries on the tips of some of its heads: dense cones of waxy flowers in spring, bunches of
// green pods in early summer, the empty stalk for a year or two after. Which head carries which; blooms.js draws them.

import { Vector3, Quaternion, Matrix4 } from 'three/webgpu';
import { growStalk } from './flower-stalk.js';
import { Rng } from './rng.js';

/** What the species' "Blooms" control offers, and which clusters each choice draws from: [name, share]. */
export const BLOOMS = { None: 'none', 'Bare stalks': 'stalks', Flowers: 'flowers', 'Flowers and fruit': 'fruit' };
const MIX = {
  stalks: [['dry_a', 0.5], ['dry_b', 0.5]],
  flowers: [['flowers_a', 0.46], ['flowers_b', 0.44], ['dry_a', 0.1]],
  fruit: [['flowers_a', 0.24], ['flowers_b', 0.2], ['fruit_a', 0.2], ['fruit_b', 0.18], ['both_a', 0.12], ['dry_b', 0.06]],
};

const grown = new Map(); // stalks that have been grown, by everything they grow from: a dial that leaves them alone finds them again
function stalkOf(k, seed, spec) {
  const key = JSON.stringify([k, seed, spec.map]);
  if (!grown.has(key)) { if (grown.size > 90) grown.delete(grown.keys().next().value); grown.set(key, growStalk(k, seed, spec)); }
  return grown.get(key);
}

/**
 * The flower stalks of a yucca that grows its own (species.bloomStalks): which heads bear one, and each one's shape, from the plant's
 * seed and its dials (species.foliage):
 *   bloomShare   how many heads are in bloom          bloomStage   how far the season has gone: 0 bud, 0.45 full flower, 1 fruit
 *   stalkHeight  m    stalkThick  x                   bloomCount   x: flowers on a stalk      fruitSet  the share that sets fruit
 *   bloomOnce    an agave: only the old rosette, and one mast in its life, `oldStalks` then the share of plants whose mast is dry
 *   oldStalks    dry ones of other years on a head    husks        how much of their pods is left       bloomVary  how unlike they are
 */
export function planStalks(terminals, stems, cfg, rng, spec) {
  const plan = new Map(), Y = new Vector3(0, 1, 0), dir = new Vector3(), out = new Vector3(), foot = new Vector3(), top = new Vector3(), q = new Quaternion(), one = new Vector3(1, 1, 1), vary = cfg.bloomVary ?? 0.25, reach = cfg.leafLen ?? 0.5, head = cfg.headLength ?? 0.27, base = spec.stalk ?? {}, tall = cfg.stalkHeight ?? base.height ?? 1.7;
  // one stalk's own numbers about the species': a rich or a poor one, slender or stout, early or late
  const own = (rich, size, rng) => { const v = (a) => 1 + rng.vary(0, vary * a), h = tall * size * v(0.7); return { ...base, height: h, bare: Math.min(0.8, (base.bare ?? 0.4) * v(0.5)), thick: (base.thick ?? 0.017) * (cfg.stalkThick ?? 1) * v(0.5), thin: (base.thin ?? 0.004) * (cfg.stalkThick ?? 1), bow: (base.bow ?? 0.05) * v(3),
    branches: Math.max(3, Math.round((base.branches ?? 30) * Math.sqrt(rich) * v(0.6))), each: Math.max(0.6, (base.each ?? 4) * Math.sqrt(rich) * v(0.4)), reach: (base.reach ?? [0.06, 0.13, 0.3, 0.02]).map((r, i) => (i === 2 ? r * v(0.6) : r * v(0.5))), rise: (base.rise ?? 62) * v(0.25), gape: (base.gape ?? 0.75) * v(0.4) }; };
  for (const stem of terminals) {
    const P = stem.points, tip = P[P.length - 1], r = stem.radii[stem.radii.length - 1], wind = stem.winds?.[stem.winds.length - 1] ?? 0.5, seed = rng.next(), wanted = rng.next(), spin = rng.range(0, Math.PI * 2), rnd = rng.next(), late = rng.vary(0, 0.35 * vary), k = own(cfg.bloomCount ?? 1, 1, rng);
    const past = new Rng(`past:${seed}`), over = cfg.bloomOnce && past.next() < (cfg.oldStalks ?? 0), many = cfg.bloomOnce ? +over : Math.floor((cfg.oldStalks ?? 0) * past.range(0.3, 1.7) + past.next()), first = past.range(0, Math.PI * 2); // (numbers of their own: a dial for one leaves the other as it is)
    if (cfg.bloomOnce && stem !== terminals[0]) continue;
    dir.subVectors(tip, P[P.length - 2]).normalize();
    if (!over && cfg.bloomShare > 0 && wanted <= cfg.bloomShare * (0.75 + 0.5 * Math.max(0, dir.y)) + (cfg.bloomShare >= 1 ? 1 : 0)) {
      const piece = stalkOf({ ...k, stage: Math.max(0, Math.min(1, (cfg.bloomStage ?? 0.45) + late)), fruitSet: cfg.fruitSet ?? 0.25 }, seed, spec), up = dir.clone().lerp(Y, 0.35).normalize(); // it grows up out of a leaning head
      foot.copy(tip).addScaledVector(dir, r * 0.38); top.copy(foot).addScaledVector(up, piece.height * 0.7);
      const near = piece.radius + 0.05, blocked = terminals.some((o) => o !== stem && o.points[o.points.length - 1].distanceTo(top) < near) || stems.some((o) => o !== stem && o.points.some((p, i) => p.distanceTo(top) < near + o.radii[i]));
      if (!blocked) { q.setFromUnitVectors(Y, up).multiply(new Quaternion().setFromAxisAngle(Y, spin)); plan.set(stem, { name: 'stalk', piece, matrix: new Matrix4().compose(foot, q, one), wind, centre: tip.clone(), clear: Math.min(58, 6 + Math.atan2(k.bare < 0.25 ? piece.radius * 0.9 : piece.foot, reach * 0.42) * 180 / Math.PI), rnd }); }
    }
    for (let n = 0; n < many; n++) {
      const az = first + n * 2.39996, lean = past.range(0.1, 0.42) * (cfg.bloomOnce ? 0.35 : 1), back = cfg.bloomOnce ? 0 : head * past.range(0.25, 1.05), broken = past.next(), kOld = own(cfg.bloomOnce ? cfg.bloomCount ?? 1 : 0.35, past.range(0.72, 1.05), past), oldSeed = past.next(), turn = past.range(0, Math.PI * 2), shade = past.next();
      const piece = stalkOf({ ...kOld, old: true, husks: (cfg.husks ?? 0.3) * (broken < 0.45 ? 0.25 : 1), stubs: broken < 0.45 && !cfg.bloomOnce ? 0.55 : 0, bracts: cfg.bloomOnce ? base.bracts ?? 6 : 2 }, oldSeed, spec);
      dir.subVectors(tip, P[P.length - 2]).normalize(); out.set(Math.cos(az), 0, Math.sin(az)); foot.copy(tip).addScaledVector(dir, -back).addScaledVector(out, cfg.bloomOnce ? 0 : r * 0.8);
      dir.lerp(Y, 0.6).addScaledVector(out, lean).normalize(); q.setFromUnitVectors(Y, dir).multiply(new Quaternion().setFromAxisAngle(Y, turn));
      plan.set(cfg.bloomOnce ? stem : { old: stem, n }, { name: 'dry stalk', piece, matrix: new Matrix4().compose(foot, q, one), wind, centre: tip.clone(), clear: 0, rnd: shade });
    }
  }
  return plan;
}

/**
 * Which heads carry a cluster, and which. A head that points up and stands clear is likelier to; a cluster never
 * reaches into another branch or its neighbour's head.
 * @returns {Map} stem -> { name, matrix, wind, centre, clear, rnd }  clear: degrees the head's leaves lean away from it
 */
export function planBlooms(terminals, stems, cfg, rng, blooms) {
  if (blooms.grown) return planStalks(terminals, stems, cfg, rng, blooms.grown);
  const plan = new Map(), choice = MIX[cfg.blooms ?? 'fruit'], share = cfg.bloomShare ?? 0.45;
  if (!choice || !(share > 0)) return plan;
  const offered = choice.filter(([name]) => blooms[name]), sum = offered.reduce((a, [, w]) => a + w, 0);
  if (!offered.length) return plan;
  const Y = new Vector3(0, 1, 0), dir = new Vector3(), top = new Vector3(), q = new Quaternion(), turn = new Quaternion(), scale = new Vector3(), reach = cfg.leafLen ?? 0.5;
  for (const stem of terminals) {
    const wanted = rng.next(), which = rng.next() * sum, spin = rng.range(0, Math.PI * 2), size = rng.range(0.88, 1.12) * (reach / 0.42), rnd = rng.next();
    const P = stem.points, tip = P[P.length - 1], r = stem.radii[stem.radii.length - 1];
    dir.subVectors(tip, P[P.length - 2]).normalize();
    if (wanted > share * (0.75 + 0.5 * Math.max(0, dir.y))) continue;
    let left = which, name = offered[offered.length - 1][0];
    for (const [n, w] of offered) { if (left < w) { name = n; break; } left -= w; }
    const b = blooms[name], foot = tip.clone().addScaledVector(dir, r * 0.38);  // on the dome that closes the shoot, which narrows to its tip (yucca-leaves.js taper)
    top.copy(foot).addScaledVector(dir, b.height * size * 0.6);
    const near = Math.max(0.25, b.radius * size + 0.12);
    if (terminals.some((o) => o !== stem && o.points[o.points.length - 1].distanceTo(top) < near + reach * 0.4)) continue;
    if (stems.some((o) => o !== stem && o.points.some((p, i) => p.distanceTo(top) < near + o.radii[i]))) continue;
    q.setFromUnitVectors(Y, dir).multiply(turn.setFromAxisAngle(Y, spin)); scale.setScalar(size);
    // the innermost leaves stand round the cluster: they lean away as far as it is wide where they would meet it
    const wide = name.startsWith('dry') ? 0.45 * b.radius : b.radius, clear = Math.min(58, 6 + Math.atan2(wide * size, reach * 0.42) * 180 / Math.PI);
    plan.set(stem, { name, matrix: new Matrix4().compose(foot, q, scale), wind: stem.winds?.[stem.winds.length - 1] ?? 0.5, centre: tip.clone(), clear, rnd });
  }
  return plan;
}
