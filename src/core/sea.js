// The lagoon, its reef and the open sea: one surface out to where the haze takes it.
//
// It is drawn closed, but shows its floor as clear water does. For every pixel the ray of the eye is bent where it enters the water and followed to the floor the island's map tells of (island.js islandMap):
// so the floor lies nearer than it is, and from low down one sees the water's own blue and not a hundred metres of slanting bottom. What comes back from there has lost its red on the way down and up again,
// for each colour by itself (LOST); the water adds the light it scatters. On top the surface mirrors the sky (open-sky.js, the table the dome shows) and the sun, by the slopes of its waves: those one can see
// are real slopes, those finer than a pixel only a number, how steep they are on the mean, and the wider the sun's path glitters.
//
// Three kinds of waves: the wind's, laid over one another from sheets (water-sheets.js) everywhere; the swell, which rises over the reef's edge, a real height in the mesh, and breaks there in foam; and what is
// left of it in the lagoon, low waves that steepen toward the beach. Those keep time with the swash that the ground carries (island-ground.js): the surface itself fades out over the wet sand where the depth
// goes to nothing. No further pass over the scene, no copy of it.

import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor } from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cos, dFdx, dot, exp, float, floor, fract, length, max, min, mix, mrt, normalView, normalize, output, positionLocal, positionWorld, pow, reflect, refract, sin, smoothstep, sqrt,
  texture, time, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { MAP_SIDE, SEA } from './island.js';
import { PaintedMaterial } from './painted-material.js';
import { WAVES_ACROSS } from './water-sheets.js';
import { WIND_DIR, sunDirectionUniform } from './wind.js';

export const LOST = vec3(0.36, 0.073, 0.039);             // how much of red, green and blue is lost in a metre of this water (as the e-th part)
const OWN_LAGOON = vec3(0.011, 0.086, 0.112);              // what the water itself throws back were it bottomless: in the lagoon, where fine chalk hangs in it,
const OWN_SEA = vec3(0.0032, 0.027, 0.078);                // and in the open sea
export const WET = vec3(0.70, 0.67, 0.635);                // what is left of the sand's colour when it is wet
const UP = vec3(0, 1, 0), INTO_WATER = 1 / 1.34, REACH = 60000; // (m: the last ring of the sea)

// ---- the wind's waves --------------------------------------------------------------------------------------------------------------------------------------------------------------

// The sheets laid over one another: a sheet's side (m), the way its waves run (radians off the wind), how steep they are on the open sea and in the lagoon.
const SHEETS = [[290, 0.05, 0.036, 0.0], [83, -0.32, 0.05, 0.010], [37, 0.46, 0.05, 0.016], [15.7, -0.14, 0.06, 0.034], [9.1, 0.86, 0.045, 0.034], [3.9, 0.22, 0.06, 0.046]];

/** What sea and ground both ask of the water: land(q): the map at a place; slopes(p, open, calm, foot). */
export function waterNodes({ map, sheets, sky }) {
  const land = (q) => texture(map, q.div(MAP_SIDE).add(0.5)), wind = Math.atan2(WIND_DIR.z, WIND_DIR.x);
  /** One sheet's slopes at p: its waves run on inside their groups, the groups at half their speed (water-sheets.js). */
  const sheet = (p, side, way) => {
    const c = Math.cos(wind + way), s = Math.sin(wind + way), k = (2 * Math.PI * WAVES_ACROSS) / side, beat = Math.sqrt(9.81 * k), t = time;
    const along = p.x.mul(c).add(p.y.mul(s)).sub(t.mul(beat / (2 * k))), across = p.y.mul(c).sub(p.x.mul(s)), f = texture(sheets.waves, vec2(along, across).div(side)), turn = t.mul(beat / 2);
    const q = f.xy.mul(cos(turn)).add(f.zw.mul(sin(turn)));
    return vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)));
  };
  /**
   * (slope x, slope z, how steep on the mean what is finer than a pixel is, squared).
   * @param open  0 in the lagoon, 1 outside (a node), or null: the lagoon everywhere
   * @param calm  0..1: how much of the longer waves is left near the shore (a node)
   * @param foot  a pixel's width on the water (m)
   * @param gust  how hard the wind blows there, 1 on the mean (a node)
   */
  const slopes = (p, open, calm, foot, gust = float(1)) => {
    const by = (tame, wild) => (open ? mix(float(tame), float(wild), open) : float(tame)); let sum = vec2(0), left = by(0.0052, 0.0125).mul(calm.mul(0.6).add(0.4)).mul(gust);
    for (const [side, way, wild, tame] of SHEETS) {
      if (!open && !tame) continue;
      const steep = by(tame, wild).mul(side > 12 ? calm : calm.mul(0.55).add(0.45)).mul(side < 100 ? gust : 1).toVar(), gone = foot.mul(WAVES_ACROSS / side).pow(2).mul(-3.6).exp().oneMinus();
      sum = sum.add(sheet(p, side, way).mul(steep)); left = left.add(steep.mul(steep).mul(gone));
    }
    return vec3(sum, left);
  };
  return { land, slopes, sheet, sheets, sky };
}

