import test from 'node:test';
import assert from 'node:assert/strict';

import {
  hemiOctEncode, hemiOctDecode, frameDirection, frameBasis, blendFrames, frameList, atlasBytes,
  cropFrame, hemiOctEncodeZ, hemiOctDecodeZ, encodeViewNormal, halfToFloat, FRONT_FRAME, SIDE_FRAME,
  IMPOSTOR_DEFAULTS, IMPOSTOR_GRIDS, IMPOSTOR_FRAME_SIZES,
} from '../src/core/impostor-layout.js';
import { buildCoverageMips } from '../src/core/coverage-mips.js';
import { fitTone, toneAt, matchTone, TONE_KNOTS } from '../src/core/impostor.js';
import { getSchema, describe as describeSpecies, IMPOSTOR_OPTIONS } from '../src/api/seedthree.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.sqrt(dot(a, a));
const unit = (a) => { const l = len(a); return a.map((v) => v / l); };
const dirOf = (azDeg, elDeg) => {
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  return [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
};

test('hemi-octahedral map: horizon on the square edge, zenith at its centre, round trips', () => {
  assert.deepEqual(hemiOctEncode(0, 1, 0), [0, 0]);
  for (let k = 0; k < 64; k++) {
    const d = dirOf(k * 5.625, 0);
    const [u, v] = hemiOctEncode(...d);
    assert.ok(Math.abs(Math.max(Math.abs(u), Math.abs(v)) - 1) < 1e-9, `horizon ${k}: ${u}, ${v}`);
  }
  for (let az = 0; az < 360; az += 17) for (let el = 0; el <= 90; el += 9) {
    const d = dirOf(az, el);
    const back = hemiOctDecode(...hemiOctEncode(...d));
    assert.ok(dot(d, back) > 1 - 1e-9, `az ${az} el ${el}`);
  }
  // below the horizon maps onto it
  const [u, v] = hemiOctEncode(...unit([1, -0.3, 0.2]));
  assert.ok(Math.abs(Math.max(Math.abs(u), Math.abs(v)) - 1) < 1e-9);
});

test('every view has an orthonormal camera basis matching Matrix4.lookAt', () => {
  for (const grid of IMPOSTOR_GRIDS) {
    for (const fr of frameList(grid)) {
      const { right, up, fwd } = fr.basis;
      for (const v of [right, up, fwd]) assert.ok(Math.abs(len(v) - 1) < 1e-9);
      assert.ok(Math.abs(dot(right, up)) < 1e-9 && Math.abs(dot(right, fwd)) < 1e-9 && Math.abs(dot(up, fwd)) < 1e-9);
      // right-handed (right x up = fwd: the camera looks down -fwd), up never points below the horizon plane's down
      const c = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]];
      assert.ok(dot(c, fwd) > 1 - 1e-9);
      assert.ok(Math.abs(right[1]) < 1e-12, 'right stays horizontal');
    }
  }
  // the glTF fallback's two cards: +z looks with right = +x, +x looks with right = -z
  for (const grid of IMPOSTOR_GRIDS) {
    const f = frameDirection(...FRONT_FRAME(grid), grid), s = frameDirection(...SIDE_FRAME(grid), grid);
    assert.ok(dot(f, [0, 0, 1]) > 1 - 1e-9 && dot(s, [1, 0, 0]) > 1 - 1e-9);
    assert.deepEqual(frameBasis(f).right.map((v) => Math.round(v)), [1, 0, -0]);
    assert.deepEqual(frameBasis(s).right.map((v) => Math.round(v)), [0, 0, -1]);
  }
  // straight down: right = +x, up = -z (the bake camera's `up` there)
  const top = frameBasis([0, 1, 0]);
  assert.deepEqual(top.right, [1, 0, 0]);
  assert.deepEqual(top.up.map((v) => Math.round(v) + 0), [0, 0, -1]);
});

test('a view direction blends three views with weights that sum to one and never jump', () => {
  for (const grid of IMPOSTOR_GRIDS) {
    // exactly on a view: that view alone
    for (const fr of frameList(grid)) {
      const b = blendFrames(fr.dir, grid);
      const k = b.frames.findIndex(([i, j]) => i === fr.i && j === fr.j);
      assert.ok(k >= 0 && b.weights[k] > 1 - 1e-6, `grid ${grid} view ${fr.i},${fr.j}: ${JSON.stringify(b)}`);
    }
    // a slow orbit and a slow climb: the blended direction moves continuously
    const blendDir = (d) => {
      const b = blendFrames(d, grid);
      const acc = [0, 0, 0];
      b.frames.forEach(([i, j], n) => { const f = frameDirection(i, j, grid); for (let c = 0; c < 3; c++) acc[c] += f[c] * b.weights[n]; });
      assert.ok(Math.abs(b.weights.reduce((s, w) => s + w, 0) - 1) < 1e-9);
      assert.ok(b.weights.every((w) => w >= -1e-9));
      return acc;
    };
    for (const el of [0, 12, 40, 75]) {
      let prev = blendDir(dirOf(0, el));
      for (let az = 0.25; az <= 360; az += 0.25) {
        const cur = blendDir(dirOf(az, el));
        assert.ok(Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) < 0.02, `grid ${grid} el ${el} az ${az}`);
        prev = cur;
      }
    }
    let prev = blendDir(dirOf(33, 0));
    for (let el = 0.25; el <= 90; el += 0.25) {
      const cur = blendDir(dirOf(33, el));
      assert.ok(Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) < 0.02, `grid ${grid} climb el ${el}`);
      prev = cur;
    }
  }
});

