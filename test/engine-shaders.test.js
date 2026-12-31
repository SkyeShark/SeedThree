import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { engineFiles } from '../src/core/engine-pack.js';
import { blendFrames, frameBasis, frameDirection } from '../src/core/impostor-layout.js';
import { TONE_KNOTS } from '../src/core/impostor.js';
import { toneAt } from '../src/core/impostor-material.js';

const withoutComments = (code) => code.replace(/\/\/[^\n]*/g, '');

// ---- a reader for the shared HLSL ----
//
// It makes JavaScript functions of the file's, those that read no texture. A vector is an array, a matrix an array of its
// rows, a struct an object. It knows as much of the language as these functions are written in.

const dot = (a, b) => a.reduce((sum, x, k) => sum + x * b[k], 0);
const vector = (...values) => values.flat();

/** A function of numbers as one of vectors, component by component. */
const each = (f) => (...values) => {
  const length = values.find(Array.isArray)?.length;
  return length ? Array.from({ length }, (_, k) => f(...values.map((v) => (Array.isArray(v) ? v[k] : v)))) : f(...values);
};

const INTRINSICS = {
  ...Object.fromEntries(['abs', 'floor', 'min', 'max'].map((name) => [name, each(Math[name])])),
  saturate: each((x) => Math.min(1, Math.max(0, x))),
  lerp: each((a, b, t) => a + (b - a) * t),
  dot, sqrt: Math.sqrt, pow: Math.pow, clamp: each((x, a, b) => Math.min(b, Math.max(a, x))),
  length: (a) => Math.hypot(...a),
  normalize: (a) => a.map((x) => x / Math.hypot(...a)),
  cross: ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x],
  mul: (matrix, v) => matrix.map((row) => dot(row, v)),
  float2: vector, float3: vector, float4: vector, float3x3: (...rows) => rows,
};
const OPERATORS = [ // the loosest first
  { '&&': (a, b) => a && b },
  { '<': (a, b) => a < b, '>': (a, b) => a > b, '>=': (a, b) => a >= b },
  { '+': (a, b) => a + b, '-': (a, b) => a - b },
  { '*': (a, b) => a * b, '/': (a, b) => a / b },
];

/** A component or some of them, or a field of a struct. */
function member(of, name) {
  if (!Array.isArray(of)) return of[name];
  const picked = [...name].map((c) => of['xyzw'.indexOf(c)]);
  return picked.length > 1 ? picked : picked[0];
}

