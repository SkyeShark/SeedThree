# Forests to the horizon

*Environment → Forest to the horizon* (temperate biome) replaces the 64-tree grove with a
forest of a species mix planted out to a rim kilometres away, on extended hills, drawn in
bands by distance from the camera:

| band | from the camera | drawn as |
|---|---|---|
| near | to each species' switch (its framed billboard distance, at most 95 m) | the species' LOD2 rung, one instance per tree |
| grow-in | switch → switch × 1.25 | LOD2 still drawn; the impostor grows in over it, opaque, from its densest texels outward, at LOD2's density easing to LOD0's |
| impostor | → 550 m | every tree's multi-view impostor (step 2) |
| sparse | 550 → 850 m | trees of rank < 0.32 stay and widen (×1.75 across, ×1.1 up); every other tree leaves at its own distance in the band, dissolving over ±14 m |
| far | 850 → 1500 m | the survivors |
| shell | 1350 → 2050 m | the ground under forest rises to the canopy height and wears crowns seen from above; the survivors leave one by one between 1500 and 1850 m |
| horizon | → 6.4 km | the canopy shell alone, under aerial haze |

The band layout follows [vuyp/horizon-drive](https://github.com/vuyp/horizon-drive) (MIT):
a sparse subset kept between 700 and 900 m that widens to keep the canopy closed, a far fade,
a canopy that rises over 0.82-1.12 of the tree range. SeedThree's own code, its numbers
measured here. Code: `core/forest-scatter.js` (the scatter, the canopy field, the band math),
`core/horizon-terrain.js` (the extended world), `core/canopy-shell.js` (the crown tile and the
shell), `core/horizon-forest.js` (the buckets, the rebin, building a forest), the band variant of
`core/impostor-material.js`, `species/mixes.js` (the mixes). The headless API builds the same
forest: `buildHorizonForest()` (see `src/api/README.md`).

## The world

`makeHorizonSampler(seed)` keeps the hero's terrain exactly inside 220 m (the default scene's
hills, meadow and grove ground), lets its small hills (a ~17 m wavelength) settle to their
mean level by 400 m, and raises a macro relief of three value-noise octaves (1.5 km, 750 m,
375 m; ±115 m) from 320 m, full by ~1.6 km. Around the hero's 560 m plane, five square rings
reach ±6.4 km with cells of 4, 8, 16, 32 and 64 m (eight chunks each, frustum-culled; 512 312
triangles and 13.0 MB of buffers in all); each ring's outer vertices that fall between the next ring's are snapped
onto its edge (no T-junction cracks), and the first ring reaches one cell under the hero plane
with its inner row sunk 2.5 m (a skirt where 1.75 m and 4 m cells meet). `horizonGrids()`
mirrors that mesh, so a tree stands on the height that is drawn under it, not on the function
the mesh samples. The haze becomes aerial perspective (1 − e^(−d/5.5 km), denser low down)
with a wall at 80-95 % of the rim; the camera's far plane goes to 9 km, and the sky dome and
the sun follow the camera.

**Cover.** Forest stands come from a 420 m fbm (~60 % of the land), times a ragged clearing
round the hero (~42 m, a 55 m feather) and the slope a tree tolerates (from the drawn surface).
Under forest the rock gives way to forest floor, on the hero plane too.

## The scatter, the field and the mixes

**Mixes** (`species/mixes.js`): broadleaf = white oak 0.34, red maple 0.26, tulip poplar 0.2,
sweetgum 0.2; conifer = Douglas fir 0.45, ponderosa pine 0.3, loblolly pine 0.25. Each species
is grown from its defaults and baked once for the forest: its own branch cards (never the
hero's cached set: a second tree placed from it would rewrite the hero's per-card wind
buffers), its tree, its impostor (bake worker) calibrated against its LOD2 at the forest's
switch distance, and its crown measured from above: the radius holding 85 % of the covered
texels of its impostor's top view (a bounding box overstates conifers: a few long lower
limbs set its width; Douglas fir 7.7 m from above against 12.5 m by its box).

