// The interface wears the colours of the place: green in the meadow, amber in the desert, blue on the island. What holds on the island is read here out of the style sheets and the panel's shader,
// as a browser settles them: every colour is a blue or none at all, texts and marks stand out from their ground, and the three places are easy to tell apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as fx from '../src/ui/panel-fx.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), between = (text, from, to) => text.split(from)[1].split(to)[0];
// in the order in which the page applies them: the panel library's own, the page's, the theme, the sound button's
const SHEETS = [readFileSync(createRequire(import.meta.url).resolve('lil-gui').replace(/[^\\/]+$/, 'lil-gui.css'), 'utf8'), between(read('index.html'), '<style>', '</style>'), read('src/ui/theme.css'), between(read('src/audio/ambience.js'), 'style.textContent = `', '`;')];
const SHADER = between(read('src/ui/panel-fx.js'), 'const FS = `', '`;');

/** [selector, property, value] of every declaration; the rules inside @media and @keyframes too. */
const declarations = (css) => [...css.replace(/\/\*[^]*?\*\//g, '').replace(/@font-face\s*\{[^}]*\}/g, '').replace(/@(?:media|keyframes)[^{]*\{((?:[^{}]|\{[^{}]*\})*)\}/g, '$1').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .flatMap(([, who, what]) => who.split(',').flatMap((selector) => what.split(';').filter((d) => d.includes(':')).map((d) => [selector, d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1)].map((s) => s.trim().replace(/\s+/g, ' ')))));

/** What holds in a place, as 'selector | property' → value: the place's own rules (body.biome-<place> …) over the common ones, variables filled in. */
function settled(place) {
  const own = `body.biome-${place}`, common = new Map(), mine = new Map();
  for (const [selector, property, value] of SHEETS.flatMap(declarations)) {
    const here = selector === own || selector.startsWith(`${own} `); if (!here && selector.startsWith('body.biome-')) continue;
    (here ? mine : common).set(`${selector === own ? ':root' : here ? selector.slice(own.length + 1) : selector} | ${property.replace(/^background-(color|image)$/, 'background').replace(/^border$/, 'border-color')}`, value);
  }
  const held = new Map([...common, ...mine]), fill = (value) => value.replace(/var\((--[\w-]+)(?:, ([^()]*))?\)/g, (_, name, other) => { const v = held.get(`.lil-gui | ${name}`) ?? held.get(`:root | ${name}`) ?? other; assert.notEqual(v, undefined, `${name} has no value`); return fill(v); });
  return new Map([...held].map(([key, value]) => [key, fill(value)]));
}

/** The colours in a value, [r, g, b, opacity] from 0 to 1. They are written as hex or rgb; one written in another way would go by unseen, so it is refused. */
function colours(value) {
  assert.doesNotMatch(value, /\b(hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(|\b(green|lime|olive|teal|aqua|cyan|turquoise|yellow|gold|orange|brown|tan|red|pink|purple|blue|navy)\b/i);
  return [...value.matchAll(/#([\da-f]{3,8})\b|rgba?\(([^)]*)\)/gi)].map(([, hex, list]) => {
    if (list) { const [r, g, b, a = 1] = list.split(/[\s,/]+/).filter(Boolean).map(Number); return [r / 255, g / 255, b / 255, a]; }
    const pairs = hex.length < 5 ? [...hex].map((c) => c + c) : hex.match(/../g), [r, g, b, a = 1] = pairs.map((c) => parseInt(c, 16) / 255); return [r, g, b, a];
  });
}
/** The hue in degrees; null for grey, white and black, whose parts lie no more than three hundredths apart (the meadow's white has a breath of green: four). */
function hue([r, g, b]) {
  const top = Math.max(r, g, b), span = top - Math.min(r, g, b); if (span <= top * 0.03) return null;
  return ((top === r ? (g - b) / span : top === g ? (b - r) / span + 2 : (r - g) / span + 4) * 60 + 360) % 360;
}
const isBlue = (c) => hue(c) === null || (hue(c) >= 195 && hue(c) <= 230);

test('nothing of the meadow\'s green and the desert\'s amber is left on the island: every colour is a blue, or none', () => {
  const held = settled('island'), wrong = [];
  for (const [key, value] of held) if (!key.startsWith('#err |')) for (const c of colours(value)) if (!isBlue(c)) wrong.push(`${key}: ${value}`); // (#err: a failure is told in red, wherever it happens)
  assert.deepEqual([...new Set(wrong)], []);
  // the pictures in the buttons' labels have colours of their own, a yellow folder among them
  if (/\p{Emoji_Presentation}/u.test(read('src/ui/controls.js'))) assert.equal(held.get('.lil-gui .lil-function .lil-name | font-variant-emoji'), 'text');
});

test('the veins behind the panel: blue on the island, and no colour but those of the place', () => {
  assert.deepEqual(SHADER.match(/vec3\(\s*\d*\.\d+[^)]*\)/g) ?? [], [], 'colours written into the shader hold everywhere');
  for (const [place, tones] of Object.entries(fx.VEINS)) for (const name of Object.keys(tones)) assert.match(SHADER, new RegExp(`uniform vec3 [^;]*\\b${name}\\b`), place);
  for (const [name, c] of Object.entries(fx.VEINS.island)) assert.ok(isBlue(c), `${name}: hue ${hue(c)}`);
});

test('on the island every text and every mark stands out from its ground', () => {
  const held = settled('island'), of = (selector, property) => { const c = colours(held.get(`${selector} | ${property}`) ?? ''); assert.ok(c.length, `${selector} | ${property}`); return c; };
  const over = (under, [r, g, b, a = 1]) => [r, g, b].map((c, i) => c * a + under[i] * (1 - a)), linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), light = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((p, q) => p - q); return (high + 0.05) / (low + 0.05); };

  // the brightest the shader can paint: every noise at its height, a vein in a pool with the light at its full
  assert.ok(SHADER.includes('mix(uSap, uLight, flow * flow * 0.65)') && SHADER.includes('wood + pool * uSap * 0.30 + vein * gate * sap * (0.32 + 0.62 * flow)') && SHADER.includes('0.012 * fbm'));
  const { uDark, uPale, uTinge, uSap, uLight } = fx.VEINS.island, veins = uSap.map((sap, i) => Math.min(1, Math.max(uDark[i], uPale[i]) + uTinge[i] + sap * 0.30 + (sap * 0.35 + uLight[i] * 0.65) * 0.94 + 0.012));
  // the scrim lies over them in full from above the first label (62 px down) to below the last (21 px from the end), however tall the panel is
  const [, from, upTo] = /\) (\d+)px, .*calc\(100% - (\d+)px\)/.exec(held.get(':root | --st-scrim')) ?? []; assert.ok(from <= 62 && upTo <= 21, held.get(':root | --st-scrim'));
  const [, first, last] = of(':root', '--st-scrim'), panel = over(veins, first[3] < last[3] ? first : last), folder = over(panel, of('.lil-gui:not(.lil-root)', 'background')[0]);
  const [text, label, value, mark] = [of(':root', '--st-text')[0], of('.lil-gui .lil-controller .lil-name', 'color')[0], of('.lil-gui', '--number-color')[0], of('.lil-gui .lil-fill', 'background').at(-1)], veil = (ground, name) => over(ground, of('.lil-gui', name)[0]);
  const field = over(folder, of('.lil-gui input', 'background')[0]), track = over(folder, of('.lil-gui .lil-slider', 'background')[0]), quiet = Number(held.get('.lil-gui.lil-closed > .lil-title | opacity'));
  // the loading screen's message lies in the lower half of its card, where the scrim is at least half way to its full; the sound button lets the scene through, white surf at the most
  const [thin, full] = of('#loading .card::after', 'background'), card = over(veins, thin.map((c, i) => (c + full[i]) / 2)), button = (state) => over([1, 1, 1], of(`#ambience-toggle${state}`, 'background')[0]);

  const seen = {
    'a label': [label, panel, 4.5], 'a label in a folder': [label, folder, 4.5], 'a label under the pointer': [label, over(folder, of('.lil-gui .lil-controller:hover', 'background')[0]), 4.5],
    'a folder\'s title': [of('.lil-gui:not(.lil-root) > .lil-title', 'color')[0], folder, 4.5], 'the title of a closed folder': [over(folder, [...of('.lil-gui:not(.lil-root) > .lil-title', 'color')[0].slice(0, 3), quiet]), folder, 4.5],
    'a number': [value, field, 4.5], 'a number while it is typed': [value, veil(folder, '--focus-color'), 4.5], 'a choice': [text, veil(folder, '--widget-color'), 4.5], 'a choice in focus': [text, veil(folder, '--focus-color'), 4.5],
    'a button': [text, veil(folder, '--widget-color'), 4.5], 'a button under the pointer': [text, veil(over(folder, of('.lil-gui .lil-function:hover', 'background')[0]), '--hover-color'), 4.5],
    'the end of a slider': [mark, track, 3], 'its knob': [value, track, 3], 'a tick': [text, field, 3],
    'the HUD': [of('#hud', 'color')[0], of('#hud', 'background')[0], 4.5], 'the baking message': [of('#bake-progress .bake-label', 'color')[0], of('#bake-progress', 'background')[0], 4.5],
    'the loading message': [of('#loading .msg', 'color')[0], card, 4.5], 'the loading bar': [of('#loading .bar-fill', 'background').at(-1), over(card, of('#loading .bar', 'background')[0]), 3],
    'the sound button, off': [of('#ambience-toggle', 'color')[0], button(''), 3], 'the sound button, on': [of('#ambience-toggle.on', 'color')[0], button(''), 3], 'the sound button under the pointer': [of('#ambience-toggle:hover', 'color')[0], button(':hover'), 3],
  };
  assert.deepEqual(Object.entries(seen).map(([what, [c, ground, least]]) => [what, contrast(c, ground), least]).filter(([, is, least]) => !(is >= least)), []);
});

test('the three places are easy to tell apart', () => {
  const places = ['temperate', 'desert', 'island'], held = places.map(settled), apart = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const hues = { accent: held.map((h) => hue(colours(h.get(':root | --st-green'))[0])), numbers: held.map((h) => hue(colours(h.get('.lil-gui | --number-color'))[0])), veins: places.map((p) => hue(fx.VEINS[p].uSap)), 'loading bar': held.map((h) => hue(colours(h.get('#loading .bar-fill | background'))[0])) };
  for (const [what, [meadow, desert, island]] of Object.entries(hues)) {
    assert.ok(meadow > 90 && meadow < 150 && desert > 25 && desert < 50 && island >= 195 && island <= 230, `${what}: ${[meadow, desert, island]}`);
    assert.ok(Math.min(apart(meadow, desert), apart(desert, island), apart(meadow, island)) > 60, `${what}: ${[meadow, desert, island]}`);
  }
});
