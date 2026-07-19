// 打断弹窗组件
// 半屏遮罩 + 居中卡片 + 类型标签 + 打断文本 + 回应按钮
import { useEffect, useState } from 'react';

const TYPE_CONFIG = {
  question:  { label: '质疑', emoji: '❓', color: '#e74c3c' },
  shift:     { label: '转移话题', emoji: '🔄', color: '#f0a04b' },
  challenge: { label: '挑战', emoji: '⚡', color: '#8e44ad' },
};

export default function InterruptionOverlay({ visible = false, interruption = null, onRespond }) {
  const [animating, setAnimating] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (visible && interruption) {
      setShow(true);
      // 触发入场动画（下一帧）
      requestAnimationFrame(() => requestAnimationFrame(() => setAnimating(true)));
    } else {
      setAnimating(false);
      // 等出场动画播完再移除 DOM
      const timer = setTimeout(() => setShow(false), 300);
      return () => clearTimeout(timer);
    }
  }, [visible, interruption]);

  if (!show || !interruption) return null;

  const cfg = TYPE_CONFIG[interruption.type] || TYPE_CONFIG.question;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        background: animating ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0)',
        transition: 'background 0.3s ease',
        padding: 24,
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 20,
          padding: '28px 24px 22px',
          width: '100%',
          maxWidth: 320,
          textAlign: 'center',
          transform: animating ? 'scale(1)' : 'scale(0.7)',
          opacity: animating ? 1 : 0,
          transition: 'transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.25s ease',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}
      >
        {/* 类型标签 */}
        <span
          style={{
            display: 'inline-block',
            padding: '4px 14px',
            borderRadius: 20,
            fontSize: 13,
            fontWeight: 600,
            color: '#fff',
            background: cfg.color,
            marginBottom: 16,
          }}
        >
          {cfg.emoji} {cfg.label}
        </span>

        {/* 打断文字 */}
        <p
          style={{
            fontSize: 18,
            fontWeight: 600,
            lineHeight: 1.6,
            color: '#2d3436',
            margin: '0 0 6px',
          }}
        >
          {interruption.text}
        </p>

        <p style={{ fontSize: 13, color: '#b2bec3', margin: '0 0 20px' }}>
          对方突然发问，请立即回应
        </p>

        {/* 回应按钮 */}
        <button
          onClick={onRespond}
          style={{
            width: '100%',
            padding: '13px 0',
            border: 'none',
            borderRadius: 14,
            background: '#1a2744',
            color: '#fff',
            fontSize: 16,
            fontWeight: 600,
            cursor: 'pointer',
            fontFamily: 'inherit',
            transition: 'background 0.2s',
          }}
          onMouseEnter={e => e.target.style.background = '#2c3e6b'}
          onMouseLeave={e => e.target.style.background = '#1a2744'}
        >
          我已回应 ✓
        </button>
      </div>
    </div>
  );
}
