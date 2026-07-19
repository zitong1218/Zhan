// 简易日期选择器 — 今天 / 昨天 / 前天 + 左右箭头
import { useMemo } from 'react';

function dateStr(d) {
  return d.toISOString().slice(0, 10);
}

function formatLabel(dateStr) {
  const today = new Date();
  const d = new Date(dateStr);
  const diff = Math.floor((today - d) / 86400000);
  if (diff === 0) return '今天';
  if (diff === 1) return '昨天';
  if (diff === 2) return '前天';
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${m}/${day}`;
}

export default function DatePicker({ value, onChange }) {
  const today = useMemo(() => new Date(), []);

  const goBack = () => {
    const d = new Date(value);
    d.setDate(d.getDate() - 1);
    onChange(dateStr(d));
  };

  const goForward = () => {
    const d = new Date(value);
    const next = new Date(d);
    next.setDate(d.getDate() + 1);
    if (next <= today) {
      onChange(dateStr(next));
    }
  };

  const goToday = () => onChange(dateStr(today));

  const isToday = value === dateStr(today);

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <button
        onClick={goBack}
        style={{
          background: 'none', border: 'none', fontSize: 18,
          color: '#636e72', cursor: 'pointer', padding: '4px 8px',
          fontFamily: 'inherit',
        }}
      >
        ◀
      </button>
      <button
        onClick={goToday}
        style={{
          padding: '6px 16px',
          borderRadius: 16,
          border: 'none',
          background: isToday ? '#1a2744' : '#f0f2f5',
          color: isToday ? '#fff' : '#636e72',
          fontSize: 14,
          fontWeight: 600,
          cursor: 'pointer',
          fontFamily: 'inherit',
        }}
      >
        {formatLabel(value)}
      </button>
      <button
        onClick={goForward}
        disabled={isToday}
        style={{
          background: 'none', border: 'none', fontSize: 18,
          color: isToday ? '#e8ecf1' : '#636e72',
          cursor: isToday ? 'default' : 'pointer',
          padding: '4px 8px', fontFamily: 'inherit',
        }}
      >
        ▶
      </button>
    </div>
  );
}
