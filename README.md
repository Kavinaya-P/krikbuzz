# Krikbuzz Live
Real-time cricket match centre with AI.
**Live:** https://krikbuzz-6zav.onrender.com

## Setup
Needs Node 20.6+ and a Postgres database.
1. `npm install`
2. Copy `.env.example` to `.env` and fill it in
3. `npm run build`, then `npm run dev`, and open http://localhost:3000

Tests: `npm test` (unit) and `BASE_URL=<server> npm run test:contract` (API and WebSocket).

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
| M3 WebSocket fan-out and replay | Done |
| M4 Predictions and leaderboard | Done |
| M5 Chat, rate limit, moderation | Done; word list only if the AI is unavailable |
| M6a AI commentary | Done with limits: AI-written lines, some reused or prepared per outcome; basic line if unavailable |
| G2 Innings summary | Done: AI headline when quota allows, calculated highlights |
| Bonus: voice Ask | Done; tested on mobile Chrome, needs browser speech support and a working mic 
| G1 Redis, push, offline PWA | Not done |
## AI usage log
| Where | How AI was used |
|---|---|
| Design, code, tests, docs | Claude (Anthropic) proposed the design and wrote these in stages; I approved the plan |
| Setup and checking | I set up Supabase, Groq and Render, ran each stage and reported errors |
| Fixes | Groq rate limits led to batched commentary, a second model and a keyword backup |
| In the product | Groq writes commentary, classifies questions and moderates chat. It never calculates statistics |

Free Groq limits (100 requests per day per model) are why basic lines and fallbacks exist.
