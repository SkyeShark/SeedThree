import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { phoneRooms } from '../src/core/lod-distances.js';

const CLI = fileURLToPath(new URL('../scripts/plant.mjs', import.meta.url));
const run = (...args) => { const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' }); return { status, out: stdout, err: stderr }; };

test('the command line: chooses, describes and measures plants in plain Node', () => {
  const list = run('list', '--json'); assert.equal(list.status, 0); assert.ok(JSON.parse(list.out).some((s) => s.key === 'whiteOak'));
  const shape = run('describe', 'whiteOak', 'shape'); assert.equal(shape.status, 0); assert.match(shape.out, /height/);
  const desk = JSON.parse(run('stats', 'whiteOak', '--seed', '3', '--set', 'height=14', '--json').out), phone = JSON.parse(run('stats', 'whiteOak', '--seed', '3', '--set', 'height=14', '--phone', '--json').out);
  const tall = JSON.parse(run('stats', 'whiteOak', '--seed', '3', '--set', 'height=20', '--json').out); assert.ok(tall.summary.heightMeters > desk.summary.heightMeters * 1.2);
  const level = JSON.parse(run('stats', 'whiteOak', '--seed', '3', '--set', 'height=14', '--set', 'downAngle.1=20', '--json').out); assert.notEqual(level.summary.widthMeters, desk.summary.widthMeters);
  assert.equal(desk.perLod.length, 3);
  assert.deepEqual(phone.perLod.map((l) => l.name), desk.perLod.map((l) => l.name)); assert.ok(phone.perLod.every((l, i) => !l.hiddenInApp && l.triangles <= desk.perLod[i].triangles && l.triangles <= phoneRooms()[i] * 1.2));
  const said = run('stats', 'whiteOak', '--seed', '3', '--phone').out; assert.match(said, /LOD0[\s\S]*LOD1[\s\S]*LOD2/); assert.doesNotMatch(said, /FULL/);
});

test('it says what is wrong, and what there is instead', () => {
  const species = run('stats', 'fern'); assert.equal(species.status, 1); assert.match(species.err, /christmasFern/);
  const dial = run('stats', 'whiteOak', '--set', 'tallness=3'); assert.equal(dial.status, 1); assert.match(dial.err, /no dial "tallness".*height/s);
  const word = run('stats', 'japaneseHoneysuckle', '--set', 'season=winter'); assert.equal(word.status, 1); assert.match(word.err, /season of japaneseHoneysuckle is one of: .*2 \(Winter/);
  const text = run('stats', 'apple', '--set', 'age=20%'); assert.equal(text.status, 1); assert.match(text.err, /age of apple is a number from 0 to 1, not "20%"/);
  const level = run('stats', 'whiteOak', '--set', 'lod.phoneNear=10000'); assert.equal(level.status, 1); assert.match(level.err, /no dial "lod\.phoneNear".*downAngle/s);
  const option = run('stats', 'whiteOak', '--sead', '3'); assert.equal(option.status, 1); assert.match(option.err, /--sead/);
  assert.equal(run('grow').status, 1); assert.equal(run('help').status, 0);
});

test('the guide for agents names only what there is', () => {
  const root = new URL('../', import.meta.url), guide = readFileSync(new URL('AGENTS.md', root), 'utf8'), help = run('help').out;
  for (const [, command] of guide.matchAll(/scripts\/plant\.mjs (\w+)/g)) if (command !== 'help') assert.ok(help.includes(`plant.mjs ${command}`), command);
  for (const [, option] of guide.matchAll(/(--[a-z]+)/g)) if (option !== '--test') assert.ok(help.includes(option), option);
  for (const [, path] of guide.matchAll(/`((?:src|scripts|docs|test)\/[\w./-]+)`/g)) assert.ok(existsSync(new URL(path, root)), path);
});