**The scatter** is a jittered grid (cell = 1.5 crown radii × the mean scale: 8.4 m broadleaf,
10.6 m conifer): a cell holds a tree when its hash falls under the cover there, so stands thin
toward their edges. Species come from the mix weights re-weighted by one patch noise per
species (stands of one species), scale 0.75-1.15, a random yaw and a rank, all pure functions
of (seed, cell). 474 133 broadleaf and 299 881 conifer trees over the planted ±4 km square,
kept per 128 m tile, rank-sorted, so a tile's sparse subset is a prefix.

**The canopy field** is built from those trees: per 16 m cell, the crown area of the trees in
it (splatted bilinearly) gives the coverage (1 − e^(−1.6 · area / cell area)), their
area-weighted crown tops the canopy height, and each species' area its share; past the
planted square the same cover and species functions give the expected values (the two agree
across the square's edge within 0.12 of coverage; `test/horizon-forest.test.js`). The shell
reads it, so its edges are the forest's edges: the stands and clearings of the shell and of
the trees line up (`fin_*_bounds_*`, `dbg3_*_shelldbg_*` stills).

## The bands at runtime

- **near**: each species' LOD2 rung, its bark and its card sets merged into one geometry per
  set with the per-card wind data moved into the vertices (the card's sway weight, its
  thickness, the vertex's height above the card's anchor), instanced once per tree with the
  tree's base, canopy origin and wind heading: a rebin writes one matrix per tree, not one per
  card. The look is the grove's forest-card twin (per-tree canopy dome, `groveTint`, the
  crown-sphere sun share past the shadow map, below). Triangles per tree = the species' LOD2.
