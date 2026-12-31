// What one hears: the recordings in assets/audio, and src/audio/ambience.js itself, with an audio context that only takes notes and a clock that is turned by hand. How it sounds is not judged here.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';

const AUDIO = new URL('../assets/audio/', import.meta.url), FILES = readdirSync(AUDIO).filter((f) => /\.(mp3|wav)$/.test(f)), options = { skip: nodeModule.registerHooks ? false : 'needs Node 22.15 or newer' };
const kindOf = (file) => file.replace(/_\d+\.mp3$/, '');

/** Seconds, sample rate, channels, kbit/s of a sound file, read off its own headers (every frame of an MP3, the head of a WAV). */
function format(file) {
  const b = readFileSync(new URL(file, AUDIO)); if (file.endsWith('.wav')) { const bytes = b.readUInt32LE(28); return { size: b.length, seconds: (b.length - 44) / bytes, rate: b.readUInt32LE(24), channels: b.readUInt16LE(22), kbits: (bytes * 8) / 1000 }; }
  let i = b.toString('latin1', 0, 3) === 'ID3' ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0, frames = 0, kbits = 0, rate = 0, channels = 0;
  while (i + 4 < b.length && b[i] === 0xff && (b[i + 1] & 0xfe) === 0xfa) { kbits = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320][b[i + 2] >> 4]; rate = [44100, 48000, 32000][(b[i + 2] >> 2) & 3]; channels = b[i + 3] >> 6 === 3 ? 1 : 2; i += Math.floor((144000 * kbits) / rate) + ((b[i + 2] >> 1) & 1); frames++; }
  return { size: b.length, seconds: (frames * 1152) / rate, rate, channels, kbits };
}

// ---- a page that is not there: its clock, its audio context, the sounds it can fetch ----
let now = 0, pending = [], plays = [], held = null;
const breathe = () => new Promise((done) => setImmediate(done));
class AudioBuffer { constructor(name) { this.name = name; this.duration = format(FILES.find((f) => f.startsWith(name + '.'))).seconds; } }
class Param { ramps = []; constructor(value) { this.value = value; } cancelScheduledValues() {} }
for (const way of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) Param.prototype[way] = function (value, at) { this.ramps.push({ way, value, at }); };
class Node { constructor(is, params = []) { this.is = is; for (const [k, v] of params) this[k] = new Param(v); } connect(to) { this.to = to; return to; } start(at) { this.begins = at; this.ends = Infinity; plays.push(this); } stop(at) { this.ends = at; } get way() { return [this.is, ...(this.to?.way ?? [])]; } }
class AudioContext {
  state = 'running'; destination = new Node('speakers'); get currentTime() { return now; } async resume() { this.state = 'running'; } async decodeAudioData(bytes) { return new AudioBuffer(bytes.name); }
  createGain() { return new Node('gain', [['gain', 1]]); } createBufferSource() { return new Node('sound', [['playbackRate', 1]]); } createBiquadFilter() { return new Node('filter', [['frequency', 350]]); } createStereoPanner() { return new Node('pan', [['pan', 0]]); }
}

/** The sound of the page from its beginning, `biome` round it and the button pressed; and the words Vite and the browser would know. */
async function listen(t, biome) {
  now = 0; pending = []; plays = []; held = null; let seed = 7, id = 0; const put = (name, value) => { const had = globalThis[name]; globalThis[name] = value; t.after(() => { globalThis[name] = had; }); };
  put('window', { AudioContext }); put('AudioBuffer', AudioBuffer); put('fetch', async (name) => { await held; return { ok: true, arrayBuffer: async () => ({ name }) }; });
  put('setTimeout', (call, ms) => { pending.push({ id: ++id, at: now + ms / 1000, call }); return id; }); put('clearTimeout', (which) => { pending = pending.filter((p) => p.id !== which); });
  t.mock.method(Math, 'random', () => (seed = (seed * 48271) % 2147483647) / 2147483647); // (chance, but the same every time)
  const { createAmbience } = await import('../src/audio/ambience.js'), sound = createAmbience(); sound.setBiome(biome); await sound.toggle(); await breathe(); return sound;
}
/** Turns the clock on by so many seconds: what is due is done, what has ended says so. */
async function pass(seconds) { for (const until = now + seconds; ; ) { const next = pending.toSorted((a, b) => a.at - b.at)[0]; now = Math.min(until, next?.at ?? until); for (const p of plays) if (p.ends <= now && !p.over) { p.over = true; p.onended?.(); } if (!next || next.at > until) return; pending = pending.filter((p) => p !== next); next.call(); await breathe(); } }
const beds = () => plays.filter((p) => p.loop), calls = () => plays.filter((p) => !p.loop), kinds = (list) => [...new Set(list.map((p) => p.buffer.name.replace(/_\d+$/, '')))].sort(), sounding = () => calls().filter((p) => p.ends > now);
/** On until a bird is in the middle of its call. */
const untilOneCalls = async () => { for (let i = 0; i < 400; i++) { await pass(0.25); const p = sounding().at(-1); if (p && now - p.begins > 1 && p.ends - now > 1) return p; } assert.fail('nobody calls'); };

