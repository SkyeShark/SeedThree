# Species Morphology Profiles

Botanically-grounded reference for parameterizing each species (branching/geometry) and
writing Codex `$imagegen` texture prompts (bark, foliage). Cross-checked across USDA
FEIS/Silvics, Virginia Tech Dendrology, NC State Extension, Morton Arboretum, Missouri
Botanical Garden, NPS, Lady Bird Johnson Wildflower Center, and desert-flora references.

Bark/stem sections include ready-to-paste image-prompt phrasing in _italics/quotes_.

---

## PART A — Maryland / North American Trees

### 1. White Oak — *Quercus alba*
- **Form:** 80–100 ft (24–30 m), forest to ~135 ft; trunk 3–4 ft dia; spread ~80 ft (≈ height). Pyramidal young → broad, rounded, irregular, wide-spreading. Alternate leaves; **decurrent** (no leader). Squat, muscular, silvery.
- **Branching:** Trunk divides low into heavy scaffold limbs. **Massive near-horizontal low limbs (~60–90° from vertical)**, thick, gnarled, contorted. High density, crooked secondaries → rugged "old-tree" character.
  Built after winter photographs of open-grown trees: 15–18 m high and as wide; the trunk clear for 3 to 4.5 m, gone at 5 to 7 m into three steep limbs, four to six more given off below them, the lowest nearly level, each
  three to four tenths as thick as the trunk. Every limb parts three times on its way to the crown's outline and strays up to 30° from it with every metre (`params.parting`, `wander`). The leaves stand in tufts at the shoots' ends: about an eighth of the crown is sky.
- **Bark:** Pale ashy-gray to whitish, almost silvery; scaly upper → irregular blocky/platy lower; shallow furrows, flat narrow vertical plates with flaky lifting edges. Prompt: *"pale ashy-gray to whitish oak bark, loose overlapping flaky scales and flat narrow vertical plates, shallow furrows, blocky lifting edges, weathered silvery texture."*
- **Foliage:** Obovate, **5–9 rounded lobes, NO bristle tips**, deep sinuses; 4–9 in. Dull green/blue-green above, pale glaucous below. Fall wine-red/purplish-brown, often marcescent. Dense terminal rosette-like clusters.
- **Signature:** Rounded bristle-less lobes; pale flaky bark; horizontal low limbs; wider-than-tall crown.

### 2. Northern Red Oak — *Quercus rubra*
- **Form:** 60–90 ft (18–27 m); spread 60–75 ft. Round, broadly rounded, symmetrical — cleaner than white oak. Alternate; excurrent young → decurrent with age; straight bole in forest.
- **Branching:** Stout branches at near-right angles (~70–90°), relatively straight (vs white oak gnarl); medium-high density, even rounded canopy; keeps central stem longer.
  Built after winter photographs: the trunk goes up into the crown and out there, at some two fifths of its height, into two or three limbs; four to six more leave it below, the lowest spreading, the next at half a right
  angle, all straighter than a white oak's. The crown (23–27 m, eight to nine tenths as wide) is widest at its middle and closes in a dome.
- **Bark:** Dark gray/gray-brown with signature **smooth shiny pale-gray stripes down ridge centers ("ski tracks")**; wide flat-topped ridges, shallow furrows. Prompt: *"dark gray oak bark with wide flat-topped vertical ridges separated by shallow furrows, smooth shiny pale-gray stripes running down the center of each ridge like ski tracks, continuous vertical striping."*
- **Foliage:** Oblong, **7–11 bristle-tipped lobes**, sinuses 1/3–1/2 to midrib; 5–8 in. Dull dark green above. Fall russet-to-bright-red, reliable. Even medium-coarse dark canopy. The leaves crowd at the **ends of the shoots, held out all round the clustered buds in loose bunches**; the leaf card is a whole photographed bunch of nine, with single leaves between.
- **Signature:** Bristle-tipped lobes; shiny vertical striped bark; round symmetrical crown; saucer-cap acorns. Bunch, leaf (one atlas) and bark: `northern_red_oak_*`; the relief of the bark is `bark_relief.py`'s.

### 3. Red Maple — *Acer rubrum*
- **Form:** 40–70 ft (12–21 m); spread 30–50 ft. Pyramidal/oval → rounded/oval, ascending branches. **OPPOSITE** leaves/branches. Fast, neat, dense.
- **Branching:** Opposite pairs → symmetrical mirrored splits (procedural rule: every split = mirrored pair). Branches ascend ~30–60° then spread; medium-fine density, slender twigs; single leader young, codominant stems common.
  Built after photographs of trees in the open, in winter and in April: a short trunk gives off slender, spreading limbs from a sixth of its height on and goes out at a third into three to five steep leaders; all part early and wide, so that the
  shell of leaves closes into one egg, 14–17 m high and five sixths as wide.
- **Bark:** Young smooth silvery-gray (beech-like); mature darker gray-brown in long narrow vertical scaly plates/ridges, shaggy lifting edges. Prompt: *"maple bark, young smooth silvery-gray, mature dark gray with long narrow vertical scaly plates and ridges, peeling/shaggy lifting plate edges."* Twigs/buds red & glossy.
- **Foliage:** Palmate, **3–5 (usually 3) triangular toothed lobes**, shallow V-sinuses; 2–6 in. Opposite. Dark green above, whitened/glaucous below. Fall brilliant reliable scarlet-to-red.
- **Signature:** Red across all seasons (flowers, samaras, twigs, fall); opposite branching; small 3-lobed toothed leaves.

### 4. Tulip Poplar — *Liriodendron tulipifera*
- **Form:** Open 70–90 ft; **forest 100–150 ft (30–46 m)**, historic to ~200 ft. Alternate; strongly **excurrent → ramrod-straight trunk, ~66% clear bole**.
- **Branching:** Dominant persistent leader; self-prunes lower laterals; upper branches ascend into a modest oval crown in the top third. Brittle wood. **Keep lower ~½–⅔ of trunk bare.**
- **Bark:** Young smooth light gray-green; mature **flat-topped interlacing ridges + pale whitish diamond/net furrows**, gray-brown. Prompt: *"gray-brown tree bark with tight interlacing flat-topped ridges and pale whitish diamond-shaped furrows, moderately deep, net-like criss-cross pattern, white-gray in the furrow crevices."*
- **Foliage:** Unmistakable **4-lobed palmate, near-square outline, notched/truncated flat-top apex** (tulip/cat-face). 3–8 in, long petioles → airy. Tulip flowers ~2–2.5 in, 6 yellow-green petals w/ orange basal band, borne high. Fall clear golden-yellow. Build cards around large individually-readable leaves.
- **Signature:** Straight clear bole + high small crown; 4-lobed flat-top leaf; orange-banded tulip flower; diamond-net bark.

### 5. Loblolly Pine — *Pinus taeda*
- **Form:** 60–100+ ft (18–30 m), to ~150 ft. Loosely pyramidal young → dense oval/rounded crown carried high; straight excurrent leader. "Lollipop-on-a-pole" — bare straight column + rounded tufted crown.
- **Branching:** **Whorled branches** (~1 whorl/yr, tiered); strong self-pruning → long clear trunk, live crown at top. Upper branches upswept, lower droop then shed.
- **Bark:** Young red-brown scaly; mature **thick ridged/furrowed with large flat scaly reddish-brown plates, chocolate-brown beneath flakes**. Prompt: *"thick reddish-brown pine bark with large irregular flat scaly plates separated by deep dark furrows, plates flaking in papery layers, chocolate-brown wood revealed beneath, blocky broken-plate pattern."*
- **Foliage:** Needles **in fascicles of 3, 6–9 in**, dark yellow-green, stiff, twisted. Cones ovoid-cylindrical 3–6 in, each scale a sharp prickle. Dense radial tufts/pom-poms at branch tips. Cards: fan/star clusters of 3-needle bundles.
- **Signature:** Bare trunk + high tufted crown; needles in 3s; prickly cones; reddish scaly-plate bark.

### 6. Eastern Red Cedar — *Juniperus virginiana*
- **Form:** a juniper, the first tree on old fields, along fences and at the edges of woods. **Young a narrow, pointed column of 4–6 m, clothed to the ground**, every branch end a plume that stands up; in its middle years
  a broad cone, single plumes out of its outline, bare and hung with dead twigs within; **very old a ragged dome as wide as it is high**, 10–12 m, on a clear trunk of 40–70 cm. Two trees of five part in two below a
  man's knee.
- **Age:** one dial leads from the column to the dome, and it is one and the same tree on the way (`params.steady`): its limbs keep their places on the trunk; the low ones die from the ground up, further up those that
  stand in another's way; a dead one stays bare for a while and falls; the others grow long, heavy and crooked, sink, and keep their green in cushions at their ends (`params.pruned`, `src/core/self-pruning.js`).
- **Bark:** long, thin, narrow, fibrous strips, **silver-grey outside, red-brown beneath**, loose at their lower ends; the trunk **fluted**, its ribs running out into the roots, the deeper the older it is. A scanned
  bark of the same kind in this species' colours (`bark_from_scan.py`); strips followed in its picture hang from the trunk as geometry (`src/core/bark-plates.js`, `slim`).
- **Foliage:** two kinds. Four-sided twigs of 1–1.5 mm, clothed in overlapping scales and forked again and again into sprays; **prickly needles of 5–9 mm** low down, within and on young plants. Four sprays of the real
  tree, photographed, dress plumes of 40–48 cm at life size (`hanging_shoots.py`, `stuck`): a dull, dark olive green in summer, greyer than any broadleaf's, **bronze in winter** (*Season*).
- **Berries:** on every other tree, for it is either he or she: cones, really, **round, 5–7 mm, waxed, blue from September on**, white-green in June, by the thousand in the pictures of the plumes, near by as meshes as
  well (`scripts/make_berry_strings.py`). *Berries*: none, some, many.
- **Signature:** the dark flame on an old field; blue berries among prickly green; a trunk in shreds. Plumes, needles, berries and bark: `eastern_red_cedar_*`.

### 7. American Sycamore — *Platanus occidentalis*
- **Form:** 75–100 ft (23–30 m), to 140+; **largest-diameter eastern hardwood trunk, 3–8 ft dbh** (record ~13 ft); spread ≈ height. Broad, open, irregular, spreading, decurrent; often forks near base. Colossal, ghostly-pale in winter.
- **Branching:** A few very large crooked gnarled wide-spreading primaries that twist/zigzag; wide angles, ascend then arch to near-horizontal. Open coarse density.
  Built after winter photographs: a trunk 1.6 to 1.9 m thick goes out at a quarter of its height into two or three steep stems over three to six great limbs, a fan; they run in long sweeps and part unevenly, and what they carry is crooked to the twigs. 25–32 m high, nearly as wide. **Zigzag stout orange-brown twigs, NO terminal bud**; ring-like leaf scar. Model high angular irregularity.
- **Bark (signature):** **Camouflage exfoliating patchwork** — thin outer bark flakes in irregular jigsaw patches of olive-green/khaki-tan/gray-green/warm-brown over **smooth chalky creamy-white inner bark**. Vertical gradient: dark furrowed scaly reddish-gray base → mottled camo middle → smooth creamy-white upper limbs (ghostly white from afar). Prompt: *"exfoliating camouflage bark of American sycamore: smooth chalky creamy-white and pale gray inner bark exposed in irregular jigsaw patches, surrounded by peeling flakes of olive-green, khaki tan, and warm reddish-brown outer bark; mottled patchwork mosaic; upper trunk and limbs almost pure white, lower trunk darker, thick, deeply furrowed and scaly reddish-gray."*
- **Foliage:** Large maple-like **palmate 3–5 lobed**, as wide as long, coarsely toothed, 4–10 in wide (among largest simple eastern leaves). Fall dull yellow-brown. Cards: large individual palmate silhouettes in loose sparse clumps showing pale branches.
- **Signature:** White camo exfoliating bark; massiveness; crooked gnarled limbs; single ~1 in hanging "buttonball" per stalk; zigzag twigs.

### 8. Flowering Dogwood — *Cornus florida*
- **Form:** Understory **15–30 ft (4.6–9 m)**; crown low-branching, broadly rounded, distinctly **FLAT-TOPPED**, often wider than tall; short trunk, often multi-stem. Opposite; decurrent. Wide flat-topped tiered silhouette.
- **Branching:** From a short trunk, branches grow **strongly horizontally in stacked tiers/layers** (stratified, shelf-like). Opposite buds → paired branching; fine terminal twigs turn up at ends. Flowers/foliage on upper surfaces of tiers → floating flat shelves. Twigs slender green-purple glaucous; clove/turban gray flower buds.
  Built as crosses of four limbs at each node of two leaders, about a metre apart: a limb sets off rising (some 50° from
  its leader) and soon runs out level; boughs settle level whichever way they set out, the leafy shoots along them
  (20–35 cm) turn up some 30° and carry the leaves in one layer, their faces to the sky (`foliage.level`).
- **Bark:** Classic **"alligator hide"** — smooth gray young → mature gray-brown in a tight mosaic of small, rounded square blocks **1–1.5 cm** across between dark cracks; reddish where a block has fallen.
- **Foliage:** **Opposite oval**, drawn out to a point, entire, 8–14 cm with a short stalk, **arcuate venation** (5–7 vein pairs leaving a pale midrib and curving along the margin); the pairs crowd toward the shoot ends and hang a little. Fall brilliant red to reddish-purple. Spring, before the leaves are out: **4 white (or pink) petal-like bracts, 4–5 cm, notched at the tip**, a bloom of 7–10 cm about a small green button, one on every shoot end, facing up in sheets along the tiers. Each bloom is a cross of four bract cards; flat pictures of whole clusters close the tier below them.
- **Signature:** Horizontal tiered flat-top; 4-bract flowers; alligator bark; clusters of 3–5 scarlet drupes at tips; small stature. Leaf, blooms, young leaves (one atlas) and bark cut from photographs: `flowering_dogwood_*`.

### 25. American Beech — *Fagus grandifolia*
- **Form:** 15–25 m (to 35 in rich woods). Open-grown a **broad, very dense, rounded crown**, often wider than tall, on
  a short bole that divides at two or three metres into a few ascending stems; in the closed wood a long clear bole
  under a smaller crown. Alternate; decurrent in the open.
- **Branching:** the **low limbs run out almost level**, the upper ones climb; boughs and the fine, zigzag twigs settle
  level too, so the foliage lies in **flat shelves, one over the other**, seen from beside, and closes into one dome.
- **Bark:** thin and **smooth at any age**, silver-grey, with fine upright flecks, faint cross lines, pale lichen and
  dark branch scars; very low relief (`derive-pbr.mjs --strength 0.55`).
- **Foliage:** elliptic, 6–13 cm, about half as wide, drawn out to a point; **9–14 pairs of straight, parallel side
  veins, each ending in one coarse tooth**; alternate in **two flat ranks**; thin, dark green, bronze to tan in autumn
  and held on the lower limbs into winter. The leaf card is a whole photographed shoot of six leaves.
- **Signature:** smooth silver bark; level shelves of foliage; toothed leaves with ruled veins. Leaf shoot and bark:
  `american_beech_*`.

