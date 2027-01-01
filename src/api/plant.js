// SeedThree plants in three.js: a tree, or a wood of any size, with every level of detail, the octahedral impostor, the wind.
//
// This one file is all it takes. It needs three.js r184 or newer with its WebGPURenderer (which draws through WebGL 2 where there
// is no WebGPU) and a plant's .glb out of a SeedThree web pack:
//
//   import { loadPlant, plantForest } from './plant.js';
//
//   const plant = await loadPlant('./White_Oak_seed1.glb', { phone: 'auto' });
//   scene.add(plant);                                          // a THREE.LOD, one unit a metre, y = 0 the ground
//   const wood = plantForest(plant, [{ x: 12, z: -7, turn: 2, size: 0.9 }, ...]);
//   scene.add(wood);
//
// loadPlant(source, { phone, loader })  -> Promise<plant>
//   source   the address of a .glb, or its bytes (ArrayBuffer, Uint8Array)
//   phone    true: for a phone. Where the plant's levels are too heavy for one it has lighter ones of its own there, from the same distances; a wood keeps
//            to fewer triangles. false: for a desk; 'auto' (default): as the device is. Only the levels asked for are read
//   loader   a GLTFLoader of your own, if it has something set (default: a new one)
// plant: a THREE.LOD. Its levels change with the distance, all by themselves, the last is the impostor. Place, turn and scale it as any
//   object; plant.clone() is another one of the same leaves. Beside what a LOD has:
//   plant.wind       { strength: 0.5, speed: 1, heading: Vector3 }; set it whole or in part, as often as you like: plant.wind = { strength: 0 }
//   plant.height, plant.spread   metres, of the plant as it was grown (spread: across the crown)
//   plant.phone      whether it was loaded for a phone
//   plant.dispose()  frees its geometries, pictures and materials (those of its clones and woods too)
// plantForest(plant, places, { budget })  -> wood
//   places   an array, one item a plant: { x, z, y = 0, turn = 0 (radians), size = 1 }, or a THREE.Matrix4 (any turn, one size for all axes)
//   budget   at most so many triangles for the trees near the camera (default 1,500,000; 500,000 on a phone): where a wood
//            is dense, each tree changes to its lighter levels a little nearer, so that it stays below
// wood: an Object3D. Each tree is drawn at the level its distance asks for, instanced: one draw call for each mesh of a level, however
//   many trees, and one for all impostors. It follows the camera by itself. What stands outside the view is drawn as an impostor, so that
//   its shadow stays. wood.count; wood.setPlaces(places); wood.stats -> { levels: trees at each level, triangles }; wood.dispose()
// closeShadow(sun, camera, lookAt, { size })  -> the node it sets as sun.shadow.shadowNode
//   A second shadow map, fine and narrow, round the place that is looked at; `sun`, a DirectionalLight, keeps its own wide one.
//   lookAt: that place, a Vector3 you move (OrbitControls' target); without it, ten metres before the camera.
//
// Good to know. The leaves' edges want `antialias: true` (or a pass with samples). Give the sun's shadow a bias of ten centimetres,
// shadow.bias = -0.1 / (shadow.camera.far - shadow.camera.near), or leaves shade themselves. Fog, tone mapping, environment maps, any
// lamps and shadow types, logarithmic and reversed depth work as for three's own materials.

import {
  BufferAttribute, BufferGeometry, DoubleSide, Frustum, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, LOD, Matrix4, Mesh,
  MeshSSSNodeMaterial, MeshStandardNodeMaterial, Object3D, Quaternion, Sphere, SRGBColorSpace, Vector2, Vector3,
} from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraViewMatrix, clamp, cross, dFdx, dFdy, dot, faceDirection, float, floor, fract, interleavedGradientNoise, length, log2, luminance,
  max, min, mix, modelWorldMatrix, modelWorldMatrixInverse, normalLocal, normalViewGeometry, normalize, positionGeometry, positionPrevious, positionView, positionViewDirection,
  positionWorld, screenCoordinate, sign, sin, smoothstep, sqrt, step, texture, time, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as leafLight from '../core/leaf-light.js';
import * as barks from '../core/bark-layers.js';
import * as deadWood from '../core/bare-wood.js';
import * as shares from '../core/by-share.js';
import * as fineShadow from '../core/close-shadow.js';
import * as impostors from './impostor-loader.js';

// ---- one plant --------------------------------------------------------------------------

export async function loadPlant(source, { phone = 'auto', loader = new GLTFLoader() } = {}) {
  let bytes = source;
  if (typeof source === 'string' || source instanceof URL) {
    const answer = await fetch(source);
    if (!answer.ok) throw new Error(`loadPlant: ${source} does not load (${answer.status})`);
    bytes = await answer.arrayBuffer();
  } else if (ArrayBuffer.isView(source)) bytes = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
  const wanted = (phone === 'auto' ? onPhone() : phone) ? 'phone' : 'full', reader = (parser) => ladderReader(parser, wanted);
  if (!loader.meshoptDecoder) loader.setMeshoptDecoder(MeshoptDecoder);
  loader.register(reader);
  const reading = loader.parseAsync(bytes, ''); // (it asks its plugins for their part before it returns)
  loader.unregister(reader);
  const { scene, parser } = await reading;
  return new Plant(await grow(scene.children, parser, wanted));
}

const onPhone = () => {
  const { userAgentData, userAgent = '', platform = '', maxTouchPoints = 0 } = globalThis.navigator ?? {};
  return !!userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(userAgent) || (/Mac/.test(platform) && maxTouchPoints > 1);
};

const ladderOf = (parser, wanted) => { const { ladders } = parser.json.extensions.SEEDTHREE_plant; return ladders[wanted] ?? ladders.full; };

