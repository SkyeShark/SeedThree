// What is thinner than a pixel (needles, spines, the shoots of a twig on a card), drawn by the share of a pixel it covers.
// A cut at a fixed alpha makes solid lobes of it from a few steps away: of a picture's smaller levels it keeps the outline.
//
// With several samples a pixel the share goes to the samples (alpha to coverage). Without (the bakes, the shadow map, a page
// that smooths its edges another way) a pattern of pixels lets it through. Either way every card lays a pattern of its own:
// with one for all, the gaps of the card in front lie over the gaps of every card behind it, and a crown never closes.

import { AddEquation, CustomBlending, MaxEquation, OneFactor, ZeroFactor } from 'three/webgpu';
import { uniform, uv, vec2, float, texture, textureSize, dFdx, dFdy, mix, step, fract, varying, screenCoordinate, interleavedGradientNoise } from 'three/tsl';

/**
 * Alpha to coverage takes the share from the colour's alpha, and that alpha is written into the picture as well. On a canvas with an alpha of its
 * own (three's default) the page then shines through every needle: pale ghosts before a solid sky. So the picture keeps the larger alpha of
 * the two, the 1 of whatever solid stands behind.
 */
export const keepsAlpha = (mat) => Object.assign(mat, { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: ZeroFactor, blendEquationAlpha: MaxEquation, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor });

/** 1 while a pass with several samples a pixel is drawn, else 0. Asked at every render, for three keeps one shader for a
 *  material whatever passes draw it: decided while the shader is built, it was wrong once antialiasing was switched. */
export const sampled = uniform(0).onRenderUpdate(({ renderer }) => (renderer.currentSamples > 1 ? 1 : 0));

/** How many texels of a picture lie in one pixel, along the closer packed way. */
export function texelsInPixel(map, at = uv()) {
  const size = vec2(textureSize(texture(map), 0));
  return dFdx(at).mul(size).length().max(dFdy(at).mul(size).length());
}

/** A fine pattern over the screen, 0..1; `card`: a number that differs from card to card, which moves it. */
const ownPattern = (card) => {
  const k = varying(fract(card.mul(733.1)).mul(61).floor()).setInterpolation('flat');
  return interleavedGradientNoise(screenCoordinate.xy.add(k.mul(5.588238)));
};

/**
 * Draw a material by its share. Its colour node must carry no alpha of its own.
 * @param {object} mat  a node material
 * @param {object} by
 * @param {Node} by.share  0..1, how much of the surface is there
 * @param {Node} by.card   a number of the card's own (leaves and twig cards: their aThickness)
 * @param {Node} [by.cut]  the alpha that cuts it where it is wider than a pixel
 * @param {Node} [by.fine]  0 where it is wider than a pixel, 1 where it runs together (default: everywhere)
 * @param {Node} [by.gone]  true where this pass leaves the card out (the shadow pass keeps it)
 */
export function drawByShare(mat, by) {
  const { share, card, cut = float(0.4), fine = float(1), gone = null } = by;
  const pattern = ownPattern(card), pass = mix(cut, pattern.mul(0.94).add(0.03), fine);
  // more here and less there, by the card's own pattern, and the same in the mean: so cards one behind the other add up
  const spread = pattern.sub(0.5).mul(2).mul(share.min(share.oneMinus())).mul(fine);
  mat.alphaTest = 0; mat.alphaTestNode = null; mat.alphaToCoverage = true; keepsAlpha(mat);
  mat.opacityNode = mix(step(pass, share), share.add(spread), sampled);
  const there = share.greaterThan(mix(pass, float(0.03), sampled));
  mat.maskNode = gone ? there.and(gone.not()) : there;
  mat.maskShadowNode = share.greaterThan(pass);
  Object.defineProperty(mat.userData, 'byShare', { value: by, configurable: true }); // for its copies in the forest and the calibrations; no glTF extra
  return mat;
}
