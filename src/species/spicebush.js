// Northern spicebush (Lindera benzoin) — the common tall shrub of moist woods and stream banks in eastern North America.
// Several slender, smooth stems rise from one foot, fork every few hands' breadths and spread, so that the shrub is wider
// than high; it is bare inside and below. The leaves stand on this year's shoots only, left and right of the twig, every
// blade turned to the sky: thin, level layers with air between them. Glossy berries sit along last year's twigs (the
// Berries control); in early spring, before the leaves, the bare twigs are set with small yellow flowers (the Flowers
// control). Textures made from photographs of the real shrub: scripts/texture/recipes/spicebush_*.json, of which
// spicebush_atlas.json lists every command for leaves and flowers; the berries are modelled (scripts/bake_shrub_fruit.py).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';

// Three whole shoots of six to nine leaves and two single leaves, all at one scale: [u0, v0, u1, v1] in the atlas,
// width / length, length in metres, share.
const SIZE = 0.31;
const piece = ([uv, widthRatio, length, share]) => ({ uv, widthRatio, size: length / 0.282, share });
const SHOOTS = [
  [[0.00391, 0.44482, 0.34961, 0.99609], 0.6271, 0.282, 0.3], [[0.35742, 0.51807, 0.67578, 0.99609], 0.666, 0.245, 0.3],
  [[0.68359, 0.43799, 0.99609, 0.99561], 0.5604, 0.285, 0.3],
  [[0.37354, 0.25439, 0.51172, 0.48047], 0.6112, 0.116, 0.05], [[0.53369, 0.21631, 0.64795, 0.48047], 0.4325, 0.135, 0.05],
].map(piece);

// The berries sit in bunches along last year's twigs, under the leafy shoots: green in June, red in September, on female
// shrubs. One bunch of three with both skins side by side in its picture; the red ones are full-grown, and more of them show.
// The stalks are short and stiff: a bunch stands off the twig to any side (`tiltVar`) and does not hang.
const BERRIES = { mesh: 'spicebush_berries.glb', perBranch: 3, chance: 1, startFrac: 0, maxCount: 90, outside: 0.6, scale: 0.93, scaleVar: 0.1, tiltVar: 85 };
const NONE = { ...BERRIES, maxCount: 0 }, RED = { ...BERRIES, skin: [0.5, 0], scale: 1, perBranch: 4, maxCount: 140, outside: 0.85 };
const berries = {
  key: 'berries', name: 'Berries', dropdown: { Off: 0, 'Green (June)': 1, 'Red (September)': 2 },
  get: (s) => (!(s.fruit?.maxCount > 0) ? 0 : s.fruit.skin ? 2 : 1),
  set: (s, v) => { s.fruit = [NONE, BERRIES, RED][Number(v)] ?? BERRIES; },
};

// March and April: no leaves yet, and small yellow clusters of flowers in pairs at every bud. Where the leafy shoots of the
// year will stand, last year's still do, bare twigs with a pair every few centimetres; between them single clusters sit
// straight on the wood that carries them.
const FLOWERING = [
  [[0.0127, 0.00684, 0.07324, 0.40234], 0.1531, 0.229, 0.24], [[0.09619, 0.00684, 0.16797, 0.40234], 0.1815, 0.205, 0.24],
  [[0.18945, 0.26367, 0.2793, 0.34033], 1.172, 0.015, 0.26], [[0.18945, 0.18359, 0.2793, 0.24268], 1.5207, 0.0118, 0.26],
].map(piece);
const inBloom = (leaves) => ({
  ...leaves, pictures: FLOWERING, leafUV: FLOWERING[0].uv, clustersPerBranch: Math.round(leaves.clustersPerBranch * 2.1), underside: 0,
  level: 0.35,            // clusters are round: a third turned up, a card shows from the side and from above
});
const flowers = {
  key: 'flowers', name: 'Flowers', dropdown: { Off: 0, On: 1 },
  get: (s) => (s.foliage?.pictures === FLOWERING ? 1 : 0),
  set: (s, v) => { if (!Number(v)) return; s.fruit = NONE; if (s.foliage) s.foliage = inBloom(s.foliage); },
};

