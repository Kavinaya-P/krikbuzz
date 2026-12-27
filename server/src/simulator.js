import { EventEmitter } from 'node:events';
import { templateLine } from './facts.js';
import { query } from './db.js';
import { newInnings, isInningsOver, randomOutcome, bowl, scoreOf, bucketOf, points } from './scoring.js';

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
    ...result.event, score: scoreOf(result.state), commentary: templateLine(result.event), state: result.state,
  };
  await query('INSERT INTO balls (match_id,seq,game_id,data) VALUES ($1,$2,$3,$4)', ['demo', ball.seq, gameId, ball]);
  last = ball;              // only advance once the ball is safely stored
  feed.emit('ball', ball);
  if ((!ball.extra && ball.state.legalBalls % 6 === 0) || isInningsOver(ball.state))
    await scoreOver(ball).catch((e) => console.error('Scoring:', e.message));
  return ball;
}

async function scoreOver({ gameId, innings, over }) {
  const [{ runs }] = await query(
    `SELECT SUM((data->>'runs')::int)::int AS runs FROM balls WHERE game_id=$1 AND (data->>'innings')::int=$2 AND (data->>'over')::int=$3`,
    [gameId, innings, over]);
  for (const bucket of ['0-5', '6-10', '11+'])
    await query('UPDATE predictions SET points=$1 WHERE game_id=$2 AND innings=$3 AND over_no=$4 AND bucket=$5',
      [points(bucket, bucketOf(runs)), gameId, innings, over, bucket]);
}

// The only over fans may predict: the one after the over of the latest ball.
export function openOver() {
  if (!last) return null;
  const { gameId, innings, over, state } = last;
  if (over < 20 && !isInningsOver(state)) return { gameId, innings, over: over + 1 };
  return innings === 1 ? { gameId, innings: 2, over: 1 } : null;
}

// Timer and admin requests share one queue, so two balls can never get the same seq.
export const step = () => locked(nextBall);
export function locked(task) {
  const run = queue.then(task);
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