// ---- the swell and the waves at the beach --------------------------------------------------------------------------------------------------------------------------------------------

const SINES = [[0.83, 0.56, 2.39, 0, 0.21], [-0.61, 1.17, 4.21, 1.3, 0.16], [1.63, -0.49, 1.73, 4, 0.13]]; // each: how often along x and z, how far on for the next landscape, where it begins, how high
/** A value that wanders smoothly between 0 and 1 over the sea, three long sines without any detail; `size`: metres from one of its crests to the next; every whole number `n` has a landscape of its own. */
export const wander = (p, size, n = float(0)) => { const q = p.mul((2 * Math.PI) / size); return SINES.reduce((sum, [x, z, k, a, s]) => sum.add(sin(q.x.mul(x).add(q.y.mul(z)).add(n.mul(k)).add(a)).mul(s)), float(0.5)); };
/** The same as a number, for what is set out before anything is drawn. */
export const wanderAt = (x, z, size, n = 0) => { const u = (x * 2 * Math.PI) / size, v = (z * 2 * Math.PI) / size; return SINES.reduce((sum, [a, b, k, c, s]) => sum + Math.sin(u * a + v * b + n * k + c) * s, 0.5); };
const PERIOD = 5.4; // s from one wave to the next at the beach
/** The time of the waves at the beach: a whole number whenever one arrives at the water's edge there. */
export const beachBeat = (p) => time.div(PERIOD).add(wander(p, 150).mul(2.3)).add(wander(p, 41).mul(0.3));

/**
 * The swash, in step with the low waves that come in over the lagoon (beachBeat): { front: where the water ends now (m inland of its mean edge); wet: 0..1 how freshly the sand at `d` was washed;
 * damp: 0..1 how dark it is from this wave and the four before it, each with an edge of its own, the older the paler, all of them soft toward the land; age: 0..1 of this wave's time }. A wave runs up fast and slides back slowly; how far it comes differs along the shore and from one to the next.
 */
export const swashAt = (p, d) => {
  const beat = beachBeat(p).toVar(), nth = floor(beat).toVar(), age = fract(beat).toVar(), comes = (n) => wander(p, 23, n).mul(2.9).add(wander(p, 7.7, n.add(3)).mul(0.5)).add(0.15), top = comes(nth).toVar(), before = comes(nth.sub(1));
  const front = sin(pow(age, 0.6).mul(Math.PI)).mul(top.add(1.2)).sub(1.2).toVar(), reached = age.greaterThan(0.315).select(top, front), under = (edge) => smoothstep(0.10, -0.45, d.sub(edge)); // (it turns at 0.315 of its time)
  const reach = (edge, wide) => smoothstep(edge.add(wide), edge.sub(wide * 0.8), d), older = [2, 3, 4].map((k) => reach(comes(nth.sub(k)).add(0.12 * k), 0.16 + 0.09 * k).mul(0.86 - 0.15 * k)), damp = [reach(before.add(0.06), 0.22).mul(0.80), ...older].reduce((a, b) => max(a, b), reach(reached, 0.10).mul(0.92)).toVar();
  return { age, front, damp, wet: max(under(reached).mul(smoothstep(1.35, 0.35, age).mul(0.8).add(0.2)), under(before).mul(smoothstep(0.55, -0.4, age).mul(0.8).add(0.12))).toVar() };
};

