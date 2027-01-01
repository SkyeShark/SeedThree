// Baked branch cards — billboard-cloud / SpeedTree-Clusters style intermediate
// LOD foliage, baked FROM THE LOD0 TREE ITSELF (per the AAA pipeline research:
// HZD's authored clusters, Simplygon/InstaLOD's automated billboard clouds).
//
// A few exemplar terminal subtrees (twig cylinder + its real LOD0 leaf
// instances, real leaf material) are rendered through the multichannel baker
// into unlit material inputs (albedo/normal/rough/translucency). At LOD1+ every
// terminal twig — cylinder AND leaves — is replaced by ONE single-quad card
// instance using those bakes, placed with the branch's own frame. Because the
// card is literally a picture of the LOD0 tree relit by the same material
// family, color/density/silhouette parity across the LOD switch is automatic.
//
// Bakes are cached per (species, leaf params) in main.js — they're built from a
// FIXED exemplar seed, so reseeding the tree reuses them.

import {
  Group, Mesh, InstancedMesh, BufferGeometry, BufferAttribute, InstancedBufferAttribute,
  OrthographicCamera, Box3, Vector2, Vector3, Vector4, Quaternion, Matrix4, Color, DoubleSide, MeshSSSNodeMaterial,
  MeshBasicNodeMaterial,
} from 'three/webgpu';
import {
  texture, uniform, positionWorld, attribute, cameraViewMatrix, vec3, vec4, float, mix, Fn,
  uv, fwidth, log2, max, interleavedGradientNoise, screenCoordinate,
  dFdx, dFdy, step, cameraPosition, cameraWorldMatrix, cameraProjectionMatrix, dot, normalize, select,
} from 'three/tsl';
import { drawByShare } from './by-share.js';
import { Rng } from './rng.js';
import { generateSkeleton } from './weber-penn.js';
import { generateClimber } from './climber.js';
import { generateDichotomous } from './dichotomous.js';
import { YOUTH, bearsAt, spraySize } from './grow-up.js';
import { buildBranchGeometry } from './branch-mesh.js';
import { buildFoliage, addThicknessAttribute, buildAccentCards, leafLengthRef, recoloured, splitPictures } from './leaf-cards.js';
import { buildFruits } from './fruit.js';
import { woodPieces } from './on-wood.js';
import { snowed } from './snow.js';
import { cardOutputs } from './card-outputs.js';
import { bakeHeadCards } from './head-cards.js';
import { bakeGroupToTextures } from './impostor.js';
import { groveTint, FarLitSSSMaterial, farSunShare, farSunParams, toneCurveNode } from './impostor-material.js';
import { foliageWindPosition, WIND_DIR, sunDirectionUniform } from './wind.js';
import { shineThrough, TRANSMIT } from './leaf-light.js';
import { readInside } from './inside.js';

const MAX_CARD_INSTANCES = 4096; // aThickness allocation on the shared geometry
// The cut a card is drawn with, and the lower one it casts shadow through. A card pictures its twig's leaves on one
// plane: seen from the sun, aslant, it covers less than LOD0's leaves do in their clusters, so cast at the drawn cut
// the card rung threw a pale shadow, on the ground and on its own crown, where LOD0's leaves threw a dense one: its
// crown went unshadowed and, against the sun (the side a viewer sees then is the crown's shaded side), read up to
// 1.5x LOD0's. Casting through the leaves' soft edges and the mips' partly covered texels makes the shadow up.
const CARD_DRAWN_CUT = 0.35;
const CARD_SHADOW_CUT = 0.12;

/**
 * The card set's lit tone against LOD0's leaves (impostor.js calibrateCardTone): one pair of uniforms per baked set,
 * shared by every card material of it and by their grove and forest twins. Its values at the cosines between the sun
 * and the viewer of impostor-material.js TONE_KNOTS (the first four in uTone, the last two in uToneEnd); 1 until
 * calibrated.
 */
export function makeCardTone() {
  return { uTone: uniform(new Vector4(1, 1, 1, 1)), uToneEnd: uniform(new Vector2(1, 1)) };
}
/** The tone read at this fragment: the piecewise-linear curve at the cosine between the sun and the viewer seen from `from`. */
export function cardToneNode(tone, from) {
  return toneCurveNode(tone.uTone, tone.uToneEnd, dot(normalize(cameraPosition.sub(from)), sunDirectionUniform));
}
// How far (rad) a world-grown twig card may roll either side of hanging its leaves straight toward the ground: real
// twigs twist a little about their axes, and identical rolls would line every card of a crown up.
const ROLL_PLAY = 0.4;

/**
 * A crossed twig pair's two views stand 90 degrees apart about the twig. Seen from where one of them turns edge-on,
 * that view's picture squeezes across the twig into a long thin streak, its leaves into one frond the length of the
 * twig, while the other view faces the camera and carries the twig. The streak is cut out over its last degrees
 * toward edge-on, dithered through the alpha test so no card ever turns half-transparent. [gone, whole]: the view's
 * facing (the sine of its angle from edge-on, measured about the twig) where it is gone, and where it is whole again.
 */
export const cardEdgeFade = uniform(new Vector2(0.1, 0.3));

// How much of a crossed view stands at this fragment, 0 edge-on to 1. The card's frame comes from screen derivatives
// of the world position and the UVs (the plane's normal, and the direction its V coordinate runs: the twig's chord),
// so one node serves the instanced hero and grove cards and the horizon's merged ones. The facing is taken about the
// twig, the view's part along the twig left out: a twig seen end-on shows both views foreshortened alike and keeps
// both, and of two views square to each other at least one always faces past 45 degrees.
const edgeOnKeep = Fn(() => {
  const dpx = dFdx(positionWorld), dpy = dFdy(positionWorld);
  const u = uv().x;
  const along = dpy.mul(dFdx(u)).sub(dpx.mul(dFdy(u)));
  const n = dpx.cross(dpy);
  // toward the camera: from the fragment for a perspective camera, the camera's own back axis for an orthographic one
  const ortho = cameraProjectionMatrix.mul(vec4(0, 0, 0, 1)).w;
  const view = mix(cameraPosition.sub(positionWorld).normalize(), cameraWorldMatrix.mul(vec4(0, 0, 1, 0)).xyz.normalize(), ortho);
  const vn = view.dot(n), va = view.dot(along);
  const vn2 = vn.mul(vn).div(n.dot(n).max(1e-30));
  const va2 = va.mul(va).div(along.dot(along).max(1e-30));
  return vn2.div(float(1).sub(va2).max(1e-6)).sqrt().smoothstep(cardEdgeFade.x, cardEdgeFade.y);
});

const chordVec = (stem, out) =>
  out.copy(stem.points[stem.points.length - 1]).sub(stem.points[0]);
// ... and how steeply it rises from its foot to its tip (radians).
const slopeOf = ({ points: P }) => Math.asin(Math.max(-1, Math.min(1, (P[P.length - 1].y - P[0].y) / Math.max(1e-9, P[0].distanceTo(P[P.length - 1])))));

// A stem's own roll about its axis, 0..2π, from its id alone (an integer hash).
function stemRoll(stem) {
  let h = Math.imul((stem.id ?? 0) + 1, 0x9e3779b1);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return ((h >>> 0) / 4294967296) * Math.PI * 2;
}

// Arc length (sum of segments) — the STABLE size reference for card scaling. The
// straight-line CHORD collapses toward 0 on short curved twigs (tip curves back over
// the base), which made `len/chordLen` explode → cards baked 10-30× too big.
function stemArcLen(stem) {
  let l = 0; const p = stem.points;
  for (let i = 1; i < p.length; i++) l += p[i].distanceTo(p[i - 1]);
  return l;
}

// Rebase a stem into card-local space: base at the origin, chord along +Y —
// the same frame the card quad and its placement transform use.
function rebaseStem(stem) {
  const base = stem.points[0];
  const chord = chordVec(stem, new Vector3()).normalize();
  const q = new Quaternion().setFromUnitVectors(chord, new Vector3(0, 1, 0));
  return {
    ...stem,
    points: stem.points.map((p) => p.clone().sub(base).applyQuaternion(q)),
    orients: stem.orients.map((o) => q.clone().multiply(o)),
  };
}

// parentId → [children] index over a flat stem list (see weber-penn topology).
function childrenMap(stems) {
  const m = new Map();
  for (const s of stems) {
    if (s.parentId == null || s.parentId < 0) continue;
    let a = m.get(s.parentId); if (!a) m.set(s.parentId, a = []);
    a.push(s);
  }
  return m;
}

// A root stem + every descendant (branch + its twigs), gathered depth-first.
function subtreeOf(root, byParent) {
  const out = [root];
  const stack = [root.id];
  while (stack.length) {
    const kids = byParent.get(stack.pop());
    if (!kids) continue;
    for (const k of kids) { out.push(k); stack.push(k.id); }
  }
  return out;
}

// Rebase a WHOLE subtree by ONE shared frame (the root's base/chord), so the
// limb keeps its internal shape but sits base-at-origin, chord-up — the frame
// the placed card is scaled/oriented in. On a curled root whose chord collapses,
// fall back to the base-segment tangent so the whole limb isn't flung sideways.
function rebaseSubtree(subtree, root) {
  const base = root.points[0];
  const chord = chordVec(root, new Vector3());
  if (chord.lengthSq() < 1e-6) chord.copy(root.points[1]).sub(root.points[0]);
  chord.normalize();
  const q = new Quaternion().setFromUnitVectors(chord, new Vector3(0, 1, 0));
  return subtree.map((s) => ({
    ...s,
    points: s.points.map((p) => p.clone().sub(base).applyQuaternion(q)),
    orients: s.orients.map((o) => q.clone().multiply(o)),
  }));
}

// Willow curtain sheets are reusable only while gravity stays in world Y. A
// feeder's pitch therefore cannot be part of the card frame: canonicalize by
// translation + yaw alone, mapping its horizontal chord to local +X. The same
// yaw-only frame is reconstructed for live placement below.
function horizontalStemDir(stem, out) {
  chordVec(stem, out);
  out.y = 0;
  if (out.lengthSq() < 1e-6 && stem.points.length > 1) {
    out.copy(stem.points[1]).sub(stem.points[0]);
    out.y = 0;
  }
  if (out.lengthSq() < 1e-6) {
    out.copy(stem.points[0]);
    out.y = 0;
  }
  if (out.lengthSq() < 1e-6) out.set(1, 0, 0);
  return out.normalize();
}

function stemYawFrame(stem, out = new Quaternion()) {
  const dir = horizontalStemDir(stem, new Vector3());
  // THREE's +Y rotation maps +X to (cos(a), 0, -sin(a)).
  return out.setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-dir.z, dir.x));
}

