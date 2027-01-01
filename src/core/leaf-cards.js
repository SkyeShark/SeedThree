// Foliage as instanced single-leaf cards, placed the way Blender Sapling / ez-tree
// do it: one quad PER LEAF, anchored at its BASE EDGE on the actual branch
// centerline, oriented by the branch's local frame, tilted off the branch by a
// down-angle, spun around the branch by a phyllotactic angle, and gently bent
// toward light. Base-anchoring is what makes leaves read as attached to the twig
// instead of floating clusters.
//
// Lighting: dome/spherical normals (normal blended toward the outward direction
// from the canopy centre) so foliage shades as a soft volume, not flat cards.

import {
  BufferGeometry, BufferAttribute, InstancedBufferAttribute, InstancedMesh, MeshSSSNodeMaterial,
  Matrix4, Quaternion, Vector3, Color, DoubleSide,
} from 'three/webgpu';
import { positionWorld, normalView, normalLocal, mix, normalize, uniform, texture, attribute, float, normalMap, cameraViewMatrix, vec3, vec4, luminance, color, Fn, uv, fwidth, log2, max, interleavedGradientNoise, screenCoordinate, materialAlphaTest, materialRoughness, subBuild, smoothstep, varying, modelWorldMatrix, cameraPosition, sign, dot, abs, positionViewDirection } from 'three/tsl';
import { drawByShare, texelsInPixel } from './by-share.js';
import { foliageWindPosition, inBake, WIND_DIR } from './wind.js';
import { lightLeaves, TRANSMIT } from './leaf-light.js';
import { readInside, readWithin } from './inside.js';
import { woodPieces } from './on-wood.js';
import { Rng } from './rng.js';
import { buildWillowCurtains } from './willow-curtains.js';

// Per-instance random "thickness" (0.4–1) so leaves don't all transmit identically
// when backlit — the key fix for uniform-glow (Unreal PerInstanceRandom style).
export function addThicknessAttribute(geo, count, rng) {
  const thick = new Float32Array(count);
  for (let i = 0; i < count; i++) thick[i] = 0.4 + rng.next() * 0.6;
  geo.setAttribute('aThickness', new InstancedBufferAttribute(thick, 1));
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const GOLDEN = (137.5 * Math.PI) / 180;

// Base-anchored leaf quad(s): base edge at y=0, tip at y=1, width along x, normal +Z.
// Hanging sprays still extend along local +Y (so flutter grows away from their
// attachment), but reverse V: the authored vine attaches at the IMAGE TOP.
// `quads=2` adds a second quad rotated 90° about the length axis for volume.
// `uvRect` [u0,v0,u1,v1] maps the card onto ONE piece of a leaf ATLAS (leaf +
// fruit skin + flowers in one texture; see scripts/texture/compose-leaf-atlas.mjs).
// null = the whole texture (default).
// `blade` { fold, curl, rows } bends the card like a leaf (below), for the near rung: one card, its +Z side up.
// A flat card, but its normals are a bent leaf's: its halves stand up from the midrib by some fourteen degrees, and it droops from stalk to tip by twice eighteen.
// Lit as flat it mirrored the sun all at once and flashed like a piece of paper; so the light runs over it, for no triangle more.
const BENT = [Math.sin((14 * Math.PI) / 180), Math.sin((18 * Math.PI) / 180)];

function makeLeafGeometry(quads = 2, topAnchored = false, uvRect = null, blade = null) {
  if (quads === HALF) return triangleGeometry(uvRect ?? [0, 0, 1, 1]);
  if (blade && quads === 1 && !topAnchored) return bladeGeometry(uvRect ?? [0, 0, 1, 1], blade);
  const positions = [], normals = [], uvs = [], indices = [];
  const base = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
  // v = y so the leaf's petiole (image bottom) sits at the quad base (the twig).
  let uv = topAnchored
    ? [[0, 1], [1, 1], [1, 0], [0, 0]]
    : [[0, 0], [1, 0], [1, 1], [0, 1]];
  if (uvRect) {
    const [u0, v0, u1, v1] = uvRect;
    uv = uv.map(([u, v]) => [u0 + u * (u1 - u0), v0 + v * (v1 - v0)]);
  }
  let b = 0;
  for (let q = 0; q < quads; q++) {
    const a = (q * Math.PI) / quads; // 0, 90°, ...
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let i = 0; i < 4; i++) {
      const [x, y] = base[i];
      positions.push(x * ca, y, x * sa);   // rotate quad about its length (Y) axis
      if (quads === 1 && !topAnchored) { const n = [-2 * x * BENT[0], (2 * y - 1) * BENT[1], 1], l = Math.hypot(...n); normals.push(...n.map((v) => v / l)); } else normals.push(-sa, 0, ca);
      uvs.push(uv[i][0], uv[i][1]);
    }
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
    b += 4;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  g.setIndex(indices);
  return g;
}

// A shoot as one triangle, its foot below and its tip above: a picture of several leaves on a stalk leaves the upper corners of its card nearly empty (`pictures[].cover`: how much of it is leaf), and what little stands
// there is given for twice as many shoots.
const HALF = 0.5;
/** Whether a species' leaf pictures are such shoots. */
export const oneTriangle = (foliage) => !!foliage?.pictures?.length && foliage.quads === 1 && foliage.pictures.every((p) => p.cover > 0 && p.cover < 0.46);
function triangleGeometry([u0, v0, u1, v1]) {
  const g = new BufferGeometry(), at = [[-0.5, 0], [0.5, 0], [0, 1]], n = ([x, y]) => { const v = [-2 * x * BENT[0], (2 * y - 1) * BENT[1], 1], l = Math.hypot(...v); return v.map((c) => c / l); };
  g.setAttribute('position', new BufferAttribute(new Float32Array(at.flatMap(([x, y]) => [x, y, 0])), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(at.flatMap(n)), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(at.flatMap(([x, y]) => [u0 + (x + 0.5) * (u1 - u0), v0 + y * (v1 - v0)])), 2)); g.setIndex([0, 1, 2]); return g;
}

// A leaf that is not flat: its halves stand up from the midrib by `fold` degrees, and it curves down by `curl` degrees from its
// stalk to its tip, over `rows` rows. Seen edge-on it still shows a leaf where a flat card shows a line; four triangles a row.
// `kite`: only two triangles, that meet along the midrib: foot, tip and a corner to either side, so far up (share of its height). For
// small leaves by the thousand; their picture leaves room for it round each (scripts/texture/leaf_seasons.py `kite`).
function bladeGeometry([u0, v0, u1, v1], { fold = 14, curl = 24, rows = 2, kite = 0 }) {
  const f = (fold * Math.PI) / 180, bend = Math.max(1e-3, (curl * Math.PI) / 180), P = [], N = [], UV = [], I = [];
  const row = (t, sides) => {
    const a = bend * t, y = Math.sin(a) / bend, z = -(1 - Math.cos(a)) / bend, ny = Math.sin(a), nz = Math.cos(a);
    for (const side of sides) {
      const up = Math.abs(side) * 0.5 * Math.sin(f);
      P.push(side * 0.5 * Math.cos(f), y + up * ny, z + up * nz);
      N.push(-side * Math.sin(f), ny * Math.cos(side * f), nz * Math.cos(side * f));
      UV.push(u0 + (side * 0.5 + 0.5) * (u1 - u0), v0 + t * (v1 - v0));
    }
  };
  if (kite) { row(0, [0]); row(kite, [1]); row(1, [0]); row(kite, [-1]); I.push(0, 1, 2, 0, 2, 3); }
  else for (let r = 0; r <= rows; r++) {
    row(r / rows, [-1, 0, 1]);
    if (r) for (const c of [0, 1]) { const b = (r - 1) * 3 + c; I.push(b, b + 1, b + 4, b, b + 4, b + 3); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(UV), 2));
  g.setIndex(I);
  return g;
}

// How much of a leaf's own face its shading takes, beside the crown's dome: close by, and from 40 m on (as much as the twig
// cards take of the leaves they picture).
const OWN_FACE = [0.6, 0.3];
const EDGE = [0.05, 0.24]; // the sine of the angle between a shoot's card and the line of sight where it is gone, and where it is whole (foliage.edge: a species' own)

const DEFAULTS = {
  leavesPerBranch: 14,
  size: 0.55,           // leaf length (m)
  sizeVar: 0.3,
  widthRatio: 0.62,     // leaf width / length
  taper: 0.35,          // shrink toward the branch tip (0..1)
  startFrac: 0.1,       // start foliating this far along the branch
  downAngle: 52,        // leaf pitch off the branch (deg) — always forward of the tangent
  downAngleV: 18,
  downAngleEnd: null,   // its pitch at the shoot's end, where another (deg): a pine's tuft opens from sideways to straight ahead
  droop: 22,            // gravity droop toward the ground (deg) — FloraSynth-style sag; 180: they hang plumb; negative: shoots that turn up to the sky
  droopV: 12,
  bend: 0,             // 0..1 bend toward light; >0 can rake leaves back toward the base
  level: 0,            // 0..1 two ranks left and right of the twig, blades turned level by this share of the way: the
                       // shelves of a beech, a hornbeam, a lime (0: a spiral round the twig)
  roundFrom: 90,       // ...but on a twig that rises steeper than this (degrees) they stand all round it
  vary: 0.14,          // how much leaves differ in lightness, and with it in hue
  underside: 0.3,     // 0..1 how much paler and duller they are beneath
  crowd: 0,            // 0 even along the shoot; more gathers the leaves toward its end (an oak's bunches: 1 to 2)
  apart: false,        // the sheet holds pictures of other colours beside these (a leaf's seasons): no pixel reads across
  pictures: null,      // several pictures for one pile: [{ uv, widthRatio, size, share }, ...], pieces of the leaf atlas. Each
                       // leaf takes one at random by its `share` (1), every second one mirrored; `size` is a piece's real
                       // length against `size` above (1). One draw call a picture (splitPictures)
  whorlSize: 1,        // >1 groups leaves at one node (opposite leaves use 2); 'all': one ring of all a twig has (the lobes of an umbrella leaf)
  rotate: 90,          // degrees advanced between successive whorl planes
  rotateV: 0,
  quads: 2,
  blade: null,         // { fold, curl, rows }: leaves bent instead of flat cards on the near rung (bladeGeometry), for large leaves
                       // and few of them; single cards only (quads 1)
  tint: 0x88a24a,
  flutterScale: 1,
  windFloor: 0,        // the least a leaf's foot moves: at the ground nothing moves, and what does not move does not flutter either (a fern's fronds)
  alphaTest: 0.4,
  many: false,          // each picture holds a hundred small leaves or thread-thin twigs of every lean: lit as many (leaf-light.js), not as one leaf
  fine: false,          // needles: drawn by the share of a pixel they cover (by-share.js), so that a spray stays a spray
                        // where its needles are finer than a pixel. Cut at alphaTest it closed to a lobed leaf. A number:
                        // how many needles stand one behind the other. A picture shows a shoot's flat, but they stand all
                        // round it, and far away what shows is how much of the light they stop
  trunkClearRadius: 0, // >0: cull leaves whose anchor sits within this radius of the
                       // trunk axis — removes the occluded on-trunk leaves that pile
                       // into a "bundle" hugging the lower trunk (per-species opt-in)
  domeStrength: 0.45,   // canopy-volume hint; balances flat-card shadowing vs washout
  lengthScaled: 0,      // 0: every terminal stem carries leavesPerBranch; 1: in proportion to its length, so leaves sit
                        // evenly along every shoot (see leavesPerStem); fractions blend the two
  // SpeedTree-style cluster sprays (far fewer instances than single leaves,
  // placed with the same leaf grammar — see buildFoliage).
  mode: 'leaves',        // 'leaves' | 'clusters' | 'hangingSprays'
  clustersPerBranch: 3,
  clusterSize: 1.3,      // spray card span (m) ≈ a terminal branch's leafy run
  clusterSizeVar: 0.3,
  clusterQuads: 2,       // crossed base-anchored planes per spray
};

const stemLength = (s) => {
  if (s.fullLength > 0) return s.fullLength; // (a farther level straightens a stem and so shortens it a little: its leaves are counted on the whole one)
  if (Number.isFinite(s.length) && s.length > 0) return s.length;
  let arc = 0;
  for (let j = 1; j < s.points.length; j++) arc += s.points[j].distanceTo(s.points[j - 1]);
  return arc;
};

/** The length lengthScaled foliage measures each stem against: the tree's longest tenth of its terminal stems. */
export function leafLengthRef(stems) {
  const sorted = stems.map(stemLength).sort((a, b) => a - b);
  return Math.max(1e-4, sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] ?? 0);
}

