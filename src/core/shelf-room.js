// Room for brackets: how a bunch of them stands on its wood without one growing through another.
//
// Real ones lie like tiles, each with air above and below it, and are one flesh only at their feet; where a neighbour is in the way a margin is lifted or bent, and the flesh is thinner there. So each of them
// finds its place along the bark, and the turn that suits its neighbours, for the time when all are grown: its foot never moves while it grows. What is in the way then all the same is bent aside. Who finds no
// room at all stays small, all its life.
//
// A bracket is two sheets here, its back and its underside, corner by corner as a rung draws them (shelf-fungi.js cornersOf), in its own plane: x out of the wood, y to its side, h above the plane. They are laid
// from the lowest to the highest, each onto what is beneath it, and then from the highest to the lowest, each under what is above it. Both ways everybody is clear of everybody, and so is the middle of both.
//
// Units are millimetres.

import { cornersOf, planShelf } from './shelf-fungi.js';
import { clamp, curved, lerp, smooth } from './mushrooms.js';

const RAD = Math.PI / 180;

export const ROOM = {
  // as they lie (shares of a bracket's reach, or of the smaller one's of two)
  air: 0.4, gap: 0.018, coarser: [1, 1.3, 2], // the air between two: so much (mm), and that share; so many times that on each rung: where there are fewer corners each of them bridges more
  soft: 0.06, tight: 0.1,     // how long before they would touch they begin to make way, and how much of that is left where they have been laid before
  heed: [0.5, 0.3],           // how far beyond its margin a bracket is heeded, less and less: while it grows, and while they look for their places
  edge: 0.1,                  // how far beyond its own margin it heeds the corners of others
  keep: [0.35, 0.75], least: [0.14, 0.4], hard: 0.12, // how much of its flesh is left at the wood and at the margin where it gives way; where it is pressed hard; and how hard that is
  slide: 0.22, bend: 0.7, stout: 0.6, // how far it is moved at the most, at the wood and at the margin; or so much of its thickness, if that is more (a knob is thicker than it is long)
  again: [4, 2, 2],           // how often they are laid on each rung
  // their places
  lives: [0.45, 1],           // how far all have grown when they look for them
  rounds: 8, still: 0.5,      // how often they do at the most, and how little one moves that has found its own (mm)
  far: 0.75, round: 0.6,      // how far off it may be: on the bark, and round the wood (radians: farther on it would look askew out of it)
  pitch: 30, roll: 25, lean: 40, // how far its front and its side turn up or down, and how far from square to the bark that may bring it (degrees)
  foot: 1 / 6, slack: 0.03,   // so much of them is one flesh; and how deep they may stand in each other beyond that, when they have looked for their places, to be bent apart
  less: 0.85, shrinks: 8,     // how much smaller one is for that who stands deeper, and how often it may be that
  // how closely they are looked at
  even: 24, step: 0.2,        // as smooth along the margin as with so many corners round it; how far apart places are that are looked at between two rows
  steep: 0.35,                // two whose planes stand steeper to each other than that (cosine) have no upper and lower one
  rows: [0.3, 0.55, 0.8, 1], sides: 8, fine: 2.5, // while they look for their places: their rows, the corners round them, their narrowest waves
};

/** 0 well before they touch, v well after, and smooth between: never less than v. */
const soft = (v, w) => (v <= -w ? 0 : v >= w ? v : ((v + w) * (v + w)) / (4 * w));
/** The angle of (x, y), to a thousandth of a radian. */
const angle = (y, x) => { const ax = Math.abs(x), ay = Math.abs(y), a = ax > ay ? ay / ax : ax / (ay || 1), q = a * a, r = ((-0.0464964749 * q + 0.15931422) * q - 0.327622764) * q * a + a, t = ay > ax ? Math.PI / 2 - r : r, u = x < 0 ? Math.PI - t : t; return y < 0 ? -u : u; };
/** Where o lies among the rows R: [the row before it, how far it is from that one to the next]. */
const among = (R, o) => { let r = 0; while (r < R.length - 2 && R[r + 1] < o) r++; return [r, clamp((o - R[r]) / (R[r + 1] - R[r]))]; };

// ---- a bracket as two sheets ----

