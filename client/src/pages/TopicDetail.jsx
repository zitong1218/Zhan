// 话题详情页 — 话题信息 + 发表观点 + 观点列表 + 投票 + 评论
import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../utils/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../components/Toast';
import NavBar from '../components/NavBar';
import ResponseCard from '../components/ResponseCard';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function TopicDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();

  const [topic, setTopic] = useState(null);
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sortMode, setSortMode] = useState('hot');

  // 发表观点
  const [myText, setMyText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [myResponse, setMyResponse] = useState(null);
  const [aiPolling, setAiPolling] = useState(false);

  // 分页
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const scrollRef = useRef(null);

  // 加载话题 + 观点
  useEffect(() => {
    setLoading(true);
    setError('');
    Promise.all([
      api.challenge.getTopicDetail(id),
      api.challenge.getResponses(id, sortMode, 1),
    ])
      .then(([topicData, respData]) => {
        setTopic(topicData);
        setResponses(respData.responses || []);
        setHasMore(respData.has_more);
        setPage(1);

        // 检查当前用户是否已有观点
        const my = (respData.responses || []).find(r => r.user_id === user?.id);
        if (my) setMyResponse(my);
        setLoading(false);
      })
      .catch(err => {
        setError(err.message || '加载失败');
        setLoading(false);
      });
  }, [id, sortMode]);

  // 提交观点
  const handleSubmit = async () => {
    if (!myText.trim() || submitting) return;
    setSubmitting(true);
    try {
      const resp = await api.challenge.respond(id, myText.trim());
      setMyResponse(resp);
      setMyText('');
      toast('观点已发表，AI 正在点评...');
      // 轮询 AI 点评
      if (resp.ai_pending) {
        setAiPolling(true);
        pollAiReview(resp.id);
      }
      // 刷新观点列表
      const result = await api.challenge.getResponses(id, sortMode, 1);
      setResponses(result.responses || []);
      setHasMore(result.has_more);
    } catch (err) {
      toast(err.message || '发表失败');
    }
    setSubmitting(false);
  };

  // 轮询 AI 点评结果
  const pollAiReview = (responseId) => {
    let attempts = 0;
    const maxAttempts = 15; // 最多等 30 秒
    const timer = setInterval(async () => {
      attempts++;
      try {
        const result = await api.challenge.getResponses(id, sortMode);
        const updated = (result.responses || []).find(r => r.id === responseId);
        if (updated && (updated.ai_highlight || updated.ai_suggestion || !updated.ai_pending)) {
          setMyResponse(updated);
          setResponses(result.responses || []);
          clearInterval(timer);
          setAiPolling(false);
          toast('AI 点评已完成 ✨');
          return;
        }
      } catch { /* ignore */ }

      if (attempts >= maxAttempts) {
        clearInterval(timer);
        setAiPolling(false);
      }
    }, 2000);
  };

  // 加载更多
  const loadMore = async () => {
    try {
      const result = await api.challenge.getResponses(id, sortMode, page + 1);
      setResponses(prev => [...prev, ...(result.responses || [])]);
      setHasMore(result.has_more);
      setPage(p => p + 1);
    } catch { /* ignore */ }
  };

  const isToday = topic?.topic_date === todayStr();
  const canInteract = isToday;

  if (loading) {
    return (
      <div className="screen">
        <div className="header">
          <button className="back-btn" onClick={() => navigate('/challenge')}>←</button>
          <div className="title">加载中...</div>
        </div>
        <div className="loading-box">
          <div className="spinner" />
          <div className="loading-text">加载话题详情...</div>
        </div>
        <NavBar />
      </div>
    );
  }

  if (error && !topic) {
    return (
      <div className="screen">
        <div className="header">
          <button className="back-btn" onClick={() => navigate('/challenge')}>←</button>
          <div className="title">出错了</div>
        </div>
        <div style={{ textAlign: 'center', padding: 40 }}>
          <div style={{ color: '#e74c3c', marginBottom: 12 }}>{error}</div>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>重试</button>
        </div>
        <NavBar />
      </div>
    );
  }

  return (
    <div className="screen">
      {/* Header */}
      <div className="header">
        <button className="back-btn" onClick={() => navigate('/challenge')}>←</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="subtitle" style={{ fontSize: 12 }}>
            {isToday ? '🔥 今日热点' : '📅 历史话题'}
          </div>
        </div>
        {!isToday && (
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', whiteSpace: 'nowrap' }}>
            只读模式
          </span>
        )}
      </div>

      <div className="scroll-area" ref={scrollRef}>
        {/* 话题信息卡片 */}
        {topic && (
          <div style={{
            background: '#1a2744', color: '#fff', borderRadius: 14,
            padding: 16, marginBottom: 4,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{
                padding: '2px 10px', borderRadius: 10, fontSize: 11, fontWeight: 600,
                background: 'rgba(255,255,255,0.2)',
              }}>
                {topic.category}
              </span>
              <span style={{ fontSize: 11, opacity: 0.7 }}>💬 {topic.response_count || 0}人参与</span>
            </div>
            <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 8, lineHeight: 1.4 }}>
              {topic.title}
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.7, opacity: 0.85 }}>
              {topic.description}
            </div>
            {topic.source && (
              <div style={{ fontSize: 11, opacity: 0.5, marginTop: 8 }}>来源：{topic.source}</div>
            )}
          </div>
        )}

        {/* 发表观点区域（仅今日） */}
        {canInteract && !myResponse && (
          <div style={{
            background: '#fff', borderRadius: 14, padding: 16,
            boxShadow: '0 1px 4px rgba(0,0,0,0.04)', border: '2px dashed #f0a04b',
          }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#1a2744', marginBottom: 10 }}>
              ✍️ 发表你的观点
            </div>
            <textarea
              placeholder="说说你怎么看这个话题...（至少10个字）"
              value={myText}
              onChange={e => setMyText(e.target.value)}
              rows={3}
              maxLength={1000}
              style={{
                width: '100%', padding: 10, borderRadius: 10,
                border: '1.5px solid #e8ecf1', fontSize: 14,
                fontFamily: 'inherit', resize: 'none',
                outline: 'none', lineHeight: 1.6,
                boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
              <span style={{ fontSize: 11, color: '#b2bec3' }}>{myText.length}/1000</span>
              <button
                onClick={handleSubmit}
                disabled={submitting || myText.trim().length < 10}
                style={{
                  padding: '8px 20px', borderRadius: 18,
                  border: 'none',
                  background: myText.trim().length >= 10 ? '#f0a04b' : '#e8ecf1',
                  color: myText.trim().length >= 10 ? '#fff' : '#b2bec3',
                  fontSize: 14, fontWeight: 600, cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                {submitting ? '发布中...' : '发布观点'}
              </button>
            </div>
          </div>
        )}

        {/* 已发表提示 */}
        {myResponse && (
          <div style={{
            background: '#eafaf1', borderRadius: 12, padding: '10px 14px',
            fontSize: 13, color: '#27ae60', fontWeight: 500,
          }}>
            ✅ 你已发表观点{aiPolling ? '，AI 点评中...' : ''}
          </div>
        )}

        {/* 未登录提示（demo用户） */}
        {canInteract && false /* demo检测在发表时由后端返回403 */}

        {/* 排序切换 */}
        <div style={{ display: 'flex', gap: 16, padding: '4px 0' }}>
          <button
            onClick={() => setSortMode('hot')}
            style={{
              background: 'none', border: 'none',
              fontSize: 14, fontWeight: sortMode === 'hot' ? 600 : 400,
              color: sortMode === 'hot' ? '#1a2744' : '#b2bec3',
              cursor: 'pointer', fontFamily: 'inherit',
              padding: 0,
            }}
          >
            🔥 最热
          </button>
          <button
            onClick={() => setSortMode('new')}
            style={{
              background: 'none', border: 'none',
              fontSize: 14, fontWeight: sortMode === 'new' ? 600 : 400,
              color: sortMode === 'new' ? '#1a2744' : '#b2bec3',
              cursor: 'pointer', fontFamily: 'inherit',
              padding: 0,
            }}
          >
            🆕 最新
          </button>
          <span style={{ marginLeft: 'auto', fontSize: 12, color: '#b2bec3' }}>
            {responses.length} 条观点
          </span>
        </div>

        {/* 观点列表 */}
        {responses.map(r => (
          <ResponseCard key={r.id} response={{ ...r, topic_date: topic?.topic_date }} disabled={!canInteract} />
        ))}

        {/* 加载更多 */}
        {hasMore && (
          <button
            onClick={loadMore}
            className="btn btn-ghost btn-block"
            style={{ fontSize: 13 }}
          >
            加载更多
          </button>
        )}

        {/* 空观点 */}
        {!loading && responses.length === 0 && !myResponse && (
          <div style={{ textAlign: 'center', padding: 32, color: '#b2bec3', fontSize: 14 }}>
            还没有人发表观点，来做第一个吧！
          </div>
        )}
      </div>

      <NavBar />
    </div>
  );
}
