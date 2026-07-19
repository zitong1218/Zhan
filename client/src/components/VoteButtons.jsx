// 赞/踩投票按钮组
import { useState } from 'react';
import { api } from '../utils/api';

export default function VoteButtons({ responseId, likes, dislikes, myVote: initialVote, disabled = false }) {
  const [likesCount, setLikesCount] = useState(likes || 0);
  const [dislikesCount, setDislikesCount] = useState(dislikes || 0);
  const [myVote, setMyVote] = useState(initialVote || null);

  const handleVote = async (type) => {
    if (disabled) return;
    try {
      const result = await api.challenge.vote(responseId, type);
      // 根据后端返回的 action 更新本地状态
      if (result.action === 'removed') {
        if (type === 'like') setLikesCount(c => Math.max(0, c - 1));
        else setDislikesCount(c => Math.max(0, c - 1));
        setMyVote(null);
      } else if (result.action === 'switched') {
        if (type === 'like') { setLikesCount(c => c + 1); setDislikesCount(c => Math.max(0, c - 1)); }
        else { setDislikesCount(c => c + 1); setLikesCount(c => Math.max(0, c - 1)); }
        setMyVote(type);
      } else if (result.action === 'added') {
        if (type === 'like') setLikesCount(c => c + 1);
        else setDislikesCount(c => c + 1);
        setMyVote(type);
      }
    } catch (e) {
      console.error('投票失败:', e);
    }
  };

  return (
    <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
      <button
        onClick={() => handleVote('like')}
        disabled={disabled}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          padding: '4px 10px',
          borderRadius: 14,
          border: myVote === 'like' ? '1.5px solid #27ae60' : '1.5px solid #e8ecf1',
          background: myVote === 'like' ? '#eafaf1' : '#fff',
          color: myVote === 'like' ? '#27ae60' : '#b2bec3',
          fontSize: 13,
          fontWeight: myVote === 'like' ? 600 : 400,
          cursor: disabled ? 'default' : 'pointer',
          fontFamily: 'inherit',
          transition: 'all 0.2s',
        }}
      >
        👍 {likesCount > 0 && likesCount}
      </button>
      <button
        onClick={() => handleVote('dislike')}
        disabled={disabled}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          padding: '4px 10px',
          borderRadius: 14,
          border: myVote === 'dislike' ? '1.5px solid #e74c3c' : '1.5px solid #e8ecf1',
          background: myVote === 'dislike' ? '#fde8e8' : '#fff',
          color: myVote === 'dislike' ? '#e74c3c' : '#b2bec3',
          fontSize: 13,
          fontWeight: myVote === 'dislike' ? 600 : 400,
          cursor: disabled ? 'default' : 'pointer',
          fontFamily: 'inherit',
          transition: 'all 0.2s',
        }}
      >
        👎 {dislikesCount > 0 && dislikesCount}
      </button>
    </div>
  );
}
