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
  const events = [];
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/ws?matchId=demo${since === null ? '' : `&since=${since}`}`);
  ws.on('message', (m) => { const d = JSON.parse(m); if (d.type === 'ball') events.push({ seq: d.seq, at: Date.now() }); });
  ws.on('error', reject);
  setTimeout(() => { ws.close(); resolve(events); }, ms);
});
const inOrder = (seqs) => seqs.every((s, i) => i === 0 || s === seqs[i - 1] + 1);

test('health, auth and roles', async () => {
  assert.deepEqual((await call('/health')).body, { status: 'ok' });
  assert.equal((await call('/matches/demo/simulate', {})).status, 401);
  const { matches } = (await call('/matches')).body;
  assert.ok(Array.isArray(matches) && matches.some((m) => m.id === 'demo'));
  const since = Math.max(0, (matches.find((m) => m.id === 'demo')?.lastSeq ?? 0) - 5);
  const { balls } = (await call(`/matches/demo/balls?since=${since}`)).body;
  assert.ok(Array.isArray(balls) && balls.every((b) => b.seq > since));

  const user = { email: `t${Date.now()}@example.com`, password: 'secret123', name: 'Tester' };
  assert.ok((await call('/auth/signup', user)).body.token);
  const { token } = (await call('/auth/login', user)).body;
  assert.equal((await call('/matches/demo/simulate', {}, token)).status, 403);
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const admin = (await call('/auth/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })).body;
    assert.equal((await call('/matches/demo/simulate', {}, admin.token)).status, 200);
  }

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

test('50 clients get the same balls in order within 1s, and replay fills the gap', async () => {
  const results = await Promise.all(Array.from({ length: 50 }, () => collect(null, 8000)));
  results.forEach((ev) => assert.ok(ev.length >= 2 && inOrder(ev.map((e) => e.seq))));
  const sharedSeq = results[0][0].seq;
  const times = results.map((ev) => ev.find((e) => e.seq === sharedSeq)?.at).filter(Boolean);
  assert.equal(times.length, 50);
  assert.ok(Math.max(...times) - Math.min(...times) < 1000, '50-client fan-out exceeded 1s');
  const replay = (await collect(sharedSeq, 4000)).map((e) => e.seq);
  assert.equal(replay[0], sharedSeq + 1);
  assert.ok(inOrder(replay));
});
