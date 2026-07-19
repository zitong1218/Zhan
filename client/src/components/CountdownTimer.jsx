// SVG 圆环倒计时组件
// 纯展示组件 — 接收 seconds / total / isWarning，不含计时逻辑
import { useMemo } from 'react';

export default function CountdownTimer({ seconds, total = 90, isWarning = false, size = 180 }) {
  const strokeW = 8;
  const radius = (size - strokeW * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = total > 0 ? Math.max(0, Math.min(1, seconds / total)) : 0;
  const dashOffset = circumference * (1 - progress);

  // 颜色：正常蓝 → 警告橙 → 最后 3 秒红
  const ringColor = useMemo(() => {
    if (seconds <= 3) return '#e74c3c';
    if (isWarning) return '#f0a04b';
    return '#1a2744';
  }, [seconds, isWarning]);

  // 时间格式化 M:SS
  const timeText = useMemo(() => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }, [seconds]);

  const center = size / 2;

  return (
    <div style={{ position: 'relative', display: 'inline-flex', justifyContent: 'center', alignItems: 'center' }}>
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
        {/* 进度弧 */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={strokeW}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.3s ease, stroke 0.5s ease' }}
        />
      </svg>
      {/* 中央数字 */}
      <span
        style={{
          position: 'absolute',
          fontSize: seconds <= 10 ? 36 : 32,
          fontWeight: 700,
          color: ringColor,
          transition: 'color 0.5s ease',
          fontVariantNumeric: 'tabular-nums',
          pointerEvents: 'none',
        }}
      >
        {seconds === 0 ? '0:00' : timeText}
      </span>
    </div>
  );
}