// A plugin of GLTFLoader's. The file's scene holds the finest level for viewers that know no better; here it gets the levels of one
// ladder. And in the place of three's own reader of instances: a pile of leaves stays a leaf and its places, grow() makes one mesh of it.
const ladderReader = (parser, wanted) => ({
  name: 'EXT_mesh_gpu_instancing',
  beforeRoot() {
    const told = parser.json.extensions?.SEEDTHREE_plant;
    if (!told) throw new Error('loadPlant: this .glb is not out of a SeedThree web pack');
    if (told.version !== 1) throw new Error('loadPlant: this .glb was written for another plant.js; take the one out of its own pack');
    parser.json.scenes = [{ nodes: ladderOf(parser, wanted).levels.map((level) => level.node) }];
    parser.json.scene = 0;
  },
  createNodeMesh(index) {
    const told = parser.json.nodes[index].extensions?.EXT_mesh_gpu_instancing?.attributes;
    if (!told) return null;
    const read = (name) => parser.getDependency('accessor', told[name]);
    return Promise.all([parser.createNodeMesh(index), ...['TRANSLATION', 'ROTATION', 'SCALE', '_LEAF'].map(read)]).then(([mesh, ...places]) => Object.assign(mesh, { places }));
  },
});

/** All that a plant and its woods share: { levels: [{ from, parts: [{ geometry, material(inWood) }], triangles }], impostor, wind, reach, ... } */
async function grow(groups, parser, wanted) {
  const { json, associations } = parser, told = json.extensions.SEEDTHREE_plant, ladder = ladderOf(parser, wanted), picture = (t) => (t ? parser.getDependency('texture', t.index) : null);
  const impostor = { ...told.impostor, ...ladder.impostor, distances: [ladder.impostor.from] }, [albedo, heights, normals] = await Promise.all([impostor.albedoTexture, impostor.heightTexture, impostor.normalTexture].map(picture));
  const made = { impostor, albedo, heights, normals, wind: blowing(), phone: wanted === 'phone', levels: [], textures: new Set([albedo, heights, normals]), materials: new Set(), geometries: new Set() };
  const worn = new Map(); // glTF material (with or without vertex colours) -> what it is made of
  for (const [i, group] of groups.entries()) {
    const parts = [], piles = new Map(), meshes = []; group.updateWorldMatrix(true, true);
    group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const mesh of meshes) {
      const id = associations.get(mesh.material)?.materials, file = json.materials[id], extras = file.extras ?? {}, light = file.extensions?.KHR_materials_diffuse_transmission, key = `${id}${mesh.geometry.hasAttribute('color')}`;
      if (!worn.has(key)) {
        mesh.material.alphaTest = file.alphaMode === 'MASK' ? file.alphaCutoff ?? 0.5 : 0; // (some releases of three lose it where they copy a material)
        const { map, normalMap: relief, roughnessMap } = mesh.material, through = await picture(light?.diffuseTransmissionColorTexture), more = {}, from = { material: mesh.material, extras, light, through, more, cut: mesh.material.alphaTest, inWood: new Map() };
        for (const [name, t] of Object.entries(extras.wood?.pictures ?? {})) { more[name] = await picture(t); if (!/Normal|Roughness/.test(name)) more[name].colorSpace = SRGBColorSpace; }
        for (const t of [map, relief, roughnessMap, through, ...Object.values(more)]) if (t) { t.anisotropy = made.phone ? 4 : 8; made.textures.add(t); }
        worn.set(key, from);
      }
      const from = worn.get(key), material = (inWood) => { if (!from.inWood.has(inWood)) { const m = dress(from, made, inWood); from.inWood.set(inWood, m); made.materials.add(m); } return from.inWood.get(inWood); };
      if (piles.has(key) && mesh.places) piles.get(key).push(mesh);
      else { const own = [mesh]; if (mesh.places) piles.set(key, own); parts.push({ own, extras, material }); }
    }
    for (const part of parts) {
      const { own, extras } = part; part.geometry = own[0].places ? strewn(own, extras) : placed(own[0], extras);
      made.geometries.add(part.geometry); for (const mesh of own) mesh.geometry.dispose();
    }
    made.levels.push({ from: ladder.levels[i].from, parts, triangles: parts.reduce((sum, { geometry }) => sum + geometry.index.count / 3, 0) });
  }
  return Object.assign(made, told.size, { name: told.name });
}

class Plant extends LOD {
  constructor(made = null) {
    super();
    this.drawn = 0;
    if (!made) return; // (clone() fills it)
    this.made = made; this.name = made.name;
    const mesh = (geometry, material) => { const m = new Mesh(geometry, material); m.castShadow = m.receiveShadow = true; return m; };
    for (const { from, parts } of made.levels) { const level = new Object3D(); for (const { geometry, material } of parts) level.add(mesh(geometry, material(false))); this.addLevel(level, from, 0.05); }
    const reach = this.reach = uniform(1), far = farMaterial(made, reach, false), level = new Object3D(), quad = impostors.impostorMesh(far, made.impostor);
    made.materials.add(far); made.geometries.add(quad.geometry); level.add(quad);
    this.addLevel(level, made.impostor.from, 0.05);
  }

  get height() { return this.made.height; }
  get spread() { return this.made.spread; }
  get phone() { return this.made.phone; }
  get wind() { return this.made.wind.dials; }
  set wind(dials) { Object.assign(this.made.wind.dials, dials); }

