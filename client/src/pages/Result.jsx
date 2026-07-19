// 训练结果页 — v2.0 升级：五维评分 + 雷达图 + 打断回顾 + 旧版兼容
import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { api } from '../utils/api';
import { PERSONAS, PERSONA_LIST } from '../data/personas';
import { useToast } from '../components/Toast';
import NavBar from '../components/NavBar';
import ScoreRing from '../components/ScoreRing';
import RadarChart from '../components/RadarChart';

// —— 常量 ——

const INT_META = {
  question:  { label: '质疑', emoji: '❓', color: '#e74c3c' },
  shift:     { label: '转移话题', emoji: '🔄', color: '#f0a04b' },
  challenge: { label: '挑战', emoji: '⚡', color: '#8e44ad' },
};

const DIM_CONFIG = [
  { key: 'logic_score',          label: '逻辑力',   icon: '🧠', color: '#1a2744' },
  { key: 'fluency_score',        label: '流畅度',   icon: '💬', color: '#27ae60' },
  { key: 'adaptability_score',   label: '应变力',   icon: '🛡️', color: '#f0a04b' },
  { key: 'voice_stability_score', label: '声音稳定性', icon: '🎵', color: '#8e44ad' },
  { key: 'speed_control_score',  label: '节奏控制',  icon: '⏱️', color: '#e74c3c' },
];

// —— 工具函数 ——

/** 解析 interruptions_json（可能是字符串或已解析的数组） */
function parseInterruptions(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try { return JSON.parse(raw); } catch { return []; }
}

/** 格式化秒数为 M:SS */
function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '--';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** 将原始 session 标准化为 v2.0 展示格式（兼容旧数据） */
function normalizeSession(session) {
  const isV2 = session.composite_score != null && session.composite_score > 0;
  const dimensions = DIM_CONFIG.map(d => ({
    ...d,
    value: session[d.key] || 0,
    max: 10,
  }));
  return {
    ...session,
    isV2,
    dimensions,
    compositeScore: isV2 ? session.composite_score : (session.logic_score || 0),
    interruptions: parseInterruptions(session.interruptions_json),
  };
}

// ================================================================
//  组件
// ================================================================

