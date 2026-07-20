// Vercel Serverless 入口 — Express API
const express = require('express');
const cors = require('cors');

const app = express();

// 中间件
const ALLOWED_ORIGINS = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(s => s.trim())
  : ['http://localhost:5173'];
app.use(cors({
  origin: ALLOWED_ORIGINS.length === 1 ? ALLOWED_ORIGINS[0] : ALLOWED_ORIGINS,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// 健康检查（无需认证）
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// 路由 — 使用 Postgres 适配版
app.use('/api/auth', require('./routes/auth'));
app.use('/api/training', require('./routes/training'));
app.use('/api/user', require('./routes/user'));
app.use('/api', require('./routes/favorites'));
app.use('/api/challenge', require('./routes/challenge'));

// Cron 端点
app.use('/api/cron', require('./cron'));

module.exports = app;
