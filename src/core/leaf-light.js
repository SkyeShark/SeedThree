// The light on leaves and petals: what they throw back, what comes through them and what their wax mirrors, one set of rules for every rung of
// every tree, its leaves, its twig cards, its impostor and the far forest, and for the files other programs draw it from (export-glb.js).
//
// The pictures say how much, point by point (scripts/texture/leaf_optics.py): the leaf's own colour R without any mirror light in it, and T,
// the light it lets through. Both are measured shares of the light that falls on it: a thin maple leaf throws back 4, 8 and 0 % of red, green
// and blue and lets 10, 13 and 1 % through; a holly's throws back 5 % of the green and lets 4 through. On top comes the wax, 4 % of everything
// around, white, from wherever the leaf happens to mirror it: sun, sky or ground.

import { acos, attribute, cameraViewMatrix, cameraWorldMatrix, diffuseColor, dot, exp2, faceDirection, float, Fn, length, luminance, max, min, mix, modelWorldMatrix, mx_noise_float, normalView, normalViewGeometry, positionViewDirection, roughness, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl';

/**
 * Light through leaves of every lean at once (twig cards, far pictures), seen against a lamp: pow(saturate(dot(V, -L)), power) * scale + ambient,
 * times T and the lamp's light. Exactly it is 2 (sin g - g cos g) / 3 pi^2, g the angle between lamp and viewer (each leaf passes T cos / pi, and a share
 * of them turns one side to the lamp and the other to the viewer); these numbers follow that within a tenth from side light to full back light.
 * (three adds this light without the 1 / pi of its diffuse light: it is in these numbers.)
 */
export const LEAF_LIGHT = { ambient: 0.028, distortion: 0, power: 0.6, scale: 0.165 };

/** T of a thin leaf where it is brightest, over 0.7 (linear; the 0.7 is the mean of the thickness each leaf draws, aThickness); a species says its own with foliage.transmit. */
export const TRANSMIT = [0.23, 0.28, 0.025];

const WAX = 0.04, TYPICAL = [0.034, 0.07, 0.003]; // what the wax mirrors in all directions together; R of a common leaf

/**
 * The light inside a crown: a leaf's neighbours, some half of them in the sun, throw what they reflect and let through at it from every side, about an
 * eighth of the sun's light times (R + wax + T); and the leaf again throws back R of that and lets T through. Without it a crown's shaded
 * side had the blue sky's light alone and was a cold black.
 */
export const GLOW = 0.12;
const glowOf = (R, T) => R.add(T).add(WAX).mul(R.add(T)).mul(GLOW / Math.PI);

/** The same for the files (docs/engine-export.md): there it reads (0.43 R + crownGlow) R / pi. */
export const crownGlow = (transmit = TRANSMIT) => transmit.map((t, i) => { const T = t * 0.45, R = TYPICAL[i]; return Math.max(0, GLOW * (R + WAX + T) * (R + T) / R - 0.43 * R); });

/** The sky a leaf at the crown's surface sees past its neighbours, on average: on the side the viewer sees, and on the far one. */
const OPEN = [0.8, 0.45];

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

/** One leaf's glint of a lamp (GGX, f0 0.04), a factor on the lamp's light. No leaf is flat: its own bending, some twenty degrees, spreads it (0.16, a slope of 0.4 squared). nl, nv: its cosines to lamp and viewer. */
const glint = (N, L, V, nl, nv) => {
  const H = L.add(V).normalize(), nh = dot(N, H).clamp(0, 1), vh = dot(V, H).clamp(0, 1), a2 = roughness.pow(4).add(0.16), d = nh.mul(nh).mul(a2.sub(1)).add(1);
  const reach = nl.mul(nv.mul(nv).mul(a2.oneMinus()).add(a2).sqrt()).add(nv.mul(nl.mul(nl).mul(a2.oneMinus()).add(a2).sqrt()));
  return vh.oneMinus().pow(5).mul(0.96).add(0.04).mul(a2).div(d.mul(d).mul(Math.PI)).mul(0.5).div(max(reach, 1e-3)).mul(nl);
};

/** The share of the light around it that a surface mirrors (0.04 head on, more at a slant): Karis' short form of the GGX tables. nv: the cosine between its normal and the viewer. */
const mirrored = (rough, nv) => {
  const r = vec4(-1, -0.0275, -0.572, 0.022).mul(rough).add(vec4(1, 0.0425, 1.04, -0.04)).toVar();
  const a = min(r.x.mul(r.x), exp2(nv.mul(-9.28))).mul(r.x).add(r.y).mul(1.04).toVar();
  return r.z.sub(a).mul(0.04).add(r.w).add(a);
};

/** What a scene's hemisphere lights shed, as radiance: { sky, ground }. null: there are none, or the scene has an environment picture, which three mirrors itself. */
const around = (mat, builder) => {
  if (builder.environmentNode || mat.envNode || mat.envMap) return null;
  const lights = (builder.lightsNode?.getLightNodes?.(builder) ?? []).filter((n) => n.groundColorNode), sum = (k) => lights.map((n) => n[k]).reduce((a, b) => a.add(b)).div(Math.PI);
  return lights.length ? { sky: sum('colorNode'), ground: sum('groundColorNode') } : null;
};
const upInView = () => cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;

/** The light of a scene's lamps and sky, handed to `mat`'s lighting model with three's own as the last word. */
function relight(mat, { direct = null, indirect = null }) {
  const before = mat.setupLightingModel;
  mat.setupLightingModel = function (builder) {
    const model = before.call(this, builder), own = { direct: model.direct, indirect: model.indirect };
    if (direct) model.direct = function (input, b) { direct(input, b, (changed = input) => own.direct.call(this, changed, b), this); };
    if (indirect) model.indirect = function (b) { indirect(b); own.indirect.call(this, b); }; // (ours first: three's occlusion dims it too)
    return model;
  };
}

/** The sky and the ground as a surface mirrors them. three's hemisphere light only colours a surface, nothing mirrors it; so in the shade a waxy leaf was dull green paper, though much of what one sees of it there is the sky. */
const mirroredSky = (from, N, V, out, open) => {
  const nv = dot(N, V).clamp(0, 1).toVar(), ray = N.mul(nv.mul(2)).sub(V).toVar(), w = roughness.mul(0.5).add(0.15);
  let light = mix(from.ground, from.sky, smoothstep(w.negate(), w, dot(ray, upInView()))).mul(mirrored(roughness, nv));
  if (out) light = light.mul(smoothstep(-0.2, 0.7, dot(ray, out))); // (where the mirrored ray goes back into the crown other leaves are in the way)
  return open ? light.mul(open) : light;
};
/** The same for leaves of every lean seen as one: the average over them, by the area each shows (fitted to a sum over 6000 of them, to a thousandth). */
const mirroredSkyOfMany = (from, N, V) => {
  const nv = dot(N, V), all = roughness.mul(0.0129).sub(0.0116).mul(nv).add(0.0281).sub(roughness.mul(0.0233));
  return mix(from.ground, from.sky, dot(N, upInView()).mul(0.445).add(0.5)).mul(all.max(0));
};

/** The sky mirrored by a surface in the round, a petal, a fruit. `open`: the share of the sky it sees at all. */
export function mirrorSky(mat, open = null) {
  relight(mat, { indirect: (b) => { const from = around(mat, b); if (from) b.context.reflectedLight.indirectSpecular.addAssign(mirroredSky(open ? { sky: lowDown(from.sky, open), ground: from.ground } : from, normalView, positionViewDirection, null, open)); } });
}

// Light spreads inside a leaf: what comes through it follows its blade, not the relief of its veins, and no ridge of that relief catches a sun that stands behind the blade.
// (By the veins' own slopes a blade the sun just grazes was a confetti of lit and shone-through specks.)
const onThisSide = (blade, L) => smoothstep(-0.12, 0.12, dot(blade, L));

/**
 * A petal is a thin sheet: what falls on its far side, sun or sky, comes through in its own colour, to every side alike. With three's
 * glow alone, which shows only where one looks into the lamp, a flower seen from behind was brown.
 * @param through T, a colour
 */
export function letThrough(mat, through, open = null) {
  relight(mat, {
    direct: (input, b, own) => { own(); input.reflectedLight.directDiffuse.addAssign(input.lightColor.mul(dot(normalViewGeometry.mul(faceDirection), input.lightDirection).negate().clamp(0, 1)).mul(through).div(Math.PI)); },
    indirect: (b) => { const from = around(mat, b); if (from) b.context.reflectedLight.indirectDiffuse.addAssign(mix(open ? lowDown(from.sky, open) : from.sky, from.ground, dot(normalView, upInView()).mul(0.5).add(0.5)).mul(through)); },
  });
}

/**
 * What stands under its own cap, or deep among its neighbours, sees of the sky only the part low down, and that is the palest: so much of its colour the sky's light has lost there. (With all its blue a white
 * stalk in the shade had the very colour of the sky behind it, and its cap seemed to float.) open: how much of the sky it sees, 0..1
 */
export function lowSky(mat, open) {
  relight(mat, { indirect: (b) => { const E = b.context.irradiance; E.assign(lowDown(E, open)); } });
}
const lowDown = (light, open) => mix(light, vec3(luminance(light)).mul(vec3(1.05, 1, 0.92)), smoothstep(0, 0.6, open.oneMinus()).mul(0.85));

/**
 * Thick flesh, a mushroom's: of a sun on its far side a little comes through, the red of it best, though the body's own shadow lies on this side. So white gills over a green lawn glow warm.
 * much: the share that passes a cap (0.05 to 0.1)
 */
export function throughFlesh(mat, much) {
  relight(mat, { direct: (input, b, own) => { own(); const sun = openSun(input); if (sun) input.reflectedLight.directDiffuse.addAssign(sun.mul(dot(normalViewGeometry.mul(faceDirection), input.lightDirection).negate().clamp(0, 1)).mul(diffuseColor.rgb).mul(vec3(1.25, 0.95, 0.6)).mul(much / Math.PI)); } });
}

/**
 * Flesh on which drops of clear juice stand (tooth-fungi.js). What reaches it through a drop arrives in the juice's hue: the sun on the side that the drop lies before it, gathered there as by a lens, and of the sky as much
 * as the drop covers, close by it on every side. (Read off photographs: right at a drop the flesh is as bright in red as beside it, but has only a tenth of its green and blue; half a radius on it has them back.)
 * away: from the middle of the drop to the point, in radii of the drop, as the object lies (0: no drop is near); hue: what passes it
 */
export function underDrops(mat, away, hue) {
  const far = length(away), near = smoothstep(1.9, 2.6, far).oneMinus().mul(step(0.05, far)), out = () => cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(away, 0))).xyz.normalize();
  relight(mat, {
    direct: (input, b, own) => {
      const back = dot(out(), input.lightDirection).negate().mul(far), miss = far.mul(far).sub(back.mul(back)), hit = smoothstep(0.55, 1.05, miss).oneMinus().mul(smoothstep(0, 0.25, back)).mul(near), lens = miss.oneMinus().clamp(0, 1).mul(0.9).add(0.75);
      own({ ...input, lightColor: input.lightColor.mul(mix(vec3(1), hue.mul(lens), hit)) });
    },
    indirect: (b) => { const covered = dot(out(), normalViewGeometry).negate().add(0.4).div(1.4).clamp(0, 1).div(far.mul(far).max(0.8)).mul(1.35).clamp(0, 0.95).mul(near); b.context.irradiance.mulAssign(mix(vec3(1), hue, covered)); },
  });
}

