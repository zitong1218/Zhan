// 认证路由：注册、登录
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb, getOne, runAndSave } = require('../db');
const { JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/register - 注册
router.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;

    // 校验
    if (!username || username.length < 2 || username.length > 20) {
      return res.status(400).json({ error: '用户名需要2-20个字符' });
    }
    if (!password || password.length < 6 || password.length > 50) {
      return res.status(400).json({ error: '密码需要6-50个字符' });
    }

    const db = await getDb();

    // 检查用户名是否已存在
    const existing = getOne(db.prepare('SELECT id FROM users WHERE username = ?', [username]));
    if (existing) {
      return res.status(409).json({ error: '用户名已存在' });
    }

    // 创建用户
    const passwordHash = await bcrypt.hash(password, 10);
    runAndSave('INSERT INTO users (username, password_hash) VALUES (?, ?)', [username, passwordHash]);

    // 获取新用户ID
    const user = getOne(db.prepare('SELECT id, username FROM users WHERE username = ?', [username]));

    // 生成JWT
    const token = jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({ token, user: { id: user.id, username: user.username } });
  } catch (err) {
    console.error('注册失败:', err);
    res.status(500).json({ error: '注册失败，请重试' });
  }
});

// POST /api/auth/login - 登录
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    const db = await getDb();
    const user = getOne(db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?', [username]));

    if (!user) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const token = jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });

    res.json({ token, user: { id: user.id, username: user.username } });
  } catch (err) {
    console.error('登录失败:', err);
    res.status(500).json({ error: '登录失败，请重试' });
  }
});

module.exports = router;
