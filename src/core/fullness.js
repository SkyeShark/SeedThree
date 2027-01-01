// How much foliage fills a crown.
//
// A crown looks full by how many layers of leaf stand one behind the other within its outline, not by how many leaves a shoot carries: leaves half as
// large need four times as many, and a tree grown twice as tall four times as many again. So a species says how full it is
// (foliage.fullness, the layers), and the number of cards follows from the crown itself: the area its shoots cover seen from the side,
// and what one card covers of it (its size, its picture's share of leaf, the way cards lean). Change the leaf's size, the picture, the height or the
// branches, and the crown stays as full as it was.
//
// It is worked out on one full-grown tree that stands for the species with these settings (a fixed seed), so that every seed, every age, every level and the baked
// twig cards agree on the number.

import { generateSkeleton } from './weber-penn.js';
import { leafLengthRef } from './leaf-cards.js';
import { selfPrune } from './self-pruning.js';
import { Rng } from './rng.js';

const LEAN = 0.5;       // what a card of any lean shows of itself, in the mean
const COVER = 0.45;     // the leaf's share of a card whose picture doesn't say (pictures[].cover)
const VIEWS = 3;        // sides it is looked at from
const cache = new Map();

/** The square metres a crown's end shoots cover seen from the side, `reach` metres around each (the mean of a few sides). */
export function crownArea(stems, reach) {
  const cell = Math.max(0.1, reach * 0.5), r = Math.ceil(reach / cell); let sum = 0;
  for (let k = 0; k < VIEWS; k++) {
    const a = (k / VIEWS) * Math.PI, c = Math.cos(a), s = Math.sin(a), filled = new Set();
    for (const { points } of stems) for (const p of [points[points.length >> 1], points[points.length - 1]]) {
      const x = Math.round((p.x * c + p.z * s) / cell), y = Math.round(p.y / cell);
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (i * i + j * j <= r * r) filled.add((x + i) * 65536 + y + j);
    }
    sum += filled.size * cell * cell;
  }
  return sum / VIEWS;
}

/** What one card of this foliage covers in the mean, square metres. */
export function cardArea(f) {
  const vary = 1 + ((f.sizeVar ?? 0.3) ** 2) / 3, pictures = f.pictures?.length ? f.pictures : [{ widthRatio: f.widthRatio ?? 0.62, cover: f.cover }];
  const shares = pictures.reduce((n, p) => n + (p.share ?? 1), 0);
  const one = pictures.reduce((n, p) => n + ((p.share ?? 1) / shares) * (p.size ?? 1) ** 2 * (p.widthRatio ?? 1) * (p.cover ?? COVER), 0);
  return f.size ** 2 * one * vary * LEAN * (f.quads ?? 2);
}

/**
 * The species' foliage with the number of cards that fills its crown (leavesPerBranch, for the length-scaled count of leaf-cards.js), where it says how
 * full that is (`fullness`); as it is where it doesn't.
 */
export function filled(species) {
  const f = species.foliage; if (!f?.fullness || (f.mode ?? 'leaves') !== 'leaves') return f;
  const key = JSON.stringify([species.name, { ...species.params, age: undefined }, f.fullness, f.size, f.sizeVar, f.quads, f.lengthScaled, f.pictures, f.mostCards]);
  const k = Math.max(0, Math.min(1, f.lengthScaled ?? 0)); let each = cache.get(key);
  if (each == null) {
    const grown = generateSkeleton(species.params, new Rng(`${species.name}:fullness`)).stems, stems = (species.params.pruned ? selfPrune(grown, species.params.pruned, new Rng(`${species.name}:fullness:pruned`)) : grown).filter((s) => s.level === s.maxLevel && s.bare !== 1);
    if (!stems.length) return f;
    const ref = leafLengthRef(stems), longest = f.pictures?.length ? Math.max(...f.pictures.map((p) => p.size ?? 1)) : 1;
    const long = (s) => (Number.isFinite(s.length) && s.length > 0 ? s.length : s.points.slice(1).reduce((n, p, i) => n + p.distanceTo(s.points[i]), 0));
    const wants = (f.fullness * crownArea(stems, f.size * longest * 0.6)) / cardArea(f), cards = Math.min(f.mostCards ?? 24000, wants);
    each = cards / stems.reduce((n, s) => n + (1 - k) + k * Math.min(1.5, long(s) / ref), 0);
    if (cache.size > 200) cache.clear();
    cache.set(key, each);
  }
  return { ...f, leavesPerBranch: k > 0 ? each : Math.max(1, Math.round(each)) };
}
