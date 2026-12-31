// SeedThree plants in three.js, their far level drawn as the octahedral impostor it was baked as.
//
// This one file is all it takes. It needs three's WebGPURenderer and nothing of SeedThree:
//
//   import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
//   import { impostorPlugin, impostorForest } from './impostor-loader.js';
//
//   const loader = new GLTFLoader();
//   loader.register(impostorPlugin);
//   const { scene: plant } = await loader.loadAsync('White_Oak.glb');
//   scene.add(plant);                              // a THREE.LOD: real leaves near, the impostor far
//
//   const forest = impostorForest(plant, 2000);    // an InstancedMesh: many plants, one draw call
//   for (let i = 0; i < 2000; i++) forest.setMatrixAt(i, matrix);
//   scene.add(forest);
//
// What a SeedThree .glb holds: the levels as sibling nodes White_Oak_LOD0, White_Oak_LOD1 ..., the last one two crossed
// cards for programs that know no better, and on the first card's material the extension SEEDTHREE_impostor: the plant
// pictured from grid x grid directions over the hemisphere above it, in two atlases, and the numbers it is drawn with (every
// field is described in SeedThree's docs/engine-export.md). GLTFLoader alone would show all levels at once, and the cards.
//
// How the impostor is drawn: one quad (two triangles) that faces the camera. Of the three pictures taken nearest to the
// camera's direction each pixel shows one, picked with a chance that grows with its weight, so that no picture ever swaps for
// another while the camera moves. The height stored with each texel moves the picture along the view ray onto the plant's
// surface (parallax) and gives the pixel its depth and its place in the shadow map. The normals are the plant's own, so the
// scene's lights light it, and light shines through its leaves. Coverage decides texel by texel what is drawn, so a thin
// crown stays a speckle of the right density at every distance instead of fading or closing up.
//
// Plants of few, clear limbs (a Joshua tree, a cactus) say so in their file (`limbs`). There each ray is followed through the
// picture's heights to the limb it meets, and the three pictures vote instead of taking turns.

import {
  AddEquation, BufferAttribute, BufferGeometry, Box3, ClampToEdgeWrapping, Color, CustomBlending, DoubleSide, InstancedInterleavedBuffer, InstancedMesh,
  InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, LOD, Matrix4, MaxEquation, Mesh, MeshSSSNodeMaterial, NoColorSpace, OneFactor,
  Sphere, SRGBColorSpace, Vector3, WebGLCoordinateSystem, ZeroFactor,
} from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, attribute, cameraFar, cameraNear, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix,
  clamp, cross, dFdx, dFdy, diffuseColor, dot, exp2, float, floor, hash, interleavedGradientNoise, length, lightPosition, lightShadowMatrix,
  lightTargetPosition, log2, max, min, mix, modelWorldMatrix, modelWorldMatrixInverse, normalMap, normalView,
  normalViewGeometry, normalize, positionPrevious, positionView, positionViewDirection, screenCoordinate, select, smoothstep, sqrt, step, texture, uint, uniform, uv,
  varying, varyingProperty, vec2, vec3, vec4, vertexColor, vertexIndex, viewZToLogarithmicDepth,
} from 'three/tsl';

const EXTENSION = 'SEEDTHREE_impostor', SNOW = 'SEEDTHREE_snow';

/** Snow on every loaded impostor, 0 to 1 (as white as after a heavy fall), for a scene whose weather has some. */
export const impostorSnow = /*@__PURE__*/ uniform(0);

/** The GLTFLoader plugin: loader.register(impostorPlugin). */
export const impostorPlugin = (parser) => ({
  name: EXTENSION,

  async afterRoot({ scenes }) {
    const { json, associations } = parser, picture = (t) => t && parser.getDependency('texture', t.index);
    const cards = [], leaves = [], parents = new Map(); // meshes and what their materials say; the levels under one parent, by plant
    const snowy = []; // nodes, and where snow comes to rest on them
    for (const scene of scenes) scene.traverse((o) => {
      const extensions = o.isMesh && json.materials?.[associations.get(o.material)?.materials]?.extensions;
      if (extensions?.[EXTENSION]) cards.push([o, extensions[EXTENSION]]);
      else if (extensions?.KHR_materials_diffuse_transmission) leaves.push([o, extensions.KHR_materials_diffuse_transmission]);
      const snow = json.nodes?.[associations.get(o)?.nodes]?.extensions?.[SNOW];
      if (snow) snowy.push([o, snow]);
      const [, plant, rank] = /^(.*)_LOD(\d+)$/.exec(o.userData.name ?? o.name) ?? [];
      if (!plant) return;
      const levels = parents.get(o.parent) ?? parents.set(o.parent, {}).get(o.parent);
      (levels[plant] ??= [])[rank] = o;
    });

    const distances = new Map(); // level -> the switch distances its file gives
    for (const [{ parent: level }, data] of cards) {
      const [albedo, normalDepth] = await Promise.all([data.albedoTexture, data.normalDepthTexture].map(picture));
      level.clear();
      level.add(impostorMesh(impostorMaterial(albedo, normalDepth, data), data));
      distances.set(level, data.distances);
    }
    // For a scene with snow of its own: mesh.userData.snowSeats(), the points (x y z, in the mesh's space) where it comes to rest,
    // none on a mesh whose neighbours hold it all; userData.snowSoft on leaves. (Object3D.clone() leaves functions behind.)
    for (const [node, { seats, soft }] of snowy) {
      let points = seats === undefined ? new Float32Array(0) : (await parser.getDependency('accessor', seats)).array;
      node.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const own = points; points = new Float32Array(0); // (a node of several materials: the first of them tells for all)
        mesh.userData.snowSeats = () => own;
        if (soft) mesh.userData.snowSoft = true;
      });
    }

    const made = new Map();
    for (const [mesh, light] of leaves) {
      if (!mesh.parent) continue; // (the second of the crossed cards)
      if (mesh.material.userData.byShare) mesh.userData.snowSoft = true; // (no cut tells a scene's snow that these are leaves)
      if (!made.has(mesh.material)) made.set(mesh.material, leafMaterial(mesh.material, light, await picture(light.diffuseTransmissionColorTexture), cards[0]?.[1]));
      mesh.material = made.get(mesh.material);
    }

    for (const [parent, plants] of parents) for (const [name, list] of Object.entries(plants)) {
      const levels = list.filter(Boolean);
      if (levels.length < 2) continue;
      const lod = new PlantLOD();
      lod.name = name;
      const at = distances.get(levels[levels.length - 1]) ?? distancesFromCoverage(levels);
      levels.forEach((level, i) => (at[i] === at[i + 1] ? level.removeFromParent() : lod.addLevel(level, at[i], 0.05))); // (never drawn: left out)
      lod.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      parent.add(lod);
    }
  },
});

