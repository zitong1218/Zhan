// 热点挑战路由：话题、观点、投票、评论、排行榜
const express = require('express');
const { getDb, getOne, getAll, runAndSave } = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { chat } = require('../services/deepseek');
const { responseReviewPrompt } = require('../prompts');
const router = express.Router();

// 所有挑战路由需要登录
router.use(authMiddleware);

// —— 工具函数 ——

/** 获取今天的日期字符串 YYYY-MM-DD */
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

/** 分页参数 */
function paginate(query) {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

/** 异步 AI 点评：不阻塞用户请求，后台执行 */
async function asyncReview(responseId, topicTitle, userContent) {
  const db = await getDb();
  if (!db) return;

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

      runAndSave(
        'UPDATE topic_responses SET ai_highlight = ?, ai_suggestion = ? WHERE id = ?',
        [highlight, suggestion, responseId]
      );
    } catch (err) {
      console.error('AI点评后台任务失败:', err.message);
    }
  })();
}

// ================================================================
//  GET /api/challenge/topics — 话题列表
// ================================================================
router.get('/topics', async (req, res) => {
  try {
    const date = req.query.date || todayStr();
    const db = await getDb();

    const topics = getAll(db.prepare(
      'SELECT * FROM hot_topics WHERE topic_date = ? ORDER BY sort_order, id',
      [date]
    ));

    // 附带当前用户是否已参与
    const enriched = topics.map(t => {
      const resp = getOne(db.prepare(
        'SELECT id FROM topic_responses WHERE topic_id = ? AND user_id = ?',
        [t.id, req.userId]
      ));
      const count = getOne(db.prepare(
        'SELECT COUNT(*) as cnt FROM topic_responses WHERE topic_id = ?',
        [t.id]
      ));
      return { ...t, has_responded: !!resp, response_count: count?.cnt || 0 };
    });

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
    const db = await getDb();
    const topic = getOne(db.prepare('SELECT * FROM hot_topics WHERE id = ?', [req.params.id]));
    if (!topic) return res.status(404).json({ error: '话题不存在' });

    const respCount = getOne(db.prepare(
      'SELECT COUNT(*) as cnt FROM topic_responses WHERE topic_id = ?', [topic.id]
    ));
    res.json({ ...topic, response_count: respCount?.cnt || 0 });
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
    const db = await getDb();
    const topic = getOne(db.prepare('SELECT id FROM hot_topics WHERE id = ?', [req.params.id]));
    if (!topic) return res.status(404).json({ error: '话题不存在' });

    const { limit, offset } = paginate(req.query);
    const sort = req.query.sort === 'new' ? 'r.created_at DESC' : 'r.likes_count DESC, r.created_at DESC';

    const rows = getAll(db.prepare(`
      SELECT r.*, u.username
      FROM topic_responses r
      JOIN users u ON r.user_id = u.id
      WHERE r.topic_id = ?
      ORDER BY ${sort}
      LIMIT ? OFFSET ?
    `, [req.params.id, limit, offset]));

    const total = getOne(db.prepare(
      'SELECT COUNT(*) as cnt FROM topic_responses WHERE topic_id = ?', [req.params.id]
    ));

    // 获取当前用户对每条观点的投票状态
    const enriched = rows.map(r => {
      const vote = getOne(db.prepare(
        'SELECT vote_type FROM response_votes WHERE response_id = ? AND user_id = ?',
        [r.id, req.userId]
      ));
      return { ...r, my_vote: vote?.vote_type || null };
    });

    res.json({
      responses: enriched,
      total: total?.cnt || 0,
      page: Math.floor(offset / limit) + 1,
      has_more: offset + rows.length < (total?.cnt || 0),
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
    // demo 用户不允许互动
    if (req.userId === 0) {
      return res.status(403).json({ error: '请注册/登录后参与互动' });
    }

    const { content } = req.body;
    if (!content || content.trim().length < 10) {
      return res.status(400).json({ error: '观点内容至少10个字' });
    }

    const db = await getDb();
    const topic = getOne(db.prepare('SELECT * FROM hot_topics WHERE id = ?', [req.params.id]));
    if (!topic) return res.status(404).json({ error: '话题不存在' });

    // 历史话题只读
    if (topic.topic_date !== todayStr()) {
      return res.status(403).json({ error: '已过期的话题不能发表观点' });
    }

    // 检查是否已发表过
    const existing = getOne(db.prepare(
      'SELECT id FROM topic_responses WHERE topic_id = ? AND user_id = ?',
      [req.params.id, req.userId]
    ));
    if (existing) {
      return res.status(409).json({ error: '你已发表过观点，每个话题限一条' });
    }

    const cleanContent = content.trim();
    runAndSave(
      'INSERT INTO topic_responses (topic_id, user_id, content) VALUES (?, ?, ?)',
      [req.params.id, req.userId, cleanContent]
    );

    // 获取刚插入的记录
    const resp = getOne(db.prepare(
      'SELECT last_insert_rowid() as id'
    ));
    const responseId = resp?.id;

    // 异步触发 AI 点评
    if (responseId) {
      asyncReview(responseId, topic.title, cleanContent);
    }

    // XP 奖励：发表观点 +5
    runAndSave('UPDATE users SET total_xp = total_xp + 5 WHERE id = ?', [req.userId]);

    // 立即返回（AI 点评异步进行）
    const user = getOne(db.prepare('SELECT username FROM users WHERE id = ?', [req.userId]));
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
      ai_pending: true, // 前端据此显示"AI 点评中..."
    });
  } catch (err) {
    console.error('发表观点失败:', err);
    res.status(500).json({ error: '发表观点失败' });
  }
});