/** ...and round its foot the flesh is soaked: a film of the juice lies on it, the most of it on the lower side. How much, 0..1 */
export const soaked = (away) => { const far = length(away); return smoothstep(1.08, 1.6, far).oneMinus().mul(step(0.05, far)).mul(smoothstep(-0.35, 0.6, away.y.div(far.max(0.05))).oneMinus().mul(0.85).add(0.15)); };

/**
 * A drop of juice is a mirror besides, and in a wood it shows the gaps between the crowns: white patches on the dark, the first thing one sees of it. Where a scene brings no picture of its surroundings these stand in for
 * them: a tenth of the sky, ten times as bright as the whole. clear: how much of a place is juice, 0..1
 */
export function mirrorGaps(mat, clear) {
  relight(mat, { indirect: (b) => {
    const from = around(mat, b); if (!from) return;
    const nv = dot(normalView, positionViewDirection).clamp(0, 1), ray = cameraWorldMatrix.mul(vec4(normalView.mul(nv.mul(2)).sub(positionViewDirection), 0)).xyz.normalize().toVar(), at = ray.xz.div(ray.y.max(0).add(0.35)).toVar();
    const gap = smoothstep(0.24, 0.42, mx_noise_float(vec3(at.mul(1.6), 0.5)).add(mx_noise_float(vec3(at.mul(4.1), 3.1)).mul(0.5))).mul(smoothstep(0.03, 0.3, ray.y));
    b.context.reflectedLight.indirectSpecular.addAssign(mix(from.sky, vec3(luminance(from.sky)), 0.5).mul(gap).mul(10).mul(mirrored(float(0.05), nv)).mul(clear));
  } });
}

