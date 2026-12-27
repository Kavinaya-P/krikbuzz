import test from 'node:test';
import assert from 'node:assert/strict';
import { newInnings, bowl, scoreOf, isInningsOver, randomOutcome } from '../src/scoring.js';

const dot = { runs: 0, batterRuns: 0, extra: null, wicket: false };

test('wide adds a run but not a legal ball', () => {
  const { state } = bowl(newInnings(), { ...dot, runs: 1, extra: 'wide' });
  assert.equal(scoreOf(state).runs, 1);
  assert.equal(scoreOf(state).overs, '0.0');
});
test('six legal balls make one over and swap strike', () => {
  let s = newInnings();
  for (let i = 0; i < 6; i++) s = bowl(s, dot).state;
  assert.equal(scoreOf(s).overs, '1.0');
  assert.equal(s.striker, 1);
});
test('innings ends on ten wickets or a chased target', () => {
  assert.ok(isInningsOver({ ...newInnings(), wickets: 10 }));
  assert.ok(isInningsOver({ ...newInnings(2, 100), runs: 100 }));
});
test('random outcomes are valid', () => {
  for (let r = 0; r < 1; r += 0.001) assert.ok([0, 1, 2, 3, 4, 6].includes(randomOutcome(r).runs));
});
