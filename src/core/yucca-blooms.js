// The clusters a Joshua tree carries on the tips of some of its heads: dense cones of waxy flowers in spring, bunches of
// green pods in early summer, the empty stalk for a year or two after. Which head carries which; blooms.js draws them.

import { Vector3, Quaternion, Matrix4 } from 'three/webgpu';

/** What the species' "Blooms" control offers, and which clusters each choice draws from: [name, share]. */
export const BLOOMS = { None: 'none', 'Bare stalks': 'stalks', Flowers: 'flowers', 'Flowers and fruit': 'fruit' };
const MIX = {
  stalks: [['dry_a', 0.5], ['dry_b', 0.5]],
  flowers: [['flowers_a', 0.46], ['flowers_b', 0.44], ['dry_a', 0.1]],
  fruit: [['flowers_a', 0.24], ['flowers_b', 0.2], ['fruit_a', 0.2], ['fruit_b', 0.18], ['both_a', 0.12], ['dry_b', 0.06]],
};

/**
 * Which heads carry a cluster, and which. A head that points up and stands clear is likelier to; a cluster never
 * reaches into another branch or its neighbour's head.
 * @returns {Map} stem -> { name, matrix, wind, centre, clear, rnd }  clear: degrees the head's leaves lean away from it
 */
export function planBlooms(terminals, stems, cfg, rng, blooms) {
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
