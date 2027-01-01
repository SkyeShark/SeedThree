// The app's own panel (src/ui/controls.js), built for every species on a page that is not there: every dial a species has stands in it, and moves the plant's controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../src/species/index.js';
import { levelDials } from '../src/core/level-dials.js';

class Element {
  constructor() { this.children = []; this.style = { setProperty() {}, removeProperty() {} }; this.dataset = {}; this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false }; this.options = this.children; }
  append(...c) { this.children.push(...c); } prepend(...c) { this.children.unshift(...c); } appendChild(c) { this.children.push(c); return c; } insertBefore(c) { this.children.push(c); return c; } removeChild(c) { this.children = this.children.filter((q) => q !== c); return c; }
  replaceChildren(...c) { this.children = c; } remove() {} replaceWith() {} setAttribute() {} removeAttribute() {} toggleAttribute() {} getAttribute() { return null; } addEventListener() {} removeEventListener() {} dispatchEvent() {} focus() {} blur() {} contains() { return false; } closest() { return null; }
  querySelector() { return null; } querySelectorAll() { return []; } getContext() { return null; } getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
}
const page = { createElement: () => new Element(), createElementNS: () => new Element(), createTextNode: () => new Element(), body: new Element(), head: new Element(), documentElement: new Element(), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, removeEventListener() {} };

test('every dial of every species stands in the panel, and those for its levels where they do something', async () => {
  const kept = { document: globalThis.document, window: globalThis.window }; Object.assign(globalThis, { document: page, window: Object.assign(new Element(), { document: page, innerHeight: 800, innerWidth: 1200, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }) }) });
  globalThis.requestAnimationFrame ??= () => 0; globalThis.ResizeObserver ??= class { observe() {} disconnect() {} }; globalThis.IntersectionObserver ??= class { observe() {} disconnect() {} };
  try {
    const { buildGUI, controlsFromSpecies } = await import('../src/ui/controls.js'), first = 'whiteOak', state = { speciesKey: first, controls: controlsFromSpecies(SPECIES[first]) }; let changes = 0;
    const optState = { preview: 'auto', mobileTarget: false, meshQuality: 0.6, phoneNear: 20000, lod1Dist: 20, lod2Dist: 40, billboardDist: 100, lod1Pct: 50, lod1Density: 1, lod1Prune: 0, lod2Pct: 15, lod2Density: 1, lod2Prune: 0, cardRes: 512, cardVariants: 3, impostorGrid: 12, impostorFrame: 128 };
    const { gui } = buildGUI({ speciesMap: SPECIES, state, optState, onOpt() {}, onChange(other) { changes++; if (other) state.controls = controlsFromSpecies(SPECIES[state.speciesKey]); }, onRandomize() {}, onExport() {}, onExportPack() {}, onExportWeb() {}, onExportPNG() {}, onMaterialTweak() {} });
    const folder = (start) => gui.folders.find((f) => f._title.startsWith(start)), pick = gui.controllers.find((c) => c.property === 'species'), names = (f) => f.controllers.map((c) => c._name), seen = (f, name) => { const c = f.controllers.find((q) => q._name.includes(name)); assert.ok(c, name); return !c._hidden; };
    for (const [key, s] of Object.entries(SPECIES)) {
      pick.setValue(key); const shape = folder('Shape'), more = folder('Advanced'), levels = folder('Optimization'), dials = levelDials(s);
      assert.deepEqual((s.controls ?? []).map((d) => d.name).filter((n) => !names(shape).includes(n)), [], `${key}: not in the panel`); assert.deepEqual((s.advancedControls ?? []).map((d) => d.name).filter((n) => !names(more).includes(n)), [], `${key}: not in the panel (advanced)`);
      for (const [name, shown] of [['LOD1 budget', dials.budgets], ['LOD2 budget', dials.budgets], ['LOD1 branch prune', dials.prune1], ['LOD2 branch prune', dials.prune2], ['trunk quality', dials.quality], ['Card bake res', dials.cards], ['Card variants', dials.variants]]) assert.equal(seen(levels, name), shown, `${key}: ${name}`);
      for (const n of [1, 2]) assert.equal(!levels.controllers.find((c) => new RegExp(`^LOD${n} .*density`).test(c._name))._hidden, dials.density, `${key}: LOD${n} density`);
      // a dial that does something only while another one stands somewhere is seen then, and only then
      const all = [...(s.controls ?? []), ...(s.advancedControls ?? [])], some = all.filter((q) => q.only), on = (q) => [...shape.controllers, ...more.controllers].find((c) => c.property === q.key); let met = new Set();
      for (const other of all.filter((q) => q.dropdown && some.some((e) => q.key in e.only))) for (const v of Object.values(other.dropdown)) {
        on(other).setValue(v); for (const q of some) { const fits = Object.entries(q.only).every(([k, values]) => values.map(String).includes(String(state.controls[k]))); assert.equal(!on(q)._hidden, fits, `${key}: ${q.name}, where ${other.name} is ${v}`); if (fits) met.add(q); }
      }
      assert.deepEqual(some.filter((q) => !met.has(q)).map((q) => q.name), [], `${key}: dials that are never seen`);
      const d = s.controls.find((q) => !q.dropdown && !q.only), c = shape.controllers.find((q) => q._name === d.name), before = changes, to = state.controls[d.key] === d.max ? d.min : d.max; c.setValue(to); assert.ok(changes > before); assert.equal(state.controls[d.key], to, `${key}: ${d.name}`);
    }
  } finally { for (const [k, v] of Object.entries(kept)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
});