- **impostors**, two buckets per species: within 100 m of the origin (the shadow map's reach)
  the full step-2 material, casting and receiving; past it a variant without per-pixel depth or
  received shadow. Both carry the bands in the vertex stage, from the tree's rank and its
  distance to the *view* camera (a uniform, so the sun's shadow pass thins the same trees):
  survivors widen about the crown's centre (the quad and its picture stretch; the picture's
  rays stay the unwidened tree's), leavers and the last survivors dissolve through the
  impostor's own per-texel alpha test (their texels leave one by one, attached to the tree, no
  screen-space pattern), a gone tree's quad collapses.
- **cheaper impostor fill** (forest buckets only): the quad shrinks to the union of its three
  views' covered rectangles (`frameCoverRects`, baked per view from the atlas), plus a margin for
  the depth parallax (views ≤ ~12° apart shift a texel by ≤ 0.21 R); and a first, cheap discard
  tests the three views' coverage at mip 4 (a texel = 1/8 of a view) before the picked view's
  three fetches (depth, then albedo and normal at the parallax-corrected point). Neither changes
  the picture (mean |ΔRGB| 1.2 over the frame, the clouds' drift).
- **rebins**: the near set when the camera has moved 6 m (0.3-0.9 ms: the tiles within the
  largest switch distance); the impostor buckets from 0.85 x 160 m of travel on (every tree
  the bands can still draw, nearest tiles first: 4-8 ms of work in all). That rebuild is a job
  of about 1 ms a frame (`farBudgetMs`, `farLead`) that fills each bucket's hidden BACK copy and
  flags each chunk it writes for upload, so the instance data reaches the GPU over the job's
  frames; its commit only swaps the front and back counts. Done in one frame, the ~1.5 MB upload
  stalled the page about 15 ms (a 27 ms frame at 4K, about every 160 m of a flight). A back copy
  is shown, at count 0, only while a rebuild fills it: idle, it would cost the renderer a pass
  over it every frame. If the camera passes the full 160 m first, the job finishes at once.
  An impostor grows in from its switch while
  the near bucket draws its LOD2 tree out to the end of the window plus that 6 m, so a tree
  never has neither.
- **the shell** (`applyCanopyShell`): the far terrain's vertex stage reads the field and lifts
  each vertex by canopy height × 0.92 × coverage × fade (smoothstep over 1350-2050 m from the
  view camera). The fragment samples the crown tile twice (a second rotation and scale, the two
  crossing at the taller crown over patches a few hundred metres across) and blends it over the
  ground where the canopy covers, the crowns coming first, then closing over the gaps.
- **the crown tile** (`bakeCanopyTexture`, CPU, 190-225 ms): 16 × 16 cells of the scatter's
  spacing (135-170 m), each a tree of the mix (its shares, scales, yaws) drawn from its
  impostor's top view, the highest crown surface winning per texel, wrapping at the edges;
  512² RGBA8 albedo + coverage and normal / height / translucency, with step 1's
  coverage-preserving chains (the tile's crown share, 0.82 broadleaf, 0.67 conifer, holds at
  every level).

**Matching the trees it replaces.** The shell was measured against the forest it stands in for
(the shell off and every survivor kept out to the rim), from 70, 240 and 600 m above the hero,
toward, away from and across the sun, over the rows between the last trees and a kilometre past
the shell's end. Three things made it match: crowns lit like the impostors' (their sky sheen:
the mix's own foliage roughness; their translucency: three's `MeshSSSNodeMaterial` has no
`is…` flag, and the shell's thickness had silently never been set; at grazing angles the
crown normal tips toward the camera, as the camera-facing side of a dome does); gaps that show
what the trees' gaps show (the shaded forest floor, not a dark understory); and gaps that
close with the angle: a line of sight at elevation θ crosses ~1/sin θ canopy layers, so a top
view's open share p stays open only p^(1/sin θ − 1) of the time. Luminance shell / trees:

| | toward the sun | away | across |
|---|---|---|---|
| broadleaf, 70 / 240 / 600 m | 1.002 / 1.010 / 1.034 | 1.000 / 0.991 / 0.995 | 1.002 / 1.016 / 1.017 |
| conifer, 70 / 240 / 600 m | 0.991 / 1.002 / 1.015 | 0.999 / 1.003 / 1.009 | 1.000 / 1.011 / 1.015 |

(mean |ΔRGB| 0.7-5.8 of 255; before the three fixes the shell was a dark, flat band.)

**Light past the shadow map.** The sun's shadow map stays on the hero (±74 m). Past it no tree
has its own crown's shadow, so the sun's whole term on it (diffuse, specular and translucency;
the sky untouched) is scaled by the share of the crown the sun reaches, from where the point sits
in a sphere about the crown's centre along the sun's direction: 0.8 on the sun's side down to a
floor on the far side set by the species' crown opacity from its bake (0.08 the densest crowns,
0.25 the sparsest; `FarLitSSSMaterial`, `farSunShare`, `farCrown`). The impostors and the near
bucket's LOD2 cards take the same sphere, so a tree keeps its light across the switch; the shell
takes it on its crown normals. Calibrated against LOD0 under its real shadow (the tree moved past
the map, the same camera): within 0.92–1.21 of it front- and back-lit, where step 3's term (the
albedo dimmed by a sun-facing factor, the specular and translucency left whole) read 1.2–1.8×,
and the near LOD2 crowns toward the sun flashed white at the end of the broadleaf pan
(`foliage-materials.md`, *The look against LOD0*). The forest floor between the trees loses half
its sun under a closed canopy (the field's coverage here and a crown's height toward the sun: a
coarse top-down light field). The hero plane takes that floor shade as a vertex attribute
(`floorShadeAttribute`): its 5-way rock blend already holds all 16 of WebGPU's samplers.

## Costs

Measured in headless Chrome (WebGPU) on an RTX 5090 laptop, 1280 × 720, MSAA 4×. GPU time is
the sum of one frame's passes (timestamp queries); "submit" is the frame interval with the
GPU queue drained every 10 frames.

