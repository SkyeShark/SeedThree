// The engine pack: a plant with all that another engine needs to draw it as this app does, far
// impostor included, as files and as one .zip (docs/engine-export.md):
//
//   <name>.glb                         every level, its materials in plain glTF (engine-materials.js),
//                                      the impostor in the extension SEEDTHREE_impostor (export-glb.js)
//   <name>_impostor_albedo.png         the impostor's two atlases once more, for engines that take
//   <name>_impostor_normal_depth.png   them as textures of their own (export-glb.js atlasPNGs)
//   <name>_impostor.json               its layout and every number a shader needs (packJSON)
//   three/  unreal/  godot/            what each engine needs beside them: the repository's engines/ folder,
//                                      for three.js the loader (api/impostor-loader.js), and what several
//                                      engines' shaders include (engines/shared/) in each of their folders
//   <name>.glb.import                  how Godot is to import the .glb: it looks for that beside the file
//
// The pack bakes an impostor of its own from LOD0. Engines build their mipmaps by halving, so its
// atlas is a power of two wide: 16 x 16 views of 128 texels (2048), or of 256 (4096). The tree's own
// impostor stays as it is.

import { zipSync, strToU8 } from 'three/addons/libs/fflate.module.js';
import { atlasPNGs, exportedLevels, exportGLB, impostorFields, switchDistances } from './export-glb.js';
import { engineMaterials } from './engine-materials.js';
import { bakeImpostor, calibrateImpostorCoverage, calibrateImpostorTone, impostorOf } from './impostor.js';
import { frameList } from './impostor-layout.js';
import { freeFullPlant, fullPlant } from './lod-distances.js';
import { windStrength } from './wind.js';

const GRID = 16, FRAME_SIZES = [128, 256];

/**
 * @param {object} o
 * @param {object} o.renderer  the WebGPURenderer the tree draws with; pause its loop while this runs, it is re-targeted
 * @param {THREE.LOD} o.group  the tree, its impostor level baked
 * @param {string} o.name  of the files and the folder in the .zip
 * @param {number} [o.frameSize=128]  texels a view: 128 or 256
 * @param {THREE.Scene} [o.scene]  whose light the impostor's tone is measured under (the one the tree stands in)
 * @param {(share: number) => void} [o.onProgress]  0 to 1
 * @returns {Promise<{ name: string, files: Record<string, Uint8Array>, zip: Uint8Array }>}
 */
export async function exportEnginePack({ renderer, group, name, frameSize = 128, scene = sceneOf(group), onProgress }) {
  if (!FRAME_SIZES.includes(frameSize)) throw new Error(`engine pack: views of ${FRAME_SIZES.join(' or ')} texels, not ${frameSize}`);
  const levels = [...group.levels].sort((a, b) => a.distance - b.distance);
  const { object: old, distance } = levels.find((l) => impostorOf(l.object)), own = impostorOf(old);
  const far = await bakeImpostor(renderer, fullPlant(group), {
    ...own.options, grid: GRID, frameSize,
    // every view is drawn 256 pixels wide and boxed down to its texels, so that a leaf finer than a texel lands as the
    // share of it that it fills: drawn at 128, an apple tree lost an eighth of its leaves, a fir a tenth
    supersample: 256 / frameSize,
    onProgress: (n, of) => onProgress?.((0.2 * n) / of),
  });
  const wind = windStrength.value;
  windStrength.value = 0; // (a swaying crown measures an eighth brighter or darker from one time to the next)
  try {
    // At the switch as dense as the level it takes over from in the file, and as bright under the scene's light. Never
    // thinner than the plant itself, though (minGain): that would cut holes through trunks and boughs.
    const rung = exportedLevels(group).filter(({ object }) => !object.userData.isImpostor).at(-1).object;
    const at = { rung, tree: group, distance, scene, minGain: 1 };
    await calibrateImpostorCoverage(renderer, far, at);
    if (scene) await calibrateImpostorTone(renderer, far, at);
    onProgress?.(0.4);
    const files = await packFiles({ group, far, name });
    onProgress?.(0.95);
    return { name, files, zip: zipPack(name, files) };
  } finally {
    windStrength.value = wind;
    impostorOf(far).dispose(); freeFullPlant(group);
  }
}

