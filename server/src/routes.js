import { Router } from 'express';
import { signup, login, requireRole } from './auth.js';
import { query, ballsSince } from './db.js';
import { step } from './simulator.js';

export const api = Router();
api.get('/health', (req, res) => res.json({ status: 'ok' }));
api.post('/auth/signup', signup);
api.post('/auth/login', login);

api.get('/matches', async (req, res) => {
  const matches = await query(`
    SELECT m.id, m.name, (SELECT data->'score' FROM balls b WHERE b.match_id=m.id ORDER BY seq DESC LIMIT 1) AS score,
      (SELECT COALESCE(MAX(seq),0) FROM balls b WHERE b.match_id=m.id) AS "lastSeq"
    FROM matches m`);
  res.json({ matches });
});

api.get('/matches/:id/balls', async (req, res) => {
  const since = Number(req.query.since ?? 0);
  if (!Number.isInteger(since) || since < 0) return res.status(400).json({ error: 'since must be a whole number' });
  res.json({ balls: await ballsSince(req.params.id, since) });
});

api.post('/matches/:id/simulate', requireRole('admin'), async (req, res) => {
  if (req.params.id !== 'demo') return res.status(404).json({ error: 'No simulator for this match' });
  res.json({ ball: await step() });
});
