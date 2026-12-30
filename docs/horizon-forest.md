# Forests to the horizon

*Environment → Forest to the horizon* (temperate biome) replaces the 64-tree grove with a
forest of a species mix planted out to a rim kilometres away, on extended hills, drawn in
bands by distance from the camera:

| band | from the camera | drawn as |
|---|---|---|
| near | to each species' switch (its framed billboard distance, at most 95 m) | the species' LOD2 rung, one instance per tree |
| grow-in | switch → switch × 1.25 | LOD2 still drawn; the impostor grows in over it, opaque, from its densest texels outward, at LOD2's density easing to LOD0's |
| impostor | → 550 m | every tree's multi-view impostor |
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
sweetgum 0.2; conifer = Douglas fir 0.45, ponderosa pine 0.3, loblolly pine 0.25; eastern = tulip
poplar 0.32, American beech 0.26, white oak 0.24, red maple 0.18; riverside = silver maple 0.34, American
sycamore 0.3, black walnut 0.18, red maple 0.18; european = English oak 0.34, European ash 0.26, small-leaved
lime 0.2, sycamore maple 0.2; northern = paper birch 0.42, quaking aspen 0.36, northern red oak 0.22. Each species
is grown from its defaults and baked once for the forest: its own branch cards (never the
hero's cached set: a second tree placed from it would rewrite the hero's per-card wind
buffers), its tree, its impostor (bake worker) calibrated against its LOD2 at the forest's
switch distance, and its crown measured from above: the radius holding 85 % of the covered
texels of its impostor's top view (a bounding box overstates conifers: a few long lower
limbs set its width; Douglas fir 9.0 m from above against 11.7 m by its box).

**The scatter** is a jittered grid (cell = 1.5 crown radii × the mean scale: 9.6 m broadleaf,
11.8 m conifer): a cell holds a tree when its hash falls under the cover there, so stands thin
toward their edges. Species come from the mix weights re-weighted by one patch noise per
species (stands of one species), scale 0.75-1.15, a random yaw and a rank, all pure functions
of (seed, cell). 365 382 broadleaf and 242 142 conifer trees over the planted ±4 km square,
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
  A twig's crossed pair of cards stands as a pair only within 40 m of the view camera: over
  40-50 m the second view dissolves through its alpha cut, and past 50 m its quads collapse in
  the vertex stage (no fill) while the remaining view keeps every angle, as a lone card does.
  Against pairs at every distance (the same forest, loop paused, 720p) this takes the near
  trees from 3.39 to 2.04 ms at the hero camera and 4.08 to 2.77 ms at the pan one (broadleaf;
  conifer 3.94 → 2.46 and 4.73 → 3.20 ms): 1.35-1.63 ms off the frame.
