// 话题卡片 — 用于挑战首页列表
import { useNavigate } from 'react-router-dom';

const CAT_COLORS = {
  '时政': '#c0392b',
  '社会': '#f0a04b',
  '科技': '#2980b9',
  '娱乐': '#8e44ad',
  '梗': '#e74c3c',
};

export default function TopicCard({ topic }) {
  const navigate = useNavigate();
  const catColor = CAT_COLORS[topic.category] || '#636e72';
  const today = new Date().toISOString().slice(0, 10);
  const isToday = topic.topic_date === today;

  return (
    <div
      onClick={() => navigate(`/challenge/${topic.id}`)}
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: 16,
        boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
        cursor: 'pointer',
        border: '1.5px solid #e8ecf1',
        transition: 'transform 0.15s, box-shadow 0.15s',
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 3px 12px rgba(0,0,0,0.1)'; }}
      onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = '0 1px 4px rgba(0,0,0,0.06)'; }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{
          display: 'inline-block',
          padding: '2px 10px',
          borderRadius: 10,
          fontSize: 11,
          fontWeight: 600,
          color: '#fff',
          background: catColor,
        }}>
          {topic.category}
        </span>
        {isToday && (
          <span style={{ fontSize: 11, color: '#27ae60', fontWeight: 600 }}>
            🔥 今日
          </span>
        )}
        <span style={{ marginLeft: 'auto', fontSize: 11, color: '#b2bec3' }}>
          💬 {topic.response_count || 0}人参与
        </span>
      </div>

      <div style={{ fontSize: 16, fontWeight: 600, color: '#1a2744', marginBottom: 6, lineHeight: 1.4 }}>
        {topic.title}
      </div>

      <div style={{
        fontSize: 13, color: '#636e72', lineHeight: 1.5,
        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
      }}>
        {topic.description}
      </div>

      {topic.source && (
        <div style={{ fontSize: 11, color: '#b2bec3', marginTop: 8 }}>
          来源：{topic.source}
        </div>
      )}
    </div>
  );
}