// ================================================================
//  DELETE /api/challenge/responses/:id — 删除自己的观点
// ================================================================
router.delete('/responses/:id', async (req, res) => {
  try {
    const db = await getDb();
    const resp = getOne(db.prepare('SELECT * FROM topic_responses WHERE id = ?', [req.params.id]));
    if (!resp) return res.status(404).json({ error: '观点不存在' });
    if (resp.user_id !== req.userId) return res.status(403).json({ error: '只能删除自己的观点' });

    // 级联删除投票和评论
    runAndSave('DELETE FROM response_votes WHERE response_id = ?', [req.params.id]);
    runAndSave('DELETE FROM response_comments WHERE response_id = ?', [req.params.id]);
    runAndSave('DELETE FROM topic_responses WHERE id = ?', [req.params.id]);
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

    const db = await getDb();
    const resp = getOne(db.prepare('SELECT * FROM topic_responses WHERE id = ?', [req.params.id]));
    if (!resp) return res.status(404).json({ error: '观点不存在' });

    // 检查是否已有投票
    const existing = getOne(db.prepare(
      'SELECT * FROM response_votes WHERE response_id = ? AND user_id = ?',
      [req.params.id, req.userId]
    ));

    if (existing) {
      if (existing.vote_type === vote_type) {
        // 相同投票 → 取消
        runAndSave('DELETE FROM response_votes WHERE id = ?', [existing.id]);
        if (vote_type === 'like') {
          runAndSave('UPDATE topic_responses SET likes_count = MAX(0, likes_count - 1) WHERE id = ?', [req.params.id]);
        } else {
          runAndSave('UPDATE topic_responses SET dislikes_count = MAX(0, dislikes_count - 1) WHERE id = ?', [req.params.id]);
        }
        return res.json({ action: 'removed', my_vote: null });
      } else {
        // 切换投票类型
        runAndSave('UPDATE response_votes SET vote_type = ? WHERE id = ?', [vote_type, existing.id]);
        // 旧类型 -1
        if (existing.vote_type === 'like') {
          runAndSave('UPDATE topic_responses SET likes_count = MAX(0, likes_count - 1), dislikes_count = dislikes_count + 1 WHERE id = ?', [req.params.id]);
        } else {
          runAndSave('UPDATE topic_responses SET dislikes_count = MAX(0, dislikes_count - 1), likes_count = likes_count + 1 WHERE id = ?', [req.params.id]);
        }
        return res.json({ action: 'switched', my_vote: vote_type });
      }
    }

    // 新投票
    runAndSave('INSERT INTO response_votes (response_id, user_id, vote_type) VALUES (?, ?, ?)',
      [req.params.id, req.userId, vote_type]);
    if (vote_type === 'like') {
      runAndSave('UPDATE topic_responses SET likes_count = likes_count + 1 WHERE id = ?', [req.params.id]);
      // XP 奖励：被他人点赞 +2
      if (resp.user_id !== req.userId) {
        runAndSave('UPDATE users SET total_xp = total_xp + 2 WHERE id = ?', [resp.user_id]);
      }
    } else {
      runAndSave('UPDATE topic_responses SET dislikes_count = dislikes_count + 1 WHERE id = ?', [req.params.id]);
    }
    res.json({ action: 'added', my_vote: vote_type });
  } catch (err) {
    console.error('投票失败:', err);
    res.status(500).json({ error: '投票失败' });
  }
});

// ================================================================
//  GET /api/challenge/responses/:id/vote — 获取当前用户投票状态
// ================================================================
router.get('/responses/:id/vote', async (req, res) => {
  try {
    const db = await getDb();
    const vote = getOne(db.prepare(
      'SELECT vote_type FROM response_votes WHERE response_id = ? AND user_id = ?',
      [req.params.id, req.userId]
    ));
    res.json({ my_vote: vote?.vote_type || null });
  } catch (err) {
    res.status(500).json({ error: '获取投票状态失败' });
  }
});

