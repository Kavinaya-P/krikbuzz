import { Router } from 'express';
import { query, ballsSince } from './db.js';
import { requireRole } from './auth.js';
import { feed, locked, openOver } from './simulator.js';
import { isAbusive, classify, latestSummary } from './ai.js';
import { answerFrom } from './facts.js';

export const fan = Router();
const loggedIn = requireRole('fan', 'admin');
const onlyDemo = (req, res, next) => (req.params.id === 'demo' ? next() : res.status(404).json({ error: 'Match not found' }));

const hits = new Map();
const limit = (kind) => (req, res, next) => {
  const key = `${kind}:${req.user.id}`;
  const recent = (hits.get(key) ?? []).filter((t) => Date.now() - t < 10000);
  if (recent.length >= 5) return res.status(429).json({ error: 'Slow down: 5 per 10 seconds' });
  hits.set(key, [...recent, Date.now()]);
  next();
};

fan.get('/matches/:id/summary', onlyDemo, (req, res) => res.json({ summary: latestSummary() }));

fan.get('/matches/:id/predictions/open', onlyDemo, (req, res) => res.json({ open: openOver() }));

fan.post('/matches/:id/predictions', onlyDemo, loggedIn, async (req, res) => {
  const { innings, over, bucket } = req.body ?? {};
  if (!['0-5', '6-10', '11+'].includes(bucket)) return res.status(400).json({ error: 'bucket must be 0-5, 6-10 or 11+' });
  // Runs in the simulator's queue, so no ball can be bowled between the check and the save.
  const [status, body] = await locked(async () => {
    const open = openOver();
    if (!open || open.innings !== innings || open.over !== over) return [409, { error: 'That over is locked or not open yet', open }];
    const rows = await query(
      `INSERT INTO predictions (user_id,match_id,game_id,innings,over_no,bucket) VALUES ($1,'demo',$2,$3,$4,$5)
       ON CONFLICT DO NOTHING RETURNING innings, over_no, bucket`, [req.user.id, open.gameId, innings, over, bucket]);
    return rows.length ? [201, { prediction: { innings, over, bucket } }] : [409, { error: 'You already predicted this over' }];
  });
  res.status(status).json(body);
});

fan.get('/matches/:id/leaderboard', onlyDemo, async (req, res) => {
  const leaderboard = await query(
    `SELECT u.name, COALESCE(SUM(p.points),0)::int AS points FROM predictions p JOIN users u ON u.id=p.user_id
     WHERE p.match_id='demo' GROUP BY u.id, u.name ORDER BY points DESC, u.name LIMIT 20`);
  res.json({ leaderboard });
});

fan.get('/matches/:id/chat', onlyDemo, async (req, res) => {
  const messages = await query(`SELECT id, name, text FROM chat WHERE match_id='demo' ORDER BY id DESC LIMIT 50`);
  res.json({ messages: messages.reverse() });
});

fan.post('/matches/:id/chat', onlyDemo, loggedIn, limit('chat'), async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 300) return res.status(400).json({ error: 'Message must be 1 to 300 characters' });
  if (await isAbusive(text)) return res.status(422).json({ error: 'Message blocked by moderation' });
  const [message] = await query(
    `INSERT INTO chat (match_id,name,text) SELECT 'demo', name, $2 FROM users WHERE id=$1 RETURNING id, name, text`, [req.user.id, text]);
  feed.emit('message', { type: 'chat', matchId: 'demo', ...message });
  res.status(201).json({ message });
});

fan.post('/matches/:id/ask', onlyDemo, loggedIn, limit('ask'), async (req, res) => {
  const question = String(req.body?.question ?? '').trim();
  if (!question || question.length > 200) return res.status(400).json({ error: 'Question must be 1 to 200 characters' });
  const { intent, player } = await classify(question);
  const balls = await ballsSince('demo', 0);
  const gameId = balls.at(-1)?.gameId;
  res.json({ answer: answerFrom(intent, player, balls.filter((b) => b.gameId === gameId)) });
});