/** the sun's light before any shadow (a lamp beside the tree lights no crown through) */
const openSun = ({ lightNode }) => (lightNode?.light?.isDirectionalLight ? lightNode.baseColorNode ?? lightNode.colorNode : null);

/** What the leaves around a bough throw on it from every side, a share of the sun's light before any shadow: as they do on one another (GLOW), by a common leaf's colours. */
const FROM_LEAVES = TYPICAL.map((r, i) => (GLOW * (r + WAX + TRANSMIT[i] * 0.45)) / Math.PI);

const DEEP = 0.5; // of the sky's light, what still reaches the middle of a crown: past the ground, from leaf to leaf, under the lowest boughs
const PALE = 0.45; // The sky is palest low down, and that is the part of it a trunk under a crown still sees: so much of its colour the sky's light has lost there.

/** Wood among leaves: of the sky it sees what they leave open (inner-light.js, the second number of `aWind`; none there: all of it), and in the place of the rest it stands in their own light. `sky`: where that number lies elsewhere (api/plant.js). `pictured`: 1 while the far picture is taken, which holds the bark's own colour: its shade it gets where it stands. */
export function woodInLeaves(mat, sky = Fn((_, builder) => (builder.geometry.getAttribute('aWind')?.itemSize === 2 ? attribute('aWind', 'vec2').y : float(1)))(), pictured = null) {
  const dim = sky.mul(1 - DEEP).add(DEEP), shed = pictured ? mix(dim, 1, pictured) : dim; mat.aoNode = mat.aoNode ? mat.aoNode.mul(shed) : shed;
  relight(mat, { direct: (input, b, own) => { own(); const sun = openSun(input); if (sun) input.reflectedLight.directDiffuse.addAssign(sun.mul(diffuseColor.rgb).mul(vec3(...FROM_LEAVES)).mul(sky.oneMinus())); },
    indirect: (b) => { const E = b.context.irradiance; E.assign(mix(E, vec3(luminance(E)), smoothstep(0, 0.4, sky.oneMinus()).mul(PALE))); } });
  return mat;
}

