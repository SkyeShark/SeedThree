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

/** So many triangles a phone draws of the plant one stands before (the "Mobile performance target"); a fifth more where a crown would lose leaves otherwise. */
export const PHONE_NEAR = 50000;
/** A level that begins so far away is never drawn (m). */
export const OUT_OF_SIGHT = 1e7;

/** The triangles of everything under an object. */
export function trianglesOf(object) {
  let n = 0;
  object?.traverse((m) => { if (m.isMesh) n += ((m.geometry.index ?? m.geometry.getAttribute('position'))?.count ?? 0) / 3 * (m.isInstancedMesh ? m.count : 1); });
  return n;
}

/**
 * Sets where the levels of a plant take over from one another (m); a distance that is left out stays as it is. A phone leaves out the full plant where that is too heavy: there LOD1, grown for it (tree.js),
 * stands nearest, and LOD2 follows from the first switch on. A level the app never draws gets a distance beyond all others.
 */
export function setLodDistances(lod, { lod1Dist, lod2Dist, billboardDist } = {}) {
  const data = (l) => l.object.userData, leftOut = !!data(lod.levels.find((l) => data(l).lodName === 'LOD0') ?? { object: { userData: {} } }).hiddenInApp;
  const from = leftOut ? { LOD1: 0, LOD2: lod1Dist } : { LOD0: 0, LOD1: lod1Dist, LOD2: lod2Dist };
  for (const l of lod.levels) l.distance = data(l).hiddenInApp ? OUT_OF_SIGHT : (data(l).isBillboard ? billboardDist : from[data(l).lodName]) ?? l.distance;
  lod.levels.sort((a, b) => a.distance - b.distance); // (THREE.LOD wants them in order)
  return lod;
}
