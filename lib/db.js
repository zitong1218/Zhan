// 数据库层 — Vercel Postgres
// 使用标准 pg Pool (TCP直连)，兼容 server/db.js 的查询模式
const { Pool } = require('pg');

let pool = null;
let initialized = false;

function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.POSTGRES_URL,
      max: 3,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: { rejectUnauthorized: false },
    });
    console.log('[DB] pg Pool 已创建');
  }
  return pool;
}

// 建表 & 迁移（幂等，每次冷启动时执行一次）
async function initDb() {
  if (initialized) return;
  const p = getPool();

  await p.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      nickname TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      total_xp INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS training_sessions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      scenario TEXT NOT NULL,
      advice_json TEXT DEFAULT '',
      practice_text TEXT,
      practice_duration INTEGER DEFAULT 0,
      logic_score INTEGER,
      fluency_score REAL DEFAULT 0,
      adaptability_score REAL DEFAULT 0,
      voice_stability_score REAL DEFAULT 0,
      speed_control_score REAL DEFAULT 0,
      composite_score REAL DEFAULT 0,
      highlights_json TEXT,
      suggestions_json TEXT,
      filler_words_json TEXT,
      mindmap_text TEXT,
      persona_results_json TEXT,
      audio_features_json TEXT DEFAULT '',
      interruptions_json TEXT DEFAULT '',
      training_mode TEXT DEFAULT 'rescue',
      summary TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS favorites (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      session_id INTEGER REFERENCES training_sessions(id) ON DELETE SET NULL,
      content TEXT NOT NULL,
      persona_key TEXT,
      type TEXT DEFAULT 'persona',
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS hot_topics (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      source TEXT,
      category TEXT,
      topic_date TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS topic_responses (
      id SERIAL PRIMARY KEY,
      topic_id INTEGER REFERENCES hot_topics(id),
      user_id INTEGER REFERENCES users(id),
      content TEXT NOT NULL,
      ai_highlight TEXT,
      ai_suggestion TEXT,
      likes_count INTEGER DEFAULT 0,
      dislikes_count INTEGER DEFAULT 0,
      comments_count INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(user_id, topic_id)
    )
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS response_votes (
      id SERIAL PRIMARY KEY,
      response_id INTEGER REFERENCES topic_responses(id),
      user_id INTEGER REFERENCES users(id),
      vote_type TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(response_id, user_id)
    )
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS response_comments (
      id SERIAL PRIMARY KEY,
      response_id INTEGER REFERENCES topic_responses(id),
      user_id INTEGER REFERENCES users(id),
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  initialized = true;
  console.log('[DB] Postgres 表初始化完成');
}

// —— 查询接口（兼容旧 sql.js 模式的调用方）——

/** 执行查询，返回 pg Result */
async function query(text, params = []) {
  await initDb();
  const p = getPool();
  return p.query(text, params);
}

/** 获取单行 */
async function getOne(text, params = []) {
  const result = await query(text, params);
  return result.rows[0] || null;
}

/** 获取所有行 */
async function getAll(text, params = []) {
  const result = await query(text, params);
  return result.rows;
}

/** 执行写操作，返回 { rowCount, lastId, rows } */
async function execute(text, params = []) {
  const result = await query(text, params);
  return {
    rowCount: result.rowCount,
    lastId: result.rows?.[0]?.id || null,
    rows: result.rows,
  };
}

module.exports = { getOne, getAll, execute, query, initDb };