function rebaseGravitySubtree(subtree, root) {
  const base = root.points[0];
  const q = stemYawFrame(root).invert();
  return subtree.map((s) => ({
    ...s,
    points: s.points.map((p) => p.clone().sub(base).applyQuaternion(q)),
    orients: s.orients.map((o) => q.clone().multiply(o)),
  }));
}

// Single quad spanning the bake framing, in the SAME stem-local space (origin =
// stem base) so instance transforms are just (base position, chord rotation, scale).
// view 'front' lies in the z=0 plane (the front bake camera's framing); view
// 'side' lies in the x=0 plane matching the SIDE bake camera (at +x looking -x,
// whose screen-right is world -z — so U runs from +z to -z). Both planes contain
// the chord axis, so a crossed pair shares ONE instance transform and the 90° is
// baked into the side quad's vertices — the pair can never shear apart.
function cardQuadGeometry(center, halfW, halfH, view = 'front') {
  const geo = new BufferGeometry();
  const y0 = center.y - halfH, y1 = center.y + halfH;
  if (view === 'side') {
    const z0 = center.z + halfW, z1 = center.z - halfW; // U: +z → -z (side camera's right)
    geo.setAttribute('position', new BufferAttribute(new Float32Array([
      0, y0, z0, 0, y0, z1, 0, y1, z1, 0, y1, z0,
    ]), 3));
    geo.setAttribute('normal', new BufferAttribute(new Float32Array([
      1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0,
    ]), 3));
  } else {
    const x0 = center.x - halfW, x1 = center.x + halfW;
    geo.setAttribute('position', new BufferAttribute(new Float32Array([
      x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0,
    ]), 3));
    geo.setAttribute('normal', new BufferAttribute(new Float32Array([
      0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1,
    ]), 3));
  }
  geo.setAttribute('uv', new BufferAttribute(new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 1,
  ]), 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

// Gravity-aligned curtain clusters use a shallow cylindrical bow instead of a
// flat quad. Crosswise/depth bow gives volume, while an in-plane parabolic drift
// makes the whole LOD2/mobile-near sheet read as an arc even head-on instead of
// a straight rectangular curtain.
function bowedCardGeometry(
  center, halfW, halfH, view = 'front', horizontalScale = 1, verticalScale = 1,
  cols = 5, rows = 7,
) {
  cols = Math.max(2, Math.round(cols));
  rows = Math.max(2, Math.round(rows));
  const crossBow = halfW * 0.18;
  const longBow = Math.min(halfH * 0.18, halfW * 0.55);
  const inPlaneArc = Math.min(halfH * 0.065, halfW * 0.18);
  const surfaceHalfW = Math.max(0.001, halfW - inPlaneArc * 0.5);
  const positions = [], uvs = [], indices = [];
  const y0 = center.y - halfH;
  for (let r = 0; r < rows; r++) {
    const v = r / (rows - 1);
    // Stretch upward from the hem, never about the centre: the live floor clamp
    // stays exact while a willow-only proxy can recover lost crown-top coverage.
    const y = y0 + v * halfH * 2 * verticalScale;
    const curve = longBow * Math.sin(Math.PI * v);
    // Center both bends and narrow the ruled surface by half the arc excursion.
    // The curved silhouette then stays inside the original baked-card envelope.
    const arc = inPlaneArc * (v * (2 - v) - 0.5);
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1);
      const across = u * 2 - 1;
      const depth = crossBow * (1 - across * across) + curve
        - (crossBow + longBow) * 0.5;
      // Compress only the live proxy's horizontal silhouette around its authored
      // view centre. The bake camera + UVs stay full-size, so no source foliage
      // clips; direct LOD0/1 geometry is completely untouched.
      if (view === 'side') positions.push(
        depth * horizontalScale, y, center.z + (-across * surfaceHalfW + arc) * horizontalScale,
      );
      else positions.push(center.x + (across * surfaceHalfW + arc) * horizontalScale, y, depth * horizontalScale);
      uvs.push(u, v);
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = (r + 1) * cols + c, e = d + 1;
      indices.push(a, b, e, a, e, d);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// A view's normal channel holds each texel's leaf normal as its bake camera saw
// it, turned toward that camera, so its mean is the card's own facing (+Z in the
// front view, +X in the side view). The card material adds the channel unrotated,
// as world-space detail, so that mean leaned every card of a crown toward one
// fixed world direction and the rung's shading followed where the sun stood
// (cards facing it read brighter than LOD0's leaves). This is the mean over the
// view's leaves (weighted by coverage, the albedo's alpha), which the material
// takes off, keeping each leaf's own deviation (the texture itself is unchanged).
function normalDetailMean(channels) {
  const nd = channels?.normal?.image?.data, ad = channels?.albedo?.image?.data;
  if (!nd || !ad || nd.length !== ad.length) return null;
  const mean = [0, 0, 0];
  let w = 0;
  for (let i = 0; i < nd.length; i += 4) {
    const a = ad[i + 3];
    if (!a) continue;
    for (let c = 0; c < 3; c++) mean[c] += a * (nd[i + c] / 127.5 - 1);
    w += a;
  }
  return w ? mean.map((v) => v / w) : null;
}

// Each LOD0 leaf draws its own thickness (leaf-cards.js addThicknessAttribute, 0.4-1 per leaf), and it scales that
// leaf's backlit glow and its scatter floor, so in any light neighbouring leaves differ in brightness and every leaf
// reads on its own. A card held one thickness for all the leaves it pictures: they lit as one, and a twig's leaves
// merged into one leaf the size of the twig (LOD0 drawn with one thickness does the same). This captures each leaf's
// thickness, as an unlit colour through the bake's albedo slot (stored sRGB, its empty texels filled from the leaves
// around them); the card material's backlight reads it per texel in place of the card's own (makeCardMaterial).
// It changes from leaf to leaf, never within one, so half the card's size holds it. A card pictures its few exemplar
// leaves on every twig it stands on, so its map is scaled (userData.meanScale) to the mean of all leaves' thickness:
// an exemplar whose leaves happened to draw thin would otherwise glow less on every twig of its length.
const LEAF_THICKNESS_MEAN = 0.7; // addThicknessAttribute's 0.4 + 0.6 * U(0, 1)
async function bakeLeafThickness(renderer, group, views, size) {
  const swapped = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.material;
    const m = new MeshBasicNodeMaterial({ side: DoubleSide });
    m.alphaTest = src.alphaTest || src.userData?.coverageCut || 0;
    const thick = o.geometry.getAttribute('aThickness') ? attribute('aThickness', 'vec4').x : float(0);
    m.colorNode = vec4(vec3(thick), src.map ? texture(src.map).a : float(1));
    swapped.push([o, src]);
    o.material = m;
  });
  let baked;
  try {
    baked = await bakeGroupToTextures(renderer, group, views, { size });
  } finally {
    for (const [o, src] of swapped) { o.material.dispose(); o.material = src; }
  }
  const out = {};
  for (const { name } of views) {
    const ch = baked[name];
    for (const k of ['normal', 'rough', 'trans']) ch[k].dispose();
    const d = ch.albedo.image.data;
    let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const c = d[i] / 255;
      s += c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      n++;
    }
    ch.albedo.userData.meanScale = n && s > 0 ? Math.min(1.5, Math.max(0.5, LEAF_THICKNESS_MEAN / (s / n))) : 1;
    out[name] = ch.albedo;
  }
  return out;
}

