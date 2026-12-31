// A clear sky over the sea, worked out from the air: what sunlight becomes on its way through molecules, haze and ozone, for every way one can look and the sun's own height.
//
// It is a small table (64 ways round, 64 heights, half a sky: the other half is its mirror picture) that is made anew whenever the sun moves, in some ten milliseconds. The dome shows it, the sea and the
// wet sand mirror it, and the haze over the far sea takes its colour from it, so that nowhere two of them can disagree; at the horizon least of all.
//
// The numbers are those of the earth (Rayleigh and Mie scattering as in Bruneton and Neyret's and Hillaire's models of the air; light scattered more than once counted as coming from everywhere alike). The
// result is radiance for a sun of strength 1 at the ground, straight on: the app's lamp (main.js sunPower) gives it its scale.

import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, RepeatWrapping, ClampToEdgeWrapping, Color, Vector3 } from 'three/webgpu';
import { Fn, acos, clamp, dot, length, max, sqrt, texture, uniform, vec2 } from 'three/tsl';

const W = 64, H = 64, GROUND = 6360, TOP = 6440; // km
const RAY = [5.802e-3, 13.558e-3, 33.1e-3], MIE = 3.996e-3, MIE_LOST = 4.44e-3, OZONE = [0.65e-3, 1.881e-3, 0.085e-3]; // a km, at sea level
const STEPS = 26, G = 0.78, BRIGHT = 1.55, PALE = [0.9, 1.0, 1.12]; // (BRIGHT: against sunlit sand, as photographs of beaches show the two)
const exp = Math.exp, toTop = (r, mu) => -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + TOP * TOP)), hitsGround = (r, mu) => mu < 0 && r * r * (mu * mu - 1) + GROUND * GROUND >= 0;

/** How much of each colour is left of light that comes in from space to a height h (km), from a sun whose height has the sine mu. */
function left(h, mu, haze) {
  const r = GROUND + h; if (hitsGround(r, mu)) return [0, 0, 0];
  const n = 14, far = toTop(r, mu); let a = 0, b = 0, c = 0, was = 0;
  for (let i = 1; i <= n; i++) { const t = far * (i / n) ** 2, m = (t + was) / 2, dt = t - was, y = Math.sqrt(r * r + m * m + 2 * r * mu * m) - GROUND; was = t; a += exp(-y / 8) * dt; b += exp(-y / 1.2) * dt; c += Math.max(0, 1 - Math.abs(y - 25) / 15) * dt; }
  return RAY.map((k, i) => exp(-(k * a + MIE_LOST * haze * b + OZONE[i] * c)));
}

/**
 * The sky's table for a sun at height `el` (radians), W x H x 4 numbers, row by row from the horizon (its square root evenly spaced) to the zenith.
 * @param {number} haze  how much of it hangs in the air: 1 a clear day inland, 2 and more over a warm sea
 */
export function skyTable(el, haze = 4, out = new Float32Array(W * H * 4)) {
  const sinS = Math.sin(el), cosS = Math.cos(el), high = [0, 0.15, 0.5, 1, 2, 4, 7, 12, 20, 35, 60, 80];
  // light that has been scattered more than once, by height above the sea: the first scattering seen from a few ways all round, and what follows it as a geometric row
  const many = high.map((h) => {
    const r = GROUND + h, L = [0, 0, 0], back = [0, 0, 0], ways = 24;
    for (let w = 0; w < ways; w++) {
      const mu = 1 - (2 * (w + 0.5)) / ways, blocked = hitsGround(r, mu), far = blocked ? -r * mu - Math.sqrt(r * r * (mu * mu - 1) + GROUND * GROUND) : toTop(r, mu), lost = [0, 0, 0]; let was = 0;
      for (let i = 1; i <= 10; i++) {
        const t = far * (i / 10) ** 1.6, m = (t + was) / 2, dt = t - was, R = Math.sqrt(r * r + m * m + 2 * r * mu * m), y = Math.max(0, R - GROUND), dR = exp(-y / 8), dM = exp(-y / 1.2) * haze, sun = left(y, sinS * GROUND / R, haze); was = t;
        for (let q = 0; q < 3; q++) { const s = RAY[q] * dR + MIE * dM, e = RAY[q] * dR + MIE_LOST * dM + OZONE[q] * Math.max(0, 1 - Math.abs(y - 25) / 15), T = exp(-(lost[q] + e * dt / 2)); L[q] += (T * s * sun[q] * dt) / ways / (4 * Math.PI); back[q] += (T * s * dt) / ways; lost[q] += e * dt; }
      }
      if (blocked) { const sun = left(0, sinS, haze); for (let q = 0; q < 3; q++) L[q] += (exp(-lost[q]) * 0.06 * Math.max(0, sinS) * sun[q]) / Math.PI / ways; }
    }
    return L.map((v, q) => v / Math.max(0.3, 1 - back[q]));
  });
  const manyAt = (y, q) => { let i = 0; while (i < high.length - 2 && y > high[i + 1]) i++; const f = Math.min(1, Math.max(0, (y - high[i]) / (high[i + 1] - high[i]))); return many[i][q] * (1 - f) + many[i + 1][q] * f; };
  const eye = GROUND + 0.01, sunAt = new Map(), sunLeft = (y, mu) => { const k = Math.round(Math.log(y + 0.05) * 24) * 4096 + Math.round(mu * 1500); let v = sunAt.get(k); if (!v) sunAt.set(k, v = left(y, mu, haze)); return v; };
  for (let j = 0; j < H; j++) {
    const e = Math.max(0.0006, (Math.PI / 2) * (j / (H - 1)) ** 2), mu = Math.sin(e), c = Math.cos(e), far = toTop(eye, mu);
    for (let i = 0; i < W; i++) {
      const round = Math.cos((Math.PI * i) / (W - 1)), toSun = mu * sinS + c * cosS * round, pR = (3 / (16 * Math.PI)) * (1 + toSun * toSun), pM = ((3 / (8 * Math.PI)) * (1 - G * G) * (1 + toSun * toSun)) / ((2 + G * G) * (1 + G * G - 2 * G * toSun) ** 1.5);
      const lost = [0, 0, 0], L = [0, 0, 0]; let was = 0;
      for (let k = 1; k <= STEPS; k++) {
        const t = far * (k / STEPS) ** 2, m = (t + was) / 2, dt = t - was, R = Math.sqrt(eye * eye + m * m + 2 * eye * mu * m), y = Math.max(0, R - GROUND), dR = exp(-y / 8), dM = exp(-y / 1.2) * haze, dO = Math.max(0, 1 - Math.abs(y - 25) / 15); was = t;
        const sun = sunLeft(y, (eye * sinS + m * toSun) / R);
        for (let q = 0; q < 3; q++) { const sR = RAY[q] * dR, sM = MIE * dM, out1 = sR + MIE_LOST * dM + OZONE[q] * dO, T = exp(-lost[q]), through = out1 > 1e-9 ? (1 - exp(-out1 * dt)) / out1 : dt; L[q] += T * through * ((sR * pR + sM * pM) * sun[q] + (sR + sM) * manyAt(y, q)); lost[q] += out1 * dt; }
      }
      const at = (j * W + i) * 4; out[at] = L[0]; out[at + 1] = L[1]; out[at + 2] = L[2]; out[at + 3] = 1;
    }
  }
  return out;
}

