# Mushrooms

A mushroom here is no model but a piece of growth: every one is worked out from its seed, its age and what it grows from, and drawn in the round. One preset holds all ages of a species, and one dial
(*Growth*) runs through them, from the button to the old cap whose margin has turned up.

| File | What it does |
|---|---|
| [`src/core/mushroom-bed.js`](../src/core/mushroom-bed.js) | what they grow from (the ground, a fallen log, a stump, a dead standing trunk, a cow pat) and where on it each stands |
| [`src/core/mushrooms.js`](../src/core/mushrooms.js) | a cap on its stalk, at any age, with its veil, warts and collars; and the group: who is how old, how large, who makes room for whom |
| [`src/core/felled-wood.js`](../src/core/felled-wood.js) | logs, stumps and dead trunks: roots, torn tops, sawn and hollow ends, bark in patches over bare wood |
| [`src/core/mushroom-gills.js`](../src/core/mushroom-gills.js) | gills in the round, every one with two faces of its own |
| [`src/core/shelf-fungi.js`](../src/core/shelf-fungi.js) | a bracket that stands out from wood |
| [`src/core/shelf-room.js`](../src/core/shelf-room.js) | how the brackets of a bunch make room for one another: their places, their turns, their bent margins |
| [`src/core/tooth-fungi.js`](../src/core/tooth-fungi.js) | a cushion with spines beneath and drops of clear juice in its pits (bleeding tooth) |
| [`src/core/mane-fungi.js`](../src/core/mane-fungi.js) | a ball covered with hanging spines (lion's mane) |
| [`src/core/morel-fungi.js`](../src/core/morel-fungi.js) | a head of pits on a hollow stalk (morel) |
| [`src/core/puff-fungi.js`](../src/core/puff-fungi.js) | a ball on a thick foot, its cones and its pore (puffball) |
| [`src/core/litter.js`](../src/core/litter.js) | last year's leaves round about, each a curled sheet of its own (sixteen scanned ones: `forest_litter_*`) |
| [`src/species/mushroom-controls.js`](../src/species/mushroom-controls.js) | the dials all of them share |
| [`scripts/texture/mushroom_skins.py`](../scripts/texture/mushroom_skins.py) | cuts their skins from photographs |

What comes out are the same stems, pieces, levels and materials as for every other plant, so wood, far pictures, snow and all exports work without a line of their own.

## How one grows

A cap is a skin that unrolls. `growth` holds rows of numbers, one row an age, and everything between them is a smooth curve through the rows:

```js
growth: [ // [age, skin from the middle to the margin (mm), how far it has turned there (deg), shape, knob, stalk above the ground, its radius at the top, at the foot, flesh and gills (mm)]
  [0, 46, 170, 1, 0, 9, 11, 19, 12],      // the button: a ball of 29 mm, shut round its stalk
  [0.42, 64, 108, 1.05, 0, 82, 9.5, 18, 15], // more than half a ball, on a stalk of 8 cm
  [1, 80, -12, 1.5, -2, 150, 8.5, 16, 10],   // a plate of 16 cm whose margin has turned up
],
```

- The **turn** at the margin is the whole shape: 170 degrees is a ball shut round the stalk, 90 half a ball, 0 a plate, below 0 it has turned up. The skin's length hardly doubles in a mushroom's
  life; most of its growing is unrolling.
- **shape** above 1: level on top and steep at the margin; below 1: a cone. **knob**: a hump in the middle, below 0 a hollow.
- `veil` lies between margin and stalk until it `tears`, then hangs on the stalk as a ring. `warts` are as many and as large on the old cap as on the button, only farther apart; with `flap` they are
  torn scales, fast at their inner edge and standing off toward the margin (`from`: how far out they begin, `rings`: in about so many rings). `collars` run round the foot.
- `gills` 0.3: they turn up before the stalk and leave it free; 1: they reach it at their full height.
- `folds` draws the gills near by in the round, every one a thin `wall` with two faces, or a fold where they are crowded and shallow (`n` of them, `short` ones between, `least`: smaller caps keep the picture). `run` lets them go down the stalk as blunt
  ridges that `fork`: margin, underside and stalk are then one surface, as in a chanterelle. `full: 6` makes the underside a cushion with a round edge, the tubes of a bolete.
- `rim` is how thick the margin is, `lobes` how it goes in and out, up and down.
- `wears` says which skin it has from which age on (`{ cap: [[0, 'young'], [0.34, 'all'], [0.8, 'old']] }`); every mushroom changes a little earlier or later. `shows` lets a young cap wear only the middle of
  its picture, so that a colour draws back to the middle as it grows.
- `split` is how far drought has split the skins (0 to 1): each mushroom a little more or less, they wear the pieces called `cracked`, then `split`.
- In a group nobody grows through anybody: stalks lean apart, small ones away from the stalks of large ones, and who finds no room all the same stays young, a small knob at the feet of the others.
- `bloomStalks.forms` holds other shapes of the same species, each with what differs from `head`; `foliage.headForm` names the one that grows (enoki in the light and in the dark).
- What keeps it from looking turned on a lathe: `dents` and `uneven` for the cap, `crooked` and `shreds` for the stalk, `crumbs` along the margin, `soil` pushed up round the foot.
- `bloomStalks.flesh`: so much of a sun behind it comes through a cap (0.05 to 0.1). Without it white gills over a green lawn are green.

In a group everybody has an age of its own (*Mixed ages*); who is not up yet is not there. Caps never grow into one another: their stalks lean apart.

A **bracket** has rows of its own: `[age, how far it stands out (mm), how wide on either side against that, how thick at the wood, at the margin (mm), how far the margin hangs]`. `gills` hang real ones under it
(the oyster's; without, its pores are a picture), `hump` lets it sink in where it grew from, `pleats` and `scallop` fold it and notch its margin.

The brackets of a bunch lie like tiles, each with air above and below it, and are one flesh only at their feet. Each finds its place along the bark for the time when all of them are grown, and keeps it all its
life; it turns a little to lie as its neighbours do; and where one is still in its way, its margin is lifted or bent and its flesh a little thinner. All of this goes smoothly while the dial is drawn, and is
the same on every rung. Where far too many stand in one place, or on wood much thinner than they are wide, some stay small. The numbers for it stand in `ROOM` in `shelf-room.js`; a new bracket needs none of its own.

## What they grow from

`params.bed`:

| | |
|---|---|
| `on` | `'ground'`, `'log'`, `'stump'`, `'trunk'`, `'dung'` |
| `amount`, `room` | how many, and how much room each looks for (m) |
| `stand`, `spread` | on the ground: `'scattered'`, `'ring'` or `'tufts'`, and how wide |
| `tuft`, `tufts` | how many come up together; on wood, the share of the places where several do |
| `thick`, `long`, `high`, `tall` | the wood's radius, a log's length, a stump's height, a trunk's |
| `vary` | how unlike stumps are in height (share) |
| `wide`, `deep` | a cow pat's radius, how high it lies |
| `sides`, `face`, `from`, `to` | where on the wood they grow |
| `pack` | how close together those of a tuft stand |
| `ribs` | how deep the wood's girth goes in and out along its grain: 1 an old oak's, 0.35 a smooth beech's |
| `bark`, `rot`, `snapped` | how much bark the wood has kept, how far its heart has rotted out, whether a stump's tree broke off instead of being sawn |
| `rows` | on a log: in so many rows along it, as on one that was drilled for them |
| `least`, `times` | how small the smallest of a tuft are against its first; how many times the dial's number come up, for a form that grows in bundles |
| `stubs`, `twigs` | broken limbs on the wood, dead twigs on the ground |

`foliage.kind: 'litter'` lays dead leaves round them (`litter`: how many), beside the stalks and never under one.

The wood wears `species.bark` where it has any left, and `species.deadBark` where it is bare. The dial *The wood was* (`wood`) gives it the bark of sixteen trees
([`src/core/wood-kinds.js`](../src/core/wood-kinds.js)); in code hand the dials to the loader as well: `buildAssets({ species, controls, … })` (`createTree` and `createFullTree` do). The places are found one after the other, so more mushrooms never move the first ones (only brackets shift a little along the bark for a newcomer beside them). A preset offers only the places its species
really grows from (`mushroomControls({ from: ['log', 'stump'] })`, the usual one first).

## On a living tree

Every tree has three dials for its trunk: *On its trunk grows* (`guest`: 0 nothing, 1 turkey tail, 2 oyster mushroom, 3 chicken of the woods, 4 lion's mane), *How many mushrooms* (`guestAmount`) and
*Their growth* (`guestGrowth`). [`src/core/guests.js`](../src/core/guests.js) looks for the places on the bark as the near level draws it, ridges and root flares and all, between knee and head height, and every
level, the far picture and the exports show them there.

```js
const oak = await createTree({ species: 'whiteOak', seed: 4, controls: { guest: 2, guestAmount: 40 }, loadTexture, assetsDir });
```

## Adding one

1. **Photographs** (CC0 or public domain only): the cap from straight above, its underside from straight below, a stalk from the side in even shade; and a button, one half open, an old one, to read the
   growth off. Look at relatives' marks: many species look alike.
2. **Skins.** A recipe like [`fly_agaric.json`](../scripts/texture/recipes/fly_agaric.json): an ellipse round the cap's margin and how far the skin has turned there (`seen`: 88 for half a ball), and the
   tool lays the photograph out along the skin; a `sector` for gills behind a stalk; two edges for the stalk. What is not skin, a wart, a needle, a glare, is found by its colour and filled from the skin
   beside it. A bracket is a `fan`: the middle its rings run round, and the margin it grows at. A log's sawn end is a scan (`scan`). Warts, scales and drops do not belong into the skin: they are geometry, so that they can drift apart. Relief is in millimetres: gills are found as lines, never read off brightness.
   Folded gills want the face of a single gill (`gill`, two edges in a close photograph, `gutter` for a margin in its own tone): the picture of a whole underside has the lines in it that the folds already
   are. A cap that was only photographed from the side and above is laid out by `dome`, its far half `turned` round instead of mirrored. `flesh` lies deeper where a skin has split. `holes` names places where a straw lies or a piece is missing.
3. **Growth.** Measure widths and heights in photographs of each age (a finger is 16 to 20 mm wide, a pine needle of a known species has its length) and write the rows.
4. **The preset**: like [`fly-agaric.js`](../src/species/fly-agaric.js), with `mushroomControls` and what is this species' own: its colours, how many warts, how many drops.
5. **Look** at every age from 0 to 1 beside a photograph of that age, from above, from the side, from below; at eight seeds; at a group from standing height.
6. **Tests.** [`test/mushrooms.test.js`](../test/mushrooms.test.js) takes every species with a `params.bed` by itself: seeds, dials, levels, nothing floating, surfaces that look outward.
   Add what only yours promises.

A form that is neither cap nor bracket (a morel, a ball, spines that hang) is a file of its own with one function, `draw(k, body, map, rung)`, that returns `{ S, m }` as `drawShelf` does, and a line in
`KINDS` in `mushrooms.js`.

These are plants for pictures and games. Nothing here tells an edible mushroom from a deadly one.