// Same material family + dome-normal blend as LOD0 leaves — matched diffuse
// response across the LOD switch is what hides the pop (proxy-normal transfer).
export function makeCardMaterial(t, centerUniform, opts = {}) {
  // Two cuts. The drawn pass cuts at CARD_DRAWN_CUT through alphaTestNode (below, always set). three's shadow pass
  // reads the material's plain alphaTest instead (Renderer _getShadowNodes: the map's alpha against
  // material.alphaTest, never alphaTestNode), so that number is the cards' SHADOW cut, CARD_SHADOW_CUT.
  const mat = new MeshSSSNodeMaterial({
    map: t.albedo, normalMap: t.normal, roughnessMap: t.rough,
    alphaTest: CARD_SHADOW_CUT, side: DoubleSide, roughness: 1.0, metalness: 0.0,
  });
  readInside(mat);
  mat.userData.drawnAlphaTest = CARD_DRAWN_CUT; // export-glb.js writes this as the cards' alphaCutoff
  // Canopy-sphere field evaluated from WORLD position via cameraViewMatrix —
  // NOT transformNormalToView, which applies each instance's rotation and makes
  // neighboring crossed cards disagree about the dome (crosshatch shadowing).
  // Same construction as the billboard cards. Baked world-space normals ride
  // on top as additive per-pixel detail; opts.normalMean (normalDetailMean) is
  // their common facing, taken off so only the leaves' own variation remains.
  const base = positionWorld.sub(centerUniform).normalize().add(vec3(0, 0.45, 0)); // up-bias: never point down
  const raw = texture(t.normal).xyz.mul(2).sub(1);
  const detail = opts.normalMean ? raw.sub(vec3(...opts.normalMean)) : raw;
  const nWorld = base.add(detail.mul(0.45)).normalize();
  if (opts.normalMean) mat.userData.normalMean = opts.normalMean; // the forest twin takes the same off
  mat.normalNode = cameraViewMatrix.mul(vec4(nWorld, 0)).xyz.normalize();
  // Same canopy sway as the leaves; noFlutter for CROSSED (limb) card sets — the
  // random-phase flutter tears a crossed pair apart at the seam (see wind.js).
  mat.positionNode = foliageWindPosition(!opts.noFlutter);
  // Species backlight colour + opt-in shadow floor carried over from the LOD0
  // leaf material (foliage.transmit / selfShadowFloor, leaf-cards.js) so the
  // card rung shades like the leaves it replaces; defaults unchanged.
  const tr = opts.transmit ?? TRANSMIT;
  const transmit = uniform(new Color().setRGB(...tr));
  if (opts.selfShadowFloor != null) {
    const floor = uniform(opts.selfShadowFloor);
    mat.receivedShadowNode = Fn(([shadow]) => shadow.mul(float(1).sub(floor)).add(floor));
  }
  // The leaf material's see-through options (leaf-cards.js makeFoliageMaterial): only texels this opaque cast
  // shadow, and past this mip of the card the alpha cut fades into a screen-space dither, so the card covers about
  // its mean alpha, as the leaves it pictures do at that range.
  if (opts.shadowAlphaCut != null) mat.maskShadowNode = texture(t.albedo).a.greaterThan(uniform(opts.shadowAlphaCut));
  // As on the leaves, for the engine pack. (three's shadow pass multiplies the map's alpha by the colour node's, and a toned
  // card's has the same alpha again: its shadow cut falls on the square.)
  const drawn = { shadowCut: opts.shadowAlphaCut ?? (opts.tone ? Math.sqrt(CARD_SHADOW_CUT) : CARD_SHADOW_CUT), shadowFloor: opts.selfShadowFloor };
  Object.defineProperty(mat.userData, 'drawn', { value: drawn });
  Object.assign(drawn, { center: centerUniform, many: true, card: true, pair: !!opts.edgeFade, flutter: opts.noFlutter ? 0 : 1 }); // (for a web page: web-glb.js)
  // The set's coverage gain (opts.cover, shared by its materials and the forest's copies; or a fixed opts.coverGain):
  // the cut falls by that factor, so partly covered texels (a leaf's soft edge, a mip's share of a small leaf) pass,
  // or rises, so fewer do. LOD0's sub-pixel leaves blend into every pixel they touch while a card's cut keeps fewer
  // texels (an open crown of small leaves thinned on its card rung), and a conifer's needle sprays, pictured on few
  // planes, came out denser than its needles (impostor.js calibrateCardCoverage matches them at the switch).
  const drawnCut = uniform(CARD_DRAWN_CUT);
  const cover = opts.cover ?? (opts.coverGain ? uniform(opts.coverGain) : null);
  const baseCut = cover ? drawnCut.div(cover) : drawnCut;
  let cut = cover ? baseCut : null;
  if (cover) mat.userData.cardCover = cover;
  if (opts.alphaDitherMip != null) {
    const fw = fwidth(uv().mul(float(t.albedo.image?.width ?? 512)));
    const w = log2(max(fw.x, fw.y).max(1e-4)).sub(opts.alphaDitherMip).clamp(0, 1);
    const [lo, hi] = opts.alphaDitherRange ?? [0.05, 0.95];
    // the dithered cut scales with the set's coverage gain too, as the plain one does
    const dither = interleavedGradientNoise(screenCoordinate.xy).mul(hi - lo).add(lo);
    cut = mix(baseCut, cover ? dither.div(cover) : dither, w);
    drawn.haze = { level: opts.alphaDitherMip, range: [lo, hi] };
  }
  // A view of a crossed twig pair leaves where it turns edge-on (cardEdgeFade): past the dither its cut rises above
  // any alpha. Only the main view reads it; the shadow pass keeps the plain cut, as the leaves are still there.
  if (opts.edgeFade) {
    const edgeFadeTerm = step(edgeOnKeep(), interleavedGradientNoise(screenCoordinate.xy)).mul(2);
    // the cut before the fade, and the fade: the horizon forest drops a pair's second view for its farther trees
    // and lets the remaining one keep every angle (horizon-forest.js mergedCardMaterial)
    mat.userData.cutBase = cut ?? baseCut;
    mat.userData.edgeFadeTerm = edgeFadeTerm;
    cut = (cut ?? baseCut).add(edgeFadeTerm);
  }
  mat.alphaTestNode = cut ?? baseCut; // the drawn cut, always through the node (the number is the shadow's)
  // Needles: their picture holds how much of each texel they fill (pictureTwigs), and that share is drawn (by-share.js)
  if (opts.fine) {
    const there = texture(t.albedo).a, edge = mat.userData.edgeFadeTerm;
    drawByShare(mat, { share: cover ? there.mul(cover).min(1) : there, card: attribute('aThickness', 'vec4').x, gone: edge ? edge.greaterThan(1) : null });
  }
  // the set's calibrated tone against LOD0's leaves (calibrateCardTone), on the colour and the backlight alike
  const tone = opts.tone ? cardToneNode(opts.tone, centerUniform) : null;
  if (tone || opts.tint) {
    const pictured = texture(t.albedo), colour = opts.tint ? recoloured(pictured.rgb, opts.tint.toward, opts.tint.amount) : pictured.rgb;
    mat.colorNode = vec4(tone ? colour.mul(tone) : colour, opts.fine ? 1 : pictured.a);
    if (opts.tint) drawn.tint = { base: new Color(1, 1, 1), ...opts.tint }; // (for the engine pack)
  }
  if (tone) mat.userData.cardTone = opts.tone;
  // the leaves' own thickness where the bake carries it (bakeLeafThickness), else the card's one per instance
  const thicknessColor = texture(t.trans).rgb
    .mul(t.thick ? texture(t.thick).r.mul(t.thick.userData.meanScale ?? 1) : attribute('aThickness', 'vec4').x).mul(transmit);
  mat.thicknessColorNode = tone ? thicknessColor.mul(tone) : thicknessColor;
  if (t.thick) mat.userData.leafThickness = t.thick; // the forest twins read the same
  shineThrough(mat, undefined, undefined, { tone });
  mat.userData.gltfDiffuseTransmission = { factor: 1.0, color: tr, map: t.trans };
  // Flat proxy cards are receivers neither for N8AO darkening nor crossed-plane
  // crease artifacts. Keep their bent normal in the MRT, but write aomask=0.
  mat.mrtNode = cardOutputs();
  return mat;
}

/**
 * Each leaf of a twig that is about to be pictured in its own shade: darker the more of the others hang over it, and on edge to the sky darker than level, and no two alike. A picture is lit as one face, whatever stands in it: its leaves, all
 * alike, ran together, and a limb close by looked like one giant leaf. (The mean stays the leaves' own: calibrateCardTone.)
 */
function shadeLeaves(piles, twig) {
  const m = new Matrix4(), n = new Vector3(), grey = new Color(), all = piles.flatMap((pile) => Array.from({ length: pile.count }, (_, i) => { pile.getMatrixAt(i, m); const at = new Vector3(0, 0.5, 0).applyMatrix4(m), size = n.setFromMatrixColumn(m, 1).length(); return { pile, i, at, size, level: Math.abs(n.setFromMatrixColumn(m, 2).normalize().y) }; }));
  const shades = all.map((l) => {
    let over = 0; for (const o of all) if (o.at.y > l.at.y + 0.03 * l.size) over += Math.max(0, 1 - Math.hypot(o.at.x - l.at.x, o.at.z - l.at.z) / (0.9 * o.size));
    return (0.45 + 0.7 * Math.exp(-0.7 * over)) * (0.7 + 0.4 * l.level) * (0.75 + 0.5 * ((l.i * 0.618034) % 1));
  }), raise = Math.max(1, 0.8 / (shades.reduce((a, b) => a + b, 0) / Math.max(1, all.length))); // (a shoot of very many leaves is no darker for it on the whole)
  all.forEach((l, k) => l.pile.setColorAt(l.i, grey.setScalar(Math.min(Math.max(1.25, shades[k]), raise * shades[k])))); // (none of them much brighter than a leaf)
  const gaps = twig ? Math.min(1, Math.max(0, all.length - 10) / 15) : 0; if (gaps) for (const { geometry } of piles) geometry.userData.gaps = gaps; // (a very full twig shows light tips and dark gaps between them: impostor.js ownColour)
}

/**
 * Whether a species' foliage-only twig cards stand as crossed pairs, the twig's front and side views. A real twig's
 * leaves surround it: one flat picture of them spreads them into a single plane, so face-on it reads as one leaf the
 * size of the whole twig, at a slant as a long frond, and edge-on the twig is bare. The few-leaved sprays on guide
 * stems (terminalStemsAreGuides) are small enough to stand single. A preset's crossedLod2Cards decides either way
 * (a narrow, see-through brush of needles is as full from any side, and crossed its two views add up).
 */
export function crossedTwigCards(species, maxLevel) {
  if (species.crossedLod2Cards != null) return !!species.crossedLod2Cards;
  const guideLevel = species.guideLevel ?? (species.terminalStemsAreGuides ? maxLevel : null);
  return guideLevel !== maxLevel;
}

/**
 * Bake 2-4 exemplar branch cards for a species, rooted at a chosen branch level.
 * Caller must pause its animation loop (renderer is re-targeted).
 *
 * @param {object} species  shaped species preset (params + foliage reflect GUI)
 * @param {object} assets   cached species assets (barkMat, leafMat, ...)
 * @param {object} opts     { size, variants, cardLevel } — cardLevel defaults to
 *                          the deepest level (per-twig cards); lower levels bake a
 *                          whole limb (branch + twigs + leaves) into one card.
 * @returns {Promise<{variants: Array, centerUniform} | null>}
 */
export async function bakeBranchCards(renderer, species, assets, opts = {}) {
  // pictured in the leaves' own colour: the panel's tint goes on when they are drawn (makeCardMaterial), as on the leaves
  const amount = assets?.leafTintAmount, held = amount?.value;
  if (amount) amount.value = 0;
  try { return await pictureTwigs(renderer, species, assets, opts); } finally { if (amount) amount.value = held; }
}

/** Whether a tree is so young that fewer than half of its shoots flower and bear (params.youth.flowers: grow-up.js): then its twigs are pictured without flowers and fruit; one that flowers on bare twigs wears little else, and is pictured in flower from its first ones on. (Two trees bring an age of their own and bear at every one.) */
export const tooYoungToFlower = (s) => !!s.foliage && s.age === undefined && s.params?.age < 1 && bearsAt(s.params.age, s.params.youth?.flowers ?? YOUTH.flowers) < (s.foliage.flowers === true ? 0.001 : 0.5);
const withoutFlowers = (s) => { const f = s.foliage, leafy = f.pictures?.filter((p) => !p.flower); return { ...s, fruit: null, foliage: { ...f, accents: f.accents?.filter((a) => a?.leafy), ...(leafy?.length && { pictures: leafy }), ...(f.flowers === true && { bareTwigs: true }) } }; };

/**
 * All the twig pictures a tree's farther levels wear, desktop and phone alike, for buildTree's `lodOpts.branchCards`: { byLevel, variants, centerUniform },
 * `byLevel` keyed `level:content` as tree.js asks for them. One set of its thinnest twigs, leaves alone (their wood is drawn). A willow's holds a whole feeder's curtain, from two
 * sides. null: a plant without leaves on twigs, or a bake that did not give every set (half a ladder would mix two kinds of cards).
 * `phone`: with those a phone's levels wear (phone-tree.js, phone-shrub.js), each leaf in them in its own shade: a tree's whole limbs beside its twigs (`level:limb`, one tone for both: LOD2 wears these and LOD1 those), and the leafy shoots of a shrub or a climber (`sprigs`)
 * and its flower heads (`heads`: head-cards.js), which wears none otherwise.
 */
