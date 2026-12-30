// What a ribbed cactus (cactus-body.js) is made of: its skin, and the rows of spines on its ribs.
//
// Both take the colours of the things themselves. How the plant looks in a scene is up to the scene's light: nothing in
// here knows whether it stands on sand, on grass or in snow.

import { MeshStandardNodeMaterial, MeshSSSNodeMaterial, DoubleSide, Vector3, Color } from 'three/webgpu';
import { attribute, texture, uniform, varying, uv, vec2, vec3, float, mix, smoothstep, clamp, fract, floor, sin, cos, hash, dFdx, dFdy, normalMap, normalViewGeometry, positionView, positionGeometry, shadow, screenCoordinate, textureSize, fwidth, positionWorld, normalWorldGeometry } from 'three/tsl';
import { keepsAlpha, sampled } from './by-share.js';
import { barkWindPosition, instancedBarkWindPosition } from './wind.js';
import { noises } from './noise-volume.js';

const CORK_TILES = 1.5;                                    // the cork's picture covers 0.4 m, the skin's 0.6 m
const YOUNG = [1.03, 1.0, 0.62], ROW_YOUNG = [0.47, 0.36, 0.24], ROW_OLD = [0.135, 0.113, 0.11]; // (linear)

/**
 * Waxy skin with cork creeping over it.
 *   - Every rib looks into its own part of the picture, and the seam between two lies in the fold: a column 8 m high never
 *     shows the picture's repeat.
 *   - Towards the tip the skin is young: yellower, unmarked. Below it greys, scars, and at the foot, round the necks of the
 *     arms and in old wounds cork grows over it, the high plates of its picture first (assets.corkHeight), with a dark rim
 *     where it meets living skin.
 *   - Faint cross bands, paler and darker, tell one year's growth from the next.
 *   - Rungs whose mesh leaves the ribs out (aSkin.w) get them shaded, with the row of spines as a line on the crest.
 */