// Leaves on each terminal stem when foliage.lengthScaled > 0: leavesPerBranch on a stem as long as the tree's longest
// tenth (at most 1.5x that on longer ones), fewer on shorter ones, rounded by a low-discrepancy sequence so the total
// stays true. A fixed count per stem crowds the short shoots that gather at a dome's top, or on a stub, into dense
// balls of leaves. Returns null when off (every stem gets leavesPerBranch, the legacy placement).
// c.lengthRef (> 0) is that reference taken from the whole tree, for a caller that grows a few of its stems on their
// own (the LOD card bake grows one exemplar twig at a time; measured against itself, every twig would count as one of
// the tree's longest and carry the full leavesPerBranch).
function leavesPerStem(stems, c) {
  const k = Math.max(0, Math.min(1, Number(c.lengthScaled) || 0));
  if (!(k > 0)) return null;
  const lens = stems.map(stemLength);
  const ref = c.lengthRef > 0 ? c.lengthRef : leafLengthRef(stems);
  const golden = 0.6180339887498949;
  return lens.map((len, i) => {
    const want = c.leavesPerBranch * ((1 - k) + k * Math.min(1.5, len / ref));
    const whole = Math.floor(want);
    return whole + ((((i + 1) * golden) % 1) < want - whole ? 1 : 0);
  });
}

/** A leaf's colour toward another by a share of the way, as light as it was (the panel's tint, on leaves and twig cards alike). */
export const recoloured = (base, toward, amount) => mix(base, toward.mul(luminance(base).div(luminance(toward).max(0.08))).clamp(0, 1), amount);

/**
 * @param {Array} terminalStems  deepest-level stems (each has .points and .orients)
 * @param {object} assets  { leafTexture }
 * @param {object} cfg
 * @param {import('./rng.js').Rng} rng
 */