export const spicebush = {
  name: 'Northern Spicebush',
  latin: 'Lindera benzoin',
  category: 'shrub',
  bark: 'spicebush_albedo.png',
  leaf: 'spicebush_atlas_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.34,
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,  // leaves turned to the sky are slivers from the side: at twice the resolution they land as coverage
  lodDistanceMultipliers: { lod1: 1.5, lod2: 4, billboard: 8 }, // large leaves on an open shrub: the real ones show longer
  // (the preset is a shrub with light from all sides; in the shade of a wood it stands lower and thinner: 4 stems, segments
  // of 0.38 m, 6 sprays a twig)
  controls: [...shrubControls({
    stems: [3, 12], stemSplay: [8, 32], armLength: [0.3, 0.7], forkGenerations: [4, 7], curlUp: [0, 0.4], sprayCount: [1, 14],
    spraySize: [0.18, 0.42],
  }), berries, flowers],
  advancedControls: shrubAdvancedControls({ firstForkHeight: [0.1, 1], trunkFlare: [0, 1], whips: [0, 24] }),
  fruit: BERRIES,
  foliage: {
    transmit: [0.623, 0.451, 0.038], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    // Every card is one of this year's shoots with its leaves at life size, one plane each, turned most of the way to the
    // sky: quite level ones are lines for an eye at the height of the crown.
    pictures: SHOOTS, leafUV: SHOOTS[0].uv,
    clustersPerBranch: 11,
    clusterSize: SIZE,
    clusterSizeVar: 0.26,
    clusterQuads: 1,
    alphaTest: 0.42,
    tint: 0xffffff,          // the picture has the leaf's own colour
    level: 0.75,             // two ranks, left and right of the twig...
    roundFrom: 60,           // ...but all round the upright ones at the top
    downAngle: 48,
    downAngleV: 28,
    droop: 10,
    droopV: 10,
    startFrac: 0.05,
    crowd: 1.1,              // two to four shoots spread from the end of a twig, single ones stand along it
    parentSprays: 0.5,       // half as many on the joint below; all older wood is bare
    lengthScaled: 1,
  },
  params: {
    // Ten stems from one foot, thick and thin, two thirds of them parted at knee height, the others running on, and a
    // dozen straight young whips between them that end in the crown. The stems fork every 40 to 50 cm, not at every joint;
    // wide forks against a slight pull upward: the outer limbs run out level at waist height and nod, the inner ones climb,
    // and the shoots close in a low, uneven dome, half as wide again as high, above a bare inside.
    trunks: 10,
    plantVary: { size: 0.17, stems: 0.3, girth: 0.12, splay: 0.22 },
    stemVary: 0.32,
    whips: { count: 12, radius: 0.0042, height: 2.2, lean: 9, spread: 0.17 },
    trunkSplayDeg: 26,
    rootCrownRadius: 0.13,
    firstForkHeight: 0.42,
    armLength: 0.5,
    armFalloff: 0.94,
    forkGenerations: 6,
    branchiness: 0.72,
    forkSpread: 29,
    forkTriChance: 0.08,
    curlUp: 0.14,
    armBend: 0,
    gnarliness: 8,
    continuationKink: 14,
    // wood that thins at every joint, forked or not: 3 to 7 cm at the ground, 1 to 2 cm at 1 m, the leafy twigs 3 to 6 mm
    trunkRadius: 0.024,
    trunkFlare: 0.2,
    trunkUndulation: 0.4,
    segRadiusKeep: 0.9,
    forkRadiusKeep: 0.69,
    contRadiusKeep: 0.78,
    minRadius: 0.0013,
    branchRepel: 0.05,
    trunkSegRes: 3,
    segCurveRes: 2,          // nearly straight from fork to fork
    radialSegs: 5,
    tileWorldSize: 0.34,
    windWeightScale: 0.25,
  },
};
