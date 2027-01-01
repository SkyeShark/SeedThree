// Weber & Penn parametric tree skeleton generator (pragmatic subset).
//
// Produces a flat list of "stems" (trunk + branches at every level). Each stem is
// a spine polyline with a per-point radius; the mesh builder turns each into a
// tapered generalized cylinder. Foliage attaches at terminal-stem tips.
//
// Faithful to the paper where it matters for silhouette: per-level curve, taper,
// phyllotactic child placement, down-angle, Shape-based length distribution, the
// pipe-model radius law, base flare, and vertical tropism (AttractionUp). Segment
// splitting (nSegSplits) is approximated by BaseSplits multi-leader trunks for now.
//
// Import three math from 'three/webgpu' to avoid mixing with the bare 'three'
// entry (which the WebGPU docs warn against).

import { Vector3, Quaternion, Matrix4 } from 'three/webgpu';
import { Rng } from './rng.js';

const UP = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

function qAround(axis, deg) {
  return new Quaternion().setFromAxisAngle(axis, (deg * Math.PI) / 180);
}

// Weber-Penn ShapeRatio: distributes child-branch length along the trunk.
function shapeRatio(shape, ratio) {
  switch (shape) {
    case 0: return 0.2 + 0.8 * ratio;                   // conical
    case 1: return 0.2 + 0.8 * Math.sin(Math.PI * ratio); // spherical
    case 2: return 0.2 + 0.8 * Math.sin(0.5 * Math.PI * ratio); // hemispherical
    case 3: return 1.0;                                  // cylindrical
    case 4: return 0.5 + 0.5 * ratio;                   // tapered cylindrical
    case 5: return ratio <= 0.7 ? ratio / 0.7 : (1 - ratio) / 0.3; // flame
    case 6: return 1.0 - 0.8 * ratio;                   // inverse conical
    case 7: return ratio <= 0.7 ? 0.5 + 0.5 * ratio / 0.7 : 0.5 + 0.5 * (1 - ratio) / 0.3; // tend flame
    default: return 1.0;
  }
}

// unit_taper from nTaper (0 cylinder, 1 cone, 2 spherical-tip; fractional interp).
function unitTaper(nTaper) {
  if (nTaper < 1) return nTaper;
  if (nTaper < 2) return 2 - nTaper;
  return 0;
}

const DEFAULTS = {
  seed: 'tree',
  scale: 12, scaleV: 2,        // trunk length (m)
  levels: 3,
  ratio: 0.03,                 // trunk radius / trunk length
  ratioPower: 1.2,             // pipe-model child-radius falloff
  baseSize: 0.25,              // fraction of trunk that is bare before branching
  shape: 2,                    // hemispherical crown
  // Shape 8 takes the crown's own outline, as a photograph shows it: how far it reaches from the trunk at even heights from its foot
  // to its top, 1 = where it is widest, which length[1] gives as a share of the trunk's length. Every limb then grows just so long
  // that it ends there, however it leans and bends. The limbs of a trunk that divides low (trunkForkHeight) share one outline.
  crown: [0.7, 0.97, 1, 0.88, 0.62, 0.16],
  flare: 0.6,                  // how much the trunk widens to its foot
  foot: null,                  // the foot itself, where a species knows better than `flare` tells: { height } in metres,
                               // { spread } wider at the ground as a share of the trunk, { roots } how many ribs, { ribs }
                               // 0..1 how much of it is in them. false: only the old plain swell. A fluted trunk (a red cedar's): { folds } how
                               // many deep furrows climb it as far as { height }, { deep } how deep (a share of its radius), and { low }
                               // over which share of that height it swells to the ground
  lobes: 0, lobeDepth: 0,      // ribbed cross-section (cacti)
  attractionUp: 0.5,           // vertical tropism strength
  attractionUpMinLevel: 2,     // lowest level tropism applies to (1 = forks curl up)
  // ez-tree-style arbitrary growth force: bends every section toward `forceDir`
  // (world vector) with a per-section step of forceStrength/radius, so heavy limbs
  // resist and thin twigs comply. `attractionUp` stays the dedicated vertical case;
  // this is the general tropism (default strength 0 = no-op, existing trees unchanged).
  forceDir: { x: 0, y: 1, z: 0 },
  forceStrength: 0,
  forceMinLevel: 0,             // leave trunk/scaffolds rigid while guiding fine twigs
  forceLevelScale: null,        // optional per-level multiplier (heavy limbs sag less than fine shoots)
  trunkLean: 0,                 // 0..1: how far the trunk leans toward `forceDir` from its foot on. Unlike the force, which draws every
                                // section back to the same line, it leaves the rest of the way to the trunk's own bends and to `attractionUp`
  baseSplits: 0,               // extra trunks from the base (decurrent multi-leader)
  patch: null,                 // { spread, small, lean }: those trunks as a patch of stems, not one splayed base. They stand up
                               // to `spread` metres apart, the tallest in the middle, the outermost `small` times its height
                               // (0.55), each with its own thickness, foot and share of limbs, leaning out by `lean` degrees (5)
  baseSplitAngle: 20,
  // Optional true low fork: one shared bole reaches trunkForkHeight, then
  // divides into joined level-0 leaders. Unlike baseSplits this never clones a
  // complete crown at the soil and the leaders divide the L1 branch quota.
  trunkForkHeight: null,       // fraction of nominal trunk length; null disables
  trunkForkChance: 1,          // how many trees fork so, by the seed; the others keep one leader
  trunkForkApart: 0,           // with shape 8: each leader bears a crown of its own, to its own tip, with this share of the limbs; 0: all of them share one
  trunkForkUneven: 0,          // the leaders after the first are shorter by up to this share, by the seed
  trunkForkCount: 2,
  trunkForkAngle: 24,          // leader divergence half-angle (degrees)
  trunkForkAngleV: 6,
  trunkForkRadiusKeep: 0.72,   // near da Vinci R/sqrt(2)
  trunkForkBaseTaper: 0.18,    // preserve a substantial radius at the crotch
  trunkForkFlareScale: 1,
  // A trunk that parts, as an oak's or a maple's does in the open: it does not run on to the top. Between `starts` and `ends` it gives off its limbs
  // (branches[1] of them, the lowest leaning out by downAngle[1], each further one steeper by downAngleProgress[1]), each at a height of its own and
  // with its own share of the trunk's cross-section, and it ends in the last of them. Every limb runs to the crown's outline (`crown`, with length[1] its
  // width, as for shape 8) and parts again on its way; its boughs stand on all its parts, from branchStart[2] to branchEnd[2] of the whole way.
  //   starts, ends   [least, most], shares of the trunk's length, by the seed
  //   into           how many limbs the trunk ends in (2), or [least, most], by the seed
  //   more           up to so many limbs more or fewer, by the seed (0)
  //   share          [lowest, last] how much of the trunk's cross-section goes to the lowest limb and to the last, against each other ([1, 1.35])
  //   again          [[least, most], ...] where on its way a limb parts, once for each entry
  //   angle, angleV  how far apart the two parts head (50, 12), degrees; the thinner one turns off farther
  //   uneven         0..1 how unlike in thickness the limbs are, and the two parts of each (0.4)
  //   keep           how much of its thickness a limb still has where it parts (0.86)
  //   clear          how near the ground its limbs come, metres (2.6): from there on they run level; boughs and twigs to three and two quarters of it
  parting: null,
  decurrentTrunk: false,       // end leaders just beyond their last scaffold
  decurrentTrunkExtension: 0.018,
  forkChance: 0.82,            // dichotomous-fork frequency (tipCluster species)
  // Per child-level arrays (index = the level being created; [0] = trunk).
  length:    [1.0, 0.45, 0.4, 0.35],
  lengthV:   [0.0, 0.1, 0.1, 0.1],
  taper:     [1.0, 1.0, 1.0, 1.0],
  curveRes:  [10, 6, 4, 3],
  curve:     [10, 40, 40, 0],
  curveBack: [0, 0, 0, 0],
  curveV:    [40, 60, 60, 60],
  // A crooked stem: each of its sections strays from the stem's way to another side, by up to this share of curveV; and how many metres
  // a section is, where not a number of them says so (curveRes): old limbs bend as often in a small tree as in a large one.
  wander:    [0, 0, 0, 0],
  bendEvery: null,
  // Long, soft bends, for a trunk above all: how far (degrees) a stem's heading swings out from its way, to sides of the seed's choosing, and back. (`curve` and
  // `curveV` bend it in one plane, the same for every seed.) It leaves the ground upright, and its limbs are those its seed grows without it.
  swing:     [0, 0, 0, 0],
  zigzagAngle:  [0, 0, 0, 0], // alternating lateral heading per section
  zigzagAngleV: [0, 0, 0, 0],
  downAngle: [0, 60, 50, 45],
  downAngleV:[0, 20, 20, 20],
  rotate:    [0, 140, 140, 140], // ~golden-angle phyllotaxy
  rotateV:   [0, 20, 20, 20],
  whorlSize:  [1, 1, 1, 1],     // >1 groups children at one node (opposite/whorled branching)
  twist:     [0, 0, 0, 0],       // axial roll (radians) accumulated per section, per level
  // Optional child-placement profiles. Defaults reproduce the original even
  // distribution (trunk starts at baseSize; all other parents start at 10%).
  // distPower < 1 concentrates shoots toward the parent's distal end.
  branchStart: null,
  branchEnd: null,
  branchDistPower: null,
  downAngleProgress: [0, 0, 0, 0], // degrees added from first to last child node
  lengthScaleBase: [1, 1, 1, 1],
  lengthScaleTip: [1, 1, 1, 1],
  branchJitter: null,
  branchSpacing: null,
  branchMin: null,
  branchMax: null,
  steady: false,               // a dial ages one and the same plant (every stem draws from a stream of its own), instead of growing another at every step
  lengthAbsolute: null,
  lengthAbsoluteV: null,
  lengthMin: null,
  lengthMax: null,
  terminalFloor: null,
  terminalFloorV: 0,
  terminalFloorWave: 0,
  terminalFloorLobes: 3,
  terminalFloorMin: null,
  terminalFloorMax: null,


  branches:  [0, 30, 12, 0],    // children spawned by a stem at [level]
  // 0 = children distributed along the parent (broadleaf); 1 = children spawn
  // in the parent's last ~10% — dichotomous Y-forks (yucca, dragon tree).
  tipCluster: [0, 0, 0, 0],
  radialSegments: [10, 8, 6, 5],
};

