# The island

![Coconut palms on a cay of coral sand, seen from the air: a lagoon, surf on the reef, the open sea](media/hero_island.jpg)

The third surrounding, beside the meadow and the desert: a low cay of coral sand in a
lagoon, a reef round it, the open sea to the horizon. Whoever lives there says so in its
species file:

```js
biome: 'island',   // coconut, royal and queen palm, cabbage palmetto, hibiscus
```

The app then builds it (`src/main.js`, `buildIsland`). The seed gives it its form; the plant
stands in its middle, at height 0, dry and level for 15 m round it, and the sea lies 1.6 m
lower. One sees it first from a man's height above the sand, with the lagoon behind the plant.

## What it is made of

| file in `src/core/` | |
|---|---|
| `island.js` | the form: discs along a bent line, their shore made uneven by noise. `makeIslandSampler(seed)` answers for everything that stands there: `heightAt`, `shoreAt` (metres from the water's edge, negative in the water), `greenAt`, `litterAt`, `places` (where companions stand). `islandMap` writes it all into one picture for the shaders |
| `island-scene.js` | puts the parts together and gives them their light, anew after every move of the sun |
| `island-ground.js` | the sand: scans of dry and wet coral sand and of shells, the wet edges of the last five waves, the tide line, litter inland; and the last thin sheet of water that runs up the beach and back |
| `sea.js` | lagoon, reef and open sea in one surface: the ray of the eye bent into the water and followed to the floor, light lost on the way for each colour by itself, waves, swell, foam, glitter |
| `open-sky.js` | the sky, worked out from the air for any height of the sun, as a small table. The dome shows it, the water mirrors it, the haze takes its colour from it |
| `trade-clouds.js` | cumulus as pictures, each lit by where the sun stands seen from it |
| `cay-plants.js`, `strand.js` | what grows between the palms: beach naupaka, sea grape, morning glory; what the tide has left: dry sea grass, dead coral, driftwood |

`painted-material.js` lets ground and sea work their whole colour out in one place, shadows
included; `water-sheets.js` makes the sheets waves, foam and the net of light are laid of.

## What to know when changing it

- **Water shows its floor.** Its colour is what is left of the sand's after the way down and
  up (`LOST`, a metre of water) and what the water itself throws back (`OWN_LAGOON`,
  `OWN_SEA`). There is no colour for shallow water anywhere, and no copy of the picture.
- **Ground and sea share the water's edge.** The sea fades out over the wet sand, the ground
  draws the sheet that runs up; both take their time from `beachBeat`.
- **Sixteen pictures.** The ground's shader reads fifteen and uses fourteen samplers, the
  shadow maps' among them. Every device grants sixteen, and many phones no more.
- **Nothing stands in the water.** Ask `shoreAt` or `places` before setting anything down;
  `test/island.test.js` counts, for many seeds.
- **Its light stays on it.** Sky, haze, far end and shadow frame are set when it is built and
  set back by the biome that follows; `test/island-in-the-app.test.js` goes there and back.

Ground and sea are two draw calls of some 60,000 triangles together, and no further pass over
the scene. The bushes are drawn whole within 24 m and with a fifth of their triangles beyond.

The horizon forest is not planted here. Snow falls on the plants as anywhere; the sand has none.

The pictures are made in `scripts/texture/`: the sands and the shells by `beach_from_scan.py`,
the bushes' leaves by `broad_leaves.py`, the clouds by `cumulus.py` (the recipes name every
source, all CC0 or in the public domain); the sound of the waves by `scripts/audio/surf-loop.mjs`, the calls of the gulls by `scripts/audio/bird-calls.py`.
