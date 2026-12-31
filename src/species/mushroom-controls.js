// The dials of all mushrooms: how far they have grown, how many there are, how they stand and what they grow from (core/mushrooms.js, core/mushroom-bed.js).
const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set });
const grown = (key, name, min, max, step, other = 0) => dial(key, name, min, max, step, (s) => s.foliage[key] ?? other, (s, v) => { s.foliage[key] = v; });
const bed = (key, name, min, max, step) => dial(key, name, min, max, step, (s) => s.params.bed[key], (s, v) => { s.params.bed = { ...s.params.bed, [key]: v }; });
const whole = (d) => ({ ...d, set: (s, v) => d.set(s, Math.round(v)) });
const choice = (key, name, dropdown, field) => { const names = Object.values(dropdown); return { key, name, dropdown: Object.fromEntries(Object.keys(dropdown).map((k, i) => [k, i])), get: (s) => Math.max(0, names.indexOf(s.params.bed[field])), set: (s, v) => { s.params.bed = { ...s.params.bed, [field]: names[Number(v)] }; } }; };

const PLACES = { ground: 'The ground', log: 'A fallen log', stump: 'A stump', trunk: 'A dead standing trunk' };

/**
 * r: { from: the places it really grows from, the first its usual one ('ground', 'log', 'stump', 'trunk'), size: [min, max], spread: [min, max], most: how many at the most, extra: dials of its own }
 */
export function mushroomControls({ from = ['ground'], size = [0.5, 1.6], spread = [0.05, 2], most = 40, extra = [] } = {}) {
  const wood = from.some((p) => p !== 'ground');
  return [
    grown('growth', 'Growth (button to old)', 0, 1, 0.01, 0.65),
    grown('mixedAges', 'Mixed ages', 0, 1, 0.05, 0.4),
    whole(bed('amount', 'How many', 1, most, 1)),
    ...(from.length > 1 ? [choice('growsFrom', 'Grows from', Object.fromEntries(from.map((p) => [PLACES[p], p])), 'on')] : []),
    ...(from.includes('ground') ? [choice('stand', wood ? 'On the ground they stand' : 'How they stand', { Scattered: 'scattered', 'In a ring': 'ring', 'In tufts': 'tufts' }, 'stand'), bed('spread', wood ? 'How wide the patch is, on the ground (m)' : 'How wide the patch is (m)', ...spread, 0.05)] : []),
    grown('headSize', 'Size', ...size, 0.05, 1),
    grown('sizeVary', 'How unlike in size', 0, 0.8, 0.05, 0.3),
    ...extra,
    ...(wood ? [bed('tufts', 'On wood: grow in bunches', 0, 1, 0.05), bed('thick', 'Thickness of the wood (radius, m)', 0.05, 0.35, 0.01)] : []),
    ...(from.includes('log') ? [bed('long', 'Length of the log (m)', 0.5, 4, 0.1)] : []),
    ...(from.includes('stump') ? [bed('high', 'Height of the stump (m)', 0.15, 0.9, 0.05)] : []),
    ...(from.includes('trunk') ? [bed('tall', 'Height of the trunk (m)', 0.8, 4, 0.1)] : []),
  ];
}
export const mushroomAdvanced = ({ from = ['ground'] } = {}) => [
  whole(bed('twigs', 'Dead twigs on the ground', 0, 14, 1)), bed('room', 'Room each looks for (m)', 0.01, 0.3, 0.005),
  ...(from.some((p) => p === 'log' || p === 'trunk') ? [whole(bed('stubs', 'Stubs of limbs', 0, 8, 1))] : []),
];
export { dial, grown, bed, whole, choice };
