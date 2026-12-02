import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Texture, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { makeCardMaterial } from '../src/core/branch-cards.js';

// three's shadow pass cuts a node material by its plain alphaTest (never alphaTestNode): a card's number is its
// shadow's cut, lower than the cut it is drawn with, which rides the node and is the one an export writes
test('a card casts through a lower cut than it draws with', () => {
  const t = { albedo: new Texture(), normal: new Texture(), rough: new Texture() };
  for (const opts of [{}, { coverGain: 1.6 }]) {
    const m = makeCardMaterial(t, uniform(new Vector3()), opts);
    assert.ok(m.alphaTestNode, 'the drawn cut rides the node, whatever the options');
    assert.ok(m.alphaTest > 0 && m.alphaTest < m.userData.drawnAlphaTest, `shadow cut ${m.alphaTest} under the drawn ${m.userData.drawnAlphaTest}`);
  }
});