// Foliage material is created ONCE per species and reused across rebuilds, so
// editing tree shape never recreates the node material (which would force a
// WebGPU pipeline recompile and blink the leaves out). The canopy-centre uniform
// for the dome normals is updated per rebuild instead.
export function makeFoliageMaterial(assets, cfg) {
  const c = { ...DEFAULTS, ...cfg };
  // Cluster mode is only the no-bakes fallback now (LOD cards bake from LOD0),
  // so it simply reuses the single-leaf map set.
  const tex = assets.leafTexture;
  const texNormal = assets.leafNormal;
  const texRoughness = assets.leafRoughness;
  const texTranslucency = assets.leafTranslucency;
  const mat = new MeshSSSNodeMaterial({
    map: tex ?? null,
    color: new Color(c.tint),
    roughness: 0.82, metalness: 0.0,
    side: DoubleSide,
    alphaTest: tex ? c.alphaTest : 0,
    transparent: false,
  });
  readInside(mat); // (a leaf a pixel wide keeps to its own picture)
  const cell = c.apart && c.pictures?.[0]?.uv, own = (map) => (cell ? readWithin(map, [cell[2] - cell[0], cell[3] - cell[1]]) : texture(map));
  if (texNormal) mat.normalMap = texNormal; // also exports to glTF
  // what these nodes do that a glTF material can't say, for the engine pack (engine-materials.js); not enumerable: no glTF extra
  const drawn = { shadowCut: c.shadowAlphaCut, shadowFloor: c.selfShadowFloor };
  Object.defineProperty(mat.userData, 'drawn', { value: drawn });
  if (cell) drawn.columns = { n: Math.round(1 / (cell[2] - cell[0] + 2 * cell[0])), top: cell[1] + cell[3] }; // (for the engine pack: engine-materials.js onlyWorn)
  if (texRoughness) { mat.roughnessMap = texRoughness; mat.roughness = 1.0; }

  // Tint as a luminance-preserving COLORIZE (not a multiply/overlay). The base is
  // the texture × the species' subtle baseline tint (default look preserved); the
  // user tint interpolates the base's color toward `tintNode` by `tintAmount`,
  // keeping the leaf's own light/dark detail via its luminance. amount 0 = raw
  // texture; amount 1 = fully recolored (e.g. green → autumn red without going
  // muddy). The ×1.7 lifts the mid-luminance recolor so a saturated tint doesn't
  // darken the canopy. Live-editable via the returned uniforms.
  const tintNode = uniform(new Color(cfg.leafColorize ?? 0xffffff));
  const tintAmount = uniform(cfg.leafTintAmount ?? 0);
  if (tex) {
    const texel = own(tex);
    // Baseline species tint, in linear light like the sampled texture (three's Color holds a hex colour linear already:
    // converted once more, as it was, it darkened every leaf by a quarter and yellowed it, and the .glb looked different)
    const tl = new Color(c.tint);
    const base = texel.rgb.mul(vec3(tl.r, tl.g, tl.b));
    // Luminance-PRESERVING colorize: scale the tint so the recolored leaf keeps the
    // base's own brightness (recolor luminance == base luminance), then interpolate.
    // Dividing by the tint's luminance is what stops a dark/saturated tint (e.g. red,
    // luminance ~0.2) from crushing the whole canopy to black — it only swaps hue.
    mat.colorNode = recoloured(base, tintNode, tintAmount);
    drawn.tint = { base: tl, toward: tintNode, amount: tintAmount };
    // Overriding colorNode detaches the map from the alpha path, so restore the
    // cutout explicitly: opacity = the leaf texture's alpha (alphaTest still clips it).
    mat.opacityNode = texel.a;
  }

  const centerUniform = uniform(new Vector3());
  // Up-biased canopy dome: no foliage normal ever points down (down-facing
  // normals sample the dark ground hemisphere → pitch-black lower canopy).
  let domeWorld = normalize(positionWorld.sub(centerUniform)).add(vec3(0, 0.45, 0));
  if (c.mode === 'fronds' || c.skirted) {
    // A palm's dead skirt hangs metres below the crown's dome centre, where the dome points at the ground and the
    // skirt shaded black. Its leaflets (aSkirt = 1, frond-builder.js) face out from the trunk axis at their own
    // height instead, which is also the normal the frond builder writes for engines.
    const axis = vec3(centerUniform.x, positionWorld.y, centerUniform.z);
    const outward = normalize(positionWorld.sub(axis).add(vec3(1e-4, 0, 0))).add(vec3(0, 0.45, 0));
    // (the far rung, whose copies fill a grove, keeps it beside each point's sway: eight buffers are all a device takes, tree.js)
    const skirt = Fn((_, builder) => (builder.geometry.getAttribute('aSkirt') ? attribute('aSkirt', 'float') : attribute('aWind', 'vec2').y));
    domeWorld = mix(domeWorld, outward, skirt());
  }
  // Foliage shades PURELY by canopy-dome position + per-pixel leaf relief.
  // Any geometric-card-normal share lets crossed neighbors disagree (one card
  // lit, its intersecting partner dark — the crosshatch bug), so the card
  // orientation must contribute nothing:
  //  - dome: WORLD vector → view via cameraViewMatrix (immune to instance spin;
  //    transformNormalToView would rotate it per leaf)
  //  - relief: the normal map's DELTA from the flat card normal, added on top —
  //    orientation cancels out, veins/quilting survive
  // And each leaf's own face: its blade's normal (aThickness.yzw, the same for both of its crossed cards, so they never disagree),
  // on the side that looks out of the crown. With the dome alone every leaf took the light alike: up close a crown was a flat pale
  // sheet, and its sheen one white patch. From afar, where a leaf is a pixel, less of it, or the crown would glitter.
  const single = c.mode === 'leaves' || c.mode === 'clusters', knowsItsFace = (builder) => builder.geometry.getAttribute('aThickness')?.itemSize === 4;
  // (a bent blade's own surface where there is one; a bake pictures leaves as crossed cards, which must not disagree)
  const bent = !!c.blade || (c.mode === 'clusters' ? c.clusterQuads : c.quads) === 1, plane = () => attribute('aThickness', 'vec4').yzw; // (a single card's normals are a bent leaf's: makeLeafGeometry)
  const faceWorld = varying(modelWorldMatrix.mul(vec4(bent ? mix(normalLocal, plane(), inBake) : plane(), 0)).xyz), faceView = () => cameraViewMatrix.mul(vec4(faceWorld, 0)).xyz.normalize();
  const upperSide = (dome) => { const face = faceWorld.normalize(); return face.mul(sign(dot(face, dome))); };
  // (1 close by, where each leaf takes the light by its own lean, to 0 where it is a pixel)
  const near = smoothstep(8, 40, positionWorld.sub(cameraPosition).length()).oneMinus().mul(inBake.oneMinus());
  // No two leaves are alike: lighter and darker, warmer and cooler (foliage.vary). And a leaf is paler and duller beneath
  // (foliage.underside): from below, and wherever the crown turns a leaf over, that side shows.
  if (tex && single && (c.vary > 0 || c.underside > 0)) {
    const seenFromBelow = () => smoothstep(-0.12, 0.12, dot(upperSide(normalize(domeWorld)), cameraPosition.sub(positionWorld).normalize())).oneMinus();
    const colour = mat.colorNode, rough = c.fine || c.many ? materialRoughness : mix(max(materialRoughness, 0.7), materialRoughness, near); // (from afar a waxy leaf is a pixel: its glint, spread over all its neighbours' leans)
    mat.colorNode = Fn((_, builder) => {
      if (!knowsItsFace(builder)) return vec3(colour);
      const own = attribute('aThickness', 'vec4').x.sub(0.4).div(0.6), warm = own.mul(7.31).fract();
      const leaf = vec3(colour).mul(own.sub(0.5).mul(2 * c.vary).add(1)).mul(mix(vec3(1), mix(vec3(1.07, 1, 0.86), vec3(0.93, 1, 1.1), warm), Math.min(1, c.vary * 6))).toVar();
      return mix(leaf, mix(leaf, vec3(luminance(leaf)), 0.3).mul(1.3), seenFromBelow().mul(c.underside));
    })();
    mat.roughnessNode = Fn((_, builder) => (knowsItsFace(builder) ? mix(rough, float(0.95), seenFromBelow().mul(c.underside)) : rough))();
  }
  const domeView = cameraViewMatrix.mul(vec4(domeWorld, 0)).xyz.normalize();
  const relief = texNormal ? normalMap(texture(texNormal)).sub(normalView) : float(0);
  // the side of a leaf that the viewer sees, its veins on it (read by the light as well: leaf-light.js lightLeaves)
  const blade = () => { const face = faceView(); return face.mul(sign(dot(face, positionViewDirection))); }, leafSide = () => blade().add(relief.mul(0.9)).normalize();
  mat.normalNode = Fn((_, builder) => (single && knowsItsFace(builder) ? domeView.add(leafSide().mul(c.fine || c.many ? float(OWN_FACE[1]) : mix(float(OWN_FACE[1]), float(OWN_FACE[0]), near))).normalize() : normalize(domeView.add(relief.mul(0.9)))))();
  if (c.atlasFruit) {
    // Atlas fruit (fruit.js makeAtlasFruitGeometry) shares this material (no
    // separate fruit material). Fruit is SOLID geometry: it carries a
    // per-vertex aThickness of 0 (leaf cards draw 0.4–1 per instance), which
    // selects its true geometric normal instead of the canopy dome — and zeroes
    // its SSS transmission (thickness colour ∝ aThickness) and flutter.
    const solid = float(1).sub(attribute('aThickness', 'vec4').x.mul(20).clamp(0, 1));
    mat.normalNode = normalize(mix(mat.normalNode, normalView, solid));
  }
  // Willow curtains are one tree-space merged mesh. Their per-ring sway bends
  // the long vines; instanced-leaf local-Y flutter is intentionally disabled.
  // Palm fronds are one merged, atlas-mapped mesh too (frond-builder.js).
  mat.positionNode = foliageWindPosition(c.mode !== 'willowCurtains' && c.mode !== 'fronds', c.flutterScale);
  // Backlit translucency (Barré-Brisebois SSS) — leaves glow when lit from behind,
  // which is what makes foliage read as living leaves instead of flat albedo cards.
  // Backlit transmission = (per-texel translucency map) × (per-instance random) ×
  // desaturated transmitted green. The per-instance term is what breaks the
  // "every leaf glows the same" look; ambient=0 removes the flat glow floor.
  // (Engine-translucency research: Unreal Two-Sided Foliage / Barré-Brisebois.)
  // Backlit transmission color is SPECIES-configurable: the broadleaf default
  // is a leafy green, but grey-olive desert shrubs glow visibly green with it
  // (the "blackbrush turned green" bug) — they pass the muted values their
  // ground-scrub twins already use.
  const tr = c.transmit ?? TRANSMIT;
  const transmit = uniform(new Color().setRGB(tr[0], tr[1], tr[2]));
  // (the picture in its own colours: a grey one dims the species' transmit, a coloured one tints it, petals beside leaves)
  const perTexel = texTranslucency ? own(texTranslucency).rgb : float(1);
  mat.thicknessColorNode = perTexel.mul(attribute('aThickness', 'vec4').x).mul(transmit);
  lightLeaves(mat, (builder) => {
    if (!single || c.fine || c.many || !knowsItsFace(builder)) return null; // (a tuft of needles is many leaves of every lean, at any distance)
    const leaf = subBuild(leafSide(), 'NORMAL', 'vec3'), bare = subBuild(blade(), 'NORMAL', 'vec3'), fruit = c.atlasFruit ? attribute('aThickness', 'vec4').x.mul(20).clamp(0, 1) : null; // (fruit in the leaves' atlas is solid, lit by its own surface)
    return { near: fruit ? near.max(fruit.oneMinus()) : near, side: fruit ? mix(normalView, leaf, fruit).normalize() : leaf, blade: fruit ? mix(normalView, bare, fruit).normalize() : bare, out: domeView };
  });
  // Opt-in see-through crowns (tamarisk): a canopy of thread-thin branchlets
  // passes light, but alpha-tested cards cast shadow-map blobs at the coarse
  // mips, so the interior self-shadows into dark opaque cores.
  //  - selfShadowFloor: received shadow never darkens below this fraction.
  //  - shadowAlphaCut: only texels at least this opaque CAST shadow (sparser,
  //    speckled shadow instead of a solid card silhouette).
  // Both default off → every other species' material is unchanged.
  if (c.selfShadowFloor != null) {
    const floor = uniform(c.selfShadowFloor);
    mat.receivedShadowNode = Fn(([shadow]) => shadow.mul(float(1).sub(floor)).add(floor));
  }
  if (c.shadowAlphaCut != null && tex) {
    mat.maskShadowNode = texture(tex).a.greaterThan(uniform(c.shadowAlphaCut));
  }
  //  - alphaDitherMip: past this texture mip level the alpha test fades from
  //    the fixed cutoff to a screen-space dither, so a card of thread-thin
  //    branchlets covers ≈ its MEAN alpha at range (a fine haze) instead of the
  //    solid lobed silhouette its averaged far mips pass at a fixed cutoff.
  //    alphaDitherRange [lo, hi] = the dithered threshold's span (a lower hi
  //    keeps a far crown fuller: coverage ≈ min(1, alpha / hi)).
  //    Render-only: `alphaTest` stays the exported glTF MASK cutoff.
  // A whole shoot on one flat card is a long streak where it is seen on its edge, and no shoot is flat: turning there it thins
  // out, its cut rising until nothing passes. (Single leaves are thin on edge in life as well. The bakes picture crossed pairs.)
  const flatShoot = tex && single && (c.mode === 'clusters' ? c.clusterQuads : c.quads) === 1 && (c.mode === 'clusters' ? c.clusterSize : c.size) >= 0.25;
  const onEdge = Fn((_, builder) => { // 1: whole
    if (!knowsItsFace(builder)) return float(1);
    const card = cameraViewMatrix.mul(vec4(varying(modelWorldMatrix.mul(vec4(plane(), 0)).xyz), 0)).xyz.normalize();
    return smoothstep(...(c.edge ?? EDGE), abs(dot(card, positionViewDirection))).max(inBake);
  });
  // Needles (fine): by the share of a pixel they cover, once two of their picture's texels fall into one. The picture's
  // smaller levels hold plain means for them (coverage-mips.js).
  if (c.fine && tex) {
    const cutAt = uniform(c.alphaTest), fine = smoothstep(1.5, 4, texelsInPixel(tex)), a = texture(tex).a, deep = c.fine === true ? 1 : c.fine;
    const there = deep > 1 ? mix(a, a.oneMinus().pow(deep).oneMinus(), fine) : a;
    drawByShare(mat, { share: flatShoot ? there.mul(onEdge()) : there, card: attribute('aThickness', 'vec4').x, cut: cutAt, fine });
    Object.assign(mat.userData, { coverageCut: c.alphaTest, coverageCutNode: cutAt, needleDepth: deep }); // (an export's cut, and the slider's)
  }
  if (c.alphaDitherMip != null && tex) {
    const texels = uv().mul(float(tex.image?.width ?? 2048));
    const fw = fwidth(texels);
    const mip = log2(max(fw.x, fw.y).max(1e-4));
    const w = mip.sub(c.alphaDitherMip).clamp(0, 1);
    const [lo, hi] = c.alphaDitherRange ?? [0.05, 0.95];
    const dither = interleavedGradientNoise(screenCoordinate.xy).mul(hi - lo).add(lo);
    mat.alphaTestNode = mix(materialAlphaTest, dither, w); // near: the live Alpha-test slider
    drawn.haze = { level: c.alphaDitherMip, range: [lo, hi] };
  }
  if (flatShoot && !c.fine) mat.alphaTestNode = mix(float(1.01), mat.alphaTestNode ?? materialAlphaTest, onEdge());
  // (and what a web page needs to draw these leaves as they are drawn here: web-glb.js)
  Object.assign(drawn, {
    center: centerUniform, many: !single || !!c.fine || !!c.many, sheet: !single, domed: c.mode === 'fronds', solids: !!c.atlasFruit, edge: flatShoot ? c.edge ?? EDGE : null,
    vary: tex && single ? c.vary : 0, underside: tex && single ? c.underside : 0, flutter: c.mode === 'willowCurtains' || c.mode === 'fronds' ? 0 : c.flutterScale,
  });
  // Carry the translucency data for glTF export: our live SSS is a custom TSL node
  // that GLTFExporter can't serialize, so the export-glb plugin reads this to write
  // the standard KHR_materials_diffuse_transmission extension (leaf transmission).
  mat.userData.gltfDiffuseTransmission = {
    factor: 1.0,
    color: tr,
    map: texTranslucency ?? null,
  };
  // GLB export: write the dome-normal cards single-sided with both windings
  // (export-glb.js singleSidedCards) — opt-in per species (foliage.singleSidedExport).
  if (c.singleSidedExport) mat.userData.exportSingleSided = true;
  return { material: mat, centerUniform, tintNode, tintAmount };
}