export function defaultParams() {
  return structuredClone(DEFAULTS);
}

/**
 * @param {object} userParams  overrides merged onto DEFAULTS
 * @param {import('./rng.js').Rng} rng  threaded RNG (parent-before-children order)
 * @returns {{ stems: Array, tips: Array, params: object }}
 */
export function generateSkeleton(userParams, rng) {
  const p = { ...structuredClone(DEFAULTS), ...userParams };
  const stems = [];
  const tips = [];

  let trunkLen = p.scale + rng.vary(0, p.scaleV);
  // Dichotomous species: the trunk grows to the FIRST fork then splits, so its
  // length IS the height branching begins at. baseSize scales it (like the
  // oak's bare-trunk fraction) — lower = forks closer to the ground.
  if ((p.tipCluster?.[1] ?? 0) > 0.5) trunkLen *= 0.45 + 1.1 * (p.baseSize ?? 0.5);
  const trunkRadius = trunkLen * p.ratio;

  const forkHeight = Number.isFinite(p.trunkForkHeight) && !(p.trunkForkChance < 1 && rng.own('forks').next() >= p.trunkForkChance)
    ? Math.max(0.02, Math.min(0.85, p.trunkForkHeight))
    : null;
  const forkCount = Math.max(2, Math.round(p.trunkForkCount ?? 2));
  const useSharedBole = forkHeight != null && (p.baseSplits | 0) === 0;

  if (useSharedBole) {
    // Build the shared lower trunk without its ordinary L1 children. Its end
    // stays open and thick; the leader bases overlap it into one real crotch.
    buildStem({
      level: 0,
      origin: new Vector3(0, 0, 0),
      orient: new Quaternion(),
      length: trunkLen * forkHeight,
      radius: trunkRadius,
      taperOverride: p.trunkForkBaseTaper ?? 0.18,
      curveResOverride: Math.max(2, Math.round((p.curveRes?.[0] ?? 10) * forkHeight)),
      curveScale: forkHeight,
      suppressChildren: true,
      openTip: true,
      role: 'sharedBole',
      p, rng, stems, tips,
    });
    const base = stems[0];
    const forkOrigin = base.points.at(-1).clone();
    const forkOrient = base.orients.at(-1).clone();
    const forkRadius = base.radii.at(-1);
    const forkWind = base.winds.at(-1);
    const draw = p.steady ? rng.own('fork') : rng;
    const forkPlaneAz = draw.range(0, 360);
    const totalPrimary = Math.max(0, Math.round(p.branches?.[1] ?? 0));
    const quotaBase = Math.floor(totalPrimary / forkCount);
    const quotaExtra = totalPrimary % forkCount;

    const axis = { foot: new Vector3(0, trunkLen * p.baseSize, 0), top: new Vector3(0, trunkLen, 0), length: trunkLen };
    for (let t = 0; t < forkCount; t++) {
      const angle = Math.max(1, draw.vary(p.trunkForkAngle ?? 24, p.trunkForkAngleV ?? 6));
      const orient = forkOrient.clone()
        .multiply(qAround(Y, forkPlaneAz + (360 / forkCount) * t))
        .multiply(qAround(X, angle));
      // Preserve approximately the unforked vertical reach despite the initial
      // splay; cap compensation so a very wide edit cannot create giant arms.
      const compensation = Math.min(1.35, 1 / Math.max(0.72, Math.cos(angle * Math.PI / 180)));
      const small = t && p.trunkForkUneven > 0 ? 1 - p.trunkForkUneven * draw.next() : 1, leaderLength = trunkLen * (1 - forkHeight) * compensation * small;
      buildStem({
        level: 0,
        origin: forkOrigin,
        orient,
        length: leaderLength,
        radius: forkRadius * (p.trunkForkRadiusKeep ?? 0.72) * small,
        curveResOverride: Math.max(2, Math.round(
          (p.curveRes?.[0] ?? 10) * (1 - forkHeight) * (p.steady ? 1 : compensation), // (`steady`: as many sections at every angle, or its limbs would turn)
        )),
        curveScale: 1 - forkHeight,
        skipBaseFlare: true, footing: base.foot ? { ...base.foot, start: base.points.reduce((n, q, i) => n + (i ? q.distanceTo(base.points[i - 1]) : 0), 0), girth: base.radii[0] } : null,
        flareBase: forkRadius * (p.trunkForkFlareScale ?? 1),
        windBase: forkWind,
        crownAxis: p.trunkForkApart ? null : axis,
        crown: p.shape === 8 && !p.trunkForkApart ? { ...axis, wide: trunkLen * p.length[1], reach: p.crown, most: 1 } : null, // no leader stands out of the crown
        childCountOverride: p.trunkForkApart ? Math.round(totalPrimary * p.trunkForkApart) : quotaBase + (t < quotaExtra ? 1 : 0),
        decurrentEligible: true,
        role: 'trunkLeader',
        parentId: base.id,
        p, rng: p.steady ? draw.own(t) : rng, stems, tips,
      });
    }
  } else {
    const trunk = p.parting ? partedTrunk : buildStem;
    const nTrunks = 1 + (p.baseSplits | 0), patch = nTrunks > 1 ? p.patch : null, turned = patch ? rng.range(0, 360) : 0;
    for (let t = 0; patch && t < nTrunks; t++) {
      const out = Math.sqrt(t / (nTrunks - 1)), az = turned + t * 137.5 + rng.vary(0, 24), far = patch.spread * out * (1 + rng.vary(0, 0.18));
      const size = t ? (1 + ((patch.small ?? 0.55) - 1) * out) * (1 + rng.vary(0, 0.12)) : 1, a = (az * Math.PI) / 180;
      trunk({
        level: 0,
        origin: new Vector3(Math.sin(a) * far, 0, Math.cos(a) * far),
        orient: new Quaternion().multiply(qAround(Y, az)).multiply(qAround(X, (patch.lean ?? 5) * out + rng.vary(0, 2.5))),
        length: trunkLen * size,
        radius: trunkRadius * size,
        childCountOverride: Math.max(1, (p.branches?.[1] ?? 0) * size),
        decurrentEligible: true, // (each is a small tree of its own)
        p, rng, stems, tips,
      });
    }
    for (let t = 0; !patch && t < nTrunks; t++) {
      const orient = new Quaternion();
      if (nTrunks > 1) {
        // Splay multiple leaders out from the base.
        const az = (360 / nTrunks) * t + rng.vary(0, 20);
        orient.multiply(qAround(Y, az));
        orient.multiply(qAround(X, rng.vary(p.baseSplitAngle, 8)));
      }
      trunk({
        level: 0,
        origin: new Vector3(0, 0, 0),
        orient,
        length: trunkLen,
        radius: trunkRadius,
        ...(p.parting && nTrunks > 1 ? { radius: trunkRadius * nTrunks ** -0.3, childCountOverride: p.branches[1] / Math.sqrt(nTrunks) } : null), // (parted trunks share the girth and the limbs)
        // A normal one-trunk tree may shorten its leader just above the last
        // scaffold. Base-split clones stay full-length so one clone cannot be
        // trimmed by a child layout that belongs only to that cloned crown.
        decurrentEligible: nTrunks === 1,
        p, rng, stems, tips,
      });
    }
  }

  return { stems, tips, params: p };
}

