// Snow, for a host whose weather has some. SeedThree lets none fall itself: a host (Eanpa Sky's weather.snow, for one)
// lays its bodies of snow on the trees near the viewer. From here it gets what it cannot know (docs/snow.md):
//
//   mesh.userData.snowSoft     true on leaves: they hold snow, and what lies under them is ground. A leaf card tells it
//                              by its alpha cut; leaves that are real geometry have none.
//   mesh.userData.snowSeats    () => Float32Array, points (x y z, in the mesh's space) on the surfaces where snow comes to
//                              rest, for a plant whose single leaves would tell it badly (a head of spikes).
//   setSnow({ cover })         how white the far things are, which no host can dress: impostors, the instanced grove and
//                              forest. One uniform for all of them, 0 without snow, nothing is compiled anew.

import { Color } from 'three/webgpu';
import { uniform, mix, smoothstep } from 'three/tsl';

export const snowCover = uniform(0);
export const snowColor = uniform(new Color().setRGB(0.80, 0.83, 0.87));

/** A colour with the snow on it: `up` is the y of the world normal; `most`, the share that can be white. */
export const snowed = (color, up, most = 0.9) => mix(color, snowColor,
  smoothstep(mix(0.8, 0.3, snowCover), mix(1, 0.85, snowCover), up).mul(snowCover.mul(5).min(1)).mul(most));

/** @param {number} [cover]  0 none, 1 as white as after a heavy fall (some 15 cm on the ground)  @param {*} [color]  of the snow, linear */
export function setSnow({ cover, color } = {}) {
  if (cover !== undefined) snowCover.value = Math.max(0, Math.min(1, cover));
  if (color !== undefined) snowColor.value.set(color);
  return { cover: snowCover.value };
}