// ---- leaves and thick wood ----
// A card is a flat picture of a leafy branchlet half a metre long and more; one that ran through a bough cut it, to the eye, into logs. thickWood is where the
// boughs are, on a grid; turnFromWood turns a card that meets one about its own twig until it is clear of it, or, where every side is taken, ends it before the bough.
const WOOD_CELL = 0.5, woodKey = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);

/** Where the wood of `stems` is thicker than `from` (its radius, m), for buildFoliage's `wood`. */
export function thickWood(stems, from = 0.025) {
  const runs = [], cells = new Map();
  for (const s of stems) for (let i = 1; i < s.points.length; i++) {
    const a = s.points[i - 1], b = s.points[i], ra = s.radii[i - 1], rb = s.radii[i], r = Math.max(ra, rb); if (r < from) continue;
    const id = runs.push({ s, a, ab: new Vector3().subVectors(b, a), ra, rb }) - 1, lo = (p, q) => Math.floor((Math.min(p, q) - r) / WOOD_CELL), hi = (p, q) => Math.floor((Math.max(p, q) + r) / WOOD_CELL);
    for (let x = lo(a.x, b.x); x <= hi(a.x, b.x); x++) for (let y = lo(a.y, b.y); y <= hi(a.y, b.y); y++) for (let z = lo(a.z, b.z); z <= hi(a.z, b.z); z++) { const k = woodKey(x, y, z), list = cells.get(k); if (list) list.push(id); else cells.set(k, [id]); }
  }
  return runs.length ? { runs, cells } : null;
}

const _wp = new Vector3(), _wd = new Vector3(), _wx = new Vector3(), _wy = new Vector3(), _wq = new Quaternion(), _wb = new Quaternion(), TURNS = [55, -55, 110, -110, 180].map((d) => (d * Math.PI) / 180);
/** How far along a card (0..1 of its length) it is free of thick wood other than its own twig's: 1, all of it. */
function freeOfWood({ runs, cells }, pos, q, wide, long, own) {
  _wx.set(wide, 0, 0).applyQuaternion(q); _wy.set(0, long, 0).applyQuaternion(q);
  for (let k = 1; k <= 7; k++) {
    const v = k / 7.4;
    for (let j = -1; j <= 1; j++) {
      _wp.copy(pos).addScaledVector(_wy, v).addScaledVector(_wx, j * 0.27);
      for (const id of cells.get(woodKey(Math.floor(_wp.x / WOOD_CELL), Math.floor(_wp.y / WOOD_CELL), Math.floor(_wp.z / WOOD_CELL))) ?? []) {
        const r = runs[id]; if (r.s === own) continue;
        const t = Math.min(1, Math.max(0, _wd.subVectors(_wp, r.a).dot(r.ab) / Math.max(1e-9, r.ab.lengthSq())));
        if (_wd.addScaledVector(r.ab, -t).length() < r.ra + (r.rb - r.ra) * t) return (k - 1) / 7.4;
      }
    }
  }
  return 1;
}
/** Turns `q` (a card on `stem` at `pos`, the twig running along `along`) clear of thick wood. Returns the share of its length it may keep. */
function turnFromWood(wood, pos, q, wide, long, along, own) {
  let free = freeOfWood(wood, pos, q, wide, long, own); if (free === 1) return 1;
  _wb.copy(q);
  for (const a of TURNS) { const f = freeOfWood(wood, pos, _wq.setFromAxisAngle(along, a).multiply(_wb), wide, long, own); if (f > free) { free = f; q.copy(_wq); if (f === 1) return 1; } }
  return free;
}