// ---- a trunk that parts (params.parting) -------------------------------------------
//
// Leonardo's rule holds all the way up, nearly: what a fork's parts have of cross-section together is what the wood had below it, and a little more. So the trunk
// grows thinner by a step at each limb it gives off, nothing is ever thicker than what bears it, and the thinner part of a fork turns off the farther.
// A limb bows under its weight (curve, curveBack) as far as it leans: a level one whole, a steep one hardly.

const PIPES = 1 / 2.3; // (1 / 2 would be the rule to the letter; measured trees keep a little more)

function partedTrunk({ origin, orient, length, radius, childCountOverride, p, rng, stems, tips }) {
  const q = p.parting, uneven = q.uneven ?? 0.4, [least, most] = q.share ?? [1, 1.35], into = Math.max(2, Array.isArray(q.into) ? rng.int(...q.into) : q.into ?? 2), between = ([a, b]) => rng.range(a, b);
  const n = Math.max(into, Math.round((childCountOverride ?? p.branches[1]) + rng.vary(0, q.more ?? 0))), side = n - into;
  const ends = between(q.ends), starts = Math.min(ends * 0.96, between(q.starts ?? [p.baseSize, p.baseSize]));
  const share = Array.from({ length: n }, (_, i) => Math.exp(rng.vary(0, 1.3 * uneven)) * (least + ((most - least) * i) / (n - 1))), all = share.reduce((a, b) => a + b); share.forEach((s, i) => { share[i] = s / all; });
  const heights = Array.from({ length: side }, (_, i) => starts + (ends - starts) * Math.max(0, (i + rng.vary(0, 0.32)) / side));
  const lean = (i) => p.downAngle[1] + (p.downAngleProgress?.[1] ?? 0) * (i / (n - 1)) + rng.vary(0, p.downAngleV[1]);
  const limbs = []; let azimuth = rng.range(0, 360), left = 1;
  for (let i = 0; i < n; i++) { azimuth += i > side ? 360 / into + rng.vary(0, p.rotateV[1] * 0.6) : p.rotate[1] + rng.vary(0, p.rotateV[1]); limbs.push({ share: share[i], lean: lean(i), azimuth, height: i < side ? heights[i] : ends }); }

  // The trunk up to where it ends: a section to each limb, swelling toward it, and one past its shoulder, turning a little away from it. Where the next limb is near it does not grow slim between the two.
  const swell = (share, off, reach) => { const x = Math.min(1, (Math.abs(off) * length) / reach); return Math.sqrt(share) * (1 - x * x * (3 - 2 * x)); }, line = [{ at: 0, r: radius }], thick = (at) => radius * left ** PIPES * (1 - 0.1 * Math.min(1, at / starts)), first = limbs[0].height;
  for (let k = 1; k < 4; k++) line.push({ at: (first * k) / 4, r: thick((first * k) / 4) });
  for (let i = 0; i < side; i++) {
    const { height: at, share: s, lean: out, azimuth: a } = limbs[i], next = limbs[i + 1].height, shoulder = at + Math.min((next - at) * 0.6, (2.2 * radius * s ** PIPES) / length);
    limbs[i].ring = line.push({ at, r: thick(at) * (1 + 0.3 * Math.sqrt(s)) }) - 1; const turn = qAround(Y, a).multiply(qAround(X, (-0.32 * out * s) / left)).multiply(qAround(Y, -a)); left -= s;
    line.push({ at: shoulder, r: thick(shoulder) * (1 + 0.3 * Math.max(swell(s, shoulder - at, 2.2 * radius * s ** PIPES), swell(limbs[i + 1].share, next - shoulder, 2.4 * thick(shoulder)))), turn });
  }
  line.push({ at: ends, r: thick(ends) * 1.08 });
  for (let k = 4; k < line.length; k++) line[k].r = Math.max(line[k].r, line[k - 1].r - 0.4 * (line[k].at - line[k - 1].at) * length); // (and never in a step, where two limbs leave it side by side)
  for (const c of line) c.at /= ends;
  const bole = buildStem({ level: 0, origin, orient, length: length * ends, radius, line, curveScale: ends, sway: ends, suppressChildren: true, openTip: true, role: 'partedTrunk', p, rng, stems, tips });

  const up = Y.clone().applyQuaternion(orient), reach = p.shape === 8 ? p.crown : Array.from({ length: 7 }, (_, i) => shapeRatio(p.shape, 1 - i / 6));
  const outline = { foot: origin.clone().addScaledVector(up, length * p.baseSize), top: origin.clone().addScaledVector(up, length), wide: length * p.length[1], reach }, last = line.length - 1;
  for (const [i, { share: s, lean: out, azimuth: a, ring = last }] of limbs.entries()) {
    const angle = i < side ? out : Math.min(78, (out * into * (1 - s / left)) / (into - 1)), wide = outline.wide * (1 + rng.vary(0, p.lengthV[1] / p.length[1]));
    partedLimb({ origin: bole.points[ring].clone(), orient: bole.orients[ring].clone().multiply(qAround(Y, a)).multiply(qAround(X, angle)), radius: Math.min(0.94 * bole.radii[ring], radius * 0.9 * s ** PIPES), windBase: bole.winds[ring], parentId: bole.id, outline: { ...outline, wide }, bow: Math.min(1, angle / Math.max(1, p.downAngle[1])), p, rng, stems, tips });
  }
  return bole;
}