/**
 * `count` copies of a loaded plant's impostor in one draw call. Place each with setMatrixAt(i, matrix): its foot, a turn and
 * one size for all directions; then instanceMatrix.needsUpdate = true. Nothing is culled: to draw only the plants in view,
 * put those first and set `count`.
 * @param {Object3D} plant  what the loader returned (or any part of it that holds the impostor)
 */
export function impostorForest(plant, count) {
  let one = null;
  plant.traverse((o) => { if (SOURCE.has(o.material)) one ??= o.material; });
  if (!one) throw new Error('impostorForest: this object holds no SeedThree impostor');
  const { albedo, normalDepth, data } = SOURCE.get(one);
  return impostorMesh(impostorMaterial(albedo, normalDepth, data, true), data, count);
}

// three picks a LOD's level anew whenever it draws the scene, also from a light's camera for its shadow map: the shadow
// under a near plant came from whatever level the sun would see. The level the viewer sees casts it.
class PlantLOD extends LOD {
  update(camera) {
    let scene = this;
    while (scene.parent) scene = scene.parent;
    if (!scene.overrideMaterial?.isShadowPassMaterial) super.update(camera);
  }
}

// Files without distances: from the share of the screen (MSFT_lod) at which each level ends, for a lens of 50 degrees.
function distancesFromCoverage(levels) {
  const height = new Box3().setFromObject(levels[0]).getSize(new Vector3()).y, share = levels[0].userData.MSFT_screencoverage ?? [];
  return levels.map((_, i) => (i ? height / (2 * Math.tan(Math.PI * 25 / 180) * Math.sqrt(share[i - 1] ?? 0.08 / 9 ** i)) : 0));
}

// ---- the leaves of the nearer levels ---------------------------------------------

// Light through a leaf (three's subsurface model): brightest with the sun behind it, a little of it on every side.
// `crown` { glow, gloss, leafy }: and how a crown's leaves light each other. `glow`: what the sunlit ones throw on the others from
// every side, a share of the sun's light before any shadow (beside 0.43 of a leaf's own colour, which they throw back); `leafy`: the share of leaf in what is drawn. `gloss(L, V)`: the
// share of the mirror light left: a leaf shows it only from the side the lamp shines on, though its shading is the crown's. Without: many leaves seen as one.
function shineThrough(mat, color, { ambient = 0.16, distortion = 0.3, power = 6, scale = 3 } = {}, crown = null) {
  mat.crown = crown;
  mat.thicknessColorNode = color;
  mat.thicknessAmbientNode = uniform(ambient);
  mat.thicknessDistortionNode = uniform(distortion);
  mat.thicknessPowerNode = uniform(power);
  mat.thicknessScaleNode = uniform(scale);
  mat.thicknessAttenuationNode = float(1);
}

class LeafMaterial extends MeshSSSNodeMaterial {
  setupLightingModel(builder) {
    const model = super.setupLightingModel(builder), { crown } = this;
    if (!crown) return model;
    const direct = model.direct.bind(model);
    model.direct = (light, b) => {
      const { reflectedLight, lightDirection, lightColor, lightNode } = light, mirror = reflectedLight.directSpecular;
      const share = crown.gloss ? crown.gloss(lightDirection, positionViewDirection) : crown.leafy?.oneMinus() ?? null;
      direct({ ...light, reflectedLight: { ...reflectedLight, directSpecular: { addAssign: (l) => share && mirror.addAssign(l.mul(share)) } } }, b);
      if (!crown.gloss) mirror.addAssign(lightColor.mul(mirrorOfMany(lightDirection, positionViewDirection)).mul(crown.leafy ?? 1));
      const sun = lightNode?.light?.isDirectionalLight ? lightNode.baseColorNode ?? lightNode.colorNode : null;
      if (sun) reflectedLight.directDiffuse.addAssign(sun.mul(diffuseColor.rgb.mul(0.43).add(uniform(new Color(...crown.glow)))).mul(diffuseColor.rgb).div(Math.PI).mul(crown.leafy ?? 1));
    };
    return model;
  }
}
// The mirror light of leaves of every lean seen as one (twig cards, the impostor), a factor on the lamp's light: spread evenly over the lit side of the
// crown (by its one round normal it would gather in a white patch). And the share of it that one leaf shows.
const mirrorOfMany = (L, V) => sqrt(clamp(dot(L, V), -1, 1).add(1).div(2)).oneMinus().pow(5).mul(0.96).add(0.04).div(4 * Math.PI).mul(clamp(dot(normalView, L).mul(2).add(0.5), 0, 1));
const glossOfOne = (L, V) => { const face = normalize(cross(dFdx(positionView), dFdy(positionView))); return smoothstep(0, 0.04, dot(face, L).mul(dot(face, V))); };

