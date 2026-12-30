// Maps friendly UI controls onto Weber-Penn species params, and builds the
// lil-gui panel. Kept separate from main.js so the parameter vocabulary lives in
// one place as we add species and controls.

import GUI from 'lil-gui';
import { mountPanelFX } from './panel-fx.js';
import { filled } from '../core/fullness.js';

// Resolved by the build, so a page served from a sub-path (GitHub Pages) finds them too.
const LOGO = new URL('../../assets/ui/logo.png', import.meta.url).href;
const WORDMARK = new URL('../../assets/ui/wordmark.png', import.meta.url).href;

// Crown-shape dropdown values (Weber-Penn Shape enum) — exported so species
// control schemas can reference it.
export const CROWN_SHAPES = {
  Conical: 0, Spherical: 1, Hemispherical: 2, Cylindrical: 3,
  'Tapered cyl.': 4, Flame: 5, 'Inverse conical': 6, 'Tend flame': 7, 'Own outline': 8,
};

// Each species declares its OWN control schema (species.controls: an array of
// { key, name, min, max, step | dropdown, get(species), set(shaped, v) }) so a
// broadleaf's "branch density" and a Joshua tree's "fork generations" are
// different sliders mapped to that species' own params — no shared oak
// vocabulary clobbering another species' branching.

// ez-tree-parity ADVANCED per-level Weber-Penn dials: one slider per level for
// each of these params, mapped straight onto species.params arrays. Only shown
// for the broadleaf/conifer path (rosette/dichotomous species have their own
// vocabulary + generator). `trunk` = whether index 0 (the trunk) gets a dial.
export const ADVANCED_LEVEL_PARAMS = [
  { key: 'downAngle',      name: 'Down angle',  min: 0,    max: 135, step: 1,    trunk: false, dflt: 0 },
  { key: 'branches',       name: 'Children',    min: 0,    max: 60,  step: 1,    trunk: false, dflt: 0 },
  { key: 'curveV',         name: 'Gnarliness',  min: 0,    max: 120, step: 1,    trunk: true,  dflt: 40 },
  { key: 'curve',          name: 'Curve',       min: -90,  max: 90,  step: 1,    trunk: true,  dflt: 0 },
  { key: 'length',         name: 'Length ×', min: 0.02, max: 1.5, step: 0.01, trunk: false, dflt: 0.4 },
  { key: 'taper',          name: 'Taper',       min: 0,    max: 1,   step: 0.01, trunk: true,  dflt: 1 },
  { key: 'twist',          name: 'Twist',       min: -0.5, max: 0.5, step: 0.01, trunk: true,  dflt: 0 },
  { key: 'curveRes',       name: 'Sections',    min: 2,    max: 20,  step: 1,    trunk: true,  dflt: 8 },
  { key: 'radialSegments', name: 'Segments',    min: 3,    max: 16,  step: 1,    trunk: true,  dflt: 6 },
];

// Default friendly-control values, read from the active species' schema.
export function controlsFromSpecies(species) {
  const c = {
    seed: 1, showLeaves: true, tileWorldSize: species.tileWorldSize ?? 1.5,
    // ez-tree parity: raw per-level param overrides ({ paramKey: { level: value } })
    // + a general growth-force tropism (strength 0 = off, tree unchanged).
    paramOverrides: {},
    forceDirX: species.params?.forceDir?.x ?? 0,
    forceDirY: species.params?.forceDir?.y ?? 1,
    forceDirZ: species.params?.forceDir?.z ?? 0,
    forceStrength: species.params?.forceStrength ?? 0,
    // ez-tree parity leaf/bark editing. Geometry ones (angle/start/sizeVar/quads)
    // reshape on rebuild; material ones (tint/alphaTest/flat) update the cached
    // material live. Defaults read from the species so a switch re-seeds them.
    leafColorize: 0xffffff,   // colorize target (interpolated toward, not multiplied)
    leafTintAmount: 0,        // 0 = raw texture, 1 = fully recolored
    leafAngle: species.foliage?.downAngle ?? 52,
    leafStart: species.foliage?.startFrac ?? 0.1,
    leafSizeVar: species.foliage?.sizeVar ?? 0.3,
    leafAlpha: species.foliage?.alphaTest ?? 0.4,
    leafQuads: species.foliage?.quads ?? 2,
    barkTint: species.barkTint ?? 0xffffff, // species may cool/darken its wood
    barkFlat: false,
    // Desert species color editing. Fronds (Joshua/yuccas) have 3 age-stage tints
    // + a dryness bias; cactus spines (saguaro) tint like bark. All default to no
    // change and apply live via the cached material (no rebuild).
    frondGreenTint: 0xffffff,
    frondDryTint: 0xffffff,
    frondDryestTint: 0xffffff,
    frondDryness: 0,
    spineTint: 0xffffff,
    barkDamage: species.barkDamage ?? 0.35, // saguaro: clean↔scarred blend coverage
  };
  for (const d of species.controls ?? []) c[d.key] = d.get(species);
  for (const d of species.advancedControls ?? []) c[d.key] = d.get(species); // L-system Advanced dials
  return c;
}

