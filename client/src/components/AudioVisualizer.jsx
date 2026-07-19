// Canvas 音频波形可视化组件
// 接收实时 volume 值，渲染跳动的柱状波形
import { useRef, useEffect } from 'react';

const BAR_COUNT = 24;
const BAR_WIDTH = 3;
const BAR_GAP = 3;
const MIN_HEIGHT = 2;

// 兼容性：ctx.roundRect() 仅 Chrome 99+ / Firefox 112+ / Safari 15.4+
// 旧浏览器上手动用 arcTo 绘制圆角矩形
function drawRoundRect(ctx, x, y, w, h, radii) {
  const [tl = 0, tr = 0, br = 0, bl = 0] = Array.isArray(radii)
    ? radii
    : [radii, radii, radii, radii];
  const r = Math.min; // shorthand
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

export default function AudioVisualizer({ volume = 0, isRecording = false, width = 280, height = 80 }) {
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const prevHeightsRef = useRef(new Array(BAR_COUNT).fill(MIN_HEIGHT));
  const targetHeightsRef = useRef(new Array(BAR_COUNT).fill(MIN_HEIGHT));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // HiDPI 适配
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const barTotalW = BAR_WIDTH + BAR_GAP;
    const startX = (width - BAR_COUNT * barTotalW + BAR_GAP) / 2;

    const draw = () => {
      try {
        ctx.clearRect(0, 0, width, height);

        // 计算目标高度：基于 volume，随机分散到各柱子
        const volClamped = Math.min(1, Math.max(0, volume));
        for (let i = 0; i < BAR_COUNT; i++) {
          // 给每根柱子加确定性随机因子（基于 index 的伪随机）
          const factor = 0.3 + 0.7 * (Math.sin(i * 2.7 + 0.5) * 0.5 + 0.5);
          const target = isRecording
            ? Math.max(MIN_HEIGHT, volClamped * (height - 4) * factor)
            : MIN_HEIGHT;

          // 平滑过渡
          const prev = prevHeightsRef.current[i];
          const smoothed = prev + (target - prev) * 0.25;
          targetHeightsRef.current[i] = target;
          prevHeightsRef.current[i] = smoothed;

          const barH = smoothed;
          const x = startX + i * barTotalW;
          const y = height - barH;

          // 颜色：录音时橙色渐变，停止时灰色
          const color = isRecording
            ? `hsl(${30 + barH * 0.5}, 80%, ${55 + barH * 0.3}%)`
            : '#dcdde1';

          ctx.fillStyle = color;
          drawRoundRect(ctx, x, y, BAR_WIDTH, barH, [BAR_WIDTH / 2, BAR_WIDTH / 2, 0, 0]);
          ctx.fill();
        }
      } catch (e) {
        // rAF 回调异常不会被 React ErrorBoundary 捕获 → 内联 try/catch 兜底
        console.error('AudioVisualizer draw error:', e);
      }

      animFrameRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [volume, isRecording, width, height]);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '8px 0',
        opacity: isRecording ? 1 : 0.5,
        transition: 'opacity 0.3s ease',
      }}
    >
      <canvas ref={canvasRef} style={{ display: 'block', borderRadius: 8 }} />
    </div>
  );
}