  /** three calls it before it draws. Distances are as through a lens of 50 degrees, and a plant twice as large changes twice as far off. */
  update(camera) {
    if (inShadowPass(this)) return; // (the level the viewer sees casts the shadow)
    const reach = this.reach.value = reachOf(camera), first = this.drawn < 2; this.drawn++;
    super.update({ matrixWorld: camera.matrixWorld, zoom: this.matrixWorld.getMaxScaleOnAxis() / reach });
    // In the first two pictures every level is drawn, those not asked for as small as a grain at its foot: so all shaders are built at the start, and none in the middle of a walk.
    if (first || this.grains) { this.levels.forEach(({ object }, i) => { const own = i === this.getCurrentLevel(); object.scale.setScalar(own || !first ? 1 : 1e-6); object.visible = own || first; object.updateMatrixWorld(true); }); this.grains = first; }
  }

  raycast(raycaster, hits) { for (const mesh of this.levels[this.getCurrentLevel()]?.object.children ?? []) mesh.raycast(raycaster, hits); return false; } // (the level that is shown, not all of them)
  copy(source) { this.made = source.made; this.reach = source.reach; super.copy(source); this.drawn = 2; for (const { object } of this.levels) object.scale.setScalar(1); return this; }
  dispose() { const { geometries, materials, textures } = this.made; for (const set of [geometries, materials, textures]) { for (const one of set) one.dispose(); set.clear(); } this.removeFromParent(); }
}

const TAN = Math.tan((25 * Math.PI) / 180), inShadowPass = (object) => { while (object.parent) object = object.parent; return !!object.overrideMaterial?.isShadowPassMaterial; };
// How much smaller than through a lens of 50 degrees things look (a factor on their distance). Through a parallel lens they look alike at any distance: then the distance is left out.
const reachOf = (camera) => (camera.isOrthographicCamera ? 1 : 1 / Math.max(1e-6, camera.projectionMatrix.elements[5] * TAN));

/** The impostor's material, for one plant or, `inWood`, for many, with what it has to know of the nearer levels (impostor-loader.js). */
const farMaterial = ({ impostor, albedo, heights, normals, wind }, reach, inWood) => {
  const { sway = 0.9, height, radius, crownGlow, translucency } = impostor;
  return impostors.impostorMaterial(albedo, heights, impostor, inWood, {
    reach, normals, shaded: true,
    light: (mat, leafy, tone) => (crownGlow ? leafLight.shineThrough(mat, undefined, 'many', { leafy, tone }) : leafLight.shineThrough(mat, translucency, null)), // (blades and spines bring light of their own)
    // (its leaves blow as far as the near levels' on the mean, its boughs the less the lower they are)
    wind: (place, leafy, high) => wind.at(place).mul(mix(clamp(high.mul(radius / Math.max(0.1, height * 0.6)), 0, 1).mul(0.45), float(1), leafy).mul(sway)),
  });
};

/**
 * The wind (the app's: SeedThree's src/core/wind.js). It pushes sideways, a twig's tip by up to 0.35 m at strength 1, in two slow waves
 * that run through the crown; and leaves flutter by themselves about where they are held.
 */
function blowing() {
  const strength = uniform(0.5), speed = uniform(1), heading = uniform(new Vector3(0.85, 0, 0.53).normalize()), t = time.mul(speed);
  const dials = { get strength() { return strength.value; }, set strength(v) { strength.value = v; }, get speed() { return speed.value; }, set speed(v) { speed.value = v; }, get heading() { return heading.value; }, set heading(v) { heading.value.copy(v).setY(0).normalize(); } };
  return {
    dials,
    at(place) { const phase = place.x.mul(0.35).add(place.z.mul(0.27)); return heading.mul(sin(t.mul(1.15).add(phase)).mul(0.72).add(sin(t.mul(2.63).add(phase.mul(1.9))).mul(0.28)).mul(strength).mul(0.35)); },
    flutter(own) { const f = t.mul(5.2).add(own.mul(37.7)); return vec3(sin(f), sin(f.mul(1.31)).mul(0.6), sin(f.mul(0.77))).mul(strength).mul(0.05); },
  };
}

// ---- geometry ---------------------------------------------------------------------------
// Whatever way the file packs it (src/core/web-glb.js), a part of a level becomes one mesh in the plant's own space, with
//   position, uv, color    as ever
//   normal   on wood and fruit their own; on leaves the crown's, bent outward from its middle: they are lit as a crown first
//   sway     x how far the wind carries it (1: a twig's tip); y, z the place, x and z, where it is held; w on leaves how far they flutter (m), on
//            wood two numbers in one: the share of the sky it sees, in 255ths, and after the point its radius in decimetres
//   leaf     x, y, z the way the leaf itself faces; w its thickness (0.4 to 1, 0 on fruit); on a flower z how open it lies to the sky, w a number of its own
//   plane    on whole shoots pictured on one bent card: the way the card faces altogether (seen on its edge it thins out)
//   aJoin, aDead, aCover   on wood, as src/core/bark-layers.js reads them

