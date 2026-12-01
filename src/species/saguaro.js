// Saguaro (Carnegiea gigantea) — the iconic Sonoran columnar cactus. Driven by
// the dichotomous L-system (core/dichotomous.js) in ARM-ASYMMETRIC mode: a tall
// straight fluted column whose upper trunk sprouts a few lateral arms that jut
// out then curl up (the candelabra). The tube cross-section is FLUTED into ~16
// accordion ribs; spines ride the rib crests (added by the spine builder); the
// skin is a waxy green cactus-bark material. See docs/dichotomous-generator.md.

export const saguaro = {
  name: 'Saguaro',
  latin: 'Carnegiea gigantea',
  bark: 'saguaro_skin_albedo.png', // waxy green cactus bark (Codex $imagegen → derived PBR)
  spine: 'saguaro_spines_albedo.png', // areole spine-cluster alpha card (Codex)
  leaf: 'saguaro_spines_albedo.png',  // satisfies the asset loader; spines are placed by the cactus path, not as a rosette
  biome: 'desert',
  impostorMinGain: 1,   // a solid body: the far impostor's density match may thicken it, never punch holes in it
  // The impostor (baked from LOD0) carries the spine clusters LOD2 leaves out: it takes over far enough out that they
  // read as the body's fine texture, not as a sudden scatter of white specks.
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.0, billboard: 9 },
  groundTexture: 'desert_ground_albedo.png',
  rockTexture: 'desert_rock_albedo.png',
  tileWorldSize: 0.9,
  plantSink: 0.1,
  foliageType: 'rosette', // uses the dichotomous path; foliage is spines, not a rosette
  cactus: true,           // → fluted mesh + cactus-bark material + spines (not bark/rosette)
  tileWorldSize: 0.8,     // seeds the Bark-tiling dial; on cactus it sets the VERTICAL tile (ribs are U-locked)
  barkDamage: 0.28,      // clean↔scarred blend coverage (world-noise mask, no vertical tiling)
  controls: [
    { key: 'trunkHeight', name: 'Column growth (m/seg)', min: 0.7, max: 2.2, step: 0.1, get: (s) => s.params.firstForkHeight, set: (s, v) => { s.params.firstForkHeight = v; } },
    { key: 'armLength', name: 'Arm length (m)', min: 0.6, max: 2, step: 0.1, get: (s) => s.params.armLength, set: (s, v) => { s.params.armLength = v; } },
    { key: 'forkGenerations', name: 'Column segments', min: 3, max: 8, step: 1, get: (s) => s.params.forkGenerations, set: (s, v) => { s.params.forkGenerations = Math.round(v); } },
    { key: 'branchiness', name: 'Arm frequency', min: 0.0, max: 0.7, step: 0.05, get: (s) => s.params.branchiness, set: (s, v) => { s.params.branchiness = v; } },
    { key: 'forkSpread', name: 'Arm splay (°)', min: 40, max: 150, step: 2, get: (s) => s.params.forkSpread, set: (s, v) => { s.params.forkSpread = v; } },
    { key: 'curlUp', name: 'Arm curl-up', min: 0.2, max: 1.2, step: 0.05, get: (s) => s.params.curlUp, set: (s, v) => { s.params.curlUp = v; } },
    // Ribs step by 4 (= ribsPerTile) so the bark texture's 4 crest-columns keep
    // wrapping onto the mesh ribs and the areole holes stay on the spines at every count.
    { key: 'ribCount', name: 'Ribs', min: 12, max: 24, step: 4, get: (s) => s.params.ribCount, set: (s, v) => { s.params.ribCount = Math.round(v / 4) * 4; s.params.radialSegs = Math.max(48, s.params.ribCount * 4); } },
    { key: 'ribDepth', name: 'Rib depth', min: 0.04, max: 0.2, step: 0.01, get: (s) => s.params.ribDepth, set: (s, v) => { s.params.ribDepth = v; } },
    { key: 'trunkThickness', name: 'Column thickness', min: 0.5, max: 2, step: 0.05, get: () => 1, set: (s, v) => { s.params.trunkRadius *= v; } },
    { key: 'spineDensity', name: 'Spine density', min: 0.15, max: 1, step: 0.05, get: (s) => s.spines?.density ?? 1, set: (s, v) => { s.spines.density = v; } },
  ],
  // Advanced L-system dials — the candelabra arm system + column shaping the
  // Shape panel doesn't expose.
  advancedControls: [
    { key: 'armAsymmetric', name: 'Arm style', dropdown: { 'Candelabra (asymmetric)': true, 'Symmetric V': false }, get: (s) => s.params.armAsymmetric ?? true, set: (s, v) => { s.params.armAsymmetric = v; } },
    { key: 'armMinHeightFrac', name: 'Arm min height', min: 0, max: 0.8, step: 0.05, get: (s) => s.params.armMinHeightFrac ?? 0.2, set: (s, v) => { s.params.armMinHeightFrac = v; } },
    { key: 'armMaxOrder', name: 'Arm max order', min: 1, max: 4, step: 1, get: (s) => s.params.armMaxOrder ?? 1, set: (s, v) => { s.params.armMaxOrder = Math.round(v); } },
    { key: 'armGenerations', name: 'Arm length (segments)', min: 0, max: 8, step: 1, get: (s) => s.params.armGenerations ?? 5, set: (s, v) => { s.params.armGenerations = Math.round(v); } },
    { key: 'armFalloff', name: 'Arm falloff / gen', min: 0.5, max: 1, step: 0.02, get: (s) => s.params.armFalloff ?? 0.9, set: (s, v) => { s.params.armFalloff = v; } },
    { key: 'forkTriChance', name: '2-arm chance', min: 0, max: 0.6, step: 0.05, get: (s) => s.params.forkTriChance ?? 0.15, set: (s, v) => { s.params.forkTriChance = v; } },
    { key: 'forkRadiusKeep', name: 'Arm thickness keep', min: 0.5, max: 1, step: 0.02, get: (s) => s.params.forkRadiusKeep ?? 0.72, set: (s, v) => { s.params.forkRadiusKeep = v; } },
    { key: 'forkBaseScale', name: 'Arm base neck', min: 0.4, max: 1.2, step: 0.02, get: (s) => s.params.forkBaseScale ?? 0.58, set: (s, v) => { s.params.forkBaseScale = v; } },
    { key: 'branchRepel', name: 'Branch repel', min: 0, max: 1.5, step: 0.05, get: (s) => s.params.branchRepel ?? 0.6, set: (s, v) => { s.params.branchRepel = v; } },
    { key: 'trunkSegRes', name: 'Column ring detail', min: 3, max: 16, step: 1, get: (s) => s.params.trunkSegRes ?? 9, set: (s, v) => { s.params.trunkSegRes = Math.round(v); } },
  ],
  foliage: false, // spines are built separately (cactus path); no rosette
  // Spine areoles (crossed alpha cards marching down each rib crest — cactus-spines.js).
  spines: {
    density: 1,      // user dial (× per-LOD density): fraction of rib-crest areoles kept
    size: 0.12,      // spine-cluster height (m)
    widthFrac: 0.85, // width as a fraction of height
    embed: 0.45,     // fraction sunk into the bark
    sizeVar: 0.28,   // per-areole size jitter
    splay: 1.0,      // bent-normal fan (rounded-tuft shading)
  },
  params: {
    firstForkHeight: 1.3,   // per-segment climb; total column ≈ firstForkHeight × forkGenerations
    // A real saguaro arm buds out level (or dipping a little), turns upright in
    // a tight elbow about a trunk-width out, then climbs straight and parallel
    // to the column. Arms come at mid-height, often as an opposite pair, and
    // stop short of the leader (tips at ~0.7–0.9× its height): the central
    // column is always the tallest stem.
    armLength: 0.9,         // 4 rings a segment → areole rows spaced as on the column
    armFalloff: 0.9,
    forkGenerations: 6,     // 6 × 1.3 ≈ 7.8 m column, ~12 trunk widths tall like an adult with arms (scene-scaled, not a 12–15 m giant)
    branchiness: 0.45,      // per ELIGIBLE junction — with the pairs below, ~2.5 arms a plant and some single columns
    forkTriChance: 0.5,     // half the arm buds come as an opposite pair at one height
    armAsymmetric: true,    // main axis continues + lateral arms curl up (candelabra)
    armMinHeightFrac: 0.25, // arms sprout from the lower-MID trunk up (not clustered at the very top)
    armMaxOrder: 1,         // only the trunk sprouts arms; arms never re-branch (no bush of arms-off-arms)
    armGenerations: 0,      // an arm gets the column's remaining segments: low arms long, high arms short, all below the leader tip
    forkSpread: 145,        // the bud points out and a little down; the curl lifts it level before the elbow
    curlUp: 0.9,            // upright within ~0.6 m of rise: a tight J, not a banana
    continuationKink: 3,    // column and arms run straight from segment to segment
    armBend: 1,             // dead-straight vertical runs — bend made the whole arm crescent
    gnarliness: 4,          // low — clean columns, not gnarled
    forkRadiusKeep: 0.8,    // arms stout through the elbow, leader still clearly thicker
    forkBaseScale: 0.58,    // neck the arm base well inside the trunk so it doesn't poke out at the crotch
    trunkRadius: 0.30,      // ~0.67 m across the rib crests on a ~8 m column
    segRadiusKeep: 0.985,   // the column hardly tapers (top ≈ 0.87× the base); arms stay thick to their domes
    contRadiusKeep: 0.995,
    trunkFlare: 0,          // saguaros never flare at the base
    trunkPinch: 0.12,       // they slightly pinch inward right at the ground contact
    trunkSegRes: 6,
    ribCount: 20,           // adult trunks carry ~22–26 ribs, arms ~16–20; one count serves both (kept a multiple of ribsPerTile)
    ribsPerTile: 4,         // bark texture is painted with 4 rib-crest/areole columns → uScale = ribCount/4 (rib lock; see buildMergedMesh)
    ribDepth: 0.12,         // rib crest amplitude (fraction of radius)
    radialSegs: 80,         // 4 verts per rib so crests/grooves resolve smoothly
    trunks: 1,
    branchRepel: 0.35,      // steers an arm round one budded above it without leaning every arm out off the column
  },
};