if (nodeModule.registerHooks) nodeModule.registerHooks({ load(url, context, next) {
  const r = next(url, context); if (!url.endsWith('/src/audio/ambience.js')) return r;
  globalThis.__sounds = () => Object.fromEntries(FILES.map((f) => [`/assets/audio/${f}`, f.replace(/\.\w+$/, '')])); return { ...r, source: String(r.source).replaceAll('import.meta.glob(', 'globalThis.__sounds(') + '\nexport { BIRD_KINDS, BEDS, INTERVAL };' }; // (what Vite does; and its tables, which it keeps to itself)
} });

test('every surrounding has its bed and its birds on disk, and gulls live on the island alone', options, async () => {
  const { BIRD_KINDS, BEDS, INTERVAL } = await import('../src/audio/ambience.js'), biomes = Object.keys(BIRD_KINDS), variants = (kind) => FILES.filter((f) => f.endsWith('.mp3') && kindOf(f) === kind).length;
  assert.deepEqual(biomes, ['temperate', 'desert', 'island']); for (const b of biomes) { assert.ok(FILES.includes(`${BEDS[b][0]}.wav`), `the bed of ${b}`); assert.ok(BEDS[b][1] > 0 && BEDS[b][1] <= 0.1, 'a bed, no foreground'); assert.ok(INTERVAL[b][0] >= 4 && INTERVAL[b][1] > INTERVAL[b][0], 'room between the calls'); for (const kind of BIRD_KINDS[b]) assert.ok(variants(kind) >= 2, `${kind} has more than one call`); }
  assert.deepEqual(BIRD_KINDS.island, ['gull']); assert.ok(variants('gull') >= 5, `${variants('gull')} gulls`); assert.ok(![...BIRD_KINDS.temperate, ...BIRD_KINDS.desert].includes('gull'));
  // nothing lies there that nobody plays
  assert.deepEqual([...new Set(FILES.map((f) => (f.endsWith('.wav') ? f.slice(0, -4) : kindOf(f))))].sort(), biomes.flatMap((b) => [BEDS[b][0], ...BIRD_KINDS[b]]).sort());
});

test('every recording is of a sensible size and length, and its source is written down', () => {
  const notes = readFileSync(new URL('README.txt', AUDIO), 'utf8'), recipe = JSON.parse(readFileSync(new URL('../scripts/audio/gull.json', import.meta.url), 'utf8')), gulls = FILES.filter((f) => kindOf(f) === 'gull');
  for (const f of FILES) {
    const { size, seconds, rate, channels, kbits } = format(f), bed = f.endsWith('.wav'), [least, most] = bed ? [15, 30] : [2, 6.5]; assert.ok(notes.includes(f), `${f} is not named in README.txt`);
    assert.ok(seconds >= least && seconds <= most, `${f}: ${seconds.toFixed(2)} s`); assert.ok(size > 20e3 && size < (bed ? 1.6e6 : 90e3), `${f}: ${size} bytes`); assert.deepEqual([rate, channels, kbits], [32000, 1, bed ? 512 : 96], f);
  }
  assert.equal(recipe.calls.length, gulls.length); assert.equal(new Set(recipe.calls.map((c) => c.page)).size, gulls.length, 'as many recordings as calls'); for (const c of recipe.calls) { assert.equal(c.license, 'CC0'); assert.ok(notes.includes(c.page), `${c.page} is not in README.txt`); }
});

