// The island as a surrounding: sky, sun, sand and sea put together, for the app (main.js buildBiome) in the place environment.js buildEnvironment has for the meadow and the desert.

import { BackSide, ClampToEdgeWrapping, Color, DataTexture, DataUtils, Group, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, RGBAFormat, SphereGeometry, Vector3 } from 'three/webgpu';
import { cameraPosition, normalize, positionWorld, uniform } from 'three/tsl';
import { buildSun } from './environment.js';
import { islandMap, makeIslandSampler } from './island.js';
import { LAYERS, buildIslandGround } from './island-ground.js';
import { OpenSky } from './open-sky.js';
import { buildSea } from './sea.js';
import { buildTradeClouds } from './trade-clouds.js';
import { waterSheets } from './water-sheets.js';
import { sunDirectionUniform } from './wind.js';

/** The pictures the ground is made of: key -> [file in assets/ground, whether it is a colour]. */
export const ISLAND_PICTURES = {
  sand: ['coral_sand_albedo.png', true], sandRelief: ['coral_sand_relief.png', false], wet: ['coral_sand_wet_albedo.png', true], wetRelief: ['coral_sand_wet_relief.png', false],
  litter: ['forest_floor_albedo.png', true], litterNormal: ['forest_floor_normal.png', false], shells: ['shell_hash_albedo.png', true], shellRelief: ['shell_hash_relief.png', false],
  cloudSides: ['cumulus_sides.png', false], cloudDepth: ['cumulus_depth.png', false],
};
const GROUND = new Color(0.42, 0.375, 0.295); // what the ground round a plant throws back: sand with litter on it
export const BRIGHT_DAY = 1.06;               // how much stronger the sun is here than over the desert: with it and the sky's light, sand comes out as pale as photographs show it

/** The island as grass.js asks for its ground: tufts in the green places, in clumps, none on the beach. */
export const tuftsOn = (sampler) => ({ R: sampler.R, heightAt: sampler.heightAt, rocknessAt: (x, z) => { const d = sampler.shoreAt(x, z); return d < 7.5 ? 1 : 1 - Math.min(1, sampler.greenAt(x, z, d) * (0.45 + 1.1 * sampler.noise(x, z, 4.3, 31)) + 0.12 * sampler.noise(x, z, 1.7, 32)); } });

function mapTexture(sampler) {
  const { data, size } = islandMap(sampler), half = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) half[i] = DataUtils.toHalfFloat(data[i]);
  const t = new DataTexture(half, size, size, RGBAFormat, HalfFloatType); t.name = 'island map'; t.wrapS = t.wrapT = ClampToEdgeWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/**
 * @param {object} o
 * @param {number} o.seed
 * @param {Vector3} o.sunDirection  the way to it
 * @param {import('three').DirectionalLight} o.lamp  what stands for it: its strength gives sky and clouds theirs
 * @param {number} [o.fill=1]  the strength of the hemisphere light that takes openLight's colours: with it, it sheds what the sky one sees sheds, no less, or every side turned from the sun is black
 * @param {Record<keyof typeof ISLAND_PICTURES, import('three').Texture>} o.pictures
 * @returns {{ group, sampler, terrain, sea, sky, fog: Color, openLight: { sky: Color, ground: Color, strength: number }, follow(sun: Vector3): void }}
 *   as buildEnvironment does; `follow` after every move of the sun and change of its lamp, `fog` (the colour of the horizon) changes with it
 */
export function buildIslandScene({ seed = 1, sunDirection, lamp, fill = 1, pictures }) {
  const group = new Group(), sampler = makeIslandSampler(seed), map = mapTexture(sampler), sheets = waterSheets(), sky = new OpenSky(); group.name = 'environment';
  const openLight = { sky: new Color(), ground: GROUND.clone(), strength: BRIGHT_DAY }, shed = { sun: uniform(new Color()), sky: uniform(new Color()) };
  // (a third of the sky's light comes from clouds and haze, which are white: so it has twice as much blue as red, as measured skies have, and not three times)
  const white = new Color(), follow = (sun) => { sky.set(sun, lamp.intensity); const s = shed.sky.value.copy(sky.shed()); s.lerp(white.setScalar(s.r * 0.2126 + s.g * 0.7152 + s.b * 0.0722), 0.33).multiplyScalar(Math.PI); shed.sun.value.copy(lamp.color).multiplyScalar(lamp.intensity); openLight.sky.copy(shed.sky.value).multiplyScalar(1 / fill); };
  follow((sunDirection ?? new Vector3(0.5, 0.5, 0.5)).clone().normalize());

  // (pure background: it never stands before anything; coloured by the way one looks, not by where the dome is)
  const dome = new Mesh(new SphereGeometry(850, 24, 12), new MeshBasicNodeMaterial({ side: BackSide, fog: false, depthWrite: false })); dome.name = 'sky'; dome.renderOrder = -1; dome.frustumCulled = false;
  dome.material.colorNode = sky.at(normalize(positionWorld.sub(cameraPosition)));
  const terrain = buildIslandGround({ sampler, map, sheets, sky, pictures }), sea = buildSea({ sampler, map, sheets, sky, sand: pictures.sand, sandSide: LAYERS.coral_sand });
  group.add(dome, terrain, sea, buildSun(0xfff6dc, sunDirection));
  if (pictures.cloudSides && pictures.cloudDepth) group.add(buildTradeClouds({ seed, sides: pictures.cloudSides, depth: pictures.cloudDepth, sky, sun: sunDirectionUniform, light: shed }));
  terrain.geometry.addEventListener('dispose', () => { map.dispose(); sky.dispose(); }); // (both belong to this island)
  return { group, sampler, terrain, sea, sky: dome, fog: sky.low.value, openLight, follow };
}