// Produce a species-like object with params/foliage overridden by the controls.
export function applySpeciesControls(species, c) {
  const s = {
    ...species,
    params: structuredClone(species.params),
    foliage: species.foliage === false ? false : { ...(species.foliage ?? {}) },
    ...(species.cactusBody && { cactusBody: { ...species.cactusBody } }),
    tileWorldSize: c.tileWorldSize ?? species.tileWorldSize,
  };
  for (const d of species.controls ?? []) if (d.key in c) d.set(s, c[d.key]);
  for (const d of species.advancedControls ?? []) if (d.key in c) d.set(s, c[d.key]); // L-system Advanced dials
  // Bark tiling: temperate reads s.tileWorldSize (above), but the dichotomous
  // generator reads params.tileWorldSize — mirror the slider into both so the
  // "Bark tiling" dial actually retiles rosette/cactus bark.
  if (c.tileWorldSize !== undefined) s.params.tileWorldSize = c.tileWorldSize;
  // Advanced per-level overrides: write straight into the params arrays. Seed a
  // full 4-length array (shallow param merge in the generator REPLACES arrays, so
  // sparse holes would clobber the DEFAULTS) — missing slots keep the species value
  // or the advanced default.
  if (c.paramOverrides) {
    for (const [key, perLevel] of Object.entries(c.paramOverrides)) {
      if (!perLevel || !Object.keys(perLevel).length) continue;
      const cur = Array.isArray(s.params[key]) ? s.params[key] : [];
      const meta = ADVANCED_LEVEL_PARAMS.find((m) => m.key === key);
      const arr = [];
      for (let i = 0; i < 4; i++) arr[i] = cur[i] !== undefined ? cur[i] : (meta ? meta.dflt : 0);
      for (const [lvl, v] of Object.entries(perLevel)) arr[+lvl] = v;
      s.params[key] = arr;
    }
  }
  // General growth force (ez-tree tropism vector). Always write the strength:
  // a zero on the slider must be able to disable a non-zero species/preset
  // default rather than leaving the cloned source value in place.
  s.params.forceDir = { x: c.forceDirX ?? 0, y: c.forceDirY ?? 1, z: c.forceDirZ ?? 0 };
  s.params.forceStrength = c.forceStrength ?? species.params?.forceStrength ?? 0;
  // Leaf GEOMETRY overrides (ez-tree parity) — reshape the foliage cards on rebuild.
  // Tint/alphaTest are MATERIAL props applied live (cached material), not here.
  if (s.foliage) {
    const isCurtain = s.foliage.mode === 'hangingSprays' || s.foliage.mode === 'willowCurtains';
    // A slider left where the species has it writes nothing over what one of the species' own dials has set (a shrub's "Foliage start").
    const lay = (key, v, usual) => { if (v !== undefined && (s.foliage[key] === undefined || v !== (species.foliage[key] ?? usual))) s.foliage[key] = v; };
    if (!isCurtain) {
      lay('downAngle', c.leafAngle, 52); lay('startFrac', c.leafStart, 0.1); lay('sizeVar', c.leafSizeVar, 0.3);
    } else {
      // Curtain length variation is authored into the floor-clipped guides.
      // Scaling cards afterward can put their hem underground.
      s.foliage.sizeVar = 0;
    }
    lay('quads', c.leafQuads, 2);
  }
  if (c.showLeaves === false) s.foliage = false;
  if (s.foliage) s.foliage = filled(s); // (after every dial: as many leaves as fill the crown they make)
  return s;
}

