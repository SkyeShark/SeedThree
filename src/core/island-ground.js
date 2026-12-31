// The island's ground: coral sand, scanned (LAYERS), dry and trodden soft above, wet and darker where the lagoon reaches, with leaf litter and low green in ragged patches farther in.
//
// The last thin sheet of water belongs to the ground, not to the sea (sea.js fades out over it): every few seconds a wave runs up the beach, foam at its front, and slides back, and the sand it leaves shines
// until it has drained. How far up it comes differs from wave to wave and along the shore.
//
// What lies where is read from the island's map pixel by pixel (island.js islandMap); the mesh only carries it, a grid of a metre along the island's own axes, left out where the sea covers it.

import { BufferAttribute, BufferGeometry, Mesh, RepeatWrapping } from 'three/webgpu';
import { abs, cameraPosition, clamp, dFdx, dFdy, dot, exp, float, floor, fract, length, max, mix, normalWorldGeometry, normalize, positionWorld, pow, reflect, sin, smoothstep, texture, time, vec2, vec3, vec4 } from 'three/tsl';
import { PaintedMaterial } from './painted-material.js';
import { LOST, WET, foamOf, glitter, mirrorsOf, netOfLight, swashAt, wander, wanderAt, waterNodes } from './sea.js';
import { sunDirectionUniform } from './wind.js';

/** How wide each scan is in life (m): scripts/texture/recipes/<name>.json. */
export const LAYERS = { coral_sand: 3.2, coral_sand_wet: 2.1, shell_hash: 1.4, forest_floor: 1.5 };
const FAR_OUT = -7; // m: how far under the sea's edge the ground's mesh goes on

/** How far from the water (m) the last high tide left its line: strand.js lays its loose weed on the same one. */
export const strandLine = (p) => wander(p, 31).mul(1.9).add(wander(p, 9).mul(0.5)).add(4.7), strandLineAt = (x, z) => wanderAt(x, z, 31) * 1.9 + wanderAt(x, z, 9) * 0.5 + 4.7;
/** Where along the beach weed lies: 0 none, as on most of it, 1 some. */
const weedRuns = (p) => smoothstep(0.50, 0.74, wander(p, 52, float(4)));
export const weedRunsAt = (x, z) => { const t = Math.min(1, Math.max(0, (wanderAt(x, z, 52, 4) - 0.50) / 0.24)); return t * t * (3 - 2 * t); };

/**
 * @param {object} o  { sampler, map (its picture), sheets (waterSheets), sky (OpenSky), pictures: { sand, sandRelief, wet, wetRelief, shells, shellRelief, litter, litterNormal } }
 * @returns {Mesh}
 */
