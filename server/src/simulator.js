import { EventEmitter } from 'node:events';
import { query } from './db.js';
import { newInnings, isInningsOver, randomOutcome, bowl, scoreOf } from './scoring.js';

export const feed = new EventEmitter();
let last = null;            // latest saved ball, also used to resume after a restart
let queue = Promise.resolve();

async function nextBall() {
  let state = last?.state;
  let gameId = last?.gameId;
  if (!state || (state.innings === 2 && isInningsOver(state))) {
    [{ id: gameId }] = await query(`INSERT INTO games (match_id) VALUES ('demo') RETURNING id`);
    state = newInnings();
    // Keep the 10 latest games so the free database does not fill up.
    await query('DELETE FROM balls WHERE game_id <= $1', [gameId - 10]);
  } else if (isInningsOver(state)) {
    state = newInnings(2, state.runs + 1);
  }
  const result = bowl(state, randomOutcome());
  const ball = {
    type: 'ball', matchId: 'demo', seq: (last?.seq ?? 0) + 1, gameId,
    ...result.event, score: scoreOf(result.state), state: result.state,
  };
  await query('INSERT INTO balls (match_id,seq,game_id,data) VALUES ($1,$2,$3,$4)', ['demo', ball.seq, gameId, ball]);
  last = ball;              // only advance once the ball is safely stored
  feed.emit('ball', ball);
  return ball;
}

// Timer and admin requests share one queue, so two balls can never get the same seq.
export function step() {
  const run = queue.then(nextBall);
  queue = run.catch(() => {});
  return run;
}

export async function startSimulator() {
  const [row] = await query(`SELECT data FROM balls WHERE match_id='demo' ORDER BY seq DESC LIMIT 1`);
  last = row?.data ?? null;
  const tick = async () => {
    await step().catch((e) => console.error('Simulator:', e.message));
    setTimeout(tick, 2500);
  };
  tick();
}
