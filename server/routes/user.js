// 用户路由：统计 + 个人资料 + 头像上传
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb, getOne, getAll, runAndSave } = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

// —— 头像上传配置 ——
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads', 'avatars');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${req.userId}_${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('仅支持 jpg/png/gif/webp 格式'));
    }
  },
});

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

// —— 获取用户完整资料（不对外暴露密码） ——
function getUserProfile(db, userId) {
  return getOne(db.prepare(
    'SELECT id, username, nickname, avatar_url, bio, total_xp, created_at FROM users WHERE id = ?',
    [userId]
  ));
}

// ================================================================
//  GET /api/user/stats — 获取统计数据（含 XP、等级、互动汇总）
// ================================================================
router.get('/stats', async (req, res) => {
  try {
    const db = await getDb();

    // —— 基础训练统计 ——
    const totalRow = getOne(db.prepare(
      'SELECT COUNT(*) as count FROM training_sessions WHERE user_id = ?', [req.userId]
    ));
    const totalPractices = totalRow ? totalRow.count : 0;

    const compAvgRow = getOne(db.prepare(
      'SELECT AVG(composite_score) as avg FROM training_sessions WHERE user_id = ? AND composite_score > 0', [req.userId]
    ));
    const logicAvgRow = getOne(db.prepare(
      'SELECT AVG(logic_score) as avg FROM training_sessions WHERE user_id = ?', [req.userId]
    ));
    let avgScore = 0;
    if (compAvgRow && compAvgRow.avg !== null) {
      avgScore = Math.round(compAvgRow.avg * 10) / 10;
    } else if (logicAvgRow && logicAvgRow.avg !== null) {
      avgScore = Math.round(logicAvgRow.avg * 10) / 10;
    }

    const dimAvg = (col) => {
      const row = getOne(db.prepare(
        `SELECT AVG(${col}) as avg FROM training_sessions WHERE user_id = ? AND ${col} > 0`, [req.userId]
      ));
      return row && row.avg !== null ? Math.round(row.avg * 10) / 10 : 0;
    };
    const avgLogic = dimAvg('logic_score');
    const avgFluency = dimAvg('fluency_score');
    const avgAdaptability = dimAvg('adaptability_score');
    const avgVoiceStability = dimAvg('voice_stability_score');
    const avgSpeedControl = dimAvg('speed_control_score');

    // —— 连续训练天数（修正版） ——
    const days = getAll(db.prepare(
      `SELECT DISTINCT DATE(created_at) as day
       FROM training_sessions WHERE user_id = ?
       ORDER BY day DESC LIMIT 365`, [req.userId]
    ));

    let consecutiveDays = 0;
    if (days.length > 0) {
      const todayStr = new Date().toISOString().slice(0, 10); // YYYY-MM-DD 本地时间
      const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

      const mostRecentDay = days[0].day; // 已是 YYYY-MM-DD 字符串
      if (mostRecentDay === todayStr || mostRecentDay === yesterdayStr) {
        consecutiveDays = 1;
        for (let i = 1; i < days.length; i++) {
          const prev = new Date(days[i - 1].day);
          const curr = new Date(days[i].day);
          const diffDays = (prev.getTime() - curr.getTime()) / 86400000;
          if (diffDays <= 1.5) {
            consecutiveDays++;
          } else {
            break;
          }
        }
      }
    }

    // —— 用户 XP 与等级 ——
    const user = getUserProfile(db, req.userId);
    const totalXp = user?.total_xp || 0;
    const levelInfo = calcLevel(totalXp);

    // —— 挑战互动汇总 ——
    const challengeSummary = getOne(db.prepare(`
      SELECT
        COALESCE(SUM(r.likes_count), 0) as likes_received,
        COALESCE(SUM(r.comments_count), 0) as comments_received,
        COUNT(r.id) as responses_count
      FROM topic_responses r
      WHERE r.user_id = ?
    `, [req.userId]));

    // —— 收藏数 ——
    const favRow = getOne(db.prepare(
      'SELECT COUNT(*) as count FROM favorites WHERE user_id = ?', [req.userId]
    ));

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
      favorites_count: favRow ? favRow.count : 0,
      ...levelInfo,
      likes_received: challengeSummary?.likes_received || 0,
      comments_received: challengeSummary?.comments_received || 0,
      responses_count: challengeSummary?.responses_count || 0,
    });
  } catch (err) {
    console.error('获取统计失败:', err);
    res.status(500).json({ error: '获取失败' });
  }
});

