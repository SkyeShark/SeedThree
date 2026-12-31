// The horizon forest: a biome's species mix, planted out to the horizon and drawn
// in distance bands (forest-scatter.js has the scatter, the canopy field and the
// band math; canopy-shell.js the far shell; impostor-material.js the impostors'
// band logic).
//
//   near      each species' LOD2 rung, one instance per tree: its bark mesh and
//             its card foliage merged into one geometry per card set (the cards'
//             per-card wind data moved into the vertices), so a rebin writes one
//             matrix per tree instead of one per card
//   impostor  each species' multi-view impostor (two buckets: within the shadow
//             map, the full material that casts and receives; past it, the cheap
//             one); the shader thins, widens and dissolves them by distance
//   shell     the terrain under forest, raised and wearing the crowns from above
//
// The near set is re-binned when the camera has moved a few metres: the trees
// within each species' switch distance of the camera (plus the impostor's grow-in
// window and that travel) take the LOD2 buckets; past the switch each impostor
// grows in over its LOD2 tree, opaque, from its core outward (the shader reads the
// live distance), so a tree never has neither. The
// impostor buckets are rebuilt only when the camera has travelled far enough to
// need other tiles (their content is the trees the bands can still draw, tiles
// nearest first, so the GPU's depth test rejects what they hide).

import {
  InstancedMesh, InstancedBufferAttribute, BufferGeometry, BufferAttribute, Group, Matrix4, Vector3,
  Quaternion, Box3, DynamicDrawUsage, DoubleSide, Color, Vector4,
} from 'three/webgpu';
import {
  attribute, texture, vec2, vec3, vec4, float, uniform, positionLocal, positionWorld, cameraViewMatrix,
  sin, time, mix, select, step, smoothstep, interleavedGradientNoise, screenCoordinate,
} from 'three/tsl';
import { drawByShare } from './by-share.js';
import { bakeSamples, impostorOf, bakeImpostor, lightThroughColour, calibrateImpostorCoverage, calibrateImpostorTone, calibrateCardTone, calibrateCardCoverage, meanFoliageRoughness } from './impostor.js';
import { shineThrough, TRANSMIT } from './leaf-light.js';
import { forestBarkMaterial, buildTree, MESHQ_DEFAULT } from './tree.js';
import { bakeBranchCards, cardToneNode } from './branch-cards.js';
import { groveTint, forestBandUniforms, FarLitSSSMaterial, farSunShare, farSunParams } from './impostor-material.js';
import { swayAt, windStrength, windSpeed, WIND_DIR } from './wind.js';
import { snowed } from './snow.js';
import { cardOutputs } from './card-outputs.js';
import { STRIDE, FOREST_BANDS, partitionTile, bandReach, scatterForest, canopyField } from './forest-scatter.js';
import { zenithView, crownFromAbove, bakeCanopyTexture, makeCanopyShell, applyCanopyShell } from './canopy-shell.js';
import { horizonGrids, buildFarTerrainMeshes, farTerrainMaterial } from './horizon-terrain.js';
import { Rng } from './rng.js';

// "Show forest bands": the near (LOD2) trees turn red (the impostors and the shell colour themselves)
const nearDebug = uniform(0);

/** The last mesh rung a viewer sees before the far LOD (LOD2, LOD1 of a plant that has no other). */
export function lastMeshRung(tree) {
  const shown = tree.levels.filter((l) => !l.object.userData.isBillboard && !l.object.userData.hiddenInApp)
    .sort((a, b) => a.distance - b.distance);
  return shown[shown.length - 1]?.object ?? null;
}

/**
 * Where the app's own LOD ladder puts this tree's far-LOD switch: the distance that
 * frames its box (fov, aspect, 8 % margin, as main.js frameCameraToTree) times the
 * species' billboard multiplier (5.5 by default).
 */
export function framedSwitchDistance(tree, { fov = 50, aspect = 16 / 9, multiplier = 5.5 } = {}) {
  const lod0 = tree.levels.find((l) => l.object.userData.lodName === 'LOD0')?.object ?? tree.levels[0].object;
  const box = new Box3().setFromObject(lod0);
  const size = box.getSize(new Vector3());
  const vFov = (fov * Math.PI) / 180, hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
  const dist = Math.max((size.y / 2) / Math.tan(vFov / 2), (Math.max(size.x, size.z) / 2) / Math.tan(hFov / 2)) * 1.08;
  return { distance: dist * multiplier, size: size.toArray(), crownRadius: Math.max(size.x, size.z) / 2, height: box.max.y };
}

// ---- the near rung, merged per card set ---------------------------------------