export function makeCactusSkinMaterial(assets = {}, { instanced = false, dials = null } = {}) {
  const own = dials ?? { damage: uniform(assets.barkDamage ?? 0.3), seed: uniform(new Vector3()), tint: uniform(new Vector3(1, 1, 1)) };
  const mat = new MeshStandardNodeMaterial({ map: assets.barkTexture ?? null, normalMap: assets.barkNormal ?? null, roughnessMap: assets.barkRoughness ?? null, roughness: assets.barkRoughness ? 1 : 0.55, metalness: 0, color: assets.barkTexture ? 0xffffff : 0x6d8a55 });
  if (assets.barkTexture) {
    const skin = attribute('aSkin', 'vec4'), rib = varying(skin.x).setInterpolation('perspective', 'centroid'), age = varying(skin.y), woody = varying(skin.z), drawn = varying(skin.w);
    const u = fract(rib), k = floor(rib), crest = sin(u.mul(Math.PI)).max(0);
    // Ribs a few pixels wide would flicker black and white. So each side of a rib is looked up inside itself (centroid), where
    // multisampling averages the two; and the narrower they get, the more each is its own mean.
    const fine = smoothstep(0.2, 0.5, fwidth(varying(skin.x))).oneMinus(), fold = (dark, to, mean) => mix(float(mean), mix(float(dark), float(1), smoothstep(0, to, crest)), fine);
    const at = uv().add(vec2(hash(k.add(7)), hash(k.add(91)))), dx = dFdx(uv()), dy = dFdy(uv());
    const look = (map, scale = 1) => texture(map, at.mul(scale)).grad(dx.mul(scale), dy.mul(scale));
    const place = positionGeometry.add(own.seed), patches = noises(place.mul(0.9)).x, wounds = noises(place.mul(vec3(4.6, 2.1, 4.6))).y;
    const years = noises(vec3(uv().y.mul(3.4).add(patches.mul(0.12)), own.seed.x, own.seed.z)).z;
    let colour = look(assets.barkTexture).rgb.mul(mix(vec3(...YOUNG), vec3(1), smoothstep(0, 0.45, age))).mul(patches.mul(0.13).add(years.mul(0.16)).add(1)).mul(fold(0.6, 0.6, 0.9));
    const row = mix(float(0.14), smoothstep(0.93, 0.995, crest), fine).mul(drawn).mul(0.75);
    colour = mix(colour, mix(vec3(...ROW_YOUNG), vec3(...ROW_OLD), smoothstep(0.35, 0.8, age)), row);
    let rough = assets.barkRoughness ? look(assets.barkRoughness).g : float(0.55), bump = assets.barkNormal ? look(assets.barkNormal).xy.mul(2).sub(1) : vec2(0);
    if (assets.corkTexture) {
      const scar = smoothstep(0.34, 0.62, wounds).mul(age).mul(own.damage).mul(2.4), patchy = noises(place.mul(vec3(7, 2.1, 7))).w;
      const high = assets.corkHeight ? look(assets.corkHeight, CORK_TILES).r : float(0.5), reach = woody.mul(2.7).sub(1.3).add(patchy.mul(1.2).mul(smoothstep(0, 0.2, woody))).max(scar.mul(2).sub(1.3));
      const cork = clamp(reach.add(high.sub(0.5).mul(0.9)).mul(5).add(0.5), 0, 1), rim = cork.mul(cork.oneMinus()).mul(4);
      // where it advances the skin dies first: dark cracks, most in the folds
      const dying = smoothstep(-0.95, -0.1, reach).mul(cork.oneMinus()).mul(smoothstep(0.5, 0.72, noises(place.mul(vec3(17, 2.3, 17))).z.mul(0.5).add(0.5).add(crest.oneMinus().mul(0.2)))), dark = rim.mul(0.75).max(dying.mul(0.85));
      colour = mix(mix(colour, look(assets.corkTexture, CORK_TILES).rgb.mul(clamp(high.mul(0.9).add(0.35), 0, 1)), cork), vec3(0.045, 0.038, 0.034), dark);
      if (assets.corkRoughness) rough = mix(rough, look(assets.corkRoughness, CORK_TILES).g, cork);
      rough = mix(rough, float(0.9), dark);
      if (assets.corkNormal) bump = mix(bump, look(assets.corkNormal, CORK_TILES).xy.mul(2).sub(1), cork);
    }
    mat.colorNode = colour.mul(own.tint);
    mat.roughnessNode = rough;
    // the slope of a rib about the axis (cactus-body.js ribProfile), where the mesh has none
    const across = cos(u.mul(Math.PI)), slope = mix(across.sign().mul(0.75), across.mul(crest.max(0.08).pow(-0.38)).mul(1.1), fine).mul(drawn);
    mat.normalNode = normalMap(vec3(bump.sub(vec2(slope, 0)), 1).normalize().mul(0.5).add(0.5));
    mat.aoNode = fold(0.45, 0.65, 0.85);
    // where the ribs are drawn, their shade is too: the shadow map is asked from above the crests, or the flat folds would shade themselves again
    mat.receivedShadowPositionNode = positionWorld.add(normalWorldGeometry.mul(drawn.mul(0.045)));
  }
  mat.metalnessNode = float(0);
  mat.positionNode = instanced ? instancedBarkWindPosition() : barkWindPosition();
  mat.userData.barkDamage = own.damage; mat.userData.barkSeed = own.seed; mat.userData.barkTint = own.tint; // the "Bark" dials write their .value
  if (!instanced) mat.userData.groveTwin = () => makeCactusSkinMaterial(assets, { instanced: true, dials: own });
  return mat;
}

const CUT = 0.4;
const GLOW = [0.80, 0.62, 0.30];                           // light through a golden spine

/**
 * The rows of areoles. A spine is thinner than a pixel almost everywhere, so the ribbons are drawn by the share of a pixel
 * they cover: alpha to coverage; without multisampling, as in the far picture's bake, by a cut at CUT, and where a whole
 * row is only a few pixels wide by a fine pattern that lets the same share of them through (a cut would drop it). With
 * the sun behind the plant the young ones light up in gold, as far as the body does not shade them.
 */
