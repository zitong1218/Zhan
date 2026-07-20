require('dotenv').config({ path: __dirname + '/.env' });
// 言值 - 后端服务入口
const express = require('express');
const cors = require('cors');
const path = require('path');
const { getDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 3001;

// 中间件
const ALLOWED_ORIGINS = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(s => s.trim())
  : ['http://localhost:5173'];
app.use(cors({
  origin: ALLOWED_ORIGINS.length === 1 ? ALLOWED_ORIGINS[0] : ALLOWED_ORIGINS,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// 静态文件：头像上传目录
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// 健康检查（无需认证，放最前面）
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// 路由
app.use('/api/auth', require('./routes/auth'));
app.use('/api/training', require('./routes/training'));
app.use('/api/user', require('./routes/user'));
app.use('/api', require('./routes/favorites'));
app.use('/api/challenge', require('./routes/challenge'));

// 调度器：每日话题刷新
require('./scheduler').startScheduler();

// 启动服务器
async function start() {
  try {
    await getDb();
    app.listen(PORT, () => {
      console.log('🚀 言值服务已启动: http://localhost:' + PORT);
      console.log('📋 API 地址: http://localhost:' + PORT + '/api');
      if (process.env.DEEPSEEK_API_KEY && process.env.DEEPSEEK_API_KEY.startsWith('sk-')) {
        console.log('🤖 AI功能已启用 (DeepSeek)');
      } else {
        console.log('⚠️  未检测到有效的 DEEPSEEK_API_KEY，AI功能将不可用');
        console.log('💡 请在 server/.env 中设置你的 DeepSeek API Key');
      }
    });
  } catch (err) {
    console.error('启动失败:', err);
    process.exit(1);
  }
}

start();
