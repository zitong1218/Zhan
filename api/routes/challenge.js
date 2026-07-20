// 热点挑战路由：话题、观点、投票、评论、排行榜（Vercel Postgres 版本）
const express = require('express');
const { getOne, getAll, execute } = require('../../lib/db');
const { authMiddleware } = require('../../lib/auth');
const { chat } = require('../../lib/deepseek');
const { responseReviewPrompt, generateTopicsPrompt } = require('../../server/prompts');

const router = express.Router();
router.use(authMiddleware);

// —— 工具函数 ——

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function paginate(query) {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

/** 异步 AI 点评 */
async function asyncReview(responseId, topicTitle, userContent) {
  (async () => {
    try {
      const prompt = responseReviewPrompt(topicTitle, userContent);
      const raw = await chat([
        { role: 'system', content: '你是一位表达力教练，给出简短反馈。严格输出JSON。' },
        { role: 'user', content: prompt },
      ]);
      let review;
      try {
        const match = raw.match(/\{[\s\S]*\}/);
        review = match ? JSON.parse(match[0]) : null;
      } catch { review = null; }

      const highlight = review?.highlight || '';
      const suggestion = review?.suggestion || '';
      await execute(
        'UPDATE topic_responses SET ai_highlight = $1, ai_suggestion = $2 WHERE id = $3',
        [highlight, suggestion, responseId]
      );
    } catch (err) {
      console.error('AI点评后台任务失败:', err.message);
    }
  })();
}

// ================================================================
//  GET /api/challenge/topics
// ================================================================
router.get('/topics', async (req, res) => {
  try {
    const date = req.query.date || todayStr();
    const topics = await getAll(
      'SELECT * FROM hot_topics WHERE topic_date = $1 ORDER BY sort_order, id',
      [date]
    );

    // 附带当前用户是否已参与 & 回复数
    const enriched = [];
    for (const t of topics) {
      const resp = await getOne(
        'SELECT id FROM topic_responses WHERE topic_id = $1 AND user_id = $2',
        [t.id, req.userId]
      );
      const count = await getOne(
        'SELECT COUNT(*) as cnt FROM topic_responses WHERE topic_id = $1',
        [t.id]
      );
      enriched.push({ ...t, has_responded: !!resp, response_count: Number(count?.cnt) || 0 });
    }

    res.json({ date, topics: enriched });
  } catch (err) {
    console.error('获取话题列表失败:', err);
    res.status(500).json({ error: '获取话题列表失败' });
  }
});

// ================================================================
//  GET /api/challenge/topics/:id — 话题详情
// ================================================================
router.get('/topics/:id', async (req, res) => {
  try {
    const topic = await getOne('SELECT * FROM hot_topics WHERE id = $1', [req.params.id]);
    if (!topic) return res.status(404).json({ error: '话题不存在' });

    const respCount = await getOne(
      'SELECT COUNT(*) as cnt FROM topic_responses WHERE topic_id = $1', [topic.id]
    );
    res.json({ ...topic, response_count: Number(respCount?.cnt) || 0 });
  } catch (err) {
    console.error('获取话题详情失败:', err);
    res.status(500).json({ error: '获取话题详情失败' });
  }
});

// ================================================================
//  GET /api/challenge/topics/:id/responses — 观点列表
// ================================================================
router.get('/topics/:id/responses', async (req, res) => {
  try {
    const topic = await getOne('SELECT id FROM hot_topics WHERE id = $1', [req.params.id]);
    if (!topic) return res.status(404).json({ error: '话题不存在' });

    const { limit, offset } = paginate(req.query);
    const sort = req.query.sort === 'new' ? 'r.created_at DESC' : 'r.likes_count DESC, r.created_at DESC';

    const rows = await getAll(
      `SELECT r.*, u.username
      FROM topic_responses r
      JOIN users u ON r.user_id = u.id
      WHERE r.topic_id = $1
      ORDER BY ${sort}
      LIMIT $2 OFFSET $3`,
      [req.params.id, limit, offset]
    );

    const total = await getOne(
      'SELECT COUNT(*) as cnt FROM topic_responses WHERE topic_id = $1', [req.params.id]
    );

    // 获取当前用户对每条观点的投票状态
    const enriched = [];
    for (const r of rows) {
      const vote = await getOne(
        'SELECT vote_type FROM response_votes WHERE response_id = $1 AND user_id = $2',
        [r.id, req.userId]
      );
      enriched.push({ ...r, my_vote: vote?.vote_type || null });
    }

    res.json({
      responses: enriched,
      total: Number(total?.cnt) || 0,
      page: Math.floor(offset / limit) + 1,
      has_more: offset + rows.length < (Number(total?.cnt) || 0),
    });
  } catch (err) {
    console.error('获取观点列表失败:', err);
    res.status(500).json({ error: '获取观点列表失败' });
  }
});

// ================================================================
//  POST /api/challenge/topics/:id/respond — 发表观点
// ================================================================
router.post('/topics/:id/respond', async (req, res) => {
  try {
    if (req.userId === 0) {
      return res.status(403).json({ error: '请注册/登录后参与互动' });
    }

    const { content } = req.body;
    if (!content || content.trim().length < 10) {
      return res.status(400).json({ error: '观点内容至少10个字' });
    }

    const topic = await getOne('SELECT * FROM hot_topics WHERE id = $1', [req.params.id]);
    if (!topic) return res.status(404).json({ error: '话题不存在' });

    if (topic.topic_date !== todayStr()) {
      return res.status(403).json({ error: '已过期的话题不能发表观点' });
    }

    const existing = await getOne(
      'SELECT id FROM topic_responses WHERE topic_id = $1 AND user_id = $2',
      [req.params.id, req.userId]
    );
    if (existing) {
      return res.status(409).json({ error: '你已发表过观点，每个话题限一条' });
    }

    const cleanContent = content.trim();
    const result = await execute(
      'INSERT INTO topic_responses (topic_id, user_id, content) VALUES ($1, $2, $3) RETURNING id',
      [req.params.id, req.userId, cleanContent]
    );
    const responseId = result.lastId;

    // 异步触发 AI 点评
    if (responseId) {
      asyncReview(responseId, topic.title, cleanContent);
    }

    // XP 奖励
    await execute('UPDATE users SET total_xp = total_xp + 5 WHERE id = $1', [req.userId]);

    const user = await getOne('SELECT username FROM users WHERE id = $1', [req.userId]);
    res.json({
      id: responseId,
      topic_id: parseInt(req.params.id),
      user_id: req.userId,
      username: user?.username || '未知用户',
      content: cleanContent,
      ai_highlight: '',
      ai_suggestion: '',
      likes_count: 0,
      dislikes_count: 0,
      comments_count: 0,
      my_vote: null,
      ai_pending: true,
    });
  } catch (err) {
    console.error('发表观点失败:', err);
    res.status(500).json({ error: '发表观点失败' });
  }
});

// ================================================================
//  DELETE /api/challenge/responses/:id
// ================================================================
router.delete('/responses/:id', async (req, res) => {
  try {
    const resp = await getOne('SELECT * FROM topic_responses WHERE id = $1', [req.params.id]);
    if (!resp) return res.status(404).json({ error: '观点不存在' });
    if (resp.user_id !== req.userId) return res.status(403).json({ error: '只能删除自己的观点' });

    await execute('DELETE FROM response_votes WHERE response_id = $1', [req.params.id]);
    await execute('DELETE FROM response_comments WHERE response_id = $1', [req.params.id]);
    await execute('DELETE FROM topic_responses WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('删除观点失败:', err);
    res.status(500).json({ error: '删除失败' });
  }
});

// ================================================================
//  POST /api/challenge/responses/:id/vote — 投票（toggle）
// ================================================================
router.post('/responses/:id/vote', async (req, res) => {
  try {
    if (req.userId === 0) {
      return res.status(403).json({ error: '请注册/登录后参与互动' });
    }

    const { vote_type } = req.body;
    if (!['like', 'dislike'].includes(vote_type)) {
      return res.status(400).json({ error: 'vote_type 必须是 like 或 dislike' });
    }

    const resp = await getOne('SELECT * FROM topic_responses WHERE id = $1', [req.params.id]);
    if (!resp) return res.status(404).json({ error: '观点不存在' });

    const existing = await getOne(
      'SELECT * FROM response_votes WHERE response_id = $1 AND user_id = $2',
      [req.params.id, req.userId]
    );

    if (existing) {
      if (existing.vote_type === vote_type) {
        // 相同投票 → 取消
        await execute('DELETE FROM response_votes WHERE id = $1', [existing.id]);
        if (vote_type === 'like') {
          await execute(
            'UPDATE topic_responses SET likes_count = GREATEST(0, likes_count - 1) WHERE id = $1',
            [req.params.id]
          );
        } else {
          await execute(
            'UPDATE topic_responses SET dislikes_count = GREATEST(0, dislikes_count - 1) WHERE id = $1',
            [req.params.id]
          );
        }
        return res.json({ action: 'removed', my_vote: null });
      } else {
        // 切换投票类型
        await execute('UPDATE response_votes SET vote_type = $1 WHERE id = $2', [vote_type, existing.id]);
        if (existing.vote_type === 'like') {
          await execute(
            'UPDATE topic_responses SET likes_count = GREATEST(0, likes_count - 1), dislikes_count = dislikes_count + 1 WHERE id = $1',
            [req.params.id]
          );
        } else {
          await execute(
            'UPDATE topic_responses SET dislikes_count = GREATEST(0, dislikes_count - 1), likes_count = likes_count + 1 WHERE id = $1',
            [req.params.id]
          );
        }
        return res.json({ action: 'switched', my_vote: vote_type });
      }
    }

    // 新投票
    await execute(
      'INSERT INTO response_votes (response_id, user_id, vote_type) VALUES ($1, $2, $3)',
      [req.params.id, req.userId, vote_type]
    );
    if (vote_type === 'like') {
      await execute('UPDATE topic_responses SET likes_count = likes_count + 1 WHERE id = $1', [req.params.id]);
      if (resp.user_id !== req.userId) {
        await execute('UPDATE users SET total_xp = total_xp + 2 WHERE id = $1', [resp.user_id]);
      }
    } else {
      await execute('UPDATE topic_responses SET dislikes_count = dislikes_count + 1 WHERE id = $1', [req.params.id]);
    }
    res.json({ action: 'added', my_vote: vote_type });
  } catch (err) {
    console.error('投票失败:', err);
    res.status(500).json({ error: '投票失败' });
  }
});

// ================================================================
//  GET /api/challenge/responses/:id/vote
// ================================================================
router.get('/responses/:id/vote', async (req, res) => {
  try {
    const vote = await getOne(
      'SELECT vote_type FROM response_votes WHERE response_id = $1 AND user_id = $2',
      [req.params.id, req.userId]
    );
    res.json({ my_vote: vote?.vote_type || null });
  } catch (err) {
    res.status(500).json({ error: '获取投票状态失败' });
  }
});

// ================================================================
//  GET /api/challenge/responses/:id/comments
// ================================================================
router.get('/responses/:id/comments', async (req, res) => {
  try {
    const { limit, offset } = paginate(req.query);

    const comments = await getAll(
      `SELECT c.*, u.username
      FROM response_comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.response_id = $1
      ORDER BY c.created_at ASC
      LIMIT $2 OFFSET $3`,
      [req.params.id, limit, offset]
    );

    const total = await getOne(
      'SELECT COUNT(*) as cnt FROM response_comments WHERE response_id = $1', [req.params.id]
    );

    res.json({
      comments,
      total: Number(total?.cnt) || 0,
      has_more: offset + comments.length < (Number(total?.cnt) || 0),
    });
  } catch (err) {
    console.error('获取评论失败:', err);
    res.status(500).json({ error: '获取评论失败' });
  }
});

// ================================================================
//  POST /api/challenge/responses/:id/comments — 发表评论
// ================================================================
router.post('/responses/:id/comments', async (req, res) => {
  try {
    if (req.userId === 0) {
      return res.status(403).json({ error: '请注册/登录后参与互动' });
    }

    const { content } = req.body;
    if (!content || content.trim().length < 1) {
      return res.status(400).json({ error: '评论内容不能为空' });
    }

    const resp = await getOne('SELECT * FROM topic_responses WHERE id = $1', [req.params.id]);
    if (!resp) return res.status(404).json({ error: '观点不存在' });

    const cleanContent = content.trim();
    const result = await execute(
      'INSERT INTO response_comments (response_id, user_id, content) VALUES ($1, $2, $3) RETURNING *',
      [req.params.id, req.userId, cleanContent]
    );
    await execute(
      'UPDATE topic_responses SET comments_count = comments_count + 1 WHERE id = $1',
      [req.params.id]
    );

    if (resp.user_id !== req.userId) {
      await execute('UPDATE users SET total_xp = total_xp + 3 WHERE id = $1', [resp.user_id]);
    }

    const user = await getOne('SELECT username FROM users WHERE id = $1', [req.userId]);
    // result.rows?.[0] is the inserted row from RETURNING *
    const newComment = result?.rows?.[0] || result;

    res.json({
      id: newComment?.id || result.lastId,
      response_id: parseInt(req.params.id),
      user_id: req.userId,
      username: user?.username || '未知用户',
      content: cleanContent,
      created_at: newComment?.created_at || new Date().toISOString(),
    });
  } catch (err) {
    console.error('发表评论失败:', err);
    res.status(500).json({ error: '发表评论失败' });
  }
});

// ================================================================
//  GET /api/challenge/leaderboard
// ================================================================
router.get('/leaderboard', async (req, res) => {
  try {
    const date = req.query.date || todayStr();

    const ranking = await getAll(
      `SELECT r.user_id, u.username,
              r.likes_count, r.comments_count,
              (r.likes_count + r.comments_count) as score
       FROM topic_responses r
       JOIN users u ON r.user_id = u.id
       JOIN hot_topics t ON r.topic_id = t.id
       WHERE t.topic_date = $1
       ORDER BY score DESC
       LIMIT 50`, [date]
    );

    // 计算排名序号
    let lastScore = -1, rankNum = 0;
    const ranked = ranking.map((r, i) => {
      if (r.score !== lastScore) {
        rankNum = i + 1;
      }
      lastScore = r.score;
      return { ...r, rank: rankNum };
    });

    res.json({ date, ranking: ranked });
  } catch (err) {
    console.error('获取排行榜失败:', err);
    res.status(500).json({ error: '获取排行榜失败' });
  }
});

// ================================================================
//  POST /api/challenge/generate-topics — 手动触发话题生成
// ================================================================
router.post('/generate-topics', async (req, res) => {
  try {
    const existing = await getAll(
      'SELECT id FROM hot_topics WHERE topic_date = $1', [todayStr()]
    );
    if (existing.length > 0) {
      return res.json({ message: '今日话题已存在', count: existing.length, skipped: true });
    }

    const prompt = generateTopicsPrompt();
    const raw = await chat([
      { role: 'system', content: '你是一位新闻编辑，了解近期社会热点。严格输出JSON数组。' },
      { role: 'user', content: prompt },
    ], { temperature: 0.6, max_tokens: 2000 });

    let topics;
    try {
      const match = raw.match(/\[[\s\S]*\]/);
      topics = match ? JSON.parse(match[0]) : [];
    } catch {
      topics = [];
    }

    if (!Array.isArray(topics) || topics.length === 0) {
      return res.status(500).json({ error: '话题生成失败，AI 未返回有效数据' });
    }

    const inserted = [];
    for (let i = 0; i < topics.length; i++) {
      const t = topics[i];
      if (!t.title) continue;
      const result = await execute(
        `INSERT INTO hot_topics (title, description, source, category, topic_date, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [t.title, t.description || '', t.source || '综合来源', t.category || '社会', todayStr(), i]
      );
      if (result.rows?.[0]) inserted.push(result.rows[0]);
    }

    res.json({ message: `成功生成 ${inserted.length} 个话题`, topics: inserted });
  } catch (err) {
    console.error('生成话题失败:', err);
    res.status(500).json({ error: '话题生成失败: ' + err.message });
  }
});

module.exports = router;
