import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from '../src/api/seedthree.js';
import { generateDichotomous } from '../src/core/dichotomous.js';
import { Rng } from '../src/core/rng.js';
import { commonHornbeam } from '../src/species/common-hornbeam.js';
import { SPECIES } from '../src/species/index.js';

const assets = fileURLToPath(new URL('../assets/', import.meta.url));

test('common hornbeam coppiced shrub is a registered, upright coppiced shrub', () => {
  assert.equal(SPECIES.commonHornbeam, commonHornbeam);
  assert.equal(commonHornbeam.foliageType, 'sprayClusters');
  assert.ok(commonHornbeam.params.trunks >= 8, 'a sheaf of shoots, not a few stems');
  assert.ok(commonHornbeam.params.rootCrownRadius > 0, 'the shoots rise from the stool');
  assert.equal(commonHornbeam.params.barkGrainU, false);
  assert.equal(commonHornbeam.fruit, undefined);
  const grown = generate({ species: 'commonHornbeam', seed: 7 });
  assert.equal(grown.stats.summary.lodCount, 3);
  assert.ok(grown.group.userData.leafInstances > 0);
  assert.ok(grown.stats.summary.widthMeters > 0.5);
  assert.ok(grown.stats.summary.heightMeters > 0.5);
});

test('rootCrownRadius spreads the stem bases over a ring; without it they share one point', () => {
  const bases = (extra) => generateDichotomous({ ...commonHornbeam.params, whips: null, plantVary: null, ...extra }, new Rng('stool'))
    .stems.filter((s) => s.points[0].y === 0).map((s) => Math.hypot(s.points[0].x, s.points[0].z));
  const ring = bases({});
  assert.equal(ring.length, commonHornbeam.params.trunks);
  const r = commonHornbeam.params.rootCrownRadius;
  for (const d of ring) assert.ok(d >= 0.55 * r - 1e-9 && d <= r + 1e-9, `stem base ${d} m from the centre`);
  const point = bases({ rootCrownRadius: 0 });
  assert.equal(point.length, commonHornbeam.params.trunks);
  for (const d of point) assert.equal(d, 0);
});

test('common hornbeam coppiced shrub owns complete bark and foliage assets', () => {
  assertTextureSet('bark', 'hornbeam_branch', ['albedo', 'normal', 'roughness']);
  assertTextureSet('leaves', 'common_hornbeam_atlas', ['albedo', 'normal', 'roughness', 'translucency']);
});

function assertTextureSet(folder, base, maps) {
  for (const map of maps) {
    assert.ok(existsSync(`${assets}${folder}/${base}_${map}.png`), `${base}_${map}.png`);
  }
}
