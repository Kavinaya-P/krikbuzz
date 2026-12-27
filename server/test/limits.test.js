import test from 'node:test';
import assert from 'node:assert/strict';
import { keywordIntent, isAbusive } from '../src/ai.js';
import { answerFrom } from '../src/facts.js';

test('bowler figures come from the balls', () => {
  assert.equal(keywordIntent('How many runs has Ashwin conceded?'), 'bowler_figures');
  const balls = [{ bowler: 'Ashwin', batter: 'Tilak', runs: 4, batterRuns: 4, wicket: false, score: {} }];
  assert.equal(answerFrom('bowler_figures', 'ashwin', balls), 'Ashwin has taken 0 wickets and conceded 4 runs.');
});
test('the local word list catches disguised and regional abuse', async () => {
  for (const text of ['1d10t', 'you loosu', 'stuuupid']) assert.equal(await isAbusive(text), true);
});