export async function bakeCardSets(renderer, species, assets, { size = 512, variants = 3, phone = false } = {}) {
  if (tooYoungToFlower(species)) species = withoutFlowers(species);
  if (!species.foliage || (species.foliage.leavesPerBranch ?? 1) <= 0) return null;
  if (species.foliageType === 'sprayClusters') {
    const wears = phone && !species.foliage.kind && !species.params.bed && (species.foliage.clustersPerBranch ?? 2) > 0; // (herbs, ferns and mushrooms have leaves of their own)
    const set = !wears ? null : await bakeBranchCards(renderer, species, assets, { size: Math.max(64, size >> 1), variants, foliageOnly: true, sprigs: true, crossViews: true, noFlutter: true, shaded: true, tip: true });
    const heads = phone && !species.params.bed && assets.blooms?.grown?.head ? await bakeHeadCards(renderer, species, assets, { ...skeletonOf(species), size }) : null;
    return { byLevel: new Map([...(set ? [['sprigs', set]] : []), ...(heads ? [['heads', { variants: [heads], centerUniform: null }]] : [])]), variants: set?.variants ?? [], centerUniform: uniform(new Vector3()) };
  }
  const level = (species.params.levels ?? 3) - 1, curtains = species.foliage.mode === 'willowCurtains', crossed = curtains || !!species.crossedLod2Cards;
  const set = await bakeBranchCards(renderer, species, assets, { size, variants, cardLevel: level, foliageOnly: true, crossViews: crossed, noFlutter: crossed, gravityAligned: curtains, shaded: phone && !curtains, tip: phone && !curtains }); // (crossed pairs do not flutter: it tears them)
  if (!set) return null;
  const sets = { byLevel: new Map([[`${level}:fol`, set]]), variants: set.variants, centerUniform: set.centerUniform };
  if (phone && level > 2 && !curtains) { const whole = await bakeBranchCards(renderer, species, assets, { size: Math.max(64, size >> 1), variants, cardLevel: level - 1, foliageOnly: true, limbs: true, crossViews: true, noFlutter: true, shaded: true, tip: true, tone: set.variants[0].material.userData.cardTone }); if (whole) sets.byLevel.set(`${level - 1}:limb`, whole); }
  return sets;
}

/**
 * The box of a twig's cards, corner by corner. (Box3.setFromObject turns each pile's own box with the twig and takes the box of
 * that: a twig filled a sixth of its picture, and every card in the grove was three times as large as what it shows.)
 */
function contentBox(root) {
  const box = new Box3(), m = new Matrix4(), p = new Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const at = o.isMesh && o.geometry.attributes.position;
    for (let i = 0; at && i < (o.isInstancedMesh ? o.count : 1); i++) {
      if (o.isInstancedMesh) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
      for (let k = 0; k < at.count; k++) box.expandByPoint(p.fromBufferAttribute(at, k).applyMatrix4(m));
    }
  });
  return box;
}

const skeletonOf = (species) => (species.params.climb ? generateClimber : generateDichotomous)(species.params, new Rng(`${species.name}:cards`)); // (of a shrub, a climber or a herb)
/** The leafy shoots of a shrub or a climber, as the ends of a tree's twigs are: level 1 of 1. `leaves`: how many one of them carries. */
function shootsOf(species) {
  const { terminalStems, size = 1 } = skeletonOf(species), sprays = species.foliage.clustersPerBranch ?? 2;
  return terminalStems.map((s, id) => ({ ...s, id, parentId: -1, level: 1, maxLevel: 1, children: [], leaves: Math.max(1, Math.round(sprays * size * size)) }));
}

