// 定时任务调度器 — 热点挑战每日话题刷新
const cron = require('node-cron');
const { getDb, getAll, runAndSave, getOne } = require('./db');
const { chat } = require('./services/deepseek');
const { generateTopicsPrompt } = require('./prompts');

/** 今天的日期字符串 */
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

/** 执行话题生成 */
async function generateDailyTopics() {
  console.log('[调度器] 检查今日话题...');
  try {
    const db = await getDb();
    if (!db) {
      console.log('[调度器] 数据库未就绪，跳过');
      return;
    }

    // 检查今日是否已有话题
    const existing = getAll(db.prepare(
      'SELECT id FROM hot_topics WHERE topic_date = ?', [todayStr()]
    ));
    if (existing.length > 0) {
      console.log(`[调度器] 今日已有 ${existing.length} 个话题，跳过生成`);
      return;
    }

    console.log('[调度器] 今日无话题，开始生成...');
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
      console.log('[调度器] AI返回解析失败，原始内容:', raw.slice(0, 200));
      topics = [];
    }

    if (!Array.isArray(topics) || topics.length === 0) {
      console.log('[调度器] 话题生成失败：AI未返回有效数据');
      return;
    }

    // 写入数据库
    for (let i = 0; i < topics.length; i++) {
      const t = topics[i];
      if (!t.title) continue;
      runAndSave(
        'INSERT INTO hot_topics (title, description, source, category, topic_date, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
        [t.title, t.description || '', t.source || '综合来源', t.category || '社会', todayStr(), i]
      );
    }

    console.log(`[调度器] ✅ 成功生成 ${topics.length} 个今日话题`);
  } catch (err) {
    console.error('[调度器] 话题生成出错:', err.message);
  }
}

/** 启动调度器 */
function startScheduler() {
  // 每天 12:00 执行
  cron.schedule('0 12 * * *', () => {
    console.log('[调度器] ⏰ 12:00 触发话题刷新');
    generateDailyTopics();
  });

  console.log('[调度器] 📅 已注册每日 12:00 话题刷新任务');

  // 服务启动后延迟 3 秒检查（等数据库初始化完毕）
  setTimeout(() => {
    generateDailyTopics();
  }, 3000);
}

module.exports = { startScheduler, generateDailyTopics };