/** The table as the shaders read it: `at(dir)` the sky's radiance in a direction (below the horizon: the horizon's), `set(sun, strength)` after every move of the sun. */
export class OpenSky {
  constructor({ haze = 4 } = {}) {
    this.haze = haze; this.table = new Float32Array(W * H * 4); this.data = new Uint16Array(W * H * 4);
    const t = this.texture = new DataTexture(this.data, W, H, RGBAFormat, HalfFloatType); t.name = 'open sky'; t.magFilter = t.minFilter = LinearFilter; t.wrapS = ClampToEdgeWrapping; t.wrapT = ClampToEdgeWrapping; t.generateMipmaps = false;
    this.sun = uniform(new Vector3(0.5, 0.5, 0.5)); this.sunGround = uniform(new Vector3(1, 0, 0)); // (the way to it, and that way along the ground)
    this.low = uniform(new Color());   // the horizon's colour, the mean all round
    this.at = Fn(([dir]) => {
      const flat = dir.xz.div(max(length(dir.xz), 1e-5)), round = acos(clamp(dot(flat, this.sunGround.xz), -1, 1)).div(Math.PI), up = sqrt(clamp(dir.y, 0, 1).asin().div(Math.PI / 2));
      return texture(this.texture, vec2(round.mul((W - 1) / W).add(0.5 / W), up.mul((H - 1) / H).add(0.5 / H))).rgb;
    });
  }

  /** @param {Vector3} sun  the way to it   @param {number} strength  the lamp's */
  set(sun, strength) {
    const el = Math.asin(Math.min(1, Math.max(-0.05, sun.y))), was = this.made; this.sun.value.copy(sun); this.sunGround.value.set(sun.x, 0, sun.z).normalize();
    if (was !== undefined && Math.abs(was - el) < 1e-5 && this.strength === strength) return this;
    if (was === undefined || Math.abs(was - el) >= 1e-5) skyTable(el, this.haze, this.table);
    this.made = el; this.strength = strength;
    // light at the ground, of a sun straight on: by it the lamp's strength is known; at a low sun the eye opens (half of what is lost)
    const now = left(0.01, Math.sin(el), this.haze)[1], noon = left(0.01, 0.94, this.haze)[1], scale = ((strength * BRIGHT) / noon) * Math.min(3, (noon / Math.max(now, 0.02)) ** 0.5), low = [0, 0, 0];
    for (let j = 0, k = 0; j < H; j++) {
      const pale = 0.42 * Math.exp((-90 * (j / (H - 1)) ** 2) / 5); // (low over a warm sea hangs a vapour that three colours of light do not tell of: whiter than the air's own)
      for (let i = 0; i < W; i++, k += 4) {
        const T = this.table, l = (0.2126 * T[k] + 0.7152 * T[k + 1] + 0.0722 * T[k + 2]) * 1.06;
        for (let q = 0; q < 3; q++) { const v = (T[k + q] * (1 - pale) + l * PALE[q] * pale) * scale; this.data[k + q] = DataUtils.toHalfFloat(v); if (j === 3) low[q] += v / W; }
        this.data[k + 3] = 15360;
      }
    }
    this.low.value.setRGB(...low); this.texture.needsUpdate = true; return this;
  }

  /** What the whole sky sheds on level ground, over pi (a colour). */
  shed(out = new Color()) {
    const sum = [0, 0, 0]; let all = 0;
    for (let j = 0; j < H; j++) { const e = (Math.PI / 2) * (j / (H - 1)) ** 2, de = (Math.PI * j) / (H - 1) ** 2, w = Math.sin(e) * Math.cos(e) * de; for (let i = 0; i < W; i++) { for (let q = 0; q < 3; q++) sum[q] += DataUtils.fromHalfFloat(this.data[(j * W + i) * 4 + q]) * w; all += w; } }
    return out.setRGB(...sum.map((v) => v / all));
  }

  dispose() { this.texture.dispose(); }
}
