// Runs against a running server: BASE_URL=https://your-app.onrender.com npm run test:contract
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
async function call(path, body, token) {
  const res = await fetch(`${BASE}/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const collect = (since, ms) => new Promise((resolve, reject) => {
  const seqs = [];
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/ws?matchId=demo${since === null ? '' : `&since=${since}`}`);
  ws.on('message', (m) => { const d = JSON.parse(m); if (d.type === 'ball') seqs.push(d.seq); });
  ws.on('error', reject);
  setTimeout(() => { ws.close(); resolve(seqs); }, ms);
});
const inOrder = (seqs) => seqs.every((s, i) => i === 0 || s === seqs[i - 1] + 1);

test('health, auth and roles', async () => {
  assert.deepEqual((await call('/health')).body, { status: 'ok' });
  const user = { email: `t${Date.now()}@example.com`, password: 'secret123', name: 'Tester' };
  assert.ok((await call('/auth/signup', user)).body.token);
  const { token } = (await call('/auth/login', user)).body;
  assert.equal((await call('/matches/demo/simulate', {}, token)).status, 403);

  const { open } = (await call('/matches/demo/predictions/open')).body;
  const guess = { innings: open.innings, over: open.over, bucket: '6-10' };
  assert.ok([201, 409].includes((await call('/matches/demo/predictions', guess, token)).status));
  assert.equal((await call('/matches/demo/predictions', guess, token)).status, 409);
  assert.ok(Array.isArray((await call('/matches/demo/leaderboard')).body.leaderboard));
  assert.ok((await call('/matches/demo/ask', { question: 'What is the score?' }, token)).body.answer);

  const chat = (text) => call('/matches/demo/chat', { text }, token);
  assert.equal((await chat('great shot')).status, 201);
  assert.equal((await chat('you idiot')).status, 422);
  for (let i = 0; i < 3; i++) await chat('well played');
  assert.equal((await chat('one more')).status, 429);
});

test('50 clients get the same balls in order, and replay fills the gap', async () => {
  const results = await Promise.all(Array.from({ length: 50 }, () => collect(null, 8000)));
  results.forEach((seqs) => assert.ok(seqs.length >= 2 && inOrder(seqs)));
  const from = results[0][0];
  const replay = await collect(from, 4000);
  assert.equal(replay[0], from + 1);
  assert.ok(inOrder(replay));
});
