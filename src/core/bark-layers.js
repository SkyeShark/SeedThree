// The surface of stems, as shader nodes: tree.js makes the app's bark of them, api/plant.js the web pack's.
//
// Bark layers: what one photographed bark tile cannot do on its own over a trunk many tiles tall.
//  - Break-up: the maps are read twice, at two offsets that change cell by cell along a slow noise, and switched by a
//    height blend on the bark's own relief (one read's crevices meet the other's plates), so no plate repeats up the
//    trunk and no seam ghosts. The reads keep the trunk UV's own gradients, so the mips never jump at a seam.
//  - Young wood: the tile is a trunk's bark, and a twig wears neither its furrows nor its contrast. The thinner the
//    wood, the calmer it gets, in the tile's own mean colour or in one the species names (a box elder's green twigs).
//  - Variation over metres: value and warmth drift on a slower noise.
//  - Weathering by where the bark is: grime and splashed soil at the foot; moss on the faces that look up and away
//    from the sun, densest low on the trunk and in its crevices first (temperate), or pale dust on the up-facing
//    faces (dry climates).
// All of it on the wood's rest pose (attribute 'position', not the swaying one), so nothing slides in the wind and
// every rung of a tree and its impostor carry the same pattern; a forest copy offsets the noise per instance.
// assets.barkLayers (BARK_LAYER_DEFAULTS merged with the species' own, main.js barkLayersFor) turns them on.

import {
  Fn, attribute, clamp, dFdx, dFdy, dot, float, floor, fract, hash, length, luminance, max, mix, mx_fractal_noise_float, mx_noise_float, normalMap, normalWorld,
  normalize, sign, smoothstep, step, texture, uv, vec2, vec3,
} from 'three/tsl';

export const BARK_LAYER_DEFAULTS = {
  deadTile: 1.1,                    // the bare wood's tile against the bark's (weathered trees: deadwood.js, attribute aDead)
  join: true,                       // a limb wears its bough's bark where it leaves it, and lets it go along the plates (branch-mesh.js aJoin)
  breakup: 1,                       // 0 = the plain tile
  cell: 0.6,                        // m: the scale of the noise the offsets change along: under the tile's own size, so
                                    // no stretch of wood holds a whole repeat of one offset
  young: 0.8,                       // how much thin wood loses of the old bark's furrows and contrast (0..1)
  youngBelow: [0.012, 0.06],        // m: the radius up to which wood is young, and from which it is old
  youngColor: null,                 // linear: the twigs' own colour; null = the tile's mean
  macro: 0.12,                      // value drift over metres (±)
  macroScale: 3.0,                  // m
  grime: 0.35,                      // darkening at the foot (0..1)
  grimeHeight: 0.5,                 // m above the root
  moss: 0,                          // 0..1: how much of the bark it may take
  mossColor: [0.052, 0.066, 0.018], // linear: the shaded cushions
  mossLight: [0.125, 0.148, 0.04],  // linear: their sunlit yellow-green tips
  mossHeight: 2.2,                  // m: densest below, thinning out by about twice that (it still sits on up-facing limbs)
  plates: false,                    // the wood's mesh has loose plates of bark on it, told by aJoin (bark-plates.js): each keeps to its own place in the tile, and their backs are browner
  plateBack: [0.7, 0.545, 0.43],    // what the inner side of such a plate throws back, against the tile's own mean
  dust: 0,                          // 0..1, dry climates
  dustColor: [0.42, 0.36, 0.28],    // linear
};

/** How wide the scan of the moss is in life (m): assets/bark/moss_albedo.png, scripts/texture/moss_from_scan.py. */
export const MOSS_METRES = 0.45;

// The bark layers a species gets: none where the bark carries its own (a cactus skin, a thatch sleeve, a palm's bark
// atlas) or on a shrub's thin stems, unless it asks for them. Every other tree's tile breaks up by its own bark varying (the offset cells, the
// slow drift in tone, the grime at the foot); dust on the dry ones; moss only where a species sets it (its barkLayers:
// the species that carry it in their range). A species' own barkLayers object adds to that; false turns them off.
export function barkLayersFor(species) {
  if (!species || species.barkLayers === false || species.cactus || species.thatchBark || species.params?.barkAtlas
    || (species.category === 'shrub' && !species.barkLayers)) return null;
  const dry = species.biome === 'desert';
  const layers = { ...(dry ? { dust: 0.45, grime: 0.25 } : {}), ...(species.barkLayers ?? {}) };
  if (species.loosePlates) layers.plates = true; // (bark that stands off in plates: bark-plates.js)
  if (layers.moss > 0) layers.mossTile = Math.max(1, Math.round((species.tileWorldSize ?? 1.5) / MOSS_METRES)); // (whole tiles of it on one of the bark's, so that it meets itself where the bark does)
  return layers;
}

