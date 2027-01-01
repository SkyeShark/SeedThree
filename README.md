<div align="center">

<img src="assets/ui/logo.png" alt="SeedThree" width="128" />

# SeedThree

**Open-source procedural tree & plant generator for the web, built on Three.js (WebGPU).**

**▶ [Use Live NOW!](https://skyeshark.github.io/SeedThree/)** &nbsp;(WebGPU-capable browser required — Chrome/Edge)

</div>

A fully procedural tree and plant generator: pick a species, tune its parameters, and get a unique, textured, wind-animated 3D plant you can drop into a scene or export to glTF.

![SeedThree: an eastern redbud in bloom, with the live control panel](docs/media/hero_temperate.jpg)
![SeedThree: a Joshua tree in flower and fruit in the desert, with the live control panel](docs/media/hero_desert.jpg)
![SeedThree: coconut palms on their coral island, the lagoon round it, surf on the reef and the open sea behind](docs/media/hero_island.jpg)
![All 109 species on one page, each as the app shows it: broadleaves, conifers, palms, desert plants, garden shrubs, climbers, wildflowers, ferns and mushrooms](docs/media/all_species.jpg)
![Eight of the species: white oak, flowering dogwood in bloom, pawpaw, American beech, Douglas fir, ponderosa pine, a saguaro against the light and a Joshua tree in fruit](docs/media/gallery.jpg)

> **Status: `v0.3.0-beta`.** Ninety-five plants and fourteen mushrooms, full LOD + export pipeline, and a living scene are in — but it's early and rough in places. Expect sharp edges.

## What's in it

- **Ninety-five plants across three biomes, and fourteen mushrooms**
  - *Temperate:* White Oak · Northern Red Oak · Red Maple · Box Elder · Silver Maple · Norway Maple · Sycamore Maple · Small-leaved Lime · Common Lime · English Oak · Horse Chestnut · London Plane · European Ash · Walnut · Black Walnut · Shagbark Hickory · Tulip Poplar · Sweetgum · American Beech · Ponderosa Pine · Loblolly Pine · Douglas Fir · Eastern Red Cedar · Cultivated Apple · Sweet Cherry · Black Cherry · Black Locust · Paper Birch · Quaking Aspen · American Sycamore · Flowering Dogwood · Eastern Redbud · Pawpaw · Sassafras · American Persimmon · American Holly · Princess Tree · Canary Island Date Palm · Windmill Palm · Weeping Willow · Coppiced Common Hornbeam · Common Juniper · Bilberry · European Red Raspberry · Northern Spicebush · Wineberry · Multiflora Rose · Wild Hydrangea · Mountain Laurel · Bigleaf Hydrangea · Common Rhododendron · Common Lilac · Shrub Rose · Common Box · Christmas Fern · New York Fern · Sensitive Fern · Hay-scented Fern · Maidenhair Fern · Mayapple · Jack-in-the-Pulpit · Common Milkweed · American Pokeweed · Spotted Jewelweed · Garlic Mustard · Eastern Skunk Cabbage · Virginia Creeper · Poison Ivy · Oriental Bittersweet · Japanese Honeysuckle
  - *Desert:* Bristlecone Pine · Joshua Tree · Soaptree Yucca · Mojave Yucca · Century Plant (Agave) · Saguaro · Organ Pipe Cactus · Ocotillo · Creosote Bush · Blackbrush · Big Sagebrush · Date Palm · Mexican Fan Palm · California Fan Palm · Pomegranate · Common Fig · Olive · Athel Tamarisk · Oleander · True Lavender
  - *Island:* Coconut Palm · Cuban Royal Palm · Queen Palm · Cabbage Palmetto · Chinese Hibiscus
  - *Mushrooms:* Fly Agaric (red, orange, and the yellow form of eastern North America) · Turkey Tail (four colours, on logs, stumps and dead trunks) · Bleeding Tooth (*Hydnellum peckii*, with its drops) · *Psilocybe cubensis* (from the button to black gills, on the ground or a cow pat) · Lion's Mane · Button Mushroom (cremini and portobello are its later ages) · Porcini · Chanterelle · Yellow Morel · Enoki (as in the woods, or white and thin as grown in the dark) · Shiitake (red-brown or tan, whole or split by drought) · Common Puffball · Oyster Mushroom · Chicken of the Woods
- **Mushrooms that grow.** One dial from the closed button to the old cap whose margin turns up; how many, scattered, in a ring or in tufts, each of its own age; on the ground, a log, a stump or a dead trunk, whatever the species really grows from. The dead wood has roots, bark in patches over bare wood, sawn ends, tops broken off along the grain, hollow hearts, moss, and the bark of sixteen trees to choose from, each a dial; and any living tree can bear turkey tails, oysters, a sulphur shelf or a lion's mane on its trunk — see [`docs/mushrooms.md`](docs/mushrooms.md).
- **Palms, feather and fan.** Crowns laid out leaf by leaf, each at the age its place in the crown gives it: feathers whose leaflets are bent by their own weight, fans whose segments fold, split and hang; skirts of old leaves, cut leaf bases and fibre on the trunk, brooms of flowers, fruit in the round — see [`docs/frond-builder.md`](docs/frond-builder.md).
- **Two generators.** A [Weber–Penn](https://courses.cs.duke.edu/fall02/cps124/resources/p119-weber.pdf) parametric model for broadleaves & conifers, and a from-scratch dichotomous [L-system](https://en.wikipedia.org/wiki/L-system) for the desert plants and the shrubs — succulents (the Joshua tree's leaf-clad arms, the saguaro's ribbed body) and multi-stem shrubs (root-crown stem splay, spray-card foliage).
- **Joshua trees leaf by leaf.** Every leaf of a Joshua tree is a blade of its own: living heads in golden-angle order that close over their shoot, and skirts of dead leaves laid one by one along the wood, so they follow every bend, spread over the forks and never run through a branch. Opaque, one merged mesh and one draw call per LOD, cut from CC0 photographs, with modelled flower cones, pods and last year's stalks on the tips (*Blooms*) — see [`docs/dichotomous-generator.md`](docs/dichotomous-generator.md).
- **Saguaros with a body of their own.** One smooth axis for the column and each arm, round ribs with sharp folds between them, a woody foot and necks grown over with cork, and a row of areoles along every rib, young and golden at the tip, grey and worn at the base. Crowns of buds, flowers and fruit (*Blooms*) and the nest holes woodpeckers leave (*Woodpecker holes*) — see [`docs/dichotomous-generator.md`](docs/dichotomous-generator.md).
- **Flower stalks that grow.** A soaptree yucca's spires, a Mojave yucca's heavy heads of flowers and an agave's mast are no finished pieces: every stalk grows from its plant's own seed, branch by branch and flower by flower, no two alike. A spire opens from below, so one dial runs the season up it: buds, open bells, pods (*Season*), beside others for how many flowers, how many set fruit, how tall and stout the stalks, how many dry ones of other years still stand. See [`docs/dichotomous-generator.md`](docs/dichotomous-generator.md).
- **Garden shrubs that flower.** The balls of a hydrangea, the trusses of a rhododendron, a lilac's panicles, a lavender's spikes, roses, oleanders and hibiscus grow from the plant's own seed, flower by flower: a dozen and more different heads on every plant, opening, fading and setting fruit with one dial (*Season*), beside dials for how many twigs flower, how many flowers a head has, their size and their colour. A rose has five petals or a hundred (*Petals: wild to double*), a hydrangea balls or lacecaps (*Heads*), a wineberry goes from red-furred buds to shining berries. See `src/core/flower-heads.js`.
- **Trees that flower.** The same heads stand on trees: hundreds of upright panicles of violet bells on a bare princess tree in April (*Season*: April, summer, winter), and a white candle on every other leafy shoot of a horse chestnut in May, its young flowers yellow at heart, the older ones crimson (*Season*: candles, summer, conkers). Each grows from the tree's seed; those above a walker's reach are drawn more simply (*Flowers in full detail up to*), and from far off each is a speck of its colour.
- **Plants that climb.** Virginia creeper and poison ivy feel their way step by step over a trunk, a wall or the ground (*Climbs*), taking of a few ways the one with the most room, so that their stems spread and never lie on one another; the trunk can be shown, or left out to set the climber on a tree of your own of the same girth. Their leaves have a year: green, turning, scarlet, each leaf in its own colour (*Season*). See `src/core/climber.js`. Oriental bittersweet holds on with nothing: it winds, always to the right, round a young tree, the rails or wires of a fence or its own canes, or lies over the ground in hoops; its stems touch what bears them all the way, bridge one another where they cross and hang where they have grown past it, and one dial takes the same vine from its first turn to a coat over the whole tree. Its capsules split in October round scarlet hearts. Japanese honeysuckle winds the other way, always to the left, and lies over fences, saplings and the ground as a loose mat with limp shoots hanging from it, its paired leaves turned to the light like shingles; in June it flowers two and two at the ends of its shoots, white and egg-yellow side by side, in September it has black berries, and half its leaves stay, bronzed, all winter.
- **The forest floor.** A Christmas fern is a fountain of thirty fronds out of a scaly crown, every leaflet its own, laid along midribs that bend under their own weight and come to rest on the ground (`src/core/fern.js`: some nine thousand triangles near, fifteen hundred far); some fronds bear spores, last year's lie brown beneath, and in April fiddleheads rise among them. Four other ferns carpet the ground instead (`src/core/fern-patch.js`, `src/core/fern-fan.js`): a root creeps under the litter and sends up New York, hay-scented or sensitive fern frond by frond, or the maidenhair's black stalks with their half-rings of fingers, and no frond grows through its neighbour. Mayapples stand in colonies, an umbrella or two on every stalk, a white flower or a green fruit where it parts. Jack-in-the-pulpit stands between them, its striped hood under a roof of three leaflets, scarlet berries in September; at the wood's edge common milkweed carries its balls of pink flowers one by one, and in October the pods let out their silk.
- **Shrubs under the shears.** *Clipped to* cuts the box to a ball, a cone or a length of hedge of any size, leafy all over and bare within; *Since the last cut* lets the shoots of a season stand out of the form (`src/core/topiary.js`).
- **From seedling to full-grown.** The first dial of every branching tree is its *Age*: one and the same tree, from a seedling with a handful of leaves to the full-grown one. It is not scaled. Its years are run backwards: every limb leaves the trunk where it always will, as long and as thick as its own years allow, and while it is young the tree bears the side shoots and the low boughs that it will have shed later. Thin wood wears smooth young bark, flowers and fruit begin at each species' own age, sparsely at first, and from one notch of the dial to the next a few shoots open and a low one falls. So every seed gives a tree in all its ages; *Height* stays the height it will have full-grown (`src/core/grow-up.js`, [how it works](docs/generation-design.md#age)).
- **Trees that grow old.** Two trees bring an *Age* of their own instead, from a young tree to a very old one. The bristlecone pine's leads from a dense young cone to a ruin some thousands of years old: a fluted trunk of bare silver and golden wood, twisted with its grain, one strip of living bark climbing it, needles only on the limbs that stand on that strip, and the bleached, crooked spikes of all the others (`src/core/deadwood.js`). It is one and the same tree on the way: its limbs die, bleach and fall one after another while you drag the dial. The eastern red cedar's *Age* leads from the narrow, pointed column of an old field to a ragged dome as wide as it is high: its limbs keep their places, the low ones and those in another's way die, stand bare for a while and fall, the others grow heavy and crooked and keep their green in cushions at their ends (`src/core/self-pruning.js`).
- **No two plants alike.** A seed decides more than where the branches go: with `params.plantVary` each plant of a species has its own size, girth, spread and number of stems (ten pipes or thirty on an organ pipe cactus, a spicebush of two metres or of three), its leaves in proportion, and a dial for how unlike they are. All shrubs, cacti, yuccas and agaves do this; the trees vary in height and in every branch.
- **Trees in bloom.** The flowering dogwood, the eastern redbud and the spicebush change from leaf to flower at a control (*Flowers*): white bracts in level tiers, pink clusters along the old wood and the stems, small yellow ones on bare twigs.
- **Limbs that grow out of each other.** A fork starts on the bole's last ring, corner on corner, and narrows over two to three radii, so that its outline runs on. A limb is cut along the very line in which it meets its bough, widens there, and wears the bough's bark, unrolled at its true scale, until its own takes over along the plates.
- **Real fruit.** The orchard trees, the fruiting shrubs and the European urban trees hang actual fruit meshes from their fruiting twigs — gravity-oriented instances with anti-clip placement, never overlapping each other. The apple and cherry are AI-generated, retopoed and rebaked down to game weight, and present at every LOD: real geometry near, baked into the branch cards and the impostor far. The juniper cone, bilberry, raspberry and the urban trees' samaras, lime bracts, acorns, conker husks, plane balls, ash keys, walnuts and olives, the redbud's flat pods, the pawpaw's bunches and the persimmon's berries, green or ripe (their *Fruit* control), the spicebush's berries (green in June, red in September: its *Berries* control), the black walnut's nuts (June's and September's: *Nuts*), and the date palm's LOD0 date bunches, are built by hand in Blender (`scripts/bake_shrub_fruit.py`, `scripts/bake_tree_fruit.py`: a detailed high, an authored low of 96–640 triangles drawn on it, base colour, normal and roughness baked from the high); small round berries, the American holly's (*Berries*: none, green, red) and the climbers', need no Blender (`scripts/make_berries.py` writes the model and draws its maps), nor do the shagbark hickory's nuts, in husks of four parts that wear photographed ones (`scripts/make_husked_nuts.py`), nor the red cedar's blue cones, in handfuls among the thousands in its plumes' pictures (`scripts/make_berry_strings.py`); the shrubs hang theirs on the outer face of their leaf sprays, where they show. Pomegranate and fig use small procedural fruit instead, textured from their leaf atlas (see [`docs/foliage-materials.md`](docs/foliage-materials.md) "Leaf atlas + atlas fruit").
- **Cones.** The ponderosa, the loblolly, the Douglas fir and the bristlecone bear cones of their own, grown scale by scale (`scripts/make_cones.py`): each tree mixes ripe ones, last year's grey ones and light twins for the many, and the seed gives every cone its place, size and turn. Pine cones sit on the pictured wood where a brush of needles begins, a loblolly's empty ones also on bare limbs; a Douglas fir's hang straight down, many on one bough end and none on the next. *Cones* sets them to none, young and closed, or ripe and open, *How many cones* from none to 240.
- **Real morphology.** Each species' branch angles, taper, gnarl, and crown shape are dialed to reference photos, not generic defaults.
- **Layered bark.** Over the bark tile the trees' wood carries layers a single photo can't: the tile read at offsets that change along the trunk, switched along its own plates and fissures so nothing repeats up it; value and warmth drifting over metres; grime at the foot. Moss only on the species that carry it in their range (the European ash, English oak, sycamore and Norway maple, small-leaved lime, apple, weeping willow and Douglas fir), on the up-facing, shaded faces low on the trunk, its amount and height per species (`barkLayers`; `false` for no layers); settled dust on the dry ones. All of it rides the wood's rest pose, so it never slides in the wind and every rung, the impostor and the forest's copies (each offset its own way) carry it. Barks that bring their own pattern (the saguaro's skin, the Joshua tree's thatch, the date palm's leaf-base atlas) and the shrubs keep the plain tile.
- **Light as leaves take it.** Every leaf's picture says, point by point, how much light it throws back and how much it lets through, in the amounts measured on real leaves: a maple's thin leaf lets twice as much through as it throws back, a holly's leather less. Its wax mirrors sun, sky and ground on top, by where you stand. One set of rules lights leaves, twig cards, far pictures, grass and petals (`src/core/leaf-light.js`, [`docs/foliage-materials.md`](docs/foliage-materials.md)).
- **Foliage as cards.** Whole leafy shoots with every leaf at its real size (grown from photographed leaves: `scripts/texture/compose_shoots.py`), whole tufts and sprays of needles (`compose_needles.py`), single leaves, and top-anchored hanging vines, with per-instance wind.
- **LOD chain + impostors.** LOD0 full geometry → reduced-geometry LOD1 → baked branch-card LOD2 → a **multi-view impostor**: LOD0 photographed from 144 directions over the sky above the plant (a hemi-octahedral grid, horizon to straight down), drawn as one camera-facing quad that shows the three nearest views, one picked per pixel by weight, with depth-corrected parallax, so an orbit or a fly-over never swaps a picture. It is lit by the scene's own sun, sky and shadows on LOD0's baked shading normals, self-shadows and casts from its own sun-facing views, glows when backlit, sways with LOD0's wind, and is drawn as LOD0's leaves are, a speckle of alpha-tested texels at LOD0's density: next to LOD0 from the same camera it keeps the tree's silhouette and brightness from every side and against the light. Just past the switch it thins to the rung it replaces, then holds LOD0's density. On plants of few, clear limbs (the Joshua tree, the saguaro) each ray is followed through the views' depth to the limb it meets, so an arm stays whole from every side. Baked off-thread in a Web Worker (~0.5 s) so the viewer never stalls; the grove draws every far tree as one instanced impostor. Per-LOD density & branch-prune dials. ([notes](docs/foliage-materials.md#multi-view-impostors-implemented-the-far-lod-baked-from-lod0-from-144-directions))
- **Foliage that holds up at range.** Every alpha-cut foliage texture — leaves, sprays, fronds, scrub, the baked branch cards and the impostor — gets a [coverage-preserving mip chain](src/core/coverage-mips.js): colour averaged by alpha, empty texels filled from coarser levels, and each level's alpha scaled so the share passing the material's cutoff matches level 0. Distant crowns keep the density and colour they have up close instead of thickening into dark blobs. The needles of the pines and the Douglas fir and the saguaro's spines, thinner than a pixel from a few steps away, are not cut at all: each card is drawn by the [share of a pixel it covers](src/core/by-share.js), which keeps a spray's feathered edge and lets the light through between the needles.
- **Mobile performance target.** With this switch on (*Optimization / LODs*), LOD0 has about 20,000 triangles at the most (24,000 to 30,000 where a large crown would lose its fill), LOD1 half as many and LOD2 a fifth or so, at the same distances as on a desk. A level that is heavier is drawn anew for its limit, as the same plant with its leaves, flowers and fruit where they were: what hardly sees the sky, deep inside, wears its picture or goes, flower heads are fewer and so much larger, and the wood has fewer sides and rings. Lighter levels stay as they are. The dial *Mobile: triangles at most* moves the limit, from 5,000 to 60,000. An export then holds these levels, and the web pack always has them beside a desk's.
- **A living scene.** Instanced forest ring with per-instance LOD; a short sward of real grass blades on the temperate ground (12–32 cm, so shrubs stand clear of it): patches of some thirty tapering, leaning blades each, instanced, each blade one of four authored blades (fresh, darker, browning at the tip, dry straw: `scripts/texture/grass_blade.py`) with its keeled midrib, fine veins and lighter margins in colour, normal, roughness and translucency, light through the upper blade, receiving shadows but casting none; wind-animated desert scrub; procedural rocks, fallen dead limbs resting on the terrain, PBR terrain with slope/height material blending, volumetric-ish clouds, and a movable sun.
- **Forests to the horizon.** *Environment → Forest to the horizon* plants a species mix (broadleaf: white oak, red maple, tulip poplar, sweetgum; conifer: Douglas fir, ponderosa and loblolly pine) on hills extended to a hazy rim 6 km out, and draws it in bands from the camera: each species' LOD2 near, its multi-view impostor (growing in over the LOD2 tree), a sparse subset that widens to keep the canopy closed, then a **canopy shell**: the terrain under forest rises to the canopy height and wears crowns seen from above, baked from the mix's own impostors and driven by a canopy field made from the very trees the forest draws, so its stands and clearings line up with them. Matched to the trees it replaces within ±3.5 % luminance from any height and sun direction; 300-475 k trees for +1.7 to +3.3 ms of GPU at 720p; the shell itself is free. Also in the headless API (`buildHorizonForest`). ([notes](docs/horizon-forest.md))
- **A coral island.** Coconut palms belong on a beach, so there is one: a low cay of coral sand in a lagoon, another with every seed. The water is clear and shows its floor through what each colour loses on the way down and up, from nothing over turquoise to deep blue; small waves run up the sand and leave it dark and shining, the swell breaks in runs over the reef, and the open sea meets a sky worked out from the air itself, at any height of the sun. Along the tide line lie shells, weed and driftwood; behind it grow beach naupaka, sea grape and morning glory; gulls call, and the panel turns from forest green to the blue of deep water. Ground and sea are two draw calls, without a further pass over the scene ([notes](docs/island.md)).
- **Ambient audio.** A bed per biome (a seamless loop: wind, on the island small waves) + randomly interspersed bird calls: crows and mallards over the meadow, roadrunners and cactus wrens in the desert, on the island gulls out of the air, from near or far, gliding across, now and then answered. With a mute toggle.
- **Snow from a host.** Plants tell a host's weather where snow comes to rest on them, and impostors, grove and forest whiten with it — see [`docs/snow.md`](docs/snow.md).
- **glTF export.** One click writes a `.glb` with merged per-LOD meshes and standard `KHR_materials_*` extensions (incl. leaf transmission). The far LOD exports as two crossed cards cut from the impostor's own views (colour, normal map, transmission), with the whole impostor atlas in a `SEEDTHREE_impostor` material extension for engines that run an impostor shader. Species can opt into one leaves primitive per LOD and single-sided dome-normal leaf cards for engines that flip back-face normals (`foliage.mergeExportPiles` / `foliage.singleSidedExport`, see [`docs/foliage-materials.md`](docs/foliage-materials.md)).
- **Web pack.** One button saves the plant as a folder for any web page, with nothing to install: a `.glb` of every level of detail with lighter ones for phones beside them, a one-file module that loads it and plants woods of it (levels, octahedral impostor, wind), an example that opens with a double click, and an `AGENTS.md` for coding agents — see [`docs/engine-export.md`](docs/engine-export.md#the-web-pack). It has run in Chrome over WebGPU and over WebGL 2, from a server and with a double click on the file, and bundled by Vite.
- **Engine pack.** Another button saves the plant for other engines, far impostor included: the `.glb` with plain glTF materials, the impostor's atlases and every number to draw it with, and a folder per engine: for three.js a one-file loader that shows it by itself and plants forests of it in one draw call, for Unreal a script that makes a static mesh with all levels and its materials, and for Godot an import script and shaders: unpacked into a project, the `.glb` is a scene with all its levels, and a second script plants forests of it — see [`docs/engine-export.md`](docs/engine-export.md).

## Requirements

A **WebGPU-capable browser** — recent Chrome or Edge (Chrome 113+). There's an automatic WebGL2 fallback, but WebGPU is the intended path.

## Run it

```bash
npm install
npm run dev      # http://localhost:5390
```

Then use the control panel to pick a species, reshape it, reseed, tune LODs, and export a `.glb`. Drag to orbit; the corner speaker button toggles ambient sound.

```bash
npm run build    # production bundle in dist/
npm run preview  # serve the built bundle
```

## How the textures & audio are made

Textures and audio ship in the repo, so a clone runs out of the box — you don't need to regenerate anything. But they're *made*, and the tooling is included:

- **Textures from photographs.** Nearly every leaf, petal, needle, skin and gill is cut from CC0 or public-domain photographs of the real plant (iNaturalist, Wikimedia Commons), a single leaf or a few of them, and composed at life size to shoots (`scripts/texture/leaf_card_from_photo.py`, `compose_shoots.py`, `curtain_shoots.py`, `broad_leaves.py`, `leaf_blades_from_photos.py`, `petals.py`, `flower_pieces.py`, `fruit_skin.py`, `mushroom_skins.py`). Each recipe in `scripts/texture/recipes/` records the photo, its licence and every choice made on it, so the texture can be rebuilt from scratch. The dead leaves round the mushrooms, the floor of the wood, the moss and the sawn ends of logs are CC0 scans (`leaves_from_scan.py`, `ground_from_scan.py`, `moss_from_scan.py`).
- **Barks from scans:** most trunks wear CC0 scans of bark with their relief as it was measured (Poly Haven, ambientCG; `scripts/texture/bark_from_scan.py`), some the CC0 photographs of their own species with the relief built in millimetres (`bark_from_photos.py`, `bark_relief.py`). `scripts/texture/recipes/*_bark.json` names every source and its size.
- **Grown needle by needle:** the tufts of the ponderosa and the loblolly pine and the sprays of the Douglas fir, from the measures and colours of real ones (`scripts/texture/compose_needles.py`).
- **Modelled in Blender:** the Joshua tree's flower and fruit clusters (`scripts/bake_joshua_panicles.py`), the saguaro's rows of areoles (`scripts/bake_saguaro_areoles.py`), its flowers, fruit and woodpecker holes (`scripts/bake_saguaro_blooms.py`).
- **Textures from an image model** (the leaf cards of the common hornbeam, common juniper, date palm and athel tamarisk) come from **OpenAI Codex CLI's `$imagegen`** (gpt-image-2). Scripts in `scripts/texture/` chroma-key the alpha, dilate, and derive normal/roughness/translucency maps.
  - *Date palm:* leaflet sheets and date bunch are text-prompted `$imagegen` (the dead-leaflet sheet is an image edit of the generated live-leaflet sheet), packed by `compose-frond-atlas.mjs`; the trunk's leaf bases are CC0 photographs (`compose-palm-bark-atlas.mjs`); the rachis/peduncle strips are procedural.
  - *Athel tamarisk:* branchlet and flower cards are text-prompted `$imagegen`, packed into one atlas by `compose-leaf-atlas.mjs`.
  - No photographs were used as image inputs; the Wikimedia Commons photos cited in the species files were morphology reference only.
- **The island's ground** is CC0 scans of dry and wet coral sand, and of shells, with their relief (`scripts/texture/beach_from_scan.py`); its bushes wear photographed leaves like every other plant here; its clouds are grown as bodies of droplets and pictured under five suns (`scripts/texture/cumulus.py`). `scripts/texture/recipes/` names every source.
- **Wind beds** are generated with **Stable Audio 3** via a local **ComfyUI**, then analyzed and flattened into seamless loops by `scripts/audio/`. The waves on the island's beach are a CC0 recording, closed into a loop by `scripts/audio/surf-loop.mjs`. The island's gulls are cut out of eight CC0 recordings by `scripts/audio/bird-calls.py` (herring gulls and the laughing gulls of the Caribbean; sources in `assets/audio/README.txt`). The crows, mallards, roadrunners and cactus wrens of the meadow and the desert are CC0 recordings too, cut by the same script.
- **Mip chains** aren't shipped or left to the GPU: when a species loads, SeedThree builds coverage-preserving mips for its foliage maps, and every bake gets the same chain ([`src/core/coverage-mips.js`](src/core/coverage-mips.js), notes in [`docs/foliage-materials.md`](docs/foliage-materials.md)). Whatever a card's transparent texels hold — black, or a leftover chroma key — never bleeds into distant foliage.

It's a cross-tool collaboration: the engine, PBR derivation, and scene are written by Claude Code; Codex paints the textures; Stable Audio scores the wind.

## Without the app

`node scripts/plant.mjs` chooses, grows, measures, pictures and exports plants from the command line, and `src/api/` does the same in code. Coding agents start at [`AGENTS.md`](AGENTS.md).

## Adding a species (agent workflow)

New plants are added by dropping in a **preset** and a small set of **textures** — no engine changes. This is designed to be done by a coding agent (Claude Code, Codex, etc.): the textures are best cut from photographs of the real species, or else generated with an image model like **gpt-image-2**, and any fruit is built by hand in Blender. There are three steps.

### 1. Write the preset — `src/species/<name>.js`

Export a species object and register it in `src/species/index.js` (import + add to the `SPECIES` map). **The preset chooses which of the two generators runs** — pick the one that matches the plant:

**A) Broadleaves & conifers → [Weber–Penn](https://courses.cs.duke.edu/fall02/cps124/resources/p119-weber.pdf) parametric model.** Copy the closest existing species (`white-oak.js` is the template; `pine.js` for conifers) and retune the parameters to reference photos.

```js
export const baldCypress = {
  name: 'Bald Cypress',
  latin: 'Taxodium distichum',
  bark: 'bald_cypress_albedo.png',        // → assets/bark/  (+ derived _normal/_roughness)
  leaf: 'bald_cypress_needle_albedo.png', // → assets/leaves/ (+ derived _normal/_roughness/_translucency)
  biome: 'temperate',                     // 'temperate' | 'desert' | 'island' (picks the environment + soundscape)
  tileWorldSize: 1.2,                     // bark tile size in metres
  controls: broadleafControls,            // sliders exposed in the UI
  foliage: { mode: 'leaves', leavesPerBranch: 9, size: 0.7, downAngle: 60, tint: 0xbfcbb0 },
  params: {                               // Weber–Penn — arrays are [trunk, L1, L2, L3]
    scale: 12, levels: 3, ratio: 0.02, baseSize: 0.15, shape: 0 /* 0=conical…5=flame */,
    attractionUp: 0.0, length: [1.0, 0.4, 0.3, 0.25], downAngle: [0, 80, 74, 68],
    curve: [2, 14, 18, 0], branches: [0, 46, 16, 0], radialSegments: [12, 6, 4, 3],
    /* …see white-oak.js / pine.js for the full field list… */
  },
};
```

A preset may list `synonyms`, other Latin names the species is tagged under (OpenStreetMap counts *Platanus × acerifolia* apart from *Platanus × hispanica*, for one), for tools that match trees by name.

Rules of thumb: `length[childLevel]` is a **fraction of the parent's** length (small terminal values → short leafy twigs, not bare whips); high `downAngle` + `attractionUp: 0` reads as a conifer, up-swept angles as a broadleaf; `shape` sets the crown silhouette. `shape: 8` takes the silhouette itself, read off a photograph: `crown: [0.7, 1, 0.95, 0.85, 0.6, 0.15]` is how far the crown reaches from the trunk at even heights from its foot to its top, and `length[1]` its widest place as a share of the tree's height. Each limb then grows just so long that it ends there, however it leans and bends.

**Keep the foliage even.** By default every limb gets the same number of twigs and every twig the same number of leaves, whatever their length. Under a `shape` that shortens the upper limbs (hemispherical, spherical, flame...) the short shoots at the top then carry as many leaves as the long ones below, in a fraction of the volume: a dark pile on the crown, and a ball of leaves on any short stub. Space them by length instead: `params.branchSpacing[level]` (metres between twigs along a limb, with `branchMin`/`branchMax`) and `foliage.lengthScaled: 1` (each twig carries `leavesPerBranch` in proportion to its length, the full count on the longest tenth). See `norway-maple.js`.

**B) Desert succulents (saguaro, Joshua tree, yuccas) → dichotomous [L-system](https://en.wikipedia.org/wiki/L-system) (Lindenmayer).** These aren't branch-and-leaf trees, so they run a completely different generator: set `foliageType: 'rosette'` (or `cactus: true`) and describe the plant as an **L-system** — a branching grammar of fork rules (probability, depth, split angle), segment length/taper, arm gating, rosette leaves — which builds a single merged-tube mesh, or, for a ribbed cactus (`cactusBody`), a fluted body with rows of spines. Copy `saguaro.js` / `joshua-tree.js`; the grammar, parameters, and mesh construction are documented in [`docs/dichotomous-generator.md`](docs/dichotomous-generator.md).

**Leaves at life size.** A crown has a few hundred thousand leaves, a model some thousand cards. A card with one leaf on it has to be three or four times life size to fill the crown; so let a card carry a whole leafy branchlet, half a metre to a metre long, its leaves at their real size. `scripts/texture/compose_shoots.py` grows four of them from one or more photographed leaves in two steps (below), and the preset lists them as `foliage.pictures: [{ uv, widthRatio, size, cover, share }, ...]` with one more level of fine twigs to carry them: `white-oak.js` and `red-maple.js` (opposite leaves) are the templates. Each card takes one at random, every second one mirrored. Keep a branchlet loose, with sky between its shoots: a packed one reads as one giant leaf from afar.

**As full as the real one.** Small leaves need many more cards than large ones, so don't count them: `foliage.fullness` says how many layers of leaf stand one behind the other in the crown (4 to 6 for a tree in full leaf, under 3 for an airy birch), and the generator works out the number of cards from the crown's own size, the cards' size and how much of a picture is leaf (`cover`, printed by the script). Change the height, the branches or the leaves, and the crown stays as full as it was. Judge it beside a photograph: how much sky shows through?

**Needles.** A conifer's shoot is no flat feather, and drawn as one it reads as the lobed leaf of a broadleaf tree. `scripts/texture/compose_needles.py` grows every needle in space round its twig, at its real length and thickness, and takes the picture from the side: a pine's tuft that bursts to every side, a fir's spray of forking twigs. Several such cards lean every way about each twig (`foliage.downAngle` at the tuft's back, `downAngleEnd` at the twig's end), so that a tuft is a ball from wherever one looks. `foliage.fine` draws them by the share of a pixel they cover. Templates: `loblolly.js`, `pine.js`, `douglas-fir.js`.

**Settings worth knowing** (all optional, all kept up by every level, the far picture and the export):
- `foliage.crowd`: cards gather toward the end of the twig; `foliage.level` (0 to 1): two ranks left and right, turned level, for the shelves of a beech (`foliage.roundFrom`: on twigs that rise steeper than so many degrees they stand all round it); `foliage.blade: { fold, curl, rows }`: large leaves bent instead of flat on the near level (few and large ones only: four triangles a row).
- `foliage.downAngleEnd`: the lean of the cards at the twig's end, where another than `downAngle`; `foliage.droop` below 0: shoots that turn up to the sky.
- `foliage.edge: [gone, whole]`: from which angle on a shoot's card fades as it turns its edge to you (the sine; default `[0.05, 0.24]`; a beech's level shelves stay longer, `[0.02, 0.1]`).
- `barkLayers.join`: a limb wears its bough's bark where it leaves it and lets it go along the plates; `false` for a hard seam.
- `foliage.vary`, `foliage.underside`: how much leaves differ from each other, and how much paler they are beneath.
- `foliage.accents[].wood` and `fruit.wood`: `{ radius: [from, to], every }` seats flowers or fruit on the bark of older wood, between these radii, every so many metres, instead of on the end shoots (spicebush, redbud, pawpaw).
- `fruit.seats`: places on the pictured shoots where cones sit, with `together`, `gather`, `lean`, `weight`, `high`, `forms`, `light`, `far` (`pine.js`, [docs](docs/foliage-materials.md)).
- `params.foot: { height, spread, ribs, roots, run }`: the trunk's foot in metres, with its root ribs and how far they run out at the ground. Every trunk with some `flare` has one by itself; `false` leaves it out.
- `params.weather: { strip, twist, deadTop, flutes, spikes, snags, crooked, stubs, roots, sink, limbs, base, last }` with `deadBark` (a tile of bare wood; `scripts/texture/wood_from_scan.py` makes one of a scan): bark died back to a strip that climbs the trunk along its grain, limbs torn off along theirs or worn to points, a trunk of twisted cords whose folds and roots go into the ground (`bristlecone-pine.js`; drawn by `src/core/old-wood.js`, its surface by `bare-wood.js`).
- `foliage.farther: { keep, grow }`: twigs whose leaves are at life size are many; the middle and the far level draw this share of them, so much larger (`sagebrush.js`).
- `params.youth: { flowers, clears, bare, side, broad, climbs, stout, leaf }`: how a tree is when it is young, where it differs from others: from which age (0 to 1) on it flowers and bears, how late its bole clears, how much of a sapling's stem is bare, how close its side shoots stand, how broad it is, how steeply its limbs climb, how thick it is for its height, how large its leaves are. What each means, and the usual numbers, stand at the head of `src/core/grow-up.js`; most species need `flowers` and nothing else (`apple.js`, `walnut.js`); the princess tree and the loblolly pine (`princess-tree.js`, `loblolly.js`) say more.
- `resolve(species)`: worked out when the plant is grown, once every dial is set, for a dial that acts on many others: the bristlecone's age, the red cedar's. Where it gives the crown many more or fewer shoots it calls `filled` (`src/core/fullness.js`) once more, for the leaves are counted with the dials, before it.
- `params.steady: true`: such a dial then changes one and the same tree. Every stem draws from a random stream of its own (`Rng.own(name)`), so a limb more or less shifts no other, and shoots keep their place on their limb. Without it a changed count grows another tree at every step.
- `params.pruned: { living, standing, low, within, snags }`, with `steady`: the shares of the trunk's limbs that live and that still stand; the others have fallen, those below `low` from the ground up, further up those in another's way; `within`: how far along the living limbs their boughs are dead (`eastern-red-cedar.js`, `src/core/self-pruning.js`).
- `params.trunkForkHeight` with `trunkForkChance`, `trunkForkApart`, `trunkForkUneven`: a trunk that parts low, in how many trees of the species, each leader with a crown of its own.
- `params.parting: { starts, ends, into, share, again, angle, uneven, keep, clear }`: a trunk that does not run to the top, as on an oak or a maple in the open: between `starts` and `ends` (shares of the height) it gives off its limbs one by one, each with its own part of its cross-section, and ends in `into` of them; they part again on their way to the crown's outline (`white-oak.js`, `red-maple.js`). `params.bendEvery` (metres) and `params.wander` make limbs crooked, `params.swing` (degrees) lets a trunk stray to every side.
- `params.patch: { spread, small, lean }` with `baseSplits`: a patch of separate stems, the tallest in the middle, instead of one base that parts.
- Shrubs (`foliageType: 'sprayClusters'`): `params.stemVary` (0 to 0.6): old thick stems beside young thin ones; `params.whips: { count, radius, height, lean, spread }`: thin straight shoots between them; `params.fineEnds` (0 to 1): stems narrow to a twig over their last run instead of ending as cut poles; `params.arch`: degrees every segment leans outward, each stem to its own side; `params.crownFill`: stems all over the root crown, the tallest upright in the middle (the ocotillo's canes, an organ pipe cactus's columns); `foliage.fromTheFoot`: leaves on every run of a stem, from the ground up; `foliage.accents` as on trees, on the twigs or with `wood` on the old stems.
- `fruit.skin: [u, v]`: another skin of the same fruit, so far along its picture (berries green in June, red in September).
- `tileThin` (beside `tileWorldSize`): the bark tile's size on limbs of 5 cm radius as a share of the trunk's, 0.5 for barks whose blocks shrink with the wood (a persimmon's).
- `barkLayers: { young, youngBelow, youngColor }`: thin wood loses the old bark's furrows, in the tile's mean colour or one of its own (a box elder's green twigs).
- `loosePlates: { shapes, tile, shag, girth, cover }`: plates of bark that stand off old wood, grown from the seed in the outlines of the plates in the bark's own picture, which is their skin as well; `shag` says how shaggy (`shagbark-hickory.js`, [`src/core/bark-plates.js`](src/core/bark-plates.js); `bark_from_photos.py --plates` writes the outlines).

**Leaf-atlas species (optional).** A Weber–Penn species can also carry flowers and fruit on its leaf texture instead of separate materials: compose one atlas with `scripts/texture/compose-leaf-atlas.mjs` and map the pieces with `foliage.leafUV` (leaf cards), `foliage.accents` (flower cards) and `fruit.atlas` (procedural fruit) — see `pomegranate.js` / `fig.js` / `tamarisk.js` and [`docs/foliage-materials.md`](docs/foliage-materials.md) "Leaf atlas + atlas fruit".

**Shrubs with flower heads.** `hydrangea.js`, `lilac.js`, `lavender.js` and `rose.js` are the templates: `bloomStalks: { map, columns, parts, head }` describes one head (`form` 'dome', 'cone' or 'spike', `count` flowers, `radius`, `stalk`, and one `flower` as rings of petals, a tube, a centre, stamens), `flowerControls()` brings the dials. `scripts/texture/petals.py` draws the picture of its parts, a column each, from colours measured on photographs. Any shrub can be clipped: `params.clip` with `clipControls()`.

**Plants of the ground.** Five ferns: `new-york-fern.js`, `hay-scented-fern.js` and `sensitive-fern.js` rise from a creeping root (`foliage.patch: { wide, dense, tuft }`: metres across, fronds on a square metre, how many stand together), `maidenhair-fern.js` holds its leaflets on a half-ring of `foliage.fingers`; `scripts/texture/fern_feathers.py` cuts their leaflets out of photographs, lobe by lobe. Herbs have `foliage.kind: 'herb'`: nodes on a stem, leaves at a node, and every value a number or stops over the place on the stem (`src/core/herb-leaves.js`; `common-milkweed.js`, `jack-in-the-pulpit.js`, `garlic-mustard.js`; with hanging racemes and berries: `pokeweed.js`; with spurred flowers: `jewelweed.js`; with hoods that come before the leaves: `skunk-cabbage.js`), their large leaves cut from photographs by `scripts/texture/broad_leaves.py`. `christmas-fern.js` (fronds round a crown: `blade: { fold, curl, rows, far: [middle, far] }` keeps large leaves bent on the farther levels, `windFloor` lets them sway though their foot stands still) and `mayapple.js` (`whorlSize: 'all'`: one ring of lobes on a stalk's end; `bloomStalks.at: 'forks'`). `scripts/texture/green_stalk.py` draws the skin of a stem that never turns to wood.

**Yuccas and other plants with flower stalks.** `soaptree-yucca.js` is the template: `foliage.leafWidth`, `leavesPerHead`, `fold` (a broad leaf is a gutter, not a strip), `threads` (the fibres that curl off its margins), `skirtFoot` and `shag` (how far down and how raggedly the dead leaves hang), and `bloomStalks`: the picture of the stalk's parts and the numbers a stalk grows from (`src/core/flower-stalk.js`). `leaf_blades_from_photos.py` cuts both pictures, the leaves and the stalk's petals, buds, pods and bark, from photographs. Thick leaves (`foliage.kind: 'agave'`, `src/core/agave-leaves.js`) are bodies of their own: a gutter above, a bulge below, teeth down the margins; how far they lean, arch and fold over are dials. A cactus's rows of thorns are drawn from measurements: `scripts/texture/areole_rows.py`.

**C) Palms → `foliageType: 'fronds'`.** A single unbranched dichotomous trunk plus the pinnate frond builder (curved rachis, V-folded leaflet cards, dead-frond skirt, fruit bunches) — copy `date-palm.js`; the parameters and the frond/bark atlas layout are documented in [`docs/frond-builder.md`](docs/frond-builder.md).

### 2. Make the textures

The loader auto-derives map names by suffix, so **naming matters**: `<x>_albedo.png` → `<x>_normal.png`, `<x>_roughness.png` (+ `_translucency.png` for leaves).

#### From photographs of the real species (preferred)

Needs Python 3 with `opencv-python`, `numpy` and `pillow`. Use **CC0 or public-domain** photos only, so the textures stay free to ship: [iNaturalist](https://www.inaturalist.org) observations can be filtered to CC0 photos (`photo_license=cc0` in its API), and Wikimedia Commons has per-organ categories (`<Latin name> (leaves)`, `(bark)`, `(trunks)`, `(fruit)`) whose licence each file page states. Write a recipe per texture (copy `scripts/texture/recipes/norway_maple_*.json`); the scripts download the photo once into a git-ignored `sources/` folder.

**Leaf card** — one whole leaf, front-lit, ideally clear of its neighbours (a leaf over bark, pavement or a hand segments best). The recipe names points on the leaf (`fg`), on every leaf touching it (`other`), the leaf's base (where the veins meet the petiole) and the tip of its terminal lobe; the tool cuts the leaf out (a watershed that splits touching leaves along their real edge, then GrabCut), divides out its shading, grades it into the library's brightness (`grade.lum`: the broadleaves' effective leaf albedo, texture × tint, runs 0.07–0.22), turns it upright into the 1024² card and draws the petiole from the photo's own colours:
```bash
python scripts/texture/leaf_card_from_photo.py scripts/texture/recipes/<leaf>.json --preview check.png
node scripts/texture/derive-pbr.mjs            assets/leaves/<leaf>_albedo.png
node scripts/texture/derive-translucency.mjs   assets/leaves/<leaf>_albedo.png
node scripts/texture/derive-leaf-roughness.mjs assets/leaves/<leaf>_albedo.png assets/leaves/<leaf>_translucency.png
python scripts/texture/leaf_optics.py scripts/texture/recipes/leaf_optics.json <leaf>
```
The last step makes the leaf a real one for the light: add its line to `leaf_optics.json` (how thick it is, how waxy, what leaves of its kind throw back) and put the `transmit` it prints into the species' `foliage`. It takes the sheen of the day off the photograph, works out the light through the leaf point by point, and sets its gloss (why: [`docs/foliage-materials.md`](docs/foliage-materials.md)).
If the base and tip are hard to place, the leaf's outline is mirror-symmetric about its axis: the terminal lobe lies on it, the basal sinus opposite.

When the cut goes wrong, draw its outline over the photo before changing anything (`cut_out` is importable) and fix what it shows. Each recipe option answers one kind of photo:
- `green.paper`: a leaf laid flat on pale paper (a glossy leaf's sky-blue sheen fails the green test, so the paper is found instead);
- `hull`: a rough polygon round the leaf, nothing outside it is leaf (stops a leak where a soft, out-of-focus edge meets the same green behind it); open the green test right up (`h: [0, 360]`) when the leaf carries a sky sheen;
- `green.close`: bridges pale veins that would otherwise cut a lobe from its leaf;
- `bg`: points that must be background (shadows, the gap under a lobe);
- `inpaint`: `[x, y, radius]` blemishes (galls, holes, glare) filled before the cut;
- `petiole.gain`: darkens a pale petiole graded up together with a dark leaf.
- `grabcut: false`: keeps the watershed's cut, for a leaf whose paler parts share colours with what lies behind it;
- `drop_dark`: removes the shadowed gaps between overlapping leaflets of a compound leaf (after the pin-hole fill, so a gap ringed by leaflets and the rachis stays open; crumbs it leaves between the gaps are dropped with the other stray pieces);
- `fill`: polygons put back into the outline: an insect's bite, a tear, a leaflet's stalk that fails the green test (on a card repeated over a crown, one bite becomes every leaf's);
- `erase`: polygons cut out of the outline after `fill`: a tip curled over in shadow, debris or a hair stuck to the margin, a glare-bleached rim;
- `smooth`: blurs the final outline (after `fill` and `erase`) before thresholding it, for an entire, smooth-edged leaf (the olive's);
- `clone`: `[x, y, radius, dx, dy]` paints sun glare, a blotch or a filled bite with the leaf's own texture from the spot `dx, dy` away (a smooth `inpaint` of a large patch reads as a grey smear); a disc is clipped to where its source lies inside the photo;
- `rim`: the outermost `rim` photo pixels of the leaf take the colour from just inside them, so a shadowed, curled or background-tinged margin doesn't draw a dark or toothed edge;
- `light.chroma`: pulls each texel's colour toward the leaf's mean colour at its own brightness (0-1), for mottling (late-season yellow, a sunlit half) the light flattening alone leaves;
- `radial`: a polar opening and closing about the base, for a needle tuft: keeps the long radial needles and drops the blocky pieces of an out-of-focus tuft behind;
- `fan_copy`: `{keep_near_base, angles}` for a tuft partly out of focus: keeps only the pieces of the cut that reach the base (the in-focus needles) and adds copies of them turned about the base by each angle, so the fan stays as dense, without a mirrored V or soft needles (the ponderosa pine's tuft);
- `cut: "colour"` with `sharp`: needles against clear sky (a watershed has nothing to grow along a needle a few pixels wide): the colour test alone inside the `hull`, kept only near crisp edges so an out-of-focus branch behind drops out (the ponderosa pine's tuft);
- `compound`: composes a pinnate leaf (or a leafy shoot) from one photographed leaflet, a terminal one over `pairs` of scaled, angled copies on a drawn rachis, when no photograph shows the whole leaf flat and clear (see the walnut and olive recipes).

Bark recipes can also tone green `algae` patches toward the bark's own colour. **A frame-filling bark close-up** on a trunk far wider than the frame is near enough flat: give `flat: {cols: [x0, x1], width_m}` instead of `trunk`, with the metres those columns span judged from the bark's plates or fissures.

**Leafy shoots** — from one leaf card or, better, two or three different ones: the recipe says how the species sets its leaves (alternate or opposite, how many, how long with and without their stalks, how they fan out and bend), the tool bends each photographed leaf in space, sets them on a twig, lets the upper ones cover and shade the lower, and writes the atlas with all four maps in one go. It prints each shoot's rectangle, width / length and real length for the preset; change a `seed` until all four look like the plant. (A piece `"of"` a finished picture, or of several, puts whole branchlets, buds or flower spikes on the twig instead of leaves.)
```bash
python scripts/texture/compose_shoots.py scripts/texture/recipes/<name>_shoots.json --preview check.jpg
```

It sees the shoot from above. For a tree whose twigs stand upright and whose leaves hang from them (the box elder), `hanging_shoots.py` takes the same recipes and grows the shoot as seen from the side; it can also picture twigs laden with a finished fruit's own pieces, so that a crop of thousands shows from afar for two triangles a twig (`foliage.accents`).

**Flower spikes and other pieces that stand against the sky** — `scripts/texture/cut_from_sky.py` cuts them out by the colour of the sky behind them, stands them upright, takes the blue out of their edges and writes the four maps (see the ocotillo's `flowers_buds` and `flowers_open` recipes).

**Needle shoots** — from measurements alone: how long and thick a needle is, how many share a foot, how far they stand off the twig, how the side twigs fork, and the colours a photograph shows. The recipe's fields are explained at the head of the tool; it prints the same three numbers for the preset:
```bash
python scripts/texture/compose_needles.py scripts/texture/recipes/<name>_needles.json --preview check.jpg
```

**Bark tile** — a trunk seen straight on, in soft light. The recipe gives the trunk's left and right edges, the rows to use (clear of paint, wounds and branch scars) and the trunk's radius in metres; the tool unrolls the cylinder so the fissures keep their spacing, divides out the light, tones down big lichen patches, white-balances, and makes the tile seamless by a minimum-error seam cut. It prints the metres of bark the tile covers: that is the species' `tileWorldSize`. A trunk photo holds only a few decimetres of bark, and a tile that small repeats every few decimetres up and round the trunk (a woven look), so set `grow_to_m` (about 1.2): the tool image-quilts the photo's own bark, at its true scale, out to that size. Keep `light.sigma` broad (about 0.22) so the plates keep their own shading.
```bash
python scripts/texture/bark_tile_from_photo.py scripts/texture/recipes/<bark>.json --preview repeat.png
node scripts/texture/check-tile.mjs assets/bark/<bark>_albedo.png
node scripts/texture/derive-pbr.mjs  assets/bark/<bark>_albedo.png
```

#### Fruit, nuts and seeds: build them by hand

Model the fruit in Blender as a detailed **high** and an **authored low** drawn on it (never decimated), bake base colour, normal and roughness from the high, and export a GLB with the maps embedded: add a kind to `scripts/bake_tree_fruit.py` (or `bake_shrub_fruit.py` for shrubs; the shared parts are in `scripts/fruit_bake_lib.py`) and run it with `blender -b --factory-startup --python scripts/bake_tree_fruit.py -- <kind>`. Budgets: a berry 100–150 triangles, a larger fruit or a small cluster a few hundred. Hang it with `fruit: { mesh, perBranch, chance, startFrac, maxCount }` in the preset (spray-cluster shrubs add `outside` so the fruit sits on the sprays' face).

#### With an image model

Generate two source images with your image model, then run them through the pipeline in `scripts/texture/`.

**Bark** — prompt for a *seamless, tileable* bark albedo, then derive PBR:
```bash
node scripts/texture/derive-pbr.mjs assets/bark/bald_cypress_albedo.png   # writes _normal + _roughness
```

**Leaf / needle card** — generate the foliage on a **flat magenta `#FF00FF`** background (for a clean alpha key), then cut it out and derive maps:
```bash
node scripts/texture/chroma-key.mjs        raw.png assets/leaves/bald_cypress_needle_albedo.png
node scripts/texture/dilate-alpha.mjs      assets/leaves/bald_cypress_needle_albedo.png --passes 4
node scripts/texture/derive-pbr.mjs        assets/leaves/bald_cypress_needle_albedo.png
node scripts/texture/derive-translucency.mjs assets/leaves/bald_cypress_needle_albedo.png  # writes _translucency
python scripts/texture/leaf_optics.py      scripts/texture/recipes/leaf_optics.json bald_cypress_needle  # its own colour, the light through it, its gloss
```

Art-direction gotchas learned the hard way:
- **A needle spray must be a single feather/frond branchlet** — one central woody axis with needles emanating ~45° on both sides, fully inside the frame. A *radial burst* from one point reads as a **grass tuft** on the tree, not a conifer.
- Bark must tile with no visible seam (offset-check it); a leaf card should fill the frame with a little margin so alpha-dilation and mip-mapping don't clip it.
- Re-run `derive-pbr`, `derive-translucency` and `leaf_optics` every time the albedo changes: the maps are read from the albedo's own pixels, so maps left over from an earlier albedo won't line up with the leaf.
- **Fill the transparent texels, all of them.** SeedThree's own coverage mips fill them from coarser levels, but an exported `.glb` carries the PNG as it is, and other engines build plain mips from it. `dilate-alpha --passes N` only pads N px, so a thin spray on a big atlas keeps black texels that bleed into those mips (dark/navy cards at distance). Use `--fill` (pull-push), and for a sparse spray on a brown twig add `--fill-rect <leaf rect>` so the far mips stay leaf-green instead of mixing twig/fruit colours into olive-brown.

If you use OpenAI Codex CLI: it can't always save into the workspace, so prompt it to *"generate the image only — do not save/read/list/search files"*, tag the prompt with a unique marker, then harvest the bytes with `scripts/texture/harvest-codex-image.mjs --match <marker> <out.png>`.

### 3. Verify

```bash
npm run dev    # pick your species in the panel; check LOD0→impostor, wind, and GLB export
npm test
```

The bar a new species should pass before it ships:
- **Beside the reference, every time:** the habit from eye height at a few tree-heights' distance, a close look at leaves and bark, and the fruit, each next to a photo of the real species (crown shape and density, how low the crown starts, how the limbs leave the trunk).
- **Even foliage, seen from above too:** look down on the crown and along its silhouette, over a few seeds. The top must be no denser or darker than the sides, and there must be no balls of leaves on short stubs or where twigs gather (see "Keep the foliage even" above).
- **Leaf card:** coverage of the card 0.34–0.42 like the library's, the leaf's effective albedo in the library's range, no background colour along the margin, and the petiole at the bottom centre.
- **Bark:** true to scale (`tileWorldSize` is the metres of bark the tile covers), a tile of about a metre or more (the library's bark tiling runs 0.6-3 m), seamless (`check-tile.mjs` passes) and with no single feature that repeats loudly; look at the trunk from a couple of metres.
- **Impostor:** at its switch distance, beside LOD2: the same colour and density. Foliage finer than a bake texel (narrow leaves, palm leaflets) fails the bake's alpha cut and leaves the impostor its bare branches; `impostorSupersample: 2` bakes it at twice the resolution so the leaves land as coverage. A solid plant (a cactus) sets `impostorMinGain: 1`: the switch's density match may thicken its impostor but never punch holes in its body.
- **LODs:** every rung lighter than the one before; LOD0 in line with the library (a large broadleaf with its fruit lands around 70–100k triangles).
- **Fruit:** at its real size, hanging where the species carries it, and visible from where people stand.

That's the whole loop: **preset in → textures made → registered → it's a first-class species** with LODs, forest instancing, wind, and export, same as the built-ins.

## Layout

```
src/
  core/        generators (weber-penn, dichotomous), meshing, LOD, cards, impostor, wind, terrain, grass,
               the horizon forest (forest-scatter, horizon-terrain, canopy-shell, horizon-forest),
               the island (island, island-scene, island-ground, sea, open-sky, trade-clouds, cay-plants, strand)…
  species/     one preset file per plant; mixes.js = the horizon forest's species mixes
  audio/       ambient soundscape (wind or waves + bird scheduler)
  ui/          control panel
scripts/
  texture/     photo or Codex image → alpha cutout / seamless tile → PBR/translucency maps; recipes/ = the photo recipes
  bake_*_fruit.py, fruit_bake_lib.py   hand-built fruit: high → authored low → baked GLB (Blender)
  bake_joshua_panicles.py, bake_saguaro_*.py   the desert plants' clusters, areoles, flowers and holes (Blender)
  reference/   reference tooling; snapshot-stats.mjs dumps per-species generate() stats (seeds 1–3) for regression diffs
  audio/       Stable Audio generation + seamless-loop tooling
engines/       what the engine pack carries for each engine; shared/ = the impostor as HLSL functions
assets/        committed textures & audio
docs/          spec notes + media
```

## License

[MIT](LICENSE) ©

By SkyeShark (Utah Teapot) and Claudes.

Not originally inspired by [EZ-Tree](https://github.com/dgreenheck/ez-tree) but subsequent post-release features were.
