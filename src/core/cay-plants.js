// What grows on a sand cay between its palms, in clumps with bare sand around them, never a lawn:
//
//   beach naupaka        (Scaevola taccada): a heap of rosettes, thick light green leaves broadest near their ends; the first bush behind the beach
//   sea grape            (Coccoloba uvifera): leaning shoots, round leathery leaves as large as a hand, in two ranks
//   beach morning glory  (Ipomoea pes-caprae): runners that lie on the sand in a star, a notched leaf standing at every step, here and there a pink funnel
//   tufts of thin, half dry grass (grass.js, few of them), and the leaves the sea grape has dropped, red, then brown
//
// Every leaf is a small folded sheet with the picture of a real one (scripts/texture/recipes/cay_leaves.json). A plant is grown a few times and set out in many places, turned and scaled. Each is grown twice out
// of the same numbers, whole and, for those that stand more than FROM_AFAR metres from the eye, with half its leaves a third larger, at a fifth of the triangles (follow, below: main.js calls it every frame).
// Where they stand the island says (island.js greenAt, shoreAt): none on the beach, none right round the plant one has come to see, none before the eye that sees it for the first time.

import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshSSSNodeMaterial, Quaternion, Vector3 } from 'three/webgpu';
import { attribute, mix, normalMap, positionLocal, positionWorld, texture, uniform, vec3, vec4 } from 'three/tsl';
import { cardOutputs } from './card-outputs.js';
import { applyCoverageMipSet } from './coverage-mips.js';
import { shineThrough } from './leaf-light.js';
import { Rng } from './rng.js';
import { swayAt, windDir, windStrength } from './wind.js';

const FROM_AFAR = 24; // m
const RAD = Math.PI / 180, GOLDEN = 137.508 * RAD, lerp = (a, b, t) => a + (b - a) * t, V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

/** The leaves' places in their picture (recipes/cay_leaves.json "cells"): the rectangle, where across it the midrib runs, how far up its foot stands, its width against the leaf's length. */
const LEAF = {
  glory: { uv: [0.00426, 0.51367, 0.31392, 0.99414], mid: 0.5, foot: 0.42, wide: 1.548 }, naupaka: { uv: [0.00426, 0.02734, 0.26847, 0.50781], mid: 0.452, foot: 0, wide: 0.762 },
  grape: { uv: [0.31818, 0.51367, 0.71236, 0.99414], mid: 0.5, foot: 0.17, wide: 1.372 }, red: { uv: [0.31818, 0.03906, 0.78977, 0.50781], mid: 0.456, foot: 0.12, wide: 1.586 },
};

/**
 * Collects the sheets and stalks of one plant into one mesh. `look`: x lighter or darker, y how much light reaches it there; `paint`: a colour of its own (rgb) and how much of it (a), for what is no leaf.
 * `coarse`: for a look from afar: two of four leaves, larger, each a single fold; no short stalks. (Whoever grows a plant asks for all of them all the same, so that both come out of the same chance.)
 */
export class Sheets {
  constructor(coarse = false) { this.pos = []; this.nrm = []; this.uv = []; this.look = []; this.paint = []; this.index = []; this.coarse = coarse; this.leaves = 0; }
  point(p, n, u, v, tone, shade, paint = NONE) { this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.uv.push(u, v); this.look.push(tone, shade); this.paint.push(...paint); return this.pos.length / 3 - 1; }

  /** A leaf from `foot` along `way`, its upper side to `face` (both unit, square to one another): `long` m, its halves folded up by `fold` (deg), bent over by `arch` (deg) toward its tip, drawn in `rows` pieces. */
  leaf(cell, foot, way, face, long, { fold = 14, arch = 20, rows = 2, tone = 1, shade = 1, wide = 1 } = {}) {
    if (this.coarse) { const k = this.leaves++ & 3; if (k === 1 || k === 2) return; long *= 1.34; rows = 1; } // (of two ranks some of either)
    const { uv: [u0, v0, u1, v1], mid, foot: at } = LEAF[cell], side = V().crossVectors(way, face), w = long * LEAF[cell].wide * wide, up = Math.sin(fold * RAD), out = Math.cos(fold * RAD), first = -at / (1 - at), turn = (a) => [way.clone().multiplyScalar(Math.cos(a)).addScaledVector(face, -Math.sin(a)), face.clone().multiplyScalar(Math.cos(a)).addScaledVector(way, Math.sin(a))];
    const C = foot.clone().addScaledVector(way, first * long), base = this.pos.length / 3; let t = first;
    for (let r = 0; r <= rows; r++) {
      const next = lerp(first, 1, r / rows), [d, n] = turn(arch * RAD * Math.max(0, (t + next) / 2)); if (r) C.addScaledVector(d, (next - t) * long); t = next; const v = lerp(v0, v1, at + t * (1 - at));
      for (const [e, u] of [[-mid, u0], [0, lerp(u0, u1, mid)], [1 - mid, u1]]) { const p = C.clone().addScaledVector(side, e * w * out).addScaledVector(n, Math.abs(e) * w * up); this.point(p, n.clone().multiplyScalar(out).addScaledVector(side, -Math.sign(e) * up).normalize(), u, v, tone, shade); }
      if (r) for (let c = 0; c < 2; c++) { const a = base + (r - 1) * 3 + c; this.index.push(a, a + 1, a + 4, a, a + 4, a + 3); }
    }
  }

