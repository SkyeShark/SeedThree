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
  switch. One merged mesh per rung, opaque, one material, one draw call. The
  phone ladder uses the same rungs.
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

## 6. Reuse — saguaro cactus (later)
This generator is **generic/parameterized**, not Joshua-specific. Saguaro
cactus reuses the same dichotomous branching but with **more curved arms**
(strong upward curve on the branches) and different mesh/skin (ribbed column,
no rosettes). Keep segment curvature, fork behavior, and mesh merging as
tunable parameters so a saguaro preset can drive the same core.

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
Per-species grammars: yucca/joshua = dichotomous; saguaro = dichotomous + curved
arms + ribbed skin; broadleaf (oak) = monopodial main axis + laterals;
conifer = whorled laterals. Migrate species one at a time, verifying each looks
as good or better than its current generator before switching — do NOT big-bang
replace the working Weber-Penn oak.

## 8. Blooms
`core/yucca-blooms.js`. The **Blooms** control puts clusters on the tips of some
heads: none, bare stalks (last year's), flowers, or **flowers and fruit** (the
default); **Heads in bloom** says how many. They are modelled
(`scripts/bake_joshua_panicles.py` → `assets/fruits/joshua_panicles.glb`), three
rungs each, one material, one merged mesh per rung. A cluster stands on the tip
of its shoot and takes the tip's wind, so its foot stays in the head; the leaves
of that head lean out to make room; no cluster grows where it would reach into
another branch.

## Build order (verify with the user between stages — I can't see the canvas)
1. L-system skeleton + merged-tube mesh → check the **branching** reads right.
2. Heads that hide the tips + the hanging brown→gray skirt.
3. Polish, then blooms.
