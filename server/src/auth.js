import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from './db.js';

const session = (u) => ({
  token: jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  user: { id: u.id, email: u.email, name: u.name, role: u.role },
});

export async function signup(req, res) {
  const { email, password, name } = req.body ?? {};
  if (![email, password, name].every((v) => typeof v === 'string' && v.trim()) || !email.includes('@') || password.length < 6)
    return res.status(400).json({ error: 'Valid email, name and a password of 6+ characters are required' });
  const [user] = await query(
    'INSERT INTO users (email,password_hash,name) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING RETURNING *',
    [email.trim().toLowerCase(), await bcrypt.hash(password, 10), name.trim()]);
  if (!user) return res.status(409).json({ error: 'Email already registered' });
  res.status(201).json(session(user));
}

export async function login(req, res) {
  const { email, password } = req.body ?? {};
  const [user] = await query('SELECT * FROM users WHERE email=$1', [String(email ?? '').trim().toLowerCase()]);
  if (!user || !(await bcrypt.compare(String(password ?? ''), user.password_hash)))
    return res.status(401).json({ error: 'Wrong email or password' });
  res.json(session(user));
}

export const requireRole = (...roles) => (req, res, next) => {
  try {
    req.user = jwt.verify(req.headers.authorization?.replace('Bearer ', ''), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Please log in' });
  }
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Not allowed' });
  next();
};

export async function seedAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  await query(
    `INSERT INTO users (email,password_hash,name,role) VALUES ($1,$2,'Admin','admin') ON CONFLICT (email) DO NOTHING`,
    [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)]);
}
