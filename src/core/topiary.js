// A shrub under the shears: a ball, a cone, a block of hedge.
//
// A clipped shrub is the same plant, cut back again and again to one form. So it is grown as it would grow; then whatever stands out of the
// form is cut, and all over the form's skin short leafy shoots sprout, each from the nearest branch within. The leaves stand on those shoots alone:
// a skin a hand thick over a bare inside, as in every old box ball. `sprouts` lets the seasons since the last cut show: shoots stand out, more
// and less far, until the form is only a guess.

import { Vector3 } from 'three/webgpu';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const LOW = 0.54; // a ball's half height against its height: it sits a little in the ground, as a real one closes down to the soil
export const FORMS = { ball: 'ball', cone: 'cone', block: 'block' };

/** Is a point within the form, drawn in to `k` of its size? */
export function within({ form, width, height, depth = width }, p, k = 1) {
  const x = p.x / (width / 2), z = p.z / ((form === 'block' ? depth : width) / 2), y = p.y / height;
  if (form === 'ball') return x * x + z * z + ((y - 1 + LOW) / LOW) ** 2 < k * k;
  if (form === 'cone') return y < k && Math.hypot(x, z) < k * Math.max(0, 1 - y / 1.04);
  return Math.abs(x) < k && Math.abs(z) < k && y < k;
}

/** Points evenly over the form's skin, about `every` metres apart, with the way out at each: [{ at, out }]. What faces the ground is left out. */
export function skin({ form, width, height, depth = width }, every, rng) {
  const out = [], put = (x, y, z, nx, ny, nz) => { if (y > 0.03 * height) out.push({ at: new Vector3(x, y, z), out: new Vector3(nx, ny, nz).normalize() }); }, a = width / 2, j = () => rng.vary(0, 0.35);
  if (form === 'ball') {
    const b = height * LOW, p = 1.6075, area = 4 * Math.PI * ((a ** (2 * p) + 2 * (a * b) ** p) / 3) ** (1 / p), n = Math.max(12, Math.round(area / every ** 2));
    for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), g = i * GOLDEN + j() * 0.3; put(Math.cos(g) * r * a, height - b + y * b, Math.sin(g) * r * a, (Math.cos(g) * r) / a, y / b, (Math.sin(g) * r) / a); }
  } else if (form === 'cone') {
    const slant = Math.hypot(a, height), n = Math.max(12, Math.round((Math.PI * a * slant) / every ** 2)), up = a / slant, side = height / slant;
    for (let i = 0; i < n; i++) { const t = 1 - Math.sqrt((i + 0.5) / n), g = i * GOLDEN + j() * 0.3, r = Math.max(0.03 * a, a * (1 - t)); put(Math.cos(g) * r, height * t, Math.sin(g) * r, Math.cos(g) * side, up + (t > 0.94 ? 1 : 0), Math.sin(g) * side); }
  } else {
    const d = depth / 2, round = Math.min(0.12, a * 0.35, d * 0.35, height * 0.3), q = new Vector3();
    const face = (w, h, place) => { const nu = Math.max(2, Math.round(w / every)), nv = Math.max(2, Math.round(h / every)); for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) place((u + 0.5 + j() + (v % 2) * 0.25) / nu, (v + 0.5 + j()) / nv); };
    const rounded = (x, y, z) => { q.set(Math.max(-a + round, Math.min(a - round, x)), Math.min(height - round, y), Math.max(-d + round, Math.min(d - round, z))); const n = new Vector3(x, y, z).sub(q); if (n.lengthSq() < 1e-9) return; n.normalize(); q.addScaledVector(n, round); put(q.x, q.y, q.z, n.x, n.y, n.z); };
    for (const s of [-1, 1]) { face(depth, height, (u, v) => rounded(s * a, v * height, (u - 0.5) * depth)); face(width, height, (u, v) => rounded((u - 0.5) * width, v * height, s * d)); }
    face(width, depth, (u, v) => rounded((u - 0.5) * width, height, (v - 0.5) * depth));
  }
  return out;
}

