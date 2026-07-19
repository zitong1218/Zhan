// 排行榜列表组件
const MEDALS = ['🥇', '🥈', '🥉'];

export default function RankingList({ ranking = [] }) {
  if (ranking.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: 32, color: '#b2bec3', fontSize: 14 }}>
        暂无排名数据
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* TOP 3 大卡片 */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {ranking.slice(0, 3).map((item, i) => (
          <div
            key={item.user_id}
            style={{
              flex: 1,
              background: i === 0 ? '#fef9e7' : i === 1 ? '#f0f2f5' : '#fdf2e9',
              borderRadius: 14,
              padding: '14px 8px',
              textAlign: 'center',
              border: i === 0 ? '2px solid #f0a04b' : '2px solid transparent',
            }}
          >
            <div style={{ fontSize: 28, marginBottom: 4 }}>{MEDALS[i]}</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#1a2744', marginBottom: 2 }}>
              {item.username}
            </div>
            <div style={{ fontSize: 11, color: '#636e72' }}>
              👍 {item.likes_count} · 💬 {item.comments_count}
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#f0a04b', marginTop: 2 }}>
              {item.score} 分
            </div>
          </div>
        ))}
      </div>

      {/* 其余排名列表 */}
      {ranking.slice(3).map(item => (
        <div
          key={item.user_id}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 14px',
            background: '#fff',
            borderRadius: 12,
            border: '1px solid #f0f2f5',
          }}
        >
          <span style={{
            width: 24, height: 24, borderRadius: '50%',
            background: '#f0f2f5', color: '#636e72',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 12, fontWeight: 700, flexShrink: 0,
          }}>
            {item.rank}
          </span>
          <span style={{ fontSize: 14, fontWeight: 600, color: '#1a2744', flex: 1 }}>
            {item.username}
          </span>
          <span style={{ fontSize: 12, color: '#636e72' }}>
            👍 {item.likes_count} · 💬 {item.comments_count}
          </span>
          <span style={{
            fontSize: 13, fontWeight: 700, color: '#f0a04b',
            minWidth: 48, textAlign: 'right',
          }}>
            {item.score}分
          </span>
        </div>
      ))}
    </div>
  );
}
