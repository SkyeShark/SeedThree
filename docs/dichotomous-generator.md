# Dichotomous / rosette plant generator (Joshua tree, yuccas, dragon trees)

A **from-scratch** generator, fundamentally separate from the Weber-Penn
broadleaf path (`weber-penn.js` + `branch-mesh.js`). Those model a trunk with
children distributed *along* it and twigs that taper to points — wrong physics
for a Joshua tree. This is its own module: `core/dichotomous.js`.

This doc is the contract. Every requirement below came from the user; if the
code and this doc disagree, the doc wins — fix the code.

## 1. Skeleton — a stochastic L-system

Axiom `F`, rule `F → F[+F][-F]`, applied **stochastically**:

- `F` = grow one **short** segment forward.
- At the end of each segment, with probability = **branchiness**, the rule
  fires and the stem **forks** into 2 (occasionally 3) children; otherwise it
  **continues as a single straight-ish F** (a run). Branchiness raises how
  *often* junctions fork — but even at max, **not every junction forks**.
- `[+F][-F]`: the fork's children **diverge by equal, opposing angles** in a
  per-fork randomly-oriented plane → a clear **V, never parallel**.
- First fork **low to the ground** by default; a setting moves it.
- Depth (fork generations) is a setting.
- Segment bending (the elbow) is done by **programmatically bending the segment
  geometry** (curved polyline), NOT by adding more segments.
- Radius: arms stay **nearly as thick as the trunk** — only a slight step-down
  per fork (`forkRadiusKeep`), never tapering to a twig/point.
- **Default 1 trunk**; multi-trunk is a rare option.

## 2. Branch mesh — ONE merged surface, no split pieces

The whole skeleton is meshed as a **single, connected, weldable** tube network.
**No separate cylinders.** At every fork the parent tube **merges** into its
children (like the oak trunk's joined multi-leader base, but through every
junction): the parent's end ring feeds both children's start rings so the
surface is continuous — **no holes at junctions**. Fork children flare their
base to the parent radius so the union is seamless.