test('on the island gulls call over the waves: soon, out of the air, with quiet between', options, async (t) => {
  await listen(t, 'island'); assert.deepEqual(beds().map((p) => p.buffer.name), ['surf_island']); assert.equal(calls().length, 0);
  await pass(7); assert.ok(calls().length >= 1, 'one within seven seconds'); await pass(1200); const all = calls(), rest = all.slice(1).map((p, i) => p.begins - all[i].ends); assert.deepEqual(kinds(all), ['gull']);
  assert.ok(all.length > 60 && all.length < 160, `${all.length} calls in twenty minutes`); assert.equal(new Set(all.map((p) => p.buffer.name)).size, FILES.filter((f) => kindOf(f) === 'gull').length, 'every one of them is heard'); assert.ok(all.every((p, i) => p.buffer !== all[i - 1]?.buffer), 'none twice running');
  assert.ok(rest.every((s) => s > 0), 'one at a time'); const answers = rest.filter((s) => s < 1.6).length; assert.ok(answers > all.length * 0.15 && answers < all.length * 0.4, `${answers} of ${all.length} are answers`); assert.ok(rest.filter((s) => s > 8).length > all.length * 0.25, 'and long stretches of waves alone');
  // the farther, the duller, the quieter and the slower across; most are far
  const heard = all.map((p) => { const gain = p.to, air = gain.to, pan = air.to; assert.deepEqual(p.way, ['sound', 'gain', 'filter', 'pan', 'gain', 'gain', 'speakers']); assert.equal(air.type, 'lowpass'); const [from, to] = pan.pan.ramps.map((r) => r.value); return { dull: air.frequency.value, loud: Math.max(...gain.gain.ramps.map((r) => r.value)), way: Math.abs(to - from), wide: Math.max(Math.abs(from), Math.abs(to)) }; });
  const near = heard.filter((h) => h.dull > 6000), far = heard.filter((h) => h.dull < 4500), mean = (list, k) => list.reduce((a, h) => a + h[k], 0) / list.length; assert.ok(near.length > 5 && far.length > near.length, `${near.length} near, ${far.length} far`);
  assert.ok(heard.every((h) => h.dull >= 3000 && h.dull <= 9000 && h.loud > 0.03 && h.loud < 0.2 && h.wide <= 0.7 && h.way > 0)); assert.ok(mean(near, 'loud') > mean(far, 'loud') * 1.2 && mean(near, 'way') > mean(far, 'way') * 1.2); assert.ok(mean(far, 'way') > 0.15, 'one hears them pass');
});

test('muting ends the call that sounds and all that were to come; pressing again brings them back', options, async (t) => {
  const sound = await listen(t, 'island'), call = await untilOneCalls(), heard = calls().length; await sound.toggle(); assert.equal(sound.isEnabled(), false);
  assert.ok(call.ends <= now + 1, `it would go on for ${(call.ends - now).toFixed(1)} s`); assert.equal(pending.length, 0, 'nothing pending'); await pass(300); assert.equal(calls().length, heard); assert.equal(sounding().length, 0);
  await sound.toggle(); await pass(7); assert.ok(calls().length > heard, 'and again'); assert.deepEqual(kinds(calls()), ['gull']);
});

test('no gull goes along to the meadow or the desert, and none ever calls there', options, async (t) => {
  const sound = await listen(t, 'island'), own = { temperate: ['crow', 'mallard'], desert: ['cactus_wren', 'roadrunner'] };
  for (const biome of ['temperate', 'desert']) {
    const call = await untilOneCalls(), left = now; sound.setBiome(biome); assert.ok(call.ends <= left + 1, 'the gull stops'); assert.equal(pending.length, 1, 'the next one is of the new place'); await breathe(); await pass(1200);
    const there = calls().filter((p) => p.begins > left); assert.ok(there.length > 40); assert.deepEqual(kinds(there), own[biome]); assert.equal(beds().filter((p) => p.ends > now).length, 1, 'one bed'); assert.match(beds().at(-1).buffer.name, new RegExp(biome));
    for (const p of there) { assert.deepEqual(p.way, ['sound', 'gain', 'pan', 'gain', 'gain', 'speakers'], 'a bird in a tree: no way through the air'); assert.equal(p.to.to.pan.ramps.length, 1, 'and it stays where it is'); assert.ok(p.to.gain.ramps[1].value <= 0.14); }
    sound.setBiome('island');
  }
});

for (const [how, leave, then] of [['leaves', (sound) => sound.setBiome('desert'), 1], ['mutes', (sound) => sound.toggle(), 0]]) test(`a gull that is still being fetched when one ${how} is not heard`, options, async (t) => {
  const sound = await listen(t, 'temperate'); let fetched; held = new Promise((done) => { fetched = done; }); sound.setBiome('island'); await pass(8); assert.deepEqual([calls().length, pending.length], [0, 0], 'its time has come, the recording has not');
  await leave(sound); held = null; fetched(); await breathe(); await breathe(); await pass(5); assert.equal(calls().length, 0, 'it comes too late'); assert.equal(pending.length, then); if (then) assert.deepEqual(beds().filter((p) => p.ends > now).map((p) => p.buffer.name), ['wind_desert']);
});