export function buildFoliage(terminalStems, cfg, stream, material, centerUniform) {
  let c = { ...DEFAULTS, ...cfg };
  const hangingSprays = c.mode === 'hangingSprays';
  const willowCurtains = c.mode === 'willowCurtains';
  if (c.mode === 'clusters') {
    // Cluster sprays ride the EXACT same placement grammar as single leaves —
    // same branch-frame anchoring, down-angle, phyllotaxy, droop — just fewer,
    // bigger cards. Placement parity is what keeps LOD1+ matching LOD0's
    // silhouette; the old free-floating rosette clumps read as a different tree.
    c = {
      ...c,
      leavesPerBranch: c.clustersPerBranch,
      size: c.clusterSize,
      sizeVar: c.clusterSizeVar,
      quads: c.clusterQuads,
      // Sprays cover the leafy zone, not the bare branch base — but a species
      // may pull them lower (desert shrubs sleeve foliage down their wands).
      startFrac: cfg.startFrac ?? 0.35,
      taper: 0.25,       // tip sprays only slightly smaller
      widthRatio: 1.0,   // the spray texture is square
    };
  }
  if (!terminalStems.length || c.leavesPerBranch <= 0) return null;

  const center = new Vector3();
  let minY = Infinity, maxY = -Infinity;
  for (const s of terminalStems) {
    center.add(s.points[s.points.length - 1]);
    for (const p of s.points) { minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  }
  const crownSpan = Math.max(0.5, maxY - minY);
  center.divideScalar(terminalStems.length);
  // Dome origin sits at the canopy BOTTOM (billboard-style). At the centroid,
  // every leaf below it gets a downward dome normal that no up-bias can save —
  // the black-underside bug.
  if (centerUniform) centerUniform.value.set(center.x, Math.min(minY - 0.5, center.y - 1), center.z);
  if (willowCurtains) {
    return buildWillowCurtains(terminalStems, c, stream, material);
  }

  const pictures = c.pictures?.length && !hangingSprays ? c.pictures : null;
  const { geo, blade, chord } = leafCard(c, pictures, hangingSprays);
  const perStem = hangingSprays ? null : leavesPerStem(terminalStems, c);
  const count = perStem ? perStem.reduce((a, b) => a + b, 0) : terminalStems.length * c.leavesPerBranch;
  const windBase = new Float32Array(count);     // twig wind weight at each leaf's anchor
  const windVec = new Float32Array(count * 3);  // wind heading in instance-local space
  const anchorPos = new Float32Array(count * 3); // anchor point in tree space (sway phase)
  const stemOf = new Int32Array(count);         // each leaf's stem (index into terminalStems): keepStemLeaves
  const picture = pictures ? new Uint8Array(count) : null; // each leaf's picture: splitPictures
  const shares = pictures ? pictures.map((p) => p.share ?? 1) : null, allShares = shares?.reduce((a, b) => a + b, 0);
  const ranked = Math.max(1e-4, Math.cos((Math.min(90, c.roundFrom) * Math.PI) / 180) ** 2);
  const crowded = c.crowd > 0 ? (t) => 1 - (1 - t) ** (1 + c.crowd) : (t) => t;
  const qInv = new Quaternion();
  const wv = new Vector3();
  const mesh = new InstancedMesh(geo, material, count);
  if (material?.userData?.byShare) mesh.userData.snowSoft = true; // (for a host's snow, snow.js: no alpha cut tells it that these are leaves)
  mesh.name = 'foliage';

  const m = new Matrix4();
  const q = new Quaternion();
  const qFrame = new Quaternion();
  const q1 = new Quaternion();
  const q2 = new Quaternion();
  const qb = new Quaternion();
  const pos = new Vector3();
  const scl = new Vector3();
  const n = new Vector3();
  const guide = new Vector3();
  const droopAxis = new Vector3();
  const along = new Vector3();

  const leafWhorlSize = c.whorlSize === 'all' ? Math.max(1, c.leavesPerBranch) : Math.max(1, Math.round(c.whorlSize ?? 1));
  const leafWhorlNodes = Math.ceil(c.leavesPerBranch / leafWhorlSize);
  const leafRotate = ((c.rotate ?? 90) * Math.PI) / 180;
  const leafRotateV = (Math.max(0, c.rotateV ?? 0) * Math.PI) / 180;

  let idx = 0;
  let stemIdx = -1, ownLot = 0;
  for (const stem of terminalStems) {
    stemIdx++;
    const rng = stem.key ? stream.own(stem.key) : stream; // (a plant whose shoots come and go with a dial, weber-penn.js `steady`: those that stay keep their leaves)
    const nLeaves = perStem ? perStem[stemIdx] : c.leavesPerBranch;
    const nWhorlNodes = perStem ? Math.ceil(nLeaves / leafWhorlSize) : leafWhorlNodes;
    const pts = stem.points, oris = stem.orients;
    const segN = pts.length - 1;
    let phyllo = rng.range(0, Math.PI * 2);
    let whorlFrac = 0;
    let whorlPlane = phyllo;

    if (hangingSprays) {
      // The terminal stem is an INVISIBLE GUIDE, not renderable wood: its base is
      // the vine attachment and its chord supplies the authored spray's direction
      // while its arc supplies length. The baker straightens that same arc, so
      // live and baked curtains now share an exact scale.
      guide.copy(pts[pts.length - 1]).sub(pts[0]);
      const chordLen = guide.length();
      if (chordLen < 1e-4) continue;
      guide.divideScalar(chordLen);
      const guideLen = Math.max(chordLen, stem.length ?? chordLen);
      q1.setFromUnitVectors(Y, guide);
      const sprays = Math.max(0, Math.round(c.leavesPerBranch));
      for (let i = 0; i < sprays; i++) {
        pos.copy(pts[0]);
        windBase[idx] = stem.winds?.[0] ?? 0.75;

        // Random axial roll varies the two baked faces without changing the guide
        // direction; both planes live in one geometry, so wind cannot tear the X.
        q2.setFromAxisAngle(Y, rng.range(0, Math.PI * 2));
        q.copy(q1).multiply(q2);
        let s = guideLen * c.size * Math.max(0.2, 1 + rng.vary(0, c.sizeVar));
        // Keep the small size variation from pushing curtain tips through ground.
        if (c.hangFloor != null && guide.y < -0.02) {
          s = Math.min(s, Math.max(0, (pos.y - c.hangFloor) / -guide.y));
        }
        if (s < 0.03) continue;
        scl.set(s * c.widthRatio, s, s);

        qInv.copy(q).invert();
        wv.copy(WIND_DIR).applyQuaternion(qInv);
        windVec[idx * 3] = (wv.x / scl.x) * windBase[idx];
        windVec[idx * 3 + 1] = (wv.y / scl.y) * windBase[idx];
        windVec[idx * 3 + 2] = (wv.z / scl.z) * windBase[idx];
        anchorPos[idx * 3] = pos.x;
        anchorPos[idx * 3 + 1] = pos.y;
        anchorPos[idx * 3 + 2] = pos.z;
        stemOf[idx] = stemIdx;
        m.compose(pos, q, scl);
        mesh.setMatrixAt(idx++, m);
      }
      continue;
    }

    for (let i = 0; i < nLeaves; i++) {
      const whorlSlot = i % leafWhorlSize;
      let frac;
      let leafRoll = phyllo;
      if (leafWhorlSize > 1) {
        const nodeIndex = Math.floor(i / leafWhorlSize);
        if (whorlSlot === 0) {
          whorlFrac = c.startFrac
            + (1 - c.startFrac) * crowded((nodeIndex + rng.next()) / nWhorlNodes);
          whorlPlane += leafRotate + rng.vary(0, leafRotateV);
        }
        frac = whorlFrac;
        leafRoll = whorlPlane + (Math.PI * 2 * whorlSlot) / leafWhorlSize;
      } else {
        // Keep the legacy path (and its exact RNG sequence) untouched.
        frac = c.startFrac + (1 - c.startFrac) * crowded((i + rng.next()) / nLeaves);
      }
      const fseg = Math.min(segN - 1, Math.floor(frac * segN));
      const ft = frac * segN - fseg;
      pos.copy(pts[fseg]).lerp(pts[fseg + 1], ft);
      // Drop leaves that anchor inside the bare trunk column — those pile into a
      // visible bundle on the thick LOWER trunk. TAPER the radius to 0 by ~65% up the
      // crown: near the top the "trunk" is just the thin leader and its short twigs sit
      // close to the axis, so a flat cull there strips the crown tip → a bare leader
      // spire poking out. Full clearance low, none high.
      if (c.trunkClearRadius > 0) {
        const hFrac = (pos.y - minY) / crownSpan;
        const effClear = c.trunkClearRadius * Math.max(0, 1 - hFrac / 0.65);
        if (effClear > 0 && Math.hypot(pos.x, pos.z) < effClear) continue;
      }
      qFrame.copy(oris[fseg]).slerp(oris[fseg + 1], ft); // branch frame: local +Y = tangent
      // twig's fork-continuous wind weight at this exact anchor point
      windBase[idx] = Math.max(c.windFloor ?? 0, stem.winds
        ? stem.winds[fseg] * (1 - ft) + stem.winds[fseg + 1] * ft
        : 0.9);

      // qLeaf = frame · phyllo(about tangent Y) · downAngle(about X)
      if (leafWhorlSize > 1) {
        q2.setFromAxisAngle(Y, leafRoll);
      } else {
        phyllo += GOLDEN + rng.vary(0, 0.3);
        let around = phyllo;
        if (c.level > 0) {
          // left, right, left ... in the level plane, however the twig's own frame has rolled
          n.set(0, 1, 0).applyQuaternion(qFrame); guide.crossVectors(UP, n);
          if (guide.lengthSq() > ranked) { guide.normalize().applyQuaternion(qb.copy(qFrame).invert()); around = Math.atan2(guide.x, guide.z) + (i % 2 ? Math.PI : 0) + rng.vary(0, 0.35); }
        }
        q2.setFromAxisAngle(Y, around);
      }
      if (c.seated) pos.addScaledVector(n.set(0, 0, 1).applyQuaternion(qb.copy(qFrame).multiply(q2)), 0.9 * (stem.radii[fseg] * (1 - ft) + stem.radii[fseg + 1] * ft)); // on the bark, not in the wood's middle
      const lean = c.downAngleEnd == null ? c.downAngle : c.downAngle + ((c.downAngleEnd - c.downAngle) * (frac - c.startFrac)) / Math.max(1e-6, 1 - c.startFrac);
      const down = (lean + rng.vary(0, c.downAngleV)) * Math.PI / 180;
      q1.setFromAxisAngle(X, down);
      q.copy(qFrame).multiply(q2).multiply(q1);

      // Gentle bend toward light (Weber-Penn LeafBend, Y-up): lift the leaf normal
      // toward world up so leaves present up-and-outward.
      if (c.bend > 0) {
        n.set(0, 0, 1).applyQuaternion(q);
        const tpos = Math.atan2(pos.z, pos.x);
        const tbend = tpos - Math.atan2(n.z, n.x);
        qb.setFromAxisAngle(UP, c.bend * tbend);
        q.premultiply(qb);
        n.set(0, 0, 1).applyQuaternion(q);
        const fbend = Math.atan2(Math.hypot(n.x, n.z), n.y);
        qb.setFromAxisAngle(X, c.bend * fbend);
        q.multiply(qb);
      }

      // Gravity droop (FloraSynth foliageAngle): sag each leaf toward the ground (or, below 0, up to the sky, at most to it; of 180, right down to the ground and no farther).
      if (c.droop) {
        n.set(0, 1, 0).applyQuaternion(q);       // current leaf length direction
        droopAxis.crossVectors(n, DOWN);
        if (droopAxis.lengthSq() > 1e-6) {
          droopAxis.normalize();
          const sag = (c.droop + rng.vary(0, c.droopV)) * Math.PI / 180;
          qb.setFromAxisAngle(droopAxis, c.droop >= 180 ? Math.acos(Math.min(1, Math.max(-1, -n.y))) : c.droop > 0 ? sag : Math.max(sag, -Math.acos(Math.min(1, Math.max(-1, n.y)))));
          q.premultiply(qb);
        }
      }

      if (c.level > 0) {
        // the twist of the stalk: the blade rolls about its own length toward as level as that length allows (or toward where its light comes from: stem.face, twining.js)
        const light = stem.face ?? UP; n.set(0, 1, 0).applyQuaternion(q); guide.set(0, 0, 1).applyQuaternion(q); droopAxis.copy(light).addScaledVector(n, -light.dot(n));
        if (droopAxis.lengthSq() > 1e-6) {
          droopAxis.normalize(); if (guide.dot(droopAxis) < 0) droopAxis.negate();
          const roll = Math.acos(Math.min(1, guide.dot(droopAxis))) * c.level + rng.vary(0, 0.3); guide.cross(droopAxis);
          if (guide.lengthSq() > 1e-8) q.premultiply(qb.setFromAxisAngle(guide.normalize(), roll));
        }
      }

      let s = c.size * (1 - c.taper * frac) * (1 + rng.vary(0, c.sizeVar)) * (stem.grown ?? 1), wide = c.widthRatio; // (stem.grown: a leaf that has just unfolded, twining.js)
      if (pictures) {
        const lot = rng.next(); if (i === 0) ownLot = stem.lot ?? lot; // (picturePer 'twig': all leaves of one twig wear the same picture, the leaflets of one leaf the same autumn)
        let k = 0, t = (c.picturePer === 'twig' ? ownLot : lot) * allShares; while (k < pictures.length - 1 && (t -= shares[k]) >= 0) k++;
        picture[idx] = k; s *= pictures[k].size ?? 1; wide = pictures[k].widthRatio ?? wide;
        if (rng.next() < 0.5) q.multiply(qb.setFromAxisAngle(Y, Math.PI)); // from its other side a card shows its picture mirrored
      }
      if (c.blade && c.quads === 1 && n.set(0, 0, 1).applyQuaternion(q).dot(stem.face ?? UP) < 0) q.multiply(qb.setFromAxisAngle(Y, Math.PI)); // a bent blade (and its flat copies farther off) lies on its back
      if (c.wood && s > 0.12) { const free = turnFromWood(c.wood, pos, q, s * wide, s, along.set(0, 1, 0).applyQuaternion(qFrame), stem); if (free < 0.3) continue; s *= free; } // (one with no room at all is not there)
      scl.set(s * wide, s, c.quads > 1 && (pictures || c.slim) ? s * wide : s); // (every plane of a crossed card in its picture's own shape)
      if (chord) { q.multiply(qb.setFromAxisAngle(X, -chord)); scl.set(s * wide * Math.cos(((c.blade.fold ?? 14) * Math.PI) / 180), (s * Math.sin(chord)) / chord, s); }
      // wind heading into this leaf's local frame (inverse rotation, inverse
      // scale) so the instance transform maps it back to the true world wind
      qInv.copy(q).invert();
      wv.copy(WIND_DIR).applyQuaternion(qInv);
      // weight premultiplied into the vector (WebGPU 8-vertex-buffer budget)
      windVec[idx * 3] = (wv.x / scl.x) * windBase[idx];
      windVec[idx * 3 + 1] = (wv.y / scl.y) * windBase[idx];
      windVec[idx * 3 + 2] = (wv.z / scl.z) * windBase[idx];
      anchorPos[idx * 3] = pos.x;
      anchorPos[idx * 3 + 1] = pos.y;
      anchorPos[idx * 3 + 2] = pos.z;
      stemOf[idx] = stemIdx;
      m.compose(pos, q, scl);
      mesh.setMatrixAt(idx++, m);
    }
  }
  addThicknessAttribute(geo, count, stream);
  // with each leaf's thickness the way its blade faces (makeFoliageMaterial)
  const thick = geo.attributes.aThickness.array, own = new Float32Array(count * 4), at = mesh.instanceMatrix.array;
  if (terminalStems[0].key) for (let i = 0, last = -1, its; i < idx; i++) { if (stemOf[i] !== last) its = stream.own(terminalStems[last = stemOf[i]].key).own('thick'); thick[i] = 0.4 + its.next() * 0.6; }
  for (let i = 0; i < count; i++) {
    const x = at[i * 16 + 8], y = at[i * 16 + 9], z = at[i * 16 + 10], size = Math.hypot(x, y, z) || 1;
    own.set([thick[i], x / size, y / size, z / size], i * 4);
  }
  // (three knows an attribute by its name alone, and the first that asks for it gives it its type: every shader reads this one
  // as a vec4, also where a geometry has the thickness only)
  geo.setAttribute('aThickness', new InstancedBufferAttribute(own, 4));
  geo.setAttribute('aWindVec', new InstancedBufferAttribute(windVec, 3));
  geo.setAttribute('aAnchorPos', new InstancedBufferAttribute(anchorPos, 3));
  geo.userData.windWeights = windBase; // CPU-side copy (probes/forest tiling)
  geo.userData.stemOf = stemOf;
  if (picture) Object.assign(geo.userData, { picture, pictures, pictureQuads: c.quads, pictureBlade: blade });
  mesh.count = idx;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** The card a rung draws its leaves on: bent like a leaf (`blade`), or flat. */
function leafCard(c, pictures, hangingSprays) {
  const single = c.blade && c.quads === 1 && !hangingSprays, blade = single && !c.bladeFlat ? c.blade : null; // (bladeFlat: a farther rung)
  // ... whose flat copy reaches from the bent leaf's foot to its tip: along the foot alone a crown of curled leaves rose at the switch
  const chord = single && c.bladeFlat ? Math.max(1e-3, ((c.blade.curl ?? 24) * Math.PI) / 360) : 0;
  const geo = makeLeafGeometry(c.quads, hangingSprays, pictures ? pictures[0].uv : c.leafUV ?? null, blade);
  if (chord && c.blade.flatWide) { geo.scale(c.blade.flatWide, 1, 1); geo.userData.flatWide = c.blade.flatWide; } // (a narrow leaf that has been laid flat shows nothing of itself from its edge: so much wider)
  return { geo, blade, chord };
}

/**
 * The leaves of a nearer rung once more, on another rung's own cards (cfg: bent, of fewer rows, or bladeFlat): what buildFoliage would deal to the same stems from the same stream. Laid flat, every leaf
 * turns by half its curl about its own foot, and is as much shorter and narrower as its card says.
 */
export function onFartherCards(near, cfg) {
  const c = { ...DEFAULTS, ...cfg }, { geo, blade, chord } = leafCard(c, c.pictures?.length ? c.pictures : null, false), n = near.count, mesh = new InstancedMesh(geo, near.material, n), from = near.instanceMatrix.array, to = mesh.instanceMatrix.array, { aThickness, aWindVec, aAnchorPos } = near.geometry.attributes, thick = aThickness.array.slice(0, n * 4), wind = aWindVec.array.slice(0, n * 3);
  const { windWeights, stemOf, picture, pictures } = near.geometry.userData, { x, y, z } = WIND_DIR; to.set(from.subarray(0, n * 16));
  if (chord) {
    const cos = Math.cos(chord), sin = Math.sin(chord), long = sin / chord, wide = Math.cos(((c.blade.fold ?? 14) * Math.PI) / 180);
    for (let i = 0; i < n; i++) {
      for (let k = i * 16; k < i * 16 + 3; k++) { const up = from[k + 4], out = from[k + 8]; to[k] *= wide; to[k + 4] = (up * cos - out * sin) * long; to[k + 8] = up * sin + out * cos; }
      for (let c = 0; c < 3; c++) { const k = i * 16 + c * 4, size = to[k] ** 2 + to[k + 1] ** 2 + to[k + 2] ** 2 || 1; wind[i * 3 + c] = ((to[k] * x + to[k + 1] * y + to[k + 2] * z) / size) * windWeights[i]; if (c === 2) for (let q = 0; q < 3; q++) thick[i * 4 + 1 + q] = to[k + q] / Math.sqrt(size); }
    }
  }
  geo.setAttribute('aThickness', new InstancedBufferAttribute(thick, 4)); geo.setAttribute('aWindVec', new InstancedBufferAttribute(wind, 3)); geo.setAttribute('aAnchorPos', new InstancedBufferAttribute(aAnchorPos.array.slice(0, n * 3), 3));
  Object.assign(geo.userData, { windWeights: windWeights.slice(0, n), stemOf: stemOf.slice(0, n) }, picture && { picture: picture.slice(0, n), pictures, pictureQuads: c.quads, pictureBlade: blade });
  mesh.name = near.name; Object.assign(mesh.userData, near.userData); mesh.instanceMatrix.needsUpdate = true; if (!picture) mesh.computeBoundingSphere(); return mesh; // (of several pictures it is still to be split: splitPictures)
}

/**
 * Keep a nested, silhouette-first subset of a foliage InstancedMesh, in place.
 * Reduced LOD rungs build the FULL LOD0 spray set (same seed, same placement)
 * and keep only part of it, so a rung switch never moves a spray — it only
 * removes some — and the instance count (the triangle budget) drops to `keep`.
 * Ranking: the canopy's outer shell first (those sprays draw the silhouette),
 * blended with a low-discrepancy identity score so the interior thins evenly
 * instead of emptying. A lower keep fraction is a strict subset of a higher one.
 * envelope: measure "outer" per direction instead of against the single farthest
 * instance. Each instance's distance from the centroid is divided by the
 * farthest one in its direction (12 azimuths x 6 equal-area elevation bands), so
 * the crown's own outline in every direction ranks first, whatever its shape:
 * against one radius a tall conifer's sides and a broad dome's top would count as
 * interior and thin before the far ends.
 * @param {InstancedMesh} mesh  buildFoliage result
 * @param {number} keep         0..1 fraction of instances kept
 * @param {number} [shell=0.7]  0 = even thinning, 1 = strict outside-in
 * @param {{ envelope?: boolean }} [opts]
 */
export function keepSpraySubset(mesh, keep, shell = 0.7, { envelope = false } = {}) {
  const n = mesh.count;
  const keepN = Math.max(1, Math.min(n, Math.round(n * Math.max(0, Math.min(1, keep)))));
  if (keepN >= n) return mesh;
  const geo = mesh.geometry, mat = mesh.instanceMatrix.array;
  const c = new Vector3(), p = new Vector3();
  for (let i = 0; i < n; i++) c.add(p.set(mat[i * 16 + 12], mat[i * 16 + 13], mat[i * 16 + 14]));
  c.divideScalar(n);
  const r = new Float32Array(n);
  let rMax = 1e-6;
  for (let i = 0; i < n; i++) { r[i] = p.set(mat[i * 16 + 12], mat[i * 16 + 13], mat[i * 16 + 14]).distanceTo(c); rMax = Math.max(rMax, r[i]); }
  // per instance: the farthest distance it is measured against
  const reach = envelope ? new Float64Array(n) : null;
  if (envelope) {
    const AZ = 12, EL = 6;
    const bin = new Int32Array(n);
    const far = new Float32Array(AZ * EL).fill(1e-6);
    for (let i = 0; i < n; i++) {
      const dx = mat[i * 16 + 12] - c.x, dy = mat[i * 16 + 13] - c.y, dz = mat[i * 16 + 14] - c.z;
      const az = Math.min(AZ - 1, Math.floor(((Math.atan2(dz, dx) / (2 * Math.PI)) + 0.5) * AZ));
      const el = Math.min(EL - 1, Math.floor(((r[i] > 1e-6 ? dy / r[i] : 0) * 0.5 + 0.5) * EL));
      bin[i] = el * AZ + az;
      far[bin[i]] = Math.max(far[bin[i]], r[i]);
    }
    for (let i = 0; i < n; i++) reach[i] = far[bin[i]];
  }
  const golden = 0.6180339887498949;
  const order = [...Array(n).keys()].map((i) => ({ i, score: shell * (1 - r[i] / (reach ? reach[i] : rMax)) + (1 - shell) * (((i + 1) * golden) % 1) }))
    .sort((a, b) => a.score - b.score || a.i - b.i).slice(0, keepN).map((e) => e.i).sort((a, b) => a - b);
  const compact = (arr, size) => { for (let k = 0; k < order.length; k++) arr.copyWithin(k * size, order[k] * size, order[k] * size + size); };
  compact(mat, 16);
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name];
    if (a.isInstancedBufferAttribute) { compact(a.array, a.itemSize); a.needsUpdate = true; }
  }
  if (geo.userData.windWeights) compact(geo.userData.windWeights, 1);
  if (geo.userData.stemOf) compact(geo.userData.stemOf, 1);
  if (geo.userData.picture) compact(geo.userData.picture, 1);
  mesh.count = keepN;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * A pile once more, with places of its own, for a level that keeps a part of it (keepStemLeaves). `flat`: the species' foliage, where its leaves are bent (`blade`) and lie flat on that level, each from its foot to its
 * tip as buildFoliage lays them. `half`: each as one triangle (oneTriangle).
 */
export function copyPile(mesh, flat = null, half = false) {
  const from = mesh.geometry, n = mesh.count, { fold = 14, curl = 24, flatWide = 1 } = flat?.blade ?? {}, turn = flat ? Math.max(1e-3, (curl * Math.PI) / 360) : 0, geo = flat || half ? makeLeafGeometry(half ? HALF : 1, false, from.userData.pictures?.[0].uv ?? flat?.leafUV ?? null, null) : new BufferGeometry();
  if (flat || half) { if (flatWide !== 1) geo.scale(flatWide, 1, 1); } else { for (const name of ['position', 'normal', 'uv']) geo.setAttribute(name, from.getAttribute(name)); geo.setIndex(from.index); }
  for (const [name, a] of Object.entries(from.attributes)) if (a.isInstancedBufferAttribute) geo.setAttribute(name, new InstancedBufferAttribute(a.array.slice(0, n * a.itemSize), a.itemSize));
  const u = from.userData, own = (list) => list && list.slice(0, n), copy = new InstancedMesh(geo, mesh.material, n), M = copy.instanceMatrix.array; M.set(mesh.instanceMatrix.array.subarray(0, n * 16));
  Object.assign(geo.userData, { windWeights: own(u.windWeights), stemOf: own(u.stemOf), ...(u.picture && { picture: own(u.picture), pictures: u.pictures, pictureQuads: half ? HALF : u.pictureQuads, pictureBlade: flat ? null : u.pictureBlade }), ...(flat && flatWide !== 1 && { flatWide }) });
  copy.name = mesh.name; Object.assign(copy.userData, mesh.userData);
  if (flat) { // (its length runs along the bent leaf's chord, half its curl away from its foot)
    const c = Math.cos(turn), s = Math.sin(turn), wide = Math.cos((fold * Math.PI) / 180), long = s / turn, W = geo.attributes.aWindVec.array, T = geo.attributes.aThickness.array;
    for (let i = 0; i < n; i++) {
      const o = i * 16, size = Math.hypot(M[o + 4], M[o + 5], M[o + 6]) || 1; let z2 = 0;
      for (let k = 0; k < 3; k++) { const y = M[o + 4 + k], z = M[o + 8 + k]; M[o + k] *= wide; M[o + 4 + k] = (y * c - z * s) * long; M[o + 8 + k] = y * s + z * c; z2 += M[o + 8 + k] ** 2; }
      const wy = W[i * 3 + 1], wz = W[i * 3 + 2]; W[i * 3] /= wide; W[i * 3 + 1] = (wy * c - wz * s) / long; W[i * 3 + 2] = wy * s + wz * c;
      z2 = Math.sqrt(z2) || size; for (let k = 0; k < 3; k++) T[i * 4 + 1 + k] = M[o + 8 + k] / z2;
    }
  }
  copy.computeBoundingSphere(); return copy;
}

/** Every leaf of a pile `by` times as large, from its foot: what a farther level gives those it keeps, so that fewer cover as much. */
export function growLeaves(mesh, by) {
  const m = mesh.instanceMatrix.array, wind = mesh.geometry.attributes.aWindVec?.array;
  for (let i = 0; i < mesh.count; i++) { for (let k = 0; k < 12; k++) if (k % 4 < 3) m[i * 16 + k] *= by; if (wind) for (let k = 0; k < 3; k++) wind[i * 3 + k] /= by; }
  mesh.computeBoundingSphere(); return mesh;
}

/**
 * Keep, in place, only the leaves of the given stems (buildFoliage records each leaf's stem: geometry
 * userData.stemOf, an index into the stems it was given). Every kept leaf stays exactly where it was.
 * @param {InstancedMesh} mesh  buildFoliage result
 * @param {Uint8Array} keepStem  1 for each stem index whose leaves stay
 * @returns {number} leaves kept
 */
export function keepStemLeaves(mesh, keepStem) {
  const geo = mesh.geometry, stemOf = geo.userData.stemOf;
  if (!stemOf) return mesh.count;
  const order = [];
  for (let i = 0; i < mesh.count; i++) if (keepStem[stemOf[i]]) order.push(i);
  if (order.length === mesh.count) return mesh.count;
  const compact = (arr, size) => { for (let k = 0; k < order.length; k++) arr.copyWithin(k * size, order[k] * size, order[k] * size + size); };
  compact(mesh.instanceMatrix.array, 16);
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name];
    if (a.isInstancedBufferAttribute) { compact(a.array, a.itemSize); a.needsUpdate = true; }
  }
  if (geo.userData.windWeights) compact(geo.userData.windWeights, 1);
  compact(stemOf, 1);
  if (geo.userData.picture) compact(geo.userData.picture, 1);
  mesh.count = order.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh.count;
}