export function buildIslandGround({ sampler, map, sheets, sky, pictures }) {
  for (const t of Object.values(pictures)) if (t) t.wrapS = t.wrapT = RepeatWrapping;
  const water = waterNodes({ map, sheets, sky }), p = positionWorld.xz, cloud = (q) => texture(sheets.foam, q).b, L = sunDirectionUniform;

  const colour = (_, light) => {
    const here = water.land(p).toVar(), h = here.r, d = here.g.toVar(), toEye = cameraPosition.sub(positionWorld), away = length(toEye).toVar(), V = toEye.div(away).toVar(), foot = away.mul(length(dFdx(V))).toVar(), grey = vec3(0.2126, 0.7152, 0.0722); // (foot: a pixel's width there, m)
    // ---- sand: the scan read twice, at offsets that change along a slow noise, so that no footprint comes back in rows ----
    const slow = cloud(p.div(47)).mul(9), i = floor(slow), f = smoothstep(0.3, 0.7, fract(slow)).toVar(), off = (k) => fract(vec2(sin(k.mul(12.9898).add(1.1)), sin(k.mul(78.233).add(2.3))).mul(437.585)), oA = off(i).toVar(), oB = off(i.add(1)).toVar();
    const twice = (t, side) => { const q = p.div(side), gx = dFdx(q), gy = dFdy(q); return mix(texture(t, q.add(oA)).grad(gx, gy), texture(t, q.add(oB)).grad(gx, gy), f); }, one = (t, side) => texture(t, p.div(side));
    const relief = twice(pictures.sandRelief, LAYERS.coral_sand).toVar(), broad = cloud(p.div(29).add(0.3)).toVar(), patchy = cloud(p.div(8.7).add(0.61)).toVar(), fine = cloud(p.div(2.1)).toVar();
    const rgb = twice(pictures.sand, LAYERS.coral_sand).rgb.mul(broad.mul(0.12).add(0.94)).mul(relief.b.mul(0.22).add(0.88)).toVar(), tilt = relief.xy.mul(2).sub(1).toVar();
    // ---- where the lagoon reaches: finer, smooth, with shells and what the backwash draws behind them ----
    const tide = smoothstep(0.62, 0.20, h.add(broad.sub(0.5).mul(0.26)).add(patchy.sub(0.5).mul(0.10))).toVar(), smoothed = smoothstep(0.95, 0.45, h.add(broad.sub(0.5).mul(0.2))).toVar();
    rgb.assign(mix(rgb, one(pictures.wet, LAYERS.coral_sand_wet).rgb, smoothed)); tilt.assign(mix(tilt, one(pictures.wetRelief, LAYERS.coral_sand_wet).xy.mul(2).sub(1).mul(0.8), smoothed));
    // ---- the swash ----
    const { front, wet, damp, age } = swashAt(p, d), under = smoothstep(0.03, -0.12, d.sub(front)).toVar(), shines = max(under, wet).toVar();
    rgb.assign(rgb.mul(mix(vec3(1), WET, max(tide.mul(0.42), max(damp, under)).mul(relief.b.mul(-0.25).add(1.1)).clamp(0, 1)))); // (hollows keep the water longest)
    // ---- what the tides have left: shells and crumbs of coral in a line where the last high one turned, fainter in an older one above it, and single pieces everywhere (strand.js lays weed and driftwood there) ----
    const line = (at, wide) => { const x = d.sub(at).div(wide); return exp(x.mul(x).negate()); }, last = strandLine(p).toVar(), shells = line(last, 0.32).mul(0.62).add(line(last, 1.5).mul(0.24)).add(line(last.add(3.1), 0.5).mul(0.26)).mul(patchy.mul(1.1).add(0.35)).add(smoothstep(0.4, 2.5, d).mul(0.055)).clamp(0, 1);
    const shellRelief = one(pictures.shellRelief, LAYERS.shell_hash).toVar(), shellOn = smoothstep(float(1.04).sub(shells.mul(0.80)), float(1.10).sub(shells.mul(0.74)), shellRelief.b.add(fine.sub(0.5).mul(0.12))).mul(smoothstep(-0.5, 0.3, d)).toVar();
    rgb.assign(mix(rgb.mul(shells.mul(-0.10).add(1)), one(pictures.shells, LAYERS.shell_hash).rgb.mul(1.12), shellOn)); tilt.assign(mix(tilt, shellRelief.xy.mul(2).sub(1).mul(1.1), shellOn));
    // ---- shreds of dried weed along that line, more sand than weed, on most of the beach none (its ribbons lie there as things: strand.js); and the scalloped lines of crumbs that single waves drew ----
    const fibre = dot(one(pictures.litter, 0.52).rgb, grey).div(0.11).toVar(), lies = line(last.sub(0.1), 0.26).mul(weedRuns(p)).mul(cloud(p.div(5.3).add(0.17)).mul(0.6).add(fine.mul(0.7))).clamp(0, 1).toVar(), least = mix(float(2.8), float(1.3), lies), shreds = smoothstep(least, least.add(0.5), fibre).mul(smoothstep(0.04, 0.2, lies)).toVar();
    const traces = [[3.3, 17, 0.012], [3.9, 11, 0.009], [4.6, 23, 0.013], [7.5, 15, 0.010]].reduce((sum, [from, size, wide], k) => { // (a wave turns in lobes, with a cusp between two of them)
      const w = max(foot.mul(0.7), wide), x = d.sub(from).sub(abs(wander(p, size, float(11 + k)).sub(0.5)).mul(3.4)).sub(fine.sub(0.5).mul(0.12)).div(w);
      return max(sum, exp(x.mul(x).negate()).mul(float(wide).div(w)).mul(smoothstep(0.32, 0.48, wander(p, 7.1, float(3 + k)))));
    }, float(0)).mul(smoothstep(0.5, 1.1, fibre));
    rgb.assign(mix(rgb.mul(mix(vec3(1), vec3(0.42, 0.34, 0.265), traces)), mix(vec3(0.130, 0.098, 0.066), vec3(0.330, 0.285, 0.220), fibre.sub(1).mul(0.6).clamp(0, 1)), shreds.mul(0.85)));
    tilt.assign(mix(tilt, one(pictures.litterNormal, 0.52).xy.mul(2).sub(1).mul(1.2), shreds));
    // ---- farther in: a little humus in the sand; dry leaves, each by itself where they are few; thin thatch in tufts and mats. What is really green stands there as plants (cay-plants.js) ----
    const inland = smoothstep(5.5, 10, d).toVar(), cover = here.b.mul(inland).toVar(), strewn = here.a.mul(inland).toVar();
    rgb.assign(rgb.mul(mix(vec3(1), vec3(0.80, 0.745, 0.65), max(cover.mul(0.9), strewn.mul(0.5)).mul(fine.mul(0.5).add(0.6)).clamp(0, 1))));
    const dead = one(pictures.litter, LAYERS.forest_floor).rgb.toVar(), light0 = dot(dead, grey).toVar(), few = mix(float(2.9), float(1.12), smoothstep(0, 1.15, strewn.mul(patchy.mul(0.8).add(0.5)).add(fine.sub(0.5).mul(0.35)))), litterOn = smoothstep(few, few.add(0.55), light0.div(0.11)).mul(smoothstep(0.03, 0.15, strewn)).toVar(); // (the lightest of them first; sand shows between them everywhere)
    rgb.assign(mix(rgb, mix(dead, light0.mul(vec3(1.50, 1.28, 0.98)), 0.6).mul(1.45), litterOn.mul(0.88)));
    const light1 = dot(texture(pictures.litter, vec2(p.y, p.x).div(1.13).add(0.4)).rgb, grey).div(0.11).toVar(), tuft = texture(sheets.foam, p.div(6.7).add(patchy.mul(0.05))).r.oneMinus(), mat = texture(sheets.foam, vec2(p.y, p.x).div(17).add(0.13)).r.oneMinus();
    const thatch = smoothstep(0.90, 1.34, max(tuft.mul(0.95), mat).mul(0.55).add(cover.mul(0.56)).add(light1.sub(1).mul(0.34))).mul(smoothstep(0.02, 0.2, cover)).toVar();
    rgb.assign(mix(rgb, mix(vec3(0.36, 0.295, 0.185), vec3(0.20, 0.195, 0.095), broad.mul(0.55).add(fine.mul(0.5)).sub(0.12).clamp(0, 1)).mul(light1.mul(0.9).add(0.2)), thatch.mul(smoothstep(0.7, 1.25, light1).mul(0.34).add(0.18))));
    tilt.assign(mix(tilt, one(pictures.litterNormal, LAYERS.forest_floor).xy.mul(2).sub(1).mul(0.8), max(litterOn, thatch.mul(0.6))));
    // ---- relief, and the water's own skin over the sand ----
    const N0 = normalWorldGeometry, waves =water.slopes(p, null, smoothstep(-6, 2, d).oneMinus().mul(0.3).add(0.1), foot).toVar(), deep = max(h.negate(), 0).add(front.sub(d).max(0).mul(0.05)).mul(under).toVar(), skin = under.mul(smoothstep(0.0, 0.02, deep)).toVar();
    const slope = mix(tilt.mul(mix(float(1), float(0.3), shines)), waves.xy.negate().mul(0.8), skin), N = normalize(vec3(N0.x.div(N0.y).add(slope.x), 1, N0.z.div(N0.y).add(slope.y))).toVar(), sandN = normalize(vec3(N0.x.div(N0.y).add(tilt.x), 1, N0.z.div(N0.y).add(tilt.y)));
    // ---- foam: a line at the front of the wave, and lace that is left on the sand as it goes back ----
    const lace = texture(sheets.foam, p.div(2.6).add(vec2(sin(time.mul(0.5)).mul(0.01), front.mul(0.05)))).toVar(), behind = front.sub(d).toVar(), fresh = smoothstep(1.0, 0.3, age).toVar();
    const amount = smoothstep(-0.03, 0.04, behind).mul(exp(behind.div(-0.20)).mul(0.54).add(exp(behind.div(-1.2)).mul(0.44))).mul(fresh.mul(0.75).add(0.25)).mul(lace.b.mul(0.7).add(0.65)).clamp(0, 1), foam = foamOf(mix(lace.r, lace.g, exp(behind.div(-0.4))), amount, foot.mul(4).add(0.12).min(0.6)).mul(0.94).toVar();
    // ---- light: matt sand under sun and sky, through what water lies on it ----
    const lit = light.sun.mul(max(dot(sandN, L), 0)).mul(mix(float(1), netOfLight(sheets, p, deep, away), skin.mul(0.7))).add(mix(light.ground, light.sky, sandN.y.mul(0.5).add(0.5))).mul(exp(LOST.mul(deep).mul(-2.1)));
    // ---- and what wet sand and water mirror: of the sky nothing else in the scene does it ----
    const c = clamp(dot(N, V), 0.0, 1), facets = mix(float(0.035), waves.z.max(0.006), skin).toVar(), gloss = shines.mul(foam.oneMinus()).toVar(), R = reflect(V.negate(), N), F = mirrorsOf(c, facets).mul(mix(float(0.6), float(1), skin)).mul(gloss).toVar();
    const mirrored = sky.at(normalize(vec3(R.x, abs(R.y).add(0.03), R.z))).mul(F).add(glitter(N, V, L, facets).min(20).mul(light.sun).mul(gloss));
    const matt = mix(rgb.mul(lit), vec3(0.80).mul(lace.r.mul(0.30).add(lace.b.mul(0.12)).add(0.62)).mul(light.sun.mul(L.y.max(0)).add(light.sky)), foam).div(Math.PI);
    return vec4(matt.mul(F.oneMinus()).add(mirrored), 1);
  };

  const mesh = new Mesh(groundGeometry(sampler), new PaintedMaterial({ colour })); mesh.name = 'terrain'; mesh.receiveShadow = true; return mesh;
}

