// The light that comes through leaves, by three's MeshSSSNodeMaterial: one set of numbers for every rung of every tree, its
// leaves, its twig cards, its impostor and the far forest, and for the files other programs draw it from (export-glb.js).
//
// A leaf lets through about as much light as it throws back, in a yellower green and hardly any blue. three adds this light
// without the 1 / pi of its diffuse light, so these numbers are small: a leaf before the sun is a few times as bright as one
// in the sun, and stays green. (At a scale of 3 it was forty times as bright and ran to white.)

import { acos, diffuseColor, dot, normalView, positionViewDirection, uniform, vec3 } from 'three/tsl';

export const LEAF_LIGHT = { ambient: 0.1, distortion: 0.3, power: 3.5, scale: 0.7 };

/** What passes a broad leaf of middling thickness (linear); a species says its own with foliage.transmit. */
export const TRANSMIT = [0.36, 0.62, 0.06];

/**
 * The light inside a crown: what the sunlit leaves around a leaf throw at it and let through to it, from every side. They are of
 * its own kind, so what they throw back has its own colour (green among leaves, pink among a redbud's blossoms), and what they let
 * through is the species' `transmit`. As shares of the sun's light: half of it goes either way, and about half of the leaves around are in
 * the sun; for a green leaf 5, 9 and 2 % of its red, green and blue. Without it a crown's shaded side had the blue sky's light
 * alone and was a cold black.
 */
export const GLOW = { back: 0.43, through: 0.073 };
export const crownGlow = (transmit = TRANSMIT) => transmit.map((t) => t * GLOW.through);

/**
 * How much of a lamp's reflection a leaf can show: all of it from the side the lamp shines on, none from the other. Here for
 * leaves of every lean: the share of them that turn the same side to lamp and viewer.
 * @param L, V  toward the lamp and the viewer, view space
 */
export const glossOfMany = (L, V) => acos(dot(L, V).clamp(-1, 1)).div(-Math.PI).add(1);

/**
 * The mirror light of leaves of every lean seen as one (twig cards, far pictures), a factor on the lamp's light: wherever one stands, some
 * of them throw the lamp at the viewer, evenly over the lit side of the crown. As much of it as a leaf mirrors at half the angle between lamp
 * and viewer (Fresnel, f0 0.04), spread over the whole sphere. By the picture's one round normal a glossy leaf's mirror light
 * gathered at one place instead, a white patch at the crown's rim before the sun.
 * @param L, V, N  toward the lamp, toward the viewer, and the crown's normal, view space
 */
export const mirrorOfMany = (L, V, N) => {
  const half = dot(L, V).clamp(-1, 1).add(1).div(2).sqrt();
  return half.oneMinus().pow(5).mul(0.96).add(0.04).div(4 * Math.PI).mul(dot(N, L).mul(2).add(0.5).clamp(0, 1));
};

/**
 * Sets a MeshSSSNodeMaterial's light through leaves; its colour is the caller's (thicknessColorNode). And its gloss: a crown is
 * shaded by round normals, so against the sun every leaf at its rim lay in grazing light and shone white, though the viewer sees
 * the side the sun doesn't reach. 'many', for pictures of many leaves: their mirror light is mirrorOfMany. `gloss(L, V, builder)`,
 * for single ones: what share of it is left. null leaves it as it is, and the crown's glow out.
 * `leafy`: the share of leaf where a picture shows wood besides (none of this on wood); `transmit`: the species' own.
 */
export function shineThrough(mat, { ambient, distortion, power, scale } = LEAF_LIGHT, gloss = 'many', { leafy = null, transmit } = {}) {
  if (gloss) {
    const lighting = mat.setupLightingModel;
    mat.setupLightingModel = function (builder) {
      const model = lighting.call(this, builder), direct = model.direct;
      model.direct = function (input, b) { // (three's direct light takes no other limit: its f90 is 1 whatever the material says)
        const { reflectedLight, lightDirection, lightColor } = input, many = gloss === 'many', mirror = reflectedLight.directSpecular;
        const share = many ? leafy?.oneMinus() ?? null : gloss(lightDirection, positionViewDirection, b);
        direct.call(this, { ...input, reflectedLight: { ...reflectedLight, directSpecular: { addAssign: (light) => share && mirror.addAssign(light.mul(share)) } } }, b);
        if (many) mirror.addAssign(lightColor.mul(mirrorOfMany(lightDirection, positionViewDirection, normalView)).mul(leafy ?? 1));
        // the crown's glow: from the sun as it is before any shadow (a lamp beside the tree lights no crown through)
        const { lightNode } = input, sun = lightNode?.light?.isDirectionalLight ? lightNode.baseColorNode ?? lightNode.colorNode : null;
        if (sun) reflectedLight.directDiffuse.addAssign(sun.mul(diffuseColor.rgb.mul(GLOW.back).add(vec3(...crownGlow(transmit ?? undefined)))).mul(diffuseColor.rgb).div(Math.PI).mul(leafy ?? 1));
      };
      return model;
    };
  }
  mat.thicknessAmbientNode = uniform(ambient);             // from every side: canopies are not black inside
  mat.thicknessDistortionNode = uniform(distortion);
  mat.thicknessPowerNode = uniform(power);
  mat.thicknessScaleNode = uniform(scale);
  mat.thicknessAttenuationNode = uniform(1);
}
