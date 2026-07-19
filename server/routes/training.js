// 训练相关路由：参谋建议、练习分析、历史记录
const express = require('express');
const { getDb, getOne, getAll, runAndSave } = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { chat } = require('../services/deepseek');
const {
  rescueAdvisorPrompt,
  analyzerPrompt,
  pressureAnalyzerPrompt,
  personaRewritePrompt,
  PERSONA_CONFIG,
} = require('../prompts');

const router = express.Router();

// 所有训练路由需要登录
router.use(authMiddleware);

// POST /api/training/advice - 获取AI参谋建议
router.post('/advice', async (req, res) => {
  try {
    const { scenario } = req.body;
    if (!scenario || scenario.trim().length < 5) {
      return res.status(400).json({ error: '请至少输入5个字描述你的场景' });
    }

    const prompt = rescueAdvisorPrompt(scenario.trim());
    const response = await chat([
      { role: 'system', content: '你是一位高情商的沟通策略顾问。回复简洁有力，使用Markdown格式。' },
      { role: 'user', content: prompt },
    ]);

    // 解析AI返回：优先JSON解析，失败则回退markdown解析
    let result;
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      result = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
      // 确保必要字段存在
      if (result) {
        result.strategy = result.strategy || '';
        result.key_points = result.key_points || [];
        result.opening_example = result.opening_example || '';
        result.pitfalls = result.pitfalls || [];
        result.interruptions = result.interruptions || [];
        result.raw = response;
      }
    } catch (e) {
      result = null;
    }

    // 回退：markdown 解析（兼容旧版 prompt 或 JSON 解析失败的情况）
    if (!result || (!result.strategy && !result.key_points?.length)) {
      const lines = response.split('\n').filter(l => l.trim());
      result = {
        strategy: '',
        key_points: [],
        opening_example: '',
        pitfalls: [],
        interruptions: [],
        raw: response,
      };

      let currentSection = '';
      for (const line of lines) {
        if (line.includes('核心策略') || line.includes('策略')) {
          currentSection = 'strategy';
          continue;
        } else if (line.includes('要点') || line.includes('关键')) {
          currentSection = 'points';
          continue;
        } else if (line.includes('开场') || line.includes('范例')) {
          currentSection = 'opening';
          continue;
        } else if (line.includes('避坑') || line.includes('提醒') || line.includes('注意')) {
          currentSection = 'pitfalls';
          continue;
        }

        const text = line.replace(/^[#\-\*\s\d\.]+/, '').trim();
        if (!text) continue;

        if (currentSection === 'strategy' && !result.strategy) {
          result.strategy = text;
        } else if (currentSection === 'points') {
          result.key_points.push(text);
        } else if (currentSection === 'opening') {
          result.opening_example += text + '\n';
        } else if (currentSection === 'pitfalls') {
          result.pitfalls.push(text);
        }
      }

      // 如果解析不成功，直接用原始内容
      if (!result.strategy && !result.key_points.length) {
        result.strategy = response;
      }
    }

    // 不在此处创建训练记录 — 只有完成完整训练（/analyze）后才写入数据库
    // 避免用户仅浏览场景即产生空记录
    res.json(result);
  } catch (err) {
    console.error('AI参谋调用失败:', err);
    res.status(500).json({ error: 'AI服务暂时不可用，请重试' });
  }
});

// POST /api/training/practice - 提交练习并获取分析
router.post('/practice', async (req, res) => {
  try {
    const { scenario, practice_text, practice_duration = 0, session_id } = req.body;

    if (!practice_text || practice_text.trim().length < 10) {
      return res.status(400).json({ error: '练习内容至少10个字' });
    }

    // 1. 调用逻辑分析
    const analysisPrompt = analyzerPrompt(scenario, practice_text);
    const analysisRaw = await chat([
      { role: 'system', content: '你是一位专业的表达力教练。严格按照JSON格式输出分析结果。' },
      { role: 'user', content: analysisPrompt },
    ], { temperature: 0.3 });

    // 解析分析结果
    let analysis;
    try {
      // 尝试从返回中提取JSON
      const jsonMatch = analysisRaw.match(/\{[\s\S]*\}/);
      analysis = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
    } catch (e) {
      console.error('解析分析结果失败:', e);
    }

    if (!analysis) {
      analysis = {
        logic_score: 5,
        highlights: ['分析生成失败'],
        suggestions: ['请重试'],
        filler_words: {},
        mindmap: '分析失败',
        summary: 'AI分析出错，请重试',
      };
    }

    // 2. 并行调用5个人设改写
    const personaKeys = Object.keys(PERSONA_CONFIG);
    const personaPromises = personaKeys.map(async (key) => {
      try {
        const prompt = personaRewritePrompt(key, scenario, practice_text);
        const raw = await chat([
          { role: 'system', content: '你是一位善于模仿各种说话风格的语言高手。严格按照JSON格式输出。' },
          { role: 'user', content: prompt },
        ], { temperature: 0.8 });

        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;

        return {
          persona_key: key,
          persona_name: PERSONA_CONFIG[key].name,
          persona_alias: PERSONA_CONFIG[key].alias,
          rewrite: parsed?.rewrite || '改写生成失败',
          key_differences: parsed?.key_differences || [],
          why_better: parsed?.why_better || '',
        };
      } catch (e) {
        console.error(`人设 ${key} 改写失败:`, e);
        return {
          persona_key: key,
          persona_name: PERSONA_CONFIG[key].name,
          persona_alias: PERSONA_CONFIG[key].alias,
          rewrite: '改写生成失败，请重试',
          key_differences: [],
          why_better: '',
        };
      }
    });

    const personaResults = await Promise.all(personaPromises);

    // 3. 写入数据库（有 session_id 则更新，无则插入）
    const db = await getDb();
    let sessionId;

    if (session_id) {
      // 更新已有 session（从 advice 阶段创建的）
      runAndSave(
        `UPDATE training_sessions SET
          practice_text = ?, practice_duration = ?, logic_score = ?,
          highlights_json = ?, suggestions_json = ?, filler_words_json = ?,
          mindmap_text = ?, persona_results_json = ?, summary = ?
         WHERE id = ? AND user_id = ?`,
        [
          practice_text,
          practice_duration,
          analysis.logic_score || 5,
          JSON.stringify(analysis.highlights || []),
          JSON.stringify(analysis.suggestions || []),
          JSON.stringify(analysis.filler_words || {}),
          analysis.mindmap || '',
          JSON.stringify(personaResults),
          analysis.summary || '',
          session_id,
          req.userId,
        ]
      );
      sessionId = session_id;
    } else {
      // 兼容旧流程：直接插入新记录
      runAndSave(
        `INSERT INTO training_sessions
         (user_id, scenario, practice_text, practice_duration, logic_score,
          highlights_json, suggestions_json, filler_words_json, mindmap_text,
          persona_results_json, summary)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.userId,
          scenario,
          practice_text,
          practice_duration,
          analysis.logic_score || 5,
          JSON.stringify(analysis.highlights || []),
          JSON.stringify(analysis.suggestions || []),
          JSON.stringify(analysis.filler_words || {}),
          analysis.mindmap || '',
          JSON.stringify(personaResults),
          analysis.summary || '',
        ]
      );
      const lastRow = getOne(db.prepare(
        'SELECT MAX(id) as id FROM training_sessions WHERE user_id = ?',
        [req.userId]
      ));
      sessionId = lastRow ? lastRow.id : 0;
    }

    // 计算口水词总数
    const fillerCount = Object.values(analysis.filler_words || {}).reduce((a, b) => a + b, 0);

    res.status(201).json({
      session_id: sessionId,
      logic_score: analysis.logic_score || 5,
      highlights: analysis.highlights || [],
      suggestions: analysis.suggestions || [],
      filler_words: analysis.filler_words || {},
      filler_count: fillerCount,
      mindmap: analysis.mindmap || '',
      summary: analysis.summary || '',
      persona_results: personaResults,
    });
  } catch (err) {
    console.error('练习分析失败:', err);
    res.status(500).json({ error: '分析失败，请重试' });
  }
});

// POST /api/training/analyze - v2.0 五维分析（替代旧 /practice）
router.post('/analyze', async (req, res) => {
  try {
    const {
      scenario,
      transcript,
      audio_features,
      practice_duration = 0,
      interruptions,
      advice_json,
    } = req.body;

    if (!transcript || transcript.trim().length < 10) {
      return res.status(400).json({ error: '发言内容至少10个字' });
    }

    const audioFeaturesStr = audio_features ? JSON.stringify(audio_features) : '';
    const interruptionsStr = interruptions ? JSON.stringify(interruptions) : '';

    // 1. 调用五维分析（温度 0.3，确保评分稳定）
    const analysisPrompt = pressureAnalyzerPrompt(
      scenario, transcript.trim(), audioFeaturesStr, interruptionsStr
    );
    const analysisRaw = await chat([
      { role: 'system', content: '你是一位专业的表达力教练。严格按照JSON格式输出分析结果。' },
      { role: 'user', content: analysisPrompt },
    ], { temperature: 0.3 });

    let analysis;
    try {
      const jsonMatch = analysisRaw.match(/\{[\s\S]*\}/);
      analysis = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
    } catch (e) {
      console.error('解析五维分析结果失败:', e);
    }

    if (!analysis) {
      analysis = {
        logic_score: 5, fluency_score: 5, adaptability_score: 5,
        voice_stability_score: 5, speed_control_score: 5,
        highlights: ['分析生成失败'],
        suggestions: ['请重试'],
        filler_words: {},
        mindmap: '分析失败',
        summary: 'AI分析出错，请重试',
      };
    }

    // 2. 并行调用5个人设改写（复用现有逻辑）
    const personaKeys = Object.keys(PERSONA_CONFIG);
    const personaPromises = personaKeys.map(async (key) => {
      try {
        const prompt = personaRewritePrompt(key, scenario, transcript);
        const raw = await chat([
          { role: 'system', content: '你是一位善于模仿各种说话风格的语言高手。严格按照JSON格式输出。' },
          { role: 'user', content: prompt },
        ], { temperature: 0.8 });

        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;

        return {
          persona_key: key,
          persona_name: PERSONA_CONFIG[key].name,
          persona_alias: PERSONA_CONFIG[key].alias,
          rewrite: parsed?.rewrite || '改写生成失败',
          key_differences: parsed?.key_differences || [],
          why_better: parsed?.why_better || '',
        };
      } catch (e) {
        console.error(`人设 ${key} 改写失败:`, e);
        return {
          persona_key: key,
          persona_name: PERSONA_CONFIG[key].name,
          persona_alias: PERSONA_CONFIG[key].alias,
          rewrite: '改写生成失败，请重试',
          key_differences: [],
          why_better: '',
        };
      }
    });

    const personaResults = await Promise.all(personaPromises);

    // 3. 计算综合评分
    const voiceScore = (analysis.voice_stability_score || 5) * 0.53
                     + (analysis.speed_control_score || 5) * 0.47;
    const compositeScore = Math.round((
      (analysis.logic_score || 5) * 0.35 +
      (analysis.fluency_score || 5) * 0.25 +
      (analysis.adaptability_score || 5) * 0.25 +
      voiceScore * 0.15
    ) * 10) / 10;

    // 4. 写入数据库（始终 INSERT 新记录 — 只有完整训练才入库）
    const db = await getDb();

    runAndSave(
      `INSERT INTO training_sessions
       (user_id, scenario, advice_json, practice_text, practice_duration,
        logic_score, fluency_score, adaptability_score,
        voice_stability_score, speed_control_score, composite_score,
        highlights_json, suggestions_json, filler_words_json, mindmap_text,
        persona_results_json, audio_features_json, interruptions_json,
        training_mode, summary)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.userId,
        scenario || '',
        advice_json || '',
        transcript.trim(),
        practice_duration,
        analysis.logic_score || 5,
        analysis.fluency_score || 5,
        analysis.adaptability_score || 5,
        analysis.voice_stability_score || 5,
        analysis.speed_control_score || 5,
        compositeScore,
        JSON.stringify(analysis.highlights || []),
        JSON.stringify(analysis.suggestions || []),
        JSON.stringify(analysis.filler_words || {}),
        analysis.mindmap || '',
        JSON.stringify(personaResults),
        audioFeaturesStr,
        interruptionsStr,
        'pressure',
        analysis.summary || '',
      ]
    );

    // XP 奖励：完成训练 +10
    runAndSave('UPDATE users SET total_xp = total_xp + 10 WHERE id = ?', [req.userId]);

    const lastRow = getOne(db.prepare(
      'SELECT MAX(id) as id FROM training_sessions WHERE user_id = ?',
      [req.userId]
    ));
    const sessionId = lastRow ? lastRow.id : 0;

    // 计算口水词总数
    const fillerCount = Object.values(analysis.filler_words || {}).reduce((a, b) => a + b, 0);

    res.status(201).json({
      session_id: sessionId,
      composite_score: compositeScore,
      logic_score: analysis.logic_score || 5,
      fluency_score: analysis.fluency_score || 5,
      adaptability_score: analysis.adaptability_score || 5,
      voice_stability_score: analysis.voice_stability_score || 5,
      speed_control_score: analysis.speed_control_score || 5,
      highlights: analysis.highlights || [],
      suggestions: analysis.suggestions || [],
      filler_words: analysis.filler_words || {},
      filler_count: fillerCount,
      mindmap: analysis.mindmap || '',
      summary: analysis.summary || '',
      persona_results: personaResults,
      practice_text: transcript.trim(),
      practice_duration: practice_duration,
      interruptions_json: interruptionsStr,  // 原始 JSON 字符串，前端 parseInterruptions 解析
    });
  } catch (err) {
    console.error('五维分析失败:', err);
    res.status(500).json({ error: '分析失败，请重试' });
  }
});

// GET /api/training/history - 获取训练历史
router.get('/history', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const offset = parseInt(req.query.offset) || 0;

    const db = await getDb();
    const totalRow = getOne(db.prepare(
      'SELECT COUNT(*) as count FROM training_sessions WHERE user_id = ?', [req.userId]
    ));
    const total = totalRow ? totalRow.count : 0;

    const sessions = getAll(db.prepare(
      `SELECT id, scenario, logic_score, composite_score, training_mode,
              fluency_score, adaptability_score, voice_stability_score,
              speed_control_score, filler_words_json, practice_duration, created_at
       FROM training_sessions WHERE user_id = ?
       ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [req.userId, limit, offset]
    ));

    // 计算每条记录的口水词总数 + 映射所有 v2.0 字段
    const sessionsWithCount = sessions.map(s => {
      let fillerCount = 0;
      try {
        const fw = JSON.parse(s.filler_words_json || '{}');
        fillerCount = Object.values(fw).reduce((a, b) => a + b, 0);
      } catch (e) { /* ignore */ }
      return {
        id: s.id,
        scenario: s.scenario,
        logic_score: s.logic_score,
        composite_score: s.composite_score,
        training_mode: s.training_mode,
        fluency_score: s.fluency_score,
        adaptability_score: s.adaptability_score,
        voice_stability_score: s.voice_stability_score,
        speed_control_score: s.speed_control_score,
        filler_count: fillerCount,
        practice_duration: s.practice_duration,
        created_at: s.created_at,
      };
    });

    res.json({ total, sessions: sessionsWithCount });
  } catch (err) {
    console.error('获取历史失败:', err);
    res.status(500).json({ error: '获取失败' });
  }
});

// GET /api/training/scenarios - 获取预设场景库（10个场景，3分类）
router.get('/scenarios', async (req, res) => {
  const scenarios = [
    // 职场 (4个)
    { id: 1, category: 'workplace', title: '向领导汇报工作进度', icon: '📊', difficulty: 3, description: '向领导汇报项目进展，数据清晰有说服力' },
    { id: 2, category: 'workplace', title: '向老板提加薪', icon: '💰', difficulty: 5, description: '有理有据地提出加薪请求，展现自身价值' },
    { id: 3, category: 'workplace', title: '团队会议中表达不同意见', icon: '🤝', difficulty: 4, description: '在会议上委婉但坚定地提出不同观点' },
    { id: 4, category: 'workplace', title: '拒绝同事不合理请求', icon: '🙅', difficulty: 3, description: '有技巧地说"不"，不伤和气也不委屈自己' },
    // 社交 (3个)
    { id: 5, category: 'social', title: '公司聚餐给领导敬酒', icon: '🍻', difficulty: 4, description: '在应酬场合大方得体地表达敬意' },
    { id: 6, category: 'social', title: '在聚会上认识新朋友', icon: '🎉', difficulty: 2, description: '自然地破冰寒暄，给人留下好印象' },
    { id: 7, category: 'social', title: '应对亲戚催婚提问', icon: '😅', difficulty: 3, description: '面对亲戚盘问，幽默化解又不失体面' },
    // 生活 (3个)
    { id: 8, category: 'life', title: '向邻居投诉噪音问题', icon: '🏠', difficulty: 3, description: '处理好邻里关系的同时解决实际问题' },
    { id: 9, category: 'life', title: '在餐厅退换不满意的菜品', icon: '🍽️', difficulty: 2, description: '礼貌而坚定地维护自己的消费权益' },
    { id: 10, category: 'life', title: '向客服投诉服务问题', icon: '📞', difficulty: 3, description: '冷静有条理地表达诉求，争取合理解决' },
  ];

  const categories = [
    { key: 'workplace', label: '💼 职场', count: 4 },
    { key: 'social', label: '🎭 社交', count: 3 },
    { key: 'life', label: '🏡 生活', count: 3 },
  ];

  res.json({ scenarios, categories });
});

// GET /api/training/:id - 获取单次训练详情
router.get('/:id', async (req, res) => {
  try {
    const db = await getDb();
    const session = getOne(db.prepare(
      'SELECT * FROM training_sessions WHERE id = ? AND user_id = ?',
      [req.params.id, req.userId]
    ));

    if (!session) {
      return res.status(404).json({ error: '记录不存在' });
    }

    // 解析JSON字段
    const result = { ...session };
    try { result.highlights = JSON.parse(session.highlights_json || '[]'); } catch (e) { result.highlights = []; }
    try { result.suggestions = JSON.parse(session.suggestions_json || '[]'); } catch (e) { result.suggestions = []; }
    try { result.filler_words = JSON.parse(session.filler_words_json || '{}'); } catch (e) { result.filler_words = {}; }
    try { result.persona_results = JSON.parse(session.persona_results_json || '[]'); } catch (e) { result.persona_results = []; }
    try { result.advice = JSON.parse(session.advice_json || '{}'); } catch (e) { result.advice = {}; }
    try { result.interruptions = JSON.parse(session.interruptions_json || '[]'); } catch (e) { result.interruptions = []; }
    try { result.audio_features = JSON.parse(session.audio_features_json || '{}'); } catch (e) { result.audio_features = {}; }
    // mindmap_text → mindmap（前端用 mindmap 访问）
    result.mindmap = session.mindmap_text || '';

    res.json(result);
  } catch (err) {
    console.error('获取详情失败:', err);
    res.status(500).json({ error: '获取失败' });
  }
});

// DELETE /api/training/:id - 删除训练记录
router.delete('/:id', async (req, res) => {
  try {
    const db = await getDb();
    const session = getOne(db.prepare(
      'SELECT id FROM training_sessions WHERE id = ? AND user_id = ?',
      [req.params.id, req.userId]
    ));
    if (!session) {
      return res.status(404).json({ error: '记录不存在' });
    }

    runAndSave('DELETE FROM training_sessions WHERE id = ?', [req.params.id]);
    res.json({ message: '已删除' });
  } catch (err) {
    console.error('删除失败:', err);
    res.status(500).json({ error: '删除失败' });
  }
});

module.exports = router;