test('the three views blended are the nearest ones: no view farther than a cell from the camera', () => {
  for (const grid of IMPOSTOR_GRIDS) {
    // angular spacing of the views along the horizon and from the horizon to the zenith
    const cellDeg = 90 / ((grid - 1) / 2);
    let worst = 0;
    for (let az = 0; az < 360; az += 3) for (let el = 0; el <= 90; el += 3) {
      const d = dirOf(az, el);
      const b = blendFrames(d, grid);
      for (const [n, [i, j]] of b.frames.entries()) {
        if (b.weights[n] < 1e-6) continue;
        worst = Math.max(worst, (Math.acos(Math.min(1, dot(d, frameDirection(i, j, grid)))) * 180) / Math.PI);
      }
    }
    assert.ok(worst < cellDeg * 1.5, `grid ${grid}: a blended view ${worst.toFixed(1)} deg away (cell ${cellDeg.toFixed(1)})`);
  }
});

test('atlas size, frame crop and the view-space normal pair', () => {
  assert.equal(atlasBytes(12, 128).side, 1536);
  // two RGBA8 atlases with full chains: 1536^2 * 4 * 2 * ~4/3
  assert.ok(Math.abs(atlasBytes(12, 128).bytes / (1536 * 1536 * 4 * 2) - 4 / 3) < 0.01);
  const side = 4 * 3, fs = 4;
  const atlas = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) atlas.set([x, y, (x / fs | 0) + 10 * (y / fs | 0), 255], (y * side + x) * 4);
  const f = cropFrame(atlas, side, fs, 2, 1);
  assert.equal(f.length, fs * fs * 4);
  for (let p = 0; p < f.length; p += 4) assert.equal(f[p + 2], 2 + 10);
  assert.deepEqual([...f.subarray(0, 4)], [8, 4, 12, 255]);
  for (const n of [[0, 0, 1], unit([0.3, -0.5, 0.8]), unit([-0.9, 0.1, 0.05]), unit([0.2, 0.97, 0.1])]) {
    const back = hemiOctDecodeZ(...hemiOctEncodeZ(...n));
    assert.ok(dot(n, back) > 1 - 1e-9);
    const [a, b] = encodeViewNormal(...n);
    const q = hemiOctDecodeZ((a / 255) * 2 - 1, (b / 255) * 2 - 1);
    assert.ok(dot(n, q) > 0.999, `8-bit pair ${n}: ${q}`);
  }
  assert.equal(halfToFloat(0x3c00), 1);
  assert.equal(halfToFloat(0x3800), 0.5);
  assert.equal(halfToFloat(0), 0);
  assert.ok(Math.abs(halfToFloat(0x2e66) - 0.1) < 1e-4);
});

test('a data alpha (the impostor translucency) averages and fills by the albedo coverage', () => {
  // 4x4: left half covered (albedo alpha 255), right half empty; the companion's alpha holds 200 where covered
  const w = 4, h = 4;
  const albedo = new Uint8Array(w * h * 4), nd = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, covered = x < 2;
    albedo.set([90, 140, 60, covered ? 255 : 0], i);
    nd.set(covered ? [128, 128, 200, 200] : [0, 0, 0, 0], i);
  }
  const a = buildCoverageMips({ data: albedo, width: w, height: h }, { cutoff: 0.35, srgb: true });
  const box = buildCoverageMips({ data: nd, width: w, height: h }, { weights: a.alpha, preserveCoverage: false });
  const data = buildCoverageMips({ data: nd, width: w, height: h }, { weights: a.alpha, preserveCoverage: false, alphaIsData: true });
  // the box average halves the translucency of the 2x2 level texels that straddle the edge; the data average keeps it
  assert.equal(box.levels[1].data[3], 200);
  assert.equal(box.levels[1].data[7], 0);
  assert.equal(box.levels[2].data[3], 100);
  assert.equal(data.levels[2].data[3], 200);
  // and empty level-0 texels take the translucency of the foliage beside them (no dark rim under filtering)
  assert.equal(data.levels[0].data[(0 * w + 3) * 4 + 3], 200);
  assert.equal(data.levels[0].data[(0 * w + 0) * 4 + 3], 200);
});

