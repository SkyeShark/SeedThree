// Which of the panel's dials for the levels of detail a plant answers to. What would do nothing on it stays hidden (test/level-dials.test.js tries every one that is shown).

/**
 * @param {object} sp  a species
 * @returns {{ budgets: boolean, prune1: boolean, prune2: boolean, density: boolean, quality: boolean, cards: boolean, variants: boolean }}
 *   budgets: triangles of LOD1 and LOD2 as a share of LOD0's; prune1, prune2: twigs left out there; density: how much of its leaves LOD1 and LOD2 keep; quality: how round stems and trunk are;
 *   cards: the size of the baked cards; variants: how many of them
 */
export function levelDials(sp) {
  const palm = sp?.foliageType === 'fronds', tree = !palm && sp?.foliageType !== 'rosette' && sp?.foliageType !== 'sprayClusters', willow = sp?.foliage?.mode === 'willowCurtains'; // (tree: grown by Weber-Penn, with twig cards)
  const fixed = !!sp?.cactus || !!sp?.params?.bed; // a cactus and a mushroom are drawn by rungs of their own
  return { budgets: tree, prune1: tree && !willow, prune2: tree && !willow && !sp?.preserveLod2Tips, density: !fixed, quality: !fixed && !sp?.woodless, cards: tree || (palm && !sp.foliage?.blades && !sp.foliage?.fan), variants: tree };
}
