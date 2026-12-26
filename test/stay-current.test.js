// The published page notices that it is older than the server's (src/ui/stay-current.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { outdated } from '../src/ui/stay-current.js';

const page = (name) => `<script type="module" crossorigin src="/SeedThree/assets/${name}"></script>`;

test('a page is outdated when the published one runs another script', () => {
  const mine = 'https://example.org/SeedThree/assets/index-CMWfiLl8.js';
  assert.equal(outdated(page('index-CMWfiLl8.js'), mine), false);
  assert.equal(outdated(page('index-CMWfiLl8.js'), mine + '?v=2'), false);
  assert.equal(outdated(page('index-B_x-9aQ1.js'), mine), true);
});

test('an answer that is no build of the page (an error page, a sign-in page) renews nothing', () => {
  const mine = 'https://example.org/SeedThree/assets/index-CMWfiLl8.js';
  assert.equal(outdated('<h1>503</h1>', mine), false);
  assert.equal(outdated('', mine), false);
});