| GPU ms per frame | hero | pan | high (140 m up) | inside a stand |
|---|---|---|---|---|
| default scene (grove) | 1.38 | 1.12 | 1.18 | |
| broadleaf | 3.07 | 3.11 | 3.60 | 3.23 |
| broadleaf, shell off | 3.06 | 3.10 | 3.62 | 3.20 |
| broadleaf, brute force | 3.38 | 3.93 | 5.19 | |
| conifer | 3.39 | 3.61 | 4.49 | 3.94 |
| conifer, shell off | 3.42 | 3.60 | 4.47 | 3.94 |
| conifer, brute force | 3.97 | 4.52 | 6.04 | |

*Brute force*: every tree an impostor out to the planted square's edge (no sparse band, no far
fade, no shell): 474 k / 300 k instances instead of 65 k / 42 k. The canopy shell costs nothing
measurable (±0.03 ms, within the ±0.15 ms a build varies between runs). Where the time goes
(hero / pan / high): the impostors 1.16 / 1.23 / 2.67 ms broadleaf, 1.41 / 1.32 / 3.56 ms
conifer; the LOD2 trees 0.79 / 1.10 / 0 ms broadleaf (391 / 422 / 0 trees), 0.90 / 1.20 / 0 ms
conifer (258 / 272 / 0); the far terrain 0.00-0.11 ms. The impostors' cost is fill (shrinking
every quad to a speck leaves 0.03 ms of vertex work): the trimmed quads and the cheap first
discard took 14-34 % and 18-20 % off it. Submit: 0.57-0.65 ms default, 1.08-1.43 ms with the
forest.

