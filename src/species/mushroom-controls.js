// The dials of all mushrooms: how far they have grown, how many there are, how they stand and what they grow from (core/mushrooms.js, core/mushroom-bed.js).
import { WOODS } from '../core/wood-kinds.js';

const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set });
const grown = (key, name, min, max, step, other = 0) => dial(key, name, min, max, step, (s) => s.foliage[key] ?? other, (s, v) => { s.foliage[key] = v; });
const USUAL = { bark: 0.75, rot: 0.3, snapped: false, stubs: 3, twigs: 4, tufts: 0, thick: 0.12, long: 1.3, high: 0.36, tall: 1.7 }; // (core/mushroom-bed.js BED: what a preset leaves out)
const bed = (key, name, min, max, step) => dial(key, name, min, max, step, (s) => s.params.bed[key] ?? USUAL[key], (s, v) => { s.params.bed = { ...s.params.bed, [key]: v }; });
const whole = (d) => ({ ...d, set: (s, v) => d.set(s, Math.round(v)) });
const choice = (key, name, dropdown, field) => { const names = Object.values(dropdown); return { key, name, dropdown: Object.fromEntries(Object.keys(dropdown).map((k, i) => [k, i])), get: (s) => Math.max(0, names.indexOf(s.params.bed[field] ?? USUAL[field])), set: (s, v) => { s.params.bed = { ...s.params.bed, [field]: names[Number(v)] }; } }; };

/** The tree the wood was: its bark is another picture, which app and API load when the dial is turned (main.js loadSpeciesAssets, api/seedthree.js buildAssets). */
const whose = { key: 'wood', name: 'The wood was', dropdown: Object.fromEntries(WOODS.map(({ name }, i) => [name, i])), get: (s) => Math.max(0, WOODS.findIndex(({ bark }) => bark === s.bark)),
  set: (s, v) => { const w = WOODS[Number(v)], was = WOODS.find(({ bark }) => bark === s.bark); if (!w || w === was) return; s.tileWorldSize = was ? ((s.tileWorldSize ?? was.tile) * w.tile) / was.tile : w.tile; s.bark = w.bark; s.params.bed = { ...s.params.bed, ribs: w.ribs }; } };
const PLACES = { ground: 'The ground', log: 'A fallen log', stump: 'A stump', trunk: 'A dead standing trunk', dung: 'A cow pat' }, WOOD = ['log', 'stump', 'trunk'];

/**
 * r: { from: the places it really grows from, the first its usual one ('ground', 'log', 'stump', 'trunk', 'dung'), size: [min, max], spread: [min, max], most: how many at the most, extra: dials of its own }
 */
export function mushroomControls({ from = ['ground'], size = [0.5, 1.6], spread = [0.05, 2], most = 40, extra = [] } = {}) {
  const wood = from.some((p) => WOOD.includes(p)), on = (...places) => (d) => (from.length > 1 ? { ...d, only: { growsFrom: places.map((p) => from.indexOf(p)).filter((i) => i >= 0) } } : d), onWood = on('log', 'stump', 'trunk'); // (a dial that does something only there: the panel shows it only then)
  return [
    grown('growth', 'Growth (button to old)', 0, 1, 0.01, 0.65),
    grown('mixedAges', 'Mixed ages', 0, 1, 0.05, 0.4),
    whole(bed('amount', 'How many', 1, most, 1)),
    ...(from.length > 1 ? [choice('growsFrom', 'Grows from', Object.fromEntries(from.map((p) => [PLACES[p], p])), 'on')] : []),
    ...(from.includes('ground') ? [choice('stand', wood ? 'On the ground they stand' : 'How they stand', { Scattered: 'scattered', 'In a ring': 'ring', 'In tufts': 'tufts' }, 'stand'), bed('spread', wood ? 'How wide the patch is, on the ground (m)' : 'How wide the patch is (m)', ...spread, 0.05)].map(on('ground')) : []),
    grown('headSize', 'Size', ...size, 0.05, 1),
    grown('sizeVary', 'How unlike in size', 0, 0.8, 0.05, 0.3),
    ...extra,
    whole(grown('litter', 'Dead leaves around them', 0, 60, 1, 14)),
    ...(wood ? [bed('tufts', 'On wood: grow in bunches', 0, 1, 0.05), bed('thick', 'Thickness of the wood (radius, m)', 0.05, 0.35, 0.01), whose, bed('bark', 'Bark left on the wood', 0, 1, 0.05)].map(onWood) : []),
    ...(from.includes('log') ? [on('log')(bed('long', 'Length of the log (m)', 0.5, 4, 0.1))] : []),
    ...(from.includes('stump') ? [bed('high', 'Height of the stump (m)', 0.15, 0.9, 0.05), choice('snapped', 'The stump\'s tree was', { Sawn: false, 'Snapped off': true }, 'snapped')].map(on('stump')) : []),
    ...(from.includes('trunk') ? [on('trunk')(bed('tall', 'Height of the trunk (m)', 0.8, 4, 0.1))] : []),
    ...(from.includes('dung') ? [on('dung')(bed('wide', 'Size of the cow pat (radius, m)', 0.07, 0.2, 0.01))] : []),
  ];
}
export const mushroomAdvanced = ({ from = ['ground'] } = {}) => [
  ...(from.includes('ground') ? [whole(bed('twigs', 'Dead twigs on the ground', 0, 14, 1))].map((d) => (from.length > 1 ? { ...d, only: { growsFrom: [from.indexOf('ground')] } } : d)) : []), bed('room', 'Room each looks for (m)', 0.01, 0.3, 0.005),
  ...(from.some((p) => p === 'log' || p === 'stump') ? [{ ...bed('rot', 'Rotten heart', 0, 1, 0.05), ...(from.length > 1 && { only: { growsFrom: ['log', 'stump'].map((p) => from.indexOf(p)).filter((i) => i >= 0) } }) }] : []),
  ...(from.some((p) => p === 'log' || p === 'trunk') ? [{ ...whole(bed('stubs', 'Stubs of limbs', 0, 8, 1)), ...(from.length > 1 && { only: { growsFrom: ['log', 'trunk'].map((p) => from.indexOf(p)).filter((i) => i >= 0) } }) }] : []),
];
export { dial, grown, bed, whole, choice };
