// The dials of a shrub that grows its own flower heads (core/flower-heads.js), over species.foliage.
const range = (r, key, min, max, step) => ({ min: r?.[key]?.[0] ?? min, max: r?.[key]?.[1] ?? max, step });
const dial = (key, name, r, min, max, step, usual) => ({ key, name, ...range(r, key, min, max, step), get: (s) => s.foliage?.[key] ?? usual, set: (s, v) => { if (s.foliage) s.foliage[key] = v; } });

/**
 * @param {object} r  ranges by key, as in shrub-controls.js; and `colours`: { name: column } of its picture, `fruit`: how the dial for it is called (left out:
 *                    the shrub shows none), `tree`: for a tree, whose heads high up are drawn more simply, the height (m) up to which they are not; `petals`: true for a rose, whose flowers may be single or double; `rim`: [least, most] showy florets round a flat head
 */
export function flowerControls(r = {}) {
  return [
    dial('bloomShare', r.twigs ?? 'Twigs in flower', r, 0, 1, 0.05, 0.6),
    dial('bloomStage', r.season ?? 'Season: bud, flower, over', r, 0, 1, 0.05, 0.45),
    ...(r.colours ? [{ key: 'colour', name: 'Colour', dropdown: r.colours, get: (s) => s.foliage?.colour ?? 0, set: (s, v) => { if (s.foliage) s.foliage.colour = Number(v); } }, dial('colourMix', 'Heads of the next colour', r, 0, 1, 0.05, 0)] : []),
    dial('bloomCount', 'Flowers on a head', r, 0.3, 2, 0.05, 1),
    dial('headSize', 'Size of the flowers', r, 0.5, 1.6, 0.05, 1),
    ...(r.petals ? [dial('petals', 'Petals: wild to double', r, 0, 2, 0.05, 1)] : []),
    ...(r.rim ? [dial('rim', 'Showy florets at the rim', r, 0, 16, 1, 5)] : []),
    ...(r.fruit ? [dial('fruitSet', r.fruit, r, 0, 1, 0.05, 0.4)] : []),
    dial('bloomVary', 'How unlike the heads are', r, 0, 1, 0.05, 0.3),
    ...(r.tree ? [dial('bloomNear', 'Flowers in full detail up to (m)', r, 0, 40, 0.2, r.tree)] : []),
  ];
}