async function pictureTwigs(renderer, species, assets, opts) {
  const leafMat = opts.sprigs ? assets.clusterMat : assets.leafMat; if (!leafMat || !assets.barkMat) return null;
  const variantCount = opts.variants ?? 3;
  const size = opts.size ?? 512;
  const willowCurtains = species.foliage?.mode === 'willowCurtains';
  const gravityAligned = willowCurtains && !!opts.gravityAligned;
  // Ordinary leaves (not the willow's curtains or authored hanging sprays).
  const leafSet = !willowCurtains && species.foliage?.mode !== 'hangingSprays';
  const floorMin = species.foliage?.floorMin
    ?? species.foliage?.curtainFloorMin
    ?? species.params?.terminalFloorMin
    ?? 0;

  // The cards glow with the leaves' own backlight colour (foliage.transmit): with the
  // broadleaf default, a muted crown's card rung (the pomegranate's, the date palm's)
  // read lighter and yellower than the leaves it pictures.
  // See-through crowns (foliage.selfShadowFloor, e.g. tamarisk) carry their shadow
  // floor onto the card rung too, and the shadow's shadowAlphaCut. The leaves' alpha
  // haze (alphaDitherMip / alphaDitherRange) rides along for any species that sets it:
  // at the card rung's range LOD0 draws a tamarisk's thread-thin plumes as a fine
  // haze, and the cards, cut at a fixed alpha, drew the same plumes as solid fronds;
  // the olive's narrow leaves, cut at a fixed alpha on the cards' box-filtered mips,
  // fell out of them with distance until its far crown was bare wood.
  const f = species.foliage ?? {};
  const cardShade = {
    // one tone for the whole set, calibrated against LOD0's leaves once the tree stands (impostor.js calibrateCardTone)
    tone: opts.tone ?? makeCardTone(),
    // and one coverage gain (the drawn cut falls by it), calibrated against LOD0's coverage at the card switch
    // (impostor.js calibrateCardCoverage); a species' lod2CoverGain is where it starts, and what stays uncalibrated
    cover: uniform(species.lod2CoverGain ?? 1),
    ...(f.fine && { fine: true }), ...(f.transmit ? { transmit: f.transmit } : {}),
    ...(assets.leafTintNode && { tint: { toward: assets.leafTintNode, amount: assets.leafTintAmount } }),
    ...(f.alphaDitherMip != null ? { alphaDitherMip: f.alphaDitherMip, alphaDitherRange: f.alphaDitherRange } : {}),
    ...(f.selfShadowFloor != null ? {
      selfShadowFloor: f.selfShadowFloor,
      ...(f.shadowAlphaCut != null ? { shadowAlphaCut: f.shadowAlphaCut } : {}),
    } : gravityAligned ? {
      // Gravity-aligned curtain sheets receive the crown's shadow, as the vines they picture do (unshadowed, the
      // willow's sheets read flat and pale beside LOD0 and LOD1), with a floor so the seam where a crossed pair's
      // sheets meet never goes black (buildCardFoliage).
      selfShadowFloor: 0.3,
    } : {}),
  };
  // Fixed exemplar seed → deterministic cards independent of the live tree seed.
  const rng = new Rng(`${species.name}:cards`);
  const stems = opts.sprigs ? shootsOf(species) : generateSkeleton(species.params, rng).stems;
  const v = new Vector3();
  // Which branch level roots each card. Default = the deepest level (terminal
  // twigs → one card per twig, the classic hybrid LOD). A LOWER cardLevel bakes a
  // whole LIMB (branch + all its twigs + leaves) into ONE card, so reduced/mobile
  // LODs can DELETE that limb's geometry and show a single billboard of it — the
  // AAA "curve toward impostor" (each rung down bakes a bigger slice of the tree).
  const maxLevel = stems[0]?.maxLevel ?? 0;
  const cardLevel = opts.cardLevel ?? maxLevel;
  // A foliage-only twig set bakes its side view too when the LOD2 rung stands its twigs as crossed pairs
  // (crossedTwigCards, tree.js).
  const crossViews = gravityAligned || !!opts.crossViews
    || (!!opts.foliageOnly && leafSet && cardLevel === maxLevel && crossedTwigCards(species, maxLevel)), limbs = !!opts.limbs && leafSet && cardLevel < maxLevel;
  const byParent = childrenMap(stems);
  const roots = stems.filter((s) => s.level === cardLevel && s.points.length >= 2 && chordVec(s, v).lengthSq() > 1e-4);
  if (!roots.length) return null;

  // Exemplars from spread ARC-length percentiles — variety without atlas bloat.
  // (Arc length, not chord — the chord collapses on curved twigs; see stemArcLen.)
  // Leaf sets take the middle of each of n equal slices of the twigs by length (1/6, 1/2 and 5/6 for three): every
  // live twig is drawn by the exemplar nearest its own length (buildCardFoliage), so the picks must reach both ends.
  // Picks that stopped at the 65th percentile left the longest third of the twigs, the ones carrying most leaves, on
  // a card stretched to the 1.15 cap: leaves 15 % too large and the outer part of the twig bare.
  const sorted = [...roots].sort((a, b) => stemArcLen(a) - stemArcLen(b));
  const nPicks = Math.min(variantCount, 4);
  const fractions = leafSet
    ? Array.from({ length: nPicks }, (_, i) => (i + 0.5) / nPicks)
    : [0.25, 0.45, 0.65, 0.85].slice(0, nPicks);
  // A leaf set's exemplar is also a twig that leans as most of the tree's do: within the middle of its slice, the one
  // whose chord's elevation is nearest the twigs' median. The card pictures its leaves hanging from a twig at that
  // lean and every twig gets one, so an exemplar standing near upright (some trees' were) pictured its leaves
  // drooping back along it, and on the level twigs that make up most of a crown that read as one big pinnate leaf.
  const elevation = (s) => { chordVec(s, v); return v.y / Math.max(1e-9, v.length()); };
  const medianElev = leafSet ? sorted.map(elevation).sort((a, b) => a - b)[sorted.length >> 1] : 0;
  // Shoots that hang or turn up (foliage.droop) keep their way to the ground, however steep their twig is: turned with a level or a steep twig, the
  // picture of one at a middling slope lays them aslant, and the crown broke into slanting plates at the switch. Such a tree's exemplars are twigs of
  // different slopes (the middle of each slice by slope, there the one nearest the median length), and every twig takes the one nearest its own.
  const plumb = leafSet && (cardLevel === maxLevel || limbs) && Math.abs(species.foliage?.droop ?? 0) >= 45;
  const medianArc = plumb ? stemArcLen(sorted[sorted.length >> 1]) : 0;
  if (plumb) sorted.sort((a, b) => slopeOf(a) - slopeOf(b));
  const picks = fractions.map((f) => {
    const at = Math.floor(f * (sorted.length - 1));
    if (!leafSet) return sorted[at];
    if (plumb) {
      const few = Math.floor((sorted.length / nPicks) * 0.15), off = (s) => Math.abs(stemArcLen(s) - medianArc);
      return sorted.slice(Math.max(0, at - few), at + few + 1).reduce((a, b) => (off(b) < off(a) ? b : a));
    }
    const half = Math.floor((sorted.length / nPicks) * 0.3);
    let best = at, bestD = Infinity;
    for (let j = Math.max(0, at - half); j <= Math.min(sorted.length - 1, at + half); j++) {
      const d = Math.abs(elevation(sorted[j]) - medianElev) + Math.abs(j - at) * 1e-6; // ties: nearest the middle
      if (d < bestD) { bestD = d; best = j; }
    }
    return sorted[best];
  });
  // The tree's own reference length for lengthScaled leaf counts (leaf-cards.js leavesPerStem), from all of its
  // terminal stems: each exemplar is grown on its own below and must carry what its twig carries in the tree.
  const lengthRef = leafLengthRef(stems.filter((s) => s.level === maxLevel && s.points.length >= 2));

  const centerUniform = uniform(new Vector3());
  const thicknessRng = new Rng(`${species.name}:cards:thickness`);
  const variants = [];
  for (const [vi, stem] of picks.entries()) {
    // The exemplar is the root's WHOLE subtree, rebased by the root frame. At the
    // default (terminal) level the subtree is just the twig itself, so this stays
    // identical to the old per-twig bake.
    const sourceSubtree = limbs ? [stem, ...(byParent.get(stem.id) ?? []).filter((s) => s.level > cardLevel)] : subtreeOf(stem, byParent); // (a limb that parted from this one has a picture of its own)
    const sub = gravityAligned
      ? rebaseGravitySubtree(sourceSubtree, stem) : rebaseSubtree(sourceSubtree, stem);
    const subTerminals = sub.filter((s) => s.level === maxLevel);
    const group = new Group();
    // foliageOnly: bake LEAVES only, no twig tube in the card. For hybrid levels
    // that KEEP the real twig skeleton (keepTwigs), a card with the tube baked in
    // duplicates every twig — a cylinder AND a picture of that cylinder side by
    // side (glaring at the mobile near view). Collapse levels, whose real tubes
    // are deleted, bake the full twig+leaves content.
    const guideLevel = species.guideLevel ?? (species.terminalStemsAreGuides ? maxLevel : null);
    const branchStems = guideLevel == null ? sub : sub.filter((s) => s.level !== guideLevel);

    let twigGeo = null;
    if (!opts.foliageOnly && branchStems.length) {
      twigGeo = buildBranchGeometry(branchStems, { tileWorldSize: species.tileWorldSize ?? 1.5, tileThin: species.tileThin });
      // the plain tile: the bark layers' ground, up and sun are the tree's, not the bake frame's (tree.js)
      group.add(new Mesh(twigGeo, assets.barkMat?.userData?.plainTwin ?? assets.barkMat));
    }
    const frng = new Rng(`${species.name}:cards:${vi}`);
    // trunkClearRadius culls leaves near the WORLD axis (the real trunk). The exemplar
    // cluster is rebased to the ORIGIN, so leaving it on would cull the ENTIRE cluster
    // (every leaf sits within the radius of x=z=0) → empty cards (the red maple forest
    // "no leaves" bug). It only makes sense against the actual trunk, so force it off here.
    // FOLIAGE-ONLY cards bake their leaves on a STRAIGHTENED twig. The exemplar's
    // random curve put the leaf mass off the chord axis in a direction unrelated
    // to whatever real twig the card lands on — leaves floated in the air beside
    // their branch. (Full-content cards hid this: the baked tube moved WITH its
    // leaves.) Straight along the chord, the leaves hug the real twig underneath
    // — which the mobile near LOD decimates to its chord anyway.
    const leafStems = subTerminals.length ? subTerminals : sub;
    // A foliage-only twig of ordinary leaves grows its leaves where it grows in the
    // tree: straightened onto its chord from its own base, but with its own frames
    // and under the real gravity and light, exactly as LOD0 grows them; the finished
    // picture is then moved into the card frame (`holder`, below). Grown on a twig
    // stood upright instead, every leaf drooped toward the twig's base by the same
    // angle and opposite pairs lay in two planes square to the cameras: the card
    // baked a symmetric two-row comb that read as one pinnate frond the size of the
    // whole twig (a horse chestnut's palmate leaves turned giant), its edge-on rows
    // gone. A set that stands single (guide sprays of a few leaves, or a preset's
    // choice) keeps the upright twig: its one random-rolled picture showed the leaves
    // of a beech's sprays foreshortened, grown in place, and the crown went half bare.
    const worldTwig = !!opts.foliageOnly && leafSet && (cardLevel === maxLevel || limbs) && crossViews;
    let holder = null; // world -> card frame, for a world-grown twig
    if (worldTwig) {
      const chord = chordVec(stem, new Vector3());
      if (chord.lengthSq() < 1e-6) chord.copy(stem.points[1]).sub(stem.points[0]);
      chord.normalize();
      // Upright (the chord onto +Y), then the yaw that turns gravity's sideways part
      // to 45 degrees between +X and -Z: the front camera sees the twig from halfway
      // between its profile and above, the side camera from halfway between its
      // profile and below. The crossed pair stands as an X about the twig, and the
      // mobile rungs, which place the front view alone, show the twig as a mean of
      // its sides (a profile alone shows leaves that face the sky edge-on, a view
      // from above alone the hanging ones).
      const Y = new Vector3(0, 1, 0);
      const q = new Quaternion().setFromUnitVectors(chord, Y);
      const g = new Vector3(0, -1, 0).applyQuaternion(q);
      // (shoots that hang or stand up are seen whole in the profile alone: there the front camera takes that, the side camera the view from above)
      if (Math.hypot(g.x, g.z) > 1e-3) q.premultiply(new Quaternion().setFromAxisAngle(Y, (plumb ? Math.PI / 2 : (3 * Math.PI) / 4) - Math.atan2(g.x, g.z)));
      holder = new Group();
      holder.quaternion.copy(q);
      holder.position.copy(stem.points[0]).applyQuaternion(q).negate();
      holder.updateMatrixWorld(true);
    }
    const worldLeafStems = sourceSubtree.filter((s) => s.level === maxLevel);
    // Willow curtains synthesize their curved vines FROM the real feeder curve.
    // Straightening the foliage-only exemplar would erase their attachment arc.
    const bakeStems = limbs ? worldLeafStems : worldTwig
      ? (worldLeafStems.length ? worldLeafStems : [stem]).map((s) => {
        const dir = chordVec(s, new Vector3());
        if (dir.lengthSq() < 1e-6) dir.copy(s.points[1]).sub(s.points[0]);
        dir.normalize();
        let acc = 0;
        const pts = s.points.map((p, j) => {
          if (j > 0) acc += p.distanceTo(s.points[j - 1]);
          return s.points[0].clone().addScaledVector(dir, acc);
        });
        return { ...s, points: pts };
      })
      : (!opts.foliageOnly || willowCurtains) ? leafStems : leafStems.map((s) => {
        let acc = 0;
        const pts = s.points.map((p, j) => { if (j > 0) acc += p.distanceTo(s.points[j - 1]); return new Vector3(0, acc, 0); });
        return { ...s, points: pts, orients: s.orients.map(() => new Quaternion()) };
      });
    // the bake content goes in the card frame: world-grown twigs through their holder
    const content = holder ?? group;
    if (limbs) { // a whole limb, its twigs and their leaves, as it grows in the tree, its wood in the picture
      const wood = sourceSubtree.filter((s) => s.level !== guideLevel); twigGeo = buildBranchGeometry(wood, { tileWorldSize: species.tileWorldSize ?? 1.5, tileThin: species.tileThin });
      content.add(new Mesh(twigGeo, assets.barkMat?.userData?.plainTwin ?? assets.barkMat));
    }
    // Ordinary species bake their LOD0 leaves; authored hanging sprays must retain
    // their top-anchor/guide grammar or the bake silently turns them back into leaves.
    const bakeMode = opts.sprigs ? 'clusters' : willowCurtains
      ? 'willowCurtains'
      : species.foliage?.mode === 'hangingSprays' ? 'hangingSprays' : 'leaves';
    // The canonical feeder root sits near y=0, so a world-ground hem is invalid
    // during the reusable bake. Live placement clamps the finished sheet instead.
    const bakeCfg = {
      ...(species.foliage || {}), mode: bakeMode, trunkClearRadius: 0,
      hangFloor: null, curtainFloor: null, floor: null, floorMin: null,
      terminalFloor: null, terminalFloorMin: null, disableFloor: true,
      // Leaves bake as crossed quads. On the straightened twig a single flat blade at
      // the downAngle faces down and out, so the front camera sees little more than
      // its edge and small leaves fall under the alpha cut: single-quad species baked
      // nearly empty cards (LOD2 and the grove trees that draw it almost leafless).
      // The second, upright quad always shows. The live LOD0 keeps the species' own.
      // A twig grown in place and pictured from 45 degrees above and below its profile
      // needs it as much: with a paper birch's own single blades its cards covered 0.64
      // of LOD0's crown up close and 0.42 at the LOD2 switch (two quads: 1.14 and 0.91).
      // Bent leaves (foliage.blade) show from every side by themselves: a twig grown in place is pictured with its own, for the
      // crossed flat ones made a star of every hanging shoot, and a black walnut's crown a maple's with leaves half a metre wide.
      // lengthRef: the exemplar carries the leaves its twig carries in the tree (lengthScaled against the whole
      // tree). Measured against itself, each lone exemplar counted as one of the tree's longest twigs and took the
      // full leavesPerBranch, up to twice what LOD0 hangs there: the cards denser than the twigs they stand for, a
      // pine's needle tufts merged into one solid fan.
      ...(opts.sprigs ? { lengthRef, clustersPerBranch: stems[0].leaves } : bakeMode === 'leaves' ? { quads: worldTwig && species.foliage?.blade && species.foliage.quads === 1 ? 1 : Math.max(2, species.foliage?.quads ?? 2), lengthRef } : {}),
      // A crossed pair displays two real views at once, unlike the source
      // geometry where one projection owns each pixel. Bake a stable, slightly
      // thinner willow subset so the pair preserves the airy gaps of the direct
      // vines instead of adding both projections into an opaque fuzzy shell.
      ...(willowCurtains ? {
        vineKeepFraction: species.foliage?.groupedCardVineKeepFraction ?? 1,
      } : {}),
    };
    const leaves = species.foliage.bareTwigs ? null : buildFoliage(bakeStems, bakeCfg, frng, leafMat, null);
    const piles = leaves ? [leaves, ...splitPictures(leaves)] : []; if (piles.length) content.add(...piles); if (opts.shaded) shadeLeaves(piles, !opts.limbs && !opts.sprigs);
    // Fruit bakes INTO the cards (orchard species): the reduced LODs delete
    // the real fruit instances, so without this the tree visibly de-fruits at
    // the LOD2 switch. Anchored on the same (possibly straightened) stems the
    // leaves use — the card rotates as one picture at place time.
    // (Atlas fruit rides the card rung as real low-poly fruit instead — tree.js.)
    if (species.fruit && assets.fruitGeo && assets.fruitMat && !species.fruit.atlas && !opts.sprigs) {
      const fruitRng = new Rng(`${species.name}:cards:fruit:${vi}`);
      const perCard = { ...species.fruit, bakeCard: true, maxCount: 5, perBranch: 1 };
      const fruit = buildFruits(species.fruit.wood ? woodPieces(bakeStems, species.fruit.wood) : bakeStems, perCard, fruitRng, assets.fruitGeo, assets.fruitMat);
      if (fruit) content.add(fruit);
    }
    // Accent cards (atlas flowers) bake into the cards like fruit.
    if (species.foliage?.accents?.length && assets.leafMat && !opts.sprigs) {
      const baked = { ...species.foliage, accents: species.foliage.accents.filter((a) => a.cardBake !== false) };
      for (const m of buildAccentCards(bakeStems, baked, new Rng(`${species.name}:cards:accents:${vi}`), assets.leafMat, { stems: bakeStems, tag: `${species.name}:cards:${vi}`, rung: 0 })) content.add(m);
    }
    if (holder?.children.length) group.add(holder);
    if (!group.children.length) continue; // foliage-only exemplar with no leaves → nothing to bake

    if (leaves) leaves.computeBoundingBox?.();
    const box = contentBox(group);
    const center = box.getCenter(new Vector3());
    const sz = box.getSize(new Vector3());
    // Each orthographic view frames its own screen-horizontal extent. Using the
    // larger X/Z dimension for both made crossed willow sheets inflate the live
    // crown by 8–14% when the exemplar was much deeper than it was wide.
    const halfWByView = { front: Math.max(0.01, sz.x * 0.51), side: Math.max(0.01, sz.z * 0.51), top: Math.max(0.01, sz.x * 0.51) };
    const halfH = (sz.y / 2) * 1.02;
    const depth = Math.max(sz.x, sz.z) + 2;
    // crossViews (limb sets placed as CROSSED PAIRS): bake a REAL side view too,
    // exactly like the billboard. Reusing the front texture on the 90° twin put
    // imagery at azimuths where the limb has no geometry — the branch-intersection
    // GAPS at the cross seam. Two views agree wherever the planes meet.
    const views = [];
    for (const [name, dir, halfW] of crossViews
      ? [['front', new Vector3(0, 0, 1), halfWByView.front], ['side', new Vector3(1, 0, 0), halfWByView.side]]
      : [['front', new Vector3(0, 0, 1), halfWByView.front]]) {
      const cam = new OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, depth * 2);
      cam.position.copy(center).addScaledVector(dir, depth);
      cam.lookAt(center);
      views.push({ name, camera: cam });
    }
    if (opts.tip) { // (and from its tip: in the middle of a crown the twigs point at whoever looks at it, and a picture that stands along them is a streak from there)
      const deep = Math.max(0.01, sz.z * 0.51), cam = new OrthographicCamera(-halfWByView.top, halfWByView.top, deep, -deep, 0.1, sz.y * 2 + 2); cam.up.set(0, 0, -1); cam.position.copy(center); cam.position.y += sz.y / 2 + 1; cam.lookAt(center); views.push({ name: 'top', camera: cam });
    }
    const bakedAll = await bakeGroupToTextures(renderer, group, views, { size, ...(f.fine && { supersample: 3, shares: true }) });
    // an ordinary leaf set keeps each leaf's own thickness too (bakeLeafThickness)
    if (leafSet && leaves) {
      const thick = await bakeLeafThickness(renderer, group, views, Math.max(64, size >> 1));
      for (const { name } of views) bakedAll[name].thick = thick[name];
    }
    const baked = bakedAll.front;
    // ordinary leaf sets shade without their views' common facing (normalDetailMean)
    const detailMean = (channels) => (leafSet ? { normalMean: normalDetailMean(channels) } : {});

    // Bake-only geometry is disposable; the card quad is cached across rebuilds.
    twigGeo?.dispose();
    if (leaves) leaves.geometry.dispose();

    // per-instance wind heading×weight + anchor point (sway phase) — values
    // written per rebuild by buildCardFoliage. Weight is PACKED into aWindVec:
    // WebGPU caps pipelines at 8 vertex buffers and the forest twin (which
    // adds aTreeOrigin) sits exactly at that limit.
    const cardGeo = (view) => {
      const halfW = halfWByView[view];
      const horizontalScale = gravityAligned
        ? Math.max(0.5, Math.min(1, species.foliage?.groupedCardHorizontalScale ?? 1))
        : 1;
      const verticalScale = gravityAligned
        ? Math.max(0.75, Math.min(1.5, species.foliage?.groupedCardVerticalScale ?? 1))
        : 1;
      const geo = gravityAligned
        ? bowedCardGeometry(center, halfW, halfH, view, horizontalScale, verticalScale)
        : cardQuadGeometry(center, halfW, halfH, view);
      if (gravityAligned) {
        // Retain the analytic surface recipe so farther mobile rungs can rebuild
        // the same bowed sheet on a cheaper grid without rebaking its texture.
        geo.userData.willowBowed = {
          center: center.toArray(), halfW, halfH, view, horizontalScale, verticalScale,
        };
      }
      geo.userData.shared = true; // disposeTree must NOT free cached card geometry
      addThicknessAttribute(geo, MAX_CARD_INSTANCES, thicknessRng);
      geo.setAttribute('aWindVec', new InstancedBufferAttribute(new Float32Array(MAX_CARD_INSTANCES * 3), 3));
      geo.setAttribute('aAnchorPos', new InstancedBufferAttribute(new Float32Array(MAX_CARD_INSTANCES * 3), 3));
      return geo;
    };
    const geometry = cardGeo('front');
    // A twig of leaves standing as a crossed pair lets either view go where it turns edge-on (cardEdgeFade): the
    // other carries the twig there.
    const edgeFade = leafSet && crossViews && !!bakedAll.side;
    let side = null;
    if (crossViews && bakedAll.side) {
      const sgeo = cardGeo('side');
      // Matched SSS thickness across the pair — one card must not glow more than
      // its twin when backlit.
      sgeo.attributes.aThickness.array.set(geometry.attributes.aThickness.array);
      side = {
        geometry: sgeo,
        material: makeCardMaterial(bakedAll.side, centerUniform, { noFlutter: opts.noFlutter, edgeFade, ...cardShade, ...detailMean(bakedAll.side) }),
        textures: bakedAll.side,
      };
      side.material.userData.sideView = true; // the pair's second view (horizon-forest.js mergedCardMaterial)
    }
    let top = null; if (bakedAll.top) {
      const g = cardGeo('front'), P = g.attributes.position, deep = Math.max(0.01, sz.z * 0.51), w = halfWByView.top, y = center.y + 0.2 * sz.y; for (const [i, [a, b]] of [[-1, 1], [1, 1], [1, -1], [-1, -1]].entries()) { P.setXYZ(i, center.x + a * w, y, center.z + b * deep); g.attributes.normal.setXYZ(i, 0, 1, 0); }
      g.attributes.aThickness.array.set(geometry.attributes.aThickness.array); top = { geometry: g, material: makeCardMaterial(bakedAll.top, centerUniform, { noFlutter: opts.noFlutter, ...cardShade, ...detailMean(bakedAll.top) }), textures: bakedAll.top }; top.material.userData.pairedView = true;
    }
    const material = makeCardMaterial(baked, centerUniform, { noFlutter: opts.noFlutter, edgeFade, ...cardShade, ...detailMean(baked) });
    // The front view placed alone (the mobile rungs) has no partner to carry its twig: it keeps every angle.
    const loneMaterial = edgeFade
      ? makeCardMaterial(baked, centerUniform, { noFlutter: opts.noFlutter, ...cardShade, ...detailMean(baked) }) : null;
    // The two views of a pair flutter as one here (one instance transform, the same thickness per instance); the
    // grove's twin draws a fresh thickness per view, so it lets them sway without flutter (forestCardMaterial).
    for (const m of [material, side?.material, loneMaterial]) if (m && side) m.userData.pairedView = true;
    variants.push({
      geometry,
      material,
      loneMaterial,
      textures: baked,
      top,
      side,
      chordLen: stemArcLen(stem), // ARC length (stable), not the collapsing chord
      slope: plumb ? slopeOf(stem) : null, // the slope of the twigs it stands for (picks)
      minY: center.y - halfH,
      floorMin,
      // a world-grown twig: the way down in the card frame, which placement turns back to the ground
      down: holder ? new Vector3(0, -1, 0).applyQuaternion(holder.quaternion) : null,
    });
  }
  return variants.length ? {
    variants, centerUniform,
    foliageOnly: !!opts.foliageOnly, limbs,
    preserveGuideLength: species.foliage?.mode === 'hangingSprays',
    gravityAligned,
    floorMin,
  } : null;
}

