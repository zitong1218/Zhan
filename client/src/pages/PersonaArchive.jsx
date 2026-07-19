// 人设档案馆
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PERSONA_LIST } from '../data/personas';

export default function PersonaArchive() {
  const navigate = useNavigate();
  const [detailPersona, setDetailPersona] = useState(null);

  return (
    <div className="screen">
      <div className="header">
        <button className="back-btn" onClick={() => navigate(-1)}>←</button>
        <div style={{ flex: 1 }}>
          <div className="title">🏛️ 人设档案馆</div>
          <div className="subtitle">了解每位表达导师的风格</div>
        </div>
      </div>

      <div className="scroll-area">
        <div style={{ fontSize: 13, color: 'var(--text-light)', textAlign: 'center', padding: 4 }}>
          点击任意人设卡片，查看详细特点介绍
        </div>

        {PERSONA_LIST.map(p => (
          <div key={p.key} className="card" style={{ cursor: 'pointer' }} onClick={() => setDetailPersona(p)}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div style={{
                width: 48, height: 48, borderRadius: '50%', background: p.color,
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, flexShrink: 0
              }}>{p.emoji}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 600 }}>{p.name} · {p.alias}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.traits.join(' | ')}</div>
              </div>
              <div style={{ fontSize: 20, color: 'var(--text-muted)' }}>›</div>
            </div>
          </div>
        ))}

        <button className="btn btn-ghost btn-sm btn-block" onClick={() => navigate(-1)} style={{ marginTop: 8 }}>
          ← 返回
        </button>
      </div>

      {/* 详情弹窗 */}
      {detailPersona && (
        <div className="modal-overlay" onClick={() => setDetailPersona(null)}>
          <div className="modal-sheet" onClick={e => e.stopPropagation()}>
            <div className="modal-handle"></div>
            <div className="modal-header">
              <div style={{
                width: 64, height: 64, borderRadius: '50%', background: detailPersona.color,
                margin: '0 auto 10px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32
              }}>{detailPersona.emoji}</div>
              <div style={{ fontSize: 20, fontWeight: 700 }}>
                {detailPersona.name} · {detailPersona.alias}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-light)', marginTop: 4 }}>
                {detailPersona.traits.join(' | ')}
              </div>
            </div>
            <div className="modal-body">
              <div style={{ fontSize: 14, lineHeight: 1.7, marginBottom: 14 }}>{detailPersona.description}</div>
              <div className="card-title">✨ 核心优势</div>
              <div style={{ fontSize: 13, color: 'var(--text-light)', marginBottom: 14 }}>{detailPersona.strengths}</div>
              <div className="card-title">🎯 最适合场景</div>
              <div style={{ fontSize: 13, color: 'var(--text-light)', marginBottom: 14 }}>{detailPersona.suits}</div>
              <button className="btn btn-outline btn-block" onClick={() => setDetailPersona(null)}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