// GLTFLoader leaves out the light that comes through a leaf (KHR_materials_diffuse_transmission). And it turns the normals
// round on the back of a double-sided face, which is wrong for leaf cards: theirs are the crown's, bent outward, for both
// sides; turned round, every second leaf faces into the crown and goes black. (Leaves that are real blades do turn.)
export function leafMaterial(from, light, picture, { translucency, crownGlow, center = [0, 0, 0] } = {}) {
  const { map, color, normalMap: relief, normalScale, roughnessMap, roughness, metalness, vertexColors, alphaTest, side, name } = from;
  const mat = new LeafMaterial({ map, color, normalMap: relief, normalScale, roughnessMap, roughness, metalness, vertexColors, alphaTest, side, name });
  const { alphaCutoffs: cuts, alphaShadow = 1, alphaHaze: haze, tone: curve, shadowFloor, lightThrough: own, byShare: share } = from.userData;
  // cards that picture whole twigs shade each other less than the leaves they stand for: a tone, as the impostor has one
  const tone = curve ? Fn((_, builder) => toneFrom(normalize(cameraPosition.sub(modelWorldMatrix.mul(vec4(...center, 1)).xyz)), curve, builder))() : float(1);
  const { diffuseTransmissionFactor: part = 0, diffuseTransmissionColorFactor: tint = [1, 1, 1] } = light;
  // (0.7: the leaves' mean thickness. Leaves unlike a broad leaf bring numbers of their own, dimmed where they stand in the dark.)
  let through = uniform(own ? new Color(...own.color) : new Color(...tint).multiplyScalar(part * 0.7)).mul(tone);
  if (own && vertexColors) through = through.mul(vertexColor().g);
  shineThrough(mat, picture ? texture(picture).rgb.mul(through) : through, own ?? translucency, !own && crownGlow ? { glow: crownGlow, gloss: curve ? null : glossOfOne } : null);
  if (shadowFloor != null) floorShadow(mat, shadowFloor);
  if (alphaTest > 0) mat.normalNode = normalize(relief ? normalViewGeometry.add(normalMap(texture(relief), vec2(1, -1)).sub(normalView).mul(0.9)) : normalViewGeometry); // (glTF's normal maps point their green up the picture, and v runs down it)
  if (share && map) return drawnByShare(mat, map, share, alphaTest || 0.4, tone);
  if (!cuts) return mat;
  // Far away a texel of the mipmaps is a share of leaf and gap. Each level has a cut of its own, which leaves as much leaf as
  // there is up close: one for all would close dense cards up and empty sparse ones.
  const at = uv().mul(vec2(map.image.width, map.image.height)), level = log2(max(length(dFdx(at)), length(dFdy(at))).max(1e-6));
  const lod = clamp(level, 0, cuts.length - 1), texel = texture(map).level(lod);
  let cut = piecewise(lod, [...cuts.keys()], cuts);
  mat.maskShadowNode = texel.a.greaterThan(cut.mul(alphaShadow));
  if (haze) cut = mix(cut, cut.mul(mix(uniform(haze.low), uniform(haze.high), interleavedGradientNoise(screenCoordinate.xy))), clamp(level.sub(haze.level), 0, 1));
  mat.colorNode = vec4(texel.rgb.mul(uniform(color)).mul(tone), 1);
  mat.opacityNode = texel.a;
  mat.alphaTestNode = cut;
  mat.alphaTest = 0.01; // (the shadow pass reads this number besides; above 0, so that it still says: a cut-out)
  return mat;
}

// 1 while a pass with several samples a pixel is drawn. (Asked at every render: three keeps one shader for a material, whatever
// passes draw it.)
const sampled = /*@__PURE__*/ uniform(0).onRenderUpdate(({ renderer }) => (renderer.currentSamples > 1 ? 1 : 0));

// Needles and spines are thinner than a pixel from a few steps away, and a cut would make solid lobes of them or drop them. So
// from where their picture's texels run together they are drawn by the share of a pixel they cover: over its samples, or, where
// it has one (a shadow map), by a pattern. Each card has a pattern of its own, or the gaps of one would lie over the next one's.
// (The share travels in the colour's alpha, which a canvas with an alpha of its own keeps: the page would shine through every needle. So the
// picture keeps the larger alpha of the two, the 1 of whatever solid stands behind.)
const keepsAlpha = (mat) => Object.assign(mat, { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: ZeroFactor, blendEquationAlpha: MaxEquation, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor });
function drawnByShare(mat, map, times, cutAt, tone) {
  const at = uv().mul(vec2(map.image.width, map.image.height)), fine = smoothstep(1.5, 4, max(length(dFdx(at)), length(dFdy(at))));
  const card = varying(float(vertexIndex.div(uint(4)).mod(uint(61)))).setInterpolation('flat'), pattern = interleavedGradientNoise(screenCoordinate.xy.add(card.mul(5.588238)));
  const texel = texture(map), share = min(texel.a.mul(mix(float(1), float(times), fine)), 1), cut = mix(float(cutAt), pattern.mul(0.94).add(0.03), fine); // (near by the plain alpha at its cut)
  mat.colorNode = vec4(texel.rgb.mul(uniform(mat.color)).mul(tone), 1);
  if (mat.vertexColors) mat.colorNode = mat.colorNode.mul(vec4(vertexColor().rgb, 1));
  mat.alphaTest = 0;
  mat.alphaToCoverage = true; keepsAlpha(mat);
  mat.opacityNode = mix(step(cut, share), share.add(pattern.sub(0.5).mul(2).mul(min(share, share.oneMinus())).mul(fine)), sampled);
  mat.maskNode = share.greaterThan(mix(cut, float(0.03), sampled));
  mat.maskShadowNode = share.greaterThan(cut);
  return mat;
}