/** A grid of `cell` metres along the island's axes, without what lies deeper under the sea than one can see the ground itself. */
function groundGeometry(sampler, cell = 1) {
  const c = Math.cos(sampler.facing + Math.PI / 2), s = Math.sin(sampler.facing + Math.PI / 2), long = 172, wide = 112, nu = Math.round((2 * long) / cell), nv = Math.round((2 * wide) / cell), row = nu + 1, id = new Int32Array(row * (nv + 1)).fill(-1), shore = new Float32Array(row * (nv + 1));
  const place = (i, j) => { const u = i * cell - long, v = j * cell - wide; return [u * c - v * s, u * s + v * c]; };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) shore[j * row + i] = sampler.shoreAt(...place(i, j));
  const pos = [], nrm = [], index = [], vertex = (i, j) => {
    const at = j * row + i; if (id[at] >= 0) return id[at];
    const [x, z] = place(i, j), e = 0.6, gx = (sampler.heightAt(x + e, z) - sampler.heightAt(x - e, z)) / (2 * e), gz = (sampler.heightAt(x, z + e) - sampler.heightAt(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz);
    pos.push(x, sampler.heightAt(x, z), z); nrm.push(-gx / l, 1 / l, -gz / l); return (id[at] = pos.length / 3 - 1);
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * row + i; if (Math.max(shore[a], shore[a + 1], shore[a + row], shore[a + row + 1]) < FAR_OUT) continue;
    const p = vertex(i, j), q = vertex(i + 1, j), r = vertex(i + 1, j + 1), t = vertex(i, j + 1); if ((i + j) % 2) index.push(p, t, q, q, t, r); else index.push(p, t, r, p, r, q);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  g.setIndex(index); g.computeBoundingSphere(); return g;
}