// ================================================================
//  GET /api/user/profile — 获取个人资料
// ================================================================
router.get('/profile', async (req, res) => {
  try {
    const db = await getDb();
    const user = getUserProfile(db, req.userId);
    if (!user) return res.status(404).json({ error: '用户不存在' });

    const levelInfo = calcLevel(user.total_xp || 0);

    // 训练统计
    const totalRow = getOne(db.prepare(
      'SELECT COUNT(*) as count FROM training_sessions WHERE user_id = ?', [req.userId]
    ));
    const totalPractices = totalRow ? totalRow.count : 0;

    const compAvgRow = getOne(db.prepare(
      'SELECT AVG(composite_score) as avg FROM training_sessions WHERE user_id = ? AND composite_score > 0', [req.userId]
    ));
    const logicAvgRow = getOne(db.prepare(
      'SELECT AVG(logic_score) as avg FROM training_sessions WHERE user_id = ?', [req.userId]
    ));
    let avgScore = 0;
    if (compAvgRow && compAvgRow.avg !== null) {
      avgScore = Math.round(compAvgRow.avg * 10) / 10;
    } else if (logicAvgRow && logicAvgRow.avg !== null) {
      avgScore = Math.round(logicAvgRow.avg * 10) / 10;
    }

    // 连续训练天数
    const days = getAll(db.prepare(
      `SELECT DISTINCT DATE(created_at) as day
       FROM training_sessions WHERE user_id = ?
       ORDER BY day DESC LIMIT 365`, [req.userId]
    ));
    let consecutiveDays = 0;
    if (days.length > 0) {
      const todayStr = new Date().toISOString().slice(0, 10);
      const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const mostRecentDay = days[0].day;
      if (mostRecentDay === todayStr || mostRecentDay === yesterdayStr) {
        consecutiveDays = 1;
        for (let i = 1; i < days.length; i++) {
          const prev = new Date(days[i - 1].day);
          const curr = new Date(days[i].day);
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
    const challengeSummary = getOne(db.prepare(`
      SELECT
        COALESCE(SUM(r.likes_count), 0) as likes_received,
        COALESCE(SUM(r.comments_count), 0) as comments_received,
        COUNT(r.id) as responses_count
      FROM topic_responses r
      WHERE r.user_id = ?
    `, [req.userId]));

    res.json({
      ...user,
      ...levelInfo,
      total_practices: totalPractices,
      avg_score: avgScore,
      consecutive_days: consecutiveDays,
      likes_received: challengeSummary?.likes_received || 0,
      comments_received: challengeSummary?.comments_received || 0,
      responses_count: challengeSummary?.responses_count || 0,
    });
  } catch (err) {
    console.error('获取个人资料失败:', err);
    res.status(500).json({ error: '获取失败' });
  }
});

// ================================================================
//  PUT /api/user/profile — 更新资料（昵称、简介）
// ================================================================
router.put('/profile', async (req, res) => {
  try {
    const { nickname, bio } = req.body;
    const db = await getDb();

    // 只更新提供的字段
    const updates = [];
    const params = [];
    if (nickname !== undefined) {
      if (nickname.length > 30) return res.status(400).json({ error: '昵称最长30个字符' });
      updates.push('nickname = ?');
      params.push(nickname.trim());
    }
    if (bio !== undefined) {
      if (bio.length > 200) return res.status(400).json({ error: '简介最长200个字符' });
      updates.push('bio = ?');
      params.push(bio.trim());
    }
    if (updates.length === 0) {
      return res.status(400).json({ error: '没有可更新的字段' });
    }

    params.push(req.userId);
    runAndSave(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    const user = getUserProfile(db, req.userId);
    res.json({ success: true, user });
  } catch (err) {
    console.error('更新资料失败:', err);
    res.status(500).json({ error: '更新失败' });
  }
});

// ================================================================
//  POST /api/user/avatar — 上传头像
// ================================================================
router.post('/avatar', (req, res) => {
  upload.single('avatar')(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: '头像不能超过 2MB' });
        }
        return res.status(400).json({ error: '上传失败: ' + err.message });
      }
      return res.status(400).json({ error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ error: '请选择头像文件' });
    }

    try {
      const db = await getDb();
      // 构建相对 URL 路径
      const avatarUrl = `/uploads/avatars/${req.file.filename}`;
      runAndSave('UPDATE users SET avatar_url = ? WHERE id = ?', [avatarUrl, req.userId]);

      res.json({ success: true, avatar_url: avatarUrl });
    } catch (e) {
      console.error('保存头像路径失败:', e);
      res.status(500).json({ error: '保存失败' });
    }
  });
});

module.exports = router;
