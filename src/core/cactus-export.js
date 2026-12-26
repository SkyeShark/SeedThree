// A ribbed cactus (cactus-body.js) for programs without its materials, an exported .glb above all: skin, cork and rows of
// spines as plain meshes with plain glTF materials.

import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial, SRGBColorSpace, Texture } from 'three/webgpu';
import { cactusLayers } from './cactus-body.js';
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

/**
 * What an export writes for a level's meshes: { body(mesh), rows(mesh) }, each a list of plain meshes. The materials are made
 * once, when first asked for. export-glb.js calls them through a mesh's userData.exportLayers.
 */
export function cactusExports(assets, plant) {
  let made = null;
  const materials = () => (made ??= {
    skin: new MeshStandardMaterial({ name: `${plant}_skin`, map: assets.barkTexture, normalMap: assets.barkNormal, roughnessMap: assets.barkRoughness, metalness: 0, vertexColors: true }),
    cork: assets.corkTexture ? new MeshStandardMaterial({ name: `${plant}_cork`, map: corkPicture(assets), normalMap: assets.corkNormal, roughnessMap: assets.corkRoughness, metalness: 0, vertexColors: true, alphaTest: 0.5 }) : null,
    spines: Object.assign(new MeshStandardMaterial({ name: `${plant}_spines`, map: assets.leafTexture, normalMap: assets.leafNormal, roughnessMap: assets.leafRoughness, metalness: 0, alphaTest: 0.4, side: DoubleSide }), { userData: { ...assets.spineMat?.userData.gltfDiffuseTransmission && { gltfDiffuseTransmission: assets.spineMat.userData.gltfDiffuseTransmission } } }),
  });
  const named = (geometry, material, mesh, end) => Object.assign(new Mesh(geometry, material), { name: mesh.name.replace(/_[a-z]+$/, `_${end}`) });
  return {
    body(mesh) {
      const { skin, cork } = cactusLayers(mesh.geometry), m = materials();
      return [named(skin, m.skin, mesh, 'branches'), ...(cork && m.cork ? [named(cork, m.cork, mesh, 'cork')] : [])];
    },
    rows: (mesh) => [named(plainRows(mesh.geometry), materials().spines, mesh, 'spines')],
  };
}
