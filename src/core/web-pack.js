// The web pack: a plant as a folder that one drops into a web project, or onto any static host, and that works (docs/engine-export.md):
//
//   index.html     the plant and a small wood, from near to far; a phone switch
//   <name>.html    the same in one file, for a double click: a browser loads neither modules nor models from file://
//   <name>.glb     every level, for a heavy plant lighter ones for phones beside them, and the far impostor (web-glb.js)
//   plant.js       all it takes to draw it with three.js: api/plant.js and the modules it stands on, joined into one file; plant.d.ts: its types
//   lib/           the few files of three.js that index.html needs, out of node_modules/three as they are
//   README.md      for people; AGENTS.md: for coding agents
//
// The repository's web/ folder holds the pages and the texts. In them <name> and the other words of `words` below stand for the plant's.
//
// Like the engine pack it bakes a far impostor of its own, 16 x 16 views in a power-of-two atlas. The plant that is shown stays as it
// is; what a phone (or a desk) is given in its place is grown beside it (tree.js grownFrom), written and let go.

import { strToU8, zipSync } from 'three/addons/libs/fflate.module.js';
import { bakeCardSets, disposeBranchCards } from './branch-cards.js';
import { engineMaterials } from './engine-materials.js';
import { impostorFields } from './export-glb.js';
import { bakeFrondCards } from './frond-builder.js';
import { bakeImpostor, calibrateCardCoverage, calibrateCardTone, calibrateImpostorCoverage, calibrateImpostorTone, impostorOf, setToneKnots, TONE_KNOTS, toneKnotsOf } from './impostor.js';
import { freeFullPlant, fullPlant, PHONE_SPARE, phoneRooms, trianglesOf } from './lod-distances.js';
import { buildTree, grownFrom } from './tree.js';
import { webGLB } from './web-glb.js';
import { encodeWebP } from './webp.js';
import { windStrength } from './wind.js';

const GRID = 16, FRAME_SIZES = [128, 256];

/**
 * @param {object} o
 * @param {object} o.renderer  the WebGPURenderer the tree draws with; pause its loop while this runs, it is re-targeted
 * @param {THREE.LOD} o.group  the tree (of buildTree), its impostor level baked
 * @param {string} o.name  of the files and of the folder in the .zip
 * @param {number} [o.frameSize=128]  texels a view of the impostor: 128 (a 2048 atlas) or 256 (4096)
 * @param {THREE.Scene} [o.scene]  whose light the levels' tones are measured under (the one the tree stands in)
 * @param {(share: number) => void} [o.onProgress]  0 to 1
 * @param {(image: { data, width, height }, how: { quality: number }) => Promise<Uint8Array>} [o.encode]  makes a picture's file, its rows
 *        from the top; by default WebP (webp.js)
 * @param {string|URL} [o.three]  the folder of the npm package three, where it is not beside this repository's sources (outside a built app)
 * @returns {Promise<{ name: string, files: Record<string, Uint8Array>, zip: Uint8Array }>}
 */
export async function exportWebPack({ renderer, group, name, frameSize = 128, scene = sceneOf(group), onProgress, encode = encodeWebP, three }) {
  if (!FRAME_SIZES.includes(frameSize)) throw new Error(`web pack: views of ${FRAME_SIZES.join(' or ')} texels, not ${frameSize}`);
  const texts = await webFiles({ three }), own = impostorOf(group.levels.find((l) => impostorOf(l.object)).object), wind = windStrength.value;
  const far = await bakeImpostor(renderer, fullPlant(group), { ...own.options, grid: GRID, frameSize, supersample: 256 / frameSize, onProgress: (n, of) => onProgress?.((0.2 * n) / of) }); // (each view drawn 256 pixels wide: engine-pack.js)
  windStrength.value = 0; // (a swaying crown measures an eighth brighter or darker from one time to the next)
  try {
    const glb = webGLB(grownFrom(group)?.species.name ?? group.userData.species ?? name, encode), { full, phone, done } = await bothLadders(renderer, group);
    try {
      onProgress?.(0.3);
      let numbers = null;
      for (const [key, ladder] of Object.entries({ full, ...(phone && { phone }) })) {
        ladder.stand();
        // (where both end with the same level, the impostor stands beside it as it does already)
        if (!numbers || ladder.levels.at(-1).object !== full.levels.at(-1).object) { await measured(renderer, { ...ladder, far, scene, matched: ladder.tree === group }); numbers = switchNumbers(far, ladder.from); }
        glb.ladder(key, { levels: ladder.levels, sink: ladder.sink, plainOf: engineMaterials(ladder.tree ?? group), impostor: numbers });
        onProgress?.(key === 'full' ? 0.45 : 0.6);
      }
      glb.impostor(...farPictures(far), full.sink);
    } finally { done(); }
    const model = await glb.bytes((share) => onProgress?.(0.6 + 0.35 * share)), files = packWeb({ name, model, json: glb.json, texts, biome: grownFrom(group).species.biome });
    return { name, files, zip: zipSync(Object.fromEntries(Object.entries(files).map(([path, data]) => [`${name}/${path}`, [data, { level: 6 }]]))) };
  } finally {
    windStrength.value = wind;
    impostorOf(far).dispose(); freeFullPlant(group);
  }
}

