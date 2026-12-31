// Where a picture is read in a pixel of which a triangle covers only a part.
//
// With several samples a pixel the coordinates are worked out for the pixel's middle, even where that lies outside the triangle: a leaf a pixel or two wide then reads its sheet beyond its own picture, and wears the
// colour of whatever lies beside it there. A poison ivy in June had orange dots at 45 m, from its own October; a mushroom's thin gills had the strip next to theirs along their edges. Read at the middle of what is
// covered instead (centroid), it stays inside.

import { InterpolationSamplingMode, InterpolationSamplingType } from 'three/webgpu';
import { abs, context, dFdx, dFdy, max, texture, uv, varying, vec2 } from 'three/tsl';

const inside = /*@__PURE__*/ varying(uv()).setInterpolation(InterpolationSamplingType.PERSPECTIVE, InterpolationSamplingMode.CENTROID);

/** Lets a material read all pictures that name no coordinates of their own there. @returns the material */
export function readInside(material) {
  material.contextNode = context({ getUV: () => inside });
  return material;
}

/** A texture of which a pixel gathers no more than a share of one picture ([u, v] wide and high), however far away or at whatever slant: for a sheet that holds a leaf's June beside its October. */
export function readWithin(map, [wide, high], share = 0.3) {
  const x = dFdx(uv()), y = dFdy(uv()), reach = vec2(wide, high).mul(share), over = max(abs(x), abs(y)).div(reach), less = max(over.x, over.y).max(1).reciprocal();
  return texture(map).grad(x.mul(less), y.mul(less));
}