  /** A stalk through these points, three-sided, thinner toward its end. */
  stalk(points, thick, paint, shade = 1) {
    if (this.coarse) { if (points.length < 4) return; points = points.filter((_, i) => i % 2 === 0 || i === points.length - 1); }
    let was = null;
    for (const [i, p] of points.entries()) {
      const d = V().subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize(), x = V(d.y, -d.x, 0).lengthSq() > 1e-4 ? V(d.y, -d.x, 0).normalize() : V(1, 0, 0), y = V().crossVectors(d, x), r = thick * lerp(1, 0.45, i / (points.length - 1)), ring = [0, 1, 2].map((k) => { const a = k * 2.0944, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); return this.point(p.clone().addScaledVector(n, r), n, 0, 0, 1, shade, paint); });
      if (was) for (let k = 0; k < 3; k++) { const a = was[k], b = was[(k + 1) % 3], c = ring[k], e = ring[(k + 1) % 3]; this.index.push(a, b, e, a, e, c); }
      was = ring;
    }
  }

  /** A morning glory's flower: a funnel, five-cornered, darker in its throat. */
  funnel(foot, way, size) {
    const x = V(way.y, -way.x, 0).lengthSq() > 1e-4 ? V(way.y, -way.x, 0).normalize() : V(1, 0, 0), y = V().crossVectors(way, x), rings = [[0, 0.06, [0.62, 0.42, 0.55]], [0.62, 0.16, [0.30, 0.035, 0.20]], [0.95, 0.42, [0.52, 0.16, 0.42]], [1, 0.72, [0.66, 0.30, 0.56]]]; let was = null;
    for (const [h, r, c] of rings) { const ring = Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * 2 * Math.PI, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); return this.point(foot.clone().addScaledVector(way, h * size).addScaledVector(n, r * size * (h === 1 && k % 2 ? 0.93 : 1)), way.clone().addScaledVector(n, -0.5).normalize(), 0, 0, 1, 1, [...c, 1]); }); if (was) for (let k = 0; k < 10; k++) this.index.push(was[k], ring[(k + 1) % 10], was[(k + 1) % 10], was[k], ring[k], ring[(k + 1) % 10]); was = ring; } // (its inside is its face)
  }

  geometry() {
    const g = new BufferGeometry(), set = (k, a, n) => g.setAttribute(k, new BufferAttribute(new Float32Array(a), n)); set('position', this.pos, 3); set('normal', this.nrm, 3); set('uv', this.uv, 2); set('aLook', this.look, 2); set('aPaint', this.paint, 4); g.setIndex(this.index); g.computeBoundingSphere(); return g;
  }
}
const NONE = [0, 0, 0, 0], BRANCH = [0.20, 0.165, 0.125, 1], RUNNER = [0.23, 0.105, 0.075, 1];
/** Any two directions square to `d`. */
const across = (d) => { const x = (Math.abs(d.y) < 0.95 ? V(0, 1, 0) : V(1, 0, 0)).cross(d).normalize(); return [x, V().crossVectors(d, x)]; };

