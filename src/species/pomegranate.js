// Pomegranate (Punica granatum) — the fruiting shrub-tree of Mediterranean and
// Middle-Eastern gardens, often grown under date palms. Weber–Penn: a dense,
// rounded, MULTI-STEMMED crown
// 3–5 m tall, several stems leaving the root crown and dividing into a fine,
// twiggy lattice; small narrow glossy leaves on short spur shoots; red globes
// with a crown-like calyx hanging scattered through the outer crown.
//
// References used (Wikimedia Commons photos, viewed as morphology reference only — no photo
// was used as a texture or image-generation input; morphology from the literature):
//   • "Punica granatum with fruit in august.JPG" — the lone dry-land tree:
//     short trunk, dense rounded crown about as wide as tall.
//   • "National Botanical Garden of Wales, 'Punica granatum' (pomegranate
//     tree) - geograph.org.uk - 7066169.jpg" — the multi-stemmed clump and its
//     arching, twiggy outer shoots.
//   • "Granado (Punica granatum), Mahdia, Túnez, 2016-09-03, DD 02.jpg" — fruit
//     load: red-orange globes hanging at the shoot tips through the outer crown.
//   • "Punica granatum 'Nana', Tallinn Botanic Garden 02.jpg" and "Pomegranate
//     fruit and flower (Punica granatum) – Mediterranean Symbol in Shkodër.jpg"
//     — the waxy orange-red calyx tube + crinkled scarlet petals; crown calyx.
//   • Morphology: 3–6 m, often multi-trunked; leaves opposite/clustered on spur
//     shoots, narrow oblong-lanceolate 3–7 cm, glossy; flowers and fruit
//     terminal on short shoots; bark grey-brown, finely fissured, twisting.
//
// Materials: LOD0 = bark + ONE leaf material on an atlas
// (assets/leaves/pomegranate_atlas_*): four leafy shoots composed from four
// photographed leaves (scripts/texture/compose_shoots.py), a flower from the
// side and an open one, each cut from a photograph, and the skin of a
// photographed fruit and of its calyx, unrolled (fruit_skin.py). Fruit is
// procedural lathe geometry UV-mapped into the skin/calyx rects (core/fruit.js
// makeAtlasFruitGeometry), flowers are accent cards (core/leaf-cards.js
// buildAccentCards).

import { understoreyControls, fruitToggle, flowerToggle } from './understorey-controls.js';

// (three.js UV, v up)
const ATLAS = {
  skin: [0.5, 0.5, 1, 1],
  calyx: [0.75, 0.25, 1, 0.5],
  flower: [0.55176, 0.00488, 0.69775, 0.24512], // from the side, its waxy calyx below
  open: [0.75732, 0.00488, 0.99268, 0.24512], // looked into
};
// Leafy shoots 43 to 46 cm long, on each some twenty-five tufts and shoot ends all round the twig, about a hundred and
// seventy leaves, 3.5 to 7 cm long as in life (scripts/texture/recipes/pomegranate_twigs.json, pomegranate_shoots.json):
// [rectangle, width / length, length in metres, the leaves' share of the card]
const SIZE = 0.44;
const SHOOTS = [
  [[0.01465, 0.50488, 0.23486, 0.99512], 0.4494, 0.459, 0.27], [[0.25488, 0.50488, 0.49512, 0.8999], 0.6084, 0.428, 0.2],
  [[0.00488, 0.00488, 0.24512, 0.42334], 0.5743, 0.45, 0.199], [[0.25488, 0.00488, 0.49512, 0.479], 0.5066, 0.432, 0.256],
].map(([uv, widthRatio, length, cover]) => ({ uv, widthRatio, size: length / SIZE, cover }));

