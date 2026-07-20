// 个人中心页 — v3.1 重构：资料编辑 + XP等级 + 挑战互动
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { api } from '../utils/api';
import NavBar from '../components/NavBar';
import EditProfileSheet from '../components/EditProfileSheet';
import { useToast } from '../components/Toast';
import { PERSONAS } from '../data/personas';

const LEVEL_NAMES = [
  '初学乍练', '初窥门径', '小有所成', '融会贯通', '炉火纯青',
  '出类拔萃', '登峰造极', '一代宗师', '超凡入圣', '言值巅峰',
];

const XP_THRESHOLDS = [0, 50, 120, 240, 400, 650, 950, 1300, 1800, 2500];

export default function Profile() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const toast = useToast();

  const [profile, setProfile] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [showEditSheet, setShowEditSheet] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [profileData, favData] = await Promise.all([
        api.user.getProfile(),
        api.favorites.list(),
      ]);
      setProfile(profileData);
      setFavorites(favData.favorites || []);
    } catch {
      // 降级：兼容旧版无 profile 的情况
      try {
        const stats = await api.user.getStats();
        setProfile({
          id: user?.id,
          username: user?.username || '用户',
          nickname: '',
          avatar_url: '',
          bio: '',
          total_xp: stats.total_xp || 0,
          level: stats.level || 1,
          level_name: stats.level_name || '初学乍练',
          xp_progress: stats.xp_progress || 0,
          xp_for_next: stats.xp_for_next || 50,
          created_at: '',
          total_practices: stats.total_practices || 0,
          avg_score: stats.avg_score || 0,
          consecutive_days: stats.consecutive_days || 0,
          likes_received: stats.likes_received || 0,
          comments_received: stats.comments_received || 0,
          responses_count: stats.responses_count || 0,
        });
      } catch {
        setProfile(null);
      }
    }
    setLoading(false);
  };

  const handleLogout = () => {
    logout();
    toast('已退出登录');
    navigate('/login');
  };

  const handleDeleteFavorite = async (favId) => {
    try {
      await api.favorites.remove(favId);
      setFavorites(prev => prev.filter(f => f.id !== favId));
      toast('已取消收藏');
    } catch {
      toast('删除失败');
    }
  };

  const handleProfileUpdated = (updated) => {
    setProfile(prev => ({ ...prev, ...updated }));
  };

  // —— 等级进度 ——
  const xpProgress = profile?.xp_progress ?? 0;
  const displayName = profile?.nickname || profile?.username || '用户';
  const avatarUrl = profile?.avatar_url || '';
  const joinDate = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('zh-CN')
    : '';

  if (loading) {
    return (
      <div className="screen">
        <div className="header">
          <div className="title">个人中心</div>
        </div>
        <div className="loading-box">
          <div className="spinner" />
          <div className="loading-text">加载中...</div>
        </div>
        <NavBar />
      </div>
    );
  }

  return (
    <div className="screen">
      {/* Header */}
      <div className="header">
        <div style={{ flex: 1 }}>
          <div className="title">个人中心</div>
        </div>
        <span
          style={{ fontSize: 14, color: '#ff6b6b', cursor: 'pointer', fontWeight: 500 }}
          onClick={handleLogout}
        >退出</span>
      </div>

      <div className="scroll-area">
        {/* ===== 用户卡片 ===== */}
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* 头像 */}
          <div
            onClick={() => setShowEditSheet(true)}
            style={{
              width: 56, height: 56, borderRadius: '50%',
              background: avatarUrl ? 'transparent' : '#1a2744',
              overflow: 'hidden', cursor: 'pointer', flexShrink: 0,
              position: 'relative',
            }}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt="头像"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <div style={{
                width: '100%', height: '100%', display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                color: '#fff', fontSize: 26,
              }}>👤</div>
            )}
            {/* 编辑角标 */}
            <div style={{
              position: 'absolute', bottom: 0, right: 0,
              width: 18, height: 18, borderRadius: '50%',
              background: '#f0a04b', display: 'flex',
              alignItems: 'center', justifyContent: 'center',
              fontSize: 10, color: '#fff',
            }}>✎</div>
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 2 }}>
              {displayName}
            </div>
            {profile?.nickname && (
              <div style={{ fontSize: 11, color: '#b2bec3', marginBottom: 2 }}>
                @{profile.username}
              </div>
            )}
            {profile?.bio && (
              <div style={{ fontSize: 12, color: '#636e72', lineHeight: 1.4 }}>
                {profile.bio}
              </div>
            )}
            {joinDate && (
              <div style={{ fontSize: 11, color: '#b2bec3', marginTop: 2 }}>
                📅 {joinDate} 加入
              </div>
            )}
          </div>

          <div style={{
            fontSize: 12, color: '#f0a04b', fontWeight: 600, textAlign: 'center',
            background: '#fef9f3', padding: '6px 12px', borderRadius: 16,
            flexShrink: 0,
          }}>
            Lv.{profile?.level || 1} {profile?.level_name || '初学乍练'}
          </div>
        </div>

        {/* ===== XP 进度条 ===== */}
        {profile && (
          <div className="card" style={{ padding: '12px 16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: '#636e72' }}>
                ⚡ {profile.total_xp || 0} XP
              </span>
              {profile.level < 10 && (
                <span style={{ fontSize: 12, color: '#b2bec3' }}>
                  升 Lv.{profile.level + 1} 还需 {profile.xp_for_next - profile.total_xp} XP
                </span>
              )}
              {profile.level >= 10 && (
                <span style={{ fontSize: 12, color: '#f0a04b' }}>🏆 已达巅峰</span>
              )}
            </div>
            <div style={{
              height: 6, background: '#e8ecf1', borderRadius: 3, overflow: 'hidden',
            }}>
              <div style={{
                height: '100%', borderRadius: 3,
                width: `${Math.min(100, xpProgress)}%`,
                background: 'linear-gradient(90deg, #f0a04b, #f5c48a)',
                transition: 'width 0.5s ease',
              }} />
            </div>
          </div>
        )}

        {/* ===== 编辑资料按钮 ===== */}
        <button
          className="btn btn-outline btn-block"
          onClick={() => setShowEditSheet(true)}
          style={{ fontSize: 14 }}
        >
          ✏️ 编辑资料
        </button>

        {/* ===== 统计卡片（3 格）===== */}
        {profile && (
          <div className="stats-row">
            <div className="stat-card">
              <div className="number">{profile.total_practices ?? 0}</div>
              <div className="label">总练习</div>
            </div>
            <div className="stat-card">
              <div className="number">{profile.avg_score ?? '--'}</div>
              <div className="label">综合均分</div>
            </div>
            <div className="stat-card">
              <div className="number">{profile.consecutive_days ?? 0}d</div>
              <div className="label">连续天数</div>
            </div>
          </div>
        )}

        {/* ===== 挑战互动统计 ===== */}
        {profile && (
          <div className="card" style={{ display: 'flex', justifyContent: 'space-around', textAlign: 'center' }}>
            <div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#f0a04b' }}>
                {profile.responses_count ?? 0}
              </div>
              <div style={{ fontSize: 12, color: '#b2bec3', marginTop: 2 }}>发表观点</div>
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#e74c3c' }}>
                {profile.likes_received ?? 0}
              </div>
              <div style={{ fontSize: 12, color: '#b2bec3', marginTop: 2 }}>获得点赞</div>
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#27ae60' }}>
                {profile.comments_received ?? 0}
              </div>
              <div style={{ fontSize: 12, color: '#b2bec3', marginTop: 2 }}>获得评论</div>
            </div>
          </div>
        )}

        {/* ===== 收藏列表（可折叠）===== */}
        <div className="card">
          <div
            className="card-title"
            style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            onClick={() => setShowFavorites(!showFavorites)}
          >
            <span>⭐ 我的收藏 ({favorites.length})</span>
            <span style={{ fontSize: 12, color: '#b2bec3' }}>{showFavorites ? '收起 ▲' : '展开 ▼'}</span>
          </div>
          {showFavorites && (
            favorites.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 20, color: '#b2bec3', fontSize: 13 }}>
                还没有收藏，去训练结果页收藏喜欢的表达吧
              </div>
            ) : (
              favorites.map(fav => {
                const persona = PERSONAS[fav.persona_key];
                return (
                  <div key={fav.id} style={{
                    borderBottom: '1px solid #e8ecf1', padding: '10px 0',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                  }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 2 }}>
                        {persona ? `${persona.name}·${persona.alias}` : ''} {fav.scenario ? `· ${fav.scenario}` : ''}
                      </div>
                      <div style={{ fontSize: 12, color: '#636e72', lineHeight: 1.4, wordBreak: 'break-all' }}>
                        {fav.content?.substring(0, 80)}{fav.content?.length > 80 ? '...' : ''}
                      </div>
                      <div style={{ fontSize: 11, color: '#b2bec3', marginTop: 4 }}>
                        {new Date(fav.created_at).toLocaleDateString('zh-CN')}
                      </div>
                    </div>
                    <button
                      className="btn btn-sm btn-ghost"
                      style={{ color: '#ff6b6b', padding: '4px 8px', flexShrink: 0 }}
                      onClick={(e) => { e.stopPropagation(); handleDeleteFavorite(fav.id); }}
                    >🗑</button>
                  </div>
                );
              })
            )
          )}
        </div>

        <p style={{ textAlign: 'center', fontSize: 11, color: '#b2bec3', padding: 8 }}>
          言值 v3.1 · 言值巅峰挑战
        </p>
      </div>

      {/* 编辑资料 Sheet */}
      {showEditSheet && (
        <EditProfileSheet
          profile={profile}
          onClose={() => setShowEditSheet(false)}
          onUpdated={handleProfileUpdated}
          toast={toast}
        />
      )}

      <NavBar />
    </div>
  );
}
