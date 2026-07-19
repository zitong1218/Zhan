// 训练记录列表页 — v2.0 升级：综合评分 + 训练模式标签 + 时长格式化
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../utils/api';
import NavBar from '../components/NavBar';

// —— 工具函数 ——

/** 获取展示用分数（v2.0 用 composite_score，旧版用 logic_score） */
function getDisplayScore(s) {
  if (s.composite_score != null && s.composite_score > 0) return s.composite_score;
  return s.logic_score || 0;
}

/** 分数颜色 */
function getScoreColor(score) {
  if (score >= 8) return { bg: '#e8f5e9', text: '#27ae60' };
  if (score >= 6) return { bg: '#fef9f3', text: '#f0a04b' };
  if (score >= 4) return { bg: '#fff3e0', text: '#f39c12' };
  return { bg: '#fde8e8', text: '#e74c3c' };
}

/** 格式化秒数 → M:SS */
function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '--';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ================================================================
//  组件
// ================================================================

export default function History() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.training.getHistory(),
      api.user.getStats(),
    ]).then(([historyData, statsData]) => {
      setSessions(historyData.sessions || []);
      setStats(statsData);
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });
  }, []);

  // —— Loading ——
  if (loading) {
    return (
      <div className="screen">
        <div className="header"><div className="title">训练记录</div></div>
        <div className="loading-box"><div className="spinner" /></div>
        <NavBar />
      </div>
    );
  }

  return (
    <div className="screen">
      {/* ===== Header ===== */}
      <div className="header">
        <div style={{ flex: 1 }}>
          <div className="title">训练记录</div>
          <div className="subtitle">你的表达成长轨迹</div>
        </div>
      </div>

      <div className="scroll-area">
        {/* ===== 统计卡片 ===== */}
        {stats && (
          <div className="stats-row">
            <div className="stat-card">
              <div className="number">{stats.total_practices}</div>
              <div className="label">总练习</div>
            </div>
            <div className="stat-card">
              <div className="number">{stats.avg_score ?? '--'}</div>
              <div className="label">平均评分</div>
            </div>
            <div className="stat-card">
              <div className="number">{stats.favorites_count ?? 0}</div>
              <div className="label">收藏数</div>
            </div>
          </div>
        )}

        {/* ===== 记录列表 ===== */}
        {sessions.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <div className="empty-text">还没有训练记录</div>
            <button className="btn btn-primary" onClick={() => navigate('/rescue')}>开始第一次练习</button>
          </div>
        ) : (
          sessions.map(s => {
            const score = getDisplayScore(s);
            const sc = getScoreColor(score);
            const isV2 = s.composite_score != null && s.composite_score > 0;

            return (
              <div
                key={s.id}
                className="card"
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`/result/${s.id}`)}
              >
                {/* 第一行：场景 + 分数 */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                      <span className="card-title" style={{ marginBottom: 0 }}>
                        {s.scenario || '未命名训练'}
                      </span>
                      {/* 训练模式标签 */}
                      {s.training_mode && (
                        <span style={{
                          flexShrink: 0,
                          fontSize: 10,
                          fontWeight: 600,
                          padding: '1px 8px',
                          borderRadius: 8,
                          background: s.training_mode === 'pressure' ? '#fef9f3' : '#e8f5e9',
                          color: s.training_mode === 'pressure' ? '#f0a04b' : '#27ae60',
                        }}>
                          {s.training_mode === 'pressure' ? '🔥 压力' : '📝 救急'}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: '#b2bec3' }}>
                      {new Date(s.created_at).toLocaleDateString('zh-CN', {
                        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
                      })}
                    </div>
                  </div>
                  {/* 综合评分 badge */}
                  <div style={{
                    flexShrink: 0,
                    background: sc.bg,
                    padding: '4px 12px',
                    borderRadius: 20,
                    fontSize: 16,
                    fontWeight: 700,
                    color: sc.text,
                    textAlign: 'center',
                    lineHeight: 1.2,
                  }}>
                    <div>{score.toFixed(1)}</div>
                    <div style={{ fontSize: 9, fontWeight: 400, opacity: 0.7 }}>分</div>
                  </div>
                </div>

                {/* 第二行：口水词 + 时长 */}
                <div style={{ fontSize: 13, color: '#636e72', marginTop: 6 }}>
                  口水词：{s.filler_count || 0}次 · 时长：{formatDuration(s.practice_duration)}
                </div>

                {/* v2.0 维度预览：小型彩色条 */}
                {isV2 && (
                  <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
                    {[
                      { key: 'logic_score', label: '逻辑', color: '#1a2744' },
                      { key: 'fluency_score', label: '流畅', color: '#27ae60' },
                      { key: 'adaptability_score', label: '应变', color: '#f0a04b' },
                      { key: 'voice_stability_score', label: '声音', color: '#8e44ad' },
                      { key: 'speed_control_score', label: '节奏', color: '#e74c3c' },
                    ].map(d => {
                      const val = s[d.key] || 0;
                      return (
                        <div
                          key={d.key}
                          style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}
                          title={`${d.label}: ${val.toFixed(1)}`}
                        >
                          <div style={{
                            width: '100%', height: 3, background: '#e8ecf1', borderRadius: 2, overflow: 'hidden',
                          }}>
                            <div style={{
                              height: '100%', width: `${Math.min(100, val * 10)}%`,
                              background: d.color, borderRadius: 2,
                            }} />
                          </div>
                          <span style={{ fontSize: 9, color: '#b2bec3' }}>{val.toFixed(1)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <NavBar />
    </div>
  );
}
