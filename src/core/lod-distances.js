// Where a plant's levels take over from one another: by the distance from which it just fills the view, so that a fern changes at five metres and an oak at forty.
export const LOD_MULTIPLIERS = { lod1: 1.5, lod2: 3, billboard: 5.5 }; // (a species may bring its own: lodDistanceMultipliers)

/** The switch distances (m) for a plant that is framed from `base` metres. */
export function lodDistances(species, base) {
  const by = species?.lodDistanceMultipliers ?? LOD_MULTIPLIERS, lod1Dist = Math.round(base * by.lod1), lod2Dist = Math.max(lod1Dist + 5, Math.round(base * by.lod2));
  return { lod1Dist, lod2Dist, billboardDist: Math.max(lod2Dist + 10, Math.round(base * by.billboard)) };
}

/** From how far away, measured from its foot, a plant of this size (x, y, z in m) fills the app's opening view: a lens of 50 degrees, looking 18 degrees down. */
export function openingDistance({ x, y, z }, { fov = 50, aspect = 16 / 9, nearest = 3, down = 18 } = {}) {
  const t = Math.tan((fov * Math.PI) / 360), d = Math.max(nearest, Math.max(y / 2 / t, Math.max(x, z) / 2 / (t * aspect)) * 1.08), a = (down * Math.PI) / 180;
  return Math.hypot(d * Math.cos(a), y / 2 + d * Math.sin(a));
}

/** So many triangles at the most a phone draws of the plant one stands before (the "Mobile performance target"); more where a tree's crown would lose its fill otherwise (phoneRooms). */
export const PHONE_NEAR = 20000;
/**
 * ... and of its three levels, nearest first: the next has half as many, the far one a little over a fifth. `more`: what a tree whose crown would lose its fill has instead: 1.2 x if its leaves are bent or stand one by one
 * (they close it less when they lie flat, and one triangle is not enough for them), 1.5 x nearest by and 1.2 x on the next if there are more of them than a phone has triangles.
 */
export const phoneRooms = (near = PHONE_NEAR, more = 1) => [near * more, near * 0.5 * Math.min(more, 1.2), near * 0.23];
/** A level may have so many times its room before another is made for a phone in its place. */
export const PHONE_SPARE = 1.05;
/** Where a phone's level needs less than its room, the next one has less, too: it is clearly lighter than the one before. */
export const stepDown = (rooms, i, level) => { if (i + 1 < rooms.length) rooms[i + 1] = Math.min(rooms[i + 1], 0.7 * trianglesOf(level)); };
/** A level that begins so far away is never drawn (m). */
export const OUT_OF_SIGHT = 1e7;

/** The triangles of everything under an object. */
export function trianglesOf(object) {
  let n = 0;
  object?.traverse((m) => { if (m.isMesh) n += ((m.geometry.index ?? m.geometry.getAttribute('position'))?.count ?? 0) / 3 * (m.isInstancedMesh ? m.count : 1); });
  return n;
}

/**
 * The name of a full plant that is too heavy for a phone: it stands beside its levels, never drawn by the app, as the model of the far picture and the measure of the others. LOD0 is then the phone's own.
 */
export const FULL = 'FULL';
/** The plant with all it has: what the far picture is taken from and the lighter levels are matched to. */
export function fullPlant(lod) {
  const named = (name) => lod.levels.find((l) => l.object.userData?.lodName === name)?.object;
  return named(FULL) ?? named('LOD0') ?? lod.levels.find((l) => !l.object.userData?.isBillboard)?.object ?? null;
}

/** Takes the full plant of a phone's levels off the graphics card, once the far picture and the levels are matched to it. (Should another bake draw it, its buffers come back by themselves.) */
export function freeFullPlant(lod) {
  lod.levels.find((l) => l.object.userData?.lodName === FULL)?.object.traverse((m) => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); });
}

/** Sets where the levels of a plant take over from one another (m); a distance that is left out stays as it is. A level the app never draws gets a distance beyond all others. */
export function setLodDistances(lod, { lod1Dist, lod2Dist, billboardDist } = {}) {
  const from = { LOD0: 0, LOD1: lod1Dist, LOD2: lod2Dist };
  for (const l of lod.levels) { const { hiddenInApp, isBillboard, lodName } = l.object.userData; l.distance = hiddenInApp ? OUT_OF_SIGHT : (isBillboard ? billboardDist : from[lodName]) ?? l.distance; }
  lod.levels.sort((a, b) => a.distance - b.distance); // (THREE.LOD wants them in order)
  return lod;
}

/**
 * The levels of a plant that are exported, near to far: those the app shows, [{ object, name, at }], `name` numbered from _LOD0, `at` the metres from which it shows. (Not the full
 * plant beside a phone's levels, nor a weeping willow's sheets.)
 */
export function exportedLevels(lod) {
  return lod.levels.filter((l) => !l.object.userData?.hiddenInApp).sort((a, b) => a.distance - b.distance)
    .map((l, i) => ({ object: l.object, name: l.object.name.replace(/_LOD\d+$/, '') + `_LOD${i}`, at: l.distance }));
}
/** The metres from which each of them shows (impostorFields, distances). */
export const switchDistances = (lod) => exportedLevels(lod).map((l) => l.at);