Branch/trunk **tips are never visible** — every tip is fully **hidden inside a
rosette**. (Tip closure shape is irrelevant since it's covered.)

## 3. Leaves — every leaf is a blade of its own

`core/yucca-leaves.js`.

- **One plan per tree.** `planYuccaLeaves` works out every leaf once: its path
  (five points), the way its face looks, its width, which picture it wears, and
  what it hangs on. Every LOD rung draws from that plan.
- **Heads.** Living leaves stand on the end of a shoot in golden-angle order,
  young ones upright in the middle, old ones level at the rim, as many to each
  piece of the sphere they reach out to, so a head is evenly full from any side.
  Each clasps the shoot with a broad foot, rises along it a little and arches out:
  **from the side the leaves close over the shoot**. The shoot itself narrows to
  its tip inside the head and wears leaf bases there (section 4).
- **Tips are never visible**: leaves close over the dome that ends a shoot.
- **Nothing runs through wood.** `Wood` answers how far a point is from all the
  stems near it; leaves that would meet another branch lean aside.
- **Rungs.** The near rung draws every leaf, a farther one an even share of the
  SAME leaves, wider in return, down to one triangle each: nothing moves at a
  switch. One merged mesh per rung, opaque, one material, one draw call.
- **Atlas** `assets/leaves/joshua_blade_*.png`: 16 columns, one leaf each in its
  own coordinates (u across, v from base to tip): 0-5 living, 6-10 freshly dead,
  11-15 weathered. No alpha: the mesh cuts the outline. Cut from CC0 photographs
  by `scripts/texture/leaf_blades_from_photos.py`.
- **Wind.** A leaf carries the wind attributes of the bark it grows on and is
  moved by the bark's own function, so it cannot leave the branch. A dead leaf
  takes them at its tip from the wood beneath its tip.

## 4. Dead-leaf skirt

Dead leaves hang **downward**, draping down **most of each branch**: straw
**right under the green** head, fading to **gray** further down (dead leaves
*becoming* the bark).

- A dead leaf is laid step by step: back along the branch it hangs on, sinking a
  little, every step kept clear of ALL the wood near it. So a skirt follows a
  bend, spreads over a fork, falls free on the underside of a slanting arm, and
  no leaf is cut short or runs through a branch. The farther from its foot, the
  more leaves lie beneath it: its clearance grows along its length, as a
  shingle's does.
- The newest ones stand off below the head, older ones lie close and are shorter,
  some are torn. Below the first fork they thin out over half a metre into bare
  trunk.
- What shows between them is the same thing painted: `buildMergedMesh`'s
  `coverOf` writes what covers the bark at every ring (`aCover`), and
  `makeThatchBarkMaterial` (tree.js) shows the thatch map under dead leaves, the
  leaf bases (`joshua_head_*.png`, `scripts/texture/joshua_leaf_bases.py`) inside
  a head, and the trunk's own bark where nothing hangs.

**Yuccas.** The soaptree and the Mojave yucca use the same leaves with a few numbers more: `leafWidth`; `fold`, the depth of a broad leaf's gutter, drawn near by
with a line of points down its middle; `skirtFoot`, for a trunk dressed to the ground (the skirt ends at that share of each stem's own height); `shag`, how far the
dead leaves stand off; `rungs`, for a head of a hundred broad leaves, which cannot be thinned like one of five hundred narrow ones; and `threads: { each, length,
width, curl, runs }`, the fibres that split off the margins: ribbons that leave their leaf's edge and wind on, on the near rung only, in the colour of the
atlas's last living column.

## 5. Sliders — ALL map to THIS math

Every control affects the dichotomous math, not oak params:
Height · Fork generations (L-system depth) · Branchiness (fork probability) ·
Fork spread (divergence half-angle) · Gnarliness (segment curve variance) ·
Arm bend (elbow) · Arm/segment length · Arm curl-up (tropism toward vertical) ·
First-fork height (bare trunk) · Trunks (default 1) · Trunk thickness · Rosette
size · Rosette variation · Show leaves · Bark tiling.

Multi-stem shrubs splay their stems by `trunkSplayDeg`, all from one point unless
`rootCrownRadius` is set: then each stem rises from its own point on a ring that
wide, on the side it leans toward, so the sheaf opens from a stool's rim (the
coppiced hornbeam) instead of a single crotch.

`plantVary: { size, stems, girth, splay }` gives every plant its own numbers about the species', drawn from its seed before anything grows: shares of the
run length, the number of stems, their thickness and how far they lean. `unlike` (a dial, 1 by default) says how much of that is used. The sprays on a twig go with the
square of the size, so that a small plant stands as dense as a large one, and `whips` grow in proportion. `stemAge` is the
share of its height even the youngest of several stems has: 0.45 for a shrub, 0 for a yucca, whose youngest is a seedling beside the old ones.

`crownFill` puts the stems all over the root crown instead of round its rim, the oldest and tallest upright in the middle, no two as tall (the organ pipe
cactus, the ocotillo).

A real shrub's stems are not of one age. `stemVary` (0 to 0.6) makes some thicker and some thinner, and the thin ones fork
less; `whips: { count, radius, height, lean, spread }` puts thin straight shoots of this year and the last between them (raspberry canes, a
spicebush's foot). `arch` leans every segment outward by so many degrees, each stem to its own side; `armBend` alone turns all steep stems
about one axis of the world, so that every seed leaned the same way (the raspberry by a third of its width). A twig thinner than a pencil
ends in a single point instead of a dome: forty triangles each had been a third of a shrub.

## 6. Saguaro: the same stems, a body of their own
The L-system grows a saguaro in its arm-asymmetric mode (`armAsymmetric`): the
main axis goes on, and at some junctions one or two arms bud out sideways and
turn up. What it hands over is a skeleton of points, radii and wind weights.
`core/cactus-body.js` clothes it, instead of the merged tube of section 2.

**One plan per plant** (`planCactus`), drawn by every rung, so nothing moves when
they change over:
- the segments of the column, and of each arm, become one smooth axis with a frame
  that does not twist; its girth follows real plants (narrow foot, stoutest below
  the middle, slimmer to the tip), with the swellings of wet and dry years;
- an old column stands on a lumpy woody foot that widens into the ground; how high
  the cork climbs differs from rib to rib, and spines are worn away as far as it does;
- an arm leaves the column from inside it, through a narrow woody neck, and
  carries fewer ribs, by its girth;
- the cross-section has round ribs and sharp folds (`ribProfile`), deeper towards
  the tip, closed by a dome;
- woodpecker holes sit in the upper half of the column, clear of the arms: there
  the skin lies flat and its mesh has a real opening, over which the rim of the
  modelled hole lies;
- buds, flowers and fruit stand on the youngest areoles about each tip.

**What a rung draws** (`CACTUS_RUNGS`):

| rung | skin | spines |
|---|---|---|
| LOD0 | 6 points a rib, a ring every 20 cm, closer in a bend | along each rib a ribbon over the crest and two standing out from it |
| LOD1 | 4 points a rib, every 42 cm | one over the crest, one standing out |
| LOD2 | 2 points a rib, flatter, every 90 cm, the ribs' shade from the material | one standing out |

The spines (`buildAreoleRows`) are not single cards but continuous ribbons that
wear the picture of a whole row of areoles, young and old, from outside and in
profile (`scripts/bake_saguaro_areoles.py`); they run on over the dome, where all
rows meet. They are drawn by the share of a pixel they cover, so a row stays a
soft pale line far off instead of breaking into dots. Without multisampling (and in
the bake of the far picture) a row a few pixels wide is let through by a fine
pattern of the same share: a cut would drop it whole and turn the plant greener.

**Material** (`core/cactus-material.js`): every rib looks into its own part of the
skin's picture and the seam lies in the fold, so a column 8 m high never repeats.
Skin yellows towards the tip, greys and scars downwards; cork grows over the foot,
the necks of the arms and old wounds, along the plates of its own height map, with
dark cracks where the skin is dying in front of it. Both pictures are sewn from
photographs (`scripts/texture/tile_from_patches.py`). Where a rib is only a few pixels
wide, each of its sides is shaded inside itself (centroid) and multisampling averages
the two; looked up at the pixel's centre, the far level broke into black dashes.
Neither material knows anything of the scene: the same plant stands on sand, on
grass and in snow (`cactusSnowSeats` tells a host where snow would rest).

Dials: ribs, rib depth, spine length, blooms (none, buds, flowers, flowers and
fruit), tips in bloom, woodpecker holes, and those of the L-system.

### Thick leaves (century plant: `agave-leaves.js`)
An agave's stems are a few centimetres of the same L-system, the old plant and its offsets (`trunks`, `rootCrownRadius`), each offset with a size of its own (`pupSize`). On each stands a rosette on the
golden-angle spiral: a leaf runs in one upright plane, its angle from the vertical worked out step by step from `lean` (at its foot, more the older it is), `arch` (the bend its weight gives it) and,
for some of the older ones (`folded`), a fold at the middle; where it comes down to the ground it lies on it. Its cross-section is a gutter over a bulge, closed round the margins; teeth of horn
stand along them every `teeth` metres on the near rung. The picture's prints are real: what the neighbours' teeth pressed into the leaf in the bud.

### Other ribbed cacti (organ pipe cactus)
`cactusBody` also takes: `rungs`, a species' own numbers over the four rungs (`across` running from 0 to 1 itself gives each side of a fold its own
point there: a sharp crease between round ribs; `neck: true` sets rings close together where an arm swells); `spineAge` (one age, or [below, at the
tip]); `waists` (how often a winter drew a column in); `footHeight` (how far up an old foot has lost its ribs); `neck` (how narrow an arm begins). Its rows of
thorns are its own picture, drawn from measurements by `scripts/texture/areole_rows.py` in the saguaro's layout; `spineLength` is the scale it is drawn for.

## 7. Direction: generalize to a shared L-system engine (all species)
`dichotomous.js` is already, in essence, a specialized L-system interpreter —
it applies `F → F[+F][-F]` stochastically via recursion instead of literal
string rewriting. The plan is to generalize it into ONE parametric, stochastic
L-system growth core that every species drives with its own ruleset + tuning:
- **turtle module set**: F (grow), +/− (turn), &/^ (pitch), \\// (roll),
  [ ] (branch push/pop) — 3D.
- **parametric modules** (Prusinkiewicz): symbols carry length/angle/radius/age
  so the sliders map straight onto grammar parameters.
- **stochastic rules**: e.g. dichotomous `F(0.6)→F[+F][-F] / F(0.4)→FF`.
- shared **merged-tube mesher** (section 2) as the geometry backend for all.
Per-species grammars: yucca/joshua = dichotomous; saguaro = dichotomous with
one leading axis and upturned arms; broadleaf (oak) = monopodial main axis + laterals;
conifer = whorled laterals. Migrate species one at a time, verifying each looks
as good or better than its current generator before switching — do NOT big-bang
replace the working Weber-Penn oak.

## 8. Blooms
`core/yucca-blooms.js` (which head carries what) and `core/blooms.js` (modelled pieces
of any plant, merged into one mesh a rung). The **Blooms** control puts clusters on the tips of some
heads: none, bare stalks (last year's), flowers, or **flowers and fruit** (the
default); **Heads in bloom** says how many. They are modelled
(`scripts/bake_joshua_panicles.py` → `assets/fruits/joshua_panicles.glb`), three
rungs each, one material, one merged mesh per rung. A cluster stands on the tip
of its shoot and takes the tip's wind, so its foot stays in the head; the leaves
of that head lean out to make room; no cluster grows where it would reach into
another branch.

### Stalks that grow (soaptree and Mojave yucca: `flower-stalk.js`, `yucca-blooms.js` `planStalks`)
A preset with `bloomStalks` carries no finished clusters. Each stalk is grown from its plant's seed, by the same kind of rule as the wood:
- **Axis**: stout, `height` metres, bowed a little to its own side, bare below (`bare`) but for papery bracts.
- **Side branches** on the golden-angle spiral, their length an envelope up the stalk (`reach`: the lowest, the longest, where that is, the topmost),
  each with `each` flowers on little stalks of their own.
- **Season**: a spire opens from below. `stage` (0 to 1) and `spread` give every flower its own age: a bud that swells, a bell that opens
  wider, then a pod if the flower was one of those that set fruit (`fruitSet`), or nothing. Moving the dial changes the flowers' age only: each
  draws the same random numbers whatever becomes of it, so the stalk itself stays as it was.
- **Room**: the flowers push one another aside until they only touch, and none sits in the axis; those within get less of the sky's light.
- **Old stalks** (`oldStalks` to a head) are stalks of other years: split husks (`husks`), or branches broken off to stubs.
- **Rungs**: petals as blades near by, a flower as a small closed body farther off, two of five (larger) at last. One picture holds all parts, a column
  for each (petals, buds, pods, husks, bark, bracts), cut from photographs by `leaf_blades_from_photos.py`.

- **Candelabra** (`fork: [[into how many, how long, how wide apart], ...]`, `turnUp`): a branch parts again and again at its end, like a hand held up, and carries its flowers only on the last
  twigs: the flat plates of an agave's mast. `bloomOnce`: one mast in a plant's life, on the old rosette alone, in flower or dry.

`planStalks` decides which heads bear one and varies each stalk's numbers about the species' (`bloomVary`); grown stalks are kept, so that an edit elsewhere
on the plant does not grow them again.

### Flower heads of shrubs (`flower-heads.js`)

`planHeads` gives a plant a dozen or two heads of its own, grown from its seed, and sets one of them on every twig that flowers, the outer twigs first, none into another. A head (`growHead`) is a list of flowers: all round a
hub (`dome`; a single flower is a dome of one), up an axis (`cone`) or in whorls (`spike`), each with its place, its turn in the season and its share of light. One number, the stage, decides what each shows: a bud, a flower,
then a fruit, a faded flower that stays (`fade`), or nothing; the head spreads as it opens (`tight`). A flower is rings of petals, each a strip bent out of the flower's foot (`open`: its angle at the foot and at the tip, `cup`,
`twist`, `outline`), a tube, a centre, stamens. A flat head may wear a `rim` of a few showy florets; `forms` are other heads of the same species (`foliage.headForm`: the lacecap); `core` is the inside of a dense head, dark,
or a picture of massed buds. The middle level draws a petal with one triangle, the far one two of five florets as one leaf of colour each. All parts share one opaque picture, a column a part and a column a colour.