/**
 * Exact low-discrepancy stem subset. Ranking only stable stem identity means
 * every lower keep fraction is a strict subset of every higher one, while the
 * returned array retains source order for deterministic card bucketing.
 */
export function stableStemSubset(stems, keepFraction) {
  const keep = Math.max(0, Math.min(1, keepFraction));
  if (keep >= 1) return [...stems];
  if (keep <= 0 || stems.length === 0) return [];
  const golden = 0.6180339887498949;
  const ranked = stems.map((stem, index) => {
    const identity = stem.id ?? index;
    return { stem, identity, score: ((identity + 1) * golden) % 1 };
  }).sort((a, b) => a.score - b.score || a.identity - b.identity);
  const keepN = Math.max(0, Math.min(
    stems.length,
    Math.round(stems.length * keep),
  ));
  const survivors = new Set(ranked.slice(0, keepN).map((entry) => entry.stem));
  return stems.filter((stem) => survivors.has(stem));
}

/**
 * Place one baked card per terminal stem (variant round-robin, random roll
 * about the branch axis). LOD2 passes keepFraction < 1 + a bigger growScale —
 * the SpeedTree "fewer and bigger" volume-preserving reduction.
 * stableKeep replaces Bernoulli thinning with an exact, deterministic,
 * low-discrepancy subset whose survivors nest as keepFraction decreases.
 * lookOut: a single card is turned about its twig until its face looks out of the crown, some to the left of
 * that and some to the right: from any side most of those one sees are seen from the front, and none on its edge. A twig that
 * points out of the crown itself shows its picture from the tip, where there is one (a phone's: bakeCardSets).
 * views: which pictures a crossed one shows, of 'front', 'side' and 'top', the one from the tip (the first two).
 *
 * @returns {Group} one InstancedMesh per variant
 */