// A haze of a crown lets light pass: a shadow never darkens it below this.
export function floorShadow(mat, least) {
  mat.receivedShadowNode = Fn(([shadow]) => mix(uniform(least), float(1), shadow));
}

// ---- the quad and its places ---------------------------------------------------

// The material turns and places each quad by itself (it has to know where the camera stands), so the matrices reach it as
// vertex data, and three, which would move the quads by them as well, must not take them for its own instancing: an
// interleaved attribute is what it passes over, while setMatrixAt, getMatrixAt and needsUpdate work on it as ever.
export function impostorMesh(material, { center, radius: r }, count = null) {
  const [x, y, z] = center, geometry = new BufferGeometry();
  const matrices = new InstancedInterleavedBuffer(new Float32Array(16 * (count ?? 1)), 16);
  for (let i = 0; i < matrices.count; i++) new Matrix4().toArray(matrices.array, 16 * i);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([x - r, y - r, z, x + r, y - r, z, x + r, y + r, z, x - r, y + r, z]), 3)); // (for bounds and rays)
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setAttribute('plantX', new InterleavedBufferAttribute(matrices, 4, 0));
  geometry.setAttribute('plantY', new InterleavedBufferAttribute(matrices, 4, 4));
  geometry.setAttribute('plantFoot', new InterleavedBufferAttribute(matrices, 4, 12));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.boundingSphere = new Sphere(new Vector3(x, y, z), r * 1.05);
  const mesh = count === null ? new Mesh(geometry, material) : new InstancedMesh(geometry, material, count);
  if (count !== null) {
    mesh.instanceMatrix = new InterleavedBufferAttribute(matrices, 16, 0);
    mesh.frustumCulled = false;
  }
  mesh.name = 'impostor';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// ---- the layout: which picture is where ------------------------------------------

// The directions above a plant laid out on a square (hemi-octahedral): the horizon along its edge, straight up in its
// middle. y is up. Picture (i, j) was taken from the direction decode(2 i / (grid - 1) - 1, 2 j / (grid - 1) - 1).
const encode = (d) => {
  const s = abs(d.x).add(abs(d.z)).add(max(d.y, 0)).max(1e-6), x = d.x.div(s), z = d.z.div(s);
  return vec2(x.add(z), x.sub(z));
};
const decode = (e) => {
  const x = e.x.add(e.y).mul(0.5), z = e.x.sub(e.y).mul(0.5);
  return normalize(vec3(x, float(1).sub(abs(x)).sub(abs(z)), z));
};
// what lies to the right in the picture taken from f: level with the ground, +x in the picture from straight above
const rightOf = (f) => {
  const l = length(vec2(f.z, f.x));
  return select(l.greaterThan(1e-5), vec3(f.z, 0, f.x.negate()).div(l.max(1e-5)), vec3(1, 0, 0));
};

/**
 * The three pictures around a direction `d` (a TSL vec3 toward the camera, in the plant's own frame): their cells in the
 * grid, and the weights of the first two; the third has the rest. The weights change without a step wherever `d` goes.
 */
export function picturesToward(d, grid) {
  const last = grid.sub(1);
  const at = clamp(encode(d).mul(0.5).add(0.5).mul(last), 0, last);
  const cell = min(floor(at), last.sub(1)), f = at.sub(cell), sum = f.x.add(f.y), beyond = sum.greaterThan(1); // the cell's far triangle
  return {
    a: cell.add(select(beyond, vec2(1, 1), vec2(0, 0))),
    b: cell.add(select(beyond, vec2(0, 1), vec2(1, 0))),
    c: cell.add(select(beyond, vec2(1, 0), vec2(0, 1))),
    wa: select(beyond, sum.sub(1), float(1).sub(sum)),
    wb: select(beyond, float(1).sub(f.x), f.x),
  };
}

// ---- the material ------------------------------------------------------------------

const SOURCE = new WeakMap(); // impostor material -> the atlases and numbers it was made of

// A material whose specular light is dimmed by the node `sheen`, and all light of the sun by `sunShare` (a forest's, below).
class ImpostorMaterial extends LeafMaterial {
  setupLightingModel(builder) {
    const model = super.setupLightingModel(builder), direct = model.direct.bind(model);
    model.direct = (light, b) => {
      const reaching = this.sunShare ? { ...light, lightColor: light.lightColor.mul(this.sunShare) } : light;
      if (!this.sheen) return direct(reaching, b);
      const specular = light.reflectedLight.directSpecular, before = specular.toVar();
      direct(reaching, b);
      specular.assign(mix(before, specular, this.sheen));
    };
    return model;
  }
}

// The scene's sun, as the shader is built: its brightest directional light.
export const sunOf = (builder) => (builder.lightsNode?.getLights() ?? []).filter((l) => l.isDirectionalLight).sort((a, b) => b.intensity - a.intensity)[0];
export const toward = (sun) => (sun ? normalize(lightPosition(sun).sub(lightTargetPosition(sun))) : vec3(0, 1, 0));

// The curve through the points (xs[i], ys[i]), straight between them.
export const piecewise = (x, xs, ys) => ys.slice(1).reduce((y, v, i) => mix(y, uniform(v), clamp(x.sub(xs[i]).div(xs[i + 1] - xs[i]), 0, 1)), uniform(ys[0]));