- **impostors**, two buckets per species: within 100 m of the origin (the shadow map's reach)
  the full impostor material, casting and receiving; past it a variant without per-pixel depth or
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
- **rebins**: the near set when the camera has moved 6 m (0.4-1.2 ms: the tiles within the
  largest switch distance); the impostor buckets from 0.85 x 160 m of travel on (every tree
  the bands can still draw, nearest tiles first: 3-6 ms of work in all). That rebuild is a job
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
- **the crown tile** (`bakeCanopyTexture`, CPU, 175-230 ms): 16 × 16 cells of the scatter's
  spacing (155-190 m), each a tree of the mix (its shares, scales, yaws) drawn from its
  impostor's top view, the highest crown surface winning per texel, wrapping at the edges;
  512² RGBA8 albedo + coverage and normal / height / translucency, with the
  coverage-preserving chains (the tile's crown share, 0.84 broadleaf, 0.79 conifer, holds at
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
the map, the same camera): within 0.92–1.21 of it front- and back-lit, where a term that dimmed
only the albedo by a sun-facing factor (leaving the specular and translucency whole) read 1.2–1.8×
and made the near LOD2 crowns toward the sun glow white (`foliage-materials.md`, *Matching LOD0*). The forest floor between the trees loses half
its sun under a closed canopy (the field's coverage here and a crown's height toward the sun: a
coarse top-down light field). The hero plane takes that floor shade as a vertex attribute
(`floorShadeAttribute`): its 5-way rock blend already holds all 16 of WebGPU's samplers.

## Costs

Measured in headless Chrome (WebGPU) on an RTX 5090 laptop, 1280 × 720, MSAA 4×. GPU time is
the sum of one frame's passes (timestamp queries); "submit" is the frame interval with the
GPU queue drained every 10 frames.

| GPU ms per frame | hero | pan | high (140 m up) | inside a stand |
|---|---|---|---|---|
| default scene (grove) | 2.07 | 1.97 | 1.01 | |
| broadleaf | 3.61 | 4.12 | 2.67 | 2.85 |
| broadleaf, shell off | 3.61 | 3.91 | 2.63 | 2.77 |
| broadleaf, brute force | 4.11 | 4.69 | 3.88 | |
| conifer | 4.50 | 4.96 | 3.36 | 3.55 |
| conifer, shell off | 4.62 | 4.91 | 3.37 | 3.55 |
| conifer, brute force | 4.70 | 5.79 | 5.13 | |

*Brute force*: every tree an impostor out to the planted square's edge (no sparse band, no far
fade, no shell): 365 k / 242 k instances instead of 50 k / 34 k. The canopy shell's cost is
within the noise (shell off -0.21 to +0.12 ms; one view varies by up to 0.16 ms between two
builds). Where the time goes
(hero / pan / high): the near LOD2 trees 1.59 / 2.49 / 0 ms broadleaf (310 / 333 / 0 trees),
2.47 / 3.34 / 0 ms conifer (212 / 217 / 0), the largest share wherever they are drawn (their twig
cards stand as crossed pairs, two views of each twig); the impostors 0.75 / 0.93 / 1.76 ms
broadleaf, 0.82 / 1.30 / 2.52 ms conifer; the far terrain within ±0.2 ms. The impostors' cost is
fill (shrinking every quad to a speck leaves 0.03 ms of vertex work): the trimmed quads and the
cheap first discard took 14-34 % and 18-20 % off it. Submit: 0.65-0.82 ms default, 1.45-1.75 ms
with the forest.

With the impostors as they are (one view per pixel, the per-texel alpha test, the crown-sphere
sun share), timed back to back with the loop paused, each frame's passes timed after advancing the
node frame (median of three blocks of 25 frames), GPU ms per frame (the impostors' share in
brackets, from hiding them):

| | hero | pan | high (140 m up) | inside a stand |
|---|---|---|---|---|
| broadleaf | 3.60 (1.05) | 4.29 (1.23) | 2.58 (1.75) | 2.84 (1.43) |
| conifer | 4.49 (0.88) | 4.97 (1.06) | 3.36 (2.53) | 3.57 (2.07) |

(This way of timing reads within 0.17 ms of the table above for the same scene; the near LOD2
trees take 0.95-3.20 ms where they are drawn.)