/**
 * A finished pile whose leaves take several pictures (foliage.pictures), parted by picture: the mesh keeps the leaves of the
 * first, the others are returned as meshes beside it, each leaf where it was. (While a level is still thinning its pile
 * it is one mesh, so whichever leaves stay, each keeps its picture.)
 * @returns {InstancedMesh[]} the further meshes; none for a pile of one picture
 */
export function splitPictures(mesh) {
  const geo = mesh?.geometry, { picture, pictures, pictureQuads, pictureBlade } = geo?.userData ?? {};
  if (!picture) return [];
  const of = pictures.map(() => []), n = mesh.count, all = mesh.instanceMatrix.array, more = [];
  for (let i = 0; i < n; i++) of[picture[i]].push(i);
  const take = (from, size, list) => { const to = new from.constructor(list.length * size); list.forEach((i, k) => to.set(from.subarray(i * size, i * size + size), k * size)); return to; };
  for (let k = pictures.length - 1; k >= 0; k--) {
    const list = of[k], first = k === 0;
    if (!first && !list.length) continue;
    const g = first ? geo : makeLeafGeometry(pictureQuads, false, pictures[k].uv, pictureBlade), wide = !first && geo.userData.flatWide && g.scale(geo.userData.flatWide, 1, 1), im = first ? mesh : new InstancedMesh(g, mesh.material, list.length);
    for (const [name, a] of Object.entries(geo.attributes)) if (a.isInstancedBufferAttribute) {
      const part = take(a.array, a.itemSize, list);
      if (first) { a.array.set(part); a.needsUpdate = true; } else g.setAttribute(name, new InstancedBufferAttribute(part, a.itemSize));
    }
    const matrices = take(all, 16, list); im.instanceMatrix.array.set(matrices); im.instanceMatrix.needsUpdate = true; im.count = list.length;
    const { windWeights, stemOf } = geo.userData;
    if (first) { windWeights?.set(take(windWeights, 1, list)); stemOf?.set(take(stemOf, 1, list)); picture.fill(0, 0, list.length); }
    else { Object.assign(g.userData, { windWeights: windWeights && take(windWeights, 1, list), stemOf: stemOf && take(stemOf, 1, list) }); im.name = `${mesh.name}${k}`; Object.assign(im.userData, mesh.userData); im.castShadow = mesh.castShadow; im.receiveShadow = mesh.receiveShadow; more.push(im); }
    im.computeBoundingSphere();
  }
  geo.userData.picture = null;
  return more.reverse();
}

