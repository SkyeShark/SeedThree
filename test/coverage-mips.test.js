import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DataTexture, RGBAFormat, SRGBColorSpace, LinearMipmapLinearFilter } from 'three/webgpu';
import {
  buildCoverageMips, mipLevelSizes, mipChainTexture, applyCoverageMips, applyCoverageMipSet, applyFoliageAssetMips,
  heldLevels,
} from '../src/core/coverage-mips.js';
import { getSchema, describe as describeSpecies, TEXTURE_OPTIONS } from '../src/api/seedthree.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(import.meta.url)('sharp');

async function leaf(file) {
  const { data, info } = await sharp(path.join(root, 'assets/leaves', file)).ensureAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function image(w, h, fn) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(fn(x, y), (y * w + x) * 4);
  return { data, width: w, height: h };
}

test('mip level sizes follow the WebGPU chain, odd sizes included', () => {
  assert.deepEqual(mipLevelSizes(1024, 1024).map(([w]) => w), [1024, 512, 256, 128, 64, 32, 16, 8, 4, 2, 1]);
  assert.deepEqual(mipLevelSizes(1254, 1254).map(([w]) => w), [1254, 627, 313, 156, 78, 39, 19, 9, 4, 2, 1]);
  assert.deepEqual(mipLevelSizes(8, 2), [[8, 2], [4, 1], [2, 1], [1, 1]]);
  const chain = buildCoverageMips(image(1254, 7, () => [90, 120, 60, 255]), { cutoff: 0.4, srgb: true });
  assert.deepEqual(chain.levels.map((l) => [l.width, l.height]), mipLevelSizes(1254, 7));
});

test('small leaves keep their coverage where a box chain loses it', () => {
  // A spray of small anti-aliased discs (1-2.5 px radius, deterministic): open
  // foliage, about a quarter of the card covered.
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const discs = Array.from({ length: 1800 }, () => [rnd() * 256, rnd() * 256, 1 + rnd() * 1.5]);
  const alpha = new Float32Array(256 * 256);
  for (const [cx, cy, r] of discs) {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      if (x < 0 || y < 0 || x > 255 || y > 255) continue;
      const a = Math.min(1, Math.max(0, r - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + 0.5));
      alpha[y * 256 + x] = Math.max(alpha[y * 256 + x], a);
    }
  }
  const src = image(256, 256, (x, y) => [60, 110, 40, Math.round(alpha[y * 256 + x] * 255)]);
  const chain = buildCoverageMips(src, { cutoff: 0.35, srgb: true });
  const target = chain.coverage[0];
  assert.ok(target > 0.2 && target < 0.35, `level 0 coverage ${target}`);
  // A box chain first thickens the leaves, then (its averages sink under the
  // cutoff) erodes them away entirely by 8 px...
  assert.ok(chain.boxCoverage[1] > target, `box ${chain.boxCoverage.slice(0, 6)}`);
  assert.ok(chain.boxCoverage[5] < 0.01, `box ${chain.boxCoverage.slice(0, 6)}`);
  // ...while the coverage chain holds level 0's share.
  for (let k = 1; k < chain.levels.length; k++) {
    if (Math.min(chain.levels[k].width, chain.levels[k].height) < 8) break;
    assert.ok(Math.abs(chain.coverage[k] - target) < 0.02, `level ${k}: ${chain.coverage[k]} vs ${target}`);
  }
});

test('SeedThree foliage atlases hold level 0 coverage at their own cutoff', async () => {
  for (const [file, cutoff] of [
    ['creosote_albedo.png', 0.4], ['douglas_fir_needle_albedo.png', 0.4], ['grass_tuft.png', 0.42],
    ['blackbrush_albedo.png', 0.52], ['loblolly_needle_albedo.png', 0.4],
  ]) {
    const chain = buildCoverageMips(await leaf(file), { cutoff, srgb: true });
    let worstBox = 0;
    for (let k = 1; k < chain.levels.length; k++) {
      const { width, height } = chain.levels[k];
      if (Math.min(width, height) < 8) break;
      const tol = Math.min(width, height) >= 16 ? 0.005 : 0.01;
      assert.ok(Math.abs(chain.coverage[k] - chain.coverage[0]) <= tol,
        `${file} level ${k} (${width}px): ${chain.coverage[k].toFixed(4)} vs ${chain.coverage[0].toFixed(4)}`);
      if (Math.min(width, height) >= 16) worstBox = Math.max(worstBox, Math.abs(chain.boxCoverage[k] - chain.coverage[0]));
    }
    if (file.startsWith('douglas')) assert.ok(worstBox > 0.04, `box drift on needles ${worstBox}`);
  }
});