/** The low waves of the lagoon on their way in, w metres out from the shore (sqrt: the shallower, the slower): { slope: along the way out, crest: 0..1, breaks: 0..1 }. */
const shoaling = (p, w) => {
  const root = sqrt(w.mul(1.18).add(0.98)).toVar(), beat = beachBeat(p).add(root.sub(0.99).mul(1.7 / PERIOD)).add(0.5).toVar(), nth = floor(beat), x = fract(beat).sub(0.5).mul(PERIOD).mul(root).toVar(); // (m behind the crest)
  const long = w.mul(0.055).add(mix(float(0.42), float(0.95), smoothstep(-0.2, 0.2, x))).toVar(), high = smoothstep(0.1, 3.5, w).mul(exp(w.div(-19))).mul(wander(p, 33, nth).mul(1.1).add(0.3)).mul(0.085), s = x.div(long).toVar(), bell = exp(s.mul(s).negate()).toVar();
  return { slope: bell.mul(s).mul(-2).mul(high).div(long), crest: bell, breaks: smoothstep(3.4, 0.9, w).mul(smoothstep(0.34, 0.6, wander(p, 27, nth.add(5)))) };
};

const APART = 27, SWELL = 8.5; // m and s from one crest of the swell to the next where it breaks
/** The swell at the reef, `out` metres outside its edge: { behind: m seaward of the last crest, breaks: 0..1 how much of it is foam, height (m), slope (of it, along the way out) }. */
const swellAt = (p, out, force) => {
  const beat = out.div(APART).add(time.div(SWELL)).add(wander(p, 330).mul(2.1)).add(wander(p, 77).mul(0.22)).toVar(), nth = floor(beat), behind = fract(beat).mul(APART).toVar();
  const run = wander(p, 104, nth).mul(0.72).add(wander(p, 39, nth.add(7)).mul(0.28)).toVar(), zone = smoothstep(7, -3, out).mul(smoothstep(-44, -9, out)).mul(force), breaks = smoothstep(0.44, 0.68, run.mul(0.86).add(zone.mul(0.20))).mul(zone).toVar(); // (long runs of white, and gaps)
  const high = smoothstep(-40, -4, out).mul(smoothstep(40, 14, out)).mul(force).mul(run.mul(0.9).add(0.35)).mul(0.9), side = mix(float(1.9), float(5.2), smoothstep(2.2, 3.2, behind)), s = behind.sub(2.7).div(side), bell = exp(s.mul(s).negate());
  return { behind, breaks, height: bell.mul(high), slope: bell.mul(s).mul(-2).mul(high).div(side) };
};

// ---- what a surface of water shows ---------------------------------------------------------------------------------------------------------------------------------------------------

/** How much a rough sea mirrors of the light around it: `c` the cosine between surface and viewer, `rough` the steepness (squared) of what is too fine to see (Bruneton's fit). */
export const mirrorsOf = (c, rough) => { const s = sqrt(rough); return pow(c.oneMinus(), exp(s.mul(-2.69)).mul(5)).div(pow(s, 1.5).mul(22.7).add(1)).mul(0.98).add(0.02); };

/** The sun in a surface of so steep facets: radiance for a lamp of strength 1. */
export const glitter = Fn(([N, V, L, rough]) => {
  const h = normalize(V.add(L)), c = max(dot(N, h), 0.05), c2 = c.mul(c), tan2 = c2.oneMinus().div(c2), nv = max(dot(N, V), 0.04), nl = max(dot(N, L), 0.0);
  const D = exp(tan2.negate().div(rough)).div(rough.mul(Math.PI).mul(c2).mul(c2)), F = pow(dot(L, h).clamp(0, 1).oneMinus(), 5).mul(0.98).add(0.02);
  const hidden = (n) => { const a = n.div(sqrt(rough.mul(max(n.mul(n).oneMinus(), 1e-4)))), low = a.mul(3.535).add(a.mul(a).mul(2.181)).div(a.mul(2.276).add(a.mul(a).mul(2.577)).add(1)); return a.greaterThan(1.6).select(float(1), low); };
  return D.mul(F).mul(hidden(nv)).mul(hidden(nl)).div(nv.mul(4)).mul(smoothstep(0, 0.02, nl));
});

export const NET = { sharp: 8.5, floor: 0.35, soft: 2.6 }; // what the net's sheet is multiplied by, and what lies under its sharp lines, so that light is moved about and none is lost or added
/** The net of light on a bottom so deep, seen from so far: a factor, 1 on the mean. (From some fifty metres on its meshes would be a pattern like scales; there one sees the long waves instead.) */
export const netOfLight = (sheets, q, deep, away) => {
  const a = texture(sheets.net, q.div(3.6).add(vec2(time.mul(0.021), time.mul(0.013)))), b = texture(sheets.net, vec2(q.y, q.x).div(4.7).sub(vec2(time.mul(0.017), time.mul(-0.019))));
  const sharp = min(a.r, b.r).mul(NET.sharp).add(NET.floor), near = a.g.add(b.g).mul(NET.soft), far = a.b.add(b.b).mul(NET.soft), c = mix(mix(near, sharp, smoothstep(0.12, 0.6, deep)), far, smoothstep(1.4, 4.5, deep));
  return mix(float(1), c, smoothstep(0.015, 0.22, deep).mul(exp(deep.mul(-0.22))).mul(exp(pow(away.div(52), 1.5).negate())));
};