/** One of them on a rung, or coarse (rung -1), at its age on that day. `here`: how far it has come up: its neighbours make way for it a little before. */
function lay(q, b, rung, age = q.age) {
  const k = { ...q.k, age: clamp(age) }, coarse = rung < 0, { m, n, T, U, lips } = coarse ? { m: planShelf(k, b, ROOM.fine), n: ROOM.sides, T: ROOM.rows, U: [...ROOM.rows].reverse(), lips: [] } : cornersOf(k, b, rung), C = n + 1, F = (N) => new Float64Array(N);
  // its outline as seen from its middle, its width taken out: its corners, and the way from each to the next
  const s = { q, m, n, C, here: smooth(-0.15, -0.03, age), span: b.round * RAD, shell: b.round > 120, lip: 0.35 * m.rim, far: 0, rx: F(C), ry: F(C), ex: F(C), ey: F(C), ek: F(C) }, R = Array.from({ length: C }, (_, j) => m.round((2 * j) / n - 1));
  R.forEach(({ cos, sin, edge }, j) => { s.rx[j] = cos * edge; s.ry[j] = sin * edge; s.far = Math.max(s.far, edge); });
  for (let j = 0; j < C; j++) { const z = j < n ? j + 1 : 0; s.ex[j] = s.rx[z] - s.rx[j]; s.ey[j] = s.ry[z] - s.ry[j]; s.ek[j] = s.rx[j] * s.ry[z] - s.ry[j] * s.rx[z]; }
  // A sheet: N corners, each with its height (h0 as it grew, h as it lies, d: the way between), how much flesh gives way there easily (t) and how much more, how far it may go at the most; and M places that are
  // looked at: the corners, some between two rows, the lip round the margin; each so far (v) from a corner (at) to the next one outward, and so much above or below the sheet (off)
  const sheet = (rows, low) => {
    const lip = lips.filter(([deep]) => (low ? deep > 0.45 : deep < 0.5)), between = rows.slice(1).map((r, i) => Math.floor(((r - rows[i]) * s.far) / (ROOM.step * m.long))), N = rows.length * C, M = N + C * (between.reduce((a, v) => a + v, 0) + lip.length);
    const o = { rows, low, N, M, h0: F(N), h: F(N), d: F(N), t0: F(N), t: F(N), more: F(N), most: F(N), up: F(N), down: F(N), at: new Int32Array(M), v: F(M), x: F(M), y: F(M), off: F(M), top: 0, bottom: 0 }; let p = 0;
    rows.forEach((r) => {
      const out = smooth(0.5, 1, r), keep = lerp(...ROOM.keep, out), least = lerp(...ROOM.least, out), gills = low && m.b.gills ? hang(m, r) : 0;
      for (let j = 0; j < C; j++, p++) { const e = (2 * j) / n - 1, f = m.flesh(r, e); o.at[p] = p; o.x[p] = s.rx[j] * r - m.inset; o.y[p] = s.ry[j] * r * m.wide; o.h0[p] = m.back(r, e) - (low ? f + gills : 0); o.t0[p] = f * (1 - keep); o.more[p] = f * (keep - least); o.most[p] = q.small * Math.max(m.long * lerp(ROOM.slide, ROOM.bend, r), ROOM.stout * m.broad); }
    });
    between.forEach((many, i) => { for (let c = 1; c <= many; c++) { const v = c / (many + 1); for (let j = 0, a = i * C; j < C; j++, a++, p++) { o.at[p] = a; o.v[p] = v; o.x[p] = o.x[a] * (1 - v) + o.x[a + C] * v; o.y[p] = o.y[a] * (1 - v) + o.y[a + C] * v; } } });
    for (const [deep, puff] of lip) for (let j = 0, a = N - C; j < C; j++, a++, p++) { const f = m.flesh(1, (2 * j) / n - 1); o.at[p] = a; o.x[p] = o.x[a] + puff * R[j].cos * f; o.y[p] = o.y[a] + puff * R[j].sin * f; o.off[p] = (low ? 1 - deep : -deep) * f; }
    return o;
  };
  s.back = sheet(T, false); s.low = sheet([...U].reverse(), true); return start(s);
}
/** How deep the gills hang under it, so far out. */
const hang = ({ b, k, long }, o) => b.gills.high * clamp(long / 100, 0.1, 1.5) * lerp(0.6, 1, smooth(0.1, 0.5, k.age)) * smooth(1, 0.86, o) * lerp(0.35, 1, smooth(0.08, 0.35, o));
/** As it grew, with nobody in its way; or moved already as `like` says (a `reader`). */
function start(s, like) {
  for (const [i, o] of [s.back, s.low].entries()) { if (like) o.rows.forEach((r, k) => { for (let j = 0; j < s.C; j++) o.d[k * s.C + j] = like(r, (2 * j) / s.n - 1)[i]; }); else o.d.fill(0); for (let a = 0; a < o.N; a++) o.h[a] = o.h0[a] + o.d[a]; }
  return yielding(s);
}
/** At each corner of the sheet `to`: what A has there, which has a value for every corner of the sheet `from`. */
function across(C, A, from, to, each) { to.rows.forEach((o, i) => { const [r, v] = among(from.rows, o); for (let j = 0; j < C; j++) { const a = r * C + j; each(i * C + j, A[a] + (A[a + C] - A[a]) * v); } }); }
/** How much of its flesh can still give way, as it lies now. */
const yielding = (s) => { const { C, back, low } = s; across(C, low.d, low, back, (a, v) => { back.t[a] = back.t0[a] - v + back.d[a]; }); across(C, back.d, back, low, (a, v) => { low.t[a] = low.t0[a] + v - low.d[a]; }); return s; };
/** How far its two sheets have been moved, as something one can ask anywhere on them: (how far out, how far round) => [its back, its underside]. */
function reader({ n, C, back, low }) {
  const read = ({ rows, d }, o, e) => { const x = ((clamp(e, -1, 1) + 1) * n) / 2, c = Math.min(n - 1, Math.floor(x)), f = x - c, [r, v] = among(rows, o), a = r * C + c, A = d[a] + (d[a + 1] - d[a]) * f, B = d[a + C] + (d[a + C + 1] - d[a + C]) * f; return A + (B - A) * v; };
  return (o, e) => [read(back, o, e), read(low, o, e)];
}

