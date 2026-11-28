// Multi-view impostor layout: the views a far tree is baked from, where each one
// sits in the atlas, and which three of them a camera direction blends. Pure
// math (no three.js, no GPU), so the bake, the runtime shader (impostor.js
// mirrors these formulas in TSL), the GLB fallback and the Node tests share one
// definition.
//
// The views cover the upper hemisphere on a HEMI-OCTAHEDRAL grid (the
// octahedral impostor layout; the map is Cigolle et al. 2014's hemi-octahedral
// unit-vector encoding, y up): grid x grid views, view (i, j) looking from the
// direction hemiOctDecode(2i/(g-1) - 1, 2j/(g-1) - 1). The square's boundary is
// the horizon (4(g-1) views around it), its centre the zenith, so ground-level
// cameras, elevated ones and fly-overs straight down are all served by views
// a few degrees away. A camera direction falls in one grid cell; the cell is
// split along its diagonal and the three views of the triangle it lands in
// blend with barycentric weights, which are continuous everywhere: an orbit or
// a climb never swaps one picture for another.
//
// Every view is an orthographic picture of the tree's bounding sphere (centre on
// the trunk axis, radius R), square, frame (i, j) at atlas column i, row j
// (rows counted from the bottom: three's flipY convention, like every bake).

export const IMPOSTOR_GRIDS = [8, 12, 16];
export const IMPOSTOR_FRAME_SIZES = [64, 128, 256];
// Chosen by measurement (docs/foliage-materials.md, "Multi-view impostors"): LOD0
// against the impostor over 36 directions at the billboard distance, white oak /
// Douglas fir / creosote. 12 x 128 (24 MB with mips) is within 2-5 % of the image
// error of 16 x 128 and 8 x 256 (43 MB each); 64-texel views lose the oak's crown
// detail at the switch (error 95 against 64).
export const IMPOSTOR_DEFAULTS = { grid: 12, frameSize: 128 };

/** Unit vector (y >= 0 used; below-horizon directions map to the horizon) -> hemi-oct square [-1, 1]^2. */
export function hemiOctEncode(x, y, z) {
  const yy = Math.max(0, y);
  const s = Math.abs(x) + Math.abs(z) + yy;
  if (s < 1e-12) return [0, 0];
  const px = x / s, pz = z / s;
  return [px + pz, px - pz];
}

/** Hemi-oct square point -> unit vector on the upper hemisphere (y up). */
export function hemiOctDecode(u, v) {
  const px = (u + v) * 0.5, pz = (u - v) * 0.5;
  const y = 1 - Math.abs(px) - Math.abs(pz);
  const len = Math.hypot(px, y, pz) || 1;
  return [px / len, y / len, pz / len];
}

/** The direction (from the tree centre toward the camera, tree frame) of view (i, j). */
export function frameDirection(i, j, grid) {
  const k = grid - 1;
  return hemiOctDecode((2 * i) / k - 1, (2 * j) / k - 1);
}

/**
 * The camera basis of a view looking from direction f toward the tree centre:
 * right = normalize(Y x f), up = f x right (Matrix4.lookAt with this `up` gives
 * exactly this basis). Straight down the right vector is +x and up is -z.
 * @returns {{ right: number[], up: number[], fwd: number[] }}
 */
export function frameBasis(f) {
  let rx = f[2], rz = -f[0];
  let rl = Math.hypot(rx, rz);
  if (rl < 1e-6) { rx = 1; rz = 0; rl = 1; }
  rx /= rl; rz /= rl;
  const right = [rx, 0, rz];
  // up = f x right
  const up = [
    f[1] * right[2] - f[2] * right[1],
    f[2] * right[0] - f[0] * right[2],
    f[0] * right[1] - f[1] * right[0],
  ];
  return { right, up, fwd: [f[0], f[1], f[2]] };
}