test('level 0 bytes survive and empty texels take foliage colour at every level', async () => {
  const src = await leaf('creosote_albedo.png');
  const chain = buildCoverageMips(src, { cutoff: 0.4, srgb: true });
  const l0 = chain.levels[0].data;
  for (let p = 0; p < l0.length; p += 4) {
    assert.equal(l0[p + 3], src.data[p + 3]);
    if (src.data[p + 3] > 5) for (let c = 0; c < 3; c++) assert.equal(l0[p + c], src.data[p + c]);
  }
  const lum = (d, p) => 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2];
  for (let k = 0; k <= 6; k++) {
    const d = chain.levels[k].data;
    let covered = 0, nc = 0, empty = 0, ne = 0;
    for (let p = 0; p < d.length; p += 4) {
      if (d[p + 3] === 0) { empty += lum(d, p); ne++; } else if (d[p + 3] === 255) { covered += lum(d, p); nc++; }
    }
    if (!ne || !nc) continue;
    assert.ok(empty / ne > 0.5 * (covered / nc), `level ${k}: empty texels too dark (${(empty / ne).toFixed(1)} vs ${(covered / nc).toFixed(1)})`);
  }
});

test('colour is alpha-weighted, in linear light, and sRGB bytes round-trip', () => {
  // A 2x2 block of one byte value averages back to that byte for every value.
  const ramp = image(512, 2, (x) => [x >> 1, 255 - (x >> 1), x >> 1, 255]);
  const lvl1 = buildCoverageMips(ramp, { cutoff: 0.5, srgb: true }).levels[1].data;
  for (let v = 0; v < 256; v++) {
    assert.equal(lvl1[v * 4], v);
    assert.equal(lvl1[v * 4 + 1], 255 - v);
  }
  // One opaque red texel among three transparent green ones: the parent is red.
  const mixed = image(2, 2, (x, y) => (x === 0 && y === 0 ? [200, 20, 20, 255] : [0, 255, 0, 0]));
  const top = buildCoverageMips(mixed, { cutoff: 0.2, srgb: true }).levels[1].data;
  assert.deepEqual([...top.slice(0, 3)], [200, 20, 20]);
  // Linear-light average of black and white is sRGB 188, not 128.
  const bw = image(2, 1, (x) => (x ? [255, 255, 255, 255] : [0, 0, 0, 255]));
  assert.equal(buildCoverageMips(bw, { cutoff: 0.5, srgb: true }).levels[1].data[0], 188);
  assert.equal(buildCoverageMips(bw, { cutoff: 0.5, srgb: false }).levels[1].data[0], 128);
});

test('companion maps average with the albedo alpha as weights', () => {
  const albedo = image(2, 2, (x, y) => (x === 0 && y === 0 ? [90, 130, 50, 255] : [0, 0, 0, 0]));
  const normal = image(2, 2, (x, y) => (x === 0 && y === 0 ? [200, 60, 230, 255] : [128, 128, 255, 255]));
  const a = buildCoverageMips(albedo, { cutoff: 0.4, srgb: true });
  const n = buildCoverageMips(normal, { weights: a.alpha });
  assert.deepEqual([...n.levels[1].data.slice(0, 3)], [200, 60, 230]);
  assert.deepEqual(n.scales, n.scales.map(() => 1)); // companions never rescale alpha
});