// ---- one against another ----

const F = new Float64Array(4), I = new Int32Array(4); let beyond = 0; // (what `find` has found)
/** The triangle of a sheet that lies over or under a place of its plane (where none does, the nearest, so far `beyond` the margin): four corners (I), and what share each has in the place (F). */
function find(s, { rows, low }, X, Y) {
  const { rx, ry, n, C } = s, a = angle(Y, X) / s.span, within = a >= -1 && a <= 1; let c, f, o; beyond = 0;
  if (within || s.shell) { c = within ? Math.min(n - 1, Math.floor(((a + 1) * n) / 2)) : n; const z = c < n ? c + 1 : 0; o = (X * s.ey[c] - Y * s.ex[c]) / s.ek[c]; const p = X * ry[c] - Y * rx[c], q = X * ry[z] - Y * rx[z]; f = p === q ? 0 : clamp(p / (p - q)); if (o > 1) { const r = Math.sqrt(X * X + Y * Y); beyond = Math.max(0, r - r / o - s.lip); } }
  else { const w = a > 0 ? n : 0, x = rx[w], y = ry[w]; o = clamp((X * x + Y * y) / (x * x + y * y)); const dx = X - o * x, dy = Y - o * y; c = a > 0 ? n - 1 : 0; f = a > 0 ? 1 : 0; beyond = Math.max(0, Math.sqrt(dx * dx + dy * dy) - s.lip); } // (behind a foot that is not closed round)
  let i = 0; while (i < rows.length - 2 && rows[i + 1] < o) i++; const from = rows[i], to = rows[i + 1], v = clamp((o - from) / (to - from)), at = from + (to - from) * v;
  I[0] = i * C + c; I[1] = i * C + (c < n ? c + 1 : 0); I[2] = I[0] + C; I[3] = I[1] + C;
  // (four corners are two triangles, parted as mushrooms.js sheet() parts them, the underside the other way)
  const d = low ? (at > 1e-6 ? (to * v) / at : 0) : at > 1e-6 ? (from * (1 - v)) / at : 1, first = f < d, u = first ? f / d : d < 1 ? (f - d) / (1 - d) : 0;
  if (!low) { F[0] = first ? (1 - v) * (1 - u) : 0; F[1] = first ? (1 - v) * u : 1 - v; F[2] = first ? v : v * (1 - u); F[3] = first ? 0 : v * u; }
  else { F[0] = first ? 1 - v : (1 - v) * (1 - u); F[1] = first ? 0 : (1 - v) * u; F[2] = first ? v * (1 - u) : 0; F[3] = first ? v * u : v; }
}
const there = (A) => F[0] * A[I[0]] + F[1] * A[I[1]] + F[2] * A[I[2]] + F[3] * A[I[3]];
/** a's plane as b sees it: where its foot is, and its three ways. */
const seen = (a, b) => { const A = a.m, B = b.m, d = a.q.p.clone().sub(b.q.p); return { px: d.dot(B.out) + B.inset, py: d.dot(B.side), pu: d.dot(B.up), xx: A.out.dot(B.out), yx: A.side.dot(B.out), ux: A.up.dot(B.out), xy: A.out.dot(B.side), yy: A.side.dot(B.side), uy: A.up.dot(B.side), xu: A.out.dot(B.up), yu: A.side.dot(B.up), uu: A.up.dot(B.up) }; };

