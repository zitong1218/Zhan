// SVG 综合评分环组件
// 静态展示，颜色根据分数变化（红→橙→黄→绿）
import { useMemo } from 'react';

function getScoreColor(score) {
  if (score >= 8) return '#27ae60';  // 绿 — 优秀
  if (score >= 6) return '#f0a04b';  // 橙 — 良好
  if (score >= 4) return '#f39c12';  // 黄 — 一般
  return '#e74c3c';                   // 红 — 需改进
}

function getScoreLabel(score) {
  if (score >= 9)  return '优秀';
  if (score >= 7)  return '良好';
  if (score >= 5)  return '一般';
  if (score >= 3)  return '较弱';
  return '需加强';
}

export default function ScoreRing({ score = 0, max = 10, size = 140 }) {
  const strokeW = 10;
  const radius = (size - strokeW * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = max > 0 ? Math.max(0, Math.min(1, score / max)) : 0;
  const dashOffset = circumference * (1 - progress);
  const center = size / 2;

  const color = useMemo(() => getScoreColor(score), [score]);
  const label = useMemo(() => getScoreLabel(score), [score]);

  return (
    <div
      style={{
        position: 'relative',
        display: 'inline-flex',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ transform: 'rotate(-90deg)', display: 'block' }}
      >
        {/* 底色轨道 */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="#e8ecf1"
          strokeWidth={strokeW}
        />
        {/* 分数弧（圆角端点） */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeW}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.4, 0, 0.2, 1)' }}
        />
      </svg>
      {/* 中央分数 + 标签 */}
      <div
        style={{
          position: 'absolute',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          pointerEvents: 'none',
        }}
      >
        <span style={{ fontSize: 34, fontWeight: 700, color, lineHeight: 1 }}>
          {score.toFixed(1)}
        </span>
        <span style={{ fontSize: 11, color: '#b2bec3', marginTop: 2 }}>
          {label}
        </span>
      </div>
    </div>
  );
}
