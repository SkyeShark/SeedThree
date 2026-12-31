// The dials of a vine that winds (core/twining.js), over species.params.climb and species.foliage.
import { varietyControls } from './shrub-controls.js';

const climb = (s) => s.params.climb, FENCES = ['rails', 'wires'];
const dial = (key, name, min, max, step, get, set, only) => ({ key, name, min, max, step, get, set, ...(only && { only: { climbs: only } }) });
/** A dial over a number that each support has for itself. */
const each = (key, name, min, max, step, field, on, ways) => dial(key, name, min, max, step, (s) => climb(s)[field][on], (s, v) => { climb(s)[field] = { ...climb(s)[field], ...Object.fromEntries(ways.map((w) => [w, step === 1 ? Math.round(v) : v])) }; }, ways);
const CLIMBS = { 'A young tree': 'tree', 'A fence with rails': 'rails', 'A fence of wire': 'wires', 'Its own stems: a thicket': 'thicket', 'The ground': 'ground' };

/**
 * @param {object} r  ranges by key, [from, to]; `first`: what it climbs when the app opens stands first in the list; `leaf`: how much longer than its blade a card is (stalk and all, and the quarter that a leaf at a twig's end loses)
 */
export function twinerControls(r = {}) {
  const range = (key, min, max) => r[key] ?? [min, max], leaf = r.leaf ?? 1, ways = Object.entries(CLIMBS).sort(([, a], [, b]) => (b === r.first) - (a === r.first));
  return [
    { key: 'climbs', name: 'Climbs', dropdown: Object.fromEntries(ways), get: (s) => climb(s).on, set: (s, v) => { climb(s).on = v; } },
    dial('age', 'How far it has come', 0.05, 1, 0.01, (s) => climb(s).age, (s, v) => { climb(s).age = v; }),
    dial('high', 'How high the tree is (m)', ...range('high', 1.6, 6), 0.1, (s) => climb(s).height, (s, v) => { climb(s).height = v; }, ['tree']),
    dial('treeThick', 'How thick the tree is (cm)', ...range('treeThick', 3, 12), 0.5, (s) => climb(s).radius * 200, (s, v) => { climb(s).radius = v / 200; }, ['tree']),
    each('fenceLong', 'How long the fence is (m)', ...range('fenceLong', 2, 10), 0.1, 'width', 'rails', FENCES),
    each('thicketWide', 'How wide the thicket is (m)', ...range('thicketWide', 0.6, 5), 0.1, 'width', 'thicket', ['thicket']),
    each('patchWide', 'How wide the patch is (m)', ...range('patchWide', 0.6, 5), 0.1, 'width', 'ground', ['ground']),
    { key: 'host', name: 'The tree, or the fence', dropdown: { Shown: 1, 'Left out (set it on one of your own)': 0 }, get: (s) => (climb(s).host === false ? 0 : 1), set: (s, v) => { climb(s).host = Number(v) === 1; }, only: { climbs: ['tree', ...FENCES] } },
    each('starts', 'Stems at the foot', ...range('starts', 1, 10), 1, 'starts', 'tree', ['tree']),
    each('startsFence', 'Stems along the fence', ...range('startsFence', 1, 24), 1, 'starts', 'rails', FENCES),
    each('startsThicket', 'Stems in the thicket', ...range('startsThicket', 1, 36), 1, 'starts', 'thicket', ['thicket']),
    each('startsGround', 'Stems over the ground', ...range('startsGround', 1, 36), 1, 'starts', 'ground', ['ground']),
    dial('thick', 'Thickness of the oldest stem (mm)', ...range('thick', 4, 100), 1, (s) => climb(s).thick * 2000, (s, v) => { climb(s).thick = v / 2000; }),
    dial('rope', 'How readily they wind round one another', 0, 1, 0.05, (s) => climb(s).rope, (s, v) => { climb(s).rope = v; }),
    dial('whips', 'Long shoots', 0, 2, 0.05, (s) => climb(s).whips, (s, v) => { climb(s).whips = v; }),
    dial('whipLong', 'Length of the long shoots (m)', ...range('whipLong', 0.2, 2.5), 0.05, (s) => climb(s).whip, (s, v) => { climb(s).whip = v; }),
    dial('leafEvery', 'Between one leaf and the next (cm)', ...range('leafEvery', 2.5, 12), 0.1, (s) => climb(s).leaf.every * 100, (s, v) => { climb(s).leaf = { ...climb(s).leaf, every: v / 100 }; }),
    dial('leafLong', 'Length of the leaves (cm)', ...range('leafLong', 3, 14), 0.1, (s) => +((s.foliage?.clusterSize ?? 0.1) * 100 * leaf).toFixed(2), (s, v) => { if (s.foliage) s.foliage.clusterSize = v / 100 / leaf; }),
    dial('bareBelow', 'Bare below', 0, 1, 0.05, (s) => climb(s).bare, (s, v) => { climb(s).bare = v; }, ['tree', ...FENCES]),
  ];
}

export const twinerAdvancedControls = (r = {}) => [
  dial('turns', 'How close the turns lie', 0.4, 2.5, 0.05, (s) => climb(s).turns, (s, v) => { climb(s).turns = v; }),
  dial('twiners', 'Thin shoots between the old stems', 0, 2, 0.05, (s) => climb(s).twiners, (s, v) => { climb(s).twiners = v; }),
  dial('sideShoots', 'A side shoot every (cm)', ...(r.sideShoots ?? [4, 40]), 0.5, (s) => climb(s).sprays.every * 100, (s, v) => { climb(s).sprays = { ...climb(s).sprays, every: v / 100 }; }),
  dial('sideLong', 'Length of the side shoots (cm)', ...(r.sideLong ?? [5, 60]), 1, (s) => climb(s).sprays.long * 100, (s, v) => { climb(s).sprays = { ...climb(s).sprays, long: v / 100 }; }),
  dial('bent', 'How crooked the tree is', 0, 3, 0.05, (s) => climb(s).bent, (s, v) => { climb(s).bent = v; }, ['tree']),
  dial('swell', 'How far the bark has grown over it', 0, 1, 0.02, (s) => climb(s).swell, (s, v) => { climb(s).swell = v; }, ['tree']),
  ...varietyControls().filter((c) => c.key === 'unlike'),
];