/** Foam from the lace's picture `v` (water-sheets.js): amount 0 none, a little its knots, more a net with holes, 1 closed. `soft`: more of it where the lace is finer than a pixel. */
export const foamOf = (v, amount, soft = float(0.12)) => { const t = mix(float(1.15), float(-0.2), amount); return smoothstep(t.sub(soft), t.add(soft), v).mul(smoothstep(0, 0.12, amount)); };

/**
 * @param {object} o  { sampler (makeIslandSampler), map (its picture), sheets (waterSheets), sky (OpenSky), sand: the dry sand's colour picture, sandSide: its width in life (m) }
 * @returns {Mesh}
 */
export function buildSea({ sampler, map, sheets, sky, sand, sandSide = 3.2 }) {
  const water = waterNodes({ map, sheets, sky }), { land, slopes, sheet } = water, L = sunDirectionUniform, p = positionWorld.xz, reef = varying(attribute('aReef', 'vec3')), cloud = (q) => texture(sheets.foam, q).b;

  const paint = {
    // The surface's slope; where the ray of the eye meets the floor under it; and where the sun's ray that lights that place came through the surface.
    place() {
      const way = positionWorld.sub(cameraPosition), away = length(way).toVar('seaAway'), V = way.div(away).negate().toVar('seaV'), here = land(p).toVar('seaHere'), depth = max(here.r.negate(), 0).toVar('seaDepth'), w = max(here.g.negate(), 0).toVar('seaOff');
      const pixel = length(dFdx(V)), foot = away.mul(max(pixel, pixel.div(max(V.y, 0.004).mul(8)))).toVar('seaFoot'), open = smoothstep(-6, 22, reef.x).toVar('seaOpen'), calm = smoothstep(0.0, 1.5, depth).mul(0.85).add(0.15);
      const gust = mix(float(1), cloud(p.div(790)).mul(0.36).add(cloud(p.div(2900).add(0.4)).mul(0.46)).add(0.6), open).toVar('seaGust'), wind = slopes(p, open, calm, foot, gust).toVar('seaWind');
      // the way out from the shore, by the map (a metre and a half on along both axes)
      const e = 1.5, on = (x, z) => texture(map, p.add(vec2(x, z)).div(MAP_SIDE).add(0.5)).level(0).g, rise = vec2(here.g.sub(on(e, 0)), here.g.sub(on(0, e))), out = rise.div(max(length(rise), 1e-3)).toVar('seaOut');
      const low = shoaling(p, w), swell = swellAt(p, reef.x, reef.y), lift = low.slope.mul(smoothstep(60, 34, w)).add(swell.slope).mul(exp(foot.mul(-0.6)));
      const N = normalize(vec3(wind.x.add(out.x.mul(lift)).negate(), 1, wind.y.add(out.y.mul(lift)).negate())).toVar('seaN'), into = refract(V.negate(), normalize(mix(UP, N, 0.7)), INTO_WATER), aside = into.xz.div(max(into.y.negate(), 0.35)).toVar('seaAside');
      // (one step toward the floor, one on along its slope: exact where that is even)
      const next = max(land(p.add(aside.mul(depth))).r.negate(), 0), deep = depth.mul(depth).div(max(depth.mul(2).sub(next), depth.mul(0.45)).add(1e-4)).min(depth.mul(1.7)).toVar('seaDeep');
      const q = p.add(aside.mul(deep)).toVar('seaFloor'), sunIn = refract(L.negate(), UP, INTO_WATER), lit = q.sub(sunIn.xz.div(max(sunIn.y.negate(), 0.6)).mul(deep));
      const long = sheet(p, 176, -0.06).x.clamp(-2.2, 2.2).mul(open.oneMinus()).toVar('seaLong'); // (what is left of the swell inside the reef: long low waves that gather the light on the floor, seen from high up)
      return { V, N, away, foot, open, gust, long, depth, deep, w, q, low, swell, rough: wind.z, up: into.y.negate().max(0.35), down: sunIn.y.negate().max(0.6), lit: vec3(lit.x, SEA, lit.y) };
    },

    colour: ({ V, N, away, foot, open, gust, long, depth, deep, w, q, low, swell, rough, up, down }, { sun, sky: skyLight }) => {
      const there = land(q), high = L.y.max(0);
      // ---- the floor: sand, and on it sea grass and coral with soft, uneven rims ----
      const grain = cloud(q.div(9.3)).toVar(), fine = cloud(q.div(2.3).add(0.37)).toVar(), wide = cloud(q.div(61).add(0.71)), film = smoothstep(0.42, 0.86, cloud(q.div(27).add(0.19)).mul(0.6).add(wide.mul(0.4))).mul(smoothstep(0.5, 1.6, deep)); // (film: where fine algae tint the sand)
      const grown = smoothstep(0.34, 0.66, there.b.add(grain.sub(0.5).mul(0.5)).add(fine.sub(0.5).mul(0.3))).mul(smoothstep(0.02, 0.10, there.b)).toVar();
      const nearReef = smoothstep(-60, -22, reef.x), dark = mix(vec3(0.040, 0.058, 0.026), vec3(0.105, 0.088, 0.048), nearReef.mul(0.75).add(fine.sub(0.5).mul(0.5)).clamp(0, 1)).mul(fine.mul(0.9).add(0.55));
      const bed = texture(sand, q.div(sandSide)).rgb.mul(WET).mul(wide.mul(0.22).add(0.89)).mul(mix(vec3(1), vec3(0.74, 0.78, 0.62), film.mul(0.75))).mul(mix(vec3(1), vec3(0.78, 0.74, 0.62), nearReef.mul(0.8)));
      const floorColour = mix(bed, dark, grown.mul(0.93));
      // ---- light down to it, and what is left of it up here ----
      const lamp = sun.mul(high).toVar(), entry = 0.965, downLoss = exp(LOST.mul(deep).div(down).negate()), upLoss = exp(LOST.mul(deep).div(up).negate()).toVar();
      const onFloor = lamp.mul(entry).mul(downLoss).mul(netOfLight(sheets, q, deep, away)).mul(long.mul(smoothstep(0.4, 1.5, deep)).mul(exp(deep.mul(-0.18))).mul(0.085).add(1)).mul(low.crest.mul(smoothstep(14, 2, w)).mul(0.5).add(1)).add(skyLight.mul(0.93).mul(exp(LOST.mul(deep).mul(-1.2)))); // (a crest gathers the light under it)
      const own = mix(OWN_LAGOON, OWN_SEA, smoothstep(2.5, 14, deep)), body = own.mul(lamp.mul(entry).add(skyLight.mul(0.93))).mul(exp(LOST.add(0.02).mul(deep).mul(float(1).div(down).add(float(1).div(up))).negate()).oneMinus());
      const under = floorColour.mul(onFloor).mul(upLoss).add(body).add(OWN_LAGOON.mul(lamp).mul(swell.height.mul(0.7))).div(Math.PI); // (light comes through the swell where it stands up)
      // ---- the surface ----
      const c = dot(N, V).clamp(0.0, 1), F = mirrorsOf(c, rough).toVar(), R0 = reflect(V.negate(), N), R = normalize(vec3(R0.x, abs(R0.y).add(sqrt(rough).mul(1.9).mul(pow(c.oneMinus(), 3))), R0.z));
      const mirrored = water.sky.at(R).mul(F), spark = min(glitter(N, V, L, rough), 30).mul(sun), seen = under.mul(F.oneMinus()).add(mirrored).add(spark).toVar();
      // ---- foam: on the reef a white front and the lace it leaves behind; here and there a crest that breaks outside; thin lines where the low waves reach the beach ----
      const lace = texture(sheets.foam, p.div(7.3).add(vec2(time.mul(0.012), time.mul(-0.009)))).toVar(), { behind, breaks } = swell;
      const reefFoam = smoothstep(0, 0.6, behind).mul(exp(behind.div(breaks.mul(3.2).add(0.7).negate())).mul(0.95).add(exp(behind.div(-11)).mul(0.46))).mul(lace.b.mul(0.75).add(0.56)).mul(breaks);
      const caps = smoothstep(0.93, 1.0, cloud(p.div(47).add(time.mul(0.006))).mul(0.6).add(lace.b.mul(0.4))).mul(smoothstep(0.95, 1.2, gust)).mul(open).mul(0.7), rim = low.crest.mul(low.breaks).mul(lace.b.mul(0.7).add(0.35)).mul(0.8);
      const white = foamOf(mix(lace.g, lace.r, smoothstep(3, 9, w)), max(max(reefFoam, caps), rim).clamp(0, 1), foot.mul(1.4).add(0.12).min(0.6)).toVar(), all = mix(seen, lamp.add(skyLight).mul(lace.r.mul(0.26).add(lace.b.mul(0.14)).add(0.62)).mul(0.82 / Math.PI), white).toVar();
      // ---- haze over the far sea: at the horizon it is the sky ----
      const thick = exp(away.div(-15000)).oneMinus().toVar(), far = water.sky.at(normalize(vec3(V.x.negate(), 0.004, V.z.negate())));
      const over = depth.add(swashAt(p, w.negate()).front.min(0).mul(0.13)), alpha = max(smoothstep(0.0, 0.26, over), white.mul(smoothstep(0, 0.05, over))); // (the water's edge goes out with every wave that slides back; what is thinner than this the sand shows by itself)
      return vec4(mix(all, far, thick).mul(alpha), alpha);
    },
  };
  const mat = new PaintedMaterial(paint, { fog: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }); // (what is mirrored comes on top of what is seen through)
  mat.positionNode = Fn(() => { const at = attribute('aReef', 'vec3'); return positionLocal.add(vec3(0, swellAt(positionLocal.xz, at.x, at.y).height, 0)); })();
  mat.mrtNode = mrt({ output, normal: normalView, aomask: float(0) }); // (no dark corners in water)
  const mesh = new Mesh(seaGeometry(sampler), mat); mesh.name = 'sea'; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh;
}

