# Snow

SeedThree lets no snow fall itself. A host with a weather of its own, such as
[Eanpa Sky](https://github.com/SkyeShark/Eanpa-Sky) (`weather.snow`), lays snow on
its trees; this is what they bring for it (`src/core/snow.js`).

```js
import { createTree, bakeImpostorLevel, setSnow } from '.../src/api/seedthree.js';

const { group, assets } = await createTree({ species: 'joshuaTree', loadTexture, loadModel });
await bakeImpostorLevel({ renderer, group, assets, scene, distance: 60 });
scene.add(group);

const dressed = sky.weather.snow.dressPlant(group);          // bodies of snow on the mesh rungs
// every frame
dressed.update(dt, camera);
setSnow({ cover: Math.min(1, sky.weather.snow.depth / 0.15) }); // the far things
```

- **`mesh.userData.snowSoft = true`** marks leaves: they hold snow, and the ground
  under them is not their floor. Leaf cards are known by their alpha cut; the
  Joshua tree's leaves, which are opaque geometry, and needles, which are drawn
  by the share of a pixel they cover, have none and say it themselves.
- **`mesh.userData.snowSeats`**, a function returning a `Float32Array` of points
  (x y z, in the mesh's space): the surfaces on which snow comes to rest. A head
  of spikes would tell that badly leaf by leaf: the Joshua tree gives a cushion in
  the bowl of every head and the upper side of every arm. A host that samples
  leaves for its snow should take these points instead where they are given. An
  empty list says that nothing rests on this mesh itself (a cactus's skin: its
  rows of spines name the domes of its tips).

  An exported `.glb` carries both (`SEEDTHREE_snow`, `docs/engine-export.md`), and
  the three.js loader sets them on its meshes again.
- **`setSnow({ cover })`**, 0 to 1, whitens what no host can dress: the impostors,
  the instanced grove and the horizon forest with its canopy shell. It is one
  uniform for all of them; nothing is compiled anew, and at 0 they look as ever.
  An impostor finds in its own views what lies open to the sky, so heads and
  boughs wear caps as the near rungs do.

SeedThree is written for three r184 and also runs in a host with r186. Its cards
and impostors write a normal and an ambient-occlusion mask into a scene pass that
has such outputs (`src/core/card-outputs.js`); a host without one gets the colour
alone.