/** A heap of two to five domes, all over it rosettes that look outward and up; about a metre wide either way from its middle, three quarters high. */
function naupaka(rng, coarse) {
  const s = new Sheets(coarse), domes = Array.from({ length: rng.int(3, 5) }, (_, k) => { const a = rng.range(0, 2 * Math.PI), r = k ? rng.range(0.25, 0.62) : 0; return { c: V(Math.cos(a) * r, 0, Math.sin(a) * r), r: k ? rng.range(0.34, 0.55) : 0.6, h: k ? rng.range(0.7, 1.05) : 1.15 }; }), heads = [];
  for (let tries = 0; tries < 900 && heads.length < 96; tries++) {
    const d = domes[Math.floor(rng.next() * domes.length)], a = rng.range(0, 2 * Math.PI), y = rng.next() ** 0.8, out = V(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)), p = d.c.clone().add(V(out.x * d.r, 0.05 + out.y * d.r * d.h, out.z * d.r)).multiplyScalar(rng.range(0.93, 1.04));
    if (heads.some((h) => h.p.distanceTo(p) < 0.115) || domes.some((o) => o !== d && Math.hypot(p.x - o.c.x, (p.y - 0.05) / o.h, p.z - o.c.z) < o.r * 0.86)) continue;
    heads.push({ p, axis: out.clone().add(V(0, 0.55, 0)).normalize() });
  }
  for (const { p, axis } of heads) {
    const [x, z] = across(axis), n = rng.int(9, 13), L = rng.range(0.105, 0.14), first = rng.range(0, 6.28), open = lerp(0.62, 1, Math.min(1, p.y / 0.42)), old = rng.chance(0.3) ? n - 1 : -1;
    s.stalk([V(p.x * 0.25, 0, p.z * 0.25), V(p.x * 0.62, p.y * 0.55, p.z * 0.62), p.clone().addScaledVector(axis, -0.02)], 0.008, BRANCH, 0.55);
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1), a = first + j * GOLDEN, off = (lerp(14, 92, t ** 0.75) + rng.vary(0, 9)) * RAD, r = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)), way = axis.clone().multiplyScalar(Math.cos(off)).addScaledVector(r, Math.sin(off)), face = axis.clone().multiplyScalar(Math.sin(off)).addScaledVector(r, -Math.cos(off));
      s.leaf('naupaka', p.clone().addScaledVector(axis, -0.028 * t), way, face, L * lerp(0.62, 1, Math.min(1, t * 1.6)) * rng.range(0.9, 1.1), { fold: rng.range(8, 24), arch: rng.range(-12, 34), tone: j === old ? 1.9 : lerp(1.22, 0.86, t) * rng.range(0.92, 1.08), shade: open * lerp(1, 0.74, t) });
    }
  }
  return s.geometry();
}

/** Shoots out of one stock, leaning away from one another, some forked; along each its round leaves in two ranks, the last ones upright. */
function seaGrape(rng, coarse) {
  const s = new Sheets(coarse), n = rng.int(13, 17);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 2 * Math.PI + rng.vary(0, 0.35), lean = rng.range(8, 62) * RAD, long = rng.range(0.45, 1.0), foot = V(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07), P = [foot]; let d = V(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean));
    for (let i = 0; i < 6; i++) { d = d.clone().add(V(rng.vary(0, 0.12), 0.09, rng.vary(0, 0.12))).normalize(); P.push(P[i].clone().addScaledVector(d, long / 6)); }
    s.stalk(P, 0.011, BRANCH, 0.7);
    const many = Math.round(long / 0.062); let rank = rng.range(0, Math.PI);
    for (let j = 2; j <= many; j++) {
      const t = j / many, i = Math.min(5, Math.floor(t * 6)), p = P[i].clone().lerp(P[i + 1], t * 6 - i), way0 = V().subVectors(P[i + 1], P[i]).normalize(), [x, z] = across(way0), b = rank + (j % 2) * Math.PI + rng.vary(0, 0.5), r = x.clone().multiplyScalar(Math.cos(b)).addScaledVector(z, Math.sin(b)), off = lerp(78, 32, t ** 3) * RAD + rng.vary(0, 0.2);
      const way = way0.clone().multiplyScalar(Math.cos(off)).addScaledVector(r, Math.sin(off)).normalize(), up = V(0, 1, 0).addScaledVector(r, rng.vary(-0.15, 0.7)).add(V(rng.vary(0, 0.45), 0, rng.vary(0, 0.45))), face = up.addScaledVector(way, -up.dot(way)).normalize(), high = Math.min(1, p.y / 0.55);
      s.leaf('grape', p.clone().addScaledVector(way, 0.018), way, face, rng.range(0.075, 0.118) * lerp(1, 0.62, Math.max(0, t * 3 - 2)), { fold: rng.range(3, 16), arch: rng.range(-8, 30), tone: rng.chance(0.07) ? 1.75 : lerp(0.88, 1.28, t ** 2) * rng.range(0.9, 1.1), shade: lerp(0.55, 1, high) * lerp(0.8, 1, t) });
      rank += rng.vary(0, 0.12);
    }
  }
  return s.geometry();
}

