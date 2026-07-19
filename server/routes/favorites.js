// 收藏路由
const express = require('express');
const { getDb, getOne, getAll, runAndSave } = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { PERSONA_CONFIG } = require('../prompts');

const router = express.Router();
router.use(authMiddleware);

// POST /api/favorites - 添加收藏
router.post('/favorites', async (req, res) => {
  try {
    const { session_id, content, persona_key, type = 'persona' } = req.body;
    if (!content) {
      return res.status(400).json({ error: '请提供收藏内容' });
    }

    const db = await getDb();
    const existing = getOne(db.prepare(
      'SELECT id FROM favorites WHERE user_id = ? AND session_id = ? AND persona_key = ?',
      [req.userId, session_id, persona_key]
    ));
    if (existing) {
      return res.status(409).json({ error: '已经收藏过了' });
    }

    runAndSave(
      'INSERT INTO favorites (user_id, session_id, content, persona_key, type) VALUES (?, ?, ?, ?, ?)',
      [req.userId, session_id, content, persona_key, type]
    );

    const lastRow = getOne(db.prepare('SELECT last_insert_rowid() as id'));
    res.status(201).json({ id: lastRow ? lastRow.id : 0, message: '已收藏' });
  } catch (err) {
    console.error('收藏失败:', err);
    res.status(500).json({ error: '收藏失败' });
  }
});

// GET /api/favorites - 获取收藏列表
router.get('/favorites', async (req, res) => {
  try {
    const db = await getDb();
    const totalRow = getOne(db.prepare(
      'SELECT COUNT(*) as count FROM favorites WHERE user_id = ?', [req.userId]
    ));
    const total = totalRow ? totalRow.count : 0;

    const favs = getAll(db.prepare(
      `SELECT f.id, f.session_id, f.content, f.persona_key, f.type, f.created_at,
              t.scenario
       FROM favorites f
       LEFT JOIN training_sessions t ON f.session_id = t.id
       WHERE f.user_id = ?
       ORDER BY f.created_at DESC`, [req.userId]
    ));

    const favorites = favs.map(f => ({
      ...f,
      persona_name: PERSONA_CONFIG[f.persona_key]?.name || '',
      persona_alias: PERSONA_CONFIG[f.persona_key]?.alias || '',
    }));

    res.json({ total, favorites });
  } catch (err) {
    console.error('获取收藏失败:', err);
    res.status(500).json({ error: '获取失败' });
  }
});

// DELETE /api/favorites/:id - 删除收藏
router.delete('/favorites/:id', async (req, res) => {
  try {
    const db = await getDb();
    const fav = getOne(db.prepare(
      'SELECT id FROM favorites WHERE id = ? AND user_id = ?',
      [req.params.id, req.userId]
    ));
    if (!fav) {
      return res.status(404).json({ error: '收藏不存在' });
    }
    runAndSave('DELETE FROM favorites WHERE id = ?', [req.params.id]);
    res.json({ message: '已取消收藏' });
  } catch (err) {
    console.error('删除收藏失败:', err);
    res.status(500).json({ error: '删除失败' });
  }
});

module.exports = router;
