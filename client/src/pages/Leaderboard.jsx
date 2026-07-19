// 排行榜页 — 每日 TOP 50 排名
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../utils/api';
import NavBar from '../components/NavBar';
import DatePicker from '../components/DatePicker';
import RankingList from '../components/RankingList';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function Leaderboard() {
  const navigate = useNavigate();

  const [ranking, setRanking] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayStr());

  useEffect(() => {
    loadRanking(selectedDate);
  }, [selectedDate]);

  const loadRanking = async (date) => {
    setLoading(true);
    setError('');
    try {
      const result = await api.challenge.getLeaderboard(date);
      setRanking(result.ranking || []);
    } catch (err) {
      setError(err.message || '加载排行榜失败');
      setRanking([]);
    }
    setLoading(false);
  };

  const isToday = selectedDate === todayStr();

  return (
    <div className="screen">
      {/* Header */}
      <div className="header">
        <button className="back-btn" onClick={() => navigate('/challenge')}>←</button>
        <div style={{ flex: 1 }}>
          <div className="title">🏆 排行榜</div>
          <div className="subtitle">{isToday ? '今日表达力 TOP 50' : '历史排行榜'}</div>
        </div>
      </div>

      <div className="scroll-area">
        {/* 日期选择器 */}
        <DatePicker value={selectedDate} onChange={setSelectedDate} />

        {/* 排名规则说明 */}
        <div style={{
          textAlign: 'center', fontSize: 12, color: '#b2bec3',
          padding: '4px 0 8px',
        }}>
          💡 排名依据：获赞数 + 评论数（每日重置）
        </div>

        {/* 加载中 */}
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 40, gap: 12 }}>
            <div className="spinner" />
            <div style={{ fontSize: 13, color: '#b2bec3' }}>加载排行榜...</div>
          </div>
        )}

        {/* 错误 */}
        {error && !loading && (
          <div style={{ textAlign: 'center', padding: 32 }}>
            <div style={{ fontSize: 14, color: '#e74c3c', marginBottom: 12 }}>⚠️ {error}</div>
            <button
              className="btn btn-primary"
              onClick={() => loadRanking(selectedDate)}
              style={{ width: 'auto', paddingLeft: 32, paddingRight: 32 }}
            >
              🔄 重试
            </button>
          </div>
        )}

        {/* 排名列表 */}
        {!loading && !error && <RankingList ranking={ranking} />}

        {/* 空状态 */}
        {!loading && !error && ranking.length === 0 && (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>🏜️</div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#1a2744', marginBottom: 6 }}>
              当天暂无排名数据
            </div>
            <div style={{ fontSize: 13, color: '#b2bec3' }}>
              {isToday ? '快去做第一个发表观点的人吧！' : '该日期没有互动记录'}
            </div>
          </div>
        )}
      </div>

      <NavBar />
    </div>
  );
}
