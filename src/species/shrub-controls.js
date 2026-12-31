// Shape & Foliage sliders for the multi-stem temperate shrubs (dichotomous generator + spray-cluster foliage):
// the hornbeam, juniper, bilberry and raspberry. Ranges are per species (`r` overrides a default range).
const range = (r, key, min, max, step) => ({ min: r?.[key]?.[0] ?? min, max: r?.[key]?.[1] ?? max, step });

export function shrubControls(r = {}) {
  return [
    { key: 'stems', name: 'Stems from crown', ...range(r, 'stems', 3, 16, 1), get: (s) => s.params.trunks, set: (s, v) => { s.params.trunks = Math.round(v); } },
    { key: 'stemSplay', name: 'Stem splay (°)', ...range(r, 'stemSplay', 6, 45, 1), get: (s) => s.params.trunkSplayDeg, set: (s, v) => { s.params.trunkSplayDeg = v; } },
    { key: 'armLength', name: 'Segment length (m)', ...range(r, 'armLength', 0.08, 0.6, 0.01), get: (s) => s.params.armLength, set: (s, v) => { s.params.armLength = v; } },
    { key: 'forkGenerations', name: 'Fork generations', ...range(r, 'forkGenerations', 2, 6, 1), get: (s) => s.params.forkGenerations, set: (s, v) => { s.params.forkGenerations = Math.round(v); } },
    { key: 'curlUp', name: 'Upsweep', ...range(r, 'curlUp', 0, 0.8, 0.05), get: (s) => s.params.curlUp, set: (s, v) => { s.params.curlUp = v; } },
    { key: 'branchiness', name: 'Branchiness', ...range(r, 'branchiness', 0.3, 0.95, 0.05), get: (s) => s.params.branchiness, set: (s, v) => { s.params.branchiness = v; } },
    { key: 'sprayCount', name: 'Sprays per twig', ...range(r, 'sprayCount', 1, 8, 1), get: (s) => s.foliage.clustersPerBranch, set: (s, v) => { s.foliage.clustersPerBranch = Math.round(v); } },
    { key: 'spraySize', name: 'Spray size', ...range(r, 'spraySize', 0.08, 0.5, 0.01), get: (s) => s.foliage.clusterSize, set: (s, v) => { s.foliage.clusterSize = v; } },
  ];
}

export function shrubAdvancedControls(r = {}) {
  return [
    { key: 'forkSpread', name: 'Fork spread (°)', ...range(r, 'forkSpread', 10, 50, 1), get: (s) => s.params.forkSpread ?? 25, set: (s, v) => { s.params.forkSpread = v; } },
    { key: 'gnarliness', name: 'Gnarliness', ...range(r, 'gnarliness', 0, 28, 1), get: (s) => s.params.gnarliness ?? 9, set: (s, v) => { s.params.gnarliness = v; } },
    ...(r.armFalloff === false ? [] : [{ key: 'armFalloff', name: 'Segment falloff / gen', ...range(r, 'armFalloff', 0.6, 1, 0.02), get: (s) => s.params.armFalloff ?? 0.85, set: (s, v) => { s.params.armFalloff = v; } }]), // (false: a rod that runs on and only sends out side shoots has none)
    { key: 'firstForkHeight', name: 'First fork height (m)', ...range(r, 'firstForkHeight', 0.02, 1.4, 0.01), get: (s) => s.params.firstForkHeight, set: (s, v) => { s.params.firstForkHeight = v; } },
    { key: 'rootCrownRadius', name: 'Root crown radius (m)', ...range(r, 'rootCrownRadius', 0, 0.4, 0.01), get: (s) => s.params.rootCrownRadius ?? 0, set: (s, v) => { s.params.rootCrownRadius = v; } },
    { key: 'trunkFlare', name: 'Stem base flare', ...range(r, 'trunkFlare', 0, 2, 0.05), get: (s) => s.params.trunkFlare ?? 1.2, set: (s, v) => { s.params.trunkFlare = v; } },
    { key: 'startFrac', name: 'Foliage start', ...range(r, 'startFrac', 0, 0.6, 0.02), get: (s) => s.foliage.startFrac ?? 0.15, set: (s, v) => { s.foliage.startFrac = v; } },
    { key: 'parentSprays', name: 'Inner sprays', ...range(r, 'parentSprays', 0, 1.5, 0.05), get: (s) => s.foliage.parentSprays ?? 0.5, set: (s, v) => { s.foliage.parentSprays = v; } },
    ...varietyControls(r),
  ];
}

// How unlike one another the plants of a stand and the stems of a plant are, and the straight young shoots between its old stems (r.whips: their range,
// for a species that has them).
export function varietyControls(r = {}) {
  return [
    { key: 'unlike', name: 'How unlike the plants are', min: 0, max: 1.5, step: 0.05, get: (s) => s.params.unlike ?? 1, set: (s, v) => { s.params.unlike = v; } },
    { key: 'stemVary', name: 'How unlike the stems are', ...range(r, 'stemVary', 0, 0.6, 0.02), get: (s) => s.params.stemVary ?? 0, set: (s, v) => { s.params.stemVary = v; } },
    ...(r.whips ? [{ key: 'whips', name: 'Straight young shoots', ...range(r, 'whips', 0, 24, 1), get: (s) => s.params.whips.count, set: (s, v) => { s.params.whips = { ...s.params.whips, count: Math.round(v) }; } }] : []),
  ];
}

// A shrub cut to a form (core/topiary.js): as it grows, or a ball, a cone, a block of hedge; how large, and how long ago the last cut was.
const CLIP = { form: null, width: 0.9, height: 0.85, depth: 0.6, sprouts: 0.12 }, FORMS = [null, 'ball', 'cone', 'block'];
export function clipControls(r = {}) {
  const part = (key, name, min, max, step, field) => ({ key, name, ...range(r, key, min, max, step), get: (s) => (s.params.clip ?? CLIP)[field], set: (s, v) => { s.params.clip = { ...CLIP, ...s.params.clip, [field]: v }; } });
  return [
    { key: 'clip', name: 'Clipped to', dropdown: { 'As it grows': 0, Ball: 1, Cone: 2, 'Block (hedge)': 3 }, get: (s) => Math.max(0, FORMS.indexOf(s.params.clip?.form ?? null)), set: (s, v) => { s.params.clip = { ...CLIP, ...s.params.clip, form: FORMS[Number(v)] }; } },
    part('clipWidth', 'Clipped width (m)', 0.3, 4, 0.05, 'width'), part('clipHeight', 'Clipped height (m)', 0.2, 3, 0.05, 'height'), part('clipDepth', 'Depth of a block (m)', 0.2, 2, 0.05, 'depth'), part('sprouts', 'Since the last cut', 0, 1, 0.05, 'sprouts'),
  ];
}
