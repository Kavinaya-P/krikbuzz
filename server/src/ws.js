import { WebSocketServer } from 'ws';
import { ballsSince } from './db.js';
import { feed } from './simulator.js';

export function attachWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const send = (c, ball) => {
    if (c.readyState !== c.OPEN || ball.seq <= c.lastSeq) return; // never send a ball twice
    c.lastSeq = ball.seq;
    c.send(JSON.stringify(ball));
  };

  wss.on('connection', async (client, req) => {
    const params = new URL(req.url, 'http://x').searchParams;
    const since = params.get('since');
    client.matchId = params.get('matchId') ?? 'demo';
    client.lastSeq = 0;
    client.alive = true;
    client.on('pong', () => (client.alive = true));
    client.on('error', () => client.terminate());
    if (since === null) return;       // live balls only
    client.lastSeq = Number(since) || 0;
    client.pending = [];              // live balls wait here while we replay
    try {
      (await ballsSince(client.matchId, client.lastSeq)).forEach((b) => send(client, b));
      client.pending.forEach((b) => send(client, b));
      client.pending = null;
    } catch {
      client.close(1011, 'Replay failed, please reconnect');
    }
  });

  feed.on('ball', (ball) => {
    for (const c of wss.clients) {
      if (c.matchId !== ball.matchId) continue;
      if (c.pending) c.pending.push(ball);
      else send(c, ball);
    }
  });

  feed.viewers = () => wss.clients.size;
  feed.on('message', (m) => {
    for (const c of wss.clients)
      if (c.matchId === m.matchId && c.readyState === c.OPEN) c.send(JSON.stringify(m));
  });

  // Drop connections that stopped answering.
  setInterval(() => {
    for (const c of wss.clients) {
      if (!c.alive) c.terminate();
      else { c.alive = false; c.ping(); }
    }
  }, 30000);
}
