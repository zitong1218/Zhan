// 用户路由：统计 + 个人资料 + 头像上传（Vercel Postgres 版本）
const express = require('express');
const { getOne, getAll, execute } = require('../../lib/db');
const { authMiddleware } = require('../../lib/auth');

const router = express.Router();
router.use(authMiddleware);

// —— 等级计算工具 ——
const LEVEL_THRESHOLDS = [0, 50, 120, 240, 400, 650, 950, 1300, 1800, 2500];
const LEVEL_NAMES = [
  '初学乍练', '初窥门径', '小有所成', '融会贯通', '炉火纯青',
  '出类拔萃', '登峰造极', '一代宗师', '超凡入圣', '言值巅峰',
];

function calcLevel(totalXp) {
  let level = 1;
  for (let i = 1; i < LEVEL_THRESHOLDS.length; i++) {
    if (totalXp >= LEVEL_THRESHOLDS[i]) level = i + 1;
  }
  const xpForNext = level < 10 ? LEVEL_THRESHOLDS[level] : LEVEL_THRESHOLDS[9];
  const xpForCurrent = LEVEL_THRESHOLDS[level - 1];
  const progress = level < 10
    ? Math.round(((totalXp - xpForCurrent) / (xpForNext - xpForCurrent)) * 100)
    : 100;
  return { level, level_name: LEVEL_NAMES[level - 1], total_xp: totalXp, xp_for_next: xpForNext, xp_progress: progress };
}

// —— 获取用户完整资料 ——
async function getUserProfile(userId) {
  return getOne(
    'SELECT id, username, nickname, avatar_url, bio, total_xp, created_at FROM users WHERE id = $1',
    [userId]
  );
}

// ================================================================
//  GET /api/user/stats
// ================================================================
router.get('/stats', async (req, res) => {
  try {
    // 基础训练统计
    const totalRow = await getOne(
      'SELECT COUNT(*) as count FROM training_sessions WHERE user_id = $1', [req.userId]
    );
    const totalPractices = totalRow ? Number(totalRow.count) : 0;

    const compAvgRow = await getOne(
      'SELECT AVG(composite_score) as avg FROM training_sessions WHERE user_id = $1 AND composite_score > 0', [req.userId]
    );
    const logicAvgRow = await getOne(
      'SELECT AVG(logic_score) as avg FROM training_sessions WHERE user_id = $1', [req.userId]
    );
    let avgScore = 0;
    if (compAvgRow && compAvgRow.avg !== null) {
      avgScore = Math.round(Number(compAvgRow.avg) * 10) / 10;
    } else if (logicAvgRow && logicAvgRow.avg !== null) {
      avgScore = Math.round(Number(logicAvgRow.avg) * 10) / 10;
    }

    const dimAvg = async (col) => {
      const row = await getOne(
        `SELECT AVG(${col}) as avg FROM training_sessions WHERE user_id = $1 AND ${col} > 0`, [req.userId]
      );
      return row && row.avg !== null ? Math.round(Number(row.avg) * 10) / 10 : 0;
    };
    const avgLogic = await dimAvg('logic_score');
    const avgFluency = await dimAvg('fluency_score');
    const avgAdaptability = await dimAvg('adaptability_score');
    const avgVoiceStability = await dimAvg('voice_stability_score');
    const avgSpeedControl = await dimAvg('speed_control_score');

    // 连续训练天数
    const days = await getAll(
      `SELECT DISTINCT DATE(created_at) as day
       FROM training_sessions WHERE user_id = $1
       ORDER BY day DESC LIMIT 365`, [req.userId]
    );

    let consecutiveDays = 0;
    if (days.length > 0) {
      const todayStr = new Date().toISOString().slice(0, 10);
      const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const mostRecentDay = String(days[0].day).slice(0, 10);
      if (mostRecentDay === todayStr || mostRecentDay === yesterdayStr) {
        consecutiveDays = 1;
        for (let i = 1; i < days.length; i++) {
          const prev = new Date(String(days[i - 1].day).slice(0, 10));
          const curr = new Date(String(days[i].day).slice(0, 10));
          const diffDays = (prev.getTime() - curr.getTime()) / 86400000;
          if (diffDays <= 1.5) {
            consecutiveDays++;
          } else {
            break;
          }
        }
      }
    }

    // 用户 XP 与等级
    const user = await getUserProfile(req.userId);
    const totalXp = user?.total_xp || 0;
    const levelInfo = calcLevel(totalXp);

    // 挑战互动汇总
    const challengeSummary = await getOne(
      `SELECT
        COALESCE(SUM(r.likes_count), 0) as likes_received,
        COALESCE(SUM(r.comments_count), 0) as comments_received,
        COUNT(r.id) as responses_count
      FROM topic_responses r
      WHERE r.user_id = $1`, [req.userId]
    );

    // 收藏数
    const favRow = await getOne(
      'SELECT COUNT(*) as count FROM favorites WHERE user_id = $1', [req.userId]
    );

    res.json({
      session_count: totalPractices,
      total_practices: totalPractices,
      avg_score: avgScore,
      avg_logic: avgLogic,
      avg_fluency: avgFluency,
      avg_adaptability: avgAdaptability,
      avg_voice_stability: avgVoiceStability,
      avg_speed_control: avgSpeedControl,
      consecutive_days: consecutiveDays,
      favorites_count: favRow ? Number(favRow.count) : 0,
      ...levelInfo,
      likes_received: Number(challengeSummary?.likes_received) || 0,
      comments_received: Number(challengeSummary?.comments_received) || 0,
      responses_count: Number(challengeSummary?.responses_count) || 0,
    });
  } catch (err) {
    console.error('获取统计失败:', err);
    res.status(500).json({ error: '获取失败' });
  }
});

