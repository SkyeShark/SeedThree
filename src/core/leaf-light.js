// The light that comes through leaves, by three's MeshSSSNodeMaterial: one set of numbers for every rung of every tree, its
// leaves, its twig cards, its impostor and the far forest, and for the files other programs draw it from (export-glb.js).
//
// A leaf lets through about as much light as it throws back, in a yellower green and hardly any blue. three adds this light
// without the 1 / pi of its diffuse light, so these numbers are small: a leaf before the sun is a few times as bright as one
// in the sun, and stays green. (At a scale of 3 it was forty times as bright and ran to white.)

import { uniform } from 'three/tsl';

export const LEAF_LIGHT = { ambient: 0.1, distortion: 0.3, power: 3.5, scale: 0.7 };

/** What passes a broad leaf of middling thickness (linear); a species says its own with foliage.transmit. */
export const TRANSMIT = [0.36, 0.62, 0.06];

/** Sets a MeshSSSNodeMaterial's light through leaves; its colour is the caller's (thicknessColorNode). */
export function shineThrough(mat, { ambient, distortion, power, scale } = LEAF_LIGHT) {
  mat.thicknessAmbientNode = uniform(ambient);             // from every side: canopies are not black inside
  mat.thicknessDistortionNode = uniform(distortion);
  mat.thicknessPowerNode = uniform(power);
  mat.thicknessScaleNode = uniform(scale);
  mat.thicknessAttenuationNode = uniform(1);
}