const sceneOf = (object) => { while (object.parent) object = object.parent; return object.isScene ? object : null; };

// ---- the two ladders ------------------------------------------------------------------

/**
 * Which levels a page is given: { full, phone }, each [{ object, from }], nearest first. A plant grown for a phone has levels of its own where the desk's
 * are too heavy for one (lod-distances.js), from the same distances. phone is null where both plants have the same levels; a level that differs from the
 * desk's by a few twigs is the desk's.
 * @param {THREE.LOD} desk
 * @param {THREE.LOD|null} onPhone  the same plant grown with mobileTarget; null: no level is too heavy
 * @param {number[]} from  the distances (m) from which the second and the third level are shown
 */
export function laddersOf(desk, onPhone, from) {
  const shown = (tree) => tree.levels.filter(({ object: { userData: u } }) => !u.hiddenInApp && !u.isImpostor).sort((a, b) => a.distance - b.distance).map(({ object }, i) => ({ object, from: i ? from[i - 1] : 0 }));
  const full = shown(desk), named = ({ object }) => object.userData.lodName, near = (a, b) => Math.abs(trianglesOf(a) / trianglesOf(b) - 1) < 0.1;
  const phone = onPhone && shown(onPhone).map((level) => ({ ...level, object: full.find((l) => named(l) === named(level) && near(l.object, level.object))?.object ?? level.object }));
  return { full, phone: phone?.some((level, i) => level.object !== full[i].object) ? phone : null };
}

/**
 * The plant's ladder of levels and its phone's (null if it needs none of its own), each { tree, levels, from (the impostor's), at (the card level's switch, m),
 * sink, stand() (puts its own numbers into the materials) }: the one that stands, and the other, grown out of the same seed. The twigs' pictures, which leaves far off are drawn by, are baked here for a
 * plant that has none yet (one grown by generate(): it does without a renderer), and those that only the other ladder wears (a phone's are more: branch-cards.js). `done()` frees what was made and puts back what the growing changed.
 */