// A limb from its foot, or from where it parted (`from`, a share of its way), to where it parts next or ends on the crown's outline.
function partedLimb({ origin, orient, radius, from = 0, long, thick = radius, parted = 0, windBase, parentId, outline, bow, p, rng, stems, tips }) {
  const q = p.parting, clear = q.clear ?? 2.6, far = (o) => outline.wide * toOutline([origin, origin.clone().addScaledVector(Y.clone().applyQuaternion(o), outline.wide)], outline);
  orient = raised(orient, (clear - origin.y) / Math.max(1, (1 - from) * (long ?? outline.wide))); const out = far(orient);
  const rest = from ? Math.max(0.5, Math.min(1.3, out / ((1 - from) * long))) * (1 - from) * long : out; long ??= rest; // (a part that heads for the middle doesn't cross the whole crown)
  const next = q.again?.[parted], to = next ? Math.max(from + 0.08, Math.min(0.96, rng.range(next[0], next[1]))) : 1, length = (rest * (to - from)) / (1 - from), every = p.bendEvery?.[1];
  const limb = buildStem({
    level: 1, origin, orient, length, radius, way: { from, to, long, thick }, clear, bow, sway: to - from, curveScale: to - from, windBase, parentId, role: 'partedLimb', openTip: to < 1, p, rng, stems, tips,
    curveResOverride: every > 0 ? Math.max(to < 1 ? 1 : 2, Math.round(length / every)) : Math.max(2, Math.round(p.curveRes[1] * (to - from))),
    ...(to < 1 ? { taperOverride: 1 - (q.keep ?? 0.86) } : { crown: { ...outline, most: 1.25 } }),
  });
  if (to === 1) return;
  const big = 0.5 + rng.range(0, 0.5) * (q.uneven ?? 0.4), angle = Math.max(8, rng.vary(q.angle ?? 50, q.angleV ?? 12)), side = rng.next() < 0.5 ? -1 : 1, turn = 180 + side * rng.range(12, 105); // (the thinner one goes up or aside, seldom down)
  const end = limb.points.at(-1), there = levelled(limb.orients.at(-1)), r = limb.radii.at(-1), wind = limb.winds.at(-1);
  limb.openTip = r * (1 - big) ** PIPES > 0.024; // (thinner parts get no joint, branch-mesh.js: the wood is closed under them)
  for (const [s, around] of [[big, turn + 180], [1 - big, turn]]) {
    partedLimb({ origin: end.clone(), orient: levelled(there.clone().multiply(qAround(Y, around)).multiply(qAround(X, angle * (1 - s)))), radius: r * Math.min(0.94, s ** PIPES), from: to, long, thick, parted: parted + 1, windBase: wind, parentId: limb.id, outline, bow, p, rng, stems, tips });
  }
}

// The heading brought up, straight, until it climbs at least so steeply (`least`: metres up a metre; under 0 it may sink).
function raised(o, least) {
  const y = Y.clone().applyQuaternion(o), high = Math.max(-0.95, Math.min(0.6, least)), axis = new Vector3().crossVectors(y, UP);
  return y.y >= high || axis.lengthSq() < 1e-8 ? o : new Quaternion().setFromAxisAngle(axis.normalize(), Math.asin(high) - Math.asin(y.y)).multiply(o);
}

// The same heading, turned about itself until its X axis lies level: what bends about X then goes up or down.
function levelled(o) {
  const y = Y.clone().applyQuaternion(o), x = new Vector3().crossVectors(UP, y); if (x.lengthSq() < 1e-6) return o.clone();
  x.normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)));
}

// A trunk's foot (branch-mesh.js footWidth): some roots about it, no two alike. Drawn from a source of its own, so that the
// tree above it stays the one its seed always grew.
function footOf(p, radius, length, rng) {
  const own = p.foot ?? {}, n = Math.max(3, Math.round(own.roots ?? rng.range(4.6, 7.4))), turn = rng.range(0, Math.PI * 2), folds = Math.round(own.folds ?? 0);
  return {
    sink: 0, // (tree.js: how deep the plant stands in the ground)
    height: own.height ?? Math.min(1.6, Math.max(0.1, radius * (1.7 + 0.8 * Math.min(1, p.flare)))),
    spread: own.spread ?? 0.62 * Math.min(1.4, p.flare) ** 0.7,
    ribs: own.ribs ?? 0.8,
    run: own.run ?? 0.26,
    roots: Array.from({ length: n }, (_, i) => ({
      at: turn + ((i + rng.range(-0.26, 0.26)) / n) * Math.PI * 2, wide: (Math.PI / n) * rng.range(0.5, 0.82), much: rng.range(0.5, 1.25), high: rng.range(0.6, 1.25),
    })),
    // (each furrow between two roots, winding a little on its way up, none as deep, as wide or as high as the next)
    ...(folds > 0 && { low: own.low ?? 0.3, folds: Array.from({ length: folds }, (_, i) => ({
      at: turn + ((i + 0.5 + rng.range(-0.3, 0.3)) / folds) * Math.PI * 2, wide: rng.range(0.13, 0.24), deep: (own.deep ?? 0.2) * rng.range(0.45, 1.2), high: rng.range(0.62, 1), sway: rng.range(0.08, 0.26), turn: rng.range(0.9, 2.2), from: rng.range(0, Math.PI * 2),
    })) }),
  };
}