/**
 * Pictures of many leaves (twig cards, impostors, the far forest): three's light through leaves by the numbers of `light`, T being mat.thicknessColorNode;
 * their mirror light is the average of leaves of every lean, never GGX round the crown's one normal; the crown's glow; and the sky, whose light comes through too.
 * @param light   LEAF_LIGHT, or numbers of a plant's own
 * @param gloss   null: a plant that brings its own numbers and keeps three's mirror light (a yucca's blades, a cactus)
 * @param leafy   the share of leaf where a picture shows wood besides (none of this on wood)
 * @param tone    what dims the picture to the leaves it stands for, which shade one another; its colour holds it already, and the mirror light has to go with it, or the more it is dimmed the greyer it is
 */
export function shineThrough(mat, { ambient, distortion, power, scale } = LEAF_LIGHT, gloss = 'many', { leafy = null, tone = null } = {}) {
  mat.thicknessAmbientNode = uniform(ambient);
  mat.thicknessDistortionNode = uniform(distortion);
  mat.thicknessPowerNode = uniform(power);
  mat.thicknessScaleNode = uniform(scale);
  mat.thicknessAttenuationNode = uniform(1);
  if (!gloss) return;
  const of = (light) => (leafy ? light.mul(leafy) : light), mirrored = (light) => of(tone ? light.mul(tone) : light);
  relight(mat, {
    direct: (input, b, own) => { // (three's direct light takes no other limit: its f90 is 1 whatever the material says)
      const { reflectedLight, lightDirection, lightColor } = input, mirror = reflectedLight.directSpecular, sun = openSun(input);
      own({ ...input, reflectedLight: { ...reflectedLight, directSpecular: { addAssign: (light) => leafy && mirror.addAssign(light.mul(leafy.oneMinus())) } } });
      mirror.addAssign(mirrored(lightColor.mul(mirrorOfMany(lightDirection, positionViewDirection, normalView))));
      if (sun) reflectedLight.directDiffuse.addAssign(of(sun.mul(glowOf(diffuseColor.rgb, vec3(mat.thicknessColorNode)))));
    },
    indirect: (b) => {
      const { irradiance, iblIrradiance, reflectedLight } = b.context, from = around(mat, b);
      reflectedLight.indirectDiffuse.addAssign(irradiance.add(iblIrradiance).mul(vec3(mat.thicknessColorNode)).mul(OPEN[1] / Math.PI));
      irradiance.mulAssign(OPEN[0]); iblIrradiance.mulAssign(OPEN[0]);
      if (from) reflectedLight.indirectSpecular.addAssign(mirrored(mirroredSkyOfMany(from, normalView, positionViewDirection)));
    },
  });
}