async function bothLadders(renderer, group) {
  const grown = grownFrom(group);
  if (!grown) throw new Error('web pack: this plant is not one that buildTree grew');
  const { species, seed, assets, lodOpts, sink } = grown, stands = group.levels.filter((l) => !l.object.userData.hiddenInApp).map((l) => l.distance).sort((a, b) => a - b), onPhone = !!lodOpts.mobileTarget, own = lodOpts.branchCards;
  // the distances of the plant that stands (the panel's, or its frame's: main.js); one it has no level for is worked out from the others
  const from = stands.at(-1), lod1 = stands.length > 2 ? stands[1] : lodOpts.lod1Dist ?? from / 3.7, lod2 = stands.length > 3 ? stands[2] : Math.min(2 * lod1, (lod1 + from) / 2);
  const uniforms = [assets.leafCenter, assets.clusterCenter], made = [], worn = [own], keep = (cards) => { for (const set of cards ? [cards, ...cards.byLevel?.values() ?? []] : []) uniforms.push(set.centerUniform, ...set.variants.flatMap(({ material: m }) => [m.userData.cardTone?.uTone, m.userData.cardTone?.uToneEnd, m.userData.cardCover])); return cards; };
  const cardsOf = async (phone) => { if (own && (phone === onPhone || species.foliageType === 'fronds')) return own; if (species.foliageType === 'fronds' && worn[1]) return worn[1]; const cards = keep(await twigCards(renderer, grown, phone)); if (cards) worn.push(cards); return cards; };
  keep(own); const deskCards = await cardsOf(false);
  // Trees that share their materials share these numbers too, and whichever was grown last has set them (the middle of its crown, above all): each is drawn, measured and written by its own.
  const asNow = () => { const own = [...new Set(uniforms.filter(Boolean))].map((u) => [u, u.value.clone?.() ?? u.value]); return () => { for (const [u, value] of own) if (value.isVector2 || value.isVector3 || value.isVector4) u.value.copy(value); else u.value = value; }; };
  const numbers = new Map([[group, asNow()]]);
  const grow = (mobileTarget, cards) => {
    // (each tree writes its twigs' places into the cards' own geometry: the one that is shown keeps its)
    const own = new Map(), copy = (set) => { if (!set?.variants) return set; const one = (v) => v && ({ ...v, geometry: v.geometry.clone() }); if (!own.has(set)) own.set(set, { ...set, variants: set.variants.map((v) => ({ ...one(v), side: one(v.side), ...(v.top && { top: one(v.top) }) })) }); return own.get(set); };
    const branchCards = cards && { ...copy(cards), ...(cards.byLevel && { byLevel: new Map([...cards.byLevel].map(([key, set]) => [key, copy(set)])) }) };
    const { group: tree } = buildTree(species, seed, assets, { ...lodOpts, lod1Dist: lod1, lod2Dist: lod2, mobileTarget, branchCards });
    group.updateWorldMatrix(true, false); group.matrixWorld.decompose(tree.position, tree.quaternion, tree.scale); tree.updateMatrixWorld(true);
    made.push(tree); numbers.set(tree, asNow()); return tree;
  };
  const rooms = phoneRooms(lodOpts.phoneNear), serves = (cards) => !cards || cards === own; // (the one that stands serves, if it wears its twigs' pictures)
  const desk = !onPhone && serves(deskCards) ? group : grow(false, deskCards), heavy = desk.levels.some(({ object: { userData: u }, object }) => !u.hiddenInApp && !u.isImpostor && trianglesOf(object) > rooms[u.lodName.slice(3)] * PHONE_SPARE);
  const phoneCards = heavy ? await cardsOf(true) : null, light = !heavy ? null : onPhone && serves(phoneCards) ? group : grow(true, phoneCards), { full, phone } = laddersOf(desk, light, [lod1, lod2]), of = (tree, levels) => ({ tree, levels, from, at: levels.find((l) => l.object.userData.lodName === 'LOD2')?.from || lod2, sink, stand: numbers.get(tree) });
  return {
    full: of(desk, full), phone: phone && of(light, phone),
    done() {
      numbers.get(group)();
      for (const tree of made) tree.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
      for (const cards of worn.slice(1)) disposeBranchCards(cards);
    },
  };
}

/** The pictures of a species' twigs, as the app bakes them (main.js ensureBranchCards), for a desk or a phone; null where every level has real leaves. */
function twigCards(renderer, { species, assets }, phone) {
  if (species.foliageType === 'rosette' || !species.foliage || (!phone && species.foliageType === 'sprayClusters')) return null;
  return species.foliageType === 'fronds' ? bakeFrondCards(renderer, species, assets, { size: 512 }) : bakeCardSets(renderer, species, assets, { phone });
}