// How a stem's heading swings (params.swing), by the share of its length: two waves, the quicker one the smaller, each in a plane of its own.
function swingOf(much, length, height, its) {
  const rng = its ?? new Rng(`swing:${length.toFixed(5)}:${height.toFixed(4)}`), waves = [[0.85, 0.75, 1.2], [0.45, 0.34, 0.52]].map(([high, least, most]) => ({ high: much * high, to: rng.range(0, 360), from: rng.range(0, Math.PI * 2), wide: rng.range(least, most) }));
  return (t) => waves.reduce((q, { high, to, from, wide }) => q.multiply(qAround(Y, to)).multiply(qAround(X, high * Math.min(1, t / 0.2) * Math.sin(from + (t / wide) * Math.PI * 2))).multiply(qAround(Y, -to)), new Quaternion());
}

// How many times as long a limb has to grow to end on its crown's outline (params.crown).
function toOutline(points, { foot, top, wide, reach, most = 4 }) {
  const o = points[0], high = Math.max(0.1, top.y - foot.y), n = reach.length - 1;
  const beyond = (k) => {
    let far = -Infinity;
    for (let i = 1; i < points.length; i++) {
      const x = o.x + (points[i].x - o.x) * k, y = o.y + (points[i].y - o.y) * k, z = o.z + (points[i].z - o.z) * k, u = (y - foot.y) / high;
      const at = Math.max(0, Math.min(1, u)) * n, j = Math.min(n - 1, Math.floor(at)), r = (reach[j] + (reach[j + 1] - reach[j]) * (at - j)) * wide * Math.max(0, 1 - (u > 1 ? (u - 1) * 12 : Math.max(0, -u) * 18));
      far = Math.max(far, Math.hypot(x - foot.x - (top.x - foot.x) * u, z - foot.z - (top.z - foot.z) * u) - r);
    }
    return far;
  };
  let a = 0.02, b = a;
  while (b < most && beyond(b) < 0) { a = b; b += 0.05; }
  for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (beyond(m) < 0) a = m; else b = m; }
  return a;
}