/** [whether the upper one of two is on the side where the other's back is, whether the other is where its own back is]: the lower one lies beneath it; only if they stand steep to each other it is where its foot is. */
const sides = (r, q) => (r.uu > ROOM.steep ? [true, false] : [r.pu > 0, q.pu > 0]);
/** Who lies on which side of whom (all: from the lowest to the highest): each gets its lists `under` and `above`: { o: the other, r: I as it sees me, q: it as I see it, his: the sheet that is turned to me }. */
function meet(all) {
  const box = all.map((s) => { const e = s.far * 1.1 + s.lip + 10, { m, q } = s, hi = Math.max(...s.back.h), lo = Math.min(...s.low.h); s.under = []; s.above = []; return ['x', 'y', 'z'].flatMap((w) => { const r = e * Math.sqrt(m.out[w] ** 2 + (m.side[w] * m.wide) ** 2), u = m.up[w]; return [q.p[w] - r + Math.min(u * lo, u * hi), q.p[w] + r + Math.max(u * lo, u * hi)]; }); });
  for (let j = 1; j < all.length; j++) for (let i = 0; i < j; i++) {
    const A = box[i], B = box[j]; if (A[0] > B[1] || B[0] > A[1] || A[2] > B[3] || B[2] > A[3] || A[4] > B[5] || B[4] > A[5]) continue; const hi = all[j], lo = all[i], r = seen(hi, lo), q = seen(lo, hi);
    const on = hi.q.faces.has(lo.q) ? hi.q.faces.get(lo.q) : sides(r, q); if (!on) continue; const [over, under] = on;
    hi[over === r.uu > 0 ? 'under' : 'above'].push({ o: lo, r, q, his: over ? lo.back : lo.low }); lo[under === r.uu > 0 ? 'under' : 'above'].push({ o: hi, r: q, q: r, his: under ? hi.back : hi.low });
  }
  return all;
}