// The tone: one surface a pixel shades itself less than layers of leaves do. A curve over the cosine between the sun and the
// viewer (direction d), both seen from the plant, measured against the real leaves under a sun and its shadow.
export function toneFrom(d, { cosines, values }, builder) {
  const sun = sunOf(builder);
  return sun ? piecewise(dot(d, toward(sun)), cosines, values) : float(1);
}

// 0 where the sun's shadow map reaches the place `C`, 1 past it.
export function pastShadowMap(sun, C) {
  const own = sun?.castShadow ? sun.shadow.shadowNode : null;
  if (!sun?.castShadow || (own && !own.wide)) return float(0); // (a shadow of the page's own making knows itself how far it reaches; plant.js's fine one lies in a wide one)
  const q = lightShadowMatrix(sun).mul(vec4(C, 1)).xyz.toVar(), edge = min(min(q.x, q.y), min(q.x.oneMinus(), q.y.oneMinus()));
  return max(smoothstep(0, 0.05, edge).oneMinus(), q.z.greaterThan(1).select(1, 0));
}

// The share of the sun that reaches a place in a crown where no shadow map tells: from the side of its ball in the sun (0.8 of it) to
// its far side, darker the denser the crown. `from`: the place from the ball's middle, in radii. (A see-through crown's shadow floor
// holds for this shade as for a shadow it receives.)
export function throughCrown(from, toSun, { opacity = 0.5, shadowFloor = 0 }) {
  const dense = Math.min(1, Math.max(0, (opacity - 0.3) / 0.42));
  return mix(uniform(shadowFloor ?? 0), float(1), mix(uniform(0.25 - 0.17 * dense), float(0.8), smoothstep(uniform(-0.6 + 0.25 * dense), 0.6, dot(from, toSun))));
}

/**
 * The impostor's material. `forest`: of a mesh of many. `ladder`: the plants' nearer levels stand in the same scene and give way to
 * it at the distance the file says, times the plant's size (plant.js): { reach: a factor on the distance, as a uniform; wind(place,
 * leafy, high): how far that place is blown, in the world, `high` above the foot in radii; shaded: true where no shadow map is drawn at all;
 * light(material, leafy, tone): lights it as the nearer levels are lit, `leafy` the share of leaf in a pixel, `tone` what the mirror light is dimmed by (the colour has it already);
 * normals: a picture of its own for them, half as fine, their two numbers as grey pictures, the first below the second. `normalDepth` is then grey
 * as well, the heights, and its alpha is 1 less the light through. (A lossy picture keeps grey as it is and blurs colours; and under a low alpha some
 * browsers round away what lies there) }.
 */
