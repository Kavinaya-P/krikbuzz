import test from 'node:test';
import assert from 'node:assert/strict';
import { highlightsOf } from '../src/facts.js';

test('an innings summary has three highlights from the balls', () => {
  const h = highlightsOf([{ batter: 'Arun', bowler: 'Varun', batterRuns: 6, wicket: false }]);
  assert.equal(h.length, 3);
  assert.equal(h[0], 'Top scorer: Arun (6 runs).');
});
