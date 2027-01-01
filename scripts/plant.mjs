#!/usr/bin/env node
/*
A plant from the command line: chosen, grown, measured, looked at and saved by the app's own code. No browser, no server; for coding agents above all.

  node scripts/plant.mjs list                              every species: key, name, kind
  node scripts/plant.mjs describe [species] [folder]       what it is and which dials it has (folders: shape, advanced, global, material, lod, textures, impostor)
  node scripts/plant.mjs stats <species>                   height, width, triangles of every level
  node scripts/plant.mjs look <species>                    PICTURES of it by the real renderer: --view whole,near,against,bare,foot,above  --level near|middle|far|picture
  node scripts/plant.mjs levels <species>                  each level beside the next at the distance where they change: light, cover, colour (1.00: no step to be seen)
  node scripts/plant.mjs export <species> --as engine      glb (one file), engine (three.js, Unreal, Godot), web (a folder that runs on any host)

  --seed 7        another individual                       --set height=22    a dial by its key (as often as needed; one level of an advanced one: downAngle.1=50)
  --preset f.json what the app's Save button wrote         --out path         a folder (default: out/<species>); for look also a .png
  --size 900x900  pixels of a picture                      --sun 95,38        its azimuth and height in degrees
  --at x,y,z --look x,y,z   a camera of your own (m)       --phone            the levels a phone gets (some 20,000 triangles)
  --json          one JSON object instead of words         --soft             without a graphics card (slower: 5 to 60 s a picture)

list, describe and stats need Node alone. look, levels and export draw, with WebGPU, in Deno 2.2 or newer (https://deno.com, one file): `npm install` first.
Without a graphics card, --soft takes the software device that Chrome or Edge brings along, or Mesa's (Linux: package mesa-vulkan-drivers).
*/
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url)), args = process.argv.slice(2), command = args.shift();
const fail = (text) => { console.error(text); process.exit(1); };
const o = { controls: {}, words: [] };
for (let i = 0; i < args.length; i++) {
  const a = args[i]; if (!a.startsWith('--')) { o.words.push(a); continue; }
  const k = a.slice(2); if (k === 'json' || k === 'soft' || k === 'phone') { o[k] = true; continue; }
  const v = args[++i]; if (v === undefined) fail(`--${k} wants a value`);
  if (k === 'set') { const [key, ...rest] = v.split('='), text = rest.join('='), value = text === 'true' ? true : text === 'false' ? false : text !== '' && Number.isFinite(Number(text)) ? Number(text) : text, [dial, level] = key.replace(/^paramOverrides\./, '').split('.'); if (level === undefined) o.controls[key] = value; else ((o.controls.paramOverrides ??= {})[dial] ??= {})[level] = value; } else if (['seed', 'view', 'level', 'as', 'out', 'size', 'sun', 'at', 'look', 'preset', 'name'].includes(k)) o[k] = v; else fail(`--${k} is not known; see: node scripts/plant.mjs help`);
}
if (!command || command === 'help' || !['list', 'describe', 'stats', 'look', 'levels', 'export'].includes(command)) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].split('/*\n')[1]); process.exit(command && command !== 'help' ? 1 : 0); }

const API = await import('../src/api/seedthree.js');
if (o.preset) { const p = API.fromPreset(JSON.parse(readFileSync(o.preset, 'utf8'))); o.words[0] ??= p.species; o.seed ??= p.seed; o.controls = { ...p.controls, ...o.controls, ...(p.controls.paramOverrides && { paramOverrides: { ...p.controls.paramOverrides, ...o.controls.paramOverrides } }) }; }
const [species, folder] = o.words, seed = Number(o.seed ?? 1), known = API.SPECIES;
if (command !== 'list' && !(command === 'describe' && !species) && !known[species]) { const like = Object.keys(known).filter((k) => species && (k.toLowerCase().includes(species.toLowerCase()) || known[k].name.toLowerCase().includes(species.toLowerCase()))); fail(species ? `no species "${species}"${like.length ? `; did you mean ${like.join(', ')}?` : '; see: node scripts/plant.mjs list'}` : 'which species? see: node scripts/plant.mjs list'); }
if (species) { const dials = new Set(Object.keys(API.defaultControls(species))), wrong = Object.keys(o.controls).filter((k) => k !== 'paramOverrides' && !dials.has(k)); if (wrong.length) fail(`${species} has no dial "${wrong.join('", "')}"; it has: ${[...dials].join(', ')}`);
  const words = [...(known[species].controls ?? []), ...(known[species].advancedControls ?? [])].filter((d) => d.max !== undefined && d.key in o.controls && typeof o.controls[d.key] !== 'number'); if (words.length) fail(words.map((d) => `${d.key} of ${species} is a number from ${d.min} to ${d.max}, not "${o.controls[d.key]}"`).join('; '));
  const perLevel = (await import('../src/ui/controls.js')).ADVANCED_LEVEL_PARAMS.map((p) => p.key), odd = Object.entries(o.controls.paramOverrides ?? {}).flatMap(([k, v]) => Object.keys(v).filter((n) => !perLevel.includes(k) || !/^[0-3]$/.test(n)).map((n) => `${k}.${n}`));
  if (odd.length) fail(`no dial "${odd.join('", "')}"; one level of an advanced dial is ${perLevel.join(', ')} with .0 (the trunk) to .3`);
  for (const d of [...(known[species].controls ?? []), ...(known[species].advancedControls ?? [])]) if (d.dropdown && d.key in o.controls) { // (a dial with a list takes what stands in it)
    const list = Array.isArray(d.dropdown) ? d.dropdown.map((v) => [v, v]) : Object.entries(d.dropdown); if (!list.some(([, v]) => String(v) === String(o.controls[d.key]))) fail(`${d.key} of ${species} is one of: ${list.map(([name, v]) => (String(name) === String(v) ? v : `${v} (${name})`)).join(', ')}`);
  }
}