/**
 * The three views a direction blends and their weights. `dir` is the unit
 * vector from the tree centre toward the camera in the tree's own frame.
 * @returns {{ frames: Array<[number, number]>, weights: number[], cell: number[], frac: number[] }}
 */
export function blendFrames(dir, grid) {
  const [u, v] = hemiOctEncode(dir[0], dir[1], dir[2]);
  const k = grid - 1;
  const gx = Math.min(k, Math.max(0, (u * 0.5 + 0.5) * k));
  const gy = Math.min(k, Math.max(0, (v * 0.5 + 0.5) * k));
  const i0 = Math.min(k - 1, Math.floor(gx)), j0 = Math.min(k - 1, Math.floor(gy));
  const fx = gx - i0, fy = gy - j0;
  if (fx + fy <= 1) {
    return { frames: [[i0, j0], [i0 + 1, j0], [i0, j0 + 1]], weights: [1 - fx - fy, fx, fy], cell: [i0, j0], frac: [fx, fy] };
  }
  return { frames: [[i0 + 1, j0 + 1], [i0, j0 + 1], [i0 + 1, j0]], weights: [fx + fy - 1, 1 - fx, 1 - fy], cell: [i0, j0], frac: [fx, fy] };
}

/** Every view of a grid, row by row: { i, j, index, dir, basis }. */
export function frameList(grid) {
  const out = [];
  for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) {
    const dir = frameDirection(i, j, grid);
    out.push({ i, j, index: j * grid + i, dir, basis: frameBasis(dir) });
  }
  return out;
}

/** Atlas side in texels and the GPU bytes of `channels` RGBA8 atlases with full mip chains. */
export function atlasBytes(grid, frameSize, channels = 2) {
  const side = grid * frameSize;
  let texels = 0;
  for (let w = side; w >= 1; w >>= 1) texels += w * w;
  return { side, bytes: texels * 4 * channels };
}

/** The view looking from the +z side (the front card of the GLB fallback) and from +x (its side card). */
export const FRONT_FRAME = (grid) => [grid - 1, 0];
export const SIDE_FRAME = (grid) => [grid - 1, grid - 1];

/**
 * Copy one frame out of a bottom-first RGBA8 atlas level (rows as uploaded).
 * @returns {Uint8Array} frameSize^2 * 4 bytes, bottom-first rows
 */
export function cropFrame(atlas, atlasSide, frameSize, i, j) {
  const out = new Uint8Array(frameSize * frameSize * 4);
  for (let y = 0; y < frameSize; y++) {
    const src = ((j * frameSize + y) * atlasSide + i * frameSize) * 4;
    out.set(atlas.subarray(src, src + frameSize * 4), y * frameSize * 4);
  }
  return out;
}

/** Hemi-oct encode of a view-space normal (z toward the view) into two bytes; decode back. */
export function encodeViewNormal(nx, ny, nz) {
  const [a, b] = hemiOctEncodeZ(nx, ny, nz);
  return [Math.round((a * 0.5 + 0.5) * 255), Math.round((b * 0.5 + 0.5) * 255)];
}
export function hemiOctEncodeZ(x, y, z) {
  const zz = Math.max(0, z);
  const s = Math.abs(x) + Math.abs(y) + zz;
  if (s < 1e-12) return [0, 0];
  const px = x / s, py = y / s;
  return [px + py, px - py];
}
export function hemiOctDecodeZ(a, b) {
  const px = (a + b) * 0.5, py = (a - b) * 0.5;
  const z = 1 - Math.abs(px) - Math.abs(py);
  const len = Math.hypot(px, py, z) || 1;
  return [px / len, py / len, z / len];
}

// IEEE half -> float, for reading back the half-float albedo bake.
const HALF = (() => {
  const t = new Float32Array(65536);
  for (let h = 0; h < 65536; h++) {
    const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, m = h & 0x3ff;
    t[h] = e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? (m ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + m / 1024);
  }
  return t;
})();
export const halfToFloat = (h) => HALF[h];
