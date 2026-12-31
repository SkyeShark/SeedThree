// Pieces of a flower head that are cut out of photographs, each with its own outline in the picture's alpha (scripts/texture/flower_pieces.py), on small folded cards: lavender's cups and flowers
// (flower-spikes.js), a princess tree's bells (flower-bells.js).

import { Vector3 } from 'three/webgpu';

const _p = new Vector3(), _n = new Vector3();
/** A corner of a card: x across it, y along it and h out of it (m), from its foot; `n`: how much its normal looks aside (-1..1) and up along it. */
export function corner(S, c, x, y, h, u, v, aside, along, shade) {
  _p.copy(c.at).addScaledVector(c.side, x).addScaledVector(c.dir, y).addScaledVector(c.face, h); _n.copy(c.face).multiplyScalar(Math.sqrt(Math.max(0.02, 1 - aside * aside))).addScaledVector(c.side, aside).addScaledVector(c.dir, along).normalize();
  const [u0, v0, u1, v1] = c.uv; S.pos.push(_p.x, _p.y, _p.z); S.nrm.push(_n.x, _n.y, _n.z); S.uv.push(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v); S.shade.push(shade); return S.n++;
}
/** a triangle whose front is the side its normals look to */
export function facet(S, a, b, c) {
  const P = S.pos, e = [b, c].map((i) => [0, 1, 2].map((q) => P[i * 3 + q] - P[a * 3 + q])), nx = e[0][1] * e[1][2] - e[0][2] * e[1][1], ny = e[0][2] * e[1][0] - e[0][0] * e[1][2], nz = e[0][0] * e[1][1] - e[0][1] * e[1][0], N = S.nrm;
  if (nx * (N[a * 3] + N[b * 3] + N[c * 3]) + ny * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + nz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]) < 0) S.idx.push(a, c, b); else S.idx.push(a, b, c);
}
/**
 * One piece on its kite. `q`: the piece; at, dir, face: where its foot is, which way it goes, which way its front looks; z: how large (x life).
 * bend: [its foot, its two corners, its tip, its middle], how far each stands out of its plane (mm); aside: how far the corners' normals look aside; along: how far those of foot, corners, tip and middle look the way it goes; dark: the light at foot, corners, tip and middle; plain: two triangles that meet along it; lips: two that meet across it, a flower's upper and lower lip;
 * side: which way the picture's right lies (left out: to the right of one who looks at its front).
 */
export function piece(S, q, at, dir, face, z, { bend = [0, 0, 0, 0], aside = 0.9, along = [-0.25, 0, 0.45, 0], dark = [1, 1, 1, 1], plain = false, flip = false, centre = 0, lips = false, side = null } = {}) {
  const [w, h] = q.mm, [mx, my] = q.mid, m = z / 1000, c = { at, dir, face, side: side ?? new Vector3().crossVectors(dir, face).multiplyScalar(flip ? -1 : 1), uv: q.uv }, x0 = -mx * w, y0 = -q.foot - centre;
  const foot = corner(S, c, 0, y0 * m, bend[0] * m, mx, 0, 0, along[0], dark[0]), left = corner(S, c, x0 * m, (y0 + my * h) * m, bend[1] * m, 0, my, -aside, along[1], dark[1]), right = corner(S, c, (x0 + w) * m, (y0 + my * h) * m, bend[1] * m, 1, my, aside, along[1], dark[1]), tip = corner(S, c, 0, (y0 + h) * m, bend[2] * m, mx, 1, 0, along[2], dark[2]);
  if (plain) { facet(S, foot, right, tip); facet(S, foot, tip, left); return; }
  if (lips) { facet(S, foot, right, left); facet(S, left, right, tip); return; }
  const mid = corner(S, c, 0, (y0 + my * h) * m, bend[3] * m, mx, my, 0, along[3], dark[3]); facet(S, foot, right, mid); facet(S, right, tip, mid); facet(S, tip, left, mid); facet(S, left, foot, mid);
}