// (Cluster placement now shares buildFoliage's leaf grammar — the old
// free-floating rosette builder is gone.)

// Accent cards: extra picture sets that share the species' LEAF material via
// its atlas (pomegranate flowers, tamarisk flower plumes). Each accent
// { uv, chance, perBranch, size, sizeVar, widthRatio, startFrac, downAngle,
// droop, quads, enabled } places `perBranch` base-anchored cards on a `chance`
// fraction of the given twigs with the ordinary leaf grammar, mapped to its own
// atlas rect. Same material → the GLB export merges them into the ONE leaves
// primitive (export-glb.js merges piles by material). Returns InstancedMeshes.
// An accent with `wood` { radius: [from, to], every, alive } sits on the bark of wood that thick instead (on-wood.js), `perBranch`
// cards at a `chance` share of its places. `tree` says which wood: { stems: all of the tree's, drawn: the ids this rung draws
// (all if left out), tag: its seed, rung }. Every rung has the same places: single cards from LOD1 on, half of them at LOD2.
// Accents with one `group` share the twigs' lots: a twig in [from, from + chance) carries this one, so no twig carries two (a spike in bud or one in flower).
// `leafy: true`: no flowers but leaves, which a young tree has as well (core/carried.js).
export const standsOn = new WeakMap(); // (such a mesh -> the stems its cards were dealt to, which its geometry's stemOf counts)
export function buildAccentCards(stems, foliageCfg, rng, material, tree = null) {
  const out = [], shared = new Map();
  for (const [ai, a] of (foliageCfg?.accents ?? []).entries()) {
    if (!a || a.enabled === false || !a.uv) continue;
    if (a.wood && !tree) continue;
    const own = a.wood ? new Rng(`${tree.tag}:wood${ai}`) : rng, rung = a.wood ? tree.rung ?? 0 : 0;
    const from = a.group ? a.from ?? 0 : 0, lots = shared.get(a.group) ?? new Map((a.wood ? woodPieces(tree.stems, a.wood) : stems).map((stem) => [stem, (stem.key ? own.own(stem.key) : own).next()])), chosen = [...lots.keys()].filter((stem) => lots.get(stem) >= from && lots.get(stem) - from < (a.chance ?? 0.3));
    if (a.group) shared.set(a.group, lots);
    if (!chosen.length) continue;
    const cfg = {
      ...foliageCfg, mode: 'leaves', leafUV: a.uv, pictures: null, crowd: a.crowd ?? 0, trunkClearRadius: 0,
      leavesPerBranch: a.perBranch ?? 1, size: a.size ?? 0.1, sizeVar: a.sizeVar ?? 0.2,
      widthRatio: a.widthRatio ?? 1, slim: a.slim, startFrac: a.startFrac ?? 0.75, taper: 0,
      downAngle: a.downAngle ?? 40, downAngleV: a.downAngleV ?? 15,
      droop: a.droop ?? 10, droopV: a.droopV ?? 8, bend: 0, whorlSize: 1,
      quads: a.quads ?? 2, blade: a.blade ?? null,
      ...(a.wood && { seated: true, level: 0, lengthScaled: 0, quads: rung ? 1 : a.quads ?? 2 }),
    };
    const mesh = buildFoliage(chosen, cfg, own, material, null);
    if (mesh && a.wood) keepStemLeaves(mesh, chosen.map((p, i) => (!tree.drawn || tree.drawn.has(p.of.id)) && (rung < 2 || i % 2 === 0)));
    // (a farther rung grows the near one's and drops some whole: none moves at the switch)
    else if (mesh && (tree?.rung || tree?.twigs)) keepStemLeaves(mesh, chosen.map((stem) => lots.get(stem) - from < (a.chance ?? 0.3) * (tree.rung ? 0.5 : 1) && (!tree.twigs || tree.twigs.has(stem))));
    if (mesh?.count) { mesh.name = `accent${ai}`; standsOn.set(mesh, chosen); Object.defineProperty(mesh.userData, 'bearers', { value: chosen }); out.push(mesh); } // (not enumerable: no glTF extra)
  }
  return out;
}