// ================================================================
//  GET /api/challenge/responses/:id/comments — 评论列表
// ================================================================
router.get('/responses/:id/comments', async (req, res) => {
  try {
    const db = await getDb();
    const { limit, offset } = paginate(req.query);

    const comments = getAll(db.prepare(`
      SELECT c.*, u.username
      FROM response_comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.response_id = ?
      ORDER BY c.created_at ASC
      LIMIT ? OFFSET ?
    `, [req.params.id, limit, offset]));

    const total = getOne(db.prepare(
      'SELECT COUNT(*) as cnt FROM response_comments WHERE response_id = ?', [req.params.id]
    ));

    res.json({ comments, total: total?.cnt || 0, has_more: offset + comments.length < (total?.cnt || 0) });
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

    const db = await getDb();
    const resp = getOne(db.prepare('SELECT * FROM topic_responses WHERE id = ?', [req.params.id]));
    if (!resp) return res.status(404).json({ error: '观点不存在' });

    const cleanContent = content.trim();
    runAndSave(
      'INSERT INTO response_comments (response_id, user_id, content) VALUES (?, ?, ?)',
      [req.params.id, req.userId, cleanContent]
    );
    runAndSave(
      'UPDATE topic_responses SET comments_count = comments_count + 1 WHERE id = ?',
      [req.params.id]
    );

    // XP 奖励：被他人评论 +3
    if (resp.user_id !== req.userId) {
      runAndSave('UPDATE users SET total_xp = total_xp + 3 WHERE id = ?', [resp.user_id]);
    }

    const user = getOne(db.prepare('SELECT username FROM users WHERE id = ?', [req.userId]));
    const newComment = getOne(db.prepare('SELECT * FROM response_comments ORDER BY id DESC LIMIT 1'));

    res.json({
      id: newComment?.id,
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
//  GET /api/challenge/leaderboard — 排行榜
// ================================================================
router.get('/leaderboard', async (req, res) => {
  try {
    const date = req.query.date || todayStr();
    const db = await getDb();

    const ranking = getAll(db.prepare(`
      SELECT r.user_id, u.username,
             r.likes_count, r.comments_count,
             (r.likes_count + r.comments_count) as score,
             COUNT(*) OVER() as rank
      FROM topic_responses r
      JOIN users u ON r.user_id = u.id
      JOIN hot_topics t ON r.topic_id = t.id
      WHERE t.topic_date = ?
      ORDER BY score DESC
      LIMIT 50
    `, [date]));

    // 计算排名序号
    let lastScore = -1, rankNum = 0, skipCount = 0;
    const ranked = ranking.map((r, i) => {
      if (r.score !== lastScore) {
        rankNum = i + 1 - skipCount;
      } else {
        skipCount++;
      }
      lastScore = r.score;
      return { ...r, rank: i + 1 };
    });

    res.json({ date, ranking: ranked });
  } catch (err) {
    console.error('获取排行榜失败:', err);
    res.status(500).json({ error: '获取排行榜失败' });
  }
});

// ================================================================
//  POST /api/challenge/generate-topics — 话题生成（内部调用）
// ================================================================
router.post('/generate-topics', async (req, res) => {
  try {
    const { generateTopicsPrompt } = require('../prompts');
    const db = await getDb();

    // 检查今日是否已有话题
    const existing = getAll(db.prepare(
      'SELECT id FROM hot_topics WHERE topic_date = ?', [todayStr()]
    ));
    if (existing.length > 0) {
      return res.json({ message: '今日话题已存在', count: existing.length, skipped: true });
    }

    // 调用 DeepSeek 生成话题（不依赖 WebSearch — 直接用模型知识）
    const prompt = generateTopicsPrompt();
    const raw = await chat([
      { role: 'system', content: '你是一位新闻编辑，了解近期社会热点。严格输出JSON数组。' },
      { role: 'user', content: prompt },
    ], { temperature: 0.6, max_tokens: 2000 });

    // 解析 JSON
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

    // 写入数据库
    const inserted = [];
    for (let i = 0; i < topics.length; i++) {
      const t = topics[i];
      if (!t.title) continue;
      runAndSave(
        'INSERT INTO hot_topics (title, description, source, category, topic_date, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
        [t.title, t.description || '', t.source || '综合来源', t.category || '社会', todayStr(), i]
      );
      const row = getOne(db.prepare('SELECT * FROM hot_topics ORDER BY id DESC LIMIT 1'));
      if (row) inserted.push(row);
    }

    res.json({ message: `成功生成 ${inserted.length} 个话题`, topics: inserted });
  } catch (err) {
    console.error('生成话题失败:', err);
    res.status(500).json({ error: '话题生成失败: ' + err.message });
  }
});

module.exports = router;