/** How far one side of a bracket has to go to be clear of the sheets on that side of it. sign 1: its underside, up; -1: its back, down. */
function push(s, sign, air, ease, heed) {
  const mine = sign > 0 ? s.low : s.back, others = sign > 0 ? s.under : s.above, out = sign > 0 ? mine.up : mine.down, { N, M, at, v, off, h } = mine, { C } = s, { long } = s.m, apart = (o) => (ROOM.air + ROOM.gap * Math.min(long, o.m.long)) * air; out.fill(0); if (!others.length) return;
  for (const { o, r, his } of others) {
    // (way: where that sheet looks; moved: it has been moved before me on this run)
    const way = his.low ? -1 : 1, moved = way === sign, move = way > 0 ? his.up : his.down, top = moved ? way * (way > 0 ? his.top : his.bottom) : Infinity, size = Math.min(long, o.m.long), gap = apart(o), w = ease * ROOM.soft * size, fade = heed * size, R2 = (o.far * 1.02 + o.lip + fade) ** 2, wide = 1 / o.m.wide, per = 1 / Math.max(ROOM.steep, Math.abs(r.uu)), turned = smooth(0, ROOM.steep, Math.abs(r.uu)) * o.here; // (two that stand upright to each other: neither up nor down leads away)
    for (let p = 0; p < M; p++) {
      const a = at[p], u = v[p], z = u ? a + C : a, x = mine.x[p], y = mine.y[p], g = h[a] * (1 - u) + h[z] * u + off[p], H = r.pu + x * r.xu + y * r.yu + g * r.uu; if (top - way * H + gap < -w) continue;
      const X = r.px + x * r.xx + y * r.yx + g * r.ux, Y = (r.py + x * r.xy + y * r.yy + g * r.uy) * wide; if (X * X + Y * Y > R2) continue; find(o, his, X, Y); if (beyond >= fade) continue;
      const D = soft((way * (there(his.h) + (moved ? there(move) : 0) - H) + gap) * per, p < N ? w : 1e-3) * (1 - smooth(0, 1, beyond / fade)) * turned; if (D <= 0) continue;
      if (p < N) { if (D > sign * out[a]) out[a] = sign * D; continue; }
      const over = D - sign * (out[a] * (1 - u) + out[z] * u); if (over > 0) { const t = (sign * over) / ((1 - u) * (1 - u) + u * u); out[a] += t * (1 - u); if (u) out[z] += t * u; }
    }
  }
  // where a place of theirs would still come through between mine, the corners round it make way
  const fade = ROOM.edge * long, R2 = (s.far * 1.02 + s.lip + fade) ** 2, wide = 1 / s.m.wide; let deepest = Infinity; for (let a = 0; a < N; a++) deepest = Math.min(deepest, sign * (h[a] + out[a]));
  for (const { o, q, his } of others) {
    const way = his.low ? -1 : 1, moved = way === sign, move = way > 0 ? his.up : his.down, gap = apart(o), level = smooth(ROOM.steep, ROOM.steep + 0.2, Math.abs(q.uu)); if (!level) continue;
    for (let p = 0; p < his.M; p++) {
      const a = his.at[p], u = his.v[p], z = u ? a + o.C : a, x = his.x[p], y = his.y[p], g = (his.h[a] + (moved ? move[a] : 0)) * (1 - u) + (his.h[z] + (moved ? move[z] : 0)) * u + his.off[p], H = q.pu + x * q.xu + y * q.yu + g * q.uu; if (sign * H + gap <= deepest) continue;
      const X = q.px + x * q.xx + y * q.yx + g * q.ux, Y = (q.py + x * q.xy + y * q.yy + g * q.uy) * wide; if (X * X + Y * Y > R2) continue; find(s, mine, X, Y); if (beyond >= fade) continue;
      const over = (sign * (H - there(h) - there(out)) + gap) * (1 - smooth(0, 1, beyond / fade)) * level * o.here; if (over <= 0) continue;
      const t = (sign * over) / (F[0] * F[0] + F[1] * F[1] + F[2] * F[2] + F[3] * F[3]); for (let i = 0; i < 4; i++) out[I[i]] += t * F[i];
    }
  }
  even(s, out, sign); for (let a = 0; a < N; a++) out[a] = sign * Math.min(sign * out[a], 2 * (mine.most[a] - sign * mine.d[a])); // (never farther than it can go, half of this; or one who cannot hands on to the next what he cannot do)
}
const A1 = new Float64Array(64), A2 = new Float64Array(64);
/** Smooth along the margin, and nowhere less than it was: the most within a few corners on either side, and the mean of that over as many. */
function even({ n, C, shell }, out, sign) {
  const w = Math.round(n / ROOM.even), to = (c) => (shell ? (c + C) % C : clamp(c, 0, C - 1)); if (!w) return;
  for (let i = 0; i < out.length; i += C) {
    let any = false; for (let j = 0; j < C; j++) { let most = 0; for (let c = j - w; c <= j + w; c++) most = Math.max(most, sign * out[i + to(c)]); A1[j] = most; if (most) any = true; } if (!any) continue;
    for (let j = 0; j < C; j++) { let sum = 0; for (let c = -w; c <= w; c++) sum += (w + 1 - Math.abs(c)) * A1[to(j + c)]; A2[j] = sum / (w + 1) ** 2; } for (let j = 0; j < C; j++) out[i + j] = sign * A2[j];
  }
}

/** Lays them once: up, down, and the middle of both. The flesh between the two sheets of each gives way first, and more the harder it is pressed. */
function press(all, air, ease = 1, heed = ROOM.heed[0]) {
  for (const { back, low } of all) { back.top = Infinity; low.bottom = -Infinity; for (const o of [back, low]) { o.up.fill(0); o.down.fill(0); } }
  const rest = (v, o, a, hard) => { const x = v - o.t[a], more = Math.min(o.more[a], o.t[a] + o.more[a]); return x <= 0 ? 0 : x - (more * x) / (x + hard); };
  for (const s of all) { const { C, back, low } = s, hard = ROOM.hard * s.m.long; push(s, 1, air, ease, heed); let top = -Infinity; across(C, low.up, low, back, (a, v) => { back.up[a] = rest(v, back, a, hard); top = Math.max(top, back.h[a] + back.up[a]); }); back.top = top; }
  for (let i = all.length - 1; i >= 0; i--) { const s = all[i], { C, back, low } = s, hard = ROOM.hard * s.m.long; push(s, -1, air, ease, heed); let bottom = Infinity; across(C, back.down, back, low, (a, v) => { low.down[a] = -rest(-v, low, a, hard); bottom = Math.min(bottom, low.h[a] + low.down[a]); }); low.bottom = bottom; }
  for (const s of all) {
    for (const o of [s.back, s.low]) {
      for (let a = 0; a < o.N; a++) { const d = clamp(o.d[a] + (o.up[a] + o.down[a]) / 2, -o.most[a], o.most[a]); o.h[a] += d - o.d[a]; o.d[a] = d; }
      if (!o.rows[0]) { let d = 0; for (let j = 0; j < s.C; j++) d += o.d[j] / s.C; for (let j = 0; j < s.C; j++) { o.h[j] += d - o.d[j]; o.d[j] = d; } } // (the middle of a shell is one point, and stays one)
    }
    yielding(s);
  }
  return all;
}