const floats = (a) => { const out = new Float32Array(a.count * a.itemSize); for (let i = 0, k = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[k++] = a.getComponent(i, c); return out; };
const geometryOf = (lists, index) => {
  const g = new BufferGeometry();
  for (const [name, list, size] of lists) if (list) g.setAttribute(name, new BufferAttribute(list, size));
  g.setIndex(new BufferAttribute(index, 1)); g.computeBoundingSphere();
  return g;
};
/** The crown's own normals: from its middle outward and somewhat up (none looks at the ground, or the lower crown would be black). */
function crownNormals(position, { center: [cx, cy, cz] }) {
  const out = new Float32Array(position.length);
  for (let i = 0; i < out.length; i += 3) { const x = position[i] - cx, y = position[i + 1] - cy, z = position[i + 2] - cz, l = Math.hypot(x, y, z) || 1, up = y / l + 0.45, k = 1 / Math.hypot(x / l, up, z / l); out[i] = (x / l) * k; out[i + 1] = up * k; out[i + 2] = (z / l) * k; }
  return out;
}

/** A mesh as it lies in the file: whole numbers over the box it fills. */
function placed(mesh, { leaf: crown, petals: flower, wood }) {
  const { position: p, normal: n, uv: u, color, _sway: s, _join, _dead, _cover } = mesh.geometry.attributes, m = mesh.matrixWorld.elements, wide = m[0], position = floats(p), own = floats(n), sway = new Float32Array(p.count * 4), leaf = crown || flower ? new Float32Array(p.count * 4) : null;
  for (let i = 0; i < p.count; i++) {
    for (let c = 0; c < 3; c++) position[i * 3 + c] = position[i * 3 + c] * wide + m[12 + c];
    sway[i * 4] = s.getX(i) * 2; sway[i * 4 + 1] = position[i * 3]; sway[i * 4 + 2] = position[i * 3 + 2]; sway[i * 4 + 3] = wood ? Math.round(s.getY(i) * 255) + 0.99 * s.getZ(i) : s.getY(i);
    if (leaf) { for (let c = 0; c < 3; c++) leaf[i * 4 + c] = own[i * 3 + c]; if (flower) leaf[i * 4 + 2] = s.getW(i); leaf[i * 4 + 3] = s.getZ(i); }
  }
  const { array } = mesh.geometry.index, normal = crown && !crown.domed ? crownNormals(position, crown) : own;
  const own3 = (name, a) => [name, wood && a && floats(a), 3];
  return geometryOf([['position', position, 3], ['normal', normal, 3], ['uv', u && floats(u), 2], ['color', color && floats(color), color?.itemSize], ['sway', sway, 4], ['leaf', leaf, 4], ['plane', crown?.edge && own, 3], own3('aJoin', _join), own3('aDead', _dead), own3('aCover', _cover)], p.count > 65535 ? Uint32Array.from(array) : Uint16Array.from(array));
}

/** Piles of one material, each a piece (a leaf, a card with a twig's picture, a flower) and its places: one mesh of them all. */
function strewn(piles, { leaf: crown, petals: flower, wood }) {
  const sum = (of) => piles.reduce((n, { geometry, places }) => n + of(geometry) * places[0].count, 0), total = sum((g) => g.attributes.position.count);
  const position = new Float32Array(total * 3), own = new Float32Array(total * 3), uvs = new Float32Array(total * 2), sway = new Float32Array(total * 4), leaf = new Float32Array(total * 4), plane = crown?.edge && new Float32Array(total * 3), index = new (total > 65535 ? Uint32Array : Uint16Array)(sum((g) => g.index.count));
  const at = new Vector3(), size = new Vector3(), turn = new Quaternion(), v = new Vector3(); let k = 0, c = 0;
  for (const { geometry, places: [T, Q, S, L] } of piles) {
    const { position: p, normal: n, uv: u, _sway: s } = geometry.attributes, { array } = geometry.index;
    for (let i = 0; i < T.count; i++) {
      at.fromBufferAttribute(T, i); turn.fromBufferAttribute(Q, i).normalize(); size.fromBufferAttribute(S, i);
      const thick = L.getX(i), blown = L.getY(i) * 2, more = L.getZ(i), flutter = more * 2 * Math.min(1, (2.5 * blown) / Math.max(1e-6, size.y)) * thick * size.y; // (a twig that stands still has still leaves)
      for (let j = 0; j < array.length; j++) index[c++] = array[j] + k;
      for (let j = 0; j < p.count; j++, k++) {
        v.fromBufferAttribute(p, j); const high = Math.max(0, v.y); v.multiply(size).applyQuaternion(turn).add(at).toArray(position, k * 3);
        v.fromBufferAttribute(n, j).divide(size).applyQuaternion(turn).normalize().toArray(own, k * 3); leaf[k * 4] = v.x; leaf[k * 4 + 1] = v.y; leaf[k * 4 + 2] = flower ? s.getW(j) : v.z; leaf[k * 4 + 3] = thick;
        if (plane) v.set(0, 0, 1).applyQuaternion(turn).toArray(plane, k * 3);
        if (u) { uvs[k * 2] = u.getX(j); uvs[k * 2 + 1] = u.getY(j); }
        sway[k * 4] = flower ? blown * (1 + more * (high * size.y) ** 2) : blown; sway[k * 4 + 1] = at.x; sway[k * 4 + 2] = at.z; sway[k * 4 + 3] = crown ? flutter * high : wood ? 255.99 : 1;
      }
    }
  }
  return geometryOf([['position', position, 3], ['normal', crown && !crown.domed ? crownNormals(position, crown) : own, 3], ['uv', uvs, 2], ['sway', sway, 4], ['leaf', (crown || flower) && leaf, 4], ['plane', plane, 3]], index);
}

// ---- materials --------------------------------------------------------------------------

// Where a plant of a wood stands, out of its matrix (as impostor-loader.js has it: own attributes, which three takes for no instancing of its own).
const placeInWood = () => {
  const x = attribute('plantX', 'vec4').xyz, y = attribute('plantY', 'vec4').xyz, z = cross(x, y).div(length(x)), foot = attribute('plantFoot', 'vec4').xyz;
  return { turn: (v) => x.mul(v.x).add(y.mul(v.y)).add(z.mul(v.z)), foot };
};
/** A direction (w 0) or a place (w 1) of the plant's own space in the world. For the vertices. */
const inWorld = (v, w, inWood) => { if (!inWood) return modelWorldMatrix.mul(vec4(v, w)).xyz; const { turn, foot } = placeInWood(); return modelWorldMatrix.mul(vec4(w ? turn(v).add(foot) : turn(v), w)).xyz; };

/** The material of a part of the plant, `inWood`: of many plants. */
function dress(from, made, inWood) {
  const { material: m, extras, light } = from, crown = extras.leaf;
  const mat = crown ? foliage(from, made, inWood) : extras.petals ? petals(from) : light ? impostors.leafMaterial(m, light, from.through, made.impostor) : solid(from, inWood);
  if (light && !crown) mat.aoNode = varying(attribute('sway', 'vec4').w); // (blades: how much sky they see down in their tuft)
  mat.name = m.name;
  mat.positionNode = Fn((_, builder) => {
    const sway = attribute('sway', 'vec4'), at = positionGeometry.toVar(), held = vec3(sway.y, 0, sway.z).toVar();
    if (inWood) { const { turn, foot } = placeInWood(); normalLocal.assign(normalize(turn(normalLocal))); at.assign(turn(at).add(foot)); held.assign(turn(held).add(foot)); }
    let blown = made.wind.at(modelWorldMatrix.mul(vec4(held, 1)).xyz).mul(sway.x);
    if (crown) blown = blown.add(made.wind.flutter(attribute('leaf', 'vec4').w).mul(sway.w));
    const stands = at.add(modelWorldMatrixInverse.mul(vec4(blown, 0)).xyz).toVar();
    if (builder.needsPreviousData?.()) positionPrevious.assign(stands); // (a pass that asks how pixels move: as if it stood still)
    return stands;
  })();
  throughItsCrown(mat, made, inWood);
  return mat;
}

/** Where no shadow map reaches, or none is drawn, the crown's own ball shades its far side, as it does the impostor's. */
function throughItsCrown(mat, { impostor }, inWood) {
  const middle = varying(inWorld(vec3(...impostor.center), 1, inWood)), size = varying(length(inWorld(vec3(1, 0, 0), 0, inWood)).mul(impostor.radius)), before = mat.setupLightingModel;
  const past = varying(Fn((_, builder) => { const sun = impostors.sunOf(builder); return sun && !sun.castShadow ? float(1) : impostors.pastShadowMap(sun, inWorld(vec3(...impostor.center), 1, inWood)); })());
  const share = Fn((_, builder) => mix(float(1), impostors.throughCrown(positionWorld.sub(middle).div(size), impostors.toward(impostors.sunOf(builder)), impostor), past))();
  mat.setupLightingModel = function (builder) {
    const model = before.call(this, builder), { direct } = model;
    model.direct = function (light, b) { direct.call(this, light.lightNode?.light?.isDirectionalLight ? { ...light, lightColor: light.lightColor.mul(share) } : light, b); };
    return model;
  };
}

const looks = ({ material: { map, color, roughnessMap, roughness, vertexColors, side } }) => ({ map, color, roughnessMap, roughness, vertexColors, side, metalness: 0 });
const relieved = new Vector2(1, -1); // (glTF's normal maps point their green up the picture, and v runs down it)

/** Wood, fruit, skin. Wood stands in the leaves' own light where they hide the sky; and its bark is more than the one picture of it (bark-layers.js, below). */
function solid(from, inWood) {
  const { material: { map, normalMap: relief, roughnessMap }, extras: { wood }, more, cut } = from, mat = new MeshStandardNodeMaterial({ ...looks(from), normalMap: relief, normalScale: relieved });
  if (cut) mat.alphaTest = cut;
  if (!wood) return mat;
  const told = attribute('sway', 'vec4').w, sky = varying(floor(told).div(255)), radius = varying(fract(told).div(9.9)), maps = { map, normalMap: relief, roughnessMap, ...more }, { layers, skirt, foot = 0 } = wood;
  const nodes = skirt ? barks.thatchNodes(maps, { greenTint: vec3(...skirt.greenTint), dryness: float(skirt.dryness), down: true })
    : layers ? barks.barkLayerNodes(maps, layers, {
      P: attribute('position', 'vec3').add(vec3(0, foot, 0)), radius, down: true, wood: deadWood, sun: Fn((_, builder) => impostors.toward(impostors.sunOf(builder)))(),
      seed: inWood ? attribute('plantFoot', 'vec4').xyz : vec3(0), // (no two trees of a wood wear the same bark)
    }) : {};
  for (const [key, node] of Object.entries(nodes)) if (node) mat[key] = node;
  return leafLight.woodInLeaves(mat, sky);
}

/** Flowers and fruit in the round. Beside colour and relief their picture says how much light a petal lets through (blue) and how open it lies (red). */
function petals(from) {
  const { map, normalMap: relief, roughnessMap } = from.material, mat = new MeshSSSNodeMaterial({ ...looks(from), vertexColors: false, side: DoubleSide, normalMap: relief, normalScale: relieved });
  const own = attribute('leaf', 'vec4'), rnd = varying(own.w), open = varying(own.z), part = texture(roughnessMap), color = texture(map).rgb;
  mat.colorNode = color.mul(mix(vec3(1.04, 1, 0.94), vec3(0.94, 0.97, 0.98), rnd)).mul(open.mul(0.35).add(0.65)).mul(open.mul(2).min(1).mul(0.7).add(0.3));
  mat.aoNode = part.r.mul(open.mul(0.6).add(0.4));
  const through = color.mul(part.b).mul(open);
  mat.thicknessColorNode = through;
  leafLight.shineThrough(mat, { ambient: 0, distortion: 0.4, power: 3, scale: 0.12 }, null);
  leafLight.letThrough(mat, through.mul(0.6), open); leafLight.mirrorSky(mat, open); leafLight.lowSky(mat, open); if (from.extras.flesh) leafLight.throughFlesh(mat, from.extras.flesh);
  if (from.cut) { mat.alphaTest = from.cut; mat.opacityNode = texture(map).a; }
  return mat;
}

/** What the relief in a picture adds to the way `face` of the leaf it lies on, view space. (three's normalMap() lays it on the mesh's own normal, and that is the crown's here.) */
const reliefOn = (face, texel) => {
  const N = face.mul(faceDirection), across = cross(dFdy(positionView), face), along = cross(face, dFdx(positionView)), a = dFdx(uv()), b = dFdy(uv()), n = texel.xyz.mul(2).sub(1);
  const T = across.mul(a.x).add(along.mul(b.x)), B = across.mul(a.y).add(along.mul(b.y)), fit = max(max(dot(T, T), dot(B, B)), 1e-30).inverseSqrt();
  return normalize(T.mul(fit).mul(n.x).sub(B.mul(fit).mul(n.y)).add(N.mul(n.z))).sub(N); // (the green of glTF's reliefs points up the picture, and v runs down it)
};

/** Leaves, needles and cards with a twig's picture (the app's: SeedThree's src/core/leaf-cards.js, branch-cards.js; the light: leaf-light.js, below). */
function foliage({ material: m, extras, light, through, cut: cutAt }, { impostor }, inWood) {
  const { map, normalMap: relief } = m, { alphaCutoffs: cuts, alphaShadow = 1, alphaHaze: haze, tone: curve, shadowFloor, byShare: share } = extras, { many = false, card = false, sheet = false, vary = 0, underside = 0, edge, pair = false, solids = false } = extras.leaf;
  const mat = new MeshSSSNodeMaterial({ map, color: m.color, roughnessMap: m.roughnessMap, roughness: m.roughness, metalness: 0, side: DoubleSide });

  // Each leaf: the way it faces, on the side the viewer sees; its thickness. `near`: 1 close by, where it takes the light by its own lean, to 0 where it is a pixel.
  const own = attribute('leaf', 'vec4'), thick = varying(own.w), faceWorld = normalize(varying(inWorld(own.xyz, 0, inWood))), near = smoothstep(8, 40, length(positionWorld.sub(cameraPosition))).oneMinus();
  const crown = normalViewGeometry, faceView = normalize(cameraViewMatrix.mul(vec4(faceWorld, 0)).xyz), blade = () => faceView.mul(sign(dot(faceView, positionViewDirection)));
  const veins = relief ? reliefOn(faceView, texture(relief)) : vec3(0), side = () => normalize(blade().add(veins.mul(0.9))), solidPart = solids ? clamp(thick.mul(20), 0, 1).oneMinus() : float(0);
  let normal = card || sheet ? normalize(crown.add(sheet ? veins.mul(0.9) : veins)) : normalize(crown.add(side().mul(many ? float(0.3) : mix(float(0.3), float(0.6), near))));
  if (solids) normal = normalize(mix(normal, faceView, solidPart));
  mat.normalNode = normal;

  // Colour: no two leaves alike, and paler beneath. On cards the tone that matches them to the leaves they stand for.
  const texel = texture(map), tone = curve ? varying(Fn((_, builder) => impostors.toneFrom(normalize(cameraPosition.sub(inWorld(vec3(...impostor.center), 1, inWood))), curve, builder))()) : float(1);
  let color = texel.rgb.mul(uniform(m.color)).mul(tone), rough = m.roughnessMap ? texture(m.roughnessMap).g.mul(m.roughness) : float(m.roughness);
  if (vary || underside) {
    const lot = clamp(thick.sub(0.4).div(0.6), 0, 1), crownWorld = crown.transformDirection(cameraViewMatrix), upper = faceWorld.mul(sign(dot(faceWorld, crownWorld)));
    const beneath = smoothstep(-0.12, 0.12, dot(upper, normalize(cameraPosition.sub(positionWorld)))).oneMinus().mul(underside).mul(solidPart.oneMinus());
    const leaf = color.mul(lot.sub(0.5).mul(2 * vary).add(1)).mul(mix(vec3(1), mix(vec3(1.07, 1, 0.86), vec3(0.93, 1, 1.1), lot.mul(7.31).fract()), Math.min(1, vary * 6))).toVar();
    color = mix(mix(leaf, mix(leaf, vec3(luminance(leaf)), 0.3).mul(1.3), beneath), color, solidPart);
    rough = mix(many ? rough : mix(max(rough, 0.7), rough, near), float(0.95), beneath);
  }
  mat.colorNode = vec4(color, 1);
  const turns = max(abs(dFdx(faceView)), abs(dFdy(faceView)));
  mat.roughnessNode = rough.add(max(turns.x, turns.y, turns.z)).min(1); // (what bends within a pixel is rougher: three asks the mesh's normals for that, and they are the crown's here)

  // Light through the leaf, and its light altogether
  const { diffuseTransmissionFactor: part = 0, diffuseTransmissionColorFactor: tint = [1, 1, 1] } = light;
  mat.thicknessColorNode = (through ? texture(through).rgb : vec3(1)).mul(vec3(...tint.map((c) => c * part))).mul(card ? float(0.7) : thick).mul(tone);
  if (many) leafLight.shineThrough(mat, undefined, undefined, { tone: card ? tone.mul(luminance(uniform(m.color))) : null }); // (a card's own colour holds the mean of its tone)
  else leafLight.lightLeaves(mat, () => ({ near: max(near, solidPart), side: mix(side(), faceView, solidPart), blade: mix(blade(), faceView, solidPart), out: crown }));
  if (shadowFloor != null) impostors.floorShadow(mat, shadowFloor);

  // What is leaf and what is gap. A texel of a smaller picture is a share of both: each has a cut of its own, that leaves as much leaf as there is up close.
  if (!cutAt) return mat;
  const at = uv().mul(vec2(map.image.width, map.image.height)), a = length(dFdx(at)), b = length(dFdy(at)), lean = edge ? smoothstep(edge[0], edge[1], abs(dot(normalize(cameraViewMatrix.mul(vec4(varying(inWorld(attribute('plane', 'vec3'), 0, inWood)), 0)).xyz), positionViewDirection))) : float(1); // (a flat shoot seen on its edge thins out)
  const gone = pair ? step(shownOfPair(), interleavedGradientNoise(screenCoordinate.xy)) : null;
  if (share) { // needles are thinner than a pixel from a few steps away: they are drawn by the share of it they cover
    const fine = smoothstep(1.5, 4, max(a, b));
    shares.drawByShare(mat, { share: min(texel.a.mul(mix(float(1), float(share), fine)), 1).mul(lean), card: thick, cut: float(cutAt), fine, gone: gone && gone.greaterThan(0.5) });
    return mat;
  }
  const level = log2(max(min(a, b), max(a, b).div(map.anisotropy)).max(1e-6)), list = cuts ?? [cutAt], base = piecewiseLevel(level, list);
  let cut = base;
  if (haze) cut = mix(cut, cut.mul(mix(uniform(haze.low), uniform(haze.high), interleavedGradientNoise(screenCoordinate.xy))), clamp(level.sub(haze.level), 0, 1));
  if (edge) cut = mix(max(base.mul(1.01 / cutAt), 1.01), cut, lean); // (all cuts rise alike, or a shoot on its edge would show a streak of its smaller pictures)
  if (gone) cut = cut.add(gone.mul(2));
  mat.opacityNode = texel.a; mat.alphaTestNode = cut;
  mat.alphaTest = 0.01; // (the shadow pass reads this number besides; above 0, so that it still says: a cut-out)
  mat.maskShadowNode = texel.a.greaterThan(base.mul(alphaShadow));
  return mat;
}
const piecewiseLevel = (level, list) => (list.length < 2 ? uniform(list[0]) : impostors.piecewise(clamp(level, 0, list.length - 1), [...list.keys()], list));

// A twig on two crossed cards: the one that turns its edge to the viewer, a thin streak, goes; the other faces him and carries the twig. 0: gone, 1: whole.
const shownOfPair = () => {
  const x = dFdx(positionWorld), y = dFdy(positionWorld), u = uv().x, along = y.mul(dFdx(u)).sub(x.mul(dFdy(u))), n = cross(x, y), view = normalize(cameraPosition.sub(positionWorld));
  const across = dot(view, n).pow(2).div(max(dot(n, n), 1e-30)), length2 = dot(view, along).pow(2).div(max(dot(along, along), 1e-30));
  return smoothstep(0.1, 0.3, sqrt(across.div(max(length2.oneMinus(), 1e-6))));
};

// ---- a wood -----------------------------------------------------------------------------

export function plantForest(plant, places, options = {}) { return new Wood(plant.made, places, options); }

// (a LOD, because three asks every LOD in a scene to update itself before it draws)
class Wood extends LOD {
  constructor(made, places, { budget = made.phone ? 5e5 : 1.5e6 } = {}) {
    super();
    Object.assign(this, { made, budget, name: 'wood', reach: uniform(1), detail: 1, settled: false, seen: new Matrix4() }); // (detail: the share of their distances at which the levels change)
    this.setPlaces(places);
  }

  get count() { return this.size.length; }
  get wind() { return this.made.wind.dials; }
  set wind(dials) { Object.assign(this.made.wind.dials, dials); }
  get stats() { const levels = this.near.map((level) => level.count), many = levels.reduce((a, b) => a + b, 0); return { levels: [...levels, this.count - many], triangles: levels.reduce((sum, n, i) => sum + n * this.made.levels[i].triangles, (this.count - many) * 2) }; }

  setPlaces(places) {
    this.clearMeshes();
    const { made } = this, n = places.length, all = new Float32Array(n * 16), m = new Matrix4(), at = new Vector3(), turn = new Quaternion(), size = new Vector3(), UP = new Vector3(0, 1, 0), middle = new Vector3(), { center: [cx, cy, cz], radius } = made.impostor;
    this.size = new Float32Array(n); this.level = new Uint8Array(n).fill(made.levels.length); this.balls = new Float32Array(n * 4); // (level: all impostors at first; balls: middle and radius of each)
    places.forEach((place, i) => {
      if (place.isMatrix4) m.copy(place); else { const { x = 0, y = 0, z = 0, turn: a = 0, size: s = 1 } = place; m.compose(at.set(x, y, z), turn.setFromAxisAngle(UP, a), size.setScalar(s)); }
      m.toArray(all, i * 16); this.size[i] = m.getMaxScaleOnAxis(); middle.set(cx, cy, cz).applyMatrix4(m).toArray(this.balls, i * 4); this.balls[i * 4 + 3] = radius * this.size[i];
    });
    this.all = all;
    // the impostors: every tree has its quad there, one matrix for all time; those whose nearer levels stand are left out by a number
    const far = this.far = impostors.impostorMesh(farMaterial(made, this.reach, true), made.impostor, n);
    this.farBuffer = far.geometry.attributes.plantFoot.data; this.farBuffer.array.set(all); far.raycast = () => {};
    this.add(far);
    // the nearer levels: a mesh for each part, all of them by one list of matrices, as long as it needs to be
    this.near = made.levels.map(({ parts }) => {
      const buffer = new InstancedInterleavedBuffer(new Float32Array(16 * Math.min(n, 4096)), 16), meshes = parts.map(({ geometry, material }) => {
        const g = new InstancedBufferGeometry(); Object.assign(g.attributes, geometry.attributes); g.setIndex(geometry.index); g.instanceCount = 0; g.boundingSphere = new Sphere();
        for (const [name, offset] of [['plantX', 0], ['plantY', 4], ['plantFoot', 12]]) g.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, offset));
        const mesh = new Mesh(g, material(true)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = mesh.visible = false; mesh.raycast = () => {};
        this.add(mesh); return mesh;
      });
      return { buffer, meshes, count: 0, room: buffer.count };
    });
    this.drawn = 0; this.settled = false; // (look anew)
  }

  /** three calls it before it draws: which tree is shown at which level. */
  update(camera) {
    if (inShadowPass(this)) return;
    const { levels, impostor } = this.made, { level, size, balls, all, near } = this, last = levels.length, n = size.length, from = [...levels.map((l) => l.from), impostor.from];
    const view = _view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld);
    if (view.equals(this.seen) && this.settled) return; // (nothing has moved)
    this.seen.copy(view);
    const eye = _eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_back.copy(this.matrixWorld).invert()), lens = reachOf(camera), { planes } = _frustum.setFromProjectionMatrix(view, camera.coordinateSystem, camera.reversedDepth);

    // How far off each tree is, as it looks; past the impostor's distance, or out of sight, nothing more is asked of it.
    const away = this.away ??= new Float32Array(n), close = this.close ??= new Uint32Array(n); let many = 0;
    for (let i = 0; i < n; i++) {
      const x = all[i * 16 + 12] - eye.x, y = all[i * 16 + 13] - eye.y, z = all[i * 16 + 14] - eye.z, d = (Math.sqrt(x * x + y * y + z * z) * lens) / size[i];
      if (d >= from[last]) continue;
      const bx = balls[i * 4], by = balls[i * 4 + 1], bz = balls[i * 4 + 2], r = balls[i * 4 + 3]; let shown = true;
      for (let k = 0; k < 4 && shown; k++) { const { normal: p, constant } = planes[k]; shown = p.x * bx + p.y * by + p.z * bz + constant > -r; }
      if (shown) { away[i] = d; close[many++] = i; }
    }
    // The level a tree asks for at a detail k. (Back to a finer one only 5 % nearer, or a tree on the line would flicker.)
    const asks = (i, k) => { const d = away[i] / k; let l = level[i]; while (l < last && d >= from[l + 1]) l++; while (l > 0 && d < from[l] * 0.95) l--; return l; };
    const cost = (k) => { let sum = 0; for (let j = 0; j < many; j++) { const l = asks(close[j], k); if (l < last) sum += levels[l].triangles; } return sum; };
    // Too many triangles: all levels change nearer, at once. Room again: farther off, little by little, so that few trees change in one picture.
    const was = this.detail, more = Math.min(1, was * 1.01);
    if (cost(more) <= this.budget) this.detail = more; else if (cost(was) > this.budget) { let least = 0.01, most = was; for (let i = 0; i < 9; i++) { const k = Math.sqrt(least * most); if (cost(k) > this.budget) most = k; else least = k; } this.detail = least; }
    this.settled = this.detail === was;
    const k = this.detail; this.reach.value = lens / k;

    // Who changes. A tree is always in one list alone: the impostors' by the number in its matrix, or a level's.
    const next = this.next ??= new Uint8Array(n), counts = near.map(() => 0); next.fill(last);
    const first = this.drawn < 2; this.drawn++;
    for (let j = 0; j < many; j++) { const i = close[j], l = asks(i, k); if (l < last && counts[l] < near[l].room) { next[i] = l; counts[l]++; } }
    const changed = new Set(), { farBuffer } = this; let patches = 0;
    for (let i = 0; i < n; i++) if (next[i] !== level[i]) {
      changed.add(level[i]); changed.add(next[i]);
      if ((next[i] === last) !== (level[i] === last)) { farBuffer.array[i * 16 + 15] = next[i] === last ? 1 : 0; if (++patches <= 64) farBuffer.addUpdateRange(i * 16 + 15, 1); farBuffer.needsUpdate = true; }
      level[i] = next[i];
    }
    if (patches > 64) farBuffer.clearUpdateRanges(); // (so many: the whole list at once)
    for (const [l, { buffer, meshes }] of near.entries()) {
      if (!changed.has(l) && !first) continue;
      let w = 0; for (let j = 0; j < many; j++) { const i = close[j]; if (level[i] === l) buffer.array.set(all.subarray(i * 16, i * 16 + 16), 16 * w++); }
      const drawn = w || (first && n ? 1 : 0); // (in the first two pictures each level is drawn, if only as a tree as small as a grain: a shader built in the middle of a walk is a jolt)
      if (drawn > w) for (let k = 0; k < 16; k++) buffer.array[k] = all[k] * (k < 12 ? 1e-6 : 1);
      near[l].count = w; buffer.clearUpdateRanges(); if (drawn) { buffer.addUpdateRange(0, drawn * 16); buffer.needsUpdate = true; }
      for (const mesh of meshes) { mesh.geometry.instanceCount = drawn; mesh.visible = drawn > 0; }
    }
  }

  raycast() { return false; }
  clearMeshes() { for (const mesh of [...this.children]) { mesh.removeFromParent(); mesh.geometry.dispose(); if (mesh === this.far) mesh.material.dispose(); } this.away = this.close = this.next = null; }
  dispose() { this.clearMeshes(); this.removeFromParent(); }
}
const _view = new Matrix4(), _back = new Matrix4(), _eye = new Vector3(), _frustum = new Frustum();

// ---- shadows ----------------------------------------------------------------------------

export function closeShadow(sun, camera, lookAt = null, { size = 2048 } = {}) {
  const eye = new Vector3(), node = new fineShadow.CloseShadowNode(sun, (at) => {
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (lookAt) at.copy(lookAt); else camera.getWorldDirection(at).multiplyScalar(10).add(eye);
    return eye.distanceTo(at);
  }, { size });
  sun.shadow.shadowNode = node;
  return node;
}
