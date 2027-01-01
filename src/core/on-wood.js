// Flowers and fruit on older wood. Leaves, flowers and fruit ride the end shoots (weber-penn's terminal stems); but spicebush
// and redbud flower straight on the bark of twigs and limbs, and pawpaws, persimmons and hollies fruit on last year's wood.
//
// { radius: [from, to], every, alive }: on wood between these radii (m), one place each `every` metres; alive: none on dead limbs. Every place is a short piece of
// its stem with the stem's own frame, thickness and sway, so whatever is placed on stems can be placed on it as it is.

import { Quaternion } from 'three/webgpu';
import { Rng } from './rng.js';

/** The places, as pieces of stems: { of: the stem, points, radii, orients, winds ... }, the same list for the same stems. */
export function woodPieces(stems, { radius: [from, to] = [0, 1], every = 0.1, alive = false } = {}) {
  const out = [];
  for (const stem of stems) {
    if (alive && stem.bare === 1) continue;
    const { points, radii, orients, winds } = stem, arc = [0];
    for (let i = 1; i < points.length; i++) arc.push(arc[i - 1] + points[i].distanceTo(points[i - 1]));
    const end = arc.at(-1), at = (s) => {
      let i = 1; while (i < arc.length - 1 && arc[i] < s) i++;
      const t = Math.min(1, Math.max(0, (s - arc[i - 1]) / Math.max(1e-9, arc[i] - arc[i - 1]))), mix = (a) => a[i - 1] + (a[i] - a[i - 1]) * t;
      return { point: points[i - 1].clone().lerp(points[i], t), radius: mix(radii), orient: orients ? orients[i - 1].clone().slerp(orients[i], t) : new Quaternion(), wind: winds ? mix(winds) : 0.8 };
    };
    // (from the parent's bark on, its foot being inside the parent; and no two stems in step. A stem with a `key` keeps its places, whichever others come and go: weber-penn.js `steady`)
    const first = radii[0] * 2 + every * (stem.key ? new Rng(stem.key).next() : ((stem.id ?? out.length) * 0.618034) % 1);
    for (let s = first, k = 0; s + every * 0.25 < end; s += every, k++) {
      const a = at(s), b = at(Math.min(end, s + every * 0.9));
      if (a.radius < from || a.radius > to) continue;
      out.push({ ...stem, ...(stem.key && { key: `${stem.key} at ${k}` }), of: stem, place: k, points: [a.point, b.point], radii: [a.radius, b.radius], orients: [a.orient, b.orient], winds: [a.wind, b.wind], length: a.point.distanceTo(b.point), children: [] });
    }
  }
  return out;
}