function buildStem({
  level, origin, orient, length, radius, p, rng, stems, tips, parentId,
  curveResOverride, curveScale = 1, taperOverride, suppressChildren = false,
  skipBaseFlare = false, flareBase, windBase = 0.05, childCountOverride,
  decurrentEligible = false, openTip = false, role = null, crown = null, crownAxis = null,
  line = null, // its sections one by one: [{ at: share of its length, r, turn }]
  way = null,  // it is a part of a longer limb: { from, to } shares of the way, { long } metres that is, { thick } at its foot
  clear = null, // metres from the ground where it stops sinking, and its own shoots a little lower
  sway = 1,    // how much of its level's give in the wind it has
  bow = 1,     // how much of its level's curve and curveBack
  seat = null, // where it stands on the stem it grows from: { share: so far along it, turn: to which side, degrees about that stem's own way }
  footing = null, // a leader's: the foot of the bole it goes on from, { ...foot, start: how long that bole is, girth: how thick at the ground }, whose swell and flutes run on up it
}) {
  // (one straight piece only where the species asks for it: twigs hidden in their leaves, by the thousand)
  const curveRes = line ? line.length - 1 : Math.max(p.curveRes[level] === 1 ? 1 : 2, curveResOverride ?? (p.bendEvery?.[level] > 0 ? Math.round(length / p.bendEvery[level]) : p.curveRes[level] | 0));
  const segLen = length / curveRes;
  const taperValue = taperOverride ?? p.taper[level];
  const uTaper = unitTaper(taperValue);

  // Total curve for the stem, split across segments; curveBack makes an S.
  const curve = (p.curve[level] ?? 0) * curveScale * bow;
  const curveBack = (p.curveBack[level] ?? 0) * curveScale * bow;
  const curveV = (p.curveV[level] ?? 0) * curveScale;
  const zigzag = Math.max(0, p.zigzagAngle?.[level] ?? 0);
  const zigzagV = Math.max(0, p.zigzagAngleV?.[level] ?? 0);
  const zigzagPhase = zigzag > 0 && rng.next() < 0.5 ? -1 : 1;
  let zigzagHeading = 0;
  const strays = (p.wander?.[level] ?? 0) * (p.curveV[level] ?? 0); let strayTo = strays > 0 ? rng.range(0, 360) : 0;
  const swing = p.swing?.[level] > 0 ? swingOf(p.swing[level], length, origin.y, p.steady ? rng.own('swing') : null) : null;

  const points = [origin.clone()];
  const radii = [radius];
  const orients = [orient.clone()];

  const o = orient.clone();
  const pos = origin.clone();

  for (let i = 1; i <= curveRes; i++) {
    // A leaning trunk turns in its first section; the ring it stands on stays level on the ground.
    if (i === 1 && p.trunkLean && level === 0 && parentId == null) o.premultiply(new Quaternion().slerp(new Quaternion().setFromUnitVectors(Y, new Vector3(p.forceDir.x, p.forceDir.y, p.forceDir.z).normalize()), p.trunkLean));
    // Bend for this segment.
    let segCurve;
    if (line?.[i].turn) o.multiply(line[i].turn);
    if (curveBack === 0) segCurve = curve / curveRes;
    else segCurve = ((way ? way.from + (way.to - way.from) * (i / curveRes) <= 0.5 : i <= curveRes / 2) ? curve : curveBack) / (curveRes / 2);
    segCurve += rng.vary(0, curveV / curveRes);
    if (line && level === 0 && i === 1) segCurve = 0; // (a parted trunk rises straight out of its foot, which so lies level on the ground)
    o.multiply(qAround(X, segCurve));
    if (zigzag > 0) {
      // Alternate an absolute lateral heading around the centreline. Applying
      // the delta from the preceding target makes the path truly left/right,
      // rather than merely adding equal rotations that drift in one direction.
      const amplitude = Math.max(0, rng.vary(zigzag, zigzagV));
      const targetHeading = zigzagPhase * (i % 2 ? amplitude : -amplitude);
      o.multiply(qAround(Z, targetHeading - zigzagHeading));
      zigzagHeading = targetHeading;
    }

    // Vertical tropism: pulls a stem back toward vertical along its length. For
    // dichotomous species (yucca) this is the "elbow" — arms diverge at the
    // fork, then curl upward, making a candelabra instead of a splayed tripod.
    if (level >= (p.attractionUpMinLevel ?? 2) && p.attractionUp !== 0) {
      applyTropism(o, p.attractionUp / curveRes);
    }

    // Axial twist (ez-tree parity): roll the frame about its own tangent each
    // section — spins child azimuths + bark UVs around the stem without bending it.
    const twist = p.twist?.[level] ?? 0;
    if (twist) o.multiply(new Quaternion().setFromAxisAngle(Y, twist));

    // General growth force: bend toward forceDir with a per-section step that
    // scales inversely with radius (heavy limbs resist), starting at forceMinLevel.
    const levelForce = p.forceStrength * (p.forceLevelScale?.[level] ?? 1);
    if (levelForce && level >= (p.forceMinLevel ?? 0)) applyForce(o, p.forceDir, levelForce * segLen, radius * (1 - uTaper * (i / curveRes)));

    // A crooked stem's section heads to another side of its way than the one before it (a limb's first one less; a trunk's not at all: its foot stands level).
    let head = swing && (level > 0 || i > 1) ? o.clone().multiply(swing(line ? line[i].at : (i - 0.5) / curveRes)) : o;
    if (strays > 0) { strayTo += rng.range(100, 260); head = head.clone().multiply(qAround(Y, strayTo)).multiply(qAround(X, strays * rng.range(0.3, 1) * (i > 1 ? 1 : level > 0 ? 0.4 : 0))).multiply(qAround(Y, -strayTo)); }

    if (clear != null) head = raised(head, (clear - pos.y) / (1.6 * segLen));

    const fwd = Y.clone().applyQuaternion(head).normalize();
    pos.addScaledVector(fwd, line ? length * (line[i].at - line[i - 1].at) : segLen);

    // Radius taper along the stem; the terminal level closes to a point so the
    // (uncapped) tube is sealed and the rosette sits on it. Arm CHUNKINESS is
    // governed by forkRadiusKeep (per-fork step-down), NOT by tapering each arm
    // — so arms stay nearly trunk-thick and only the final tip narrows.
    const z = i / curveRes;
    let r = radius * (1 - uTaper * z);
    // The terminal level tapers to a point by DEFAULT (taper 1 ⇒ uTaper 1 ⇒ the
    // same radius*(1-z)), but only force it when taper is left at default — so an
    // edited terminal taper (e.g. L2 taper 0) actually takes effect. Open ends
    // from a lowered taper are sealed by the tip cap in branch-mesh.js.
    if (level === p.levels - 1 && taperValue >= 0.99) r = radius * (1 - z);
    if (line) r = line[i].r;
    r = Math.max(r, 0.002);

    points.push(pos.clone());
    radii.push(r);
    orients.push(head.clone());
  }

  if (crown) {
    const k = toOutline(points, crown), thick = crown.thickest ? Math.min(k ** p.ratioPower, crown.thickest / radius) : 1;
    for (let i = 0; i < points.length; i++) { points[i].sub(origin).multiplyScalar(k).add(origin); radii[i] = Math.max(0.002, radii[i] * thick); }
    length *= k; radius *= thick;
  }

  // A limb bends in rounds, not in corners: each corner cut off at a quarter of its two sides. `places` are the points' shares of its length from then on.
  let places = null;
  if (way && strays > 0 && points.length > 2) {
    const n = points.length - 1, cut = [{ at: 0, i: 0, t: 0 }]; for (let i = 1; i < n; i++) cut.push({ at: (i - 0.25) / n, i: i - 1, t: 0.75 }, { at: (i + 0.25) / n, i, t: 0.25 }); cut.push({ at: 1, i: n - 1, t: 1 });
    const P = cut.map(({ i, t }) => points[i].clone().lerp(points[i + 1], t)), R = cut.map(({ i, t }) => radii[i] * (1 - t) + radii[i + 1] * t), O = cut.map(({ i }, k) => orients[k ? i + 1 : 0].clone());
    points.splice(0, n + 1, ...P); radii.splice(0, n + 1, ...R); orients.splice(0, n + 1, ...O); places = cut.map((c) => c.at);
  }

  // Terminal guides may describe a curved hanging spray whose render card uses
  // the guide's arc length along its chord. Shorten the whole guide uniformly
  // when that card would cross the species' scalloped ground-clearance floor.
  let resolvedLength = length;
  if (level === p.levels - 1 && p.terminalFloor != null && points.length > 1) {
    let arcLength = 0;
    for (let i = 1; i < points.length; i++) {
      arcLength += points[i - 1].distanceTo(points[i]);
    }
    const chord = points[points.length - 1].clone().sub(origin);
    const chordLength = chord.length();
    const downward = chordLength > 1e-5 ? Math.max(0, -chord.y / chordLength) : 0;
    const azimuth = Math.atan2(origin.z, origin.x);
    const floor = Math.max(
      p.terminalFloorMin ?? -Infinity,
      Math.min(
        p.terminalFloorMax ?? Infinity,
        p.terminalFloor
          + (p.terminalFloorWave ?? 0) * Math.sin((p.terminalFloorLobes ?? 3) * azimuth)
          + rng.vary(0, p.terminalFloorV ?? 0),
      ),
    );
    const cardDrop = arcLength * downward;
    const allowedDrop = origin.y - floor;
    if (cardDrop > allowedDrop && cardDrop > 1e-5) {
      const scale = Math.max(0.02, Math.max(0, allowedDrop) / cardDrop);
      for (let i = 1; i < points.length; i++) points[i].sub(origin).multiplyScalar(scale).add(origin);
      arcLength *= scale;
    }
    resolvedLength = arcLength;
  }
  // The trunk's foot: a slight swell over its lowest part, and at the ground the roots (drawn by branch-mesh.js).
  const footed = () => footOf(p, radius, length, p.steady ? rng.own('foot') : new Rng(`foot:${length.toFixed(5)}`)), foot = level !== 0 ? null
    : !skipBaseFlare ? (p.foot !== false && (p.flare > 0 || p.foot) ? footed() : null)
    : footing; // (the leaders of a trunk that parts low stand on its foot)
  if (level === 0 && !skipBaseFlare && p.flare > 0) {
    for (let i = 0; i < points.length; i++) {
      const z = i / (points.length - 1);
      if (z < 0.15) radii[i] *= 1 + (foot ? 0.4 * p.flare * (1 - z / 0.15) ** 2 : p.flare * (1 - z / 0.15));
    }
  }

  // Fork flare (joined split geometry): a fork child's base swells to the
  // PARENT radius at the fork, so the diverging arms overlap the parent's end
  // and each other into one continuous-looking junction — the same overlapping
  // -base-flare trick the oak trunk uses for multi-leader bases. Closes the
  // "holes at junctions".
  if (flareBase) {
    for (let i = 0; i < points.length; i++) {
      const z = i / (points.length - 1);
      if (z < 0.35) radii[i] = flareBase * (1 - z / 0.35) + radii[i] * (z / 0.35);
    }
  }

  // Per-point wind weights, CONTINUOUS across forks: this stem starts at the
  // weight its parent had at the attachment point (windBase) and gains
  // flexibility toward its tip — so a child's base always sways exactly with
  // the parent ring it grows from (no joint separation in the wind shader).
  const flexGain = [0.3, 0.4, 0.5, 0.55][Math.min(level, 3)];
  const windTip = Math.min(1, windBase + flexGain * sway);
  const winds = points.map((_, i) =>
    windBase + (windTip - windBase) * Math.pow(places ? places[i] : i / (points.length - 1), 1.15));

  const stem = {
    level,
    points,
    radii,
    orients,
    winds,
    length: resolvedLength,
    radialSegments: p.radialSegments[level] ?? 6,
    lobes: level === 0 ? p.lobes : 0,
    lobeDepth: p.lobeDepth,
    maxLevel: p.levels - 1,
    openTip,
    role,
    ...(foot ? { foot } : null),
  };
  // Branch topology (DFS insertion order): id = index in `stems`, parentId points
  // at the stem this one grew from (-1 for a trunk). Lets a consumer gather a
  // stem's whole SUBTREE (branch + its twigs + leaves) — used by the sub-branch
  // card baker to collapse a limb into one billboard on reduced/mobile LODs.
  stem.id = stems.length;
  stem.parentId = parentId ?? -1;
  if (p.steady) { stem.key = rng.key; stem.seat = seat; } // (the name of its stream: what is made of it later draws from streams beside that one; and its place, which stays the same however the wood bends)
  stems.push(stem);

  // Record a foliage attachment tip for terminal stems.
  if (level === p.levels - 1) {
    tips.push({
      position: points[points.length - 1].clone(),
      orient: orients[orients.length - 1].clone(),
      length: resolvedLength,
    });
  }
  if (suppressChildren) return stem;

  // Spawn children (parent-before-children keeps RNG deterministic).
  const childLevel = level + 1;
  if (childLevel >= p.levels) return stem;

  // Children distributed over a configurable interval of the parent. A power
  // profile lets species such as willow retain an open structural interior by
  // concentrating fine shoots on the outer/distal portions of load-bearing limbs.
  const defaultStart = level === 0 ? p.baseSize : 0.1;
  const offsetStart = Math.max(0, Math.min(0.98, p.branchStart?.[childLevel] ?? defaultStart));
  const offsetEnd = Math.max(offsetStart + 0.01, Math.min(1, p.branchEnd?.[childLevel] ?? 1));
  // (a limb that parts bears its boughs over the same share of its whole way, whichever of its parts that falls on)
  const span = way ? way.to - way.from : 1, lowest = way ? Math.max(0.04, (offsetStart - way.from) / span) : offsetStart, highest = way ? Math.min(way.to < 1 ? 0.95 : 1, (offsetEnd - way.from) / span) : offsetEnd;
  const nChildren = Number.isFinite(childCountOverride)
    ? Math.max(0, Math.round(childCountOverride))
    : way ? Math.round(p.branchSpacing?.[childLevel] > 0 ? (length * (highest - lowest)) / p.branchSpacing[childLevel] : (p.branches[childLevel] ?? 0) * 0.6 * span * (highest - lowest))
      : childCount(level, childLevel, p, rng, length);
  if (nChildren <= 0) return stem;
  const distPower = Math.max(0.05, p.branchDistPower?.[childLevel] ?? 1);
  let azimuth = rng.range(0, 360);
  const tipC = p.tipCluster?.[childLevel] ?? 0;
  const whorlSize = Math.max(1, p.whorlSize?.[childLevel] | 0);
  const whorlNodes = Math.ceil(nChildren / whorlSize);
  // Dichotomous forks (yucca): all children spring from ONE node and diverge
  // by EQUAL, opposing angles in a shared plane (L-system F→F[+F][-F]). The
  // plane's orientation is randomized per node so the tree isn't 2D.
  const forkPlaneAz = rng.range(0, 360);
  // Per-fork radius: da Vinci area preservation would give R/√n (~0.707 per
  // binary fork), but real Joshua arms stay nearly as thick as the trunk, so
  // forkRadiusKeep (default 0.85) softens the step-down. Set it to 0.707 for
  // strict area preservation.
  const forkRadius = radius * (p.forkRadiusKeep ?? 0.85);

  const outline = level === 0 && p.shape === 8 ? { foot: crownAxis?.foot ?? points[0].clone().lerp(points.at(-1), offsetStart), top: crownAxis?.top ?? points.at(-1), reach: p.crown } : null;
  const share = crownAxis ? crownAxis.length / length : 1; // (length[1] is a share of the whole tree)
  let jitterNode = -1, nodeJitter = 0;
  let maxChildFrac = -Infinity;
  // `steady`: a dial ages one and the same plant. Every child draws from a stream of its own, and a shoot keeps its distance from its limb's foot: new ones come at the tip.
  const every = p.steady && level > 0 && p.branchSpacing?.[childLevel] > 0 ? p.branchSpacing[childLevel] / (length * (highest - lowest)) : 0;
  for (let c = 0; c < nChildren; c++) {
    const draw = p.steady ? rng.own(c) : rng;
    const whorlSlot = c % whorlSize;
    const nodeIndex = Math.floor(c / whorlSize);
    if (nodeIndex !== jitterNode) {
      jitterNode = nodeIndex;
      nodeJitter = draw.vary(0, p.branchJitter?.[childLevel] ?? 0);
    }
    const nodeT = every ? Math.min(1, (c + 0.5) * every) : ((whorlSize > 1 ? nodeIndex : c) + 0.5) / (whorlSize > 1 ? whorlNodes : nChildren);
    let spawnT = Math.pow(nodeT, distPower);
    let frac = Math.max(lowest, Math.min(highest, lowest + (highest - lowest) * spawnT + nodeJitter));
    if (way) spawnT = Math.max(0, Math.min(1, (way.from + span * frac - offsetStart) / (offsetEnd - offsetStart)));
    // Tip clustering: children spawn AT the parent's tip (frac→1) so they
    // emanate from one point and cover the parent's open tube end — no bare
    // spike above the fork.
    if (tipC > 0) frac = frac * (1 - tipC) + 1.0 * tipC;
    maxChildFrac = Math.max(maxChildFrac, frac);
    const seg = frac * curveRes;
    const si = places ? places.findLastIndex((at, i) => at <= frac && i < points.length - 1) : Math.min(curveRes - 1, Math.floor(seg));
    const st = places ? (frac - places[si]) / (places[si + 1] - places[si]) : seg - si;

    const cpos = points[si].clone().lerp(points[si + 1], st);
    const cor = orients[si].clone().slerp(orients[si + 1], st);
    const pradiusHere = radii[si] * (1 - st) + radii[si + 1] * st;

    const down = p.downAngle[childLevel]
      + (p.downAngleProgress?.[childLevel] ?? 0) * spawnT
      + draw.vary(0, p.downAngleV[childLevel]);
    const cOrient = cor.clone(); let turn = azimuth;
    if (tipC > 0.5) {
      // L-system F→F[+F][-F]: a junction that DIDN'T fork (nChildren===1)
      // continues nearly straight with a small wander — the single "F" run
      // between forks. A junction that forks sends its ≥2 children diverging
      // by EQUAL opposing angles in a shared, randomly-oriented plane (the
      // [+F][-F]), so the split is a clear V, never parallel.
      if (nChildren === 1) {
        cOrient.multiply(qAround(Y, draw.range(0, 360)));
        cOrient.multiply(qAround(X, draw.vary(0, 7)));
      } else {
        cOrient.multiply(qAround(Y, forkPlaneAz + (360 / nChildren) * c + draw.vary(0, 12)));
        cOrient.multiply(qAround(X, down));
      }
    } else if (whorlSize > 1) {
      // One shared node/azimuth per whorl; siblings divide the full circle evenly.
      // Successive nodes advance by rotate (90° gives dogwood's decussate pairs).
      if (whorlSlot === 0) azimuth += p.rotate[childLevel] + draw.vary(0, p.rotateV[childLevel]);
      turn = azimuth + (360 / whorlSize) * whorlSlot + draw.vary(0, p.rotateV[childLevel] * 0.15);
      cOrient.multiply(qAround(Y, turn));
      cOrient.multiply(qAround(X, down));
    } else {
      turn = azimuth += p.rotate[childLevel] + draw.vary(0, p.rotateV[childLevel]);
      cOrient.multiply(qAround(Y, azimuth));
      cOrient.multiply(qAround(X, down));
    }

    // Shape-driven child length; radius from da Vinci (forks) or pipe model.
    const shapeFrac = level === 0
      ? shapeRatio(p.shape, 1 - spawnT)
      : 1;
    const placementScale = (p.lengthScaleBase?.[childLevel] ?? 1) * (1 - spawnT)
      + (p.lengthScaleTip?.[childLevel] ?? 1) * spawnT;
    const absoluteLength = p.lengthAbsolute?.[childLevel];
    let rawLength;
    if (Number.isFinite(absoluteLength)) {
      rawLength = (absoluteLength + draw.vary(0, p.lengthAbsoluteV?.[childLevel] ?? 0)) * placementScale;
    } else {
      const lenFactor = p.length[childLevel] + draw.vary(0, p.lengthV[childLevel]);
      rawLength = (way ? way.long : length) * lenFactor * shapeFrac * placementScale;
    }
    const childLen = Math.max(
      p.lengthMin?.[childLevel] ?? 0.05,
      Math.min(p.lengthMax?.[childLevel] ?? Infinity, rawLength),
    );
    const above = clear == null ? null : clear * (level === 1 ? 0.75 : 0.67); if (above != null) cOrient.copy(raised(cOrient, (above - cpos.y) / childLen));
    let childRadius;
    if (tipC > 0.5) {
      // A single continuation keeps the parent radius (same arm); a real fork
      // steps down by forkRadiusKeep.
      childRadius = (nChildren === 1 ? radius * 0.97 : forkRadius) * (0.94 + 0.12 * draw.next());
    } else {
      const pipeRadius = way ? way.thick * Math.pow(childLen / way.long, p.ratioPower) : radius * Math.pow(childLen / length, p.ratioPower);
      childRadius = Math.min(pipeRadius, pradiusHere * 0.9);
    }

    buildStem({
      level: childLevel,
      origin: cpos,
      orient: cOrient,
      length: childLen,
      radius: childRadius,
      windBase: winds[si] * (1 - st) + winds[si + 1] * st, // inherit sway at the fork
      // fork children flare their base to the parent radius here → joined split
      flareBase: tipC > 0.5 ? pradiusHere : undefined,
      crown: outline && { ...outline, wide: childLen * share, thickest: pradiusHere * 0.9, ...(crownAxis ? { most: share * 0.9 } : null) }, // (a limb that heads for the middle doesn't cross the whole crown)
      clear: above, seat: { share: frac, turn },
      p, rng: draw, stems, tips,
      parentId: stem.id, // topology link — lets consumers gather whole subtrees
    });
  }

  if (decurrentEligible && p.decurrentTrunk && Number.isFinite(maxChildFrac)) {
    trimStemToFraction(stem, Math.min(
      1,
      maxChildFrac + Math.max(0, p.decurrentTrunkExtension ?? 0.018),
    ));
  }
  return stem;
}