// ---- their places ----

/** From the lowest to the highest. Two that overlap are in the order in which they lie where they do, half grown and old: nobody changes places as it grows. Where that would run in a circle, the clearer ones count. */
function inOrder(all, b) {
  const E = Array.from({ length: 9 }, (_, i) => i / 4 - 1), span = b.round * RAD, grown = ROOM.lives.map((_, l) => all.map((q) => { const m = planShelf({ ...q.k, age: q.ages[l] }, b, ROOM.fine), at = [0.4, 0.7, 0.95].flatMap((o) => E.map((e) => { const { cos, sin, edge } = m.round(e); return [cos * edge * o - m.inset, sin * edge * o * m.wide, m.back(o, e)]; })); return { q, m, at, far: 1.3 * Math.max(...E.map((e) => m.round(e).edge)) }; }));
  const over = (a, c) => { const r = seen(a, c); let sum = 0; for (const [x, y, h] of a.at) { const X = r.px + x * r.xx + y * r.yx + h * r.ux, Y = (r.py + x * r.xy + y * r.yy + h * r.uy) / c.m.wide, e = Math.round((angle(Y, X) / span) * 16) / 16; if (Math.abs(e) > 1) continue; const o = Math.sqrt(X * X + Y * Y) / c.m.round(e).edge; if (o < 1.1) sum += r.pu + x * r.xu + y * r.yu + h * r.uu - c.m.back(o, e); } return sum; }, pairs = [];
  for (let i = 1; i < all.length; i++) for (let j = 0; j < i; j++) {
    const near = grown.filter((G) => all[i].p.distanceTo(all[j].p) < G[i].far + G[j].far), sum = (f) => near.reduce((s, G) => s + f(G[i], G[j]), 0); if (!near.length) continue; const a = sum(over), c = sum((x, y) => over(y, x)), d = a - c; if (d) pairs.push([Math.abs(d), d > 0 ? i : j, d > 0 ? j : i]);
  }
  const above = all.map(() => new Set()), waits = all.map(() => 0), leads = (from, to) => { const been = new Set([from]), ask = [from]; while (ask.length) for (const n of above[ask.pop()]) { if (n === to) return true; if (!been.has(n)) { been.add(n); ask.push(n); } } return false; };
  for (const [, hi, lo] of pairs.sort((x, y) => y[0] - x[0])) if (!leads(hi, lo)) { above[lo].add(hi); waits[hi]++; }
  const out = [], free = all.map((_, i) => i).filter((i) => !waits[i]); while (free.length) { const i = free.reduce((a, c) => (all[c].p.y < all[a].p.y ? c : a)); free.splice(free.indexOf(i), 1); out.push(all[i]); for (const n of above[i]) if (!--waits[n]) free.push(n); } return out;
}

/** The move that does most of what a bracket has been moved by: [its foot up, its front up, its side up (degrees)]. */
function fitted({ back: { x, y, d, N }, low }) {
  const v = (a) => (d[a] + low.d[a]) / 2; let mx = 0, my = 0, mv = 0, xx = 0, xy = 0, yy = 0, xv = 0, yv = 0; for (let a = 0; a < N; a++) { mx += x[a] / N; my += y[a] / N; mv += v(a) / N; }
  for (let a = 0; a < N; a++) { const p = x[a] - mx, q = y[a] - my, w = v(a) - mv; xx += p * p; xy += p * q; yy += q * q; xv += p * w; yv += q * w; }
  const det = xx * yy - xy * xy || 1, f = (xv * yy - yv * xy) / det, g = (yv * xx - xv * xy) / det; return [mv - f * mx - g * my, Math.atan(f) / RAD, Math.atan(g) / RAD];
}
/** How deep s stands in o beyond their feet, both coarse: a row of the one side lies over the same row of the other. */
function deepIn(s, o, r) {
  const { N, x, y } = s.back, wide = 1 / o.m.wide, atFoot = (c, X, Y) => Math.sqrt(X * X + Y * Y) - c.m.inset < ROOM.foot * c.m.long; let most = 0;
  for (let a = 0; a < N; a++) {
    if (atFoot(s, x[a] + s.m.inset, y[a] / s.m.wide)) continue; const hb = s.back.h[a], hl = s.low.h[a], h = (hb + hl) / 2, X = r.px + x[a] * r.xx + y[a] * r.yx + h * r.ux, Y = (r.py + x[a] * r.xy + y[a] * r.yy + h * r.uy) * wide; if (atFoot(o, X, Y)) continue;
    find(o, o.back, X, Y); if (beyond > 0) continue; const top = there(o.back.h); find(o, o.low, X, Y); const H = r.pu + x[a] * r.xu + y[a] * r.yu + h * r.uu, half = (Math.abs(hb - hl) / 2) * Math.abs(r.uu); most = Math.max(most, Math.min(top - H + half, H + half - there(o.low.h)));
  }
  return most;
}
/** On which side of each other two are that stand steep, there they stay all their life (`faces`): on that of the age at which they lie flatter to each other. Two that turn past a right angle as they grow would have
 * to change sides: they do not heed each other. */