/** A relief as it is read: in a glTF file its green points up the picture, and v runs down it (`down`). */
const reliefOf = (down) => (rgb) => (down ? vec3(rgb.x, rgb.y.oneMinus(), rgb.z) : rgb);

/**
 * The layered bark: { colorNode, normalNode (null without a relief), roughnessNode }. What its geometry has it reads by name: aJoin (branch-mesh.js),
 * aDead (old-wood.js), aStemCenter.
 * @param maps  { map, normalMap, roughnessMap }; for weathered trees also { dead, deadNormal, deadRoughness }; where moss grows also { moss }: a scan of it, and in its alpha how high each shoot stands
 * @param cfg   a species' own numbers over BARK_LAYER_DEFAULTS
 * @param of    { sun: the way to it (moss grows on the other side); wood: bare-wood.js, for weathered trees; seed: sets this tree's pattern apart from the
 *              next one's; P: the place on the resting tree, y = 0 its root; radius: how thick the wood is there (m); down: reliefOf }
 */
export function barkLayerNodes(maps, cfg, { sun, wood: bare = null, seed = vec3(0), P = attribute('position', 'vec3'), radius = null, down = false }) {
  const c = { ...BARK_LAYER_DEFAULTS, ...cfg }, relief = reliefOf(down);
  const uv0 = uv(), plate = c.plates ? Fn((_, builder) => (builder.geometry.hasAttribute('aJoin') ? attribute('aJoin', 'vec3') : vec3(0, 1, 0)))() : null, onPlate = plate && step(plate.z, -0.5); // (1 on a loose plate)
  // The bark at a place in its tile: { rgb, h, nrm, rgh }. Break-up: index k along a slow noise; the reads at offsets of cells i and i + 1, blended
  // across each cell's last fifth by the bark's own height
  const barkAt = (at) => {
    const gx = dFdx(at), gy = dFdy(at), read = (tex, off) => texture(tex, off ? at.add(off) : at).grad(gx, gy);
    if (!(c.breakup > 0)) { const rgb = read(maps.map).rgb; return { rgb, h: luminance(rgb), nrm: maps.normalMap ? relief(read(maps.normalMap).rgb) : null, rgh: maps.roughnessMap ? read(maps.roughnessMap).r : float(1) }; }
    const k = mx_noise_float(P.div(c.cell).add(seed)).mul(0.5).add(0.5).mul(11);
    const i = floor(k), f = fract(k);
    const own = (off) => (onPlate ? off.mul(onPlate.oneMinus()) : off), oA = own(vec2(hash(i), hash(i.add(31)))), oB = own(vec2(hash(i.add(1)), hash(i.add(32))));
    const cA = read(maps.map, oA).rgb, cB = read(maps.map, oB).rgb, hA = luminance(cA), hB = luminance(cB);
    const w = clamp(f.sub(0.5).mul(5).add(hB.sub(hA).mul(3)).add(0.5), 0, 1), both = (tex) => mix(read(tex, oA), read(tex, oB), w);
    return { rgb: mix(cA, cB, w), h: mix(hA, hB, w), nrm: maps.normalMap ? relief(both(maps.normalMap).rgb) : null, rgh: maps.roughnessMap ? both(maps.roughnessMap).r : float(1) };
  };
  const own = barkAt(uv0);
  // Where a limb leaves its bough it wears the bough's bark (branch-mesh.js aJoin), which gives way to its own along the plates: whichever stands higher
  // there holds on longer. Built in only where the geometry has joints.
  const join = attribute('aJoin', 'vec3'), theirs = c.join ? barkAt(join.xy) : null;
  const kept = theirs && clamp(join.z.mul(2).sub(1).mul(2.6).add(theirs.h.sub(own.h).div(max(theirs.h.add(own.h), 0.02)).mul(3.4)).add(0.5), 0, 1).mul(smoothstep(0, 0.06, join.z));
  if (theirs?.nrm) { // its relief lies the way the bough's bark runs there: turned into the limb's own, by how the two run across the screen
    const jx = dFdx(join.xy), jy = dFdy(join.xy), ux = dFdx(uv0), uy = dFdy(uv0), g = theirs.nrm.xy.mul(2).sub(1), q = vec2(dot(jx, g), dot(jy, g));
    const s = vec2(q.x.mul(uy.y).sub(q.y.mul(ux.y)), q.y.mul(ux.x).sub(q.x.mul(uy.x))).mul(sign(ux.x.mul(uy.y).sub(ux.y.mul(uy.x))));
    theirs.nrm = vec3(s.mul(length(g).div(max(length(s), 1e-9))).mul(0.5).add(0.5), theirs.nrm.z);
  }
  const joined = (key) => (theirs && own[key] ? Fn((_, builder) => (builder.geometry.hasAttribute('aJoin') ? mix(own[key], theirs[key], kept) : own[key]))() : own[key]);
  let rgb = joined('rgb'), nrm = joined('nrm'), rgh = joined('rgh');
  const h = joined('h');
  if (onPlate) { // a plate's inner side is brown and calmer; and what light reaches it there
    const mean = texture(maps.map, uv0).level(10).rgb, back = plate.x.mul(onPlate);
    rgb = mix(rgb, mix(rgb, mean, 0.45).mul(vec3(...c.plateBack)), back).mul(mix(float(1), plate.y, onPlate));
  }
  if (c.young > 0) {
    const youth = (thick) => smoothstep(c.youngBelow[0], c.youngBelow[1], thick).oneMinus().mul(c.young);
    const thin = radius ? youth(radius) : Fn((_, builder) => (builder.geometry.hasAttribute('aStemCenter') ? youth(P.sub(attribute('aStemCenter', 'vec3')).length()) : float(0)))();
    const mean = texture(maps.map, uv0).level(10).rgb, calm = mix(float(1), h.div(max(luminance(mean), 1e-3)), 0.35);
    rgb = mix(rgb, (c.youngColor ? vec3(...c.youngColor) : mean).mul(calm), thin);
    if (nrm) nrm = mix(nrm, vec3(0.5, 0.5, 1).add(nrm.sub(0.5).mul(0.3)), thin);
    rgh = mix(rgh, float(0.8), thin.mul(0.6));
  }
  // Bare wood where the bark has died, and the bark thinning out over it (deadwood.js; its surface: bare-wood.js)
  if (maps.dead) {
    const story = Fn((_, builder) => (builder.geometry.hasAttribute('aDead') ? attribute('aDead', 'vec3') : vec3(0, 0.5, 0)))();
    const wood = bare.bareWood(maps, uv0.mul(1 / c.deadTile), P, story, seed); if (wood.nrm) wood.nrm = relief(wood.nrm);
    const both = bare.barkOnWood({ rgb, h, mean: max(luminance(texture(maps.map, uv0).level(10).rgb), 1e-3), nrm, rgh }, wood, uv0, story, seed);
    rgb = both.rgb; nrm = both.nrm; rgh = both.rgh;
  }
  // variation over metres: value, and a drift between cool grey and warm
  const m1 = mx_fractal_noise_float(P.div(c.macroScale).add(seed.mul(0.37)), 2, 2.0, 0.5, 1.0);
  const m2 = mx_noise_float(P.div(c.macroScale * 1.7).add(seed.mul(0.71)).add(vec3(5.3, 1.7, 9.1)));
  rgb = rgb.mul(float(1).add(m1.mul(c.macro * 2))).mul(mix(vec3(0.94, 0.97, 1.03), vec3(1.05, 1.0, 0.93), m2.mul(0.5).add(0.5)));
  // grime and splashed soil at the foot, its top edge broken
  if (c.grime > 0) {
    const edge = c.grimeHeight * 0.6;
    const g = float(1).sub(smoothstep(0, c.grimeHeight, P.y.add(mx_noise_float(P.mul(3.1).add(seed)).mul(edge)))).mul(c.grime);
    rgb = mix(rgb, rgb.mul(vec3(0.55, 0.5, 0.45)).add(vec3(0.02, 0.014, 0.008)), g);
    rgh = mix(rgh, float(1), g.mul(0.5));
  }
  // moss: up-facing and turned from the sun, low on the trunk, in clumps, into the crevices first (a crevice is darker
  // than the tile's own mean, read from its smallest mip, so a dark bark is not all crevice)
  if (c.moss > 0) {
    const up = normalWorld.y;
    const sunH = normalize(vec3(sun.x, 0, sun.z).add(vec3(1e-4, 0, 0)));
    const shade = float(1).sub(max(dot(normalWorld, sunH), 0));
    const low = float(1).sub(smoothstep(c.mossHeight * 0.4, c.mossHeight * 2, P.y));
    const clumps = mx_fractal_noise_float(P.mul(2.3).add(seed), 4, 2.0, 0.55, 1.0);
    const reach = clumps.mul(0.7).add(up.mul(0.45)).add(shade.mul(0.3)).add(low.mul(0.55)).sub(1.05 - c.moss * 0.9);
    const hMean = max(luminance(texture(maps.map, uv0).level(10).rgb), 1e-3);
    let stand = reach.mul(6).add(float(1).sub(h.div(hMean)).mul(1.2)); // (above 0: moss)
    // cushions from dark to yellow-green, and in them every shoot as it was scanned: the tallest hold out farthest at the edge of a patch, and it keeps the light from the bark round it
    const tone = mx_fractal_noise_float(P.mul(9).add(seed), 2, 2.0, 0.5, 1.0).mul(0.8).add(0.5).clamp(0, 1);
    let moss = mix(vec3(...c.mossColor), vec3(...c.mossLight), tone), lie = nrm && vec3(0.5, 0.5, 1).add(nrm.sub(0.5).mul(0.4)), holds = 0.7;
    if (maps.moss) {
      const at = uv0.mul(c.mossTile ?? 1), shoot = texture(maps.moss, at), e = 1 / 512, next = (x, y) => shoot.a.sub(texture(maps.moss, at.add(vec2(x, y))).a);
      stand = stand.add(shoot.a.mul(1.7).sub(1.5)); rgb = rgb.mul(smoothstep(-0.9, 0.1, stand).mul(-0.4).add(1));
      moss = moss.mul(shoot.rgb.div(max(texture(maps.moss, at).level(10).rgb, 0.01))).mul(mix(float(0.55), float(1.15), shoot.a)); if (lie) lie = vec3(vec2(next(e, 0), next(0, e)).mul(1.3).add(0.5), 1); holds = 1;
    } else moss = moss.mul(mx_noise_float(P.mul(57).add(seed)).mul(0.3).add(1));
    const mm = maps.moss ? smoothstep(0, 0.35, stand) : clamp(stand, 0, 1);
    rgb = mix(rgb, moss, mm);
    rgh = mix(rgh, float(0.92), mm);
    if (nrm) nrm = mix(nrm, lie, mm.mul(holds));
  }
  // dust settled on the faces that look up
  if (c.dust > 0) {
    const d = smoothstep(0.15, 0.85, normalWorld.y).mul(mx_noise_float(P.mul(1.7).add(seed)).mul(0.3).add(0.7)).mul(c.dust);
    rgb = mix(rgb, vec3(...c.dustColor), d.mul(0.55));
    rgh = mix(rgh, float(1), d.mul(0.4));
  }
  return { colorNode: vec3(rgb), normalNode: nrm ? normalMap(nrm) : null, roughnessNode: rgh };
}