### Under the shears (`topiary.js`)

`clip: { form, width, height, depth, every, shoot, sprouts }` grows the shrub as usual, cuts back whatever stands out of the form, and lets short leafy shoots sprout evenly all over the form's skin (`skin`), each from the nearest
branch within. The leaves stand on those shoots alone. Twigs that the leaves hide are not drawn.

## Build order (verify with the user between stages — I can't see the canvas)
1. L-system skeleton + merged-tube mesh → check the **branching** reads right.
2. Heads that hide the tips + the hanging brown→gray skirt.
3. Polish, then blooms.

## Climbers (`src/core/climber.js`)

A species with `params.climb` takes its skeleton from another generator and goes through the same mill afterwards: wood, leaves, fruit, levels, wind, far pictures and files.

- **What it climbs** (`on`): a trunk of a given radius (slightly bowed, flared at its foot, healed over where the climber ends and its own top is lost; `host: false` leaves it out), a wall of a given width, or the
  ground. Two coordinates, along and up, and a frame at every point; on the ground up means nothing and a patch has roots everywhere.
- **Runners.** Each step tries five ways, up to `wander` degrees off the last, and takes the one with the most room (`apart`, looked up in a grid of what is taken), drawn upward by
  `rise`. A runner that finds no room for three steps stops; so does one at its own height (`reach`). Forks start later, from the place they left, thinner by a fifth.