export function makeAreoleMaterial(assets = {}, sunLight = null, { instanced = false, tint = null } = {}) {
  const map = assets.leafTexture ?? null, mat = new MeshSSSNodeMaterial({ map, roughness: 0.75, metalness: 0, side: DoubleSide, color: map ? 0xffffff : 0xcdb98c });
  mat.color = tint ?? mat.color;                           // (the grove's twin follows the same dial)
  const glow = uniform(new Color().setRGB(...GLOW)); let through = glow, relief = null;
  if (map) {
    const row = attribute('aRow', 'vec2'), age = varying(row.x), own = varying(row.y);
    const young = uv(), old = young.add(vec2(0.25, 0)), k = smoothstep(0.42, 0.74, age.add(own.sub(0.5).mul(0.3)));
    const a = texture(map, young), b = texture(map, old), cover = mix(a.a, b.a, k).mul(1.07).min(1); // (a cushion is whole: at a hair under 1 it showed the samples' pattern)
    mat.colorNode = vec3(mix(a.rgb.mul(a.a), b.rgb.mul(b.a), k).div(cover.max(1e-3))).mul(own.sub(0.5).mul(0.24).add(1)).mul(uniform(mat.color));
    mat.alphaToCoverage = true; keepsAlpha(mat);
    const texels = vec2(textureSize(texture(map), 0)), step = dFdx(young).mul(texels).length().max(dFdy(young).mul(texels).length()); // (the picture's texels in one pixel)
    const share = mix(float(CUT), fract(fract(screenCoordinate.x.floor().mul(0.06711056).add(screenCoordinate.y.floor().mul(0.00583715))).mul(52.9829189)).mul(0.94).add(0.03), smoothstep(8, 24, step));
    mat.opacityNode = mix(cover.sub(share).mul(8).add(0.5).clamp(0, 1), cover, sampled);
    mat.maskNode = cover.greaterThan(mix(share, float(0.03), sampled));
    mat.userData.coverageCut = CUT;
    if (assets.leafNormal) {
      // the picture's relief about the ribbon's own normal, on the picture's axes as they lie on the screen
      const N = normalViewGeometry, dx = dFdx(positionView), dy = dFdy(positionView), ux = dFdx(young), uy = dFdy(young), p = dy.cross(N), q = N.cross(dx);
      const T = p.mul(ux.x).add(q.mul(uy.x)), B = p.mul(ux.y).add(q.mul(uy.y)), size = T.dot(T).max(B.dot(B)).max(1e-20).inverseSqrt().mul(dx.cross(dy).dot(N).sign());
      const n = mix(texture(assets.leafNormal, young).xyz, texture(assets.leafNormal, old).xyz, k).mul(2).sub(1);
      relief = T.mul(size).mul(n.x).add(B.mul(size).mul(n.y)).add(N.mul(n.z)).normalize();
    }
    if (assets.leafRoughness) mat.roughnessNode = mix(texture(assets.leafRoughness, young).g, texture(assets.leafRoughness, old).g, k);
    if (assets.leafTranslucency) through = glow.mul(mix(texture(assets.leafTranslucency, young).r, texture(assets.leafTranslucency, old).r, k));
  }
  mat.normalNode = relief ?? normalViewGeometry;           // a ribbon is lit as the tuft it stands for, the same from both sides
  mat.thicknessColorNode = sunLight?.shadow ? through.mul(shadow(sunLight, sunLight.shadow)) : through;
  mat.userData.bakeThicknessNode = through;                // the far picture is lit without the shadow map
  mat.thicknessDistortionNode = uniform(0.35); mat.thicknessAmbientNode = uniform(0.03); mat.thicknessAttenuationNode = uniform(1); mat.thicknessPowerNode = uniform(5); mat.thicknessScaleNode = uniform(2.5);
  mat.userData.gltfDiffuseTransmission = { factor: 0.6, color: GLOW, map: assets.leafTranslucency ?? null, light: { color: GLOW, ambient: 0.03, distortion: 0.35, power: 5, scale: 2.5 } };
  mat.positionNode = instanced ? instancedBarkWindPosition() : barkWindPosition();
  if (!instanced) mat.userData.groveTwin = () => makeAreoleMaterial(assets, null, { instanced: true, tint: mat.color });
  return mat;
}