const HEAD_TILE = 0.36; // metres along the shoot

/**
 * The bark of a plant with a skirt: { colorNode, normalNode, roughnessNode, aoNode }. aCover (dichotomous.js buildMergedMesh, coverOf) says what covers it:
 *   1  dead leaves: under them lie older ones, so there the stem wears the THATCH map;
 *   2  a green head: the feet of the living leaves, one over the other (maps.head ..., a tile that goes once
 *      round the stem, scripts/texture/joshua_leaf_bases.py), so that from the side green closes over the shoot;
 *   0  nothing: the lower trunk, its own bark.
 * The edges are ragged, the bark's ridges coming through first.
 * @param maps  { map, normalMap, thatch, thatchNormal, head, headNormal, headRoughness }: the bark, and what is there of the others
 * @param of    { greenTint, dryness: the living leaves' colour and how far they have dried, as nodes; down: reliefOf }
 */
export function thatchNodes(maps, { greenTint = null, dryness = null, down = false } = {}) {
  const bark = texture(maps.map), thatch = texture(maps.thatch), relief = reliefOf(down);
  const cover = attribute('aCover', 'vec3'), share = cover.x.min(1), inHead = smoothstep(1.35, 1.65, cover.x), at = vec2(cover.y, cover.z.div(-HEAD_TILE));
  const head = (map) => (map ? texture(map, at) : null), living = (head(maps.head)?.rgb ?? vec3(0.115, 0.135, 0.06)).mul(greenTint ?? 1);
  const green = dryness ? mix(living, thatch.rgb.mul(0.8), dryness.mul(2).min(1)) : living; // (dries with the leaves)
  const m = smoothstep(0.35, 0.65, share.add(luminance(thatch.rgb).sub(luminance(bark.rgb)).mul(0.6)).add(mx_noise_float(attribute('position', 'vec3').mul(9)).mul(0.18)).mul(1.4).sub(0.2)).mul(step(0.004, share));
  const blend = (b, th, h) => { const under = mix(b, th, m); return h ? mix(under, h, inHead) : under; };
  // Dead bark and dead leaves are rough all over, a little less where they are pale and worn: no picture of their own for
  // that. (A page may give a material no more than 16, and a host's weather wants some of them.)
  const worn = (c) => float(0.97).sub(luminance(c).max(1e-4).sqrt().mul(0.14));
  return {
    colorNode: blend(bark.rgb, thatch.rgb.mul(0.72), green), // (deep between the dead leaves: darker than the thatch in the open)
    roughnessNode: blend(worn(bark.rgb), worn(thatch.rgb), head(maps.headRoughness)?.r),
    normalNode: maps.normalMap && maps.thatchNormal ? normalMap(relief(blend(texture(maps.normalMap).rgb, texture(maps.thatchNormal).rgb, head(maps.headNormal)?.rgb))) : null,
    aoNode: blend(float(1), float(0.55), float(0.85)),
  };
}
