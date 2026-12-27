# Krikbuzz Live
Real-time cricket match centre with AI.

**Live:** https://krikbuzz-6zav.onrender.com

## Setup
Needs Node 20.6+ and a Postgres database.
1. `npm install`
2. Copy `.env.example` to `.env` and fill it in
3. `npm run build`, then `npm run dev`
4. Open http://localhost:3000

Unit tests: `npm test`

API and WebSocket tests: set `BASE_URL` to a running server, then `npm run test:contract`

## API
| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/signup` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/matches` | Public |
| GET | `/api/matches/:id/balls?since=<seq>` | Public |
| WebSocket | `/ws?matchId=<id>&since=<seq>` | Public |
| POST | `/api/matches/:id/predictions` | Logged in |
| GET | `/api/matches/:id/leaderboard` | Public |
| POST | `/api/matches/:id/chat` | Logged in |
| POST | `/api/matches/:id/ask` | Logged in |
| POST | `/api/matches/:id/simulate` | Admin only |

Extra endpoints used by the web app: `GET /api/matches/:id/chat`, `GET /api/matches/:id/predictions/open` and `GET /api/matches/:id/summary`.

Logged-in requests send `Authorization: Bearer <token>`. The demo match id is `demo`.

## Test logins
| Role | Email | Password |
|---|---|---|
| Admin | admin@krikbuzz.com | admin_krikbuzz |
| Fan | abi@example.com | abi@krikbuzz |

## Feature status
| Item | Status |
|---|---|
| M1 Auth and roles | Done |
| M2 Live feed and scorecard | Done |
| M3 WebSocket fan-out and replay | Done; 1-second delivery not measured |
| M4 Predictions and leaderboard | Done |
| M5 Chat, rate limit, moderation | Done; local word list if the AI is unavailable |
| M6a AI commentary | Partial: AI lines are reused or prepared per outcome; basic line if unavailable |
| M6b Ask the match | Done for a set list: score, run rate, target, runs needed, top scorer, wicket-taker, player runs, bowler figures, extras, fours, sixes |
| M7 Responsive UI and accessibility basics | Done;|
| G1 Redis scaling | Not done |
| G2 Innings summary | Done: calculated highlights, AI headline when quota allows |
| Bonus: voice Ask | Done; tested on mobile Chrome |
| Bonus: offline scorecard | done |

## Scoring
10 points for the exact bucket, 3 for a neighbouring bucket on either side.

## AI usage log
| Where | How AI was used |
|---|---|
| Design, code, tests, docs | Claude (Anthropic) proposed the design and wrote these in stages; I approved the plan |
| Setup and checking | I set up Supabase, Groq and Render, ran the app and reported errors |
| Fixes | Groq rate limits led to batched commentary, a second model and a keyword backup |
| In the product | Groq writes commentary and summary headlines, classifies questions and moderates chat. Code calculates all statistics |

Groq's free limit on this account is 100 requests per day per model, so fallbacks are built in.