export function impostorMaterial(albedo, normalDepth, data, forest = false, ladder = null) {
  // Files of the first kind (no version) hold the pictures upside down, and their normals and heights went through a canvas
  // that rounded them away wherever little light passes the leaves.
  const { version = 1, grid: perSide, frameSize, opacity = 0.5, coverGain = 1, tone, shadowFloor, distances = [0], limbs = false } = data;
  const { roughness = 0.85, farRoughness = Math.min(1, Math.sqrt(roughness ** 2 + 0.45)), transmission = [0.79, 1.17, 0.45] } = data;

  // Plain mipmaps serve: a texel of level n averages 2^n x 2^n texels of one picture as long as those are no more than a
  // picture is wide, so reading stops one level before that, and half a texel inside the picture's edge.
  const apart = ladder?.normals ?? null;
  for (const t of [albedo, normalDepth, apart].filter(Boolean)) {
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 1;
    t.colorSpace = t === albedo ? SRGBColorSpace : NoColorSpace;
  }

  const grid = uniform(perSide), frame = uniform(frameSize), deepest = uniform(Math.log2(frameSize) - 1), last = grid.sub(1);
  const center = uniform(new Vector3(...data.center)), radius = uniform(data.radius);
  const switchAt = uniform(distances.at(-1)), gain = uniform(coverGain);
  const mat = new ImpostorMaterial({ side: DoubleSide, metalness: 0 });
  mat.name = 'impostor';

  // per quad, the same at its four corners but for the pictures' coordinates
  const vA = varyingProperty('vec4', 'vPictureA'), vB = varyingProperty('vec4', 'vPictureB'), vC = varyingProperty('vec4', 'vPictureC'); // uv, parallax
  const vCellsAB = varyingProperty('vec4', 'vCellsAB'), vCellC = varyingProperty('vec4', 'vCellC'); // cells a, b; cell c, weights of a, b
  const vX = varyingProperty('vec3', 'vPlantX'), vY = varyingProperty('vec3', 'vPlantY'), vBall = varyingProperty('vec4', 'vPlantBall'); // its axes; centre, radius
  const vOwn = varyingProperty('vec4', 'vPlantOwn'); // coverage gain, mip bias, tone, share past the shadow map

  // a vector of the plant's own frame in the world, and back
  const axes = (x, y) => {
    const z = cross(x, y);
    return { out: (v) => x.mul(v.x).add(y.mul(v.y)).add(z.mul(v.z)), into: (v) => vec3(dot(v, x), dot(v, y), dot(v, z)) };
  };

  mat.positionNode = Fn((_, builder) => {
    const column = (name) => modelWorldMatrix.mul(vec4(attribute(name, 'vec4').xyz, 0)).xyz, shown = attribute('plantFoot', 'vec4').w; // (1; 0 leaves this one out)
    const X = column('plantX').toVar(), size = length(X).toVar();
    const x = X.div(size).toVar(), y = normalize(column('plantY')).toVar(), { out, into } = axes(x, y);
    const foot = modelWorldMatrix.mul(vec4(attribute('plantFoot', 'vec4').xyz, 1)).xyz;
    const C = foot.add(out(center).mul(size)).toVar(), R = radius.mul(size).toVar();

    // the quad stands before the camera that draws it: the viewer's, or a light's own when it draws its shadow map
    const parallel = cameraProjectionMatrix.element(3).w; // 1 orthographic, 0 perspective
    const back = normalize(cameraWorldMatrix.element(2).xyz);
    const d = normalize(mix(cameraPosition.sub(C), back, parallel)).toVar();
    const l = length(vec2(d.z, d.x));
    const right = select(l.greaterThan(1e-4), vec3(d.z, 0, d.x.negate()).div(l.max(1e-4)), normalize(cameraWorldMatrix.element(0).xyz)).toVar();
    const corner = uv().mul(2).sub(1);
    const P = C.add(right.mul(corner.x).add(cross(d, right).mul(corner.y)).mul(R.mul(1.02)).mul(shown)).toVar();

    // where this corner's ray meets each picture's plane, and how far the picture shifts per unit of height
    const { a, b, c, wa, wb } = picturesToward(into(d), grid);
    const eye = mix(cameraPosition, P, parallel), ray = mix(P.sub(cameraPosition), back.negate(), parallel).toVar(), toEye = normalize(ray).negate().toVar();
    const onto = (cell) => {
      const f = decode(cell.div(last).mul(2).sub(1)), r = rightOf(f), F = out(f), S = out(r), U = out(cross(f, r));
      const hit = eye.add(ray.mul(dot(C.sub(eye), F).div(dot(ray, F).min(-1e-5)))).sub(C);
      return vec4(vec2(dot(hit, S), dot(hit, U)).div(R.mul(2)).add(0.5), vec2(dot(toEye, S), dot(toEye, U)).div(dot(toEye, F).max(0.05)));
    };
    vA.assign(onto(a));
    vB.assign(onto(b));
    vC.assign(onto(c));
    vCellsAB.assign(vec4(a, b));
    vCellC.assign(vec4(c, wa, wb));
    vX.assign(x);
    vY.assign(y);
    vBall.assign(vec4(C, R));

    // At its switch the impostor has the density of the level it replaces and reads a mip level finer, as mottled as real
    // leaves; both ease off over the next quarter of the distance. (Its shadow stays the plant's.)
    const sun = sunOf(builder), shadowMap = builder.material.isShadowPassMaterial === true;
    const away = length(cameraPosition.sub(C)), past = shadowMap ? float(1) : smoothstep(switchAt, switchAt.mul(1.25), ladder ? away.mul(ladder.reach).div(size) : away);
    const toned = tone ? toneFrom(d, tone, builder) : float(1);
    // A forest reaches past the sun's shadow map: there the crown's own ball shades its far side instead (0 inside the map).
    const beyond = ladder?.shaded && sun && !sun.castShadow ? float(1) : forest || ladder ? pastShadowMap(sun, C) : float(0);
    vOwn.assign(vec4(forest && !ladder ? 1 : mix(gain, float(1), past), switchAt.greaterThan(0).select(past.oneMinus(), 0), toned, beyond));
    const local = modelWorldMatrixInverse.mul(vec4(P, 1)).xyz.toVar();
    // for a pass that asks how pixels move (temporal antialiasing): the quad turns with the camera, the plant stands still
    if (builder.needsPreviousData?.()) positionPrevious.assign(local);
    return local;
  })();

  // ---- a pixel ----
  const C = vBall.xyz, R = vBall.w, { out } = axes(vX, vY);
  const texels = max(length(dFdx(vA.xy)), length(dFdy(vA.xy))).mul(frame); // of a picture, across one pixel
  const lod = clamp(log2(texels.max(1e-6)).sub(vOwn.y), 0, deepest).toVar();
  const inset = exp2(lod).mul(0.5).div(frame);
  const spot = (cell, at) => cell.add(clamp(at, inset, inset.oneMinus())).div(grid); // in the atlas, from its lower left
  const read = (map, at) => texture(map, version > 1 ? vec2(at.x, at.y.oneMinus()) : at).level(lod);
  const depths = (at) => (apart ? read(normalDepth, at).mul(vec4(1, 1, 1, -1)).add(vec4(0, 0, 0, 1)) : read(normalDepth, at)); // z the height, w the light through

  // One of the three pictures, in shares of [0, 1) that follow the atlas's order: a picture leaves and another enters with a
  // share of 0, and no pixel changes its pick.
  const wa = vCellC.z, wb = vCellC.w, wc = float(1).sub(wa).sub(wb);
  const order = (cell) => floor(cell.y.add(0.5)).mul(grid).add(floor(cell.x.add(0.5)));
  const oa = order(vCellsAB.xy), ob = order(vCellsAB.zw), oc = order(vCellC.xy);
  const before = (other, own, w) => select(other.lessThan(own), w, float(0));
  // (Its chance is the cube of its weight: the nearest picture has most of the pixels, or three slightly different ones would
  // always be mixed, a grain on trunks above all.)
  const cubes = [wa, wb, wc].map((w) => w.max(0).pow(3)), whole3 = cubes[0].add(cubes[1]).add(cubes[2]), [ca, cb, cc] = cubes.map((w) => w.div(whole3));
  const fromA = before(ob, oa, cb).add(before(oc, oa, cc)), fromB = before(oa, ob, ca).add(before(oc, ob, cc));
  const dice = hash(screenCoordinate.x.toUint().add(screenCoordinate.y.toUint().mul(uint(8192))));
  const isA = dice.greaterThanEqual(fromA).and(dice.lessThan(fromA.add(ca))), isB = dice.greaterThanEqual(fromB).and(dice.lessThan(fromB.add(cb)));
  // above the picture's plane, over [-1, 1] radius; what a first file lost is guessed, a shallow bulge that faces the viewer
  const kept = (t) => smoothstep(0.02, 0.1, t.w);
  const heightOf = (t) => { const h = t.z.mul(2).sub(1); return version > 1 ? h : mix(float(0.15), h, kept(t)); };

  // Among many leaves one step along the ray finds one. A limb a few texels wide that stands off the picture's plane it would
  // walk past: there the ray is followed through the heights, nearest first, to the first surface it meets, from the front, or
  // from the side as long as it is no deeper behind the front than a limb is thick.
  const STEPS = 12, LIMB = 0.03;
  const follow = Fn(([cell, from, slope]) => {
    const at = vec2(from.add(slope.mul(heightOf(depths(spot(cell, from))).mul(0.5)))).toVar();
    Loop(STEPS, ({ i }) => {
      const h = float(0.5).sub(float(i).add(0.5).div(STEPS)).toVar(), q = spot(cell, from.add(slope.mul(h))).toVar();
      const front = heightOf(depths(q)).mul(0.5).toVar();
      If(read(albedo, q).w.greaterThan(0.25).and(h.lessThan(front.add(0.5 / STEPS))).and(h.greaterThan(front.sub(LIMB))), () => {
        at.assign(from.add(slope.mul(clamp(front, h.sub(0.5 / STEPS), h.add(0.5 / STEPS)))));
        Break();
      });
    });
    return at;
  });

  // what one picture shows at this pixel
  const look = (which, seen) => {
    const cell = floor(which.add(0.5)).toVar(), facing = decode(cell.div(last).mul(2).sub(1)).toVar(), side = rightOf(facing).toVar(), rise = cross(facing, side).toVar();
    const first = depths(spot(cell, seen.xy)).toVar(), still = (limbs ? follow(cell, seen.xy, seen.zw) : seen.xy.add(seen.zw.mul(heightOf(first).mul(0.5)))).toVar();
    // (in the wind the plant stands somewhere else than in its picture: what is seen here stood so far to the side)
    const stood = ladder?.wind ? out(side.mul(still.x.mul(2).sub(1)).add(rise.mul(still.y.mul(2).sub(1))).add(facing.mul(heightOf(first)))).toVar() : null;
    const blown = stood ? ladder.wind(C.add(stood.mul(R)), smoothstep(0.004, 0.03, first.w), dot(stood, vY).add(center.y.div(radius))).toVar() : null;
    const at = blown ? still.sub(vec2(dot(blown, out(side)), dot(blown, out(rise))).div(R.mul(2))).toVar() : still;
    const here = spot(cell, at).toVar(), color = read(albedo, here).toVar(), nd = depths(here).toVar(), height = heightOf(nd).toVar();
    const own = side.mul(at.x.mul(2).sub(1)).add(rise.mul(at.y.mul(2).sub(1))).add(facing.mul(height)).toVar(); // the surface, in the plant's ball
    const coded = apart ? vec2(...[0, 0.5].map((up) => texture(apart, vec2(here.x, here.y.mul(0.5).add(up).oneMinus())).level(max(lod.sub(1), 0)).x)) : nd.xy;
    const baked = decode(coded.mul(2).sub(1));
    const normal = out(version > 1 ? baked : normalize(mix(facing.add(own).add(vec3(0, 0.3, 0)), baked, kept(nd)))).toVar();
    // each texel has a threshold of its own, and each clump of 4 x 4 (below)
    const texel = floor(here.mul(grid).mul(frame)), clump = floor(texel.div(4));
    return {
      cell, at, color, nd, height, normal, surface: (blown ? C.add(out(own).mul(R)).add(blown) : C.add(out(own).mul(R))).toVar(), up: vec2(out(side).y, out(rise).y),
      threshold: hash(texel.x.toUint().add(texel.y.toUint().mul(uint(4096)))).mul(0.875).add(0.0625).toVar(),
      clumpThreshold: hash(clump.x.toUint().add(clump.y.toUint().mul(uint(1024))).add(uint(0x9e3779b9))),
    };
  };
  // Magnified, the share is sharpened to keep edges crisp.
  const crisp = (a) => clamp(a.sub(0.38).mul(max(float(1).div(texels.max(1e-4)), 1)).add(0.38), 0, 1);
  // Once the rays have been followed, clear limbs stand in the same place in all three pictures: a pixel is the plant's as far
  // as they agree. The nearest picture has by far the most votes, so its leaves show, and the next takes over smoothly.
  const vote = () => {
    const votes = [wa, wb, wc].map((w) => w.max(0).pow(6).toVar()), all = votes[0].add(votes[1]).add(votes[2]);
    const seen = [look(vCellsAB.xy, vA), look(vCellsAB.zw, vB), look(vCellC.xy, vC)];
    const part = votes.map((w, i) => crisp(seen[i].color.w).mul(w).div(all).toVar()), sum = part[0].add(part[1]).add(part[2]).toVar();
    const mean = (of) => of(seen[0]).mul(part[0]).add(of(seen[1]).mul(part[1])).add(of(seen[2]).mul(part[2])).div(sum.max(1e-4));
    // (sums, not branches: what a branch works out first, the others would lack)
    const isFirst = step(max(part[1], part[2]), part[0]).toVar(), isSecond = isFirst.oneMinus().mul(step(part[2], part[1])).toVar(), isThird = isFirst.add(isSecond).oneMinus().toVar();
    const most = (key) => seen[0][key].mul(isFirst).add(seen[1][key].mul(isSecond)).add(seen[2][key].mul(isThird)).toVar();
    return {
      cell: most('cell'), at: most('at'), nd: most('nd'), height: most('height'), surface: most('surface'), up: most('up'), threshold: most('threshold'), clumpThreshold: float(0),
      color: vec4(mean((s) => s.color.xyz), sum).toVar(), normal: normalize(mean((s) => s.normal)).toVar(),
    };
  };
  const { cell, at, color, nd, height, normal, surface, up: upward, threshold, clumpThreshold } = limbs ? vote()
    : look(select(isA, vCellsAB.xy, select(isB, vCellsAB.zw, vCellC.xy)), select(isA, vA, select(isB, vB, vC)));
  const leaf = smoothstep(0.004, 0.03, nd.w).toVar(); // 0 on bark

  // Coverage: the share of a texel the plant fills. Each texel is drawn where its share beats a threshold of its own, so a
  // crown is a speckle that belongs to the plant and moves with it. Magnified, the share is sharpened to keep edges crisp.
  // A gain under 1 takes away whole clumps of 4 x 4 texels, the way a thinner level has gaps between its clusters. Bark is
  // neither diced nor thinned: a trunk one or two texels wide would come apart into dots.
  const share = limbs ? color.w : crisp(color.w);
  // (Sums, no branches: what a branch works out first would be missing everywhere else.)
  const thinned = max(step(clumpThreshold.add(1e-6), vOwn.x), leaf.oneMinus());
  const cover = share.mul(mix(vOwn.x, thinned, step(vOwn.x, 0.9999))).toVar();
  // (Clear limbs, and bark, are covered whole: there the share itself is the alpha, and only the leaves' fringe lets the ground
  // through.)
  const whole = clamp(cover.sub(0.12).mul(1.3), 0, 1), ofLimbs = threshold.mul(0.3).add(0.35);
  const alpha = (limbs ? whole : mix(whole, clamp(cover.sub(threshold).mul(8).add(0.5), 0, 1), leaf)).toVar();

  // Snow lies where nothing stands above: a hand's breadth higher this picture shows sky, or some part far behind.
  const painted = Fn(() => {
    const c = color.xyz.toVar(), up = normal.y.toVar(), soft = leaf.toVar(), h = height.toVar(), wide = R.toVar();
    const step = upward.div(R.mul(2)).toVar(), from = at.toVar(), of = cell.toVar();
    If(impostorSnow.greaterThan(0), () => {
      const over = spot(of, from.add(step.mul(mix(float(0.05), mix(float(0.1), float(0.24), soft), impostorSnow)))).toVar();
      const above = read(albedo, over).w.mul(smoothstep(-0.5, -0.2, heightOf(depths(over)).sub(h).mul(wide)));
      const cap = smoothstep(0.25, 0.6, above).oneMinus().mul(limbs === 'bare' ? smoothstep(0.15, 0.6, up) : smoothstep(-0.3, 0.4, up).mul(0.6).add(0.4)); // (leaves catch it whichever way they turn)
      const dust = smoothstep(0.6, 1, up).mul(impostorSnow).mul(mix(float(0.4), float(0.12), soft));
      c.assign(mix(c, vec3(0.80, 0.83, 0.87), cap.add(dust).min(0.95).mul(impostorSnow.mul(8).min(1))));
    });
    return c;
  })();

  mat.colorNode = vec4(painted.mul(vOwn.z), alpha);
  if (!ladder?.light) mat.sheen = vOwn.z;
  mat.maskNode = alpha.greaterThan(mix(float(0.5), float(0), sampled)); // (over the pixel's samples; where it has one, all or nothing)
  mat.maskShadowNode = cover.greaterThan(limbs ? ofLimbs : mix(ofLimbs, threshold, leaf));
  mat.alphaToCoverage = true; keepsAlpha(mat);
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(normal, 0)).xyz);
  mat.metalnessNode = float(0);
  // a texel of a deeper level averages many leaves' normals: what the filter took from them the roughness gives back
  mat.roughnessNode = sqrt(mix(uniform(roughness ** 2), uniform(farRoughness ** 2), clamp(lod.div(3), 0, 1)));
  const through = uniform(new Color(...transmission)).mul(nd.w).mul(vOwn.z);
  if (ladder?.light) { mat.thicknessColorNode = through; ladder.light(mat, leaf, vOwn.z); }
  else shineThrough(mat, through, data.translucency, data.crownGlow ? { glow: data.crownGlow, leafy: smoothstep(0.004, 0.03, nd.w) } : null);

  // The depth and the place in the shadow map are the surface's, not the quad's. In the shadow map it looks from one step of
  // the 8-bit heights nearer the sun, times the texels a pixel averages.
  mat.depthNode = Fn((_, { renderer, camera }) => {
    const view = cameraViewMatrix.mul(vec4(surface, 1));
    if (renderer.logarithmicDepthBuffer && camera.isPerspectiveCamera) return viewZToLogarithmicDepth(view.z, cameraNear, cameraFar);
    const clip = cameraProjectionMatrix.mul(view), z = clip.z.div(clip.w);
    return renderer.coordinateSystem === WebGLCoordinateSystem ? z.mul(0.5).add(0.5) : z;
  })();
  mat.receivedShadowPositionNode = Fn((_, builder) => surface.add(toward(sunOf(builder)).mul(R.mul(exp2(lod)).div(127.5))))();
  if (shadowFloor != null) floorShadow(mat, shadowFloor);

  if (forest || ladder) mat.sunShare = Fn((_, builder) => mix(float(1), throughCrown(surface.sub(C).div(R), toward(sunOf(builder)), { opacity, shadowFloor }), vOwn.w))(); // (past the shadow map)

  SOURCE.set(mat, { albedo, normalDepth, data });
  return mat;
}
