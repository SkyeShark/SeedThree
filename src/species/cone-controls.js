// Cones on a conifer: where they sit on the pictures of its needles, and the two dials for them. The cones themselves are grown by scripts/make_cones.py,
// each species its own, and set on the tree by core/fruit.js (`seats`).

/**
 * Places for cones, marked on a needle sheet in the sheet's own measure (0..1 across, 0..1 up): for each of its pictures a list of [x, y, x, y], a point on
 * the pictured wood and one farther out along the same shoot. As core/fruit.js wants them: on the card that carries the picture.
 */
export const seatsOn = (pictures, marks) => pictures.map(({ uv: [u0, v0, u1, v1] }, i) => (marks[i] ?? []).map(([x, y, farX, farY]) => [(x - u0) / (u1 - u0), (y - v0) / (v1 - v0), (farX - x) / (u1 - u0), (farY - y) / (v1 - v0)]));

/**
 * The dials: which cones the tree carries, and how many.
 * @param {object} ripe   the preset's `fruit`: ripe cones, open, last year's among them
 * @param {object} young  what is different while they are young: this year's, green or purple, closed
 * @param {number} most   the end of the slider
 */
export const coneControls = (ripe, young, most = 240) => [
  {
    key: 'cones', name: 'Cones', dropdown: { None: 0, 'Young, closed': 1, 'Ripe, open': 2 },
    get: (s) => (!s.fruit ? 0 : s.fruit.forms === young.forms ? 1 : 2), set: (s, v) => { s.fruit = [null, { ...ripe, ...young }, ripe][Number(v)] ?? null; },
  },
  { key: 'coneCount', name: 'How many cones', min: 0, max: most, step: 1, get: (s) => s.fruit?.maxCount ?? 0, set: (s, v) => { if (s.fruit) s.fruit = { ...s.fruit, maxCount: Math.round(v) }; } },
];
