// 数据库初始化 - 使用 sql.js (纯JS实现，无需编译)
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const DB_PATH = path.join(dataDir, 'yanzhi.db');
const OLD_DB_PATH = path.join(__dirname, 'yanzhi.db');

// 迁移：旧位置的数据库文件搬到新 data/ 目录
if (!fs.existsSync(DB_PATH) && fs.existsSync(OLD_DB_PATH)) {
  fs.copyFileSync(OLD_DB_PATH, DB_PATH);
  console.log('[DB] 已将数据库从旧路径迁移到 ' + DB_PATH);
}

let db = null;

async function getDb() {
  if (db) return db;

  const SQL = await initSqlJs();

  // 如果数据库文件存在，从文件加载；否则创建新库
  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  // 创建表（不存在则创建）
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS training_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      scenario TEXT NOT NULL,
      advice_json TEXT,
      practice_text TEXT,
      practice_duration INTEGER DEFAULT 0,
      logic_score INTEGER,
      highlights_json TEXT,
      suggestions_json TEXT,
      filler_words_json TEXT,
      mindmap_text TEXT,
      persona_results_json TEXT,
      summary TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      session_id INTEGER REFERENCES training_sessions(id) ON DELETE SET NULL,
      content TEXT NOT NULL,
      persona_key TEXT,
      type TEXT DEFAULT 'persona',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 热点挑战 v3.0 表
  db.run(`
    CREATE TABLE IF NOT EXISTS hot_topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      source TEXT,
      category TEXT,
      topic_date TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS topic_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic_id INTEGER REFERENCES hot_topics(id),
      user_id INTEGER REFERENCES users(id),
      content TEXT NOT NULL,
      ai_highlight TEXT,
      ai_suggestion TEXT,
      likes_count INTEGER DEFAULT 0,
      dislikes_count INTEGER DEFAULT 0,
      comments_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, topic_id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS response_votes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      response_id INTEGER REFERENCES topic_responses(id),
      user_id INTEGER REFERENCES users(id),
      vote_type TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(response_id, user_id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS response_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      response_id INTEGER REFERENCES topic_responses(id),
      user_id INTEGER REFERENCES users(id),
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 运行增量迁移（安全，幂等）
  runMigrations();

  return db;
}

// 数据库迁移：安全添加新列（idempotent，失败表示列已存在）
function runMigrations() {
  const migrations = [
    // v3.1 users 表扩展
    `ALTER TABLE users ADD COLUMN nickname TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN avatar_url TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN bio TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN total_xp INTEGER DEFAULT 0`,
    // v2.0 新增列
    `ALTER TABLE training_sessions ADD COLUMN fluency_score REAL DEFAULT 0`,
    `ALTER TABLE training_sessions ADD COLUMN adaptability_score REAL DEFAULT 0`,
    `ALTER TABLE training_sessions ADD COLUMN voice_stability_score REAL DEFAULT 0`,
    `ALTER TABLE training_sessions ADD COLUMN speed_control_score REAL DEFAULT 0`,
    `ALTER TABLE training_sessions ADD COLUMN composite_score REAL DEFAULT 0`,
    `ALTER TABLE training_sessions ADD COLUMN audio_features_json TEXT DEFAULT ''`,
    `ALTER TABLE training_sessions ADD COLUMN interruptions_json TEXT DEFAULT ''`,
    `ALTER TABLE training_sessions ADD COLUMN training_mode TEXT DEFAULT 'rescue'`,
    // advice_json 已在建表时声明但可能无默认值
    `ALTER TABLE training_sessions ADD COLUMN advice_json TEXT DEFAULT ''`,
  ];
  for (const sql of migrations) {
    try { db.run(sql); } catch (e) { /* 列已存在，跳过 */ }
  }
  saveDb();
}

// 保存数据库到文件
function saveDb() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

// 获取单行结果
function getOne(stmt) {
  if (stmt) {
    try {
      const rows = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      stmt.free();
      return rows[0] || null;
    } catch (e) {
      return null;
    }
  }
  return null;
}

// 获取所有行
function getAll(stmt) {
  const rows = [];
  if (stmt) {
    try {
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      stmt.free();
    } catch (e) { /* ignore */ }
  }
  return rows;
}

// 执行并保存
function runAndSave(sql, params = []) {
  if (!db) return;
  db.run(sql, params);
  saveDb();
}

module.exports = { getDb, getOne, getAll, runAndSave, saveDb };