/**
 * Clip a grown shrub (dichotomous.js, before its wind is scaled): `stems` is cut back to the form and given the twigs and shoots of its skin.
 * @param {object} clip  { form, width, height, depth (m), every: how far apart the shoots stand (m), shoot: how long the leafy ones are (m), sprouts 0..1 }
 * @param {(points: Vector3[], radii: number[], level: number, wind: number, gain: number) => object} stem  makes a stem
 * @returns {{ stems, terminalStems }}
 */
export function clipPlant(stems, clip, rng, stem) {
  const every = clip.every ?? 0.07, long = clip.shoot ?? 0.09, kept = [], heart = [];
  // cut back: a stem ends where it leaves the form, and what grew beyond is gone
  const roots = new Set(stems); for (const s of stems) for (const c of s.children) roots.delete(c);
  const visit = (s) => {
    let n = s.points.findIndex((p, i) => i > 0 && !within(clip, p, 0.86) && !(p.y < clip.height * 0.35 && Math.hypot(p.x, p.z) < Math.min(clip.width, clip.form === 'block' ? clip.depth ?? clip.width : clip.width) * 0.3)); // (its stems come out of the ground wherever the form ends)
    if (n < 0) n = s.points.length;
    if (n < 2) return false;
    if (n < s.points.length) { s.points = s.points.slice(0, n); s.radii = s.radii.slice(0, n); s.winds = s.winds.slice(0, n); s.orients = s.orients.slice(0, n); s.children = []; }
    s.terminal = false; kept.push(s); s.points.forEach((p, i) => { if (i) heart.push([p, s.winds[i], s.radii[i]]); }); s.children = s.children.filter(visit); return true;
  };
  for (const s of roots) visit(s);
  const terminals = [], d = new Vector3(), up = new Vector3(0, 1, 0);
  for (const { at, out } of skin(clip, every, rng)) {
    // (every shoot draws the same numbers, whatever the dials say)
    const lots = [rng.next(), rng.next(), rng.next(), rng.vary(0, 1), rng.vary(0, 1), rng.vary(0, 1)], grownOut = (clip.sprouts ?? 0) * (0.15 + 0.85 * lots[0] ** 2.2) * 0.16;
    const way = out.clone().lerp(up, 0.12 + 0.3 * (clip.sprouts ?? 0) * lots[1]).add(new Vector3(lots[3], lots[4], lots[5]).multiplyScalar(0.28)).normalize(), tip = at.clone().addScaledVector(out, -0.35 * long + 0.012 * lots[3]).addScaledVector(way, grownOut), foot = tip.clone().addScaledVector(way, -(long + grownOut));
    if (foot.y < 0.02) foot.y = 0.02; let near = null, least = Infinity;
    for (const h of heart) { d.subVectors(foot, h[0]); const far = d.length() * (1 + 0.8 * Math.max(0, -d.y / Math.max(1e-6, d.length()))); if (far < least) { least = far; near = h; } } // (a twig rather climbs to its place than hangs down to it)
    if (!near) continue;
    const [from, wind, thick] = near, r = Math.min(thick * 0.7, 0.0011 + 0.004 * least), middle = from.clone().lerp(foot, 0.5).addScaledVector(up, 0.12 * least);
    // (behind the leaves nobody misses two twigs of three; and the leafy shoots' own wood is on their cards)
    if (least > 0.015) { const twig = stem([from.clone(), middle, foot.clone()], [r, r * 0.8, 0.0012], 1, wind, 0.25); twig.unseen = lots[2] > 0.35 && !(clip.sprouts > 0.5); twig.fine = true; kept.push(twig); }
    const shoot = stem([foot.clone(), foot.clone().lerp(tip, 0.55), tip], [0.0012, 0.0011, 0.0007], 2, Math.min(1, wind + 0.25), 0.3); shoot.terminal = true; shoot.unseen = grownOut < 0.03; kept.push(shoot); terminals.push(shoot);
  }
  return { stems: kept, terminalStems: terminals };
}