export function buildCardFoliage(terminalStems, cards, rng, opts = {}) {
  const grow = opts.growScale ?? 1.2;
  const keep = opts.keepFraction ?? 1;
  const stableKeep = !!opts.stableKeep;
  // Whole-limb cards (mobile far rungs) place a CROSSED PAIR per limb, like the
  // final billboard. One flat quad per TWIG can vanish edge-on because hundreds of
  // neighbours at random rolls cover for it — but a lone LIMB card IS the canopy
  // where it stands, so edge-on it left a bare pole with streaks. The 90° twin
  // keeps the limb readable from every azimuth for +2 tris per limb.
  // opts.copies overrides the fan count (rosette terminal cards use 4 — the
  // crown is near-rotationally-symmetric, so one bake serves all four planes).
  const copies = opts.copies ?? (opts.crossed ? 2 : 1);
  const { variants, centerUniform } = cards;
  const gravityAligned = !!cards.gravityAligned;
  const twigRoll = !!cards.foliageOnly && !gravityAligned && !cards.preserveGuideLength;
  if (!terminalStems.length || !variants.length) return null;

  // Dome origin at the canopy BOTTOM (same convention as leaf materials — a
  // mid-canopy origin gives downward dome normals below it → black underside).
  const center = new Vector3();
  let minY = Infinity;
  for (const s of terminalStems) {
    center.add(s.points[s.points.length - 1]);
    for (const p of s.points) minY = Math.min(minY, p.y);
  }
  center.divideScalar(terminalStems.length);
  centerUniform.value.set(center.x, Math.min(minY - 0.5, center.y - 1), center.z);

  // Sparse, broad gravity cards cannot tolerate Bernoulli clumps or a fresh
  // random subset at every rung. Rank stable stem IDs by a golden-ratio
  // low-discrepancy score, take the exact requested count, then retain source
  // order for variant bucketing and placement. Thresholding one fixed ranking
  // guarantees that every farther subset is nested in every nearer one.
  const stableSurvivors = stableKeep && keep < 1
    ? new Set(stableStemSubset(terminalStems, keep))
    : null;

  // Bucket each terminal to the NEAREST-SIZE exemplar (by arc length), so the placement
  // scale s = liveArc/exemplarArc stays ~1 and the baked LEAVES don't get scaled up.
  // Round-robin bucketing put long terminals on short-exemplar cards → s up to 4× →
  // giant leaves. Nearest-match keeps every card's leaves ~their true (LOD0) size.
  const buckets = variants.map(() => []), sized = (stem) => stem.shoot?.k ?? 1; // (a young tree's shoots are shorter: grow-up.js)
  for (const stem of terminalStems) {
    if (stableSurvivors ? !stableSurvivors.has(stem) : keep < 1 && rng.next() > keep) continue;
    const bySlope = variants[0].slope != null, a = bySlope ? slopeOf(stem) : stemArcLen(stem) / sized(stem);
    let best = 0, bestD = Infinity;
    for (let vi = 0; vi < variants.length; vi++) { const d = Math.abs(a - (bySlope ? variants[vi].slope : variants[vi].chordLen)); if (d < bestD) { bestD = d; best = vi; } }
    buckets[best].push(stem);
  }

  const group = new Group();
  group.name = 'foliage';
  const m = new Matrix4();
  const q = new Quaternion();
  const qRoll = new Quaternion();
  const pos = new Vector3();
  const scl = new Vector3();
  const chord = new Vector3();
  const Y = new Vector3(0, 1, 0);

  const pointsOut = (stem) => { chordVec(stem, chord).normalize(); pos.copy(stem.points[0]).sub(center).setY(0).normalize(); pos.y = 0.35; return Math.abs(chord.dot(pos.normalize())) > 0.78; };
  const piles = buckets.flatMap((list, vi) => (opts.lookOut && copies === 1 && variants[vi].top ? [[vi, list.filter((s) => !pointsOut(s)), false], [vi, list.filter(pointsOut), true]] : [[vi, list, false]]));
  for (const [vi, list, fromTip] of piles) {
    if (!list.length) continue;
    const variant = variants[vi];
    // Crossed pairs with a REAL side bake (variant.side) put the 90° in the SIDE
    // GEOMETRY and give both meshes the SAME instance transform — the two views
    // agree at the seam (no branch-intersection gaps) and can never shear apart.
    // Legacy crossed sets (no side bake) fall back to two rolled copies of the
    // front texture; single-view twig sets stay one mesh, one copy.
    const paired = copies > 1 && variant.side;
    // opts.cloneGeometry: a PRIVATE per-call copy of the card quad. Two LOD
    // rungs placing from the SAME baked set write their per-instance
    // aWindVec/aAnchorPos into the same shared buffers — the rung built second
    // overwrote the first 2N of the earlier rung's 4N entries, so exactly half
    // its cards took the other level's wind frame and slid off their arms.
    // Fresh userData (no `shared` flag) → disposeTree frees the clone.
    const mk = (geo) => {
      const recipe = geo.userData?.willowBowed;
      if (recipe && opts.cardGrid) {
        const g = bowedCardGeometry(
          new Vector3().fromArray(recipe.center),
          recipe.halfW, recipe.halfH, recipe.view,
          recipe.horizontalScale, recipe.verticalScale,
          opts.cardGrid.cols, opts.cardGrid.rows,
        );
        // These are per-instance attributes, not surface attributes. Give each
        // rung private buffers just as cloneGeometry does, so wind writes from a
        // cheaper far rung cannot corrupt the cached/mobile-near sheet.
        for (const name of ['aThickness', 'aWindVec', 'aAnchorPos']) {
          const attr = geo.getAttribute(name);
          if (attr) g.setAttribute(name, attr.clone());
        }
        g.userData = {}; // transient per-rung geometry; dispose with the tree
        return g;
      }
      if (opts.cloneGeometry) {
        const g = geo.clone();
        g.userData = {};
        return g;
      }
      return geo;
    };
    const maxStems = paired
      ? MAX_CARD_INSTANCES
      : Math.floor(MAX_CARD_INSTANCES / Math.max(1, copies));
    const placed = list.length > maxStems ? list.slice(0, maxStems) : list;
    if (placed.length < list.length) {
      console.warn(
        `[SeedThree] Card variant ${vi} requested ${paired ? list.length : list.length * copies} instances; `
        + `clamped to MAX_CARD_INSTANCES (${MAX_CARD_INSTANCES}).`,
      );
    }
    const parts = paired
      ? (opts.views ?? ['front', 'side']).map((name) => ({ name, v: name === 'front' ? variant : variant[name] })).filter(({ v }) => v).map(({ name, v }) => ({ name, geo: mk(v.geometry), mat: v.material }))
      : fromTip ? [{ name: 'top', geo: mk(variant.top.geometry), mat: variant.top.material }] : [{ geo: mk(variant.geometry), mat: variant.loneMaterial ?? variant.material }];
    const perMesh = paired ? placed.length : placed.length * copies;
    const meshes = parts.map((p) => {
      const im = new InstancedMesh(p.geo, p.mat, perMesh);
      if (p.mat?.userData?.byShare) im.userData.snowSoft = true; // (as on its leaves)
      im.name = `cards${vi}${p.name ? `_${p.name}` : ''}`;
      return im;
    });
    const weights = new Float32Array(perMesh); // CPU copy for the forest rebinner
    const qChord = new Quaternion();
    const qInv = new Quaternion();
    const wv = new Vector3();
    const downLocal = new Vector3();
    let k = 0;
    for (const stem of placed) {
      // Sway weight: a per-twig card anchors near the tips, so its BASE weight is
      // already tip-like. A CROSSED limb card replaces the limb's whole canopy —
      // swaying it by the limb root's stiff base weight froze LOD2 while the
      // nearer LODs waved (the wind "mostly stopped" bug). Use the root's TIP
      // weight so the card moves like the foliage it stands in for — EXCEPT when
      // the caller pins windAt:'base' (rosette terminal cards: their joint with
      // the arm stub is visible, and tip amplitude slides the card off the arm).
      const useTip = opts.windAt ? opts.windAt === 'tip' : copies > 1;
      const weight = useTip
        ? (stem.winds?.[stem.winds.length - 1] ?? stem.winds?.[0] ?? 0.6)
        : (stem.winds?.[0] ?? 0.6);
      pos.copy(stem.points[0]);
      chordVec(stem, chord);
      const chordLen = chord.length();
      const refLen = stemArcLen(stem), whole = sized(stem); // stable size ref (chord collapses on curved twigs)
      if (refLen < 1e-3) continue;
      // Orient along the chord when it's meaningful; on a curled twig whose chord
      // nearly vanishes, fall back to the base-segment tangent so the card isn't
      // wildly mis-aimed (and, crucially, isn't scaled by a near-zero chord).
      if (gravityAligned) stemYawFrame(stem, qChord);
      else if (chordLen > 0.15 * refLen) qChord.setFromUnitVectors(Y, chord.divideScalar(chordLen));
      else qChord.setFromUnitVectors(Y, chord.copy(stem.points[1]).sub(stem.points[0]).normalize());
      // Reusable willow sheets are authored in the yaw frame; rolling them would
      // rotate their baked gravity/hem away from world Y. A foliage-only twig card
      // takes its roll from the twig's identity (stemRoll), so every rung that
      // places that twig's card (LOD1's inner twigs, LOD2, the mobile rungs) turns
      // it alike, whichever other twigs it places.
      let roll = gravityAligned ? 0 : twigRoll ? stemRoll(stem) : rng.range(0, Math.PI * 2);
      // A world-grown twig placed as a crossed pair (variant.down) takes the roll
      // that hangs its leaves toward the ground again, give or take ROLL_PLAY: the
      // pair stands as an X about the twig, each view at the lean it was baked
      // from. A twig standing straight up or down, here or in the bake, has no
      // such roll and keeps the random one, and so does a lone view, which
      // pictures the twig's mean side and serves any roll.
      if (!gravityAligned && (paired || fromTip) && variant.down) {
        downLocal.set(0, -1, 0).applyQuaternion(qInv.copy(qChord).invert());
        if (Math.hypot(downLocal.x, downLocal.z) > 0.2 && Math.hypot(variant.down.x, variant.down.z) > 0.2) {
          roll = Math.atan2(downLocal.x, downLocal.z) - Math.atan2(variant.down.x, variant.down.z)
            + (roll / Math.PI - 1) * ROLL_PLAY;
        }
      }
      if (opts.lookOut && !paired && !fromTip && !gravityAligned) {
        downLocal.set(pos.x - center.x, 0, pos.z - center.z).normalize(); downLocal.y = 0.35; downLocal.applyQuaternion(qInv.copy(qChord).invert());
        if (Math.hypot(downLocal.x, downLocal.z) > 0.25) roll = Math.atan2(downLocal.x, downLocal.z) + (roll < Math.PI ? 1 : -1) * (0.3 + 0.4 * ((roll / Math.PI) % 1));
      }
      // Arc-length ratio → ~1 (× grow). FOLIAGE-ONLY cards clamp the ratio hard:
      // the card scales its LEAVES with it, and at the mobile NEAR view a long
      // twig on a short exemplar reads as giant leaves (beech's wide twig-length
      // spread). Leaf size is sacred; a slightly short/long leaf run along the
      // twig is invisible next to wrong-sized leaves.
      let s = (refLen / whole / variant.chordLen) * grow;
      // Across the twig a foliage-only card never grows (sAcross): only along it, to span a longer twig. Three
      // exemplars cannot match every twig's length: a quarter of a crown's twigs ran more than 15 % past their nearest
      // exemplar, and their cards, scaled whole to the 1.15 cap, drew every leaf that much larger each way. Now such a
      // leaf is at most that much longer, never wider; on a short twig the card shrinks whole down to 0.85 (leaves a
      // little smaller), then only along the twig.
      let sAcross = s;
      if (cards.foliageOnly && !cards.preserveGuideLength && !gravityAligned) {
        s = Math.min(cards.limbs ? 1.4 : 1.15, Math.max(0.75, s));
        sAcross = Math.min(1, Math.max(0.85, s));
      } else if (cards.foliageOnly && !cards.preserveGuideLength) {
        s = Math.min(1.15, Math.max(0.75, s));
      }
      { const young = spraySize(stem); s *= young; sAcross *= young; }
      if (gravityAligned && variant.minY < -1e-4) {
        const floor = variant.floorMin ?? cards.floorMin ?? opts.floorMin;
        if (Number.isFinite(floor)) {
          const allowedDrop = pos.y - floor;
          if (allowedDrop <= 0) continue;
          s = Math.min(s, allowedDrop / -variant.minY);
        }
      }
      if (gravityAligned || !cards.foliageOnly || cards.preserveGuideLength) sAcross = s; // scaled whole
      if (s < 0.03) continue;
      scl.set(sAcross, s, sAcross);
      const rolls = paired ? [roll] : Array.from({ length: copies }, (_, ci) => roll + ci * Math.PI / copies);
      for (const r of rolls) {
        qRoll.setFromAxisAngle(Y, r);
        q.copy(qChord).multiply(qRoll);
        // wind heading×weight in card-local space + anchor for sway phase (wind.js), per axis of the card's scale
        qInv.copy(q).invert();
        wv.copy(WIND_DIR).applyQuaternion(qInv);
        wv.set(wv.x * weight / sAcross, wv.y * weight / s, wv.z * weight / sAcross);
        m.compose(pos, q, scl);
        for (const im of meshes) { // paired: identical transform on front + side
          im.geometry.attributes.aWindVec.setXYZ(k, wv.x, wv.y, wv.z);
          im.geometry.attributes.aAnchorPos.setXYZ(k, pos.x, pos.y, pos.z);
          im.setMatrixAt(k, m);
        }
        weights[k] = weight;
        k++;
      }
    }
    for (const [meshIndex, im] of meshes.entries()) {
      im.count = k;
      im.userData.windWeights = weights;
      im.instanceMatrix.needsUpdate = true;
      im.geometry.attributes.aWindVec.needsUpdate = true;
      im.geometry.attributes.aAnchorPos.needsUpdate = true;
      im.computeBoundingSphere();
      // Broad gravity-aligned sheets shadow one another at their intersections: one real
      // canopy-shadow caster per crossed pair, and the sheets receive with a shadow floor
      // (bakeBranchCards cardShade), so the seams shade like the gaps between the vines
      // instead of drawing black vertical slits through the grouped crown.
      im.castShadow = !gravityAligned || !paired || meshIndex === 0;
      im.receiveShadow = true;
      im.userData.lockShadowPolicy = gravityAligned;
      group.add(im);
    }
  }
  return group.children.length ? group : null;
}

