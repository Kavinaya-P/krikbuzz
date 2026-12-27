import { createServer } from 'node:http';
import express from 'express';
import { fan } from './fan.js';
import { api } from './routes.js';
import { migrate } from './db.js';
import { seedAdmin } from './auth.js';
import { startSimulator } from './simulator.js';
import { attachWebSocket } from './ws.js';

for (const key of ['DATABASE_URL', 'JWT_SECRET'])
  if (!process.env[key]) throw new Error(`Missing environment variable ${key}`);

const app = express();
app.use(express.json({ limit: '10kb' }));
app.use('/api', api);
app.use('/api', fan);
app.use(express.static('client/dist'));
app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(err.status ?? 500).json({ error: err.status ? 'Bad request' : 'Server error' });
});

await migrate();
await seedAdmin();
const server = createServer(app);
attachWebSocket(server);
await startSimulator();
const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Running on http://localhost:${port}`));
