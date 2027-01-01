// Limbs that die and fall while a tree grows up and old, as on a red cedar in a field. Young it has them all, from the ground up. With the years they die, the low ones from the ground up, of the
// others those first that stand in another's way; a dead one stays for a while, bare and grey, without its finest twigs, and falls. And on those that live the wood next to the trunk goes bare,
// until the green stands in cushions at their ends.
//
// Whose turn it is when is settled by where each limb stands on the trunk and by streams of the stems' own (params.steady in weber-penn.js: `key`, `seat`): so a dial that ages the tree ages one
// and the same. Nobody rises from the dead, and none of those that stay moves for another's sake.

const DEFAULTS = {
  living: 1,   // the share of the trunk's limbs that live
  standing: 1, // the share that still stands, living or dead
  low: 0.35,   // limbs that leave the trunk below this share of its height go one after the other from the ground up
  within: 0,   // 0..1: up to about this share of its length a living limb's boughs are dead
  snags: 0.4,  // the share of dead boughs that still hang on, bare
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * The trunk's limbs in the order in which they are given up, the last one first. Up in the crown whoever stands farthest from those already named, up the trunk and round it, comes next; the low
 * ones go from the ground up, the first of them early, the highest late.
 */
function inTurn(limbs, low, stream) {
  const apart = (a, b) => { const turn = Math.abs(a.seat.turn - b.seat.turn) % 360; return Math.hypot((a.seat.share - b.seat.share) * 3.2, Math.min(turn, 360 - turn) / 200) + (a.parentId === b.parentId ? 0 : 0.35); }; // (a trunk may have parted low)
  const left = limbs.filter((l) => l.seat.share >= low), high = left.length, late = new Map(), order = [], luck = new Map(left.map((l) => [l, stream(`${l.key} luck`).range(0, 0.22)]));
  while (left.length) {
    let best = 0, much = -Infinity; left.forEach((l, i) => { const far = Math.min(1.2, ...order.slice(0, 24).map((o) => apart(l, o))) + luck.get(l); if (far > much) { much = far; best = i; } });
    late.set(left[best], 1 - (order.length + 0.5) / high); order.push(...left.splice(best, 1));
  }
  for (const l of limbs) if (l.seat.share < low) late.set(l, 0.12 + (0.6 * l.seat.share) / low);
  return [...limbs].sort((a, b) => late.get(b) - late.get(a));
}

/**
 * The stems that are left. Those that are dead and still stand have `bare` 1: they carry no shoots.
 * @param stems  a whole skeleton of weber-penn.js, grown with params.steady
 * @param cfg    params.pruned, over DEFAULTS
 * @param rng    the tree's own
 */
export function selfPrune(stems, cfg, rng) {
  const c = { ...DEFAULTS, ...cfg }, kids = new Map(), gone = new Set(), stream = (name) => rng.own(name); for (const s of stems) kids.set(s.parentId, [...(kids.get(s.parentId) ?? []), s]);
  const own = (s) => kids.get(s.id) ?? [], drop = (s) => { gone.add(s); own(s).forEach(drop); };
  /** Dead, but still there: bare, and of what grew on it only some. */
  const dies = (s, keep) => { s.bare = 1; for (const k of own(s)) if (stream(`${k.key} hangs on`).next() < keep) dies(k, keep * 0.6); else drop(k); };
  const limbs = inTurn(stems.filter((s) => s.level === 1), c.low, stream), living = Math.round(limbs.length * c.living), standing = Math.round(limbs.length * c.standing);
  limbs.forEach((limb, i) => {
    if (i >= standing) drop(limb); else if (i >= living) dies(limb, 0.55);
    else if (c.within > 0) for (const bough of own(limb)) {
      const its = stream(bough.key), { share } = bough.seat; if (share >= c.within * (0.5 + its.next())) continue;
      if (its.next() < c.snags * smooth(0, 0.3, share / c.within)) dies(bough, 0.45); else drop(bough);
    }
  });
  return stems.filter((s) => !gone.has(s));
}
