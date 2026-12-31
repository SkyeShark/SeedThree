import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { DataTexture } from 'three/webgpu';
import { SPECIES } from '../src/species/index.js';
import { TRANSMIT, crownGlow } from '../src/core/leaf-light.js';
import { lightThroughColour } from '../src/core/impostor.js';

// What the pictures say about light, held against measured leaves and barks (linear shares of the light that falls on them).
const root = fileURLToPath(new URL('../assets/', import.meta.url)), linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const pixels = async (file) => (await sharp(root + file).ensureAlpha().toColourspace('srgb').resize(192, 192, { fit: 'fill', kernel: 'nearest' }).raw().toBuffer());
const median = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];

test('leaves throw back and let through what real ones do: green tissue little, blue next to nothing, a thin leaf more through than back', async () => {
  const seen = new Map(), through = {};
  for (const [key, s] of Object.entries(SPECIES)) {
    if (!s.foliage || s.cactus || ['rosette', 'fronds'].includes(s.foliageType) || !s.leaf) continue;
    const base = s.leaf.replace(/_albedo\.png$/, ''), [a, t, r] = seen.get(base) ?? seen.set(base, await Promise.all([pixels(`leaves/${s.leaf}`), pixels(`leaves/${base}_translucency.png`), pixels(`leaves/${base}_roughness.png`)])).get(base);
    const h = s.foliage.tint ?? 0xffffff, tint = [h >> 16, (h >> 8) & 255, h & 255].map((v) => linear(v / 255)), R = [0, 0, 0], T = [0, 0, 0], rough = []; let n = 0, all = 0;
    for (let i = 0; i < a.length; i += 4) { const c = [0, 1, 2].map((k) => linear(a[i + k] / 255) * tint[k]); if (a[i + 3] < 150) continue; all++; if (c[1] < c[0] * 1.02 || c[1] < c[2] * 1.15 || t[i + 1] < 12) continue; n++; rough.push(r[i + 1] / 255); for (let k = 0; k < 3; k++) { R[k] += c[k]; T[k] += (t[i + k] / 255) * 0.7 * (s.foliage.transmit ?? TRANSMIT)[k]; } }
    if (n < all * 0.15) continue; // (no green tissue to speak of: a grey shrub's)
    for (let k = 0; k < 3; k++) { R[k] /= n; T[k] /= n; } through[key] = T[1] / R[1]; const say = `${key}: back ${R.map((v) => v.toFixed(3))}, through ${T.map((v) => v.toFixed(3))}`;
    assert.ok(R[1] > 0.025 && R[1] < 0.22, say); assert.ok(T[1] > 0.002 && T[1] < 0.2, say); assert.ok(R[0] + T[0] < 0.4 && R[1] + T[1] < 0.4, say);
    const m = median(rough); assert.ok(m > 0.33 && m < 0.95, `${key}: roughness ${m}`);
  }
  assert.ok(through.sycamoreMaple > 1.4 && through.northernRedOak > 1.4, 'thin leaves: more through than back'); assert.ok(through.americanHolly < 1.1 && through.oleander < 1, 'leather: less');
});

test('barks throw back what barks do, and none is glossy', async () => {
  for (const file of new Set(Object.values(SPECIES).flatMap((s) => (s.cactus || !s.bark ? [] : [s.bark])))) {
    const a = await pixels(`bark/${file}`); let l = 0; for (let i = 0; i < a.length; i += 4) l += 0.2126 * linear(a[i] / 255) + 0.7152 * linear(a[i + 1] / 255) + 0.0722 * linear(a[i + 2] / 255); l /= a.length / 4;
    assert.ok(l > 0.04 && l < 0.65, `${file}: throws back ${l.toFixed(3)}`);
    const r = await pixels(`bark/${file.replace('_albedo', '_roughness')}`).catch(() => null); if (r) { const m = median(Array.from({ length: r.length / 4 }, (_, i) => r[i * 4 + 1] / 255)); assert.ok(m > 0.4, `${file}: roughness ${m.toFixed(2)}`); }
  }
});

test("a far picture's light comes through in the hue of the leaves the plant wears, not of the petals or October leaves beside them", () => {
  const W = 8, cells = (left, right) => { const d = new Uint8Array(W * W * 4); for (let i = 0; i < W * W; i++) d.set(i % W < W / 2 ? left : right, i * 4); return new DataTexture(d, W, W); };
  const assets = { leafTexture: cells([20, 60, 5, 255], [120, 10, 5, 255]), leafTranslucency: cells([40, 200, 60, 255], [255, 30, 60, 255]) }, half = (u0, u1) => ({ foliage: { transmit: [0.7, 0.5, 0.08], pictures: [{ uv: [u0, 0, u1, 1] }] } });
  const green = lightThroughColour(half(0, 0.5), assets), red = lightThroughColour(half(0.5, 1), assets); assert.ok(green[1] > green[0] * 2, `${green}`); assert.ok(red[0] > red[1] * 5, `${red}`);
  assert.deepEqual(lightThroughColour({ foliage: {} }, {}), TRANSMIT); assert.ok(crownGlow().every((v) => v >= 0 && v < 0.2));
});