/** Runners in a star over the sand, two metres and a half at most, each with a leaf on its stalk at every step, and a few flowers. */
function morningGlory(rng, coarse) {
  const s = new Sheets(coarse), n = rng.int(7, 10), bias = rng.range(0, 6.28);
  for (let k = 0; k < n; k++) {
    let a = bias + (k / n) * 4.6 + rng.vary(0, 0.25), side = 1; const long = rng.range(0.8, 2.5), step = 0.075, m = Math.round(long / step), P = [V(rng.vary(0, 0.05), 0.012, rng.vary(0, 0.05))], curve = rng.vary(0, 0.035);
    for (let i = 0; i < m; i++) { a += curve + rng.vary(0, 0.07); P.push(P[i].clone().add(V(Math.cos(a) * step, 0, Math.sin(a) * step)).setY(0.010 + 0.012 * rng.next())); }
    s.stalk(P.filter((_, i) => i % 3 === 0 || i === m), 0.0028, RUNNER);
    for (let i = 1; i <= m; i++) {
      if (rng.chance(0.14 + 0.25 * (1 - i / m) * (i / m < 0.3 ? 1 : 0))) continue;
      const p = P[i], d = V().subVectors(P[i], P[i - 1]).normalize(), r = V(-d.z, 0, d.x).multiplyScalar(side), young = Math.min(1, ((m - i) / 7) * 0.8 + 0.35), high = rng.range(0.028, 0.062) * young, top = p.clone().addScaledVector(r, rng.range(0.012, 0.05)).addScaledVector(d, rng.vary(0.005, 0.02)).add(V(0, high, 0)); side = -side;
      s.stalk([p, top], 0.0016, RUNNER);
      const way = r.clone().multiplyScalar(rng.range(0.35, 1)).addScaledVector(d, rng.vary(0, 0.7)).add(V(0, rng.range(-0.15, 0.75), 0)).normalize(), up = V(rng.vary(0, 0.4), 1, rng.vary(0, 0.4)), face = up.addScaledVector(way, -up.dot(way)).normalize();
      s.leaf('glory', top, way, face, rng.range(0.034, 0.05) * young, { rows: 1, fold: rng.range(12, 46), arch: 0, tone: rng.chance(0.05) ? 1.9 : rng.range(0.9, 1.25) * lerp(1.25, 1, young), shade: 1 });
      if (rng.chance(0.022) && i < m - 5) s.funnel(p.clone().add(V(0, 0.02, 0)).addScaledVector(r, 0.02), V(r.x * 0.35 + rng.vary(0, 0.3), 1, r.z * 0.35 + rng.vary(0, 0.3)).normalize(), 0.052);
    }
  }
  return s.geometry();
}

/** A leaf the sea grape has dropped: dry, curled its own way, on its back or its face. */
function fallenLeaf(rng) {
  const s = new Sheets(), over = rng.chance(0.5) ? 1 : -1, tip = V(1, 0, 0); s.leaf('red', V(-0.045, 0.012, 0), tip, V(0, over, 0), 0.1, { rows: 3, fold: over * rng.range(10, 34), arch: over * rng.range(-20, 48), tone: 1 });
  const y = s.pos.filter((_, i) => i % 3 === 1), low = Math.min(...y); for (let i = 1; i < s.pos.length; i += 3) s.pos[i] -= low - 0.002; return s.geometry();
}

function leafMaterial(maps, { sway = 0.05, transmit = [0.637, 0.198, 0.083], dry = false } = {}) {
  const mat = new MeshSSSNodeMaterial({ side: DoubleSide, alphaTest: 0.5, roughness: 1, metalness: 0 }), look = attribute('aLook', 'vec2'), paint = attribute('aPaint', 'vec4'), tint = attribute('aTint', 'vec3'), texel = texture(maps.albedo), plain = paint.a;
  // (a tone above 1.5 is an old leaf: yellow, then the brown of its margins)
  const old = look.x.smoothstep(1.4, 1.7), green = texel.rgb.mul(look.x.min(1.35)).mul(tint), leaf = dry ? texel.rgb.mul(tint) : mix(green, vec3(texel.g.mul(2.3), texel.g.mul(1.45), texel.b.mul(0.8)), old);
  mat.colorNode = vec4(mix(leaf, paint.rgb, plain).mul(look.y), mix(texel.a, 1, plain));
  mat.mrtNode = cardOutputs(); // (how much light reaches a leaf inside the bush is grown into it, aLook: not once more by darkened corners)
  mat.roughnessNode = maps.roughness ? mix(texture(maps.roughness).g, 0.8, plain) : 0.5; if (maps.normal) mat.normalNode = normalMap(texture(maps.normal));
  mat.thicknessColorNode = (maps.translucency ? texture(maps.translucency).rgb : vec3(0.7)).mul(uniform(new Color().setRGB(...transmit))).mul(look.y).mul(tint).mul(dry ? 0.06 : 0.7).mul(plain.oneMinus()); shineThrough(mat); // (what lies on the sand has no light behind it)
  if (sway) mat.positionNode = positionLocal.add(windDir.mul(swayAt(positionWorld, 1.6).mul(windStrength.mul(sway)).mul(positionLocal.y.max(0).pow(1.5))));
  return mat;
}

