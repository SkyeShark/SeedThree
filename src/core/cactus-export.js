// A ribbed cactus (cactus-body.js) for programs without its materials, an exported .glb above all: skin, cork and rows of
// spines as plain meshes with plain glTF materials.

import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, Mesh, MeshStandardMaterial, SRGBColorSpace, Texture } from 'three/webgpu';
import { cactusLayers, foldShade, FAR_RIBS } from './cactus-body.js';
import { readTexturePixels } from './coverage-mips.js';

const OLD = 0.58;                                          // from this age on a row wears the old areoles' picture (cactus-material.js blends about it)

// The cork's colour, darker in its cracks, with its height as the alpha it is cut by (cactusLayers).
function corkPicture({ corkTexture, corkHeight }) {
  const colour = readTexturePixels(corkTexture), height = readTexturePixels(corkHeight);
  if (!colour || height?.data.length !== colour.data.length) return corkTexture;
  const { width, height: rows } = colour, data = new Uint8ClampedArray(colour.data), canvas = new OffscreenCanvas(width, rows);
  for (let i = 0; i < data.length; i += 4) {
    const h = height.data[i] / 255, shade = Math.min(1, 0.35 + 0.9 * h) ** (1 / 2.2); // (linear light, on sRGB values)
    for (let c = 0; c < 3; c++) data[i + c] *= shade;
    data[i + 3] = Math.round(127.5 + 127.5 * h);
  }
  canvas.getContext('2d').putImageData(new ImageData(data, width, rows), 0, 0);
  const out = new Texture(canvas);
  for (const key of ['flipY', 'wrapS', 'wrapT', 'magFilter', 'minFilter']) out[key] = corkTexture[key];
  out.colorSpace = SRGBColorSpace;
  return out;
}

// The rows with every piece of a ribbon in one picture, the young areoles' or the old ones': no shader blends the two.
function plainRows({ attributes: { position, normal, uv, aRow }, index: { array }, drawRange }) {
  const made = new Map(), index = [], pos = [], nrm = [], uvs = [], end = Math.min(array.length, drawRange.count);
  for (let i = 0; i < end; i += 6) {
    let age = 0; for (let k = i; k < i + 6; k++) age += (aRow.getX(array[k]) + (aRow.getY(array[k]) - 0.5) * 0.3) / 6;
    const old = age > OLD ? 1 : 0;
    for (let k = i; k < i + 6; k++) {
      const v = array[k], key = v * 2 + old;
      if (!made.has(key)) {
        made.set(key, made.size);
        pos.push(position.getX(v), position.getY(v), position.getZ(v)); nrm.push(normal.getX(v), normal.getY(v), normal.getZ(v)); uvs.push(uv.getX(v) + old * 0.25, uv.getY(v));
      }
      index.push(made.get(key));
    }
  }
  const g = new BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2]]) g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  g.setIndex(index);
  return g;
}

// The skin for a mesh without ribs: FAR_RIBS of them drawn into the picture, colour and relief, each with a part of the skin's
// own picture, the row of areoles along its crest (what cactus-material.js does with aSkin.w).
function ribbedSkin({ barkTexture, barkNormal }) {
  const from = { colour: readTexturePixels(barkTexture), relief: readTexturePixels(barkNormal) }, W = 512, H = 512, cell = W / FAR_RIBS;
  if (!from.colour || !from.relief) return { map: barkTexture, normalMap: barkNormal };
  const colour = new Uint8ClampedArray(W * H * 4), relief = new Uint8ClampedArray(W * H * 4), row = [150, 134, 116]; // (areoles neither young nor old, sRGB)
  const look = ({ data, width, height }, u, v, k) => data[((Math.floor(v * height) % height) * width + (Math.floor(u * width) % width)) * 4 + k];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const rib = Math.floor(x / cell), u = (x + 0.5) / cell - rib, crest = Math.sin(Math.PI * u), across = Math.cos(Math.PI * u), at = (y * W + x) * 4;
    const su = (rib * 0.618034 + u * 0.2) % 1, sv = ((y + 0.5) / H + rib * 0.381966) % 1, shade = foldShade(u) ** (1 / 2.2), k = Math.min(1, Math.max(0, (crest - 0.93) / 0.065)), line = 0.75 * k * k * (3 - 2 * k); // (a rib is a fifth of the picture's 0.6 m)
    for (let c = 0; c < 3; c++) colour[at + c] = (look(from.colour, su, sv, c) * (1 - line) + row[c] * line) * shade;
    const slope = across * Math.max(0.08, crest) ** -0.38 * 1.1, n = [look(from.relief, su, sv, 0) / 127.5 - 1 - slope, look(from.relief, su, sv, 1) / 127.5 - 1, 1], l = Math.hypot(...n);
    for (let c = 0; c < 3; c++) relief[at + c] = 127.5 + 127.5 * n[c] / l;
    colour[at + 3] = relief[at + 3] = 255;
  }
  const drawn = (data) => { const canvas = new OffscreenCanvas(W, H); canvas.getContext('2d').putImageData(new ImageData(data, W, H), 0, 0); return new Texture(canvas); };
  const texture = (data, like) => {
    const out = typeof OffscreenCanvas === 'undefined' ? new DataTexture(new Uint8Array(data.buffer), W, H) : drawn(data); // (Node and Deno have none)
    for (const key of ['flipY', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'colorSpace']) out[key] = like[key];
    return out;
  };
  return { map: texture(colour, barkTexture), normalMap: texture(relief, barkNormal) };
}

/**
 * What an export writes for a level's meshes: { body(mesh), rows(mesh) }, each a list of plain meshes. The materials are made
 * once, when first asked for. export-glb.js calls them through a mesh's userData.exportLayers.
 */
export function cactusExports(assets, plant) {
  let made = null;
  const materials = () => (made ??= {
    skin: new MeshStandardMaterial({ name: `${plant}_skin`, map: assets.barkTexture, normalMap: assets.barkNormal, roughnessMap: assets.barkRoughness, metalness: 0, vertexColors: true }),
    far: new MeshStandardMaterial({ name: `${plant}_skin_far`, ...ribbedSkin(assets), roughnessMap: assets.barkRoughness, metalness: 0, vertexColors: true }),
    cork: assets.corkTexture ? new MeshStandardMaterial({ name: `${plant}_cork`, map: corkPicture(assets), normalMap: assets.corkNormal, roughnessMap: assets.corkRoughness, metalness: 0, vertexColors: true, alphaTest: 0.5 }) : null,
    spines: Object.assign(new MeshStandardMaterial({ name: `${plant}_spines`, map: assets.leafTexture, normalMap: assets.leafNormal, roughnessMap: assets.leafRoughness, metalness: 0, alphaTest: 0.4, side: DoubleSide }), { userData: { ...assets.spineMat?.userData.gltfDiffuseTransmission && { gltfDiffuseTransmission: assets.spineMat.userData.gltfDiffuseTransmission }, byShare: 1.07 } }),
  });
  const named = (geometry, material, mesh, end) => Object.assign(new Mesh(geometry, material), { name: mesh.name.replace(/_[a-z]+$/, `_${end}`) });
  return {
    body(mesh) {
      const { skin, cork } = cactusLayers(mesh.geometry), m = materials();
      return [named(skin, mesh.geometry.attributes.aSkin.getW(0) ? m.far : m.skin, mesh, 'branches'), ...(cork && m.cork ? [named(cork, m.cork, mesh, 'cork')] : [])];
    },
    rows: (mesh) => [named(plainRows(mesh.geometry), materials().spines, mesh, 'spines')],
  };
}