test('the headless API exposes the impostor bake through schema and describe', () => {
  const s = getSchema('whiteOak');
  assert.deepEqual(s.impostor, IMPOSTOR_OPTIONS);
  assert.deepEqual(IMPOSTOR_OPTIONS.map((o) => o.key), ['grid', 'frameSize', 'distance']);
  assert.equal(IMPOSTOR_OPTIONS[0].default, IMPOSTOR_DEFAULTS.grid);
  assert.equal(IMPOSTOR_OPTIONS[1].default, IMPOSTOR_DEFAULTS.frameSize);
  assert.ok(IMPOSTOR_FRAME_SIZES.includes(IMPOSTOR_DEFAULTS.frameSize));
  const menu = describeSpecies('whiteOak');
  assert.match(menu, /impostor \(3\)/);
  const folder = describeSpecies('whiteOak', 'impostor');
  assert.match(folder, /grid — Impostor views per side/);
  assert.match(folder, /bakeImpostorLevel/);
});

test('the impostor tone fit: a piecewise-linear curve in the cosine to the sun, through the cameras, flat past them', () => {
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  // flat from the sun behind the viewer to well past beside it, climbing steeply against it (the ash's cameras)
  const pts = [[0.959, 0.764], [0.529, 0.774], [0.529, 0.808], [0.365, 0.805], [-0.331, 0.81], [-0.331, 0.829],
    [-0.61, 1.1], [-0.761, 1.527]].map(([c, r]) => ({ c, r }));
  const k = fitTone(pts);
  assert.deepEqual(TONE_KNOTS, [-1, -0.75, -0.5, -0.25, 0.5, 1]); // four of the six against the sun
  assert.equal(k.length, TONE_KNOTS.length);
  assert.ok(near(k[5], 0.764) && near(k[0], 1.527)); // held flat past the outermost cameras
  // the two cameras at c = 0.529 averaged (0.791), then read on the line to the 0.365 camera at c = 0.5
  assert.ok(near(k[4], 0.791 + ((0.805 - 0.791) * (0.5 - 0.529)) / (0.365 - 0.529)));
  // against the sun, c = -0.75 between the cameras at -0.761 and -0.61, on the steep climb
  assert.ok(near(k[1], 1.527 + ((1.1 - 1.527) * (-0.75 + 0.761)) / (-0.61 + 0.761)));
  // toneAt reads the knots as the materials do: at a knot its value, between two the line (the spacing uneven)
  assert.ok(near(toneAt(k, 0.5), k[4]) && near(toneAt(k, 0.75), (k[4] + k[5]) / 2) && near(toneAt(k, 3), k[5]));
  assert.ok(near(toneAt(k, -0.625), (k[1] + k[2]) / 2) && near(toneAt(k, 0.125), (k[3] + k[4]) / 2) && near(toneAt(k, -2), k[0]));
  // kept within 0.35 to 2.5; no cameras: 1
  assert.deepEqual(fitTone([{ c: 0, r: 3 }, { c: 0.5, r: 0.2 }]), [2.5, 2.5, 2.5, 2.5, 0.35, 0.35]);
  assert.deepEqual(fitTone([]), [1, 1, 1, 1, 1, 1]);
});

test('a camera\'s matching tone: the part of the light the tone does not scale stands, the rest scales to the match', () => {
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  // all of it scaling: the subject's colour over the reference's sets the tone (0.125 a covered unit at tone 0.8,
  // against 0.1 over the same coverage: 0.64)
  let m = matchTone(10, 100, 12.5, 100, 0.8, 0);
  assert.ok(near(m.r, 0.64) && m.fixed === 0);
  assert.ok(near(matchTone(10, 100, 12.5, 100, 0.8).r, 0.64)); // S not measured: the same
  // a subject whose light is 4 that stands and 8 a unit of tone, drawn at 1 (12), against a reference at 10 over
  // the same coverage: the tone 0.75 puts it at 4 + 0.75 x 8 = 10, where the ratio alone (10/12) left it at 10.67,
  // the Norway maple's cards against the sun reading 1.09x LOD0's leaves
  m = matchTone(10, 1, 12, 1, 1, 4);
  assert.ok(near(m.r, 0.75) && near(m.fixed, 4 / 12) && near(4 + m.r * 8, 10));
  assert.ok(4 + matchTone(10, 1, 12, 1, 1).r * 8 > 10.6);
  // drawn at another tone: the scaled part is the lit sum less S at that tone (S 4, 8 a unit at 0.5: 8)
  assert.ok(near(4 + matchTone(10, 1, 8, 1, 0.5, 4).r * 8, 10));
  // and a too-dark subject rises further than the ratio alone would take it
  assert.ok(matchTone(10, 1, 8, 1, 1, 4).r > matchTone(10, 1, 8, 1, 1).r);
  // nothing that scales (all of it standing): the ratio, as before
  assert.ok(near(matchTone(10, 1, 12, 1, 1, 12).r, 10 / 12));
});

test('the shader asks for no angle of the plant\'s turn: the atan of a zero may be anything, and on some devices an unturned plant showed its back', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.ok(!/\batan2?\(/.test(await readFile(new URL('../src/core/impostor-material.js', import.meta.url), 'utf8')));
});