test('mipChainTexture and applyCoverageMips hand three an explicit chain', () => {
  const src = image(64, 64, (x, y) => ((x + y) % 5 === 0 ? [70, 120, 50, 255] : [0, 0, 0, 0]));
  const levels = buildCoverageMips(src, { cutoff: 0.35, srgb: true }).levels;
  const tex = mipChainTexture(levels, { srgb: true });
  assert.ok(tex.isDataTexture);
  assert.equal(tex.mipmaps.length, 7);
  assert.equal(tex.generateMipmaps, false);
  assert.equal(tex.minFilter, LinearMipmapLinearFilter);
  assert.equal(tex.colorSpace, SRGBColorSpace);
  assert.equal(tex.image.data, levels[0].data);

  // A loaded DataTexture (eidoverse's loader): level 0 stays its own image, and the
  // chain stops at the last level that holds level 0's 20 % share (a 1x1 level can't).
  const loaded = new DataTexture(new Uint8Array(src.data), 64, 64, RGBAFormat);
  loaded.colorSpace = SRGBColorSpace;
  const chain = applyCoverageMips(loaded, { cutoff: 0.35 });
  assert.ok(chain);
  assert.equal(loaded.mipmaps[0], loaded.image);
  assert.equal(chain.held, heldLevels(chain.coverage));
  assert.ok(chain.held < 7, `held ${chain.held} of 7: ${chain.coverage.map((c) => c.toFixed(2))}`);
  assert.equal(loaded.mipmaps.length, chain.held);
  assert.deepEqual(loaded.mipmaps.slice(1).map((m) => m.width), [32, 16, 8, 4, 2, 1].slice(0, chain.held - 1));
  for (let k = 0; k < chain.held; k++) assert.ok(Math.abs(chain.coverage[k] - chain.coverage[0]) <= 0.5 * chain.coverage[0]);
  assert.equal(loaded.userData.coverageMips.cutoff, 0.35);
  assert.equal(loaded.userData.coverageMips.levels, chain.held);
  assert.equal(loaded.generateMipmaps, false);
});

test('heldLevels ends a chain where a level loses level 0\'s share', () => {
  assert.equal(heldLevels([0.31, 0.31, 0.31, 0.38, 0, 0]), 4); // the fir's needles: 2x2 and 1x1 drop to nothing
  assert.equal(heldLevels([0.35, 0.35, 0.38, 1, 1]), 3);        // a rosette: its 2x2 turns solid
  assert.equal(heldLevels([0.42, 0.42, 0.5, 1]), 3);            // a 50 % 2x2 still holds a 42 % share
  assert.equal(heldLevels([0, 0, 0]), 3);                       // nothing to hold
  assert.equal(heldLevels([1, 1, 1]), 3);                       // opaque
});

test('a species asset bag gets its atlas, companions and dry albedos', () => {
  const tex = (fn, srgb) => {
    const img = image(32, 32, fn);
    const t = new DataTexture(img.data, 32, 32, RGBAFormat);
    if (srgb) t.colorSpace = SRGBColorSpace;
    return t;
  };
  const leafAlpha = (x, y) => ((x * y) % 7 < 3 ? [80, 120, 60, 255] : [0, 0, 0, 0]);
  const bag = {
    leafTexture: tex(leafAlpha, true),
    leafNormal: tex(() => [128, 128, 255, 255]),
    leafTranslucency: tex(() => [140, 140, 140, 255]),
    leafDryTexture: tex(leafAlpha, true),
    rosetteMat: { alphaTest: 0.4 },
  };
  assert.ok(applyFoliageAssetMips(bag));
  const held = bag.leafTexture.userData.coverageMips.levels;
  assert.ok(held >= 4 && held <= 6, `held ${held}`);
  for (const k of ['leafTexture', 'leafNormal', 'leafTranslucency']) {
    assert.equal(bag[k].mipmaps.length, held, k); // the companions follow the albedo's chain
  }
  assert.equal(bag.leafDryTexture.mipmaps.length, bag.leafDryTexture.userData.coverageMips.levels);
  assert.equal(bag.leafTexture.userData.coverageMips.cutoff, 0.4);
  assert.equal(applyFoliageAssetMips({ leafTexture: bag.leafTexture }), null); // no material, no cutoff
  const set = applyCoverageMipSet(null, [bag.leafNormal], { cutoff: 0.4 });
  assert.equal(set.albedo, null);
});

test('the headless API exposes the texture option through schema and describe', () => {
  assert.deepEqual(getSchema('whiteOak').textures, TEXTURE_OPTIONS);
  assert.equal(TEXTURE_OPTIONS.find((o) => o.key === 'coverageMips')?.default, true);
  assert.match(describeSpecies('creosote', 'textures'), /coverageMips/);
  assert.match(describeSpecies('creosote'), /textures \(1\)/);
});