/**
 * Single leaves, each by its own lean: a lamp on the side the viewer sees shows R and the wax's glint, a lamp on the far side shows T; and each side has the
 * sky it faces past its neighbours. From afar, where a leaf is a pixel, they turn into the average of shineThrough, which the twig cards take over from.
 * @param one (builder) => { near, side, blade, out }, view space: 1 close by to 0 afar; the leaf's side towards the viewer, veins and all, and without them; the way out
 *   of the crown. null: a picture that does not know its leaves.
 */
export function lightLeaves(mat, one) {
  shineThrough(mat); let last = null; const leafOf = (b) => { if (last?.b !== b) last = { b, leaf: one(b) }; return last.leaf; };
  const before = mat.setupLightingModel;
  mat.setupLightingModel = function (builder) {
    const model = before.call(this, builder); if (!leafOf(builder)) return model;
    const three = Object.getPrototypeOf(model).indirect, T = vec3(mat.thicknessColorNode), R = diffuseColor.rgb, V = positionViewDirection;
    model.direct = (input, b) => {
      const { near, side, blade } = leafOf(b), { lightDirection: L, lightColor, reflectedLight } = input, sun = openSun(input), nl = dot(side, L).clamp(0, 1).mul(onThisSide(blade, L)).toVar(), nv = dot(side, V).clamp(0.02, 1).toVar();
      const front = mix(dot(normalView, L).clamp(0, 1), nl, near);
      const back = mix(dot(V, L).negate().clamp(0, 1).pow(mat.thicknessPowerNode).mul(mat.thicknessScaleNode).add(mat.thicknessAmbientNode), dot(blade, L).negate().clamp(0, 1).div(Math.PI), near);
      reflectedLight.directDiffuse.addAssign(lightColor.mul(R.mul(front).div(Math.PI).add(T.mul(back))));
      reflectedLight.directSpecular.addAssign(lightColor.mul(mix(mirrorOfMany(L, V, normalView), glint(side, L, V, nl, nv), near)));
      if (sun) reflectedLight.directDiffuse.addAssign(sun.mul(glowOf(R, T)));
    };
    model.indirect = function (b) {
      const { near, side, out } = leafOf(b), { irradiance, iblIrradiance, reflectedLight } = b.context, from = around(mat, b), sees = (way) => smoothstep(-0.7, 0.7, way).mul(0.75).add(0.25), way = dot(side, out).toVar();
      // through: what the far side sees of sky and ground (by the crown's round there, the leaf's lean taken the other way)
      const far = from ? mix(from.ground, from.sky, dot(out.sub(side.mul(near.mul(0.3).add(0.3))).normalize(), upInView()).mul(0.5).add(0.5)) : irradiance.add(iblIrradiance).div(Math.PI);
      reflectedLight.indirectDiffuse.addAssign(far.mul(T).mul(mix(OPEN[1], sees(way.negate()), near)));
      const open = mix(OPEN[0], sees(way), near); irradiance.mulAssign(open); iblIrradiance.mulAssign(open);
      if (from) reflectedLight.indirectSpecular.addAssign(mix(mirroredSkyOfMany(from, normalView, V), mirroredSky(from, side, V, out, null), near));
      three.call(this, b);
    };
    return model;
  };
}
