// 观点卡片 — 用户名 + 内容 + AI 点评 + 投票 + 评论
import VoteButtons from './VoteButtons';
import CommentSection from './CommentSection';

export default function ResponseCard({ response, disabled = false }) {
  const isToday = new Date().toISOString().slice(0, 10) === response.topic_date;

  return (
    <div style={{
      background: '#fff',
      borderRadius: 14,
      padding: 16,
      boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
      border: '1.5px solid #e8ecf1',
    }}>
      {/* 用户信息 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <div style={{
          width: 32, height: 32, borderRadius: '50%',
          background: '#1a2744', color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 14, fontWeight: 600,
        }}>
          {response.username?.charAt(0) || '?'}
        </div>
        <span style={{ fontSize: 14, fontWeight: 600, color: '#1a2744' }}>
          {response.username}
        </span>
        <span style={{ fontSize: 11, color: '#b2bec3', marginLeft: 'auto' }}>
          {formatTime(response.created_at)}
        </span>
      </div>

      {/* 观点内容 */}
      <div style={{
        fontSize: 14, lineHeight: 1.8, color: '#2d3436',
        marginBottom: 12, wordBreak: 'break-word',
      }}>
        {response.content}
      </div>

      {/* AI 点评区域 */}
      {(response.ai_highlight || response.ai_suggestion) ? (
        <div style={{
          background: '#f8f9fa', borderRadius: 10, padding: '10px 14px',
          marginBottom: 12, fontSize: 12, lineHeight: 1.6,
        }}>
          {response.ai_highlight && (
            <div style={{ color: '#27ae60', marginBottom: 4 }}>
              ✨ {response.ai_highlight}
            </div>
          )}
          {response.ai_suggestion && (
            <div style={{ color: '#f0a04b' }}>
              💡 {response.ai_suggestion}
            </div>
          )}
        </div>
      ) : response.ai_pending ? (
        <div style={{
          background: '#f0f2f5', borderRadius: 10, padding: '8px 14px',
          marginBottom: 12, fontSize: 12, color: '#b2bec3', fontStyle: 'italic',
        }}>
          ⏳ AI 点评中...
        </div>
      ) : null}

      {/* 底部操作：投票 + 评论 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <VoteButtons
          responseId={response.id}
          likes={response.likes_count}
          dislikes={response.dislikes_count}
          myVote={response.my_vote}
          disabled={disabled}
        />
        <div style={{ flex: 1 }} />
        <CommentSection
          responseId={response.id}
          disabled={disabled}
        />
      </div>
    </div>
  );
}

function formatTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