// A card set (one InstancedMesh of a quad) -> one geometry holding every card,
// in tree space. Per vertex: aCard = (thickness, the card's sway weight, the
// vertex's height above the card's anchor in metres: the flutter's lever).
function mergeCards(mesh, rng) {
  const src = mesh.geometry;
  const pos = src.attributes.position, nrm = src.attributes.normal, uv = src.attributes.uv;
  const vpc = pos.count, n = mesh.count;
  const index = src.index ? Array.from(src.index.array) : Array.from({ length: vpc }, (_, i) => i);
  const P = new Float32Array(n * vpc * 3), N = new Float32Array(n * vpc * 3), U = new Float32Array(n * vpc * 2), C = new Float32Array(n * vpc * 3);
  const idx = new (n * vpc > 65535 ? Uint32Array : Uint16Array)(n * index.length);
  const m = new Matrix4(), nm = new Matrix4(), v = new Vector3(), q = new Quaternion(), s = new Vector3();
  const weights = mesh.userData.windWeights;
  for (let j = 0; j < n; j++) {
    mesh.getMatrixAt(j, m);
    m.decompose(v, q, s);
    nm.makeRotationFromQuaternion(q);
    const thick = 0.4 + 0.6 * rng.next();
    const w = weights ? weights[j] : 0.6;
    for (let k = 0; k < vpc; k++) {
      const o = j * vpc + k;
      v.fromBufferAttribute(pos, k);
      const ly = v.y * s.y;
      v.applyMatrix4(m);
      P[o * 3] = v.x; P[o * 3 + 1] = v.y; P[o * 3 + 2] = v.z;
      if (nrm) { v.fromBufferAttribute(nrm, k).applyMatrix4(nm); N[o * 3] = v.x; N[o * 3 + 1] = v.y; N[o * 3 + 2] = v.z; } else N[o * 3 + 1] = 1;
      if (uv) { U[o * 2] = uv.getX(k); U[o * 2 + 1] = uv.getY(k); }
      C[o * 3] = thick; C[o * 3 + 1] = w; C[o * 3 + 2] = ly;
    }
    for (let k = 0; k < index.length; k++) idx[j * index.length + k] = index[k] + j * vpc;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(P, 3));
  g.setAttribute('normal', new BufferAttribute(N, 3));
  g.setAttribute('uv', new BufferAttribute(U, 2));
  g.setAttribute('aCard', new BufferAttribute(C, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

// The forest twin of a card material for merged geometry: the grove's forest card
// look (branch-cards.js forestCardMaterial: per-tree canopy dome, the grove tint,
// the analytic sun term past the shadow map), wind as foliageWindPosition (wind.js)
// computes it, from the tree's heading (aSlotA.w, aSlotB.w) times the card's weight.
const mergedMats = new WeakMap();
// Crossed twig pairs stand as pairs only for the forest's nearer trees, where a view seen edge-on would show (its
// leaves squeezed into a streak). Past PAIR_NEAR the second view dissolves, gone past PAIR_FAR: its quads collapse in
// the vertex stage and cost no fill, and the remaining view keeps every angle, as a lone card does. The pairs drew
// about three times the cards' fill of single cards (the near rung was ~3x the GPU time at 4K), and most of a
// forest's near trees stand past PAIR_FAR.
const PAIR_NEAR = 40, PAIR_FAR = 50;
function mergedCardMaterial(srcMat, viewPos = null) {
  let mat = mergedMats.get(srcMat);
  if (mat) return mat;
  mat = new FarLitSSSMaterial({
    map: srcMat.map, normalMap: srcMat.normalMap, roughnessMap: srcMat.roughnessMap,
    alphaTest: srcMat.alphaTest || 0.35, side: DoubleSide, roughness: 1.0, metalness: 0.0,
  });
  mat.name = 'forest_cards_merged';
  // the species' crown sphere (its impostor's: centre height, radius, in the tree's frame; and
  // 1 / |the canopy origin|, which gives each tree's scale) and its far-sun parameters, set
  // per species by assembleHorizonForest (farCrown)
  const uFarCrown = uniform(new Vector4(0, 6, 6, 1 / 6));
  const uFarSun = uniform(farSunParams());
  mat.userData.farCrown = uFarCrown; mat.userData.farSun = uFarSun;
  const slotA = attribute('aSlotA', 'vec4'); // tree base (world), wind heading x (tree frame, / scale)
  const slotB = attribute('aSlotB', 'vec4'); // canopy dome origin (world), wind heading z
  const card = attribute('aCard', 'vec3');   // thickness, sway weight, height above the card anchor (m)
  const windLocal = vec3(slotA.w, 0, slotB.w).mul(card.y);
  const sway = windLocal.mul(swayAt(slotA.xyz).mul(windStrength.mul(0.35)));
  const flutterT = time.mul(windSpeed).mul(5.2).add(card.x.mul(37.7));
  const gate = card.y.mul(2.5).clamp(0, 1);
  const flutter = vec3(sin(flutterT), sin(flutterT.mul(1.31)).mul(0.6), sin(flutterT.mul(0.77)))
    .mul(windStrength.mul(0.05)).mul(card.x).mul(card.z.max(0)).mul(gate);
  // A crossed pair's two views sway without flutter, as in the grove (branch-cards.js forestCardMaterial): each view
  // is merged with its own thickness, the flutter's phase, so fluttering they would part at the seam.
  const ud = srcMat.userData;
  const moved = ud.pairedView ? positionLocal.add(sway) : positionLocal.add(sway).add(flutter);
  // the pair's view distance from the VIEW camera (the band uniforms' uViewPos: the shadow pass drops the same views)
  const paired = !!(viewPos && ud.pairedView && ud.edgeFadeTerm && ud.cutBase);
  const treeDist = paired ? slotA.xyz.sub(viewPos).length() : null;
  mat.positionNode = paired && ud.sideView ? select(treeDist.greaterThan(PAIR_FAR), vec3(0, 0, 0), moved) : moved;
  const base = positionWorld.sub(slotB.xyz).normalize().add(vec3(0, 0.45, 0));
  const raw = srcMat.normalMap ? texture(srcMat.normalMap).xyz.mul(2).sub(1) : vec3(0, 0, 0);
  const mean = srcMat.normalMap && srcMat.userData.normalMean; // the card's common facing (makeCardMaterial)
  const detail = mean ? raw.sub(vec3(...mean)) : raw;
  const nWorld = base.add(detail.mul(0.45)).normalize();
  mat.normalNode = cameraViewMatrix.mul(vec4(nWorld, 0)).xyz.normalize();
  // past the shadow map (60-90 m from the origin) the sun reaches the crown through the crown
  // itself, as the impostors take it (farSunShare, on the same sphere): the sun's light scaled, the
  // sky's not. (The albedo darkened by the canopy dome's sun term left the sun on the crown's far
  // side and its translucency unshadowed: back-lit crowns glowed white, the pan's near trees.)
  const farW = slotB.xz.length().smoothstep(float(60), float(90));
  const treeScale = slotB.xyz.sub(slotA.xyz).length().mul(uFarCrown.w);
  mat.sunScaleNode = farSunShare(positionWorld, slotA.xyz.add(vec3(0, uFarCrown.y.mul(treeScale), 0)), uFarCrown.z.mul(treeScale), farW, uFarSun);
  const tint = groveTint(slotA.xz);
  // the card set's calibrated tone (branch-cards.js makeCardMaterial) under the shadow map; past it the crown-sphere
  // sun share, matched to LOD0 on its own, takes over (as for the impostors' far variant)
  const tone = ud.cardTone ? mix(cardToneNode(ud.cardTone, slotB.xyz), float(1), farW) : float(1);
  const albedo = texture(srcMat.map);
  mat.colorNode = vec4(mix(snowed(albedo.rgb.mul(tint).mul(tone), nWorld.y, 0.55), vec3(1, 0.15, 0.1).mul(albedo.g.mul(1.6).add(0.1)), nearDebug), ud.byShare ? 1 : albedo.a);
  // the hero card's alpha cut, as the grove's twin takes it (branch-cards.js forestCardMaterial): a crossed view leaves
  // where it turns edge-on, a see-through crown keeps its haze and its sparse shadow
  if (paired) {
    // over PAIR_NEAR..PAIR_FAR, dithered: the second view leaves; the first stops leaving where it turns edge-on
    const pairKeep = float(1).sub(smoothstep(float(PAIR_NEAR), float(PAIR_FAR), treeDist));
    const keep = step(interleavedGradientNoise(screenCoordinate.xy.add(vec2(37, 11))), pairKeep);
    const off = ud.sideView ? ud.edgeFadeTerm.add(float(1).sub(keep).mul(2)) : ud.edgeFadeTerm.mul(keep);
    if (ud.byShare) drawByShare(mat, { ...ud.byShare, card: card.x, gone: off.greaterThan(1) });
    else mat.alphaTestNode = ud.cutBase.add(off);
  } else if (ud.byShare) drawByShare(mat, { ...ud.byShare, card: card.x });
  else if (srcMat.alphaTestNode) mat.alphaTestNode = srcMat.alphaTestNode;
  if (srcMat.maskShadowNode && !ud.byShare) mat.maskShadowNode = srcMat.maskShadowNode;
  const dtMap = srcMat.userData.gltfDiffuseTransmission?.map;
  const leafThick = srcMat.userData.leafThickness; // each leaf's own thickness, where the bake carries it
  const own = srcMat.userData.gltfDiffuseTransmission?.color ?? TRANSMIT;
  mat.thicknessColorNode = (dtMap ? texture(dtMap).rgb : float(1))
    .mul(leafThick ? texture(leafThick).r.mul(leafThick.userData.meanScale ?? 1) : card.x)
    .mul(uniform(new Color().setRGB(...own))).mul(tone);
  shineThrough(mat, undefined, undefined, { tone });
  mat.mrtNode = cardOutputs();
  srcMat.addEventListener('dispose', () => { mat.dispose(); mergedMats.delete(srcMat); });
  mergedMats.set(srcMat, mat);
  return mat;
}

/**
 * Give card materials (the forest's merged ones, the grove's forestCardMaterial) their species'
 * crown sphere and far-sun parameters, from its impostor: past the shadow map the cards and the
 * impostors take the sun through the same crown (impostor-material.js farSunShare).
 * @param {Material[]} mats  materials carrying userData.farCrown / farSun (others are skipped)
 * @param {object} h  the species' impostor handle (impostor.js impostorOf)
 * @param {Vector3} centerLocal  the canopy origin in the tree's frame (the cards' dome origin)
 */
export function farCrown(mats, h, centerLocal) {
  for (const m of mats) {
    if (!m?.userData?.farCrown) continue;
    m.userData.farCrown.value.set(0, h.center[1], h.radius, 1 / Math.max(1e-3, centerLocal.length()));
    m.userData.farSun.value.copy(farSunParams(h.opacity));
  }
}

/**
 * The near bucket of one species: its LOD2 rung, instanced per tree.
 * @returns {{ meshes: InstancedMesh[], cap, triangles: number, set(trees: Int32Array, n, data, centerLocal) }}
 */
function makeNearBucket(rung, cap, seed, viewPos = null) {
  const rng = new Rng(`forest-cards:${seed}`);
  const meshes = [];
  let triangles = 0;
  const geoTris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const addBark = (child) => {
    const geo = child.geometry.clone();
    geo.userData.forestClone = true;
    geo.setAttribute('aWindVec', new InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(DynamicDrawUsage));
    geo.setAttribute('aAnchorPos', new InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(DynamicDrawUsage));
    const im = new InstancedMesh(geo, forestBarkMaterial(child.material), cap);
    im.name = 'forest_bark';
    im.userData.kind = 'bark';
    meshes.push(im);
    triangles += geoTris(geo);
  };
  const addCards = (cardsMesh) => {
    const geo = mergeCards(cardsMesh, rng);
    geo.userData.forestClone = true;
    geo.setAttribute('aSlotA', new InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(DynamicDrawUsage));
    geo.setAttribute('aSlotB', new InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(DynamicDrawUsage));
    const im = new InstancedMesh(geo, mergedCardMaterial(cardsMesh.material, viewPos), cap);
    im.name = `forest_${cardsMesh.name || 'cards'}`;
    im.userData.kind = 'cards';
    im.castShadow = cardsMesh.castShadow;
    im.receiveShadow = cardsMesh.receiveShadow;
    meshes.push(im);
    triangles += geoTris(geo);
  };
  for (const child of rung.children) {
    if (child.isMesh && !child.isInstancedMesh) {
      if (rung.userData.barkMesh && child !== rung.userData.barkMesh && !child.material.userData.groveTwin) continue; // (a merged leaf mesh sways like bark)
      addBark(child);
    } else if (child.isInstancedMesh && child.count) addCards(child); // cluster fallback foliage
    else if (child.isGroup) for (const c of child.children) if (c.isInstancedMesh && c.count) addCards(c);
  }
  for (const im of meshes) { im.count = 0; im.frustumCulled = false; if (im.userData.kind === 'bark') { im.castShadow = true; im.receiveShadow = true; } }
  const mtx = new Matrix4(), q = new Quaternion(), p = new Vector3(), sc = new Vector3(), Y = new Vector3(0, 1, 0), c = new Vector3();
  return {
    meshes, cap, triangles,
    set(trees, n, data, centerLocal) {
      for (const im of meshes) {
        const isBark = im.userData.kind === 'bark';
        const A = isBark ? im.geometry.attributes.aWindVec : im.geometry.attributes.aSlotA;
        const Bv = isBark ? im.geometry.attributes.aAnchorPos : im.geometry.attributes.aSlotB;
        for (let i = 0; i < n; i++) {
          const o = trees[i] * STRIDE;
          const s = data[o + 3], yaw = data[o + 4];
          p.set(data[o], data[o + 1], data[o + 2]);
          q.setFromAxisAngle(Y, yaw);
          sc.setScalar(s);
          mtx.compose(p, q, sc);
          im.setMatrixAt(i, mtx);
          // wind heading in the tree's frame, unscaled (the grove's own formula, main.js rebinForest)
          const cos = Math.cos(-yaw), sin = Math.sin(-yaw);
          const wx = (WIND_DIR.x * cos + WIND_DIR.z * sin) / s, wz = (WIND_DIR.z * cos - WIND_DIR.x * sin) / s;
          if (isBark) {
            A.setXYZ(i, wx, 0, wz);
            Bv.setXYZ(i, p.x, p.y, p.z);
          } else {
            c.copy(centerLocal).applyMatrix4(mtx);
            A.setXYZW(i, p.x, p.y, p.z, wx);
            Bv.setXYZW(i, c.x, c.y, c.z, wz);
          }
        }
        im.count = n;
        im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n * 16); im.instanceMatrix.needsUpdate = true;
        for (const a of [A, Bv]) { a.clearUpdateRanges(); if (n) a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      }
    },
    dispose() { for (const im of meshes) { im.geometry.dispose(); im.dispose(); } },
  };
}

// ---- the forest -----------------------------------------------------------------

/**
 * Build the forest's drawable buckets over a scatter (see the header).
 * @param {object} o
 * @param {Array<{key, tree: THREE.LOD, nearDist: number, centerLocal: Vector3}>} o.species  index = scatter species id;
 *        each tree has its LOD2 rung and its baked, calibrated impostor level
 * @param {ReturnType<import('./forest-scatter.js').scatterForest>} o.scatter
 * @param {object} [o.bands]       FOREST_BANDS
 * @param {number} [o.shadowRadius=100]  trees nearer the world origin than this cast and receive shadows (the
 *        app's shadow map covers the hero's +-74 m)
 * @param {number} [o.nearStep=6]  camera travel (m) that re-bins the near set
 * @param {number} [o.farStep=160] camera travel (m) that rebuilds the impostor buckets
 * @param {object} [o.shell]       canopy-shell.js makeCanopyShell (shares the band uniforms' view position)
 * @returns {{ group, bands, uniforms, update(camera, force?), stats(), setDebug(on), dispose() }}
 */
export function createHorizonForest(o) {
  const bands = { ...FOREST_BANDS, ...(o.bands ?? {}) };
  const U = o.uniforms ?? forestBandUniforms(bands);
  const scatter = o.scatter;
  const shadowR = o.shadowRadius ?? 100;
  const nearStep = o.nearStep ?? 6, farStep = o.farStep ?? 160;
  const group = new Group();
  group.name = 'horizon_forest';
  const per = o.species.map((sp, k) => {
    const rung = lastMeshRung(sp.tree);
    const bb = sp.tree.levels.find((l) => l.object.userData.isImpostor)?.object;
    const h = bb ? impostorOf(bb) : null;
    if (!rung || !h) throw new Error(`[horizon-forest] species ${sp.key} needs its LOD2 rung and a baked impostor`);
    const nearCap = o.nearCap ?? 900;
    const near = makeNearBucket(rung, nearCap, `${scatter.seed}:${k}`, U.uViewPos);
    for (const im of near.meshes) group.add(im);
    farCrown(near.meshes.map((im) => im.material), h, sp.centerLocal ?? new Vector3(0, 6, 0));
    const total = scatter.perSpecies[k];
    const mk = (cheap, cap) => {
      const im = h.makeBandInstances(Math.max(16, cap), { bands: U, cheap });
      group.add(im);
      return im;
    };
    const fullCap = Math.min(total, 4096), farCap = Math.min(total, o.farCapGuess?.[k] ?? 65536);
    // each impostor bucket twice: the one drawn, and a back one the next rebuild fills; the commit swaps
    // them. A back bucket is hidden while idle (a count-0 mesh still costs the renderer a pass over it
    // every frame) and shown, still at count 0, only while a rebuild fills it, so its chunk uploads run.
    const fullBack = mk(false, fullCap), farBack = mk(true, farCap);
    fullBack.visible = false; farBack.visible = false;
    return {
      key: sp.key, k, sp, h, near, nearDist: sp.nearDist, centerLocal: sp.centerLocal ?? new Vector3(0, 6, 0),
      full: mk(false, fullCap), far: mk(true, farCap), fullBack, farBack,
      nearIdx: new Int32Array(nearCap), nearN: 0, nearTris: near.triangles,
    };
  });
  // the LOD2 trees reach past each switch by the impostor's grow-in window, plus the travel
  // before the next rebin (so an impostor not yet at full coverage always has its LOD2 tree)
  const nearDist = per.map((p) => p.nearDist * (1 + bands.nearFade) + nearStep);
  const nearMax = Math.max(...nearDist);
  for (const p of per) for (const im of [p.full, p.far]) im.userData.bandMaterial.uniforms.uNearDist.value = p.nearDist;
  let lastNear = null, lastFar = null;
  const camArr = [0, 0, 0];
  const statsNow = { nearTrees: 0, impostorSlots: 0, rebinsNear: 0, rebinsFar: 0, nearMs: 0, farMs: 0, farSliceMaxMs: 0 };

  // A back bucket with room for `need` slots, in place of the old back one: in the scene at once with
  // count 0, so its buffers are made and filled chunk by chunk while the front bucket still draws.
  function growBack(p, which, need) {
    const key = which === 'full' ? 'fullBack' : 'farBack';
    const old = p[key];
    group.remove(old);
    old.geometry.dispose(); old.dispose();
    const im = p.h.makeBandInstances(Math.ceil(need * 1.4), { bands: U, cheap: which === 'far' });
    im.userData.bandMaterial.uniforms.uNearDist.value = p.nearDist;
    group.add(im);
    p[key] = im;
    return im;
  }

  // flag slots [from, to) of a bucket's three instance attributes for upload at its next render
  function flagSlots(im, from, to) {
    if (to <= from) return;
    const g = im.geometry.attributes;
    for (const a of [g.aImpOrigin, g.aImpParams, g.aImpBand]) {
      a.addUpdateRange(from * a.itemSize, (to - from) * a.itemSize);
      a.needsUpdate = true;
    }
  }

  // The impostor buckets: every tree the bands can still draw from this camera, nearest tiles first.
  // Rebuilt as a job that runs a slice a frame (farBudgetMs) from farLead x farStep of travel on. It
  // writes each bucket's BACK copy and flags every chunk it writes for upload, so the instance data
  // reaches the GPU over the job's frames (one ~1.5 MB upload in one frame stalled the page ~15 ms);
  // the commit only swaps the front and back counts. If the camera passes farStep before the job is
  // done, update() finishes it at once (the last set only covers farStep of travel).
  // Index lists are typed arrays kept between rebuilds: the old per-rebuild push lists fed the GC.
  const farBudgetMs = o.farBudgetMs ?? 1, farLead = o.farLead ?? 0.85;
  const lists = per.map(() => ({ full: new Int32Array(1024), far: new Int32Array(4096) }));
  const zero = per.map(() => -1); // impostors take every tree; the shader hides the near ones
  const noop = () => {};
  const CHUNK = 4096; // trees (or slots) between yields
  let farJob = null, farJobCpu = 0, farSliceMax = 0, backsWarm = 0;

  function* rebuildFarJob(cam) {
    const order = scatter.tiles.map((t, i) => {
      const dx = Math.max(t.x0 - cam[0], 0, cam[0] - (t.x0 + t.size)), dz = Math.max(t.z0 - cam[2], 0, cam[2] - (t.z0 + t.size));
      return [Math.hypot(dx, dz), i];
    }).filter(([dd]) => dd <= bandReach(bands) + farStep).sort((a, b) => a[0] - b[0]);
    yield;
    const counts = per.map(() => ({ full: 0, far: 0 }));
    const d = scatter.data;
    const push = (t) => {
      const o = t * STRIDE;
      const k = d[o + 5] | 0;
      const which = Math.hypot(d[o], d[o + 2]) < shadowR ? 'full' : 'far';
      let L = lists[k][which];
      const c = counts[k][which];
      if (c >= L.length) { const G = new Int32Array(L.length * 2); G.set(L); lists[k][which] = L = G; }
      L[c] = t;
      counts[k][which] = c + 1;
    };
    let since = 0;
    for (const [, ti] of order) {
      since += partitionTile(scatter.tiles[ti], cam, zero, bands, farStep, noop, push);
      if (since >= CHUNK) { since = 0; yield; }
    }
    yield;
    for (const p of per) {
      for (const which of ['full', 'far']) {
        const n = counts[p.k][which], L = lists[p.k][which];
        let im = p[which === 'full' ? 'fullBack' : 'farBack'];
        if (n > im.instanceMatrix.count) im = growBack(p, which, n);
        im.visible = true; // still count 0: drawn as nothing, but its flagged chunks upload
        const { origin, params, rank } = im.userData.arrays;
        let from = 0;
        for (let i = 0; i < n; i++) {
          const o = L[i] * STRIDE;
          origin[i * 4] = d[o]; origin[i * 4 + 1] = d[o + 1]; origin[i * 4 + 2] = d[o + 2]; origin[i * 4 + 3] = d[o + 3];
          params[i * 4] = d[o + 4]; params[i * 4 + 1] = 1; params[i * 4 + 2] = 1; params[i * 4 + 3] = 1;
          rank[i] = d[o + 6];
          if ((i & (CHUNK - 1)) === CHUNK - 1) { flagSlots(im, from, i + 1); from = i + 1; yield; }
        }
        flagSlots(im, from, n);
        yield;
      }
    }
    // the commit: the back buckets (filled and uploaded over the job's frames) become the drawn ones
    let slots = 0;
    for (const p of per) {
      for (const which of ['full', 'far']) {
        const backKey = which === 'full' ? 'fullBack' : 'farBack';
        const front = p[which], back = p[backKey];
        back.count = counts[p.k][which];
        front.count = 0;
        front.visible = false;
        p[which] = back;
        p[backKey] = front;
        slots += counts[p.k][which];
      }
    }
    statsNow.impostorSlots = slots;
    statsNow.rebinsFar++;
    return cam;
  }

  // Runs `job` for up to budgetMs (Infinity: to the end); returns its result once it is done, else null.
  function runFarJob(job, budgetMs) {
    const t0 = performance.now();
    for (;;) {
      const r = job.next();
      if (r.done || performance.now() - t0 >= budgetMs) {
        const ms = performance.now() - t0;
        farJobCpu += ms;
        farSliceMax = Math.max(farSliceMax, ms);
        if (r.done) {
          statsNow.farMs = farJobCpu;
          statsNow.farSliceMaxMs = farSliceMax;
          farJobCpu = 0; farSliceMax = 0;
          return r.value;
        }
        return null;
      }
    }
  }

  // the near set: the trees within each species' switch distance of the camera
  function rebinNear(cam) {
    const t0 = performance.now();
    for (const p of per) p.nearN = 0;
    const d = scatter.data;
    const far = () => {};
    for (const tile of scatter.tiles) {
      const dx = Math.max(tile.x0 - cam[0], 0, cam[0] - (tile.x0 + tile.size)), dz = Math.max(tile.z0 - cam[2], 0, cam[2] - (tile.z0 + tile.size));
      if (Math.hypot(dx, dz) > nearMax) continue;
      partitionTile(tile, cam, nearDist, bands, 0, (t) => {
        const p = per[d[t * STRIDE + 5] | 0];
        if (p.nearN < p.nearIdx.length) p.nearIdx[p.nearN++] = t;
      }, far);
    }
    let n = 0;
    for (const p of per) { p.near.set(p.nearIdx, p.nearN, d, p.centerLocal); n += p.nearN; }
    statsNow.nearTrees = n;
    statsNow.rebinsNear++;
    statsNow.nearMs = performance.now() - t0;
  }

  return {
    group, bands, uniforms: U, species: per, scatter,
    update(camera, force = false) {
      U.uViewPos.value.copy(camera.position);
      camArr[0] = camera.position.x; camArr[1] = camera.position.y; camArr[2] = camera.position.z;
      const moved = lastFar ? Math.hypot(camArr[0] - lastFar[0], camArr[2] - lastFar[2]) : Infinity;
      if (force || !lastFar) {
        farJob = null; farJobCpu = 0; farSliceMax = 0;
        lastFar = runFarJob(rebuildFarJob(camArr.slice()), Infinity);
        // the back buckets drawn (as nothing) for a few frames, so their GPU buffers are made now, while
        // loading, and not by the first rebuild in flight
        for (const p of per) { p.fullBack.visible = true; p.farBack.visible = true; }
        backsWarm = 3;
      } else {
        if (backsWarm > 0 && --backsWarm === 0 && !farJob) for (const p of per) { p.fullBack.visible = false; p.farBack.visible = false; }
        if (!farJob && moved > farStep * farLead) farJob = rebuildFarJob(camArr.slice());
        if (farJob) {
          const done = runFarJob(farJob, moved > farStep ? Infinity : farBudgetMs);
          if (done) { lastFar = done; farJob = null; }
        }
      }
      if (force || !lastNear || Math.hypot(camArr[0] - lastNear[0], camArr[1] - lastNear[1], camArr[2] - lastNear[2]) > nearStep) {
        rebinNear(camArr);
        lastNear = camArr.slice();
      }
    },
    setDebug(on) {
      U.uDebug.value = on ? 1 : 0;
      nearDebug.value = on ? 1 : 0;
      if (o.shell) o.shell.uniforms.uDebug.value = on ? 1 : 0;
    },
    stats() {
      const tris = per.reduce((s, p) => s + p.nearN * p.nearTris, 0);
      return {
        ...statsNow, nearTriangles: tris,
        perSpecies: per.map((p) => ({ key: p.key, near: p.nearN, full: p.full.count, far: p.far.count, nearDist: +p.nearDist.toFixed(1), lod2Triangles: p.nearTris })),
      };
    },
    dispose() {
      farJob = null;
      for (const p of per) {
        p.near.dispose();
        for (const im of [p.full, p.far, p.fullBack, p.farBack]) { im.geometry.dispose(); im.dispose(); }
      }
      group.clear();
    },
  };
}

// ---- building a forest (shared by the app, main.js, and the headless API) ----------

/**
 * One species of a forest mix, grown and baked for the forest: its own desktop branch-card
 * set (never the hero's cached one: placing a second tree from a set rewrites that set's
 * per-card wind buffers), its tree, its impostor baked from LOD0 and calibrated against its
 * LOD2 at the forest's switch distance (its density, and with `scene` its lit tone), and its
 * crown measured from above.
 * @param {object} renderer
 * @param {object} o  { key, species (preset), shaped (applySpeciesControls of its defaults), seed, assets (material bag),
 *   cardRes=512, cardVariants=3, grid, frameSize, nearMax=95, fov=50, aspect=16/9,
 *   scene?: the scene whose lights the tone calibration copies (calibrateImpostorTone),
 *   bakeImpostorFn?: (source, center, opts) => Promise<Group> (e.g. the app's bake worker) }
 */
export async function growForestSpecies(renderer, o) {
  const { key, species: sp, shaped, assets } = o;
  const t0 = performance.now();
  const maxLevel = (shaped.params.levels ?? 3) - 1;
  let cards = null;
  if (sp.foliageType !== 'rosette' && shaped.foliage && (shaped.foliage.leavesPerBranch ?? 1) > 0) {
    const set = await bakeBranchCards(renderer, shaped, assets, {
      size: o.cardRes ?? 512, variants: o.cardVariants ?? 3, cardLevel: maxLevel, foliageOnly: true,
      crossViews: !!shaped.crossedLod2Cards, noFlutter: !!shaped.crossedLod2Cards,
    });
    if (set) cards = { byLevel: new Map([[`${maxLevel}:fol`, set]]), variants: set.variants, centerUniform: set.centerUniform };
  }
  const t1 = performance.now();
  const { group: tree } = buildTree(shaped, o.seed ?? 1, assets, { meshQuality: MESHQ_DEFAULT, branchCards: cards });
  tree.position.set(0, 0, 0);
  tree.updateMatrixWorld(true);
  const fov = o.fov ?? 50;
  const framing = framedSwitchDistance(tree, { fov, aspect: o.aspect ?? 16 / 9, multiplier: sp.lodDistanceMultipliers?.billboard ?? 5.5 });
  const nearDist = Math.min(o.nearMax ?? 95, framing.distance);
  const t2 = performance.now();
  const source = tree.levels.find((l) => l.object.userData.lodName === 'LOD0').object;
  const center = (cards?.centerUniform?.value ?? new Vector3(0, 6, 0)).clone();
  const opts = {
    name: sp.name, lodName: 'LOD3', grid: o.grid, frameSize: o.frameSize, supersample: bakeSamples(sp),
    transmit: lightThroughColour(sp, assets), roughness: meanFoliageRoughness(assets), windWeight: tree.userData.foliageWind,
    light: sp.impostorLight, limbs: sp.impostorLimbs, selfShadowFloor: sp.foliage?.selfShadowFloor,
    canopy: center.toArray(),
  };
  const bb = o.bakeImpostorFn ? await o.bakeImpostorFn(source, center, opts) : await bakeImpostor(renderer, source, opts);
  tree.addLevel(bb, nearDist, 0.05);
  const t3 = performance.now();
  // the card rung's coverage against LOD0's at its own switch first (the forest's merged cards share the set's gain),
  // then the impostor's density against that rung as it now draws
  const lod2At = tree.levels.find((l) => l.object.userData?.lodName === 'LOD2')?.distance;
  const cardCover = lod2At > 0
    ? await calibrateCardCoverage(renderer, { tree, distance: lod2At, fov })
      .catch((e) => { console.warn('[horizon] card coverage calibration failed (species gain):', e); return null; })
    : null;
  const calibration = await calibrateImpostorCoverage(renderer, bb, { rung: lastMeshRung(tree), tree, distance: nearDist, fov, minGain: sp.impostorMinGain })
    .catch((e) => { console.warn('[horizon] calibration failed (gain 1):', e); return null; });
  // the lit tones under the scene's light (o.scene; without one they stay 1): the card rung's against LOD0's leaves at
  // its own switch, then the impostor's against that rung as it now draws
  const cardTone = o.scene && lod2At > 0
    ? await calibrateCardTone(renderer, { tree, distance: lod2At, fov, scene: o.scene })
      .catch((e) => { console.warn('[horizon] card tone calibration failed (tone 1):', e); return null; })
    : null;
  const tone = o.scene
    ? await calibrateImpostorTone(renderer, bb, { rung: lastMeshRung(tree), tree, distance: nearDist, fov, scene: o.scene })
      .catch((e) => { console.warn('[horizon] tone calibration failed (tone 1):', e); return null; })
    : null;
  const t4 = performance.now();
  const crown = crownFromAbove(zenithView(impostorOf(bb))); // its outline from above spaces the stand
  return {
    key, species: sp, tree, cards, nearDist, framedDist: framing.distance, crownRadius: crown.radius, crownArea: crown.area,
    boxRadius: framing.crownRadius, height: framing.height, centerLocal: center,
    transmit: sp.foliage?.transmit ?? TRANSMIT, calibration, tone, cardTone,
    timings: { cardsMs: t1 - t0, treeMs: t2 - t1, impostorMs: t3 - t2, calibrationMs: t4 - t3 },
  };
}

/**
 * Plant a grown mix on a horizon terrain and build everything that draws it: the scatter,
 * the canopy field, the crowns-from-above tile, the shell, the forest's buckets, and the far
 * terrain rings wearing the shell (horizon-terrain.js). Add `.forest.group` and `.far` to a
 * scene, call `.forest.update(camera)` every frame; a terrain of your own (at the origin,
 * unrotated) can take the shell with applyCanopyShell(material, res.shell).
 * @param {object} o  { entries: growForestSpecies results with a `weight`, sampler (makeHorizonSampler), seed,
 *   bands=FOREST_BANDS, extent=4000 (the planted square's half-size), terrain: { grass, grassNormal, rock, rockNormal } }
 */
export function assembleHorizonForest(o) {
  const t0 = performance.now();
  const bands = { ...FOREST_BANDS, ...(o.bands ?? {}) };
  const entries = o.entries;
  const grids = horizonGrids(o.sampler);
  const spec = entries.map((e) => ({ weight: e.weight, crownRadius: e.crownRadius, height: e.height }));
  const scatter = scatterForest({ seed: o.seed ?? 1, species: spec, coverAt: grids.coverAt, heightAt: grids.surfaceHeightAt, extent: o.extent ?? 4000 });
  const field = canopyField(scatter, spec, { worldExtent: grids.radius, coverAt: grids.coverAt });
  const impOf = (e) => impostorOf(e.tree.levels.find((l) => l.object.userData.isImpostor).object);
  const canopy = bakeCanopyTexture(entries.map((e) => ({ view: zenithView(impOf(e)), weight: e.weight })),
    { spacing: scatter.spacing, seed: o.seed ?? 1, scaleRange: scatter.scaleRange });
  const t1 = performance.now();
  const bandU = forestBandUniforms(bands);
  const wsum = entries.reduce((s, e) => s + e.weight, 0) || 1;
  const transmit = [0, 1, 2].map((c) => entries.reduce((s, e) => s + e.transmit[c] * e.weight, 0) / wsum);
  const roughness = entries.reduce((s, e) => s + impOf(e).uniforms.uRoughness.value * e.weight, 0) / wsum;
  const opacity = entries.reduce((s, e) => s + impOf(e).opacity * e.weight, 0) / wsum;
  const shell = makeCanopyShell({ field, canopy, bands, weights: spec.map((s) => s.weight), viewPosUniform: bandU.uViewPos, transmit, roughness, opacity });
  const forest = createHorizonForest({ species: entries, scatter, bands, uniforms: bandU, shell });
  const farMat = farTerrainMaterial(o.terrain ?? {});
  applyCanopyShell(farMat, shell);
  const far = buildFarTerrainMeshes(grids, o.sampler, farMat);
  const t2 = performance.now();
  return {
    entries, scatter, field, canopy, shell, forest, far, farMat, grids,
    timings: { gridsMs: grids.ms, scatterMs: scatter.ms, fieldMs: field.ms, canopyMs: canopy.ms, cpuMs: t1 - t0, buildMs: t2 - t1 },
    dispose() {
      forest.dispose();
      far.traverse((m) => m.geometry?.dispose?.());
      farMat.dispose();
      shell.dispose();
    },
  };
}