/**
 * The surface as rings that follow the island's outline: a few over the lagoon, close ones over the reef, where the swell stands up, and then ever wider ones to the horizon.
 * aReef: metres out from the reef's outer edge; how hard the swell breaks there, 0..1 (most where the wind drives it on, not at all in a pass); how whole the reef is.
 */
function seaGeometry(sampler, around = 320) {
  const rows = [], n = around, ways = Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2);
  // for each way: how far out the shore lies `w` metres behind, looked for from outside (beyond that every way crosses each line once)
  const radiusAt = (a, w) => { let hi = 330, lo = 0; const c = Math.cos(a), s = Math.sin(a), f = (r) => -sampler.shoreAt(c * r, s * r) - w; for (let r = 330; r > 0; r -= 4) if (f(r) < 0) { lo = r; hi = r + 4; break; } for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; } return hi; };
  const near = ways.map((a) => radiusAt(a, 44)); for (const t of [0.12, 0.4, 0.62, 0.8, 0.92, 1]) rows.push(near.map((r) => r * t));
  const edge = ways.map((a, i) => { let r = near[i]; const c = Math.cos(a), s = Math.sin(a); for (; r < 330; r += 1) { const x = c * r, z = s * r; if (-sampler.shoreAt(x, z) > sampler.reefAt(x, z).from) break; } return r; });
  for (let k = 0; k <= 27; k++) { const out = -48 + k * 3.3; rows.push(edge.map((r, i) => Math.max(near[i] + 2 + k * 0.4, r + out))); }
  const last = rows.at(-1); for (let k = 1; k <= 14; k++) rows.push(last.map((r) => r + (REACH - r) * ((2 ** (k * 0.78) - 1) / (2 ** (14 * 0.78) - 1))));
  const pos = new Float32Array(rows.length * n * 3), at = new Float32Array(rows.length * n * 3), index = [], dry = new Uint8Array(rows.length * n);
  rows.forEach((row, j) => row.forEach((r, i) => {
    const k = j * n + i, x = Math.cos(ways[i]) * r, z = Math.sin(ways[i]) * r, d = r < 330 ? sampler.shoreAt(x, z) : -999; pos.set([x, SEA, z], k * 3); dry[k] = d > 6 ? 1 : 0;
    if (r < 420) { const { from, whole } = sampler.reefAt(x, z), far = Math.hypot(x, z) || 1; at.set([-d - from, whole * (0.4 + 0.6 * Math.min(1, Math.max(0, ((-x * WIND_DIR.x - z * WIND_DIR.z) / far + 0.75) / 1.2))), whole], k * 3); } else at.set([400, 0, 0], k * 3);
  }));
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n), c = a + n, d = b + n; if (dry[a] && dry[b] && dry[c] && dry[d]) continue; index.push(a, b, d, a, d, c); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(Float32Array.from(pos, (_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aReef', new BufferAttribute(at, 3)); g.setIndex(index); g.computeBoundingSphere();
  return g;
}
