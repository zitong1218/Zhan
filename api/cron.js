// Vercel Cron — 每日话题生成
// 通过 vercel.json crons 配置定时触发 GET /api/cron/generate-topics
const express = require('express');
const { getAll, execute } = require('../../lib/db');
const { chat } = require('../../lib/deepseek');
const { generateTopicsPrompt } = require('../../server/prompts');

const router = express.Router();

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// GET /api/cron/generate-topics — Vercel Cron 触发
router.get('/generate-topics', async (req, res) => {
  try {
    // 检查今日是否已有话题
    const existing = await getAll(
      'SELECT id FROM hot_topics WHERE topic_date = $1', [todayStr()]
    );
    if (existing.length > 0) {
      console.log(`[Cron] 今日已有 ${existing.length} 个话题，跳过生成`);
      return res.json({ message: '今日话题已存在', count: existing.length, skipped: true });
    }

    console.log('[Cron] 今日无话题，开始生成...');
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
      console.log('[Cron] AI返回解析失败');
      topics = [];
    }

    if (!Array.isArray(topics) || topics.length === 0) {
      return res.status(500).json({ error: '话题生成失败' });
    }

    for (let i = 0; i < topics.length; i++) {
      const t = topics[i];
      if (!t.title) continue;
      await execute(
        `INSERT INTO hot_topics (title, description, source, category, topic_date, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [t.title, t.description || '', t.source || '综合来源', t.category || '社会', todayStr(), i]
      );
    }

    console.log(`[Cron] ✅ 成功生成 ${topics.length} 个今日话题`);
    res.json({ message: `成功生成 ${topics.length} 个话题`, count: topics.length });
  } catch (err) {
    console.error('[Cron] 话题生成出错:', err.message);
    res.status(500).json({ error: '话题生成失败: ' + err.message });
  }
});

module.exports = router;
