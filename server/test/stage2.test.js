import test from 'node:test';
import assert from 'node:assert/strict';
import { bucketOf, points } from '../src/scoring.js';
import { answerFrom, REFUSAL } from '../src/facts.js';

test('prediction buckets and points', () => {
  assert.deepEqual([5, 6, 10, 11].map(bucketOf), ['0-5', '6-10', '6-10', '11+']);
  assert.deepEqual(['6-10', '0-5'].map((p) => points(p, '6-10')), [10, 3]);
  assert.equal(points('0-5', '11+'), 0);
});
test('answers come from the balls, and unknown questions are refused', () => {
  const balls = [{ batter: 'Arun', batterRuns: 4 }, { batter: 'Arun', batterRuns: 2 }];
  balls[1].score = {};
  assert.equal(answerFrom('top_scorer', null, balls), 'Top scorer: Arun with 6 runs.');
  assert.equal(answerFrom('unsupported', null, balls), REFUSAL);
});
