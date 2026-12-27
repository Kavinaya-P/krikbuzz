import test from 'node:test';
import assert from 'node:assert/strict';
import { keywordIntent } from '../src/ai.js';

test('keyword backup answers known topics and refuses the rest', () => {
  assert.equal(keywordIntent('Which batter has the most runs?'), 'top_scorer');
  assert.equal(keywordIntent('what is the current status of the match?'), 'score');
  assert.equal(keywordIntent('How many sixes so far?'), 'sixes');
  assert.equal(keywordIntent('Who will win?'), 'unsupported');
});
