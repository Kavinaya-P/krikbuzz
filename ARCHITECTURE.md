# Architecture

```mermaid
flowchart LR
  B[React client] -- REST --> S[Node + Express]
  S -- WebSocket --> B
  Sim[Ball simulator] --> S
  S --> DB[(Supabase Postgres)]
  S --> AI[Groq]
```

One Node process on Render serves the client, API, WebSocket hub and simulator.

## Data model
| Table | Key columns |
|---|---|
| users | id, email (unique), password_hash, name, role |
| matches | id, name |
| games | id, match_id (one per loop of the demo) |
| balls | (match_id, seq) primary key, game_id, data (JSON) |
| predictions | (user_id, game_id, innings, over_no) primary key, bucket, points |
| chat | id, match_id, name, text |
| ai_cache | key (batter, bowler, outcome), line |

## Key flows
- **Ball:** save, then broadcast. AI commentary follows as a separate message.
- **Reconnect:** the client sends its last `seq`. Live balls are held while missed ones are read, then sent without duplicates.
- **Predictions:** saving and bowling share one queue, so an over cannot start between the lock check and the insert.
- **Grounding:** AI picks a question type; code computes the answer from stored balls.
- **Commentary:** saved lines are reused. Keys starting with `*` hold general lines for an outcome.
- **Fallbacks:** if Groq fails, Ask uses keyword matching, moderation uses a word list and the basic commentary line stays.
- **Innings summary:** code calculates three highlights; AI writes only the headline. The latest summary is held in memory.
- **Offline:** a service worker caches the app, and the browser stores recent balls.

## Trade-offs
- One process is simple, but it is a single point of failure. Rate limits and the queue live in memory.
- Running two instances would duplicate the simulator. Scaling needs one simulator and Redis pub/sub.
- Only the 10 latest games keep their balls, to fit the free database.
- Database TLS certificate checking is off; production should verify it.

## What breaks first at 100,000 fans
The single process: open sockets, memory and fan-out time. Next come leaderboard and replay queries.
Fix: several WebSocket servers behind a load balancer with Redis pub/sub, one separate simulator, a cached leaderboard and recent balls cached in memory.
