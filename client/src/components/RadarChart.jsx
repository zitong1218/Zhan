// SVG 五维雷达图组件
// dimensions: [{ label, value, max }]，默认 max=10
import { useMemo } from 'react';

export default function RadarChart({ dimensions = [], size = 260 }) {
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.32;
  const levels = 5; // 5 层网格
  const n = dimensions.length; // 维度数（通常 5）

  const angleSlice = (2 * Math.PI) / n;

  // 网格多边形字符串
  const gridPolygons = useMemo(() => {
    return Array.from({ length: levels }, (_, li) => {
      const r = outerR * ((li + 1) / levels);
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = angleSlice * i - Math.PI / 2;
        pts.push(`${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`);
      }
      return pts.join(' ');
    });
  }, [cx, cy, outerR, levels, n, angleSlice]);

  // 数据多边形
  const dataPolygon = useMemo(() => {
    if (dimensions.length === 0) return '';
    const pts = [];
    for (let i = 0; i < n; i++) {
      const d = dimensions[i];
      const maxVal = d.max || 10;
      const ratio = maxVal > 0 ? Math.max(0, Math.min(1, (d.value || 0) / maxVal)) : 0;
      const a = angleSlice * i - Math.PI / 2;
      pts.push(`${cx + outerR * ratio * Math.cos(a)},${cy + outerR * ratio * Math.sin(a)}`);
    }
    return pts.join(' ');
  }, [dimensions, n, cx, cy, outerR, angleSlice]);

  // 轴线 + 数据点
  const axisLines = useMemo(() => {
    const lines = [];
    for (let i = 0; i < n; i++) {
      const a = angleSlice * i - Math.PI / 2;
      lines.push({
        x2: cx + outerR * Math.cos(a),
        y2: cy + outerR * Math.sin(a),
      });
    }
    return lines;
  }, [n, cx, cy, outerR, angleSlice]);

  // 数据点
  const dataPoints = useMemo(() => {
    if (dimensions.length === 0) return [];
    return dimensions.map((d, i) => {
      const maxVal = d.max || 10;
      const ratio = maxVal > 0 ? Math.max(0, Math.min(1, (d.value || 0) / maxVal)) : 0;
      const a = angleSlice * i - Math.PI / 2;
      return {
        x: cx + outerR * ratio * Math.cos(a),
        y: cy + outerR * ratio * Math.sin(a),
      };
    });
  }, [dimensions, n, cx, cy, outerR, angleSlice]);

  // 标签位置（智能对齐）
  const labels = useMemo(() => {
    if (dimensions.length === 0) return [];
    return dimensions.map((d, i) => {
      const a = angleSlice * i - Math.PI / 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const lr = outerR * 1.32;

      let textAnchor = 'middle';
      let domBaseline = 'middle';
      let dx = 0, dy = 0;

      // 根据角度决定文字对齐方式
      if (Math.abs(cosA) < 0.25) {
        // 接近顶部或底部
        textAnchor = 'middle';
        dy = sinA > 0 ? 6 : -6;
        domBaseline = sinA > 0 ? 'hanging' : 'baseline';
      } else {
        textAnchor = cosA > 0 ? 'start' : 'end';
        dx = cosA > 0 ? 6 : -6;
        domBaseline = 'middle';
      }

      return {
        label: d.label,
        x: cx + lr * cosA + dx,
        y: cy + lr * sinA + dy,
        textAnchor,
        dominantBaseline: domBaseline,
      };
    });
  }, [dimensions, n, cx, cy, outerR, angleSlice]);

  if (dimensions.length === 0) {
    return (
      <div style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b2bec3', fontSize: 14 }}>
        暂无数据
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* 网格多边形 */}
        {gridPolygons.map((pts, i) => (
          <polygon
            key={`g-${i}`}
            points={pts}
            fill="none"
            stroke={i === levels - 1 ? '#b2bec3' : '#e8ecf1'}
            strokeWidth={i === levels - 1 ? 1.2 : 0.5}
          />
        ))}

        {/* 轴线 */}
        {axisLines.map((l, i) => (
          <line
            key={`a-${i}`}
            x1={cx} y1={cy} x2={l.x2} y2={l.y2}
            stroke="#e8ecf1"
            strokeWidth={0.5}
          />
        ))}

        {/* 数据多边形 */}
        <polygon
          points={dataPolygon}
          fill="rgba(240, 160, 75, 0.2)"
          stroke="#f0a04b"
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {/* 数据点 */}
        {dataPoints.map((p, i) => (
          <circle
            key={`dp-${i}`}
            cx={p.x} cy={p.y}
            r={3.5}
            fill="#f0a04b"
            stroke="#fff"
            strokeWidth={1.5}
          />
        ))}

        {/* 维度标签 */}
        {labels.map((l, i) => (
          <text
            key={`lb-${i}`}
            x={l.x} y={l.y}
            textAnchor={l.textAnchor}
            dominantBaseline={l.dominantBaseline}
            fontSize={12}
            fill="#636e72"
            fontWeight={500}
          >
            {l.label}
          </text>
        ))}
      </svg>
    </div>
  );
}