export default function Result() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [session, setSession] = useState(null);
  const [selectedPersona, setSelectedPersona] = useState('doer');
  const [isFavorited, setIsFavorited] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [archivePersona, setArchivePersona] = useState(null);

  // 标准化 session 数据
  const sess = useMemo(() => session ? normalizeSession(session) : null, [session]);

  // 加载数据：优先使用传入的 state，否则从 API 获取
  useEffect(() => {
    if (location.state?.sessionData) {
      setSession(location.state.sessionData);
      setLoading(false);
    } else if (id) {
      api.training.getDetail(id)
        .then(data => { setSession(data); setLoading(false); })
        .catch(() => { toast('加载结果失败'); setLoading(false); });
    }
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // —— Loading ——
  if (loading) {
    return (
      <div className="screen">
        <div className="loading-box">
          <div className="spinner" />
          <div className="loading-text">加载分析报告...</div>
        </div>
      </div>
    );
  }

  // —— 无数据 ——
  if (!sess) {
    return (
      <div className="screen">
        <div className="header">
          <button className="back-btn" onClick={() => navigate('/')}>←</button>
          <div className="title">结果不存在</div>
        </div>
        <div className="empty-state">
          <div className="empty-text">找不到该训练记录</div>
          <button className="btn btn-primary" onClick={() => navigate('/')}>返回首页</button>
        </div>
      </div>
    );
  }

  // —— 派生数据 ——
  const currentPersona = sess.persona_results?.find(p => p.persona_key === selectedPersona);
  const personaData = PERSONAS[selectedPersona];
  const fillerCount = Object.values(sess.filler_words || {}).reduce((a, b) => a + b, 0);
  const hasHighlights = sess.highlights?.length > 0;
  const hasSuggestions = sess.suggestions?.length > 0;
  const hasInterruptions = sess.interruptions.length > 0;

  // —— 收藏 ——
  const handleFavorite = async () => {
    if (!currentPersona) return;
    try {
      await api.favorites.add({
        session_id: sess.session_id || id,
        content: currentPersona.rewrite,
        persona_key: selectedPersona,
        type: 'persona',
      });
      setIsFavorited(true);
      toast('⭐ 已收藏到个人中心');
    } catch (err) {
      toast(err.message || '收藏失败');
    }
  };

  // —— 人设详情弹窗 ——
  const openArchive = (key) => {
    setArchivePersona(PERSONAS[key]);
    setShowArchiveModal(true);
  };

  // —— 思维导图渲染 ——
  const renderMindmap = (text) => {
    if (!text) return <div style={{ color: '#b2bec3', textAlign: 'center', padding: 12 }}>暂无思维导图数据</div>;
    const lines = text.split('\n').filter(l => l.trim());
    return lines.map((line, i) => {
      const indent = line.search(/\S/);
      const level = Math.min(Math.floor(indent / 2), 2);
      const content = line.trim();
      return (
        <div key={i} className={`mindmap-node lv${level}`}>
          <span className={`dot ${level === 0 ? 'root' : level === 1 ? 'child' : 'leaf'}`} />
          {content}
        </div>
      );
    });
  };

  // ================================================================
  //  渲染
  // ================================================================
  return (
    <div className="screen">
      {/* ===== Header ===== */}
      <div className="header">
        <button className="back-btn" onClick={() => navigate('/')}>←</button>
        <div style={{ flex: 1 }}>
          <div className="title">✨ 分析完成</div>
        </div>
      </div>

      <div className="scroll-area">
        {/* ================================================================ */}
        {/*  综合评分区：ScoreRing + 基础数据                                    */}
        {/* ================================================================ */}
        <div style={{ textAlign: 'center', padding: '4px 0' }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: '#1a2744' }}>
            📊 表达力分析报告
          </div>
          {!sess.isV2 && (
            <div style={{ fontSize: 11, color: '#b2bec3', marginTop: 2 }}>
              （旧版数据，仅展示逻辑维度）
            </div>
          )}
        </div>

        {/* ScoreRing */}
        <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0' }}>
          <ScoreRing score={sess.compositeScore} max={10} size={150} />
        </div>

        {/* 基础数据 */}
        <div className="stats-summary">
          <div className="stat-item">
            <div className="stat-val">{formatDuration(sess.practice_duration)}</div>
            <div className="stat-lbl">发言时长</div>
          </div>
          <div className="stat-item">
            <div className="stat-val" style={{ color: fillerCount > 3 ? '#c0392b' : '#1a2744' }}>
              {fillerCount}次
            </div>
            <div className="stat-lbl">口水词</div>
          </div>
        </div>

        {/* 口水词标签 */}
        {Object.keys(sess.filler_words || {}).length > 0 && (
          <>
            <div className="badge-list" style={{ justifyContent: 'center' }}>
              {Object.entries(sess.filler_words).map(([word, count]) => (
                <span key={word} className="badge">"{word}" ×{count}</span>
              ))}
            </div>
            <div style={{ fontSize: 12, color: '#b2bec3', textAlign: 'center' }}>
              💡 停顿比"然后"更有力量。试着在需要思考的地方沉默1秒。
            </div>
          </>
        )}

        {/* ================================================================ */}
        {/*  五维能力详情（v2.0）或单维度（旧版兼容）                            */}
        {/* ================================================================ */}
        <div className="card">
          <div className="card-title">
            {sess.isV2 ? '📈 五维能力分析' : '📈 能力分析（仅逻辑维度）'}
          </div>
          {sess.dimensions.map(d => (
            <div key={d.key} className="dim-row">
              <span className="dim-icon">{d.icon}</span>
              <span className="dim-label">{d.label}</span>
              <div className="dim-bar-wrap">
                <div
                  className="dim-bar-fill"
                  style={{
                    width: `${Math.min(100, (d.value / d.max) * 100)}%`,
                    background: d.value > 0 ? d.color : '#e8ecf1',
                  }}
                />
              </div>
              <span className="dim-val" style={{ color: d.value > 0 ? d.color : '#b2bec3' }}>
                {d.value > 0 ? d.value.toFixed(1) : '--'}
              </span>
            </div>
          ))}
        </div>

        {/* ================================================================ */}
        {/*  雷达图                                                            */}
        {/* ================================================================ */}
        {sess.isV2 && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div className="card-title" style={{ alignSelf: 'flex-start' }}>🎯 能力雷达图</div>
            <RadarChart dimensions={sess.dimensions} size={240} />
          </div>
        )}

        {/* ================================================================ */}
        {/*  总结                                                              */}
        {/* ================================================================ */}
        {sess.summary && (
          <div className="card" style={{ borderLeft: '3px solid #f0a04b' }}>
            <div className="card-text" style={{ fontStyle: 'italic' }}>{sess.summary}</div>
          </div>
        )}

        {/* ================================================================ */}
        {/*  亮点                                                              */}
        {/* ================================================================ */}
        {hasHighlights && (
          <div className="card">
            <div className="card-title">🌟 表达亮点</div>
            <div style={{ fontSize: 14, lineHeight: 1.8 }}>
              {sess.highlights.map((h, i) => <div key={i}>• {h}</div>)}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/*  建议                                                              */}
        {/* ================================================================ */}
        {hasSuggestions && (
          <div className="card" style={{ borderLeft: '3px solid #f0a04b' }}>
            <div className="card-title">💡 改进建议</div>
            <div style={{ fontSize: 14, lineHeight: 1.8 }}>
              {sess.suggestions.map((s, i) => <div key={i}>• {s}</div>)}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/*  🆕 打断回顾（v2.0 新增）                                          */}
        {/* ================================================================ */}
        {hasInterruptions && (
          <div className="card int-review">
            <div className="card-title">⚡ 面对突发打断</div>
            <div style={{ fontSize: 12, color: '#b2bec3', marginBottom: 4 }}>
              训练中共遭遇 {sess.interruptions.length} 次打断
            </div>
            {sess.interruptions.map((ir, i) => {
              const meta = INT_META[ir.type] || {};
              return (
                <div key={i} className="int-review-item">
                  {/* 头部：时间 + 类型标签 */}
                  <div className="int-head">
                    <span style={{ color: '#636e72', fontWeight: 600 }}>
                      {ir.triggered_at != null ? `${Math.floor(ir.triggered_at)}s` : `#${i + 1}`}
                    </span>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 3,
                      padding: '1px 8px', borderRadius: 10, fontSize: 11, fontWeight: 600,
                      color: '#fff', background: meta.color || '#e74c3c',
                    }}>
                      {meta.emoji} {meta.label}
                    </span>
                  </div>
                  {/* 打断文本 */}
                  <div className="int-text">"{ir.text}"</div>
                  {/* 用户回应 */}
                  {ir.user_response && (
                    <div className="int-response">
                      <span style={{ fontSize: 11, color: '#b2bec3' }}>你的回应：</span>
                      {ir.user_response}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ================================================================ */}
        {/*  思维导图                                                          */}
        {/* ================================================================ */}
        <div className="card">
          <div className="card-title">🧠 思维导图（你的表达逻辑）</div>
          <div className="mindmap">
            {renderMindmap(sess.mindmap)}
          </div>
          <div style={{ fontSize: 12, color: '#b2bec3', marginTop: 8, textAlign: 'center' }}>
            👆 你的逻辑框架分析
          </div>
        </div>

        {/* ================================================================ */}
        {/*  人设切换区                                                        */}
        {/* ================================================================ */}
        <div className="section-divider">── 试试换成"他"怎么说 ──</div>

        <div className="persona-row">
          {PERSONA_LIST.map(p => (
            <div
              key={p.key}
              className={`persona-card ${selectedPersona === p.key ? 'selected' : ''}`}
              onClick={() => setSelectedPersona(p.key)}
            >
              <div className="p-avatar" style={{ background: p.color }}>{p.emoji}</div>
              <div className="p-name">{p.name}</div>
              <div className="p-tag">{p.alias}</div>
              <div className="p-info" onClick={(e) => { e.stopPropagation(); openArchive(p.key); }}>📖 特点</div>
            </div>
          ))}
        </div>

        {/* 选中人设的改写版本 */}
        {currentPersona && (
          <div className="compare-box persona">
            <div className="cb-label">💬 换成「{currentPersona.persona_name}·{currentPersona.persona_alias}」怎么说</div>
            <div className="cb-content">{currentPersona.rewrite}</div>
            {currentPersona.why_better && (
              <div className="cb-why">💡 {currentPersona.why_better}</div>
            )}
          </div>
        )}

        {/* 原始版本 */}
        {sess.practice_text && (
          <div className="compare-box original">
            <div className="cb-label">📝 你的原始版本</div>
            <div className="cb-content">{sess.practice_text}</div>
          </div>
        )}

        {/* ================================================================ */}
        {/*  操作按钮                                                          */}
        {/* ================================================================ */}
        <div className="btn-row">
          <button className="btn btn-primary" onClick={handleFavorite} disabled={isFavorited}>
            {isFavorited ? '✅ 已收藏' : '💾 收藏这段话'}
          </button>
          <button className="btn btn-outline" onClick={() => navigate('/rescue')}>
            🔄 再练一遍
          </button>
        </div>

        <button className="btn btn-ghost btn-sm btn-block" onClick={() => navigate('/personas')} style={{ marginTop: 4 }}>
          📖 浏览人设档案馆
        </button>

        <button className="btn btn-outline btn-sm btn-block" onClick={() => navigate('/history')} style={{ marginTop: 0 }}>
          📋 查看训练记录
        </button>
      </div>

      {/* ===== 底部导航（v2.0 新增） ===== */}
      <NavBar />

      {/* ================================================================ */}
      {/*  人设详情弹窗                                                      */}
      {/* ================================================================ */}
      {showArchiveModal && archivePersona && (
        <div className="modal-overlay" onClick={() => setShowArchiveModal(false)}>
          <div className="modal-sheet" onClick={e => e.stopPropagation()}>
            <div className="modal-handle" />
            <div className="modal-header">
              <div style={{
                width: 64, height: 64, borderRadius: '50%', background: archivePersona.color,
                margin: '0 auto 10px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32,
              }}>
                {archivePersona.emoji}
              </div>
              <div style={{ fontSize: 20, fontWeight: 700 }}>
                {archivePersona.name} · {archivePersona.alias}
              </div>
              <div style={{ fontSize: 13, color: '#636e72', marginTop: 4 }}>
                {archivePersona.traits.join(' | ')}
              </div>
            </div>
            <div className="modal-body">
              <div style={{ fontSize: 14, lineHeight: 1.7, marginBottom: 14 }}>{archivePersona.description}</div>
              <div className="card-title">✨ 核心优势</div>
              <div style={{ fontSize: 13, color: '#636e72', marginBottom: 14 }}>{archivePersona.strengths}</div>
              <div className="card-title">🎯 最适合场景</div>
              <div style={{ fontSize: 13, color: '#636e72', marginBottom: 14 }}>{archivePersona.suits}</div>
              <button className="btn btn-outline btn-block" onClick={() => setShowArchiveModal(false)}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