/** A ladder's twig cards matched to its leaves, and the far impostor to its last level, as dense and as bright at its switch (engine-pack.js). `matched`: the cards are already. */
async function measured(renderer, { tree, levels, from, at, far, scene, matched }) {
  const rung = levels.at(-1).object, last = { rung, tree, distance: from, scene, minGain: grownFrom(tree).species.impostorMinGain }, h = impostorOf(far), { uniforms: u } = h;
  u.uCoverGain.value = 1; u.uLeafRoughness.value = Math.min(1, h.options.roughness); setToneKnots(u, TONE_KNOTS.map(() => 1)); // (anew for each ladder)
  if (!matched) {
    await calibrateCardCoverage(renderer, { tree, distance: at }); if (levels[1]) await calibrateCardCoverage(renderer, { tree, distance: levels[1].from, level: 'LOD1' });
    if (scene) await calibrateCardTone(renderer, { tree, distance: at, scene });
  }
  await calibrateImpostorCoverage(renderer, far, last);
  if (scene) await calibrateImpostorTone(renderer, far, last);
}

/** (The tone is the app's own: plant.js lights the impostor by the app's rules, where the engines have simpler ones.) */
const switchNumbers = (far, from) => {
  const h = impostorOf(far), { coverGain, roughness } = impostorFields(h, [from]);
  return { from: Math.round(from * 100) / 100, coverGain, tone: { cosines: TONE_KNOTS, values: toneKnotsOf(h.uniforms).map((v) => +v.toFixed(5)) }, roughness };
};
/** The far impostor's numbers and its two pictures, their rows from the bottom. */
function farPictures(far) {
  const h = impostorOf(far), { albedo, nd } = h.textures;
  return [{ ...impostorFields(h, []), height: +(h.height ?? h.radius * 1.6).toFixed(3), sway: +(h.options.windWeight ?? 0.9).toFixed(3) }, { albedo: albedo.image, normalDepth: nd.image }];
}

// ---- the files ------------------------------------------------------------------------

/** The example's ground and light, by the biome the plant lives in: a colour under it, the sky's and the ground's light, how bright the sun is (main.js). */
const EXAMPLES = {
  temperate: { ground: '0x4a5a2c', sky: '0xaac0e8, 0x486432', bright: 3.9 }, desert: { ground: '0xa58d68', sky: '0xaac0e8, 0x8f7a56', bright: 2.9 }, island: { ground: '0xd2c7b4', sky: '0xaac0e8, 0xc9bda9', bright: 3.3 },
};

/** The pack's files, { path: bytes }, from the plant's .glb, its JSON and the repository's texts (webFiles); `biome`: a species'. */
export function packWeb({ name, model, json, texts, biome = 'temperate' }) {
  const { page, plant, lib, documents } = texts, words = wordsOf(json, name, model.length, biome), said = (text) => text.replace(new RegExp(`<(${Object.keys(words).join('|')})>`, 'g'), (_, word) => words[word]);
  const files = { 'index.html': said(page), [`${name}.html`]: onePage(said(page), { name, model, plant, lib }), [`${name}.glb`]: model, 'plant.js': plant };
  for (const [path, text] of Object.entries(documents)) files[path] = said(text);
  for (const [path, text] of Object.entries(lib)) files[`lib/${path}`] = text;
  return Object.fromEntries(Object.entries(files).map(([path, data]) => [path, typeof data === 'string' ? strToU8(data) : data]));
}

/** What stands for the plant in the texts. */
function wordsOf({ extensions: { SEEDTHREE_plant: plant }, nodes, meshes, accessors }, name, bytes, biome) {
  const triangles = (id) => nodes[id].children.reduce((sum, k) => { const { mesh, extensions } = nodes[k], places = extensions?.EXT_mesh_gpu_instancing; return sum + (accessors[meshes[mesh].primitives[0].indices].count / 3) * (places ? accessors[places.attributes.TRANSLATION].count : 1); }, 0);
  const metres = (v) => `${+v.toFixed(v < 10 ? 1 : 0)}`, count = (v) => Math.round(v).toLocaleString('en-US');
  const line = ({ levels, impostor }) => [...levels.map(({ node, from }) => `from ${metres(from)} m: ${count(triangles(node))} triangles`), `from ${metres(impostor.from)} m: the impostor, 2 triangles`].join('; ');
  return {
    name, plant: plant.name, height: metres(plant.size.height), spread: metres(plant.size.spread), from: metres(plant.ladders.full.impostor.from),
    full: line(plant.ladders.full), phone: plant.ladders.phone ? line(plant.ladders.phone) : 'the same (none of them is too heavy for one)', size: (bytes / 1048576).toFixed(1),
    ...(EXAMPLES[biome] ?? EXAMPLES.temperate),
  };
}

