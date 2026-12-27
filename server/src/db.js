import pg from 'pg';

const url = process.env.DATABASE_URL;
export const pool = new pg.Pool({
  connectionString: url,
  // Hosted Postgres needs TLS. Certificate checking is off to keep the demo setup simple.
  ssl: url?.includes('localhost') ? false : { rejectUnauthorized: false },
});
export const query = async (text, params) => (await pool.query(text, params)).rows;

export async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
      name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan','admin')));
    CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS games (id SERIAL PRIMARY KEY, match_id TEXT NOT NULL REFERENCES matches(id));
    CREATE TABLE IF NOT EXISTS balls (
      match_id TEXT NOT NULL REFERENCES matches(id), seq INTEGER NOT NULL,
      game_id INTEGER NOT NULL REFERENCES games(id), data JSONB NOT NULL,
      PRIMARY KEY (match_id, seq));
    CREATE TABLE IF NOT EXISTS predictions (
      user_id INTEGER NOT NULL REFERENCES users(id), match_id TEXT NOT NULL, game_id INTEGER NOT NULL,
      innings INTEGER NOT NULL, over_no INTEGER NOT NULL, bucket TEXT NOT NULL, points INTEGER,
      PRIMARY KEY (user_id, game_id, innings, over_no));
    CREATE TABLE IF NOT EXISTS chat (id SERIAL PRIMARY KEY, match_id TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ai_cache (key TEXT PRIMARY KEY, line TEXT NOT NULL);
    INSERT INTO matches VALUES ('demo', 'Chennai Comets vs Mumbai Mavericks') ON CONFLICT DO NOTHING;
  `);
}

export const ballsSince = async (matchId, since) =>
  (await query('SELECT data FROM balls WHERE match_id=$1 AND seq>$2 ORDER BY seq', [matchId, since]))
    .map((r) => r.data);