- **Leaf stalks** stand left and right along the runners (`leaf`: every so many metres, how long, how far out, up and aside), each a twig of its own with one leaf at its end: five or
  three bent cards in a ring (`whorlSize: 'all'`), all in one picture (`picturePer: 'twig'`). The farther levels leave the stalks out (`fine`) and keep the leaves.
- **Side shoots** (`shoots`) leave the surface, sag under their weight and carry leaves of their own.

The leaves' seasons lie side by side in one atlas (`scripts/texture/leaf_seasons.py`), with the light that shines through them in their own colours; the season dial changes which columns
the leaves wear.

### Stems that wind (`src/core/twining.js`, `twining-ways.js`)

`params.climb.ways: 'winds'` is the other way to climb, without pads and rootlets: round whatever there is. `twining-ways.js` says what that is (`on`): a young `tree` with limbs, a fence of
`rails` or `wires`, a `thicket` of its own canes, the `ground`; each gives the poles, what of them is shown (`host: false`: nothing), and the plan of every stem.

- **Poles.** Whatever bears a stem is a `Pole`: a line with a radius. A place on it is `s` metres from its foot and an angle round it. An older stem is a pole for the younger ones.
- **Strands.** A stem is planned whole, as it will be once all has grown, in legs: `wind` round a pole, `across` through the air to the next, `free` into the open, `hoop` over the ground. How
  steeply it winds follows from its thickness against the pole's (`steepness`, read off photographs); `hand` is 1 for a right-handed screw, -1 for a left-handed one, the same for all. Old
  stems on one trunk share its `turn`, so that they keep side by side.