/** index.html with everything inside it. Its modules lie in it as text, and each gets an address of its own when the page opens. */
function onePage(page, { name, model, plant, lib }) {
  const modules = { 'three/core': lib['three.core.min.js'], 'three/webgpu': lib['three.webgpu.min.js'], 'three/tsl': lib['three.tsl.min.js'], plant };
  for (const [path, text] of Object.entries(lib)) if (path.startsWith('addons/')) modules[`three/${path}`] = text;
  // (a module of such an address knows no neighbours: what it asks for beside itself it asks for by name)
  const byName = (text) => text.replace(/(from\s*)(['"])(\.{1,2}\/[^'"]+)\2/g, (_, word, quote, path) => { const file = path.slice(path.lastIndexOf('/') + 1), found = file === 'three.core.min.js' ? 'three/core' : Object.keys(modules).find((key) => key.endsWith(`/${file}`)); if (!found) throw new Error(`web pack: no ${path}`); return `${word}${quote}${found}${quote}`; });
  const block = ([key, text]) => `<script type="text/plain" data-module="${key}">\n${(text === plant ? text : byName(text)).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')}\n</script>`;
  const start = `<script>
// A browser loads no modules and fetches nothing from file://. So all files lie in this page as text, and here each module gets an address.
const imports = {};
for (const { dataset, textContent } of document.querySelectorAll('[data-module]')) imports[dataset.module] = URL.createObjectURL(new Blob([textContent], { type: 'text/javascript' }));
imports.three = imports['three/webgpu'];
document.head.append(Object.assign(document.createElement('script'), { type: 'importmap', textContent: JSON.stringify({ imports }) }));
</script>`;
  const swap = (text, a, b) => { if (text.split(a).length !== 2) throw new Error(`web pack: index.html should say once: ${a}`); return text.replace(a, () => b); };
  const own = swap(swap(page, `from './plant.js'`, `from 'plant'`), `const PLANT = './${name}.glb';`, `const PLANT = Uint8Array.from(atob(document.getElementById('glb').textContent), (c) => c.charCodeAt(0)); // (${name}.glb)`);
  return own.replace(/<!-- three\.js out of[\s\S]*?<script type="importmap">[\s\S]*?<\/script>/, () => `${Object.entries(modules).map(block).join('\n')}\n<script type="text/plain" id="glb">${base64(model)}</script>\n${start}`);
}
function base64(bytes) { let text = ''; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(text); }

/**
 * One module out of several of ours: `main` with the modules it takes whole (`import * as key from path`) at its end, each in a room of its own, and
 * what all of them take from three.js asked for once.
 * @param {string} main
 * @param {Record<string, string>} parts  key -> text
 */
export function joined(main, parts) {
  const wanted = new Map(), IMPORT = /^import\s+(?:\{([\s\S]*?)\}|\* as \w+)\s+from\s+'([^']+)';\n/gm;
  const bare = (text) => text.replace(IMPORT, (_, names, from) => { if (names) { if (!wanted.has(from)) wanted.set(from, new Set()); for (const n of names.split(',')) if (n.trim()) wanted.get(from).add(n.trim()); } return ''; });
  const rooms = Object.entries(parts).map(([key, text]) => {
    const own = [], body = bare(text).replace(/^export (const|let|async function|function|class) (\w+)/gm, (_, kind, n) => { own.push(n); return `${kind} ${n}`; });
    if (/^export /m.test(body)) throw new Error(`web pack: ${key} exports in a way that joined() does not know`);
    return `\n// ${'='.repeat(120)}\nconst ${key} = (() => {\n${body.trim()}\n\nreturn { ${own.join(', ')} };\n})();\n`;
  });
  const [, head, rest] = /^((?:\/\/.*\n)+)\n*([\s\S]*)$/.exec(bare(main)), line = (names) => { let out = '', width = 0; for (const n of [...names].sort()) { if (width + n.length > 140) { out = `${out.trimEnd()}\n  `; width = 0; } out += `${n}, `; width += n.length + 2; } return out.trim().replace(/,$/, ''); };
  return `${head}\n${[...wanted].map(([from, names]) => `import {\n  ${line(names)},\n} from '${from}';`).join('\n')}\n\n${rest.trim()}\n${rooms.join('')}`;
}

const LIB = { // what index.html asks three.js for, by its place in lib/
  'three.webgpu.min.js': 'build/three.webgpu.min.js', 'three.core.min.js': 'build/three.core.min.js', 'three.tsl.min.js': 'build/three.tsl.min.js', LICENSE: 'LICENSE',
  'addons/loaders/GLTFLoader.js': 'examples/jsm/loaders/GLTFLoader.js', 'addons/libs/meshopt_decoder.module.js': 'examples/jsm/libs/meshopt_decoder.module.js', 'addons/utils/BufferGeometryUtils.js': 'examples/jsm/utils/BufferGeometryUtils.js',
  'addons/utils/SkeletonUtils.js': 'examples/jsm/utils/SkeletonUtils.js', 'addons/controls/OrbitControls.js': 'examples/jsm/controls/OrbitControls.js',
};
const OURS = { main: '../api/plant.js', impostors: '../api/impostor-loader.js', leafLight: './leaf-light.js', barks: './bark-layers.js', deadWood: './bare-wood.js', shares: './by-share.js', fineShadow: './close-shadow.js', page: '../../web/index.html', 'README.md': '../../web/README.md', 'AGENTS.md': '../../web/AGENTS.md', 'plant.d.ts': '../../web/plant.d.ts' };

/** The pack's texts: { page, plant, lib, documents }. In an app that Vite built they travel along; anywhere else they are read from where this file lies. */
export async function webFiles({ three } = {}) {
  const read = import.meta.env ? built() : await onDisk(three), [ours, lib] = await Promise.all([OURS, LIB].map(async (list) => Object.fromEntries(await Promise.all(Object.entries(list).map(async ([key, path]) => [key, (await read(path, list === LIB)).replaceAll('\r\n', '\n')])))));
  const { main, page, impostors, leafLight, barks, deadWood, shares, fineShadow, ...documents } = ours;
  return { page, plant: joined(main, { impostors, leafLight, barks, deadWood, shares, fineShadow }), lib, documents };
}
function built() {
  const ours = import.meta.glob(['../api/plant.js', '../api/impostor-loader.js', './{leaf-light,bark-layers,bare-wood,by-share,close-shadow}.js', '../../web/*'], { query: '?raw', import: 'default' });
  const theirs = import.meta.glob(['../../node_modules/three/build/three.{webgpu,core,tsl}.min.js', '../../node_modules/three/LICENSE', '../../node_modules/three/examples/jsm/{loaders/GLTFLoader,libs/meshopt_decoder.module,utils/BufferGeometryUtils,utils/SkeletonUtils,controls/OrbitControls}.js'], { query: '?raw', import: 'default' });
  return (path, isTheirs) => { const get = isTheirs ? theirs[`../../node_modules/three/${path}`] : ours[path]; if (!get) throw new Error(`web pack: ${path} is not in this build`); return get(); };
}
async function onDisk(three) {
  const node = 'node:fs/promises', { readFile, access } = await import(/* @vite-ignore */ node), folder = (at) => new URL(`${at}`.replace(/\/*$/, '/'), import.meta.url);
  const places = [three && (/^[a-z]:[\\/]|^\//i.test(three) ? `file:///${`${three}`.replaceAll('\\', '/').replace(/^\//, '')}` : three), '../../node_modules/three', await (async () => new URL('../', import.meta.resolve('three/webgpu')).href)().catch(() => null)].filter(Boolean).map(folder);
  let home = null; for (const place of places) if (!home && await access(new URL(LIB['three.core.min.js'], place)).then(() => true, () => false)) home = place;
  if (!home) throw new Error('web pack: three.js is not beside these sources; say where its npm package lies: exportWebPack({ ..., three: \'path/to/node_modules/three\' })');
  return (path, isTheirs) => readFile(new URL(path, isTheirs ? home : import.meta.url), 'utf8');
}