**Build** (a mode switch, behind the loading overlay; the wall time includes the hero's own
rebuild and far-LOD re-bake): 23.9 s broadleaf, 18.4 s conifer. Per species: branch cards
0.9-1.4 s (each twig baked from two sides, with the leaves' thickness), tree 29-42 ms, impostor
on the worker 610-827 ms, calibration 724-1337 ms (the density, then the tone under the scene's
light). These were timed before the card rung got its own tone, which a species' first build
now adds: 1.2-2.8 s for the broadleaf mix's four, 1.2-2.5 s for the conifers' three
(`foliage-materials.md`, *Card tone at the switch*). On the CPU: grids 54-64 ms, scatter 161-274 ms, field 138-167 ms, crown tile 164-199 ms
(554-670 ms in all); materials and meshes 151-169 ms.
Kept across species switches and mixes while the mode is on. Rebins in flight: the near set
0.5-1.2 ms; the impostor buckets about 1 ms a frame over a few frames. A 30 s flight at 30 m/s
(RTX 5090 laptop, headless Chrome, uncapped), conifer mix: at 3840x2160 the median 78.7 fps,
the 1 % low 53 fps, p99 16.5 ms, one frame over twice the median (26.5 ms, a few frames into an
impostor bucket rebuild; the page records no work in it: the main thread waits outside it, on
the GPU process or the compositor); at 1920x1080 the median 154 fps, the 1 % low 89 fps, p99
9.7 ms and 5 frames over twice the median (13-25 ms: one a 24.5 ms callback, four with no work
recorded in the page). The broadleaf mix at 3840x2160: the median 89.3 fps, the 1 % low 48 fps,
p99 17.6 ms.

**Memory** (GPU textures and buffers created by the mode, JS heap): broadleaf +418 MB, +90 MB,
+410 MB; conifer +343 MB, +74 MB, +308 MB. Per species about 24 MiB of impostor atlas; the
broadleaf mix's twig-card maps 130 MB in all (98 maps of 512²); the forest-only species' leaf
atlases are released on the GPU after their bakes (the forest never draws them). The shell
itself: 7.6 MB (the crown tile 2.8 MB, the field 4.9 MB); the far terrain rings 13.0 MB of
buffers.

**Triangles per rung** (the app's count, desktop ladder, seed 1): unchanged for every species of both
mixes; the forest's near rung is exactly the species' LOD2.

| | LOD0 | LOD1 | LOD2 | far |
|---|---|---|---|---|
| white oak | 56 568 | 28 300 | 8 752 | 2 |
| red maple | 51 632 | 25 816 | 7 734 | 2 |
| tulip poplar | 60 308 | 30 172 | 9 020 | 2 |
| sweetgum | 47 740 | 23 924 | 7 260 | 2 |
| Douglas fir | 55 848 | 27 996 | 9 234 | 2 |
| ponderosa pine | 47 882 | 23 928 | 7 076 | 2 |
| loblolly pine | 41 462 | 20 718 | 6 376 | 2 |

With the mode off nothing changes: the default views render pixel-identical to the scene without
the mode (wind stilled).

## Seen in motion

Checked frame by frame on a slow pan from 60 m over the hero's clearing to the horizon and a
flyover from under the canopy out over the forest, for both mixes. Frame to frame, the worst
40 × 40 block over the frame's median block: broadleaf pan median 4.8 / max 10.2, flyover 4.9 /
14.6; conifer pan 3.9 / 7.2, flyover 4.7 / 11.2. Each worst run is consecutive frames at the
frame's lower edge, where the nearest crowns move fastest, never a single frame, so no tree pops
in or out. The crowns are a speckle of whole pixels, as LOD0's leaves are, and a moving speckle
changes more pixels from frame to frame than a blended crown would.

## Limits

- **The LOD2 → impostor step**: the impostor grows in at LOD2's density and eases to LOD0's
  over the window, at LOD2's tone under the scene's light (each species' impostor calibrated
  against its near rung at the forest's switch: `foliage-materials.md`, *Tone at the switch*;
  the near rung's cards, merged here, carry their own tone against LOD0's leaves, *Card tone at
  the switch*).
  Past the shadow map (the far bucket) the tone stays 1 and the crown-sphere sun share stands in
  for the crown's own shadow (back-lit broadleaf crowns there up to ~1.2× LOD0, below).
- **Cost**: +1.5 to +3.0 ms of GPU over the default scene at 720p on a high-end laptop GPU, most
  of it the near LOD2 trees' crossed twig cards under overdraw (1.6-3.3 ms at the hero and pan
  cameras), then the impostors' per-pixel work (0.8-1.3 ms there, 1.8-2.5 ms from 140 m up): the
  near rung's fill is the next lever.
- **The skyline beyond the last trees is the shell's**: individual tree tops end at 1.85 km.
- The hero plane takes the floor shade but not the shell (its sampler budget): a camera flown
  farther than ~1 km from the hero, looking back, would see the hero plane unraised inside the
  shell's band.
- The shadow map stays on the hero; everything past ±74 m is lit by the crown-sphere sun share
  and the shell's and floor's analytic terms: back-lit broadleaf crowns out there read up to
  ~1.2× LOD0 under its real shadow. The clouds stay over the hero. Temperate only (a desert
  species shows the grove); a SPOM hero plane gets no floor shade.
- Not tested: the WebGL2 fallback, and `buildHorizonForest` under eidoverse's Deno engine.
