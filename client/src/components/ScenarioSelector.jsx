// 场景选择器组件
// 分类折叠面板 + 2 列场景卡片网格 + 自定义输入
import { useState, useMemo } from 'react';

const CATEGORY_META = {
  workplace: { label: '💼 职场沟通', order: 1 },
  social:    { label: '🎭 社交场合', order: 2 },
  life:      { label: '🏡 日常生活', order: 3 },
};

// 难度星级渲染
function DifficultyStars({ level = 3, max = 5 }) {
  return (
    <span style={{ fontSize: 10, letterSpacing: 1 }}>
      {'★'.repeat(Math.min(level, max))}
      <span style={{ color: '#dfe6e9' }}>{'★'.repeat(Math.max(0, max - level))}</span>
    </span>
  );
}

export default function ScenarioSelector({
  scenarios = [],
  selectedId = null,
  onSelect,
  customValue = '',
  onCustomChange,
  onCustomSubmit,
}) {
  const [collapsed, setCollapsed] = useState({});

  // 按分类分组
  const grouped = useMemo(() => {
    const map = {};
    for (const s of scenarios) {
      const cat = s.category || 'other';
      if (!map[cat]) map[cat] = [];
      map[cat].push(s);
    }
    // 按 order 排序
    return Object.entries(map).sort((a, b) => {
      return (CATEGORY_META[a[0]]?.order || 99) - (CATEGORY_META[b[0]]?.order || 99);
    });
  }, [scenarios]);

  const toggleCategory = (cat) => {
    setCollapsed(prev => ({ ...prev, [cat]: !prev[cat] }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 分类面板 */}
      {grouped.map(([cat, items]) => {
        const meta = CATEGORY_META[cat] || { label: cat };
        const isOpen = !collapsed[cat];

        return (
          <div key={cat}>
            {/* 分类标题（可折叠） */}
            <button
              onClick={() => toggleCategory(cat)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 4px',
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: 14,
                fontWeight: 600,
                color: '#1a2744',
              }}
            >
              <span style={{ fontSize: 12, transition: 'transform 0.2s', transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)' }}>
                ▶
              </span>
              <span>{meta.label}</span>
              <span style={{ fontSize: 12, color: '#b2bec3', fontWeight: 400 }}>
                ({items.length})
              </span>
            </button>

            {/* 场景网格 */}
            {isOpen && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 10,
                  padding: '0 2px',
                }}
              >
                {items.map(s => {
                  const isSelected = selectedId === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => onSelect && onSelect(s)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        gap: 4,
                        padding: '14px 12px',
                        borderRadius: 12,
                        border: isSelected ? '2px solid #f0a04b' : '1.5px solid #e8ecf1',
                        background: isSelected ? '#fef9f3' : '#fff',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        textAlign: 'left',
                        transition: 'all 0.2s',
                        boxShadow: isSelected ? '0 2px 8px rgba(240,160,75,0.15)' : 'none',
                      }}
                      onMouseEnter={e => {
                        if (!isSelected) e.currentTarget.style.borderColor = '#dfe6e9';
                      }}
                      onMouseLeave={e => {
                        if (!isSelected) e.currentTarget.style.borderColor = '#e8ecf1';
                      }}
                    >
                      {/* Icon + 难度 */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                        <span style={{ fontSize: 24 }}>{s.icon || '💬'}</span>
                        <DifficultyStars level={s.difficulty || 3} />
                      </div>
                      {/* 标题 */}
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: '#2d3436',
                          lineHeight: 1.4,
                        }}
                      >
                        {s.title}
                      </span>
                      {/* 描述 */}
                      {s.description && (
                        <span style={{ fontSize: 11, color: '#b2bec3', lineHeight: 1.3 }}>
                          {s.description.length > 24 ? s.description.slice(0, 24) + '…' : s.description}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* 分割线 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1, height: 1, background: '#e8ecf1' }} />
        <span style={{ fontSize: 12, color: '#b2bec3' }}>或 自定义场景</span>
        <div style={{ flex: 1, height: 1, background: '#e8ecf1' }} />
      </div>

      {/* 自定义输入 */}
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type="text"
          value={customValue}
          onChange={e => onCustomChange && onCustomChange(e.target.value)}
          placeholder="输入你想练习的场景…"
          style={{
            flex: 1,
            padding: '12px 14px',
            borderRadius: 12,
            border: '1.5px solid #e8ecf1',
            fontSize: 14,
            fontFamily: 'inherit',
            outline: 'none',
            transition: 'border-color 0.2s',
          }}
          onFocus={e => e.target.style.borderColor = '#1a2744'}
          onBlur={e => e.target.style.borderColor = '#e8ecf1'}
          onKeyDown={e => {
            if (e.key === 'Enter' && customValue.trim() && onCustomSubmit) {
              onCustomSubmit(customValue.trim());
            }
          }}
        />
        {onCustomSubmit && (
          <button
            onClick={() => customValue.trim() && onCustomSubmit(customValue.trim())}
            disabled={!customValue.trim()}
            style={{
              padding: '12px 18px',
              borderRadius: 12,
              border: 'none',
              background: customValue.trim() ? '#1a2744' : '#e8ecf1',
              color: customValue.trim() ? '#fff' : '#b2bec3',
              fontSize: 14,
              fontWeight: 600,
              cursor: customValue.trim() ? 'pointer' : 'default',
              fontFamily: 'inherit',
              whiteSpace: 'nowrap',
              transition: 'background 0.2s',
            }}
          >
            开始 →
          </button>
        )}
      </div>
    </div>
  );
}
