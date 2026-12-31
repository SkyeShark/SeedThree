// The surface of old bare wood (a bristlecone pine's): one tile of real weathered wood (scripts/texture/wood_from_scan.py), read so that it carries a whole trunk.
//   - At its true size it shows fibres and checks to someone half a metre away. Read once more, drawn out along its grain (LONG), the same wood gives the long ridges,
//     streaks and splits one sees from some metres off: they stay as fine across as the wood is. No stretch of one lies on the same stretch of the other twice.
//   - The fine reading changes its place in the tile along a slow noise, as the bark's does, so nothing comes back up the trunk.
//   - The wood's own story lies on top (old-wood.js, attribute aDead): silver where wind and sun reach it, gold and rust in the lee of the cords, black on the floor
//     of the clefts, a dark skin where the oldest surface still holds; ridges polished, hollows dull.
import { texture, vec2, vec3, float, floor, fract, hash, length, luminance, max, mix, clamp, smoothstep, dFdx, dFdy } from 'three/tsl';
import { mx_noise_float } from 'three/tsl';

export const LONG = [1.7, 4.6];                                  // across the grain, and along it
const SKIN = [0.32, 0.38, 0.53], SILVER = [0.97, 1.14, 1.4], GOLD = [1.17, 0.95, 0.68]; // (against the tile's own mean, a tan)

const ramp = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** What the wood's story does to the tile's colour, as plain numbers: for corners' colours (deadwood.js deadLayers). */
export function woodTint(tone, hollow) {
  const t = 0.13 + 0.44 * tone + 0.5 * ramp(0.1, 0.5, hollow), g = ramp(0.45, 0.95, t), s = ramp(0.36, 0.2, t), dark = 1 - 0.8 * ramp(0.4, 1, hollow);
  return [0, 1, 2].map((i) => Math.min(1, ((SILVER[i] * (1 - g) + GOLD[i] * g) * (1 - s) + SKIN[i] * s) * dark * 0.86)); // (no colour of a corner may pass 1)
}

/** The bare wood at `at` in its tile: { rgb, nrm, rgh }. `maps`: dead, deadNormal, deadRoughness; `P` the place on the resting tree, `story` aDead's three numbers. */
export function bareWood(maps, at, P, story, seed) {
  const gx = dFdx(at), gy = dFdy(at), read = (tex, off) => texture(tex, at.add(off)).grad(gx, gy), size = vec2(...LONG), wide = at.div(size).add(vec2(0.37, 0.61)), broad = (tex) => texture(tex, wide).grad(gx.div(size), gy.div(size));
  const mean = max(luminance(texture(maps.dead, at).level(10).rgb), 1e-3), k = mx_noise_float(P.mul(vec3(3.1, 1.1, 3.1)).add(seed)).mul(0.5).add(0.5).mul(11), i = floor(k), f = fract(k), oA = vec2(hash(i.add(5)), hash(i.add(47))), oB = vec2(hash(i.add(6)), hash(i.add(48)));
  const a = read(maps.dead, oA).rgb, b = read(maps.dead, oB).rgb, w = clamp(f.sub(0.5).mul(5).add(luminance(b).sub(luminance(a)).div(mean)).add(0.5), 0, 1), both = (tex) => mix(read(tex, oA), read(tex, oB), w);
  const fine = mix(a, b, w), far = broad(maps.dead).rgb, h = luminance(fine).div(mean), H = luminance(far).div(mean), tone = story.y, hollow = story.z;
  const off = smoothstep(0.0012, 0.006, max(length(gx), length(gy))).mul(0.65).add(0.35); // (from close by the drawn-out reading steps back: one would see that it is drawn out)
  // its colours, their borders drawn by the wood itself
  const t = tone.mul(0.44).add(0.13).add(smoothstep(0.1, 0.5, hollow).mul(0.5)).add(H.sub(1).mul(0.3)), gold = smoothstep(0.45, 0.95, t), skin = smoothstep(0.2, 0.36, t.add(h.sub(1).mul(0.1))).oneMinus();
  const tint = mix(mix(vec3(...SILVER), vec3(...GOLD), gold), vec3(...SKIN), skin), deep = smoothstep(0.4, 1, hollow).mul(0.8).oneMinus();
  const rgb = fine.mul(far.div(mean).max(0.02).pow(vec3(off.mul(0.6)))).mul(tint).mul(deep);
  const nf = maps.deadNormal && both(maps.deadNormal).rgb, nrm = nf && vec3(nf.xy.sub(0.5).mul(1.25).add(0.5).add(broad(maps.deadNormal).rgb.xy.sub(0.5).mul(vec2(1.2, 0.3)).mul(off)), nf.z);
  const rgh = clamp((maps.deadRoughness ? both(maps.deadRoughness).r : float(0.75)).add(mix(float(-0.2), float(0.16), smoothstep(0.05, 0.6, hollow))).sub(H.sub(1).mul(0.12)).add(skin.mul(0.08)), 0.3, 1);
  return { rgb, nrm, rgh };
}

/**
 * Where bark is left on it: `bark` { rgb, h, mean, nrm, rgh } and the wood, as one surface. The bark goes over a hand's breadth or two: thin and grey first, then in flakes that
 * stand up from the wood and let it show between them, the longest along the grain.
 */
export function barkOnWood(bark, wood, uv, story, seed) {
  const bare = story.x, flakes = mx_noise_float(vec3(uv.x.mul(24), uv.y.mul(8), seed.x)).mul(0.62).add(mx_noise_float(vec3(uv.x.mul(61), uv.y.mul(23), seed.y.add(7))).mul(0.4)), low = float(1).sub(bark.h.div(bark.mean)).mul(0.3);
  const m = clamp(bare.sub(0.5).add(flakes.mul(0.75)).add(low).mul(7).add(0.5), 0, 1).mul(smoothstep(0.03, 0.2, bare)).max(smoothstep(0.86, 0.97, bare)), lip = m.mul(m.oneMinus()).mul(4);
  const grey = luminance(bark.rgb), old = mix(bark.rgb, vec3(1.28, 1.02, 0.78).mul(grey).mul(1.3), smoothstep(0.05, 0.6, bare).mul(0.75));
  return { rgb: mix(old, wood.rgb, m).mul(lip.mul(-0.55).add(1)), nrm: bark.nrm && wood.nrm ? mix(bark.nrm, wood.nrm, m) : bark.nrm, rgh: mix(bark.rgh, wood.rgh, m) };
}
