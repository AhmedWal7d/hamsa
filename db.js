'use strict';

// Data layer. Uses Postgres when DATABASE_URL is set (production),
// otherwise a local SQLite file (development / tests).

const path = require('path');
const fs = require('fs');

const usePg = Boolean(process.env.DATABASE_URL);
let run;

if (usePg) {
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
    max: 5,
  });
  // Rewrite '?' placeholders to Postgres '$1, $2 ...'
  const convert = (sql) => {
    let i = 0;
    return sql.replace(/\?/g, () => '$' + (++i));
  };
  run = async (sql, params = []) => (await pool.query(convert(sql), params)).rows;
} else {
  const Database = require('better-sqlite3');
  const file = process.env.SQLITE_PATH || path.join(__dirname, 'data', 'hamsa.db');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma('journal_mode = WAL');
  run = async (sql, params = []) => {
    const statement = sqlite.prepare(sql);
    if (statement.reader) return statement.all(...params);
    statement.run(...params);
    return [];
  };
}

const ID = usePg ? 'BIGSERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
const BIG = usePg ? 'BIGINT' : 'INTEGER';

const schema = [
  `CREATE TABLE IF NOT EXISTS users (
     id ${ID},
     username TEXT NOT NULL UNIQUE,
     pass_hash TEXT NOT NULL,
     created_at ${BIG} NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS messages (
     id ${ID},
     user_id ${BIG} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     body TEXT NOT NULL,
     created_at ${BIG} NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_user ON messages (user_id, id DESC)`,
];

async function init() {
  for (const statement of schema) await run(statement);
}

const num = (v) => (v === null || v === undefined ? v : Number(v));

async function createUser(username, passHash) {
  const rows = await run(
    'INSERT INTO users (username, pass_hash, created_at) VALUES (?, ?, ?) RETURNING id',
    [username, passHash, Date.now()]
  );
  return num(rows[0].id);
}

async function findUserByUsername(username) {
  const rows = await run('SELECT id, username, pass_hash FROM users WHERE username = ?', [username]);
  if (!rows.length) return null;
  return { id: num(rows[0].id), username: rows[0].username, passHash: rows[0].pass_hash };
}

async function findUserById(id) {
  const rows = await run('SELECT id, username FROM users WHERE id = ?', [id]);
  if (!rows.length) return null;
  return { id: num(rows[0].id), username: rows[0].username };
}

async function addMessage(userId, body) {
  const rows = await run(
    'INSERT INTO messages (user_id, body, created_at) VALUES (?, ?, ?) RETURNING id',
    [userId, body, Date.now()]
  );
  return num(rows[0].id);
}

async function listMessages(userId, limit = 200) {
  const rows = await run(
    'SELECT id, body, created_at FROM messages WHERE user_id = ? ORDER BY id DESC LIMIT ?',
    [userId, limit]
  );
  return rows.map((r) => ({ id: num(r.id), body: r.body, createdAt: num(r.created_at) }));
}

async function countMessages(userId) {
  const rows = await run('SELECT COUNT(*) AS n FROM messages WHERE user_id = ?', [userId]);
  return num(rows[0].n);
}

async function removeMessage(messageId, userId) {
  const rows = await run('DELETE FROM messages WHERE id = ? AND user_id = ? RETURNING id', [
    messageId,
    userId,
  ]);
  return rows.length > 0;
}

module.exports = {
  driver: usePg ? 'postgres' : 'sqlite',
  init,
  createUser,
  findUserByUsername,
  findUserById,
  addMessage,
  listMessages,
  countMessages,
  removeMessage,
};