// Shorten a generated leader after its children exist. Child origins are cloned,
// so this safely removes the bare apical spear while retaining a small wood stub
// beyond the highest scaffold and exact interpolated radius/orientation/wind.
function trimStemToFraction(stem, fraction) {
  const f = Math.max(0.02, Math.min(1, fraction));
  if (f >= 0.999999 || stem.points.length < 2) return;
  const last = stem.points.length - 1;
  const sample = f * last;
  const i = Math.min(last - 1, Math.floor(sample));
  const t = sample - i;
  const endPoint = stem.points[i].clone().lerp(stem.points[i + 1], t);
  const endRadius = stem.radii[i] * (1 - t) + stem.radii[i + 1] * t;
  const endOrient = stem.orients[i].clone().slerp(stem.orients[i + 1], t);
  const endWind = stem.winds[i] * (1 - t) + stem.winds[i + 1] * t;
  const keep = i + 1;
  stem.points.splice(keep, stem.points.length - keep, endPoint);
  stem.radii.splice(keep, stem.radii.length - keep, endRadius);
  stem.orients.splice(keep, stem.orients.length - keep, endOrient);
  stem.winds.splice(keep, stem.winds.length - keep, endWind);
  let arc = 0;
  for (let j = 1; j < stem.points.length; j++) {
    arc += stem.points[j].distanceTo(stem.points[j - 1]);
  }
  stem.length = arc;
}

