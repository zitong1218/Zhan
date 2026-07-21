// 热点挑战首页 — 今日话题列表 + 日期切换 + 排行榜入口
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../utils/api';
import { useToast } from '../components/Toast';
import NavBar from '../components/NavBar';
import DatePicker from '../components/DatePicker';
import TopicCard from '../components/TopicCard';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function Challenge() {
  const navigate = useNavigate();
  const toast = useToast();

  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    loadTopics(selectedDate);
  }, [selectedDate]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const result = await api.challenge.generateTopics();
      toast.success(result.message || `已生成 ${result.topics?.length || 0} 个话题`);
      await loadTopics(selectedDate);
    } catch (err) {
      toast.error(err.message || '生成失败');
    }
    setGenerating(false);
  };

  const loadTopics = async (date) => {
    setLoading(true);
    setError('');
    try {
      const result = await api.challenge.getTopics(date);
      setTopics(result.topics || []);
    } catch (err) {
      setError(err.message || '加载话题失败');
      setTopics([]);
    }
    setLoading(false);
  };

  const isToday = selectedDate === todayStr();

  return (
    <div className="screen">
      {/* Header */}
      <div className="header">
        <button className="back-btn" onClick={() => navigate('/')}>←</button>
        <div style={{ flex: 1 }}>
          <div className="title">🔥 热点挑战</div>
          <div className="subtitle">{isToday ? '今日热议，亮出你的观点' : '查看历史热点'}</div>
        </div>
        <button
          onClick={() => navigate('/challenge/leaderboard')}
          style={{
            background: 'rgba(255,255,255,0.2)',
            border: 'none', color: '#fff',
            padding: '6px 14px', borderRadius: 14,
            fontSize: 13, fontWeight: 600,
            cursor: 'pointer', fontFamily: 'inherit',
            whiteSpace: 'nowrap',
          }}
        >
          🏆 排行榜
        </button>
      </div>

      <div className="scroll-area">
        {/* 日期选择器 */}
        <DatePicker value={selectedDate} onChange={setSelectedDate} />

        {/* 加载中 */}
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 40, gap: 12 }}>
            <div className="spinner" />
            <div style={{ fontSize: 13, color: '#b2bec3' }}>加载话题中...</div>
          </div>
        )}

        {/* 加载失败 */}
        {error && !loading && (
          <div style={{ textAlign: 'center', padding: 32 }}>
            <div style={{ fontSize: 14, color: '#e74c3c', marginBottom: 12 }}>⚠️ {error}</div>
            <button
              className="btn btn-primary"
              onClick={() => loadTopics(selectedDate)}
              style={{ width: 'auto', paddingLeft: 32, paddingRight: 32 }}
            >
              🔄 重试
            </button>
          </div>
        )}

        {/* 空状态 */}
        {!loading && !error && topics.length === 0 && (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>📭</div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#1a2744', marginBottom: 6 }}>
              当天暂无话题
            </div>
            <div style={{ fontSize: 13, color: '#b2bec3', marginBottom: 16 }}>
              {isToday ? '每日 20:00 自动刷新，或手动生成' : '该日期没有记录'}
            </div>
            {isToday && (
              <button
                className="btn btn-primary"
                onClick={handleGenerate}
                disabled={generating}
                style={{ width: 'auto', paddingLeft: 24, paddingRight: 24 }}
              >
                {generating ? '⏳ 生成中...' : '🔥 生成今日话题'}
              </button>
            )}
          </div>
        )}

        {/* 话题卡片列表 */}
        {!loading && topics.map(topic => (
          <TopicCard key={topic.id} topic={topic} />
        ))}

        {/* 每日提示 */}
        {isToday && topics.length > 0 && (
          <div style={{
            textAlign: 'center', padding: '12px 0',
            fontSize: 12, color: '#b2bec3',
          }}>
            💡 选择你感兴趣的话题，发表你的观点吧！
          </div>
        )}
      </div>

      <NavBar />
    </div>
  );
}