/**
 * @param {object} opts { speciesList, state, onChange, onRandomize, onExport, onExportPack, stats }
 *   state: { speciesKey, controls }  (mutated live by the GUI)
 *   stats: { species, seed, stems, leaves, triangles } — updated via returned api
 */
export function buildGUI(opts) {
  const { speciesMap, state, sunState, envState, optState, windState, camState, onChange, onRandomize, onExport, onExportPack, onExportPNG, onSun, onScaleRef, onFog, onWind, onForest, onSpom, onGtao, onAA, onOpt, onCamera, onLoadRebuild, onMaterialTweak } = opts;
  const gui = new GUI({ title: '' });

  // Branding header (Codex-generated logo + wordmark; falls back to plain text
  // until the images exist).
  const brand = document.createElement('div');
  brand.className = 'st-brand';
  brand.innerHTML = `
    <img class="icon" src="${LOGO}" onerror="this.style.display='none'">
    <img class="wordmark" src="${WORDMARK}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'SeedThree',style:'color:#e8eee4;font-weight:600;font-size:17px;letter-spacing:0.03em'}))">`;
  gui.domElement.prepend(brand);
  gui.domElement.querySelector(':scope > .lil-title')?.remove(); // brand replaces the default title bar
  mountPanelFX(gui.domElement); // living-sap-veins GPU background

  // (apple/cherry carried an "(incomplete)" tag until the 08-12 orchard pass:
  // reference-tuned habits + Orrery/Tripo fruit — nothing pending now.)
  const incompleteSpecies = new Set([]);
  const speciesLabel = (key) => `${speciesMap[key].name}${incompleteSpecies.has(key) ? ' (incomplete)' : ''}`;
  const speciesNames = {};
  for (const key of Object.keys(speciesMap)) speciesNames[speciesLabel(key)] = key;

  const proxy = { species: state.speciesKey, ...state.controls };

  // Mobile-target availability + LOD-slider semantics live here so they react
  // to species changes. Rosettes have their own mobile ladders; controls that
  // only feed temperate branch cards or deliberately spineless cactus rungs are
  // hidden rather than left as inert knobs.
  let cMobile, cMeshQ, cLod0Den, cLod1Pct, cLod2Pct, cLod1Den, cLod2Den, cLod1Prn, cLod2Prn, cCardRes, cCardVariants;
  function applyMobileUI() {
    if (!cMobile) return;
    const sp = speciesMap[state.speciesKey];
    const isRosette = sp?.foliageType === 'rosette';
    const isFronds = sp?.foliageType === 'fronds'; // palms: frond builder, baked frond cards
    const isCactus = isRosette && !!sp?.cactus;   // saguaro: spines, fluted ribs
    const isWillow = sp?.foliage?.mode === 'willowCurtains';
    cMobile.show(true);                            // mobile target works on both generator paths
    const m = !!optState?.mobileTarget;           // mobile ladder (temperate cards OR rosette lighter-cone near)
    // ROSETTE path (Joshua/yucca/saguaro): budget% and prune don't apply (no branch
    // cards / no twig skeleton to prune), so hide them; density → rosette/spine
    // density, quality → cone/rib detail. Temperate path keeps its card/budget dials.
    cLod1Pct.show(!m && !isRosette && !isFronds); cLod2Pct.show(!m && !isRosette && !isFronds);
    cLod1Prn.show(!m && !isRosette && !isWillow && !isFronds);
    cLod2Prn.show(!m && !isRosette && !isWillow && !isFronds && !sp?.preserveLod2Tips);
    // This dial owns structural tubes only. Cactus rib counts and spine density
    // are species controls; here it only changes lengthwise ring density below
    // the tuned default. Rosette cones are fixed per-LOD on purpose.
    cMeshQ.name(isCactus ? 'Column / arm ring density'
      : isRosette ? 'Branch / trunk quality'
      : m ? 'Twig / skeleton quality' : 'Branch / trunk quality');
    // LOD0 rosette density exists only where the mobile NEAR rung does — the
    // desktop hero always renders full crowns.
    cLod0Den.show(m && isRosette && !isCactus);
    const denLabel = isCactus ? 'spine density' : isRosette ? 'rosette density' : isFronds ? 'frond density' : m ? 'card density' : 'foliage density';
    // Desktop cactus LOD2 intentionally has no ribs/crest anchors and therefore
    // no spines. In mobile mode LOD1 is parked, while the promoted near rung
    // consumes lod2Density. Expose only the density dial that reaches a visible
    // spine mesh in each mode.
    cLod1Den.show(!isCactus || !m);
    cLod2Den.show(!isCactus || m);
    cLod1Den.name(`LOD1 ${denLabel}`);
    cLod2Den.name(isCactus && m ? 'Near spine density' : `LOD2 ${denLabel}`);
    cLod1Prn.name(m ? 'LOD1 twig prune' : 'LOD1 branch prune');
    cLod2Prn.name(m ? 'LOD2 twig prune' : 'LOD2 branch prune');
    // Temperate trees bake cards in desktop and mobile modes. A non-cactus
    // rosette only bakes terminal-arm cards in mobile mode; cactus never does.
    const usesCardBakes = !isRosette || (m && !isCactus && sp?.foliage !== false);
    cCardRes?.show(usesCardBakes);
    cCardVariants?.show(usesCardBakes);
  }

  gui.add(proxy, 'species', speciesNames).name('Species').onChange((key) => {
    state.speciesKey = key;
    onChange(true); // species changed → main.js resets state.controls (sync)
    Object.assign(proxy, state.controls);
    proxy.species = key;
    buildParamControls(); // rebuild sliders for this species' branching type
    buildAdvancedControls();
    buildLeafBarkControls();
    applyMobileUI(); // hide the mobile toggle on desert species
  });

  gui.add(proxy, 'seed', 1, 9999, 1).name('Seed').onChange((v) => { state.controls.seed = v; onChange(); }).listen();
  gui.add({ randomize: () => onRandomize() }, 'randomize').name('🎲 Randomize seed');

  // Species-defined controls: rebuilt whenever the species changes so each
  // plant exposes sliders for ITS OWN branching type.
  const shape = gui.addFolder('Shape & Foliage');
  function buildParamControls() {
    shape.controllers.slice().forEach((ct) => ct.destroy());
    const sp = speciesMap[state.speciesKey];
    for (const d of sp.controls ?? []) {
      const ct = d.dropdown
        ? shape.add(proxy, d.key, d.dropdown)
        : shape.add(proxy, d.key, d.min, d.max, d.step);
      ct.name(d.name).onChange((v) => { state.controls[d.key] = v; onChange(); });
    }
    // foliage:false species (currently saguaro) build neither leaf cards nor
    // rosettes, so a Show-leaves toggle cannot affect their separately-built
    // spine system.
    if (sp.foliage !== false) {
      shape.add(proxy, 'showLeaves').name('Show leaves').onChange((v) => { state.controls.showLeaves = v; onChange(); });
    }
    shape.add(proxy, 'tileWorldSize', 0.6, 3.0, 0.05).name('Bark tiling (m)').onChange((v) => { state.controls.tileWorldSize = v; onChange(); });
  }
  buildParamControls();

  // Advanced dials. Temperate species get raw per-level Weber-Penn params;
  // rosette/dichotomous (L-system) species get their generator's flat params
  // from the preset's `advancedControls` array. Hidden only if a species defines
  // neither.
  const advanced = gui.addFolder('Advanced: branch levels');
  function buildAdvancedControls() {
    advanced.controllers.slice().forEach((ct) => ct.destroy());
    const sp = speciesMap[state.speciesKey];
    // Palms (fronds) share the flat dial list: trunk L-system + frond builder.
    const isRosette = sp.foliageType === 'rosette' || sp.foliageType === 'fronds';
    const advList = sp.advancedControls;
    advanced.domElement.style.display = (isRosette && !advList?.length) ? 'none' : '';
    if (advanced.title) advanced.title(sp.foliageType === 'fronds' ? 'Advanced: trunk & fronds' : isRosette ? 'Advanced: L-system' : 'Advanced: branch levels');
    if (isRosette) {
      // Flat dichotomous-generator params (fork angle/thickness, candelabra set,
      // trunk flare, anti-intersection, …). Same {get,set} pattern as Shape dials.
      for (const d of advList ?? []) {
        if (proxy[d.key] === undefined) proxy[d.key] = d.get(sp); // guard: lil-gui add() needs a defined value
        const ct = d.dropdown
          ? advanced.add(proxy, d.key, d.dropdown)
          : advanced.add(proxy, d.key, d.min, d.max, d.step);
        if (!ct) continue; // lil-gui returns undefined for a non-primitive value — skip rather than crash
        ct.name(d.name).onChange((v) => { state.controls[d.key] = v; onChange(); });
      }
      return;
    }
    const levels = sp.params?.levels ?? 3;
    const po = (state.controls.paramOverrides ||= {});
    for (const m of ADVANCED_LEVEL_PARAMS) {
      const lo = m.trunk ? 0 : 1;
      for (let lvl = lo; lvl <= levels - 1; lvl++) {
        const pk = `adv__${m.key}__${lvl}`;
        proxy[pk] = (po[m.key]?.[lvl]) ?? sp.params?.[m.key]?.[lvl] ?? m.dflt;
        advanced.add(proxy, pk, m.min, m.max, m.step)
          .name(`${m.name} · L${lvl}`)
          .onChange((v) => { (po[m.key] ||= {})[lvl] = v; onChange(); });
      }
    }
    // General growth force (arbitrary tropism vector).
    for (const axis of ['X', 'Y', 'Z']) {
      const pk = `forceDir${axis}`;
      advanced.add(proxy, pk, -1, 1, 0.01).name(`Force dir ${axis}`).onChange((v) => { state.controls[pk] = v; onChange(); });
    }
    advanced.add(proxy, 'forceStrength', 0, 0.12, 0.001).name('Force strength').onChange((v) => { state.controls.forceStrength = v; onChange(); });
  }
  buildAdvancedControls();

  // Leaves + Bark editing (ez-tree parity). A material tweak (tint/alphaTest/flat)
  // updates the cached material live (onMaterialTweak, no rebuild); a geometry tweak
  // (angle/start/size-variance/quads) reshapes the cards on rebuild (onChange).
  const mtweak = (key) => (v) => { state.controls[key] = v; onMaterialTweak?.(); };
  const geom = (key) => (v) => { state.controls[key] = v; onChange(); };
  const leaves = gui.addFolder('Leaves');
  const fronds = gui.addFolder('Fronds'); // rosette foliage (Joshua/yuccas)
  const spines = gui.addFolder('Spines'); // cactus (saguaro)
  const bark = gui.addFolder('Bark');
  function buildLeafBarkControls() {
    leaves.controllers.slice().forEach((ct) => ct.destroy());
    fronds.controllers.slice().forEach((ct) => ct.destroy());
    spines.controllers.slice().forEach((ct) => ct.destroy());
    bark.controllers.slice().forEach((ct) => ct.destroy());
    const sp = speciesMap[state.speciesKey];
    const isRosette = sp.foliageType === 'rosette';
    // Palm fronds are placed by the frond builder (its own dials), so the
    // leaf-card geometry dials (angle/start/size variance/billboard) don't apply.
    const isFrondPalm = sp.foliageType === 'fronds';
    const isHangingSpray = sp.foliage?.mode === 'hangingSprays' || sp.foliage?.mode === 'willowCurtains' || isFrondPalm;
    const isCactus = !!sp.cactus;              // saguaro → spines
    const isFrondRosette = isRosette && !isCactus; // Joshua/yuccas → fronds
    // Rosette species (yucca/cactus) don't use the leaf-card material, so hide the
    // leaf editor for them; bark tint/flat still apply to their bark material.
    leaves.domElement.style.display = isRosette ? 'none' : '';
    if (!isRosette) {
      // Colorize: pick a target color, then dial how far to interpolate the leaf
      // texture toward it (luminance-preserving — keeps vein/shading detail).
      leaves.addColor(proxy, 'leafColorize').name('Tint').onChange(mtweak('leafColorize'));
      leaves.add(proxy, 'leafTintAmount', 0, 1, 0.01).name('Tint amount').onChange(mtweak('leafTintAmount'));
      if (!isHangingSpray) {
        leaves.add(proxy, 'leafAngle', 0, 100, 1).name('Angle').onChange(geom('leafAngle'));
        leaves.add(proxy, 'leafStart', 0, 1, 0.01).name('Start').onChange(geom('leafStart'));
        leaves.add(proxy, 'leafSizeVar', 0, 1, 0.01).name('Size variance').onChange(geom('leafSizeVar'));
      }
      leaves.add(proxy, 'leafAlpha', 0, 1, 0.01).name('Alpha test').onChange(mtweak('leafAlpha'));
      if (!isFrondPalm) leaves.add(proxy, 'leafQuads', { 'Single': 1, 'Crossed (double)': 2 }).name('Billboard').onChange(geom('leafQuads'));
    }
    // Fronds (Joshua/yuccas): recolor each age stage (green→dry→dryest) and bias
    // the whole plant along that ramp. Live material tweaks — no rebuild.
    fronds.domElement.style.display = isFrondRosette ? '' : 'none';
    if (isFrondRosette) {
      fronds.addColor(proxy, 'frondGreenTint').name('Green tint').onChange(mtweak('frondGreenTint'));
      fronds.addColor(proxy, 'frondDryTint').name('Dry tint').onChange(mtweak('frondDryTint'));
      fronds.addColor(proxy, 'frondDryestTint').name('Dryest tint').onChange(mtweak('frondDryestTint'));
      fronds.add(proxy, 'frondDryness', 0, 1, 0.01).name('Dryness').onChange(mtweak('frondDryness'));
    }
    // Spines (saguaro): simple tint over the spine albedo.
    spines.domElement.style.display = isCactus ? '' : 'none';
    if (isCactus) {
      spines.addColor(proxy, 'spineTint').name('Spine tint').onChange(mtweak('spineTint'));
    }
    bark.addColor(proxy, 'barkTint').name('Tint').onChange(mtweak('barkTint'));
    bark.add(proxy, 'barkFlat').name('Flat shading').onChange(mtweak('barkFlat'));
    // Bark damage lives with the BARK material (it's the cactus skin, not the
    // spines): how much scarred skin blends over the clean base via the world-space
    // low-freq mask (never tiles). 0 = pristine, 1 = heavy.
    if (isCactus) bark.add(proxy, 'barkDamage', 0, 1, 0.01).name('Bark damage').onChange(mtweak('barkDamage'));
  }
  buildLeafBarkControls();

  // Optimization: LOD chain preview + switch distances + billboard bake options.
  if (optState && onOpt) {
    const opt = gui.addFolder('Optimization / LODs');
    opt.add(optState, 'preview', {
      'Auto (by distance)': 'auto',
      'LOD0 — full detail': 0,
      'LOD1 — reduced geometry': 1,
      'LOD2 — baked cards': 2,
      'LOD3 — impostor': 3,
    }).name('Preview level').onChange(() => onOpt('preview'));
    // Mobile target keeps the full mesh ladder built but hidden and promotes a
    // cheaper near rung. Temperate trees use branch cards; rosettes use their
    // dedicated cone/card or rib/spine ladder.
    cMobile = opt.add(optState, 'mobileTarget').name('Mobile performance target')
      .onChange(() => { applyMobileUI(); onOpt('rebuild'); });
    cMeshQ = opt.add(optState, 'meshQuality', 0.3, 1, 0.05).name('LOD0 mesh quality').onChange(() => onOpt('rebuild'));
    // Mobile-perf-only (rosette species): thins the NEAR rung's crowns + skirt.
    cLod0Den = opt.add(optState, 'lod0Density', 0.2, 1, 0.05).name('LOD0 rosette density').onChange(() => onOpt('rebuild'));
    opt.add(optState, 'lod1Dist', 5, 80, 1).name('LOD1 at (m)').onChange(() => onOpt('dist'));
    opt.add(optState, 'lod2Dist', 15, 150, 1).name('LOD2 at (m)').onChange(() => onOpt('dist'));
    opt.add(optState, 'billboardDist', 30, 300, 1).name('Billboard at (m)').onChange(() => onOpt('dist'));
    // Triangle BUDGETS as % of LOD0 — the builder solves mesh/leaf params to hit
    // them (HUD shows the achieved percentages). Look dials below don't change
    // the budget, only where it's spent.
    cLod1Pct = opt.add(optState, 'lod1Pct', 15, 85, 5).name('LOD1 budget (%)').onChange(() => onOpt('rebuild'));
    cLod1Den = opt.add(optState, 'lod1Density', 0.3, 1, 0.05).name('LOD1 foliage density').onChange(() => onOpt('rebuild'));
    cLod1Prn = opt.add(optState, 'lod1Prune', 0, 0.85, 0.05).name('LOD1 branch prune').onChange(() => onOpt('rebuild'));
    cLod2Pct = opt.add(optState, 'lod2Pct', 4, 40, 1).name('LOD2 budget (%)').onChange(() => onOpt('rebuild'));
    cLod2Den = opt.add(optState, 'lod2Density', 0.2, 1, 0.05).name('LOD2 foliage density').onChange(() => onOpt('rebuild'));
    cLod2Prn = opt.add(optState, 'lod2Prune', 0, 0.85, 0.05).name('LOD2 branch prune').onChange(() => onOpt('rebuild'));
    // Bake quality: card res/variants invalidate the card cache → rebake+rebuild.
    cCardRes = opt.add(optState, 'cardRes', { '256²': 256, '512²': 512, '1024²': 1024 }).name('Card bake res').onChange(() => onOpt('rebuild'));
    cCardVariants = opt.add(optState, 'cardVariants', { 2: 2, 3: 3, 4: 4 }).name('Card variants').onChange(() => onOpt('rebuild'));
    // The far impostor: views per side of its hemi-octahedral grid (grid² views
    // over the sky above the plant) and texels per view. Re-bakes the hero's.
    opt.add(optState, 'impostorGrid', { '8 × 8': 8, '12 × 12': 12, '16 × 16': 16 }).name('Impostor views').onChange(() => onOpt('rebake'));
    opt.add(optState, 'impostorFrame', { '64²': 64, '128²': 128, '256²': 256 }).name('Impostor view res').onChange(() => onOpt('rebake'));
    applyMobileUI(); // reflect the initial species + mode after every dynamic controller exists
  }

  if (sunState && onSun) {
    const env = gui.addFolder('Environment');
    env.add(sunState, 'az', 0, 360, 1).name('Sun azimuth').onChange(() => onSun());
    env.add(sunState, 'el', 5, 88, 1).name('Sun elevation').onChange(() => onSun());
    if (windState && onWind) {
      env.add(windState, 'strength', 0, 1, 0.05).name('Wind strength').onChange(() => onWind());
      env.add(windState, 'speed', 0.2, 2.5, 0.05).name('Wind speed').onChange(() => onWind());
    }
    if (envState && onScaleRef) {
      env.add(envState, 'showScaleRef').name('Scale ref (1.8m)').onChange((v) => onScaleRef(v));
      if (onFog) env.add(envState, 'fog').name('Distance fog').onChange(() => onFog());
      if (onSpom) env.add(envState, 'spom').name('Parallax terrain (SPOM)').onChange(() => onSpom());
      if (onGtao) env.add(envState, 'gtao').name('Ambient occlusion (N8AO)').onChange(() => onGtao());
      if (onAA) env.add(envState, 'aa').name('Antialiasing (MSAA)').onChange(() => onAA());
      if (onForest) env.add(envState, 'forestCount', 0, 96, 8).name('Forest trees').onChange(() => onForest());
      // The horizon forest (temperate): a species mix out to a fogged rim kilometres away,
      // LOD2 near, impostors, a sparse subset, then the canopy shell on the terrain.
      if (opts.onHorizon) {
        env.add(envState, 'horizon').name('Forest to the horizon').onChange(() => opts.onHorizon('toggle'));
        if (opts.forestMixes) env.add(envState, 'forestMix', opts.forestMixes).name('Forest mix').onChange(() => opts.onHorizon('mix'));
        env.add(envState, 'canopyShell').name('Canopy shell').onChange(() => opts.onHorizon('shell'));
        env.add(envState, 'bandDebug').name('Show forest bands').onChange(() => opts.onHorizon('debug'));
      }
    }
  }

  // Camera: orbit auto-rotate (ez-tree parity).
  if (camState && onCamera) {
    const cam = gui.addFolder('Camera');
    cam.add(camState, 'autoRotate').name('Auto-rotate').onChange(() => onCamera());
    cam.add(camState, 'autoRotateSpeed', 0, 4, 0.1).name('Rotate speed').onChange(() => onCamera());
  }

  gui.add({ export: () => onExport() }, 'export').name('⬇ Download .glb');
  // the same plant for other engines, with what each needs to draw its impostor (core/engine-pack.js)
  gui.add({ pack: () => onExportPack() }, 'pack').name('⬇ Download engine pack (.zip)');
  if (onExportPNG) gui.add({ png: () => onExportPNG() }, 'png').name('📷 Export PNG');

  // Save / Load preset (ez-tree parity): the whole editable state (species +
  // curated controls + advanced per-level overrides + growth force + seed) round-
  // trips through a small JSON file, so a tuned tree is shareable and reloadable.
  function applyPreset(preset) {
    const key = preset?.species;
    if (!key || !speciesMap[key]) { console.error('[preset] unknown species:', key); return; }
    state.speciesKey = key;
    // Merge over fresh defaults so a preset from an older version still fills gaps.
    state.controls = { ...controlsFromSpecies(speciesMap[key]), ...(preset.controls || {}) };
    proxy.species = key;
    Object.assign(proxy, state.controls);
    buildParamControls();
    buildAdvancedControls();
    buildLeafBarkControls();
    applyMobileUI(); // hide the mobile toggle on desert species
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    onLoadRebuild?.(); // main.js: biome + build for the loaded state (no controls reset)
  }
  const savePreset = () => {
    const preset = { format: 'seedthree-preset/1', species: state.speciesKey, controls: state.controls };
    const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${speciesMap[state.speciesKey].name.replace(/\s+/g, '_')}_seed${state.controls.seed}.seedthree.json`;
    document.body.appendChild(a); a.click(); a.remove();
  };
  const loadPreset = () => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f) return;
      try { applyPreset(JSON.parse(await f.text())); }
      catch (e) { console.error('[preset] load failed:', e); }
    };
    inp.click();
  };
  const io = gui.addFolder('Save & Load');
  io.add({ save: () => savePreset() }, 'save').name('💾 Save preset');
  io.add({ load: () => loadPreset() }, 'load').name('📂 Load preset');

  // Sections start collapsed — the panel opens as a tidy list of headings.
  gui.foldersRecursive().forEach((f) => f.close());

  // Refresh proxy fields from state (e.g. after a species change) so the panel
  // reflects the new defaults.
  function syncFromState() {
    proxy.species = state.speciesKey;
    Object.assign(proxy, state.controls);
    gui.controllersRecursive().forEach((ctrl) => ctrl.updateDisplay());
  }

  return { gui, syncFromState, applyPreset };
}