function readHLSL(source) {
  const words = withoutComments(source).replace(/^\s*#[^\n]*/gm, '')
    .match(/[A-Za-z_]\w*|\d+\.?\d*(?:e[-+]?\d+)?u?|&&|[<>=]=|\S/g);
  const functions = {};
  let at = 0;
  const next = (expected) => {
    assert.ok(!expected || words[at] === expected, `${expected} expected before ${words.slice(at, at + 9).join(' ')}`);
    return words[at++];
  };
  const skip = (word) => words[at] === word && Boolean(next());

  // Each of these takes its piece of the text, and gives back what works it out for a set of variables.
  function value() {
    const word = next();
    let made;
    if (word === '-') {
      const of = value();
      return (v) => each((x) => -x)(of(v));
    } else if (word === '(') {
      made = expression();
      next(')');
    } else if (/^\d/.test(word)) {
      made = () => parseFloat(word);
    } else if (skip('(')) {
      const args = [];
      while (!skip(')')) { args.push(expression()); skip(','); }
      made = (v) => (INTRINSICS[word] ?? functions[word])(...args.map((a) => a(v)));
    } else {
      made = (v) => v[word];
    }
    while (words[at] === '.') {
      next();
      const of = made, name = next();
      made = (v) => member(of(v), name);
    }
    return made;
  }
  function operation(level) {
    if (level === OPERATORS.length) return value();
    let made = operation(level + 1);
    while (OPERATORS[level][words[at]]) {
      const f = each(OPERATORS[level][next()]), a = made, b = operation(level + 1);
      made = (v) => f(a(v), b(v));
    }
    return made;
  }
  function expression() {
    const condition = operation(0);
    if (!skip('?')) return condition;
    const a = expression();
    next(':');
    const b = expression();
    return (v) => (condition(v) ? a(v) : b(v));
  }
  function statement() {
    if (skip('return')) return assignment((v, result) => { v.returned = result; });
    if (/^(float|bool)/.test(words[at]) || words[at + 1] !== '.' && words[at + 1] !== '=') next(); // a declaration's type
    const steps = [];
    do {
      const name = next(), field = skip('.') && next();
      if (words[at] !== '=') steps.push((v) => { v[name] = {}; }); // a struct, still empty
      else { next(); steps.push(assignment((v, result) => { if (field) v[name][field] = result; else v[name] = result; }, false)); }
    } while (skip(','));
    next(';');
    return (v) => steps.forEach((step) => step(v));
  }
  function assignment(put, last = true) {
    const result = expression();
    if (last) next(';');
    return (v) => put(v, result(v));
  }

  while (at < words.length) {
    if (skip('struct')) {
      while (next() !== '}');
      next(';');
      continue;
    }
    next(); // its type
    const name = next(), parameters = [];
    next('(');
    while (!skip(')')) { next(); parameters.push(next()); skip(','); }
    const start = at + 1;
    let depth = 0;
    do depth += { '{': 1, '}': -1 }[next()] ?? 0; while (depth);
    let body; // (read when it is called for the first time: some hold more of the language than this reader knows)
    functions[name] = (...args) => {
      if (!body) {
        const back = at;
        at = start;
        body = [];
        while (words[at] !== '}') body.push(statement());
        at = back;
      }
      const variables = Object.fromEntries(parameters.map((p, k) => [p, args[k]]));
      for (const step of body) step(variables);
      return variables.returned;
    };
  }
  return functions;
}

const core = readHLSL(readFileSync(new URL('../engines/shared/seedthree_impostor.hlsl', import.meta.url), 'utf8'));
const near = (a, b, off = 1e-6) => a.length === b.length && a.every((x, k) => Math.abs(x - b[k]) < off);
/** Directions all over the hemisphere, the horizon and the zenith among them. */
const directions = (n) => Array.from({ length: n }, (_, k) => {
  const y = k / (n - 1), around = k * 2.399963, aside = Math.sqrt(1 - y * y);
  return [Math.cos(around) * aside, y, Math.sin(around) * aside];
});

test('the shared HLSL: every view and its axes, the three views around any direction and their weights', () => {
  for (const grid of [8, 12, 16]) {
    for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) {
      const { right, up, fwd } = frameBasis(frameDirection(i, j, grid)), view = core.SeedThreeView([i, j], grid);
      assert.ok(near(view[0], right) && near(view[1], up) && near(view[2], fwd), `view ${i}, ${j} of ${grid}`);
    }
    for (const d of [...directions(700), [0.6, -0.2, 0.77]]) {
      const v = core.SeedThreeViewsToward(d, grid), { frames, weights } = blendFrames(d, grid);
      assert.ok(near([...v.a, ...v.b, ...v.c], frames.flat()) && near(v.weight, weights), `${d}`);
      if (d[1] >= 0) assert.ok(near(core.SeedThreeDecode(core.SeedThreeEncode(d)), d));
    }
  }
});

test('the shared HLSL: with a point\'s own height, a ray finds it where the view has it in its picture', () => {
  const minus = (a, b) => a.map((x, k) => x - b[k]), along = (a, d, t) => a.map((x, k) => x + d[k] * t);
  directions(500).forEach((toward, n) => {
    const point = [Math.sin(n), Math.sin(n * 1.7), Math.sin(n * 2.3)].map((x) => x / 2), away = 3 + n % 20;
    // from a camera there, or with parallel rays
    const eye = n % 5 ? [...toward.map((x) => x * away), 1] : [...toward, 0];
    const ray = n % 5 ? minus(point, eye) : toward.map((x) => -x);
    const quad = along(point, ray, -dot(point, toward) / dot(ray, toward)); // where the ray passes the quad that faces the camera
    const views = core.SeedThreeViewsToward(toward, 16);
    for (const cell of [views.a, views.b, views.c]) {
      const view = core.SeedThreeView(cell, 16), [right, up, out] = view.map((axis) => dot(axis, point) / 2);
      const [x, y, slopeX, slopeY] = core.SeedThreeOnView(view, quad, minus(quad.map((q) => q * eye[3]), eye));
      assert.ok(near([x + slopeX * out, y + slopeY * out], [right + 0.5, up + 0.5]), `${toward} from ${away}`);
    }
    for (const corner of [[-1, -1], [1, 1]]) {
      const c = core.SeedThreeQuad(eye, corner);
      assert.ok(Math.abs(dot(c, toward)) < 1e-6 && Math.abs(Math.hypot(...c) - 1.02 * Math.SQRT2) < 1e-6);
    }
  });
});

test('the shared HLSL: a view is picked as often as the cube of its weight says, and most pixels keep theirs after a small step', () => {
  const n = 100, pixels = Array.from({ length: n }, (_, k) => (k + 0.5) / n);
  for (const d of directions(200)) {
    const v = core.SeedThreeViewsToward(d, 16), picked = [0, 0, 0];
    for (const random of pixels) picked[core.SeedThreePick(v, random)]++;
    const cubes = v.weight.map((w) => w ** 3), all = cubes[0] + cubes[1] + cubes[2];
    assert.ok(near(picked.map((count) => count / n), cubes.map((w) => w / all), 2 / n), `${d}: ${picked}`);
  }
  // once round the plant, across the borders of many cells
  let before;
  for (let step = 0; step <= 1000; step++) {
    const a = step * Math.PI / 500, v = core.SeedThreeViewsToward([Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8], 16);
    const shown = pixels.map((random) => `${[v.a, v.b, v.c][core.SeedThreePick(v, random)]}`);
    if (before) assert.ok(shown.filter((cell, k) => cell !== before[k]).length < 0.3 * n, `step ${step}`);
    before = shown;
  }
});