// Forest twin of a card material: identical look, but the canopy-dome normal
// reads its origin from a PER-INSTANCE attribute (aTreeOrigin) instead of the
// hero tree's uniform — otherwise every forest tree shades as if its leaves
// belonged to one giant canopy centred on the hero (the lighting mismatch).
// Cached per source material so rebuilds don't recompile.
const forestMats = new WeakMap();
export function forestCardMaterial(srcMat) {
  let mat = forestMats.get(srcMat);
  if (mat) return mat;
  mat = new FarLitSSSMaterial({
    map: srcMat.map, normalMap: srcMat.normalMap, roughnessMap: srcMat.roughnessMap,
    alphaTest: srcMat.alphaTest, side: DoubleSide, roughness: 1.0, metalness: 0.0,
  });
  const base = positionWorld.sub(attribute('aTreeOrigin', 'vec3')).normalize().add(vec3(0, 0.45, 0));
  const raw = srcMat.normalMap ? texture(srcMat.normalMap).xyz.mul(2).sub(1) : vec3(0, 0, 0);
  const mean = srcMat.normalMap && srcMat.userData.normalMean; // the hero card's common facing (makeCardMaterial)
  const detail = mean ? raw.sub(vec3(...mean)) : raw;
  const nWorld = base.add(detail.mul(0.45)).normalize();
  mat.normalNode = cameraViewMatrix.mul(vec4(nWorld, 0)).xyz.normalize();
  // a see-through crown's cards keep their alpha haze and sparse shadow, and every card its shadow floor
  // (makeCardMaterial)
  if (srcMat.alphaTestNode) mat.alphaTestNode = srcMat.alphaTestNode;
  if (srcMat.maskShadowNode) mat.maskShadowNode = srcMat.maskShadowNode;
  if (srcMat.receivedShadowNode) mat.receivedShadowNode = srcMat.receivedShadowNode;
  if (srcMat.userData.byShare) drawByShare(mat, srcMat.userData.byShare);
  // Trees INSIDE the shadow frustum (world r < ~74) self-shadow with the real map; beyond it
  // the sun reaches each crown through the crown itself, as the grove's impostors take it
  // (impostor-material.js farSunShare, on the impostor's own crown sphere: main.js sets it with
  // horizon-forest.js farCrown): the sun's light scaled, the sky's not. (The albedo darkened by
  // the canopy dome's sun term left the sun on the crown's far side and the translucency
  // unshadowed: back-lit crowns glowed white past the map.)
  const treeOrigin = attribute('aTreeOrigin', 'vec3'), anchor = attribute('aAnchorPos', 'vec3');
  const farW = treeOrigin.xz.length().smoothstep(float(60), float(90));
  const uFarCrown = uniform(new Vector4(0, 6, 6, 1 / 6)), uFarSun = uniform(farSunParams());
  mat.userData.farCrown = uFarCrown; mat.userData.farSun = uFarSun;
  const treeScale = treeOrigin.sub(anchor).length().mul(uFarCrown.w);
  mat.sunScaleNode = farSunShare(positionWorld, anchor.add(vec3(0, uFarCrown.y.mul(treeScale), 0)), uFarCrown.z.mul(treeScale), farW, uFarSun);
  // per-tree foliage tint keyed on the slot's base (aAnchorPos): the grove's far
  // impostor applies the same one, so a tree keeps its colour across the switch
  const tint = groveTint(anchor.xz);
  // the card set's calibrated tone (makeCardMaterial) under the shadow map, read from the tree's canopy origin;
  // past it the crown-sphere sun share, matched to LOD0 on its own, takes over (as for the impostors' far variant)
  const tone = srcMat.userData.cardTone
    ? mix(cardToneNode(srcMat.userData.cardTone, anchor.add(vec3(0, uFarCrown.y.mul(treeScale), 0))), float(1), farW) : float(1);
  const leafTexel = texture(srcMat.map);
  mat.colorNode = vec4(snowed(leafTexel.rgb.mul(tint.mul(tone)), nWorld.y, 0.55), srcMat.userData.byShare ? 1 : leafTexel.a);
  const own = srcMat.userData.gltfDiffuseTransmission?.color ?? TRANSMIT, transmit = uniform(new Color().setRGB(...own));
  const dtMap = srcMat.userData.gltfDiffuseTransmission?.map;
  const leafThick = srcMat.userData.leafThickness; // each leaf's own, where the bake carries it (bakeLeafThickness)
  mat.thicknessColorNode = (dtMap ? texture(dtMap).rgb : uniform(1))
    .mul(leafThick ? texture(leafThick).r.mul(leafThick.userData.meanScale ?? 1) : attribute('aThickness', 'vec4').x).mul(transmit).mul(tone);
  shineThrough(mat, undefined, undefined, { tone });
  // A crossed pair's two views sway without flutter: the grove draws each view's thickness (the flutter's phase)
  // afresh, so fluttering they would part at the seam.
  mat.positionNode = foliageWindPosition(!srcMat.userData.pairedView);
  forestMats.set(srcMat, mat);
  return mat;
}

export function disposeBranchCards(cards) {
  // A facade may hold several per-level sets in `byLevel` (its `variants` alias the
  // deepest set, so iterate byLevel to avoid missing — or double-freeing — a set).
  const sets = cards.byLevel ? [...cards.byLevel.values()] : [cards];
  for (const set of sets) {
    for (const variant of set.variants) {
      for (const tex of Object.values(variant.textures)) tex.dispose();
      forestMats.get(variant.material)?.dispose(); // forest twin shares the maps
      variant.material.dispose();
      if (variant.loneMaterial) { forestMats.get(variant.loneMaterial)?.dispose(); variant.loneMaterial.dispose(); }
      variant.geometry.dispose();
      for (const other of [variant.side, variant.top]) if (other) { // crossed pairs carry a real side view (own bake + quad), shoots one from their tip
        for (const tex of Object.values(other.textures)) tex.dispose();
        forestMats.get(other.material)?.dispose();
        other.material.dispose();
        other.geometry.dispose();
      }
    }
  }
}