**Step 4** (the impostors matched to LOD0: one view per pixel, the per-texel alpha test, the
crown-sphere sun share) made the frame lighter, not heavier. Back to back, the loop paused, each
frame's passes timed after advancing the node frame (median of three blocks of 25 frames), HEAD
2b89f41 → step 4, GPU ms per frame (the impostors' share in brackets, from hiding them):

| | hero | pan | high (140 m up) | inside a stand |
|---|---|---|---|---|
| broadleaf | 2.89 (1.17) → 2.75 (1.01) | 2.95 (1.26) → 2.77 (1.06) | 3.44 (2.64) → 3.06 (2.23) | 3.21 (2.24) → 2.87 (1.92) |
| conifer | 3.25 (1.42) → 3.21 (1.16) | 3.47 (1.59) → 3.37 (1.45) | 4.35 (3.53) → 4.17 (3.35) | 3.91 (3.09) → 3.76 (2.89) |

(This rig reads up to 0.2 ms under the table above for the same scene; the near LOD2 trees'
share is unchanged within the runs' noise, 0.25-1.18 ms where they are drawn.)

**Build** (a mode switch, behind the loading overlay; the wall time includes the hero's own
rebuild and far-LOD re-bake): 12.1 s broadleaf, 11.3 s conifer. Per species: branch cards
510-670 ms, tree 13-28 ms, impostor on the worker 540-860 ms, calibration 135-170 ms. On the
CPU: grids 50 ms, scatter 140-190 ms, field 120-140 ms, crown tile 190-225 ms (610-740 ms in
all); materials and meshes 140-150 ms. Kept across species switches and mixes while the mode is
on. Rebins in flight: the near set 0.3-0.9 ms; the impostor buckets about 1 ms a frame over a
few frames. A 30 s flight at 30 m/s over the conifer mix (RTX 5090 laptop, headless Chrome,
uncapped), one-frame rebuild against the spread one: at 3840x2160 the median 76 / 74 fps, the
1 % low 48 / 57 fps, p99 18.4 / 15.4 ms and 3 / 0 hitches (frames over twice the median); at
1920x1080 the median 141 / 141 fps, the 1 % low 76 / 82 fps and 5 / 2 hitches (the two left
are garbage collections).

**Memory** (GPU textures and buffers created by the mode, JS heap): broadleaf +346 MB, +60 MB,
+307 MB; conifer +306 MB, +52 MB, +252 MB. Per species about 24 MiB of impostor atlas, 17 MB of
cards and its bark maps; the forest-only species' leaf atlases are released on the GPU after
their bakes (the forest never draws them). The shell itself: 7.6 MB (the crown tile 2.8 MB, the
field 4.9 MB); the far terrain rings 13.0 MB of buffers.

**Triangles per rung** (the app's count, desktop ladder): unchanged for every species of both
mixes; the forest's near rung is exactly the species' LOD2.

| | LOD0 | LOD1 | LOD2 | far |
|---|---|---|---|---|
| white oak | 56 208 | 28 104 | 8 108 | 2 |
| red maple | 34 044 | 17 320 | 4 828 | 2 |
| tulip poplar | 36 624 | 18 648 | 5 110 | 2 |
| sweetgum | 43 648 | 22 312 | 6 016 | 2 |
| Douglas fir | 45 264 | 27 124 | 6 894 | 2 |
| ponderosa pine | 34 928 | 21 980 | 5 112 | 2 |
| loblolly pine | 28 816 | 17 524 | 4 402 | 2 |

With the mode off the scene is the step-2 scene: the default views render pixel-identical to
it (wind stilled).

## Seen in motion

A slow pan from 60 m over the hero's clearing to the horizon and a flyover from under the
canopy out over the forest, for both mixes (the review's `horizon_*_pan.mp4`,
`horizon_*_flyover.mp4`, and a band-coloured flyover). Over the high part of each flyover no
40 × 40 block of any frame changes by more than 2.3× its row's median (rows move alike with the
camera, so a tree popping in or out would stand far above them); the large changes are the
near crowns the camera climbs through.

Re-rendered for step 4 (the same paths): the white flash of the near crowns at the end of the
broadleaf pan is gone (they stay green; a few sunlit tops read pale green). Frame to frame, the
worst 40 × 40 block over the frame's median block: broadleaf pan median 4.8 / max 10.2, flyover
4.9 / 14.6; conifer pan 3.9 / 7.2, flyover 4.7 / 11.2. Each worst run is consecutive frames at the
frame's lower edge, where the nearest crowns move fastest, not a single frame (step 3's flyovers
peaked at 130 and 190 for one frame each). The medians are higher than step 3's (1.6-3.3): the
crowns are a speckle of whole pixels now, as LOD0's leaves are, and a moving speckle changes more
pixels than step 3's blended, smoother crowns did.

## Limits

- **The LOD2 → impostor step**: since step 4 the impostor grows in at LOD2's density and eases
  to LOD0's over the window, but LOD2's own luminance departs from LOD0's (the white oak's 1.24×,
  the red maple's 1.14×), so the broadleaf crowns still darken a little as they grow in.
- **Cost**: +1.5 to +3.1 ms of GPU over the default scene at 720p on a high-end laptop GPU, most
  of it the impostors' per-pixel work under overdraw (since step 4 one view's three fetches after
  the three coarse ones); a cheaper far impostor (fewer views, no parallax past a distance) is the
  next lever.
- **The skyline beyond the last trees is the shell's**: individual tree tops end at 1.85 km.
- The hero plane takes the floor shade but not the shell (its sampler budget): a camera flown
  farther than ~1 km from the hero, looking back, would see the hero plane unraised inside the
  shell's band.
- The shadow map stays on the hero; everything past ±74 m is lit by the crown-sphere sun share
  and the shell's and floor's analytic terms: back-lit broadleaf crowns out there read up to
  ~1.2× LOD0 under its real shadow. The clouds stay over the hero. Temperate only (a desert
  species shows the grove); a SPOM hero plane gets no floor shade.
- Not tested: the WebGL2 fallback, and `buildHorizonForest` under eidoverse's Deno engine.