- **Taut.** The middle of a stem lies its own radius off the skin. Where others lie there already it goes over them (`over`), and before and behind that bump it runs as straight as a
  taut stem would (`taut`): a bridge of a few centimetres. Into living bark it sinks with the years (`bite`), and the trunk swells above it (`swell`, drawn by the wood mesh ring by ring).
- **Bowing.** A free shoot is a beam: held at its foot, loaded by itself and its leaves, bent by its stiffness (`bow`, Newton's method on the angle of every piece). One that others wind round
  bears more. Nothing hangs in a drawn arc.
- **Growing.** `age` runs from 0 to 1. Each stem is born when its turn comes, lengthens at its tip and thickens behind it; each draws from a random stream of its own name (`Rng.own`), so a
  dial changes what it says and nothing else, and what stands stays where it is.
- **Leaves, flowers, fruit.** Leaves stand at counted places along the young wood, one by one or in pairs; every place comes out as a terminal stem with its `axil` (`bare`: too old for a leaf;
  `leafless`: fallen; with `leaf.inner` rather those far behind a shoot's end). With `leaf.light` they turn their faces out of the mat, away from what is climbed (`away` of each way,
  `stem.face`), and lie like shingles; without it they look up.
  What stands in the axils is planned from those (`bloomStalks.at: 'axils'`): a bittersweet's capsules (`axil-fruit.js`), a honeysuckle's flowers and berries, two and two at the ends of the
  shoots that stand in the light (`twin-flowers.js`).
- **Bark.** Vine and support are one mesh with one picture: columns side by side (`skins`; made by `scripts/texture/bark_columns.py`), one for the tree's bark, one for weathered wood, and
  the vine's own skins by age. A stem wears its column half round it and back; where one skin gives way to the next both are drawn and cross over along their relief (`wear`, `aJoin`).
- **Levels.** Each stem says how many sides and rings it needs on each rung (`sides`, `rings`), and thin shoots among leaves are left out of the far one (`until`). How finely the nearest is
  drawn is the species' own: `cuts` (how deep a straight piece may cut into what it goes round; never more than a quarter of the oldest stem's radius or so, or a thin one is out of sight in
  the wood between two rings), `proud` (by what share of that it stands off at its ends instead), `stout` (thicker than this a stem has four sides), `pieces` (of a shoot in the open).
  Its leaves a far rung leaves out evenly (`foliage.farther.shell: 0`): a crown keeps those farthest from its middle, but the farthest of a fence are its two ends.
- **Out of the wood.** What stands in a shoot's way pushes it aside (`keepClear`): at each of its places, halfway between two, and in the quarters of a long piece, so that it goes round a thin
  limb as well. A side shoot sets out from the skin that bears it, never through it.
- **A mat.** Thin stems make one by numbers: `dense` times as many limp shoots for every metre of stem; on a fence the share `lower` of the stems along one of the lower rails; over the ground
  the later stems come down on those that lie there (`piles`, `Pile`, `Strand.hoopOver`).

The dials are the same for every such vine: `src/species/twiner-controls.js`. `test/twining.test.js` holds all of this to millimetres, on ten seeds and at both ends of every dial.