function takeSides(all, grown) {
  for (let j = 1; j < all.length; j++) for (let i = 0; i < j; i++) {
    if (grown.every((laid) => all[i].p.distanceTo(all[j].p) > laid[i].far + laid[j].far)) continue; const at = grown.map((laid) => [seen(laid[j], laid[i]), seen(laid[i], laid[j])]); if (at.every(([r]) => r.uu > 2 * ROOM.steep)) continue;
    const on = at.map((rq) => sides(...rq)), flat = at.reduce((f, [r], l) => (Math.abs(r.uu) > Math.abs(at[f][0].uu) ? l : f), 0), one = on.every((o) => o[0] === on[0][0] && o[1] === on[0][1]), past = at.some(([r]) => r.uu * at[0][0].uu < 0); all[j].faces.set(all[i], one || !past ? on[flat] : null);
  }
}
/** Each finds its place for life, along the bark from where it came up, and how it turns half grown and old. Who finds none stays small. */
function findPlaces(all, b) {
  const lives = ROOM.lives.map((_, l) => l), grown = () => lives.map((l) => all.map((q) => lay(q, b, -1, q.ages[l]))); let coarse = grown();
  const now = (l) => meet(coarse[l].map((s) => { Object.assign(s.m, s.m.axes(s.q.turns[l])); return start(s); }));
  const look = (times) => {
    for (let i = 0, going = true; going && i < times; i++) {
      going = false; for (const l of lives) for (const s of press(now(l), 0, ROOM.tight, ROOM.heed[1])) {
        const { q } = s, [up, front, side] = fitted(s), [f, g] = q.turns[l]; if (!up && !front && !side) continue;
        const t = (q.turns[l] = [clamp(f + front, ...q.pitch), clamp(g + side, -ROOM.roll, ROOM.roll)]); if (q.move(up) + (Math.abs(t[0] - f) + Math.abs(t[1] - g)) * RAD * s.m.long > ROOM.still) going = true;
      }
    }
  };
  look(ROOM.rounds);
  for (let n = 0; n < ROOM.shrinks; n++) {
    const small = new Set(); for (const l of lives) for (const s of press(press(now(l), 1), 1, ROOM.tight)) for (const { o, r, q } of [...s.under, ...s.above]) if (Math.max(deepIn(s, o, r), deepIn(o, s, q)) > ROOM.slack * Math.min(s.m.long, o.m.long)) small.add(s.m.long < o.m.long ? s.q : o.q);
    if (!small.size) break; for (const q of small) { q.k.size *= ROOM.less; q.small *= ROOM.less; } coarse = grown(); look(2);
  }
  takeSides(all, lives.map(now));
}

/** The places that the last few beds have found. They are looked for at ages that do not depend on how far all have grown: while that dial is drawn, everybody is where it was, and only makes way. */
const FOUND = new Map();
/** What the places of a bed depend on: the body, how each of them is made and how far it is behind, where it came up, and the wood round about. */
function nameOf(up, b, behind) {
  const n = (x) => Math.round(x * 1e6) / 1e6, v = (p) => p && [n(p.x), n(p.y), n(p.z)];
  return JSON.stringify([{ ...b, dials: { ...b.dials, growth: 0 } }, up.map(({ k, s }, i) => [behind[i], { ...k, age: 0, spot: 0, n: v(k.n), part: v(k.part), aim: v(k.aim) }, v(s.p), [[0.03, 0], [-0.03, 0], [0, 0.3], [0, -0.3]].map((to) => v(s.near(...to).p))])]);
}

