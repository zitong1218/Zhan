// 收藏路由（Vercel Postgres 版本）
const express = require('express');
const { getOne, getAll, execute } = require('../../lib/db');
const { authMiddleware } = require('../../lib/auth');
const { PERSONA_CONFIG } = require('../../server/prompts');

const router = express.Router();
router.use(authMiddleware);

// POST /api/favorites - 添加收藏
router.post('/favorites', async (req, res) => {
  try {
    const { session_id, content, persona_key, type = 'persona' } = req.body;
    if (!content) {
      return res.status(400).json({ error: '请提供收藏内容' });
    }

    const existing = await getOne(
      'SELECT id FROM favorites WHERE user_id = $1 AND session_id = $2 AND persona_key = $3',
      [req.userId, session_id, persona_key]
    );
    if (existing) {
      return res.status(409).json({ error: '已经收藏过了' });
    }

    const result = await execute(
      'INSERT INTO favorites (user_id, session_id, content, persona_key, type) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [req.userId, session_id, content, persona_key, type]
    );

    res.status(201).json({ id: result.lastId || 0, message: '已收藏' });
  } catch (err) {
    console.error('收藏失败:', err);
    res.status(500).json({ error: '收藏失败' });
  }
});

// GET /api/favorites - 获取收藏列表
router.get('/favorites', async (req, res) => {
  try {
    const totalRow = await getOne(
      'SELECT COUNT(*) as count FROM favorites WHERE user_id = $1', [req.userId]
    );
    const total = totalRow ? Number(totalRow.count) : 0;

    const favs = await getAll(
      `SELECT f.id, f.session_id, f.content, f.persona_key, f.type, f.created_at,
              t.scenario
       FROM favorites f
       LEFT JOIN training_sessions t ON f.session_id = t.id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC`, [req.userId]
    );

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
    const fav = await getOne(
      'SELECT id FROM favorites WHERE id = $1 AND user_id = $2',
      [req.params.id, req.userId]
    );
    if (!fav) {
      return res.status(404).json({ error: '收藏不存在' });
    }
    await execute('DELETE FROM favorites WHERE id = $1', [req.params.id]);
    res.json({ message: '已取消收藏' });
  } catch (err) {
    console.error('删除收藏失败:', err);
    res.status(500).json({ error: '删除失败' });
  }
});

module.exports = router;
