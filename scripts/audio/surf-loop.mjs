// A loop of waves on a beach out of a longer recording. Unlike a bed of wind (seamless-loop.mjs) its loudness is not evened out: the coming and going of the waves is what one hears.
// Head and tail lie over one another for a few seconds, and of all places the one is taken where the two are equally loud and both between two waves, so that no wave is cut or doubled.
//
// Usage: node scripts/audio/surf-loop.mjs <in> <out.wav> [seconds=24] [overlap=2.5]     (needs ffmpeg)
//
// assets/audio/surf_island.wav: small waves on sand, heard from two or three metres; a CC0 recording, https://bigsoundbank.com/small-waves-and-beach-1-s1446.html
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [from, to, seconds = '24', overlap = '2.5'] = process.argv.slice(2), SR = 32000;
if (!from || !to) { console.error('usage: surf-loop.mjs <in> <out.wav> [seconds] [overlap]'); process.exit(2); }
const { stdout, status, stderr } = spawnSync('ffmpeg', ['-v', 'error', '-i', from, '-ac', '1', '-ar', String(SR), '-af', 'highpass=f=60', '-f', 'f32le', '-'], { maxBuffer: 1 << 29 });
if (status !== 0) { console.error('ffmpeg:', String(stderr).slice(0, 300)); process.exit(1); }
const s = new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + (stdout.length & ~3))), over = Math.round(+overlap * SR), long = Math.round(+seconds * SR);

// how loud each stretch of `over` samples is, every tenth of a second
const hop = SR / 10, sums = new Float64Array(s.length + 1); for (let i = 0; i < s.length; i++) sums[i + 1] = sums[i] + s[i] * s[i];
const loud = (i) => 10 * Math.log10((sums[i + over] - sums[i]) / over + 1e-12), edge = 5 * SR; let best = null;
for (let i = edge; i + long + over < s.length - edge; i += hop) { const a = loud(i), b = loud(i + long), cost = Math.max(a, b) + 1.5 * Math.abs(a - b); if (!best || cost < best.cost) best = { i, a, b, cost }; }

const out = new Float32Array(long);
for (let k = 0; k < long; k++) { const x = k < over ? ((k / over) * Math.PI) / 2 : Math.PI / 2; out[k] = s[best.i + k] * Math.sin(x) + (k < over ? s[best.i + long + k] * Math.cos(x) : 0); } // (equal power)
let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v)); const g = 0.7 / peak;

const b = Buffer.alloc(44 + long * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + long * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(long * 2, 40);
for (let k = 0; k < long; k++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, out[k] * g)) * 32767), 44 + k * 2);
writeFileSync(to, b); console.log(`${to}: ${seconds} s from ${(best.i / SR).toFixed(1)} s on; where it closes ${best.a.toFixed(1)} and ${best.b.toFixed(1)} dB; ${(b.length / 1048576).toFixed(2)} MB`);