/**
 * Makes room among the brackets of a bed, at any growth of it: where the foot of each is (s.p), how it turns (k.turn), how large it is (k.size), how far its sheets are moved on each rung (k.ways: planShelf's `way`).
 * @param up      [{ s: its spot (mushroom-bed.js), k: planShelf's, age: below 0 for one that is still to come up }], all there will ever be: so none of them changes its place when another comes up
 * @param b       their body
 * @param growth  how far all have grown (species.foliage.growth)
 */
export function makeRoomForShelves(up, b, growth) {
  if (up.length < 2) return;
  const behind = up.map(({ age }) => Math.round((age - growth) * 1e9) / 1e9), name = nameOf(up, b, behind), found = FOUND.get(name);
  const all = found ? found.map(({ i, size, faces, p, turns, ...rest }) => { const { k, s, age } = up[i]; k.size = size; return { ...rest, i, k, s, age, p: p.clone(), turns, faces: new Map() }; }) : inOrder(up.map(({ k, s, age }, i) => {
    const { up: u, out, long } = planShelf({ ...k, age: 1 }, b), rises = (w) => Math.asin(clamp(w.y, -1, 1)) / RAD, off = rises(s.n) - rises(out), from = s.p.clone().multiplyScalar(1000), q = { i, k, s, age, ages: ROOM.lives.map((g) => behind[i] + g), turns: ROOM.lives.map(() => [0, 0]), small: 1, faces: new Map(), pitch: [clamp(off - ROOM.lean, -ROOM.pitch, 0), clamp(off + ROOM.lean, 0, ROOM.pitch)], p: from };
    // the way over the bark that leads it up (so much along the wood and so much round it for a millimetre), and how far it has gone on that: no farther than the wood does
    const step = (...to) => { const a = s.near(...to).p.sub(s.p), c = s.near(...to.map((v) => -v)).p.sub(s.p).negate(); return (a.lengthSq() > c.lengthSq() ? a : c).divideScalar(Math.max(...to)); }, ways = [step(0.01, 0), step(0, 0.1)], [along, round] = ways.map((w) => w.dot(u) / w.lengthSq());
    const way = ways[0].multiplyScalar(along).addScaledVector(ways[1], round), l = Math.max(1e-3, way.length()), climbs = way.divideScalar(l).dot(u), most = Math.min(ROOM.far * long, (1000 * ROOM.round * l) / Math.abs(round)), to = (g) => s.near((g * along) / l / 1000, (g * round) / l / 1000).p.multiplyScalar(1000); let gone = 0;
    q.move = (by) => { const was = q.p; if (!by) return 0; gone = clamp(gone + by / Math.max(0.3, climbs), -most, most); q.p = to(gone); const came = q.p.clone().sub(from).dot(way); if (Math.abs(came) < 0.6 * Math.abs(gone)) q.p = to(gone = came); return q.p.distanceTo(was); };
    return q;
  }), b);
  if (found) { const by = new Map(all.map((q) => [q.i, q])); found.forEach(({ faces }, j) => { for (const [i, on] of faces) all[j].faces.set(by.get(i), on); }); } else {
    findPlaces(all, b); FOUND.set(name, all.map(({ i, k, p, turns, small, faces }) => ({ i, size: k.size, p: p.clone(), turns, small, faces: [...faces].map(([o, on]) => [o.i, on]) }))); if (FOUND.size > 6) FOUND.delete(FOUND.keys().next().value);
  }
  for (const { k, s, p, turns } of all) { if (p.distanceTo(s.near(0, 0).p.multiplyScalar(1000)) > 1e-6) s.p = p.clone().multiplyScalar(0.001); if (turns.flat().some((v) => v)) k.turn = curved([[0, 0, 0], ...ROOM.lives.map((g, l) => [g, ...turns[l]])], growth); }
  const now = all.filter((q) => q.age > -0.15); let ways = null; for (let rung = 0; rung < 3; rung++) { // (the coarser rungs begin where the finer one ended, so that all levels show them alike)
    const laid = meet(now.map((q, i) => { const s = lay(q, b, rung); return ways?.[i] ? start(s, ways[i]) : s; })); for (let n = 0; n < ROOM.again[rung]; n++) press(laid, ROOM.coarser[rung], n || rung ? ROOM.tight : 1);
    ways = laid.map((s) => (s.back.d.some((v) => v) || s.low.d.some((v) => v) ? reader(s) : null)); ways.forEach((way, i) => { if (way) (now[i].k.ways ??= [])[rung] = way; });
  }
}
