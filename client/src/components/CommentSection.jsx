// 评论区组件 — 评论列表 + 输入框
import { useState, useEffect } from 'react';
import { api } from '../utils/api';

export default function CommentSection({ responseId, disabled = false }) {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // 展开时加载评论
  useEffect(() => {
    if (expanded && comments.length === 0) {
      loadComments();
    }
  }, [expanded]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadComments = async () => {
    setLoading(true);
    try {
      const result = await api.challenge.getComments(responseId);
      setComments(result.comments || []);
    } catch { /* ignore */ }
    setLoading(false);
  };

  const handleSubmit = async () => {
    if (!text.trim() || disabled) return;
    setSubmitting(true);
    try {
      const c = await api.challenge.addComment(responseId, text.trim());
      setComments(prev => [...prev, c]);
      setText('');
    } catch { /* ignore */ }
    setSubmitting(false);
  };

  return (
    <div style={{ marginTop: 10 }}>
      {/* 展开/收起按钮 */}
      {!expanded ? (
        <button
          onClick={() => setExpanded(true)}
          style={{
            background: 'none', border: 'none', color: '#b2bec3',
            fontSize: 12, cursor: 'pointer', padding: 0,
            fontFamily: 'inherit',
          }}
        >
          💬 查看评论
        </button>
      ) : (
        <div>
          {/* 评论列表 */}
          {loading ? (
            <div style={{ fontSize: 12, color: '#b2bec3', textAlign: 'center', padding: 8 }}>
              加载中...
            </div>
          ) : comments.length === 0 ? (
            <div style={{ fontSize: 12, color: '#b2bec3', textAlign: 'center', padding: 8 }}>
              暂无评论，来说两句吧
            </div>
          ) : (
            <div style={{ maxHeight: 200, overflowY: 'auto', marginBottom: 8 }}>
              {comments.map(c => (
                <div key={c.id} style={{
                  padding: '8px 0',
                  borderBottom: '1px solid #f0f2f5',
                  fontSize: 13,
                  lineHeight: 1.5,
                }}>
                  <span style={{ fontWeight: 600, color: '#1a2744', marginRight: 6 }}>
                    {c.username}
                  </span>
                  <span style={{ color: '#2d3436' }}>{c.content}</span>
                </div>
              ))}
            </div>
          )}

          {/* 输入区（今天的话题才显示） */}
          {!disabled && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                placeholder="写评论..."
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleSubmit(); }}
                maxLength={200}
                style={{
                  flex: 1,
                  padding: '6px 12px',
                  borderRadius: 14,
                  border: '1.5px solid #e8ecf1',
                  fontSize: 13,
                  fontFamily: 'inherit',
                  outline: 'none',
                }}
              />
              <button
                onClick={handleSubmit}
                disabled={submitting || !text.trim()}
                style={{
                  padding: '6px 14px',
                  borderRadius: 14,
                  border: 'none',
                  background: text.trim() ? '#1a2744' : '#e8ecf1',
                  color: text.trim() ? '#fff' : '#b2bec3',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: text.trim() ? 'pointer' : 'default',
                  fontFamily: 'inherit',
                  whiteSpace: 'nowrap',
                }}
              >
                {submitting ? '发送中' : '发送'}
              </button>
            </div>
          )}

          <button
            onClick={() => setExpanded(false)}
            style={{
              background: 'none', border: 'none', color: '#b2bec3',
              fontSize: 11, cursor: 'pointer', padding: '4px 0 0',
              fontFamily: 'inherit', display: 'block',
            }}
          >
            收起评论
          </button>
        </div>
      )}
    </div>
  );
}