### 26. Pawpaw — *Asimina triloba*
- **Form:** understorey tree of rich, moist woods and river banks, 4–9 m, its trunk 8–15 cm through; it sprouts from the
  root, so **many slender, straight stems** stand together in one patch. One leader to the top; crown **narrow to
  pyramidal**, widest low down, drawn out above; dense and down to the ground where it stands free.
- **Branching:** thin limbs, alternate, rising 20° low down and 50° near the top; boughs and shoots leave them in **two
  flat ranks** and settle level.
- **Bark:** thin, **smooth, grey-brown** with paler blotches, warts and short dark cross dashes; very low relief
  (`derive-pbr.mjs --strength 0.6`).
- **Foliage:** among the largest simple leaves of the eastern woods: **15–30 cm long, 8–13 cm wide, widest beyond the
  middle**, entire, short-pointed, narrowed to a short stalk; alternate, left and right of the shoot, **hanging
  obliquely, faces up, each lying over the next like shingles**. Clear yellow in autumn.
- **Fruit:** late summer: bunches of two to five oblong, blunt, pale green berries of 7–14 cm at the end of a thin
  hanging twig (the *Fruit* control, off by default).
- **Signature:** rows of huge hanging leaves on level sprays, a tropical look in a temperate wood. Leaf and bark:
  `pawpaw_*`; fruit: `scripts/bake_tree_fruit.py pawpaw`.

### 27. Eastern Redbud — *Cercis canadensis*
- **Form:** 5–9 m; wood edges, stream banks, understorey. The trunk divides a metre or less above the ground into **a few
  leaning stems**; open-grown the crown is **broad, rounded or flat-topped, often wider than high** (1.2–1.5 times).
  Alternate; decurrent.
- **Branching:** limbs fan out from the stems, the low ones nearly level, the upper ones climbing; boughs and twigs settle
  toward the level, so the foliage lies in loose shelves; twigs slender, dark, **zigzag from leaf to leaf**.
  Built with side shoots of every length between a spur of a few centimetres and a full limb: about half the limbs reach
  the crown's edge, the rest fill it, and on limbs and stems there are always some spurs, the old wood that flowers.
- **Bark:** dark grey-brown, **scaly**: narrow plates 1 cm by 3–5 cm lifting at their lower ends, **warm reddish-brown
  where they peel**; lichen common. Twigs dark, dotted with pale lenticels.
- **Foliage:** **heart-shaped**, 7–13 cm, as wide as long or wider, entire, drawn into a short point, seven veins fanning
  from the head of a **stalk half as long as the blade**; thin, dull, a little **bluish** green, paler beneath; alternate
  in two ranks, hanging. Yellow in autumn.
- **Flowers:** March to early May, **before the leaves: rosy to lilac pink, 1–1.3 cm, four to eight on red stalks, in
  clusters straight on the old wood**, along twigs, limbs and even the trunk (the *Flowers* control).
- **Fruit:** flat, papery pods, 5–9 cm by 1.3 cm, **in bunches from the older wood**: green in May, flushed pinkish tan
  through the summer, brown and still hanging in winter.
- **Signature:** pink clusters on bare dark wood; hanging heart-shaped leaves; bunches of flat pods; leaning stems under a
  wide crown. Leaf, three flower clusters (one atlas) and bark: `eastern_redbud_*`; pods: `scripts/bake_tree_fruit.py
  eastern_redbud`.

### 28. Silver Maple — *Acer saccharinum*
- **Form:** 18–28 m, fast and large; river banks, wet meadows, streets. A **short trunk that divides low** into a few steep leaders
  under a **wide, loose, rounded crown**, about 0.8 as wide as high. Opposite; decurrent.
- **Branching:** limbs spread from the leaders, the low ones near level; boughs **hang over and turn up again at their ends**.
- **Bark:** young smooth, silver-grey; old grey, in **long narrow plates that run up the trunk, many loose at one or both ends**.
- **Foliage:** 8–16 cm, **five long, narrow, toothed lobes cut deep** (the middle one narrowing toward its foot), on stalks as long as the
  blade; bright green above, **silvery white beneath**: the whole crown flashes in the wind. Pale yellow in autumn.
- **Fruit:** the largest winged seeds of the native maples, in pairs, ripe already in May (not modelled).
- **Signature:** low fork, hanging twigs with upturned ends, shaggy plates, two-coloured leaves. Leaf and bark: `silver_maple_*`.

---

## PART B — Desert / Arid Plants

### 9. Saguaro — *Carnegiea gigantea*
- **Form:** Giant single-stem columnar tree cactus. 30–40 ft (9–12 m), range 10–52 ft. Stem to ~30 in dia. Extremely slow (35 yr to first flower; 150–175+ yr life). **Age legible in form:** young = single spear, old = many-armed candelabra. Make age↔height a tunable, precip-dependent curve.
- **Growth:** One massive vertical **ribbed column** (unbranched most of life). **Arms** appear only in maturity (~50–70 yr wet / 75–100 yr dry; some never), starting when trunk ~10 ft; count 0 to 25+, exceptional 50+, record 78. **Arm geometry:** buds laterally → grows out & down (droops) → re-orients **vertically upward parallel to trunk** = "U"/candelabra ("more a Y than a T"). **12–30 vertical woody ribs** with accordion pleats. Params: 1 trunk; arm probability ∝ age/height; arm = short out-down then long up segment; rib count drives cross-section.
- **Surface/spines:** Smooth waxy **blue-green/gray-green** skin, deep vertical accordion fluting up trunk & arms; corky gray-brown at old base. **Areoles every ~1 in along rib crests** → crisp evenly-spaced vertical dotted rows, each ~30 gray-brown spines (to 2 in). Prompt: *"waxy blue-green ribbed saguaro skin, deep vertical accordion pleats, evenly spaced rows of gray-brown radiating spine clusters along rib crests, matte desert sheen, gray corky bark at base."*
- **Foliage:** **No leaves.** White waxy night flowers 3.4–4.9 in in an apical ring at trunk/arm tips (Apr–Jun); ruby fruit 2.5–3.5 in. Only sprites: apical flower ring, apical fruit cluster.
- **Signature:** Tall ribbed blue-green column; candelabra of upswept U-arms; evenly spaced spine rows on accordion ribs; apical flowers/fruit.

### 10. Joshua Tree — *Yucca brevifolia*
- **Form:** Arborescent yucca, **irregular shaggy angular candelabra** — stout trunk repeatedly forking into crooked arms each tipped by a spiky **rosette ball of dagger leaves** (Seussian). 20–40 ft (to 70). Slow (~5.9 cm/yr); to ~300–1000 yr. No annual rings.
- **Growth:** **Dichotomous/pseudo-dichotomous forking:** unbranched shaft + terminal rosette until a **trigger** (flowering-induced terminal-bud death, or weevil damage) → splits into **2 (sometimes more) diverging crooked branches**, each re-capped by a rosette. First fork 3–9 ft; branches 7–20 ft, re-fork every ~2–3 ft → erratic zig-zag candelabra. Params: recursive ~2 children/fork, **stochastic trigger** (not regular), wide irregular angles (30–60°+), internode 0.6–0.9 m, rosette per terminal. Heavily randomize angles.
- **Surface/bark:** Tips cloaked in dense **spiral of stiff leaves** + **skirt of downward dead brown-gray leaves** below live rosette. Older trunk: rough **packed dead leaf-base bark, reddish-brown/gray, deeply checked/corky** (plates 3–6 in), spiral leaf-scars. Prompt: *"rugged Joshua tree bark, reddish-brown to gray, made of packed dead leaf bases, deeply checked corky texture, shaggy skirt of dead brown leaves below spiky green rosette, spiral leaf-scar pattern."*
- **Foliage:** Dense terminal **rosettes** of stiff **bayonet/dagger leaves** in a spherical spiky pom-pom. Leaves 15–35 cm × 0.7–1.5 cm, sharp terminal spine; dark blue-green/gray-green with **white finely serrated margins**. Creamy erect flower panicles 20–55 cm. Card: hemispherical/spherical burst of ~50–100 stiff blue-green blades w/ pale serrated edges; one rosette per tip.
- **Signature:** Shaggy angular unpredictable forking; spiky leaf-ball rosettes at every tip; dead-leaf skirts; checked leaf-base bark. Erratic asymmetry is the identity.