function sceneOf(object) {
  let o = object;
  while (o.parent) o = o.parent;
  return o.isScene ? o : null;
}

/** The pack's files, { path: bytes }, from a tree and the impostor level `far` that stands in for its own. */
export async function packFiles({ group, far, name }) {
  const h = impostorOf(far);
  const glb = await exportGLB(group, { far, plainOf: engineMaterials(group) });
  const { albedo, normalDepth } = await atlasPNGs(h);
  const files = {
    [`${name}.glb`]: new Uint8Array(glb),
    [`${name}_impostor_albedo.png`]: albedo,
    [`${name}_impostor_normal_depth.png`]: normalDepth,
    [`${name}_impostor.json`]: strToU8(JSON.stringify(packJSON(h, group, name), null, 1)),
  };
  for (const [path, text] of await engineFiles()) files[path.replace('<name>', name)] = strToU8(text.replaceAll('<name>', name));
  return files;
}

/**
 * <name>_impostor.json: impostorFields (export-glb.js), and
 *   model, albedo, normalDepth  the files beside it
 *   nodes   the level nodes in the .glb that `distances` counts, the impostor's last
 *   views   the direction each view was taken from (unit vectors from the sphere's centre, plant's frame, y up), view
 *           (i, j) at j * grid + i: what `layout` says, to check a shader against
 */
export function packJSON(h, group, name) {
  const nodes = exportedLevels(group).map((l) => l.name);
  return {
    format: 'seedthree-impostor', ...impostorFields(h, switchDistances(group)),
    model: `${name}.glb`, albedo: `${name}_impostor_albedo.png`, normalDepth: `${name}_impostor_normal_depth.png`, nodes,
    views: frameList(h.grid).map((f) => f.dir.map((v) => +v.toFixed(6))),
  };
}

/** The files under one folder of the pack's name (pictures are packed already and only stored). */
export function zipPack(name, files) {
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, data]) => [`${name}/${path}`, [data, { level: /\.png$/.test(path) ? 0 : 6 }]])));
}

/** The folders of the pack that get a copy of engines/shared/: where an engine's shaders include it from. */
const SHARED_IN = ['unity/Shaders', 'unreal/Shaders'];
/** What stays in the repository: Unity's files are written, but nobody has opened them in its editor. */
const NOT_PACKED = ['unity/'];

/**
 * The repository's engines/ folder as [path in the pack, text]: in an app Vite built it travels along, anywhere else it is
 * read from where this file lies. `<name>` in a text or a path stands for the pack's name. `all`: with the engines that are not in the pack.
 */
export async function engineFiles({ all = false } = {}) {
  const inPack = (path) => {
    if (path.endsWith('/api/impostor-loader.js')) return ['three/impostor-loader.js'];
    const file = path.slice(path.lastIndexOf('/engines/') + 9);
    if (file === 'godot/plant.glb.import') return ['<name>.glb.import'];
    return file.startsWith('shared/') ? SHARED_IN.map((folder) => folder + file.slice(6)) : [file];
  };
  const found = import.meta.env
    ? import.meta.glob(['../../engines/**/*', '../api/impostor-loader.js'], { query: '?raw', import: 'default' }) : await onDisk();
  const texts = await Promise.all(Object.entries(found).map(async ([path, read]) => [inPack(path), await read()]));
  return texts.flatMap(([paths, text]) => paths.map((path) => [path, text])).filter(([path]) => all || !NOT_PACKED.some((folder) => path.startsWith(folder)));
}
async function onDisk() {
  const node = 'node:fs/promises', { readdir, readFile } = await import(/* @vite-ignore */ node);
  const here = (path) => new URL(path, import.meta.url), loader = '../api/impostor-loader.js';
  const found = { [loader]: () => readFile(here(loader), 'utf8') };
  for (const e of await readdir(here('../../engines/'), { recursive: true, withFileTypes: true })) {
    const path = `${e.parentPath}/${e.name}`.replaceAll('\\', '/');
    if (e.isFile()) found[path] = () => readFile(path, 'utf8');
  }
  return found;
}