if (command === 'list') {
  const list = API.listSpecies(); if (o.json) console.log(JSON.stringify(list, null, 1)); else for (const s of list) console.log(`${s.key.padEnd(20)} ${s.name}${s.latin ? ` (${s.latin})` : ''}`);
} else if (command === 'describe') console.log((species ? API.describe(species, folder ?? null) : API.describe()).replace(/describe\('([^']+)'(?:, '([^']+)')?\)/g, (_, a, b) => `describe ${a}${b ? ` ${b}` : ''}`));
else if (command === 'stats') {
  const { stats } = API.generate({ species, seed, controls: o.controls, lod: { mobileTarget: !!o.phone } }); if (o.json) console.log(JSON.stringify(stats, null, 1)); else { const m = stats.summary; console.log(`${known[species].name}, seed ${seed}: ${m.heightMeters} m high, ${m.widthMeters} m wide`); for (const l of stats.perLod.filter((l) => !l.hiddenInApp)) console.log(`  ${l.name.padEnd(6)} ${String(Math.round(l.triangles)).padStart(8)} triangles, ${l.meshes} meshes`); }
} else {
  // ---- what draws runs in Deno ----
  const deno = process.env.DENO ?? 'deno'; if (spawnSync(deno, ['--version']).status !== 0) fail('look, levels and export need Deno 2.2 or newer: https://deno.com (or say where it is: DENO=/path/to/deno)');
  if (!existsSync(new URL('../node_modules/three', import.meta.url))) fail('run `npm install` in the repository first');
  const env = { ...process.env, DENO_NO_PACKAGE_JSON: '1' }; if (o.soft) Object.assign(env, softwareDevice());
  const child = spawn(deno, ['run', '-A', '--no-lock', '--quiet', '--unstable-webgpu', '--unstable-detect-cjs', '--node-modules-dir=none', `--import-map=${HERE}plant/import-map.json`, `${HERE}plant/studio.mjs`, JSON.stringify({ command, species, ...o, seed })], { env, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
  child.on('exit', (code) => process.exit(code ?? 1));
}

/** The environment that shows Vulkan a software device alone: Chrome's or Edge's SwiftShader on Windows and macOS, Mesa's lavapipe on Linux. */
function softwareDevice() {
  const found = [];
  if (process.platform === 'linux') { for (const d of ['/usr/share/vulkan/icd.d', '/etc/vulkan/icd.d']) if (existsSync(d)) found.push(...readdirSync(d).filter((f) => /^lvp_icd/.test(f)).map((f) => `${d}/${f}`)); }
  const homes = process.platform === 'win32' ? [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((p) => [`${p}/Google/Chrome/Application`, `${p}/Microsoft/Edge/Application`]) : ['/opt/google/chrome', '/usr/lib/chromium', '/usr/lib/chromium-browser'];
  for (const h of homes) if (existsSync(h)) for (const d of ['', ...readdirSync(h).filter((f) => /^\d+[\d.]+$/.test(f)).sort((a, b) => parseInt(b, 10) - parseInt(a, 10))]) { const f = `${h}/${d ? `${d}/` : ''}vk_swiftshader_icd.json`; if (existsSync(f)) found.push(f); }
  if (!found.length) fail('--soft: no software device found. Install Chrome (it brings SwiftShader), or on Linux the package mesa-vulkan-drivers.');
  const file = process.platform === 'win32' ? found[0].replaceAll('/', '\\') : found[0]; // (its loader knows no other slash)
  return { VK_DRIVER_FILES: file, VK_ICD_FILENAMES: file, VK_LOADER_LAYERS_DISABLE: '~all~', DENO_WEBGPU_BACKEND: 'vulkan', PLANT_SOFT: '1' };
}