// ================================================================
//  GET /api/user/profile
// ================================================================
router.get('/profile', async (req, res) => {
  try {
    const user = await getUserProfile(req.userId);
    if (!user) return res.status(404).json({ error: '用户不存在' });

    const levelInfo = calcLevel(user.total_xp || 0);

    const totalRow = await getOne(
      'SELECT COUNT(*) as count FROM training_sessions WHERE user_id = $1', [req.userId]
    );
    const totalPractices = totalRow ? Number(totalRow.count) : 0;

    const compAvgRow = await getOne(
      'SELECT AVG(composite_score) as avg FROM training_sessions WHERE user_id = $1 AND composite_score > 0', [req.userId]
    );
    const logicAvgRow = await getOne(
      'SELECT AVG(logic_score) as avg FROM training_sessions WHERE user_id = $1', [req.userId]
    );
    let avgScore = 0;
    if (compAvgRow && compAvgRow.avg !== null) {
      avgScore = Math.round(Number(compAvgRow.avg) * 10) / 10;
    } else if (logicAvgRow && logicAvgRow.avg !== null) {
      avgScore = Math.round(Number(logicAvgRow.avg) * 10) / 10;
    }

    // 连续训练天数
    const days = await getAll(
      `SELECT DISTINCT DATE(created_at) as day
       FROM training_sessions WHERE user_id = $1
       ORDER BY day DESC LIMIT 365`, [req.userId]
    );
    let consecutiveDays = 0;
    if (days.length > 0) {
      const todayStr = new Date().toISOString().slice(0, 10);
      const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const mostRecentDay = String(days[0].day).slice(0, 10);
      if (mostRecentDay === todayStr || mostRecentDay === yesterdayStr) {
        consecutiveDays = 1;
        for (let i = 1; i < days.length; i++) {
          const prev = new Date(String(days[i - 1].day).slice(0, 10));
          const curr = new Date(String(days[i].day).slice(0, 10));
          const diffDays = (prev.getTime() - curr.getTime()) / 86400000;
          if (diffDays <= 1.5) {
            consecutiveDays++;
          } else {
            break;
          }
        }
      }
    }

    // 挑战互动汇总
    const challengeSummary = await getOne(
      `SELECT
        COALESCE(SUM(r.likes_count), 0) as likes_received,
        COALESCE(SUM(r.comments_count), 0) as comments_received,
        COUNT(r.id) as responses_count
      FROM topic_responses r
      WHERE r.user_id = $1`, [req.userId]
    );

    res.json({
      ...user,
      ...levelInfo,
      total_practices: totalPractices,
      avg_score: avgScore,
      consecutive_days: consecutiveDays,
      likes_received: Number(challengeSummary?.likes_received) || 0,
      comments_received: Number(challengeSummary?.comments_received) || 0,
      responses_count: Number(challengeSummary?.responses_count) || 0,
    });
  } catch (err) {
    console.error('获取个人资料失败:', err);
    res.status(500).json({ error: '获取失败' });
  }
});

