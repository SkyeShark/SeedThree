import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Texture, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { makeCardMaterial } from '../src/core/branch-cards.js';

// three's shadow pass cuts a node material by its plain alphaTest (never alphaTestNode): a card's number is its
// shadow's cut, lower than the cut it is drawn with, which rides the node and is the one an export writes
test("a card set's materials share one coverage gain (the calibrated one), and each keeps its own without one", () => {
  const t = { albedo: new Texture(), normal: new Texture(), rough: new Texture() };
  const shared = uniform(1.3);
  const a = makeCardMaterial(t, uniform(new Vector3()), { cover: shared });
  const b = makeCardMaterial(t, uniform(new Vector3()), { cover: shared });
  assert.equal(a.userData.cardCover, shared, 'the set gain rides the material');
  assert.equal(b.userData.cardCover, shared, 'and every material of the set shares it');
  const own = makeCardMaterial(t, uniform(new Vector3()), { coverGain: 1.6 });
  assert.ok(own.userData.cardCover && own.userData.cardCover !== shared && own.userData.cardCover.value === 1.6, 'a fixed gain gets its own');
  assert.equal(makeCardMaterial(t, uniform(new Vector3()), {}).userData.cardCover, undefined, 'none asked, none made');
});

test('a card casts through a lower cut than it draws with', () => {
  const t = { albedo: new Texture(), normal: new Texture(), rough: new Texture() };
  for (const opts of [{}, { coverGain: 1.6 }]) {
    const m = makeCardMaterial(t, uniform(new Vector3()), opts);
    assert.ok(m.alphaTestNode, 'the drawn cut rides the node, whatever the options');
    assert.ok(m.alphaTest > 0 && m.alphaTest < m.userData.drawnAlphaTest, `shadow cut ${m.alphaTest} under the drawn ${m.userData.drawnAlphaTest}`);
  }
});