// Number of children a stem spawns; deeper/shorter stems get fewer.
function childCount(level, childLevel, p, rng, parentLength) {
  const base = p.branches[childLevel] ?? 0;
  if (base <= 0) return 0;
  // Dichotomous forks: forkChance drives how often a node splits vs continues
  // as a single stem (no bloom that year). Higher = branchier / more arm tips.
  //   p(single)=1-fc,  p(triple)=0.2·fc,  p(double)=remainder
  if ((p.tipCluster?.[childLevel] ?? 0) > 0.5) {
    const fc = p.forkChance ?? 0.82;
    const r = rng.next();
    if (r < 1 - fc) return 1;
    if (r > 1 - 0.2 * fc) return 3;
    return 2;
  }
  if (level === 0) return Math.round(base);
  const spacing = p.branchSpacing?.[childLevel];
  if (spacing > 0) {
    const defaultStart = level === 0 ? p.baseSize : 0.1;
    const start = p.branchStart?.[childLevel] ?? defaultStart;
    const end = p.branchEnd?.[childLevel] ?? 1;
    const occupiedLength = parentLength * Math.max(0, end - start);
    const min = Math.max(1, p.branchMin?.[childLevel] ?? 1);
    const max = Math.max(min, p.branchMax?.[childLevel] ?? Infinity);
    const count = Math.max(1, Math.round(occupiedLength / spacing));
    return Math.max(min, Math.min(max, count));
  }
  return Math.max(1, Math.round(base * 0.6));
}

// Bend a section's growth toward an arbitrary world direction (ez-tree force).
// The rotation axis is (fwd × target), so when fwd already points at target the
// step is zero (no degenerate drift); the step is clamped to the remaining angle.
function applyForce(o, dir, strength, radius) {
  const target = new Vector3(dir.x, dir.y, dir.z);
  if (target.lengthSq() < 1e-9) return;
  target.normalize();
  const fwd = Y.clone().applyQuaternion(o);
  const axis = new Vector3().crossVectors(fwd, target);
  const sinFull = axis.length();
  if (sinFull < 1e-6) return;
  axis.divideScalar(sinFull);
  const fullAngle = Math.atan2(sinFull, fwd.dot(target));
  const step = strength / Math.max(radius, 0.05);
  const clamped = Math.max(-fullAngle, Math.min(fullAngle, step));
  o.premultiply(new Quaternion().setFromAxisAngle(axis, clamped));
}

// Rotate an orientation quaternion slightly toward world-up (or down if negative).
function applyTropism(o, amount) {
  const fwd = Y.clone().applyQuaternion(o);
  const target = amount >= 0 ? UP : UP.clone().negate();
  // Axis to rotate forward toward target.
  const axis = new Vector3().crossVectors(fwd, target);
  if (axis.lengthSq() < 1e-8) return;
  axis.normalize();
  const declination = Math.acos(Math.max(-1, Math.min(1, fwd.dot(target))));
  const angle = Math.abs(amount) * declination;
  o.premultiply(new Quaternion().setFromAxisAngle(axis, angle));
}