// ================================================================
//  PUT /api/user/profile — 更新资料
// ================================================================
router.put('/profile', async (req, res) => {
  try {
    const { nickname, bio } = req.body;

    const updates = [];
    const params = [];
    let idx = 1;
    if (nickname !== undefined) {
      if (nickname.length > 30) return res.status(400).json({ error: '昵称最长30个字符' });
      updates.push(`nickname = $${idx++}`);
      params.push(nickname.trim());
    }
    if (bio !== undefined) {
      if (bio.length > 200) return res.status(400).json({ error: '简介最长200个字符' });
      updates.push(`bio = $${idx++}`);
      params.push(bio.trim());
    }
    if (updates.length === 0) {
      return res.status(400).json({ error: '没有可更新的字段' });
    }

    params.push(req.userId);
    await execute(`UPDATE users SET ${updates.join(', ')} WHERE id = $${idx}`, params);

    const user = await getUserProfile(req.userId);
    res.json({ success: true, user });
  } catch (err) {
    console.error('更新资料失败:', err);
    res.status(500).json({ error: '更新失败' });
  }
});

// ================================================================
//  POST /api/user/avatar — 上传头像（base64 + Vercel Blob）
// ================================================================
router.post('/avatar', async (req, res) => {
  try {
    const { image } = req.body; // base64 编码的图片数据: data:image/png;base64,...

    if (!image || typeof image !== 'string') {
      return res.status(400).json({ error: '请提供头像图片数据' });
    }

    // 检查 base64 大小（限制 2MB）
    const base64Data = image.includes(',') ? image.split(',')[1] : image;
    const sizeBytes = Math.ceil((base64Data.length * 3) / 4);
    if (sizeBytes > 2 * 1024 * 1024) {
      return res.status(400).json({ error: '头像不能超过 2MB' });
    }

    let avatarUrl = image;

    // 如果有 Vercel Blob token，上传到 Blob
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const buffer = Buffer.from(base64Data, 'base64');
        const ext = image.startsWith('data:image/png') ? 'png'
          : image.startsWith('data:image/gif') ? 'gif'
          : image.startsWith('data:image/webp') ? 'webp'
          : 'jpg';
        const { put } = require('@vercel/blob');
        const blob = await put(`avatars/${req.userId}_${Date.now()}.${ext}`, buffer, {
          access: 'public',
          contentType: `image/${ext}`,
        });
        avatarUrl = blob.url;
      } catch (blobErr) {
        console.error('Blob上传失败，使用base64兜底:', blobErr.message);
      }
    }

    await execute('UPDATE users SET avatar_url = $1 WHERE id = $2', [avatarUrl, req.userId]);

    res.json({ success: true, avatar_url: avatarUrl });
  } catch (err) {
    console.error('头像上传失败:', err);
    res.status(500).json({ error: '上传失败' });
  }
});

module.exports = router;