export const pomegranate = {
  name: 'Pomegranate',
  latin: 'Punica granatum',
  bark: 'pomegranate_bark_albedo.png',
  leaf: 'pomegranate_atlas_albedo.png',
  impostorSupersample: 2,   // fine foliage: the far impostor bakes at 2x so the leaves land as coverage, not as gaps
  // and takes over farther out than for a broad-leaved crown: its neighbouring views disagree on fine foliage, which
  // up close reads as a dark speckle
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 9 },
  biome: 'desert',
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.45, // metres of real bark the tile covers
  controls: understoreyControls([fruitToggle('Pomegranates'), flowerToggle('Flowers')]),
  fruit: {
    atlas: { skin: ATLAS.skin, calyx: ATLAS.calyx },
    shape: 'pomegranate', radius: 0.05, segments: 10, rings: 7,
    perBranch: 2, chance: 0.6, startFrac: 0.8, maxCount: 80, scaleVar: 0.12, tiltVar: 25,
  },
  foliage: {
    mode: 'leaves', atlasFruit: true, pictures: SHOOTS, leafUV: SHOOTS[0].uv,
    singleSidedExport: true, // GLB export: dome-normal cards keep their outward normal on both faces (export-glb.js)
    mergeExportPiles: true, // GLB export: leaves + accents + atlas fruit write ONE leaves primitive (export-glb.js)
    clustersPerBranch: 3, clusterSize: 0.5, clusterSizeVar: 0.25, clusterQuads: 2,
    // Up to twelve leafy shoots to a twig, in proportion to its length and spaced evenly along it: a short twig carries one
    // or two, never a ball of them. One plane each; seen nearly on its edge, where it would be a streak, a shoot thins out.
    tint: 0xffffff, leavesPerBranch: 12, size: SIZE, sizeVar: 0.1, widthRatio: SHOOTS[0].widthRatio, quads: 1,
    edge: [0.12, 0.32],
    taper: 0.2, startFrac: 0.12, downAngle: 48, downAngleV: 18, droop: 14, bend: 0,
    trunkClearRadius: 0.15,
    lengthScaled: 1,
    transmit: [0.838, 0.268, 0.021],
    accents: [
      // hanging and nodding flowers 5 to 6 cm long, and open ones as wide, turned out of the crown
      { uv: ATLAS.flower, widthRatio: 0.608, size: 0.06, sizeVar: 0.15, chance: 0.05, perBranch: 1, startFrac: 0.85, downAngle: 40, droop: 60, quads: 2, enabled: true },
      { uv: ATLAS.open, widthRatio: 0.979, size: 0.06, sizeVar: 0.15, chance: 0.05, perBranch: 1, startFrac: 0.85, downAngle: 40, droop: 10, quads: 1, blade: { fold: 24, curl: 0, rows: 1 }, enabled: true },
    ],
  },
  params: {
    youth: { flowers: 0.2 }, // (it bears from its third year on: core/grow-up.js)
    // 3.5-5 m tall, the crown about as wide as tall and starting a quarter of the way up. Every stem of the clump is
    // slender, 8-10 cm through above a slight flare at the foot (ratio is each stem's own, not a one-trunk tree's):
    // limbs up to 4 cm, twigs a few millimetres.
    scale: 3.8, scaleV: 0.5, levels: 4, ratio: 0.012, ratioPower: 1.25,
    baseSize: 0.05, shape: 2 /* hemispherical: the lowest limbs longest and the top ones short, a rounded crown */, flare: 0.35,
    attractionUp: 0.35, attractionUpMinLevel: 1,
    // A clump of stems from a modest root crown: their flared feet join in a knot at the ground, they part just above
    // it and rise close together into ONE crown.
    baseSplits: 3, baseSplitAngle: 15,
    // limbs ascending, not spreading into a dome; twigs 10-30 cm
    //          stems  L1     L2     L3 twig
    length:    [1.0,  0.42,  0.42,  0.36], lengthV: [0.0, 0.1, 0.1, 0.08],
    taper:     [1.0,  1.0,   1.0,   1.0],
    curveRes:  [8,    6,     4,     2],
    curve:     [8,    18,    20,    10], curveBack: [0, -10, 0, 0], curveV: [30, 60, 80, 60], // fairly straight stems, crooked twiggy limbs
    downAngle: [0,    40,    46,    46], downAngleV: [0, 12, 16, 16],
    downAngleProgress: [0, -14, 0, 0],
    rotate:    [0,    140,   140,   140], rotateV: [0, 30, 30, 30],
    branches:  [0,    11,    9,     5],
    radialSegments: [9, 6, 3, 3],
    // Bare stems at the foot; the leafy side shoots on the outer two-thirds of each limb, so the leaves make a shell
    // round the crown instead of a mass round the stems.
    branchStart: [0, 0.12, 0.35, 0.05], branchEnd: [1, 0.95, 0.98, 0.98],
    branchJitter: [0, 0.02, 0.02, 0.02],
    // A fine lattice: a side shoot every 22 cm along a limb, a twig every 12 cm along a shoot, so a short limb carries
    // a few and a long one many.
    branchSpacing: [0, 0, 0.22, 0.12], branchMin: [0, 0, 1, 1],
  },
};