test('the shared HLSL: the tone is the app\'s curve', () => {
  const values = [1.5, 1.2, 1, 0.9, 0.8, 0.75];
  const pairs = [0, 2, 4].map((k) => [TONE_KNOTS[k], values[k], TONE_KNOTS[k + 1], values[k + 1]]);
  for (let c = -1; c <= 1; c += 0.05) assert.ok(Math.abs(core.SeedThreeTone(c, ...pairs) - toneAt(values, c)) < 1e-6);
});

// ---- Unity's files among themselves ----

const unity = Object.fromEntries((await engineFiles({ all: true })).filter(([path]) => path.startsWith('unity/'))); // (not in the pack: engine-pack.js)
const all = (text, pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))].sort();

test('Unity: every file that a shader includes is there, or the pipeline\'s own', () => {
  const universal = 'Packages/com.unity.render-pipelines.universal/ShaderLibrary/';
  const builtIn = ['HLSLSupport', 'UnityCG', 'UnityLightingCommon', 'UnityImageBasedLighting', 'AutoLight'].map((f) => `${f}.cginc`);
  for (const path of Object.keys(unity).filter((p) => /\.(hlsl|shader)$/.test(p))) {
    for (const file of all(withoutComments(unity[path]), /#include(?:_with_pragmas)?\s+"([^"]+)"/g)) {
      assert.ok(unity[`unity/Shaders/${file}`] || builtIn.includes(file) || file.startsWith(universal), `${path} includes ${file}`);
    }
  }
  for (const shader of ['Impostor', 'Leaves']) {
    // Unity puts an include block into every program of the file, whichever pipeline it is for
    const [shared, universalPasses, builtInPasses] = withoutComments(unity[`unity/Shaders/${shader}.shader`]).split('SubShader');
    assert.ok(shared.includes('HLSLINCLUDE') && !(universalPasses + builtInPasses).includes('HLSLINCLUDE'), shader);
    assert.ok(universalPasses.includes(universal) && !(shared + builtInPasses).includes(universal), shader);
  }
});

test('Unity: a material\'s properties are the shader\'s numbers and pictures, and the editor script sets them', () => {
  const script = unity['unity/Editor/PlantPrefab.cs'].replace('{i}{i + 1}', '01').replace('$"_Cuts{i}', '"_Cuts0');
  const set = all(script, /Set(?:Vector|Texture)\(\$?"(_\w+)"/g), known = [];
  for (const shader of ['Impostor', 'Leaves']) {
    const code = withoutComments(unity[`unity/Shaders/${shader}.shader`]), hlsl = withoutComments(unity[`unity/Shaders/${shader}Surface.hlsl`]);
    assert.ok(script.includes(`"SeedThree/${shader}"`) && code.includes(`Shader "SeedThree/${shader}"`));
    const properties = all(code, /(_\w+)\("/g);
    // (all numbers of a material in this one buffer, and nothing else in it: the SRP Batcher asks for that)
    const numbers = all(/CBUFFER_START\(UnityPerMaterial\)([\s\S]*?)CBUFFER_END/.exec(hlsl)[1], /(_\w+)[,;]/g);
    const pictures = all(/^Texture2D (.*)/m.exec(hlsl)[1], /(_\w+)[,;]/g);
    assert.deepEqual(properties, [...numbers, ...pictures].sort(), shader);
    known.push(...properties.filter((name) => !/^_(Tone[24]|Cuts[12])/.test(name))); // (set in a loop, with the first of them)
  }
  assert.deepEqual(set, [...new Set(known)].sort());
});

test('what a crown of leaves of every lean mirrors is spread evenly: a little from the front, more against the sun, nothing on the dark side', () => {
  const { SeedThreeMany } = readHLSL(readFileSync(new URL('../engines/shared/seedthree_impostor.hlsl', import.meta.url), 'utf8')), sun = [0.6, 0.8, 0];
  const all = 1 / (4 * Math.PI), up = [0, 1, 0];
  for (const [viewer, normal, share] of [[sun, up, 0.04], [[-0.6, -0.8, 0], up, 1], [[0.8, -0.6, 0], up, 0.04 + 0.96 * (1 - Math.SQRT1_2) ** 5], [sun, [-0.6, -0.8, 0], 0], [sun, [0.8, -0.6, 0], 0.02]]) {
    assert.ok(Math.abs(SeedThreeMany(viewer, sun, normal) - share * all) < 1e-6, `${viewer}, ${normal}: ${SeedThreeMany(viewer, sun, normal) / all}`);
  }
});