/**
 * @param {object} o  { sampler (island.js), seed, maps: { albedo, normal, roughness, translucency } of cay_leaves, small: whether the plant one has come to see is itself no larger than a bush }
 * @returns {Group|null}  its userData.follow(eye) is to be called every frame with the place the picture is seen from
 */
export function buildCayPlants({ sampler, seed = 1, maps, small = false }) {
  if (!maps?.albedo) return null;
  applyCoverageMipSet(maps.albedo, [maps.normal, maps.roughness, maps.translucency], { cutoff: 0.5 });
  const rng = new Rng(`cay:${seed}`), group = new Group(), taken = [], { shoreAt, greenAt, heightAt, noise } = sampler, living = leafMaterial(maps), fallen = leafMaterial(maps, { sway: 0, dry: true }); group.name = 'cay plants';
  // A place for one: where `fits` says yes (0..1: how gladly), `room` metres from the next, out of the way of the plant and of the first look at it
  const place = (fits, room, clear) => {
    for (let t = 0; t < 500; t++) {
      const x = rng.range(-125, 125), z = rng.range(-125, 125), r = Math.hypot(x, z); if (r < clear || rng.next() >= fits(x, z, shoreAt(x, z))) continue;
      let off = Math.abs(Math.atan2(z, x) - sampler.view); if (off > Math.PI) off = 2 * Math.PI - off; if (r < (small ? 14 : 24) && off < 0.5) continue;
      if (taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < (room + q[2]) * 0.8)) continue;
      taken.push([x, z, room]); return [x, z];
    }
    return null;
  };
  const m = new Matrix4(), q = new Quaternion(), turn = new Quaternion(), pos = V(), scl = V(), UP = V(0, 1, 0), up = V();
  const sorted = []; // every lot of plants of one shape: their places, and its two meshes
  const set = (grow, material, many, { fits, room, clear, size, sink = 0.02, tint, shadow = true, flat = 1 }) => {
    const shapes = [0, 1, 2].map((k) => [false, true].map((coarse) => grow(new Rng(`cay:${seed}:${sorted.length}:${k}`), coarse))), lots = shapes.map(() => []);
    for (let i = 0; i < many; i++) {
      const s = rng.range(...size), at = place(fits, room * s, clear); if (!at) continue; const [x, z] = at, e = 0.7;
      up.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e / flat, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); q.setFromUnitVectors(UP, up).multiply(turn.setFromAxisAngle(UP, rng.range(0, 2 * Math.PI))); // (what lies on the sand lies along it)
      lots[i % lots.length].push([m.compose(pos.set(x, heightAt(x, z) - sink * s, z), q, scl.setScalar(s)).clone(), tint()]);
    }
    for (const [k, lot] of lots.entries()) {
      if (!lot.length) continue;
      const rungs = shapes[k].map((geometry) => {
        const mesh = new InstancedMesh(geometry, material, lot.length); lot.forEach(([mat], i) => mesh.setMatrixAt(i, mat)); geometry.setAttribute('aTint', new InstancedBufferAttribute(Float32Array.from(lot.flatMap(([, t]) => t)), 3));
        mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.computeBoundingSphere(); group.add(mesh); return mesh; // (its sphere holds all of them, whichever it draws later)
      });
      rungs[1].count = 0; rungs[1].visible = false; sorted.push({ rungs, lot, afar: new Uint8Array(lot.length) });
    }
  };
  /** Draws each of them whole or as it is from afar, by where the eye is; works only when that has moved on by a metre. */
  const eyeWas = V(1e9, 0, 0), follow = (eye) => {
    if (eye.distanceToSquared(eyeWas) < 1) return; eyeWas.copy(eye);
    for (const { rungs, lot, afar } of sorted) {
      let changed = false; const n = [0, 0];
      lot.forEach(([{ elements: e }], i) => { const now = Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z) > FROM_AFAR - 2 * afar[i] ? 1 : 0; if (now !== afar[i]) { afar[i] = now; changed = true; } }); // (two metres later on the way back, so that none flickers)
      if (!changed) continue;
      lot.forEach(([mat, tint], i) => { const mesh = rungs[afar[i]], at = n[afar[i]]++; mesh.setMatrixAt(at, mat); mesh.geometry.attributes.aTint.setXYZ(at, ...tint); });
      rungs.forEach((mesh, k) => { mesh.count = n[k]; mesh.visible = n[k] > 0; mesh.instanceMatrix.needsUpdate = mesh.geometry.attributes.aTint.needsUpdate = true; });
    }
  };
  const shade = (vary, warm = 0, light = 1) => () => { const v = light * rng.range(1 - vary, 1 + vary), w = rng.vary(warm, 0.08); return [v * (1 + w), v, v * (1 - w)]; }, near = (d, a, b) => Math.max(0, 1 - Math.abs(d - (a + b) / 2) / ((b - a) / 2)) ** 0.5, clump = (x, z, size, k) => Math.max(0, Math.min(1, 0.5 + 1.4 * noise(x, z, size, k)));
  set(naupaka, living, 48, { fits: (x, z, d) => (d < 8 ? 0 : near(d, 7, 28) * clump(x, z, 24, 41) ** 2), room: 0.85, clear: small ? 3.2 : 5, size: [0.5, 1.5], tint: shade(0.12) });
  const grapes = taken.length; set(seaGrape, living, 38, { fits: (x, z, d) => (d < 11 ? 0 : (0.2 + 0.8 * greenAt(x, z, d)) * clump(x, z, 17, 42) ** 2), room: 0.7, clear: small ? 3.4 : 5.5, size: [0.65, 1.55], tint: shade(0.14, 0.02, 1.36) }); // (the leaf that was photographed was a dark one)
  const from = taken.slice(grapes);
  set(morningGlory, living, 60, { fits: (x, z, d) => (d < 6.8 ? 0 : near(d, 5, 26) * clump(x, z, 21, 43) ** 1.5), room: 0.8, clear: small ? 1.6 : 2.6, size: [0.7, 1.35], sink: 0, tint: shade(0.12, 0.03), flat: 1 });
  // the leaves the sea grapes have dropped lie round them, some blown far
  const dry = [[0.80, 1.0, 0.8], [0.70, 2.1, 1.35], [0.85, 3.0, 2.0], [0.62, 2.0, 1.35], [0.42, 1.5, 1.1], [0.55, 2.2, 1.6], [0.36, 1.35, 1.05]], leaf = [fallenLeaf(rng), fallenLeaf(rng), fallenLeaf(rng), fallenLeaf(rng)], lots = leaf.map(() => []);
  for (let i = 0; i < 1500 && from.length; i++) {
    const [gx, gz, wide] = from[Math.floor(rng.next() * from.length)], a = rng.range(0, 2 * Math.PI), r = rng.next() < 0.82 ? wide * (0.4 + 1.3 * rng.next()) : 14 * rng.next() ** 1.4, x = gx + Math.cos(a) * r, z = gz + Math.sin(a) * r; if (shoreAt(x, z) < 6) continue;
    q.setFromAxisAngle(UP, rng.range(0, 2 * Math.PI)).multiply(turn.setFromAxisAngle(V(1, 0, 0), rng.vary(0, 0.35))); const c = dry[Math.floor(rng.next() * dry.length)], v = rng.range(0.6, 1.1); lots[i % leaf.length].push([m.compose(pos.set(x, heightAt(x, z) + 0.004, z), q, scl.setScalar(rng.range(0.8, 1.4))).clone(), c.map((k) => k * v)]);
  }
  for (const [k, lot] of lots.entries()) { if (!lot.length) continue; const mesh = new InstancedMesh(leaf[k], fallen, lot.length); lot.forEach(([mat], i) => mesh.setMatrixAt(i, mat)); leaf[k].setAttribute('aTint', new InstancedBufferAttribute(Float32Array.from(lot.flatMap(([, t]) => t)), 3)); mesh.castShadow = false; mesh.receiveShadow = true; mesh.computeBoundingSphere(); group.add(mesh); }
  group.userData.follow = follow; return group;
}