### 11. Cholla — *Cylindropuntia bigelovii* (teddy bear; + genus)
- **Form:** Short dense shrubby cactus from a **chain of stubby cylindrical segments**. Teddy bear: dark **trunk** + rounded crown of pale densely-spined joints that **glow gold/silver backlit**. 1–5 ft. Branches short, near-horizontal, crowded at top → rounded mushroom/lollipop crown; old plants ringed by dropped segments. Genus: cylindrical jointed stems (vs Opuntia's flat pads) + papery spine sheaths.
- **Growth:** **Chain of cylindrical joints** budding end-to-end and off sides. Each joint ~4–18 cm × ~1–2+ cm (teddy bear shorter/stouter); **tuberculate** (bumpy knob areoles). **Detachable joints** (jumping cholla) barb into fur, root where they fall → clonal colonies. Trunk darkens to brown/black vs pale crown. Params: chained capsules ~5–15 cm × 2–4 cm budding at small irregular angles, crowded near top; short dark trunk; scatter detached segments on ground.
- **Surface/spines (money shot):** Each areole ~6–8 spines (4–12), 1–1.8 cm, so dense they **hide the stem** — continuous fuzzy pelt. Spines **silvery-white/golden in papery translucent detachable sheaths → backlit golden/silver halo**; darken brown/black with age. Prompt: *"teddy bear cholla stem segment, cylindrical joint densely wrapped in silvery-golden translucent barbed spines, papery spine sheaths glowing backlit halo, fuzzy plush appearance, bumpy tuberculate green stem beneath, dark blackened woody trunk at base."*
- **Foliage:** Leaves reduced/absent; green cylinder photosynthesizes. Modest yellow-green blooms (~1.4 in) at joint tips. Card: the spine-wrapped segment IS the sprite (fuzzy backlit gold cylinder); instance segments, not leaf cards.
- **Signature:** Glowing fuzzy plush golden spine halo (backlighting essential); jointed tuberculate sausage-link chain; dark trunk vs pale crown; ring of detached joints.

### 12. Soaptree Yucca — *Yucca elata* (+ general yucca rosette)
*(Counted on photographs for the preset: some five hundred leaves to a head, 1 cm wide; most trunks dressed to the ground; spires 1.5 to 2.5 m with a hundred to two hundred and fifty flowers.)*
- **Form:** Arborescent yucca: slender woody trunk (single or forking into a few candelabra arms), each capped by a **dense spherical/hemispherical rosette of stiff radiating sword-leaves**; tall bare flower stalk in summer. 9–15 ft (to 30). Very slow (~1 in/yr). Young = trunkless basal rosette like coarse bunchgrass.
- **Growth:** Brown cylindrical small-dia "pole" trunk, single or clumped 0.5–2.5 m. **Forks with age up to ~7 branches**, each with its own rosette head. **Rosette:** leaves in a tight phyllotactic spiral whorl at apex, radiating into a near-spherical ball — outer/lower blades droop, central up-and-out. ~50–100+ blades/head (modeling estimate). A 1–2 m flower stalk per rosette center. Params: 1–7 rosette-tipped arms, branch prob ∝ height, divergence ~15–40° off vertical. Shared yucca body plan.
- **Surface/bark:** Shaggy **"petticoat" of dead downward-curved brown-gray leaves** cladding trunk (persist 3–5 yr); below, gray fibrous checked/furrowed bark. Prompt: *"dried, downward-hanging gray-brown grass-skirt of dead yucca leaves over a slender gray fibrous trunk."*
- **Foliage:** Blades narrow stiff **linear-sword/needle, 25–95 cm × 0.2–1.3 cm**, sharp tip; gray-green/blue-green glaucous; **white edges shredding into curly white threads (filiferous)** — diagnostic. Tall creamy panicle above rosette. Card: radial fans of stiff blades (blue-green center, white fibrous edges, needle tip); separate tall bell-flower panicle sprite.
- **Signature:** Spiky spherical rosette(s); shaggy petticoat trunk; tall white flower spike; candelabra (up to ~7 heads); curling white marginal fibers.

### 13. Ocotillo — *Fouquieria splendens*
- **Form:** Spreading **fountain/inverted-cone of many long straight whip-like thorny canes** from a short basal crown (not a cactus). 10–20 ft (3–6 m), ≈ as wide as tall. "Gray thorny fishing-rods, red-tipped in spring."
- **Growth:** Branches profusely at base then very sparingly — canes essentially **unbranched whips** (occasional tip fork). Cane count 6–100 (mode ~40–75), length 2–6 m, base Ø ~5–6 cm tapering to whip-thin. Splay in a funnel: center near-vertical, outer ~30–60° out, gentle outward curve (tips curve up). Params: sample cane base directions on a shallow cone; each cane a slightly curved tapering near-unbranched spline.
- **Surface/spines:** Canes gray/gray-green, **waxy resinous over longitudinal ridges/grooves**; living greenish/pliable, dormant gray-brown "dead sticks." **Stout sharp straight thorns to ~1.5 in along ridges** (hardened persistent petioles). Prompt: *"gray-green waxy ridged wand densely studded with stiff sharp gray thorns in spiral rows."*
- **Foliage:** Small oval/spoon bright-green leaves ~2–4 cm in spine axils; **drought-deciduous, cycles 4–5×/yr** (toggleable density driven by "rain"). **Terminal crimson/flame red-orange tubular flower panicles at cane tips** (Mar–Jun). Cards: (a) small green ovals along canes, (b) flame flower cluster at each apex.
- **Signature:** Fountain of straight thorny wands from a tiny crown; flame flower tips; dual state (lush green vs gray dead-sticks); thick-base/thin-tip taper.

### 29. Organ Pipe Cactus — *Stenocereus thurberi*
- **Form:** 2.5–5 m (to 7), hot rocky slopes of the Sonoran Desert. **No trunk: 5–30 slender columns from one root crown**, 12–18 cm thick, creeping
  out at the ground and turning upright within a metre; the oldest and tallest in the middle; hardly a branch.
- **Body:** 12–19 **low, round ribs**; olive to mid green; **waists** where a cold winter stopped a column's growth.
- **Spines:** 7–11 radial, 1–3 central, 1–3 cm, dark, greying; on **near-black cushions** 2–2.5 cm apart, so each rib carries a row of dark dots.
- **Flowers:** pinkish white, 6–8 cm, near the tips, open at night, May to July (not modelled). Fruit red, the size of a tennis ball.
- **Signature:** many equal green pipes side by side. Built from the saguaro's body (`cactus-body.js`), `params.crownFill`.

### 30. Mojave Yucca — *Yucca schidigera*
- **Form:** 1–3 m (to 5), stony slopes of the Mojave and Sonoran deserts. **One to six stout stems from one crown**, seldom divided, of very different ages:
  trunkless heads beside tall ones. Each in a coarse grey-brown skirt of dead leaves to the ground.
- **Leaves:** some hundred to a head, **broad stiff gutters**, 45–100 cm × 2.5–4 cm, yellow-green; margin a pale fibrous line with a red-brown one beside it,
  splitting into **thick white threads** that wind up (10–20 cm). Dry brown point.
- **Flowers:** March to May; a dense egg, 40–60 cm, **sitting in the leaves** on a dark, short stalk; bells 4–6 cm, cream, flushed maroon outside; buds maroon.
- **Fruit:** fat green pods, 6–11 cm, often waisted, hanging. **Signature:** Joshua-tree neighbour with leaves three times as broad and as long, and curls.

### 31. Century Plant — *Agave americana*
- **Form:** rosette 1–2 m tall, 2–3.5 m wide, stemless, with **offsets of all sizes round it**; 20–40 leaves.
- **Leaves:** 1–1.8 m × 15–25 cm, thick (5–8 cm at the foot), guttered, narrow above the foot, widest in the middle, blue-grey under a waxy bloom, with the **pale prints of their neighbours'
  teeth**; hooked brown teeth 5–10 mm, 2–6 cm apart; a dark spine of 3–5 cm. Inner ones upright and rolled, outer ones arching, **some folded over at the middle**. Garden form 'Marginata': yellow edges.
- **Mast:** once, after 10–30 years: 5–9 m, as thick as an arm to a leg, triangular bracts, 15–35 level branches in its upper half, turned up and forked at the end, **flat plates of upright yellow flowers** 7–9 cm
  long, opening from below. Then green pods, black husks; the plant dies, the dry mast stands for years.

### 32. Great Basin Bristlecone Pine — *Pinus longaeva*
- **Form:** 5–12 m, dry limestone ridges at 2,900–3,500 m. **Young: a dense cone** to the ground. **Ancient (1,000–4,800 years): mostly dead**: a trunk 1–2 m thick and barely five times as tall as thick,
  leaning, fluted, its grain in a spiral; exposed, spreading roots.
- **Wood:** where the bark has died, bare, dense, polished by ice and sand: **silver to cream on the ridges, gold to orange-brown in the lee**, long cracks along the grain. Dead limbs and the dead top stand for
  centuries as crooked, pointed snags.
- **Living bark:** often a single strip 10–30 cm wide on the lee side, following the spiral; grey-brown, thick, small rough plates. Only limbs on that strip live.
- **Foliage:** needles in fives, 2.5–4 cm, kept for decades: whole shoots clothed like **foxtails** or bottle brushes, 6–7 cm thick, 15–30 cm long, dark green, a paler olive in the sun.
- **Cones:** 6–10 cm, purple-brown when young, a bristle on every scale (not modelled).
- **Signature:** a twisted ruin of golden wood with one green branch.

### 33. Northern Spicebush — *Lindera benzoin*
- **Form:** the common tall shrub of moist woods and stream banks, 1.7–3 m; free-standing **1.6 times as wide as high**: a
  loose, low dome on a fan of slender stems out of one foot 25–35 cm across, **bare inside and below**, its underside almost
  flat at a metre from the ground. In the shade lower, thinner and lopsided. Alternate.
- **Branching:** five to eight old stems, 4–6 cm thick at the ground, with thin upright whips between them; they fork every
  30–50 cm, nearly straight from fork to fork, and lean further out as they climb, **the outer limbs until they run level
  and nod**.
  Built with ten stems, thick and thin (`stemVary`), and a dozen straight whips between them (`whips`); the stems part by 29°
  to either side against a slight pull upward; the leafy shoots stand on the last two joints of every limb, all thicker wood
  is bare. For a shrub in the shade: 4 stems, segments of 0.38 m, 6 sprays a twig.
- **Bark:** thin and **smooth at any age**, brown-grey, set evenly with **pale raised pores** a little over a millimetre
  wide; very low relief (`derive-pbr.mjs --strength 0.6`).
- **Foliage:** oval, widest at or beyond the middle, entire, short-pointed, 7–12 cm; six to nine on a shoot of 20–29 cm,
  left and right of it, the smallest at its foot; **every blade turned to the sky, in thin, level layers with air between
  them**. Fresh light green in June, clear yellow in October. The leaf cards are three whole photographed shoots and two
  single leaves, at life size.
- **Flowers:** March and April, **before the leaves: small yellow clusters in pairs at every bud of the bare twigs** (the
  *Flowers* control: last year's twigs in place of the leafy shoots, grown from two photographed clusters by
  `compose_shoots.py`).
- **Fruit:** on female shrubs, about every second one: **glossy ovals of 8–10 mm, one to five together along last year's
  twig, under the leaves**; green in June, red in September (the *Berries* control).
- **Signature:** a wide, see-through fan of dark stems under level layers of light green; a yellow haze in early spring; red
  berries. Leaves and flowers (one atlas, `spicebush_atlas.json`) and bark: `spicebush_*`; berries:
  `scripts/bake_shrub_fruit.py spicebush`.

### 34. Sassafras — *Sassafras albidum*
- **Form:** 9–18 m, slender (40–50 times as high as its trunk is thick); wood edges, old fields and clearings, **often
  several stems from one root**. A crooked but upright trunk, first limb at a seventh to a quarter of the height; crown a
  column or a broad, uneven dome, half to three quarters as wide as the tree is high, never pointed. Alternate.
- **Branching:** **few, stout, wavy limbs in loose tiers**, a third to three quarters as thick as the trunk where they
  leave it, rising 30–55° at first and then running out nearly level, their inner third bare; at their ends a fan of
  short twigs, all turned up. So each limb carries **one flat, cloudy layer of leaves, and light shows between the
  layers**.
  Built with 34 limbs (28 cm of trunk at 12 m), boughs left and right of each and twigs of 25 cm that turn up; with
  more than one trunk (the *Trunks* control) a group stands about the tallest.
- **Bark:** thick; **flat-topped ridges 2–3 cm wide, broken across into blocks**, between deep, dark furrows; grey-brown
  to reddish brown, raw orange where a piece has just fallen. Twigs smooth and olive green.
- **Foliage:** **three shapes on one shoot: an oval, a mitten with one thumb, one with three lobes**, 11–16 cm long with
  the stalk, entire, thin, dull, pale beneath; most are ovals on a grown tree. So close toward the shoot's end that they
  stand like a whorl, and **droop on all sides of it like an umbrella**. Orange, red and yellow in autumn. The leaf card is
  a whole shoot of eight to eleven leaves at life size (`compose_shoots.py`), bent like a roof close by.
- **Fruit:** small, dark blue, on red, club-shaped stalks in September, on female trees (not modelled).
- **Signature:** mittens; flat clouds of drooping leaves on crooked limbs; deeply furrowed brown bark. Leaves (one
  atlas), shoots and bark: `sassafras_*`.

### 35. Bigleaf Hydrangea — *Hydrangea macrophylla*
- **Form:** 1–2 m, as wide or wider: a round bush of many stout canes from one foot, hardly branched, leafy from the knee up.
- **Foliage:** opposite pairs, each across the one below; broad ovals of 10–20 cm, coarsely toothed, a short point, thick and slightly glossy, held level.
- **Flowers:** June to September, **on the end of nearly every cane a ball or flat dome 12–20 cm wide** of about a hundred sterile florets, each four broad overlapping sepals, 3–4 cm across, round a bead. Green in bud, then
  blue on acid soil, pink on chalk, violet between, or white; papery brown and still in place all winter.
- **Signature:** big toothed leaves and balls of blue.

### 36. Common Rhododendron — *Rhododendron ponticum*
- **Form:** 2–5 m, a broad evergreen dome down to the ground, often wider than high; few thick, crooked stems within.
- **Foliage:** **whorls of eight to twelve at the shoots' ends**, long ovals of 8–18 cm, leathery, dark and glossy above, entire, their margins turned under.
- **Flowers:** May and June, **trusses of ten to twenty wide funnels**, 4–6 cm across, five lobes, freckled in the throat, long curved stamens; violet-pink, in gardens also pink, red, white. Fat pointed buds from autumn; brown
  capsules on their stalks afterwards.
- **Signature:** dark whorls, each with its truss.

### 37. Common Lilac — *Syringa vulgaris*
- **Form:** 3–5 m, several upright, slowly twisting stems and suckers from one root; leafy above, bare below.
- **Foliage:** opposite, **heart-shaped**, 5–10 cm, entire, drawn to a point, on stalks of 2–3 cm, hanging a little.
- **Flowers:** May, **two panicles side by side from the twin buds of a shoot**, 12–20 cm long, a hundred and more small tubes with four flat lobes, opening from the foot upward, the buds darker and pinker than the flowers;
  lilac, pink-violet, purple, white. Brown capsules, split in two, stand into the next year.
- **Bark:** grey-brown, shredding in long strips on old stems.
- **Signature:** heart leaves under paired panicles.

### 38. Shrub Rose — *Rosa × hybrida* (and the wild *Rosa canina*)
- **Form:** 1–2.5 m, green canes from one foot that rise and arch over, side shoots all along them.
- **Foliage:** alternate, **five or seven toothed leaflets** on one stalk, the leaf 8–12 cm.
- **Flowers:** by ones, twos and threes at the ends of the side shoots, 5–9 cm: wild ones **five broad notched petals round a ring of golden stamens**, bred ones with 20–100 petals, the inner smaller and steeper; every colour but blue.
- **Fruit:** hips, 1.5–2.5 cm, green, then scarlet, a dry crown at the end; few on double roses.
- **Signature:** arching canes with a flower at every side shoot.

### 39. Common Box — *Buxus sempervirens*
- **Form:** clipped: ball, cone, hedge. Left alone 1–5 m, a dense irregular bush on several thin, hard stems.
- **Foliage:** opposite, close on the twigs, **small thick ovals of 1–2.5 cm**, dark and glossy above, paler beneath; fresh yellow-green at the tips in May. On a clipped plant **a skin a hand thick, bare within**.
- **Bark:** pale grey-brown, corky, cracked into small squares.
- **Signature:** the finest-leaved evergreen that keeps a form.

### 40. Chinese Hibiscus — *Hibiscus rosa-sinensis*
- **Form:** 1.5–3 m (tropics, or a pot under glass), dense and round, many upright stems.
- **Foliage:** alternate, egg-shaped, 7–10 cm, coarsely toothed in the outer half, dark and very glossy.
- **Flowers:** all year, **one by one in the axils near the shoots' ends, 10–15 cm wide**: five broad, waved, overlapping petals with a dark heart, and a **column of stamens as long as the petals**, golden anthers toward its end; red, pink, white,
  yellow. Each lasts a day.
- **Signature:** a flower as wide as a hand with a long column.

### 41. Oleander — *Nerium oleander*
- **Form:** 2–4 m, a broad sheaf of many straight, upright, little-branched stems.
- **Foliage:** **whorls of three**, narrow lances of 10–16 cm, leathery, dull dark green, a pale midrib, close straight side veins; evergreen.
- **Flowers:** June to September, loose clusters at the shoots' ends, a few open at a time: **five petals turned like a propeller** on a narrow funnel, 4–5 cm; pink, white, red, apricot. Rolled, pointed buds, darker.
- **Fruit:** ribbed pods as long as a hand, in pairs, few.
- **Signature:** whorled lances, pink propellers, any dry roadside of the south.

### 42. True Lavender — *Lavandula angustifolia*
- **Form:** a knee-high round cushion, 40–60 cm of leaves on short woody stems, the flower stalks 20–30 cm above it.
- **Foliage:** opposite with tufts in the axils, **narrow, 3–5 cm by 3–4 mm, margins rolled under, grey-felted**.
- **Flowers:** July, **hundreds of spikes, each alone on a long bare square stalk**: six to ten whorls of felted violet-grey cups, the lowest often set apart, small two-lipped violet flowers out of them. The dry grey cups stay on.
- **Signature:** grey cushion, violet haze.

### 43. Black Walnut — *Juglans nigra*
- **Form:** 18–28 m; wood edges, old meadows, river flats. One straight, upright trunk, clear to about a quarter of the
  height, that can be followed nearly to the top, or, on open ground, one that parts at a fifth of its height into a few
  long limbs of nearly equal strength (the *Build* control; the preset has one leader). Crown **broad, round-topped and
  broken: separate clouds of foliage at the limbs' ends with bays of sky between them**, 0.7–0.8 times as wide as the tree
  is high (old trees in the open wider than high); in full leaf a fifth of the sky shows through it. Alternate.
- **Branching:** **few, thick, crooked limbs, bare for their inner two fifths**, in short straight pieces with knees between
  them; the low ones leave the trunk 50–80° from the upright, run out nearly level, then rise, and their outer ends hang;
  the upper ones climb steeply and bow outward. Twigs few and stout. From below one looks into **an open hall of dark limbs
  with the leaves as a shell outside**.
  Built with one leader and 20 limbs (60 cm of trunk at 21 m), a bough every 39 cm from two fifths of a limb outward, a twig
  of 70 cm every 34 cm along a bough; the other build has eight limbs of 13 m on a trunk of 8 m, and is as wide as it is high.
- **Bark:** dark grey-brown; ridges about 3 cm wide that **part and join again round long, narrow, diamond-shaped furrows**,
  cracked across into short blocks; the limbs furrowed far out, the twigs smooth and grey with large, shield-shaped leaf
  scars.
- **Foliage:** **feathered leaves of 25–50 cm, fifteen to nineteen narrow, finely toothed, long-pointed leaflets, the end
  one small or missing**; gathered round the ends of the shoots, each arching over and hanging, its leaflets falling to both
  sides, so that every cloud has a rounded top and a fringe below. Fresh yellowish green in June, clear yellow in early
  October, among the first to fall. The leaf card is a shoot end of 70–80 cm with four or five whole leaves at life size
  (`compose_shoots.py`), folded like a roof close by.
- **Fruit:** round nuts in thick green husks **at the shoots' ends, almost without stalks, one to three together**: in June
  2.5–3 cm, pale, rough with fine warts, drawn out into a beak that carries the dried flower; in September 5–6 cm,
  yellowish green with brown blotches (the *Nuts* control, June's by default).
- **Signature:** clouds of hanging feathers on bare, crooked limbs; a tall, straight, dark trunk; green balls at the
  shoots' ends. Shoots, leaves (one atlas) and bark: `black_walnut_*`; nuts: `scripts/bake_tree_fruit.py black_walnut`.

### 44. Wild Hydrangea — *Hydrangea arborescens*
- **Form:** 1–1.8 m, shaded banks, ravines, rocky woods: a loose sheaf of slender, hardly branched canes, tan, the bark peeling in thin sheets.
- **Foliage:** opposite pairs on long stalks, **broad hearts of 8–18 cm**, thin, toothed, a long point, held level one above the other.
- **Flowers:** June, **flat to domed heads 5–14 cm wide of a hundred and more tiny cream-white flowers**, in several lumps, now and then one to six showy white florets at the rim; green in bud, brown and still there in winter.
- **Signature:** level heart leaves with a cream plate over each sheaf.

### 45. Multiflora Rose — *Rosa multiflora*
- **Form:** 2–3.5 m, wood edges, old fields: a **fountain of long arching canes that touch the ground again**, dense enough to hide a deer, red-green stems with curved prickles (not modelled).
- **Foliage:** five to nine toothed leaflets, 2–4 cm each, a fringed stipule at the foot of the stalk.
- **Flowers:** early June, **pyramids of a dozen to fifty small white flowers**, 2–2.5 cm, five notched petals, golden stamens; sometimes pink.
- **Fruit:** round red hips of 6–8 mm, many together, through the winter.
- **Signature:** a white-flecked green fountain at the edge of a wood.

### 46. Wineberry — *Rubus phoenicolasius*
- **Form:** 1–2 m, arching canes up to 3 m long that root at their tips; along every path of the eastern woods. **Canes, stalks and buds furred with red hairs.**
- **Foliage:** **three leaflets**, the end one broad and round or heart-shaped, 7–11 cm, the two others half as large; wrinkled, fresh green, silver-white felt beneath.
- **Flowers:** late May and June, small, white, half hidden in long red hairy sepals.
- **Fruit:** early July, **shining red berries of 1–1.3 cm, each on an open five-pointed star** of hairy sepals, eight or so to a cluster, ripening one after the other.
- **Signature:** red fur, and berries on stars.

### 47. Christmas Fern — *Polystichum acrostichoides*
- **Form:** evergreen, rocky wooded slopes: a **fountain of 15–40 fronds, 30–75 cm long, 8–12 cm wide, out of one scaly crown**; upright within, arching, the oldest flat on the ground after winter. Old plants have several crowns.
- **Fronds:** once feathered, twenty to thirty-five pairs of leathery, bristle-toothed pinnae, 3–5 cm, **each a small stocking with an ear at its foot, pointing up the frond**; dark, glossy, the stalk pale and scaly.
- **Fertile fronds:** taller, the **upper third suddenly narrowed**, brown with spores beneath.
- **Spring:** silver-scaled fiddleheads among last year's fronds (the dial *Fiddleheads*).
- **Signature:** a dark green shuttlecock among dead leaves.

### 48. Mayapple — *Podophyllum peltatum*
- **Form:** colonies of a metre to many metres from one creeping root; **smooth pale green stalks of 30–45 cm**, each with one umbrella, or parted near its top into two.
- **Leaves:** **umbrellas 20–38 cm wide, the stalk at their middle, five to nine deep lobes**, each notched at its end and bent down; fresh green, matt. They come up folded in April and are gone by late August.
- **Flower:** May, one to a fork, **nodding under the leaves**: six to nine waxy white petals, 5–7 cm, a ring of yellow stamens.
- **Fruit:** a green, in August yellow, egg of 4–5 cm.
- **Signature:** a low roof of umbrellas over the leaf litter.

### 49. Mountain Laurel — *Kalmia latifolia*
- **Form:** 2–4 m, dry stony slopes under oaks: **a few crooked, twisting stems, bare below**, a broad rounded crown on top; in the open dense to the ground.
- **Foliage:** evergreen, alternate but crowded at the shoots' ends as if in whorls; long ovals of 5–11 cm, entire, stiff, dark and glossy, a pale midrib.
- **Bark:** thin, reddish brown to grey, **shredding in long narrow strips**.
- **Flowers:** late May to mid June, **domed heads of 8–14 cm, twenty to sixty five-sided saucers of 2–2.5 cm** on red sticky stalks: white to deep pink, a **jagged purple ring round the heart and ten dark pockets** that hold the
  stamens bent like springs. **Buds pink, pleated like piped icing.** Small round brown capsules afterwards.
- **Signature:** gnarled stems under evergreen leaves, and buds like icing.

### 50. American Persimmon — *Diospyros virginiana*
- **Form:** 11–18 m, slender; wood edges, old fields and clearings, alone or **in groves of stems that spring from one root**.
  One leader, never quite straight, nearly to the top. At a wood edge the trunk is clear to a third of the height and the
  crown a narrow, uneven oval, half as wide as the tree is high; in the open a broad egg with a loose point, on limbs from a
  sixth of the height; in a grove thin stems with their crowns closed into one dome (the *Stands* control has all three). The
  outline is ragged: single limbs reach out half a metre to a metre. Alternate.
- **Branching:** limbs singly, all round, 35–60 cm apart up the trunk; the low ones run out nearly level, the upper ones
  climb beside the leader, and all are **crooked: a knee of 15–30° every 30–50 cm, now to one side, now to the other, never
  a smooth bow**. Their inner third is nearly bare.
  Built with 29 limbs (23 cm of trunk at 13.5 m), in the open with 33 (33 cm), in a grove with three stems of 16 cm.
- **Bark:** **almost black from afar, thick, broken into small square blocks** 2–3 cm wide that stand in upright ranks
  between deep cracks, like stacked charcoal; half as large on the limbs (`tileThin`), twigs smooth and grey-brown.
- **Foliage:** oval, pointed, entire, 4–11 cm, small round leaves at a shoot's foot and larger ones toward its end; dark and
  **shining**, greyer and paler beneath. **They hang: from every short shoot falls a small umbrella of five to eight leaves.**
  Yellow or purplish in October and soon down. The leaf card is a spray of three to five such bunches at life size, grown from
  three photographed leaves in two steps (`compose_shoots.py`), folded like a roof close by.
- **Fruit:** on female trees: **berries of 3–4 cm, one to three close under last year's twig, each on a short, stout stalk with a
  four-lobed calyx**; pale green in summer, in October orange under a bluish bloom, and still there on the bare twigs (the
  *Fruit* control, off by default; in October more than half of the leaves are down).
- **Signature:** black, chequered bark; crooked limbs; hanging, shining leaves; orange balls on bare twigs. Sprays, leaves (one
  atlas) and bark: `american_persimmon_*`; fruit: `scripts/bake_tree_fruit.py american_persimmon`.

### 51. American Holly — *Ilex opaca*
- **Form:** 8–15 m, **a narrow, closed pyramid**: a straight trunk to the very top and many short, slender branches that leave it nearly level, the lowest
  at the ground where the tree stands in the open. Under oaks and pines lower and looser, in flat tiers with air between them (*Stands*). Alternate.
- **Foliage:** evergreen; stiff, thick ovals of 5–10 cm with **five to seven long, yellowish spines a side**, the blade bowed between them; dull green above
  (the European holly's shines), yellowish beneath; left and right of the shoot, their faces to the light.
- **Bark:** thin, **pale grey, warty**, mostly under round, whitish crusts of lichen.
- **Fruit:** only on female trees: **scarlet drupes of 7–10 mm on stiff stalks in the leaves' axils**, from October until the birds take them in spring; green
  and hidden in summer (*Berries*).
- **Signature:** the only broad-leaved tree of these woods that is green in the snow.

### 52. Princess Tree — *Paulownia tomentosa*
- **Form:** 10–15 m and nearly as wide: **an open dome on few stout, swaying limbs** from a trunk that is clear for two metres or three; coarse twigs as thick as a
  finger. From China; at home on roadsides, river banks and burnt slopes of eastern America. Opposite.
- **Foliage:** **the largest leaves of these woods: soft, broad hearts of 15–28 cm** (on young shoots twice that), entire, drawn out to a point, five pale main
  veins from the stalk, downy beneath; on stalks of a hand's length, in pairs, hanging. They come late, after the flowers, and fall green.
- **Bark:** thin, grey-brown, set with pale corky dots, later in shallow, light cracks.
- **Flowers:** April, on bare wood: **upright panicles of 25–50 cm at the twigs' ends and often one more below, so many that the whole crown is violet; bells of 5–6 cm with paler lips, each out of a cup of golden felt**.
  All winter the next year's buds stand ready, golden and as large as peas.
- **Fruit:** pointed capsules of 3–4 cm, green and sticky in summer, then brown and split in two; the empty ones hang on for years.
- **Signature:** violet bells in golden cups before a single leaf; and those leaves. (*Season*: April in flower, summer, winter.)

### 53. Virginia Creeper — *Parthenocissus quinquefolia*
- **Form:** a vine to 15 m; thin stems that hold on by little discs at the ends of their tendrils and run **straight up a trunk, a leaf on a long stalk every hand's
  breadth**, some shoots hanging free; over a wall a loose curtain; on the forest floor long runners. Built with six stems from the foot, 9 mm thick.
- **Foliage:** **five leaflets like fingers**, 6–12 cm, coarsely toothed beyond their middle, the whole leaf turned to the light on a stalk of 8–15 cm.
- **Autumn:** among the first and brightest: **scarlet, then wine red**, while the trees are still green.
- **Fruit:** loose clusters of blue-black berries of 6–8 mm on **coral-red stalks**, from September (*Clusters of berries*).
- **Signature:** five fingers; a red line up a dark trunk in October.

### 54. Poison Ivy — *Toxicodendron radicans*
- **Form:** two plants in one: **a low growth over the ground**, every leaf on a stalk of its own a hand's breadth or two high; and **a ropy vine**, as thick as a thumb and
  held by a fur of rootlets, that climbs a trunk and sends out **leafy branches of an arm's length all round it: a thick green sleeve**.
- **Foliage:** **leaves of three**: broad, pointed leaflets of 6–14 cm, shining, their margin entire or with a blunt tooth or two, the middle one on a longer stalk.
- **Autumn:** yellow, orange and scarlet on one plant at once.
- **Fruit:** crowded little clusters of ivory drupes of 4–5 mm that hang on all winter (*Clusters of berries*).
- **Signature:** leaves of three; branches standing off a trunk that is not theirs. Every part of it burns the skin.

### 98. Oriental Bittersweet — *Celastrus orbiculatus*
- **Form:** a woody vine with nothing to hold on by: it **winds, always as a right-handed screw** (on the side that faces one it rises to the right), round young trees, fences and its own
  kind. On a trunk of 7–12 cm an old stem of 2 cm takes 40–55 cm a round, on a post of 4 cm one of 1.5 cm 15–20 cm, a shoot of 3 mm only 5–6 cm; two of a kind in a rope run almost
  lengthwise. **Two or three stems keep company and share the round**; the bark above each swells until it lies in a groove. Shoots of 0.5–2 m start up and out, bow and hang like
  whips, their tips turned up, and wind round one another in the air. The oldest stems grow as thick as an arm (*Thickness of the oldest stem*). Built with four stems on a sapling of
  7 cm and 3.6 m; on fences of rails or wire it goes up the posts and along the top; without a hold it makes thickets of its own canes, or lies over the ground in hoops.
- **Bark:** shoots of the year green with pale warts; then smooth, grey-brown, with pale raised pores of 1 mm; from 1–2 cm on pale fields in long shallow diamonds between raised bands
  of brown cork.
- **Foliage:** alternate, light green, thin, finely blunt-toothed, 6–10 cm: **nearly round with a short sudden tip on the flowering side shoots, egg-shaped and long-pointed on the
  climbing ones**. In October a clear, even yellow.
- **Fruit:** in most axils of whole side shoots, one to five on a stalk of a centimetre: green balls of 5–6 mm in June, yellow and 8 mm in September; **in October each splits into three
  boat-shaped yellow valves that bend back from a glossy scarlet heart**. The hearts hang on all winter, the valves go one by one. (*Season*; *Fruit* says how much of it.)
- **Signature:** a rope round a strangled sapling; scarlet and yellow beads along bare whips.

### 99. Japanese Honeysuckle — *Lonicera japonica*
- **Form:** endless stems of 2–6 mm, the oldest hardly thicker than a finger, that **wind as a left-handed screw** (on the side that faces one they fall to the right) round fences, bushes and one
  another and lie over it all as **a loose, springy mat of 30 cm and more**; long limp shoots hang from its edge or lie over the ground, root and go on. Two stems of 3–4 mm take 5 cm a round
  about each other. Built with seven old stems on a rail fence of 3.5 m, some along the lower rails, and a hundred limp shoots from them; on a sapling, on wires, as a heap of its own stems,
  over the ground.
- **Bark:** shoots of the year red-brown and downy; then smooth, straw-coloured, finely lined; old ones in **long tan papery shreds**.
- **Foliage:** **in pairs**, oval with a short point, 3–8 cm, whole-edged, dark above, paler and downy beneath; on hanging shoots all of them turn their faces to the light and lie like
  shingles. Fresh ones light green, a few on strong spring shoots lobed like a young oak's. Half evergreen: in winter half of them are still there, **at the ends of the shoots**, hanging, dark
  green or bronzed, and behind them bare brown stems.
- **Flowers:** May and June, **two together out of the axils toward a shoot's end**: a thin tube of 2 cm, then a broad lip that bends back and ends in four lobes, a narrow one that rolls
  under, five long stamens and a style. **White on the first day, cream, egg-yellow on the third**: buds at the tip of a shoot, white pairs behind them, yellow ones behind those, all within a
  hand's breadth. They come where a shoot's end stands in the light. A few again in September.
- **Fruit:** shining black berries of 6–7 mm, two and two, from September (*Season*; *Flowers, and later berries* says how many).
- **Signature:** white and yellow flowers side by side; pairs of dark leaves like shingles down a fence.

### 55. Box Elder — *Acer negundo*
- **Form:** 9–15 m, short-lived and crooked; river banks, wet meadows, wood edges. In the open **as wide as it is high, on a
  short trunk that parts at an eighth of the height into a handful of limbs like the ribs of a fan**; in the wood slender,
  parting at three metres and higher; beside water the trunk leans 40° and more out over it and its limbs climb from its back
  (the *Stands* control has all three; *Trunks* gives several stems from one foot). In full leaf a tenth of the sky shows
  through the crown. Opposite.
- **Branching:** the lowest limbs level or sinking, each further one steeper, all wandering: a bend of 10–20° every metre. They
  part again within a metre or two. **Every bough and twig ends upward, like the arms of a candlestick, so that the outline
  bristles instead of being round**; leafy sprouts stand straight on the bark of trunk and limbs.
  Built with eight limbs from the trunk's lowest third (44 cm of trunk at 11.3 m), its outline off photographs, twigs of 60 cm in
  opposite pairs; in the wood ten limbs on 28 cm of trunk, over the water a trunk that leans 50° from its foot on,
  crooked as its limbs.
- **Bark:** grey-brown, lighter than an oak's: narrow ridges, 1.8 cm apart, that part and join again. Young stems and twigs
  **smooth and olive green** under a bluish bloom.
- **Foliage:** the maple with **feathered leaves: three to five coarsely toothed leaflets, 16–25 cm with the long stalk**. The
  stalk stands out level, and from its end **the leaflets hang like a half-closed umbrella**. Light, slightly yellowish green;
  yellow in October. The leaf card is a pair of upright shoots seen from the side, at life size, grown from four photographed
  leaves (`hanging_shoots.py`); on the tree it always stands upright, folded like a roof close by.
- **Fruit:** on female trees, by the thousand: **winged keys of 4 cm in pairs, tier under tier on thin stalks, two or more
  stalks from one bud of last year's twigs, in hanging bunches of 10–20 cm**. Pale, yellowish green from May on; in autumn
  straw-coloured on a thinned crown, and on the bare tree all winter (the *Seeds* control, June's by default; *Crop of seeds*
  says how many). Bunches hang as meshes under the twigs; the rest of the crop is pictured from the same keys, twigs laden with
  them among the shoots.
- **Signature:** a bristling fan on a short, leaning trunk; drooping ash-like leaves on a maple; tassels of keys. Shoots with the
  laden twigs, leaves (one atlas) and bark: `box_elder_*`; seeds: `scripts/bake_tree_fruit.py box_elder`.

### 56. Black Cherry — *Prunus serotina*
- **Form:** 15–22 m, the wild cherry of woods, wood edges and old fields. **A trunk that is seldom straight**: it leans, bends away and back; clean for
  the lower third at a wood's edge, 40–60 cm through. The crown **a ragged, open oval**, half to two thirds as wide as the tree is high, in loose masses
  whose lower and outer ends hang; seen alone, 15–25 % of it is sky, in small pieces.
- **Branching:** few limbs, unequal and winding, the lowest nearly level, each further one steeper; above two thirds the trunk is lost among them. Alternate.
  Built with fifteen limbs on the outline of photographs, boughs and twigs that give way to their weight, and a trunk that turns by a few degrees every forty
  centimetres, each time in another plane (`twist`), so that it winds from whichever side it is seen.
- **Bark:** its face. Grey-brown to nearly black, **broken into small thick scales, 3–6 cm wide and up to twice as tall, that lie over one another and curl off the
  trunk at their sides and lower ends** ("burnt flakes"). The tile has them everywhere (`bark_from_photos.py`, form `flakes`); some hundreds of single scales,
  cut out of the tile, stand off the thick wood as pieces of their own (`foliage.accents` with `wood`), so that **against the light the trunk's edge is ragged**; they are
  dark, since such pieces take the light as leaves do, from above, and would shine on a shaded trunk.
  Limbs and young stems smooth, dark red-brown, with pale level pores.
- **Foliage:** leaves 8–12 cm, a third to four tenths as wide, drawn out to a point, finely toothed, leathery, **shining dark green**, on short reddish stalks. Shoots rise
  aslant and arch over, a leaf every two to three centimetres; **each leaf is folded up along its midrib and bent over like a sickle until its tip hangs plumb**. The card
  is a branchlet seen from the side, at life size, grown from three photographed leaves (`hanging_shoots.py`), and always stands upright on the tree, folded along its middle line (`blade`);
  the half that is seen nearly on its edge fades out (`edge`). Shoots that hang close off the outer twigs. Yellow to orange-red in October, whole twigs first.
- **Flowers and fruit:** in May white spikes of 10–14 cm at the ends of leafy shoots, forty to fifty flowers of 9 mm on each, that spread and nod: a branchlet of its own, more than half of all; then **hanging strings
  of berries**, green and 6 mm in June, dark red in July, black on coral-red stalks in late August (the *Season* control, June's by default; *Flowers and berries*
  says how many). The nearest strings are meshes hung from the pictured shoots (`scripts/make_berry_strings.py`); the rest of the crop is pictured from the same strings.
- **Signature:** burnt flakes on a winding trunk; hanging sickles. Shoots, flowers, berries, October leaves and scales (one atlas) and bark: `black_cherry_*`; every
  command in `recipes/black_cherry_atlas.json`.

### 96. Black Locust — *Robinia pseudoacacia*
- **Form:** 15–22 m, a pioneer of the Appalachian hills, by now at home along roads, railways and wood edges all over the world. **A trunk that leans**, clear for a third of
  its height or more, 40–70 cm through, often two or three from one root (the *Trunks* control). The crown irregular, wider above than below, **light: a quarter to a third of
  it is sky**.
- **Branching:** its signature in winter. Few heavy limbs, each in bends of 20–40°, that turn off, come back, end in long thin shoots; nothing above the first fork runs straight.
  The trunk parts into two or three (`parting`), limbs and boughs stray at every section (`curveV` with `wander`), and one control, *How crooked*, turns all of it down to a
  straight tree or up to a wilder one. The last shoots **zigzag from leaf to leaf, a pair of thorns 1–2 cm long at every leaf's foot**; the pictures of the shoots
  show them at some six leaves of ten.
- **Bark:** **ropes, 3–4 cm wide, that part and join again in long rhombs**, grey to grey-brown, deep furrows between them, fine cracks across their backs. From two trunks
  photographed in even light (`bark_from_photos.py`, form `ropes`: a furrow and a crack are told apart by their width, a rope is round across). Young wood smooth and brown.
- **Foliage:** alternate, late to come and early to go: **feathers of 20–28 cm with 11–19 blunt, thin leaflets of 3–5 cm**, blue-green above, paler beneath, hanging loosely
  along the shoots with air between them. Each leaf is composed of five photographed leaflets, each shoot of eight such leaves (`compose_shoots.py`, arrangement `feather`; then
  `hanging_shoots.py`), all at life size.
- **Flowers and fruit:** in May **white, scented clusters of 10–20 cm by the hundred among the young leaves**, blossom by blossom from photographs, red-brown cups and the
  green spot on the upper petal with them. From June on **flat pods, 5–9 cm, in bunches of three to seven**, green, brown in September with the first dull yellow leaves, dark on the bare
  tree until spring (the *Season* control, June's by default; *Flowers and pods* says how many). Near by the bunches are meshes (`scripts/make_pods.py`: photographed outlines, photographed skins),
  the rest of the crop is pictured from the same bunches.
- **Signature:** crooked limbs under a light crown; roped bark; feathers of blunt leaflets; white clusters, dark pods. Leaves, flowers, pods, thorns and bark: `black_locust_*`.

### 97. Shagbark Hickory — *Carya ovata*
- **Form:** 20–28 m, of dry slopes, old pastures and wood edges. **A straight trunk that can be followed far up**, 40–70 cm through, clear for a quarter to a third of its height; the crown oblong
  and never even: clumps of leaves like caps on single limbs, bays of sky between them.
- **Branching:** few limbs, stout and crooked. **The lowest leave the trunk level or sink, and their ends turn up again**; from there to the top they climb more and more steeply. Twigs stout, 6–8 mm, each
  ending in one big bud.
- **Bark:** the plant's own mark. **Warm grey plates, 3–14 cm wide and 15–60 cm long, 3–8 mm thick, held at their upper end or their middle, the lower end swinging 2–20 cm out**, long and pointed, one over the other
  in layers; every fourth curls at its upper end too; brown behind and in the gaps. Three trunks photographed in even light make the tile, with their whole plates laid into it one by one
  (`bark_from_photos.py`, `loose`), and out of the same outlines grow plates that stand off the trunk: geometry with a broken edge near by, bent strips higher up, the picture alone far off
  (`src/core/bark-plates.js`). Which, where and how far each curls comes from the seed, how many and how large from the girth of the wood; limbs under 13 cm and trunks under 16 cm are smooth and
  grey. *How shaggy* goes from none to the wildest.
- **Foliage:** alternate, **leaves of 20–35 cm with five leaflets**, the end one and the two beside it 11–17 cm long and broadest above their middle, the lowest pair half as large; four to seven
  leaves crowd at the end of a shoot, the leaflets sagging from their stalks' ends. Composed of seven photographed leaflets (`compose_shoots.py`, `feather`, then `hanging_shoots.py`), at life size.
- **The year** (the *Season* control, June's by default): in May the **inner scales of the bud, as long as a finger, rose and yellow-green, curl back** under a tuft of leaves still half shut, and
  yellow-green catkins of 10–12 cm hang in threes; in September **round nuts of 35–45 mm in thick green husks with four seams**, singly or in twos, here and there one that has split
  (`scripts/make_husked_nuts.py`; *Catkins and nuts* says how many); October is **golden**, spotted with brown; in winter every twig carries its scaly bud.
- **Signature:** the shingled trunk, rough against the sky up into the first limbs; tufts of five-fingered leaves; four-seamed nuts. Leaves, catkins, scales, twigs, nuts and bark: `shagbark_hickory_*`.

### 57. New York Fern — *Amauropelta noveboracensis* (long *Thelypteris*)
- **Form:** open woods, wherever a gap lets light in: **loose patches of a metre to many, thirty to sixty fronds on a square metre**, two to four rising together from a root that creeps just under the litter;
  knee-high at most, all leaning the same way, to the light.
- **Fronds:** 30–60 cm, thin, soft, **light yellow-green, tapering to both ends**: the longest leaflets (6–9 cm) at the middle, the lowest shrunk to **little ears** a hand's breadth down the stalk. Once
  feathered, twenty to twenty-four pairs, each leaflet cut into round lobes; the lowest look back, the upper ones forward. Stalk wire-thin, green, brown at its foot.
- **Spring:** small green fiddleheads in April. **Autumn:** fades from September, pale yellow, then straw, and sinks down. Nothing through the winter.
- **Signature:** a frond pointed at both ends. Leaflets (one atlas): `new_york_fern_leaflets`; the patch: `src/core/fern-patch.js`.

### 58. Sensitive Fern — *Onoclea sensibilis*
- **Form:** wet woods, meadows and ditches: **single fronds a hand apart, 30–80 cm**, each on a bare stalk half its length, the blade nodding over to the light.
- **Fronds:** broad triangles, light green, dull, thin though coarse: **six to twelve pairs of wavy-margined leaflets, nearly opposite; the lower ones free and narrowed to both ends, the upper ones joined** by a wing along
  the midrib, so that the top is one piece. A net of fine veins.
- **Fertile stalks:** apart from the leaves, 25–40 cm, stiff, **dark brown, like strings of beads**; new ones from late summer, upright through the winter and into the next June.
- **Spring:** pale fiddleheads in April. **Autumn:** yellow, brown from the margin, and black-brown at the first frost, which gave it its name.
- **Signature:** a fern that hardly looks like one, beside brown strings of beads. Leaflets, joined top and beads: `sensitive_fern_leaflets`.

### 59. Hay-scented Fern — *Dennstaedtia punctilobula*
- **Form:** old pastures, clearings and open woods: **closed carpets, knee-high to hip-high, of single fronds** from long thin roots that fork year after year.
- **Fronds:** 40–90 cm, **lacy: twice cut and lobed again, pale yellow-green, widest near their foot and drawn out to a long, arching point**; some twenty pairs of leaflets of 6–14 cm; softly hairy, dull; crushed they smell of hay.
- **Spring:** hairy fiddleheads in late April. **Autumn:** among the first to turn, pale yellow, browning from every lobe inward, then tan.
- **Signature:** a clearing full of lace. Leaflets: `hay_scented_fern_leaflets`.

### 60. Maidenhair Fern — *Adiantum pedatum*
- **Form:** rich, shady slopes: clumps of a few to some dozens of fans, 30–50 cm high, that lie over one another like roof tiles, all turned to the light.
- **Fronds:** a **black, shining, wire-thin stalk that forks at its top into two arms; they curve back almost to a ring, and from their outer side run five to eight fingers each**, held out level, the
  longest (20–30 cm) in front. On every finger two rows of small leaflets of 1.5–2 cm, thin, blue-green, dull, **straight on the margin toward its foot, scalloped on the other**.
- **Spring:** wine-dark wires in late April, each with a bunch of coils. **Autumn:** clear yellow in October, soon withered.
- **Signature:** half-rings of green fingers on black wires. Leaflets and fingers: `maidenhair_fern_leaflets`; the fan: `src/core/fern-fan.js`.

### 61. Common Milkweed — *Asclepias syriaca*
- **Form:** patches of a metre to many metres from one creeping root, at wood edges and in unmown meadows: **stout, unbranched, upright stems of
  0.9–1.6 m**, a hand to a step apart, downy and green. Built with fourteen stems on a metre, each its own height.
- **Leaves:** **opposite, each pair across the one below, 12–22 cm long and half as wide**, thick, broadly oval, the margin wavy, a stout cream
  midrib; dull blue-green above, **paler and velvety beneath**. The uppermost steep, their under sides out; those in the middle rise and arch over;
  the lowest hang. Every leaf is a bent sheet of its own, with its other side where one sees it (`foliage.kind: 'herb'`, `src/core/herb-leaves.js`).
- **Flowers:** June, on the upper nodes, one ball a node, **the topmost the youngest: 5–9 cm, thirty to a hundred flowers on thin downy stalks from
  one point**; each a crown of five hoods over five petals folded back; dusty pink to purple or nearly white (*Colour*). Buds green, then rosy. Grown
  flower by flower (`src/core/umbels.js`).
- **The year** (*Season*): shoots in May; in August a ball or two on a stem have set one to four **pods that stand up, 8–12 cm, warty, grey-green**;
  in October the leaves are yellow and the pods split down one side and let out white silk; empty boats, satin inside, on grey stems all winter.
- **Signature:** pairs of great pale-ribbed leaves, and balls of pink among them. Leaves, flowers and stem: `common_milkweed_*`.

### 62. Jack-in-the-Pulpit — *Arisaema triphyllum*
- **Form:** moist woods, single or in loose groups: **one leaf or two, 25–60 cm high, each on a mottled stalk of its own from the ground**, and
  between them on a lower stalk the pulpit. Built with six plants; three in four bear a pulpit.
- **Leaves:** **three broad pointed leaflets of 8–18 cm**, one forward and one to either side, their side veins sunk and joined by one line along the
  margin.
- **Flower:** a leaf rolled up to a **tube of 5–6 cm, its rim turned outward, its back drawn on into a hood that bends forward over the opening and
  hangs down in a point**; green with pale stripes, or striped brown purple (*Pulpits striped outside too*), the stripes running on up into the hood;
  inside dark with white stripes; in it the club, "jack". Drawn in the round (`src/core/pulpits.js`).
- **The year** (*Season*): in May the leaves are still half folded; in September they turn yellow and sink down, and on the bare stalk stands a **club
  of scarlet berries, 3–5 cm**.
- **Signature:** a striped hood under a roof of three leaflets. Leaflets, pulpit, berries and stalk: `jack_in_the_pulpit_*`.

### 63. Fly Agaric — *Amanita muscaria*
- **Form:** under birches, pines, spruces and oaks, singly, in loose groups, in rings: a **cap of 8–16 cm, red with white warts**, on a white stalk of 10–16 cm that stands in a bulb of 3–4 cm. In eastern North
  America mostly yellow to orange (var. *guessowii*; *Cap*).
- **Growth** (*Growth*): an egg wrapped in a white crust; the crust tears into **warts, as many and as large on the old cap as on the button, only farther apart**, and rain washes them off (*Warts washed off by
  rain*); a ball, half a ball, a dome, a plate, at last the margin turns up. The veil under the cap tears when it is half open and hangs on the stalk as a white ring.
- **Foot:** three or four shaggy collars above the bulb. **Gills** white, crowded, free of the stalk; the margin finely grooved.
- **Signature:** red ball, white flakes. Drawn in the round (`src/core/mushrooms.js`); skins, warts and gills from photographs: `fly_agaric_*`.

### 64. Turkey Tail — *Trametes versicolor*
- **Form:** on dead broadleaved wood, a log, a stump, a trunk still standing (*Grows from*), in rows and rosettes one above the other, dozens to hundreds: **thin leathery fans of 3–8 cm**, velvety, their margin wavy.
- **Rings:** each one a stretch of growth, in slate blue, grey and rust, brown, or ochre and black (*Colour*), the margin white to cream while it grows. A young one is a knob, then shows only the inner rings.
- **Beneath:** white to cream, with pores as fine as needle pricks.
- **Signature:** a striped fan, level, whatever way the wood turns. Brackets: `src/core/shelf-fungi.js`; fans, pores and the sawn ends of the wood: `turkey_tail_*`.

### 65. Bleeding Tooth — *Hydnellum peckii*
- **Form:** on the floor of conifer woods, singly or several grown together: a lumpy velvet cushion, white to pinkish, that spreads into **a shallow, pitted, wavy-edged top of 4–12 cm** on a short thick foot. It
  takes in what lies in its way, needles and twigs.
- **Drops:** while it grows **clear blood-red juice stands in its pits**, from pinheads to peas (*Drops*); with age they dry up, the middle turns brown, then black, and the margin stays pale (*Growth*).
- **Beneath:** spines close together, 2–5 mm, pale, then brown, running down the foot.
- **Signature:** red drops on white velvet. Its form: `src/core/tooth-fungi.js`; skins, spines, drops and needles: `bleeding_tooth_*`.

### 66. Paper Birch — *Betula papyrifera*
- **Form:** 15–20 m, a tree of cold, burnt-over and young woods. **One slender, straight, white bole**, 20–40 cm through, bare for the lower quarter in the open; a narrow oval crown, loose, sky
  showing through.
- **Branching:** some two dozen thin limbs, the low ones level, the upper steep, bowing out as they lengthen; long fine branchlets that hang a little. Alternate. Everything thinner than a wrist is dark
  red-brown, not white (`barkLayers.young`).
- **Bark:** **chalk white, in thin sheets that peel sideways**, drawn over with short level pores; black scars where limbs were.
- **Foliage:** oval, pointed, **doubly toothed** leaves of 5–9 cm on stalks of 1.5–2.5 cm: single toward the ends of the shoots, **in twos and threes on short spurs all along the older wood**. The card is a
  branchlet of 60–73 cm with seventy to a hundred leaves at life size, grown from four photographed leaves in three steps: spurs, twigs, branchlets (`compose_shoots.py`). Clear yellow in autumn.
- **Signature:** white bole, dark twigs, loose small leaves. Branchlets and bark: `paper_birch_*`.

### 67. Quaking Aspen — *Populus tremuloides*
- **Form:** 15–22 m, in groves from one root. A straight pale pole, 20–35 cm through, **bare for its lower half**; above it a short rounded crown.
- **Branching:** about twenty limbs, wide below, steep above, their ends turned up. Alternate.
- **Bark:** smooth, **cream to pale green, black scars like eyes** where limbs fell; dark and furrowed only at an old foot. Thin twigs brown.
- **Foliage:** **nearly round, shortly pointed, finely toothed leaves of 3–6 cm on a stalk as long as the blade and flat from side to side**, so that they turn in the least wind (`flutterScale`). In tufts on
  short spurs, single toward the ends. The card is a branchlet of 51–63 cm with seventy to a hundred leaves at life size, from four photographed leaves. Gold in autumn.
- **Signature:** pale poles, trembling round leaves. Branchlets and bark: `quaking_aspen_*`.

### 68. Sweet Cherry — *Prunus avium*
- **Form:** 8–10 m in the orchard. One straight trunk with **limbs in tiers of three, a metre apart**, rising at 35–55°: an oval, pointed crown, widest in its lower third.
- **Bark:** mahogany, smooth, shining, **ringed with level bands of pores**.
- **Foliage:** pointed, doubly toothed leaves of 8–13 cm that **hang from stalks of 2–4 cm**, in tufts on short spurs along all the older wood, singly on the shoots. The card is a branchlet of 53–61 cm with
  forty to fifty leaves at life size, from three photographed leaves. Orange and red in autumn.
- **Fruit:** pairs of cherries on long stalks from the spurs (`cherry_pair.glb`).
- **Signature:** tiers of limbs, ringed bark, hanging leaves. Branchlets and bark: `cherry_*`.

### 69. Cultivated Apple — *Malus domestica*
- **Form:** a standard orchard tree, 5 m tall and 6–7 m wide: **a short stout trunk that forks at chest height into a few heavy limbs**, the lowest nearly level; a broad dome, open in its middle, its rim
  hanging to a metre from the ground.
- **Branching:** crooked side limbs on the outer parts of the scaffolds, on them **short kinked fruiting spurs**, one every eleven centimetres.
- **Bark:** grey-brown, in small scales; moss at the foot.
- **Foliage:** oval leaves of 6–10 cm, bluntly toothed, dull above, **downy and pale beneath**, five to eight in a rosette on each spur. The card is a branchlet of 30–36 cm with twenty to thirty-four leaves at
  life size, from three photographed leaves.
- **Fruit:** apples from the spurs, one or two to a rosette (`apple.glb`).
- **Signature:** a low broad dome full of rosettes and fruit. Branchlets and bark: `apple_*`.

### 70. Weeping Willow — *Salix babylonica*
- **Form:** 11–15 m, as wide as tall, near water. **A stout furrowed trunk, a few great limbs that rise and arch over, and from them curtains of shoots 3.5–7 m long that hang plumb to within half a metre of the
  ground.**
- **Branching:** wood ends at curved feeder boughs; from these grow some twelve hundred hanging ribbons (`src/core/willow-curtains.js`), which leave outward and turn down.
- **Foliage:** **narrow leaves, 8–12 cm long and a sixth as wide, drawn out to a point, finely toothed**, on short stalks, one every three centimetres along thin yellow-brown shoots, all their tips down.
  Every ribbon wears its picture once from top to hem: a branchlet 5.8 m long and 1.2 m wide that parts into eleven shoots with eighteen hundred leaves at life size, from three photographed leaves
  (`scripts/texture/curtain_shoots.py`). Seen from nearer than an arm's length its leaves are soft: a leaf is some thirty pixels long.
- **Signature:** the curtain. Hanging branchlet and bark: `weeping_willow_*`.

### 71. Common Fig — *Ficus carica*
- **Form:** left to itself **a broad low bush, 3.3–4 m tall and 6–7 m wide: seven smooth pale-grey stems from one root**, the middle one upright, the others leaning out as far as 70° and turning up again
  (`patch`; *Stems* says how many). Cut to one trunk it makes a low spreading tree.
- **Branching:** long limbs bowed the same way, the lowest level and near the ground; **stout blunt shoots, thick as a finger to their ends**, standing up along the outer two-thirds of each limb.
- **Bark:** smooth, silver-grey, with faint level wrinkles.
- **Foliage:** **large rough leaves on long stalks, blades of 15–30 cm cut into three, five or seven lobes**, no two alike, **only toward the ends of the shoots**, so that the leaves make a shell and the grey wood
  shows beneath and inside it. Each leaf is a card of its own, bent like a blade (`blade`), one of four photographed leaves.
- **Fruit:** figs in the axils of the leaves, green and ribbed, the skin of a photographed one (`scripts/texture/fruit_skin.py`).
- **Signature:** grey candelabra, great cut leaves at the ends. Leaves and skin (one atlas) and bark: `fig_*`.

### 72. Pomegranate — *Punica granatum*
- **Form:** a dense rounded shrub or small tree, 3.5–5 m, about as wide: **three to five slender stems from one foot**, a fine thorny lattice above.
- **Bark:** grey-brown, finely fissured; young twigs reddish.
- **Foliage:** **narrow, blunt, shining leaves of 4–7 cm, in pairs on the shoots and in tufts on short spurs**, reddish when they unfold. The card is a leafy shoot of 43–46 cm with some twenty-five tufts and
  shoot ends all round its twig, at life size, from four photographed leaves.
- **Flowers and fruit:** at the ends of short shoots: **a waxy scarlet calyx with crumpled petals in its mouth**, hanging or open, each cut from a photograph; round fruits of 8–12 cm with the calyx for a crown, the
  skin of a photographed one, red to the sun and greenish away from it.
- **Signature:** scarlet flowers and crowned fruits in a dense shining bush. Shoots, flowers and skins (one atlas) and bark: `pomegranate_*`.

### 73. American Pokeweed — *Phytolacca americana*
- **Form:** wood edges, clearings, field corners: out of one thick root three to nine **soft stems as stout as a thumb, 1.5–2.5 m high by June**, that part a hand
  above the knee into two or three and those again, steeply: an upright bush, leafy from the ground to its top. Smooth; **pale green in June,
  magenta from August on**.
- **Leaves:** **one at every joint, in a spiral, 20–30 cm long and half as wide below, a hand long above**, pointed, smooth, the side veins sunk; the lower hang, the
  upper stand out and bow over, the last stand up round the tip. A leaf stands off the upright, not off its branch (`level`), and its place is counted from the
  ground through every fork (`whole`; both `src/core/herb-leaves.js`).
- **Racemes:** opposite a leaf, one or two under the tip of a shoot, 10–18 cm: **white flowers of 6 mm, a green heart in five petals**, on stalks round a pink axis; first
  upright, then bowed over, at last hanging. Grown flower by flower (`src/core/racemes.js`), every one so much older than the next toward the tip.
- **The year** (*Season*): knee-high shoots in May; in August green berries with ten lobes, the lowest already red; in October **shining black berries of 9 mm on magenta
  stalks**, small red stars where birds have been, leaves gone from below, some of them red; in winter **pale stems broken at their joints, leaning and lying over one
  another**.
- **Signature:** black strings on magenta stalks under great hanging leaves. Leaves, flowers, berries and stem: `pokeweed_*`.

### 74. Spotted Jewelweed — *Impatiens capensis*
- **Form:** brooks, ditches, wet hollows under trees: **a dense stand of single stems**, each plant one of a year, 0.6–0.9 m by June, to the chest in August; the stems
  **watery and half clear, swollen at every joint**, pale green, later flushed red brown; from the middle up short side shoots.
- **Leaves:** one by one on thin stalks, 5–11 cm, thin, blue green, with **few round teeth**; the lowest are soon gone, so that a stand is a roof of leaves on bare stems.
- **Flowers:** from the axils of the upper leaves a short stalk with one to three threads, and on each, **level under the leaves, an orange flower of 2–3 cm**: a spotted
  sac with a spur curled under itself, a two-lobed lip, a hood, two pale sepals; beside it pointed yellow buds, later **plump green pods** that burst when touched
  (`src/core/spurred-flowers.js`).
- **The year** (*Season*): in May a foot high; the first flowers at the end of June; full flower in August; in October yellow leaves, pods and the last flowers, until
  the first frost takes it all.
- **Signature:** orange horns that hang under blue-green leaves. Leaves, flowers and stem: `jewelweed_*`.

### 75. Garlic Mustard — *Alliaria petiolata*
- **Form:** shade of hedges, wood edges, river banks; from Europe, a weed in the eastern woods of North America. **A drift of plants of two years**: those of the
  first are **rosettes**, those of the second single stems to the knee or hip, smooth, pale green, with a few steep side shoots. Which a plant is, its own number says
  (`firstYear` in `src/core/herb-leaves.js`).
- **Leaves:** those of a rosette **kidney shaped, 3–6 cm broad, scalloped, dark, net-veined, on long stalks**, green all winter; those of a stem heart shaped below and
  **triangular with coarse teeth** above, 4–9 cm, hanging a little from their stalks.
- **Flowers:** on the end of every shoot a flat tuft: green buds in its middle, round them **white crosses of 7 mm**. The axis lengthens as they fade, and along it
  stand **pods of 4–6 cm, thin as a straw, bent up** (`src/core/cross-flowers.js`).
- **The year** (*Season*): rosettes in March; flowers in April and May; long green pods and the last flowers in June; from July **straw with dry pods** over the green
  rosettes of the next year.
- **Signature:** small white heads over toothed triangles. Leaves, flowers, pods and stems: `garlic_mustard_*`.

### 76. Eastern Skunk Cabbage — *Symplocarpus foetidus*
- **Form:** wet woods, seeps, the mud beside brooks: **everything comes out of the ground**, a few crowns side by side; no stem is ever seen (the skeleton is only a
  set of places).
- **Hoods:** in February and March, before any leaf: **egg-shaped, 8–15 cm, as thick as leather, mottled maroon and yellow**, one margin over the other, open in front in
  a drop-shaped hole, above it a beak, bent over or upright; dark inside, with **a yellow club studded with flowers**. Beside them rolled leaves like spikes
  (`src/core/spathes.js`). No two are of one size, one opening, one turn; some plants have red ones, some nearly black.
- **Leaves:** in April steep, folded, bright; by June **a great rosette, each leaf 30–50 cm long and two thirds as wide on a stout stalk**, the outer ones spread and
  bowed over, the inner ones upright, the midrib broad and pale.
- **The year** (*Season*): hoods in March; leaves unroll in April among the last of them; great leaves in June; in August they turn yellow, lie down and are almost gone,
  and here and there lies **the dark warty fruit**.
- **Signature:** maroon hoods in the mud, then the largest leaves of the wood. Leaves, hoods, club, fruit: `skunk_cabbage_*`.

### 77. Gold Cap — *Psilocybe cubensis*
- **Form:** on dung and rich ground in warm pastures, singly or a few together. **A bell on a slender stalk that opens to a broad, nearly flat cap of 2–8 cm**, golden to cinnamon in the middle, cream toward the
  margin, with flecks of its veil while it is young; the stalk is 4–15 cm, whitish, often a little bent.
- **Ring:** the veil stays on the stalk as a **thin hanging skirt, white, then dusted dark by the spores**.
- **Beneath:** gills pale grey, then purple-black. Where it is touched its flesh **turns blue** (*Bruised blue*).
- **Signature:** golden middle, dark gills, ring, blue bruises. Its gills: `src/core/mushroom-gills.js`; a cow pat to stand on: `src/core/mushroom-bed.js`; skins: `cubensis_*`.

### 78. Lion's Mane — *Hericium erinaceus*
- **Form:** on the wounds of old beeches, oaks and maples, on dead trunks and logs. **One rounded white cushion, 5–25 cm**, sometimes grown out of several, seated on the wood without a stalk.
- **Spines:** the whole of it hangs in **soft spines, a few millimetres long on the young, up to 4 cm on the old**, all plumb. White, then cream; with age it yellows from the crown down and ends brown.
- **Signature:** a white beard on a trunk. Its form: `src/core/mane-fungi.js`; skins and spines: `lions_mane_*`.

### 79. Button Mushroom, Cremini, Portobello — *Agaricus bisporus*
- **Form:** one species at three ages: **a closed white or brown button of 3–5 cm, the same half open, and the flat dark-gilled cap of 10–15 cm** (*Growth*). Wild on rich ground, in groups.
- **Cap:** white or brown (*Colour*), smooth, later in flat scales; its margin hangs over with a white band.
- **Beneath:** gills **pink, then chocolate, then nearly black**, free of the stalk; a white ring where the veil tore. Stalk short, stout, white.
- **Signature:** pale cap, dark gills. Skins: `button_mushroom_*`.

### 80. Porcini, Penny Bun — *Boletus edulis*
- **Form:** under spruce, pine, oak and beech. **A brown bun on a stalk as stout as a champagne cork**; the cap grows from 3 to 20 cm and flattens, the stalk stretches to 10–20 cm.
- **Cap:** chestnut brown, paler at the margin, dull or greasy, often gnawed by slugs.
- **Beneath:** **no gills but a cushion of fine tubes, white, then cream, then olive**. Stalk pale brown with a fine white net.
- **Signature:** the bun, the pores, the net. Skins: `porcini_*`.

### 81. Chanterelle — *Cantharellus cibarius*
- **Form:** in moss and litter under oak, beech and conifers, in troops. **All of it egg yellow**: first a small knob, then **a funnel with a lobed, wavy margin, 3–10 cm**, that runs into its stalk without a step.
- **Beneath:** **blunt forked ridges, no gills**, far down the stalk.
- **Signature:** the yellow funnel with its ridges. Skins: `chanterelle_*`.

### 82. Yellow Morel — *Morchella americana*
- **Form:** in April and May under old apples, elms, ashes and tulip trees. **A honeycombed head of 3–10 cm, egg-shaped to conical, joined at its rim to a hollow, mealy white stalk.**
- **Head:** some sixty pits with pale crests between them, **grey with whitish crests when young, honey yellow, then rusty** with age; the net stays the same, it only stretches.
- **Signature:** the honeycomb. Its net of pits: `src/core/morel-fungi.js`; skins: `morel_*`.

### 83. Oyster Mushroom — *Pleurotus ostreatus*
- **Form:** from the first frosts to spring on beeches, maples, tulip trees, willows, dying or dead. **Fleshy, smooth shells of 5–15 cm, one above the other like tiles, all out of one foot**; plump knobs with a
  rolled-in margin first, shells then, and in the end the margin stands up, thin and split (*Growth*).
- **Colour:** grey, tan or brown (*Colour*), dull and paler toward the wood.
- **Beneath:** **white gills from the margin down into the short stalk at the side**, every one of them there near by.
- **Signature:** the tiers of shells. Its form: `src/core/shelf-fungi.js`; skins: `oyster_*`.

### 84. Chicken of the Woods — *Laetiporus sulphureus*
- **Form:** May to October on oaks, cherries and other old broadleaved trees, living and dead. **Overlapping shelves of 10–30 cm, soft and thick, folded, lobed and notched**; first fat knobs, later thin at the edge.
- **Colour:** **orange to salmon above with a yellow margin, sulphur yellow beneath**, where it has fine pores in place of gills.
- **Signature:** a flame on a trunk, seen from across a wood. Its form: `src/core/shelf-fungi.js`; skins: `chicken_of_the_woods_*`.

### 85. Enoki, Velvet Shank — *Flammulina velutipes*
- **Form:** in the cold months, even under snow, in crowded tufts on stumps, logs and wounds of beech, elm, willow and poplar. **Sticky caps of 2–6 cm one over the other like tiles**, on tough thin stalks.
- **Colour:** honey yellow to rust in the middle, cream gills, broad and not very close; **the stalk dark brown and velvety from the foot up**.
- **In the dark:** another mushroom to look at (*It grows*): **a bundle of long thin white stalks, each with a white button on it.**
- **Signature:** the velvet stalks under shining caps. Its form: `src/core/mushrooms.js` (`forms`); skins: `enoki_*`.

### 86. Common Puffball — *Lycoperdon perlatum*
- **Form:** summer to late autumn in woods, on paths and in grass, singly or in tufts and troops, out of the ground. **A white pear on its thin end, 3–6 cm high, stuck with soft cones among fine grains.**
- **As it ages:** the cones rub off from the top down and leave a net of smooth spots; white, cream, ochre; **then thin as paper with a brown hump that opens to a ragged pore**, and sunken in the end.
- **Signature:** the studded white pear. Its form: `src/core/puff-fungi.js`; skins: `puffball_*`.

### 87. Coconut Palm — *Cocos nucifera*
- **Form:** tropical shores, 10–25 m. **One trunk no thicker than a thigh (25–30 cm) from the knee to the crown**, that leans out of its foot and turns up again; the foot
  itself swollen to twice that, dark, in a fringe of its own roots. Pale to brownish grey, ringed all the way by **crescent leaf scars 4–8 cm apart, their lips torn**. No old leaf
  feet on it.
- **Leaves:** **25–32 at once, 4–6 m long**, a fifth of it bare stalk, yellow green, as broad as a hand where it clasps the trunk. The youngest stand upright, the middle ones arch
  over level, the oldest hang beside the trunk; a dead one snaps at its foot and lies along it.
- **Leaflets:** about 100 a side, 0.6–1 m by 4–5 cm, folded down along a **yellow midrib**. On young leaves they stand out; on older ones they bend within a hand's breadth of the
  midrib and hang straight down: **the leaf is a curtain**, its edge fading to yellow and dry brown tips (`hang`, `bow` in `src/core/palm-leaves.js`).
- **Nuts:** a bunch in the axil of leaf after leaf, one a month: buttons on **a sheaf of orange branches** under the youngest, a dozen **three-edged nuts of 25 cm** under the oldest; green,
  yellow or orange by its kind, brown when ripe (`src/core/palm-fruit.js`). Round the leaves' feet brown woven fibre, and old wooden bracts that hang from it.
- **Signature:** a leaning ringed pole, a crown of curtains, nuts close under it. Bark (a scan) and every other skin: `coconut_palm_*`; leaflets: `coconut_palm_leaflets_*`.

### 88. Canary Island Date Palm — *Phoenix canariensis*
- **Form:** avenues and parks of every warm coast, 8–15 m. **The heaviest of the palms: a trunk of 60–90 cm**, straight, a little wider at the ground, covered from foot to crown with the
  **wide low diamonds** its leaves have left, 25–30 cm by 7–10 cm, cracked, row over row.
- **Pineapple:** under the crown the **cut feet of its last leaves stand close beside one another in their spiral**, half as thick again as the trunk, pale lens-shaped cuts outward, brown cloth between them (`stubs` in
  `src/core/palm-trunk.js`).
- **Leaves:** **a hundred and more at once, 4–6 m, stiff**, on short stalks: a globe that hardly lets the sky through, evenly arched to all sides, the lowest hanging. Leaflets 80–100 a side, 30–50 cm
  by 2–3 cm, folded up along their midrib, pointed, grey green.
- **Fruit:** among the leaves orange stalks a metre long that end in **brooms of orange strands, beaded with orange fruit of 2 cm** (`BROOMS` in `src/core/palm-fruit.js`).
- **Signature:** a pineapple on a diamond column, a green globe on that. Bark and every other skin: `canary_palm_*`; leaflets: `canary_palm_leaflets_*`.

### 89. Cuban Royal Palm — *Roystonea regia*
- **Form:** 15–25 m, never leaning. **A column like poured concrete**, 40–60 cm thick, pale grey, smooth, faintly ringed every 10–20 cm, wider at the ground and **swollen again somewhere
  below its middle**.
- **Shaft:** where the bark ends, all at once, **a green, glossy shaft of 1.5–2 m**, thickest at its foot: the sheaths of the leaves, rolled into one another (`shaft` in
  `src/core/palm-trunk.js`). A leaf falls whole with its sheath: no old feet, no dead leaves.
- **Leaves:** **15–18, 3–4.5 m**, the youngest a spear, the lowest hanging past the shaft. The leaflets, up to 0.8 m by 3–4 cm, stand off the midrib **in several planes: a plume, not a
  feather** (`planes` in `src/core/palm-leaves.js`).
- **Flowers and fruit:** out of the ring under the shaft, on the bare trunk, **three or four sheaves as thick as the trunk itself**, one after the other through the year: cream in flower, a thousand green
  fruit as small as peas, dark red ones, straw.
- **Signature:** concrete, then green lacquer, then plumes. Bark (a scan) and every other skin: `royal_palm_*`; leaflets: `royal_palm_leaflets_*`.

### 90. Queen Palm — *Syagrus romanzoffiana*
- **Form:** gardens and streets of mild coasts, 8–15 m. A **slender grey trunk of 25–40 cm, ringed every 5–15 cm**, almost straight.
- **Under the crown:** a **vase of old leaf feet**, pale tan straps as long as an arm, standing steeply round the trunk, brown fibre between them; a dead leaf or two hangs from it, straw
  coloured, along the trunk.
- **Leaves:** **about 15, 3.5–5 m**. They rise steeply out of the vase and arch right over. **Two hundred and more leaflets a side**, up to 0.8 m by 2.5 cm, in little groups and all planes, soft: each
  leaves the midrib, folds over within a hand's breadth and hangs.
- **Flowers and fruit:** between the leaves **wooden boats of a metre**, and under each a mop of cream strands; later **a body of five to seven hundred orange fruit of 2.5 cm**, hanging close to
  the trunk.
- **Signature:** a ragged vase, soft hanging plumes, one orange bunch. Bark (a scan) and every other skin: `queen_palm_*`; leaflets: `queen_palm_leaflets_*`.

### 91. Mexican Fan Palm — *Washingtonia robusta*
- **Form:** the tall thin palm of warm cities, wild in canyons of Baja California and Sonora, 15–25 m. **A mast of 25–30 cm from a swollen foot**, grey to red-brown, closely ringed; it runs out to a point
  inside the crown.
- **Leaves:** **35–40 at once, bright green fans of 1–1.2 m** on flat stalks as long as they are, whose orange margins carry hooked thorns. Some sixty segments, pleated, joined for half their length, their
  free ends hanging (`src/core/fan-fronds.js`). The youngest stand upright like paddles, the oldest hang below level.
- **Skirt:** dead leaves fold up and stay, tan, then grey, one over the other round the trunk. Cut in streets, **down to the ground in the wild** (*Skirt of dead leaves*, from none to all the way). Below it
  for a while the red-brown feet of older ones.
- **Flowers and fruit:** stalks of 2–2.5 m that arch out through the crown and hang; berries of 8 mm, black, packed along short strands; last year's stalks stay, bleached.
- **Signature:** a mast with a small round head and a beard. Bark (a scan): `mexican_fan_palm_bark_*`; everything else: `mexican_fan_palm_leaf_*`.

### 92. California Fan Palm — *Washingtonia filifera*
- **Form:** the oases of the Mojave and Colorado deserts, 9–15 m. **Half as tall as its sister and twice as thick: a red-brown column of 60–90 cm**, finely ringed.
- **Leaves:** **grey-green fans of 1.2–1.5 m, fifty segments** split past their middle, on stout stalks of 1.5 m, thorny in their lower half; an open crown one sees the stalks in. **White threads curl out of
  the splits**, even on old leaves.
- **Skirt:** **a haystack wider than the trunk by an arm on every side**, straw to grey, often to the ground.
- **Flowers and fruit:** stalks of 3 m and more, longer than the leaves, that hang out of the crown; black berries of 9 mm.
- **Signature:** a thick column in a hay coat, a loose grey-green head. Bark (a scan): `california_fan_palm_bark_*`; everything else: `california_fan_palm_leaf_*`.

### 93. Cabbage Palmetto — *Sabal palmetto*
- **Form:** coasts, swamps and streets from the Carolinas to Florida, 6–14 m. A trunk of 30–35 cm, leaning a little: **bare, grey and ringed, or latticed with old leaf feet**, broad straps split where the
  trunk grew behind them, each crossing its neighbours, a stump where they meet (`BASES`). *Old leaf bases* goes from one to the other.
- **Leaves:** **neither fan nor feather: the thornless stalk runs on into the blade as a midrib for half its length and bends down, and the blade folds over it like a tent** (`costa`). Blue-green, a yellow
  line on every fold, sixty segments, joined for half their length, their long tips and threads hanging.
- **Crown:** round and dense as a cabbage, the lowest leaves below level, a few brown ones among them.
- **Flowers and fruit:** **plumes of 2–2.5 m, cream, that hang out of the crown in early summer**; in autumn black shining berries of 11 mm on yellow strands.
- **Signature:** a ball of folded leaves on a lattice or a grey pole. Bark (a scan): `cabbage_palmetto_bark_*`; everything else: `cabbage_palmetto_leaf_*`.

### 94. Windmill Palm — *Trachycarpus fortunei*
- **Form:** mountains of China, gardens where it snows, 4–9 m. A slender trunk **wrapped from the ground to the crown in the coarse brown cloth of its leaf sheaths**, thicker toward the top; loose threads
  stand out of it, and the stumps of old stalks, upward (`FIBRE`).
- **Leaves:** **stiff, nearly full circles of 1.2 m on thin stalks, cut to their middle and deeper into some forty-five narrow segments**, folded deep, no two of the same length; dark green, the old ones yellow
  with dry tips. Dead ones hang below for a while.
- **Flowers and fruit:** between the leaves **short dense stalks, bright yellow in spring**; blue-black fruit of a centimetre, a bloom on them.
- **Signature:** a shaggy brown post, windmill sails on top. Bark (a scan of straw at the size of the fibre): `windmill_palm_bark_*`; everything else: `windmill_palm_leaf_*`.

### 95. Shiitake — *Lentinula edodes*
- **Form:** on fallen oaks, beeches and other hardwoods of eastern Asia, singly or a few together, and in rows on logs drilled for it. **A dull cap as wide as a palm on a tough, crooked, fibrous stalk** that comes out
  of the bark at a slant and then turns upward; the margin stays rolled in for long.
- **Colour:** red-brown to tan, **set with soft whitish flecks in rings**; in a dry wind **the skin splits into plates with the white flesh between them** (*Skin split by drought*).
- **Beneath:** white, crowded gills that end in a notch before the stalk and turn tan with age.
- **Signature:** the flecked, cracked cap. Its form: `src/core/mushrooms.js`; skins: `shiitake_*`.

### 14. Prickly Pear — *Opuntia* (bonus)
- **Form:** Low spreading shrubby **clump of flattened oval paddle pads (cladodes) chained edge-to-edge**, essentially no woody trunk. Genus 3–20 ft tall × 3–15 ft wide. *O. engelmannii* dense clumps to 3.5 m; *O. humifusa* ground mat ~6–12 in.
- **Growth:** **Chain-of-pads:** new pads bud from areoles along the **upper edge of older pads at varying angles** → branching chain (each pad a node). Params: from an old pad's top/edge areoles spawn 1–4 child pads, each rotated ±30–60° in/out of plane to fill volume; terminal *engelmannii* pads orient E–W to sun; pads pile/lean, mounding; oldest basal pads semi-woody. Pad sizes 10–40 cm × to 23 cm × ~2 cm.
- **Surface/spines:** Pads waxy **blue-green** glaucous (purpling under stress), regular **polka-dot grid of areoles**. **Two-part armament:** long spines (to 3 in, spreading down like a bird's-foot) **+ glochids** (tufts of tiny barbed bristles — the hazard). Prompt: *"waxy blue-green paddle, evenly dotted with areoles, each bearing a spreading bird's-foot cluster of pale yellow-white spines plus a fuzzy tuft of tiny barbed glochids."*
- **Foliage:** Pads ARE the foliage. Showy cup flowers 2–3 in (yellow/gold/orange/red/purple) on pad top edges; egg-shaped red-to-purple fruit ("tunas") on rims. Card: pad is base geometry (thick lens/paddle mesh, not a card); add instanced areole+spine clusters, edge flowers, edge tunas.
- **Signature:** Paddle pads chained edge-to-edge at varied angles (no trunk); areole polka-dot grid; dual armament; rim flowers; red-purple tunas.

---

## PART C — European urban trees

The species most mapped in OpenStreetMap's European street and park trees (SeedThree issue #23). Their textures are
cut from CC0 photographs of the real trees (`scripts/texture/recipes/`), their fruit built by hand
(`scripts/bake_tree_fruit.py`).

### 15. Norway Maple — *Acer platanoides*
- **Form:** 15–25 m (to 30); open-grown or street trees carry a **broad, very dense, rounded crown**, often wider than
  tall, on a **short clear trunk** (2–3 m) that divides into a few strong ascending limbs; the lowest limbs spread
  wide, so the dome comes down low. Dense shade. **Opposite** branching.
  Built after winter photographs: 13–17 m high and about as wide; the trunk goes out at a fifth of the height, nearly in one place, into three to five slender, steep stems over six to eight spreading limbs.
- **Bark:** grey-brown, **finely and shallowly fissured into regular interlacing ridges** (not plated, not deeply
  furrowed); lichen common on old trunks. Smooth grey on young stems.
- **Foliage:** large (10–18 cm across), wider than long, **five-lobed (sometimes seven)**, each lobe ending in a few
  **long, sharp, bristle-free points** (the sycamore maple's are blunt-toothed); thin; milky sap in the long petiole.
  Mid-green above, clear yellow in autumn.
- **Fruit:** samaras in pairs with **wings spread almost straight out (150–180°)**, each key about 4 cm, the nutlets
  **flat**; hanging in loose clusters on long stalks from June, green then brown.
- **Signature:** the dense rounded dome; pointed-toothed five-lobed leaves; near-horizontal samara pairs; finely
  interlacing grey-brown bark. Leaf, bark and samaras: `norway_maple_*`.

### 16. Sycamore Maple — *Acer pseudoplatanus*
- **Form:** 20–35 m; a stout trunk under a **broad, high, very dense dome**, its big limbs ascending before they
  spread. **Opposite** branching and leaves, each pair at right angles to the last.
  Built after photographs in winter and summer: 17–22 m high, nine tenths as wide; the trunk goes out at a third of the height into two or three steep stems, seven or eight limbs leave it below them.
- **Bark:** grey and smooth on young trees; on old trunks **flaking in small irregular plates** that leave
  pinkish-brown patches.
- **Foliage:** large (10–20 cm), five-lobed with **coarse, rounded teeth** (never the Norway maple's long points),
  dark green and leathery above, paler beneath; long reddish petiole.
- **Fruit:** keys in pairs whose wings **hang in a V (60–90°)**, the nutlets **globular**; many pairs along a
  drooping raceme; in summer the wings often **flush pink-red** toward their tips.
- **Signature:** the high dense dome; blunt-toothed leaves; V-winged keys in hanging racemes; flaking plated bark.
  Leaf, bark and keys: `sycamore_maple_*`.

### 17. Small-leaved Lime — *Tilia cordata*
- **Form:** 20–30 m; a **dense, rounded dome** of many ascending limbs, the lower branches arching out and down;
  zigzag twigs carry their leaves in **two flat ranks**, so the foliage hangs in layered sprays.
  Built after winter photographs: 15–20 m high, nine tenths as wide; the trunk goes out between a third and half of the height into two to four steep, sinuous stems; the long low limbs arch down and lift their ends.
- **Bark:** grey, split into a **network of long, flat ridges**; lichen common.
- **Foliage:** small (3–8 cm), **heart-shaped** with an abruptly pointed tip, finely toothed, dark green above.
- **Fruit:** small round, felted nutlets, **five to ten in a cyme** hanging beneath a pale, **strap-shaped bract**
  whose midrib the stalk is fused to for half its length.
- **Signature:** small heart-shaped leaves in flat sprays; bract-and-nutlet clusters. Leaf, bark and bracts:
  `small_leaved_lime_*`.

### 18. Common Lime — *Tilia × europaea*
- **Form:** 25–40 m, the tallest broadleaf in many European towns; a **tall, narrowly domed crown** on a long trunk
  often ringed with burrs and sprouts; the limbs climb steeply, the lower branches hang.
  Built after winter photographs: 21–26 m high, nearly nine tenths as wide where it stands free; the trunk goes out between a third and half of the height into two to four steep stems; the low limbs leave it nearly level, arch down and lift their ends.
- **Bark:** grey, in a network of shallow fissures, as the small-leaved lime's (its bark tile is shared).
- **Foliage:** broad, heart-shaped (6–12 cm), the base **oblique**, a short point; finely toothed; dull green.
- **Fruit:** downy, faintly ribbed nutlets, **about four to a cyme** beneath a long pale bract.
- **Signature:** height and the tall dome; larger heart-shaped leaves than the small-leaved lime. Leaf and bracts:
  `common_lime_*`.

### 19. English Oak — *Quercus robur*
- **Form:** 20–40 m; open-grown a **broad, irregular, spreading crown**, often as wide as tall, on a short massive
  trunk that divides into a few **heavy, kinked limbs**; the lowest reach out near-horizontally.
  Built after photographs of trees in the open: 16–21 m high and as wide or wider; the trunk goes out at a third of the height into three heavy limbs, four to six more leave it below, the lowest nearly level; all of them part three
  times on their way.
- **Bark:** grey-brown, **deeply fissured into long, rough, vertical plates**.
- **Foliage:** 7–14 cm, **four to six pairs of deep, rounded lobes**, two small **ear-lobes (auricles)** at the base,
  the stalk very short; crowded toward the shoot tips.
- **Fruit:** acorns about 2 cm, a third sunk in a **shallow cup of small pressed scales**, one to three together at
  the end of a **long stalk (3–8 cm)**, the "pedunculate" of its name.
- **Signature:** the broad, rugged crown on heavy limbs; round-lobed, auricled leaves; long-stalked acorns. Leaf,
  bark and acorns: `english_oak_*`.

### 20. Horse Chestnut — *Aesculus hippocastanum*
- **Form:** 20–30 m; a massive trunk under a **tall, broad, dense, rounded dome**; the limbs climb, the lower branches
  sweep down and turn up at their tips. **Opposite** branching.
  Built after winter photographs: 19–23 m high, nine tenths as wide; the trunk goes out between a quarter and nearly half of the height into two or three steep stems side by side; the limbs below them bow down and turn up at their ends.
- **Bark:** grey-brown, breaking into **scaly plates** that curl and flake on old trunks.
- **Foliage:** very large **palmate** leaves: **five to seven obovate, toothed leaflets** fanned from the top of a long
  stalk, crowded toward the shoot tips.
- **Flowers:** May: **upright candles of 20–30 cm at the tips of the leafy shoots, all over the outside of the crown**: fifty to a hundred frilled white
  flowers with long stamens, opening from below, **yellow at heart when young, crimson when older** (*Season*).
- **Fruit:** a leathery **green husk with short stout spines**, 5–6 cm, round one or two conkers; one or two hang from
  the old flower candle.
- **Signature:** the dense dome of big hand-shaped leaves; spiny husks. Leaf, bark and husks: `horse_chestnut_*`.

### 21. London Plane — *Platanus × hispanica* (also tagged *P. × acerifolia*, *P. × hybrida*)
- **Form:** 25–35 m, the great city street tree; a tall straight trunk under a **broad, high, irregular dome** of big
  limbs that climb, then arch out.
  Built after winter photographs: 22–29 m high, nine tenths as wide; a clear, stout trunk goes out at a third or two fifths of the height into three to five great, sinuous, steep stems, side by side; the long limbs below them reach out level and hang.
- **Bark:** famous for **flaking in jigsaw plates**, leaving a camouflage of grey-brown, olive and cream.
- **Foliage:** large (12–25 cm), **palmate, three to five pointed lobes** with a few big teeth, glossy above.
- **Fruit:** **balls of achenes** about 3 cm, usually **two strung on one long hanging stalk**, through the winter.
- **Signature:** the camouflage bark; maple-like leaves; hanging pairs of balls. Leaf, bark and balls:
  `london_plane_*`.

### 22. European Ash — *Fraxinus excelsior*
- **Form:** 20–35 m; a tall, **open, domed crown** that casts light shade; steeply ascending limbs whose branches dip and
  **turn up at their tips**. **Opposite** branching; stout grey twigs with **black buds**.
  Built after photographs in winter and summer: 22–28 m high, nearly nine tenths as wide; the trunk goes out at a third to two fifths of the height into two or three steep stems; every limb dips and turns up at its end.
- **Bark:** pale grey, smooth when young; later a **close network of interlacing ridges**.
- **Foliage:** **pinnate**, 20–35 cm, **nine to thirteen toothed, pointed leaflets**, crowded toward the shoot ends.
- **Fruit:** dense hanging bunches of **single-winged keys** that stay on into winter.
- **Signature:** the airy crown; long pinnate leaves; bunches of keys. Leaf, bark and keys: `european_ash_*`.

### 23. Walnut — *Juglans regia*
- **Form:** 15–25 m; a **broad, rounded, spreading crown** on a short trunk that divides low into big, twisting limbs.
  Built after photographs: 16–20 m high, a sixth wider than that; one short trunk goes out at a third of the height into two or three big, twisting limbs, five or six more leave it below, the lowest nearly level.
- **Bark:** silvery grey, smooth when young, later split by **deep vertical fissures**.
- **Foliage:** **pinnate**, 20–40 cm, **five to nine large, smooth-edged leaflets**, the terminal one biggest; aromatic.
  (The leaf card is composed from one photographed leaflet.)
- **Fruit:** a **smooth green husk** dotted with pale lenticels round the nut, one to three at a shoot's tip.
- **Signature:** the broad spreading crown; big smooth-edged pinnate leaves; green husks. Leaf, bark and husks:
  `walnut_*`.

### 24. Olive — *Olea europaea*
- **Form:** 6–15 m; a **broad, rounded, dense crown of silvery grey-green** on a short, thick trunk that **twists,
  splits and hollows** with age, often dividing low into several stems. Mediterranean (the arid biome here).
- **Bark:** grey, cracked into small rough plates.
- **Foliage:** small (4–10 cm), **narrow, lanceolate, leathery**, grey-green above, silvery beneath, **in opposite
  pairs** on fine shoots. (The leaf card is a shoot composed from one photographed leaf.)
- **Fruit:** the olive, an **ovoid drupe about 2 cm**, green ripening through violet to black.
- **Signature:** the silvery crown on a gnarled trunk. Leaf, bark and drupes: `olive_*`.

## Consolidated Parameter Tables

### Trees
| Species | Height (typ.) | Spread | Crown | Leaf arr. | Growth form | Branch angle | Signature |
|---|---|---|---|---|---|---|---|
| White oak | 24–30 m | ~80 ft | broad rounded/irregular | alternate | decurrent, spreading | ~60–90° | rounded lobes + pale flaky bark |
| N. red oak | 18–27 m | 60–75 ft | round, symmetrical | alternate | excurrent→decurrent | ~70–90° | bristle lobes + striped "ski-track" bark |
| Red maple | 12–21 m | 30–50 ft | oval→rounded | **opposite** | ascending | ~30–60° | red flowers/samaras/twigs, opposite |
| Silver maple | 18–28 m | 45–70 ft | broad, rounded, loose | **opposite** | decurrent, forks low | low limbs ~level, twigs hang, tips up | deep-cut leaves, white beneath + shaggy plates |
| Tulip poplar | 30–46 m (forest) | 35–50 ft | oval, high & small | alternate | **excurrent, ~66% clear bole** | upsweeping | straight bole + 4-lobed leaf + tulip flower |
| Loblolly pine | 18–30 m | 20–40 ft | pyramidal→high round | 3-needle fascicles | excurrent, **whorled, self-pruning** | droop/upsweep | bare pole + tufted crown, needles in 3s |
| E. redcedar | 9–15 m | 10–20 ft | columnar/conical | scale + awl | excurrent, dense twiggy | ascending fine | fibrous shredding bark + blue berries |
| Sycamore | 23–30 m (to 120+) | 75–100 ft | broad, open, irregular | alternate | decurrent, forks low | wide, crooked | white camo bark + single buttonball |
| Dogwood | 4.6–9 m | 15–30 ft | flat-topped, tiered | **opposite** | decurrent, **horizontal tiers** | ~horizontal, tips up | tiers + 4-bract flowers + alligator bark |
| American beech | 15–25 m | 50–80 ft | broad, dense, rounded | alternate, two-ranked | decurrent, forks low | low limbs ~level, upper ~40° | smooth silver bark + level leaf shelves |
| Eastern redbud | 5–9 m | 20–35 ft | broad, rounded or flat-topped | alternate, two-ranked | decurrent, forks low into leaning stems | low limbs ~level, upper ~50° | pink flowers on bare old wood + hanging heart leaves + flat pods |
| Pawpaw | 4–9 m | 10–15 ft | narrow to pyramidal | alternate, two-ranked | excurrent, many stems in a patch | low limbs ~20° up, upper ~50° | huge hanging leaves like shingles + oblong green fruit |

### Desert plants
| Species | Height | Key counts | Segment / organ | Palette / signature |
|---|---|---|---|---|
| Saguaro | 9–12 m (to 52 ft) | arms 0–25+ (rec. 78); ribs 12–30 | arm = out-down then up; areoles every 1 in | blue-green fluted column, spine rows, U-arms |
| Joshua tree | 6–12 m (to 70 ft) | ~2 children/fork; leaves 15–35 cm | fork at 3–9 ft, internode 0.6–0.9 m; rosette/tip | shaggy angular candelabra + spiky leaf-balls |
| Cholla (teddy bear) | 0.3–1.5 m | 6–8 spines/areole | joints 4–18 cm × 2–4 cm, detachable | golden backlit fuzzy spine halo, jointed chain |
| Soaptree yucca | 3–4.5 m (to 30 ft) | 1–7 arms; ~50–100+ blades/head | leaf 25–95 cm × 0.2–1.3 cm; stalk 1–2 m | spiky ball rosette + shaggy trunk + white spike |
| Ocotillo | 3–6 m | 6–100 canes (mode 40–75) | cane 2–6 m, base Ø 5–6 cm; spines to 4 cm | funnel of thorny gray wands, red-orange tips |
| Prickly pear | 0.9–3.5 m clump | 1–4 buds/pad; recursive chain | pads 10–40 cm × to 23 cm × 2 cm | blue-green paddles + spines/glochids + red tunas |

### Confidence notes
- Saguaro arm onset is climate-dependent (50–70 yr wet / 75–100 yr dry) — treat as a range keyed to ~10 ft trunk height.
- Soaptree-yucca per-rosette leaf count (~50–100+) is a modeling estimate, not published.
- Two most design-critical texture callouts among trees: **sycamore white camo exfoliating bark** and **red oak shiny vertical "ski-track" striping**; among desert species: **cholla backlit golden spine halo** and **saguaro evenly-spaced spine rows on accordion ribs**.
