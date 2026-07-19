// 救急模式 — v2.0 改造：场景选择器 + AI 参谋 + 打断预览 + 跳转压力训练
// 保留旧版步骤 3 作为"文本模式"降级方案
import { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { api } from '../utils/api';
import { useSpeech } from '../hooks/useSpeech';
import NavBar from '../components/NavBar';
import { useToast } from '../components/Toast';
import ScenarioSelector from '../components/ScenarioSelector';

// 打断类型配置（用于预览卡片）
const INTERRUPTION_TYPE_META = {
  question:  { label: '质疑', emoji: '❓', color: '#e74c3c' },
  shift:     { label: '转移话题', emoji: '🔄', color: '#f0a04b' },
  challenge: { label: '挑战', emoji: '⚡', color: '#8e44ad' },
};

// 默认打断语（后端未返回时用于预览 + 训练时兜底）
const DEFAULT_INTERRUPTIONS = [
  { type: 'question', text: '等一下，你觉得这个方案真的可行吗？' },
  { type: 'question', text: '我有个疑问，你能再详细解释一下吗？' },
  { type: 'shift', text: '这个话题先放一放，我们聊点更紧急的事。' },
  { type: 'shift', text: '换个角度想想，如果预算不够怎么办？' },
  { type: 'challenge', text: '你说的不对，实际情况根本不是这样。' },
  { type: 'challenge', text: '这是你自己的想法，还是团队讨论过的结论？' },
];

export default function Rescue() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const { isRecording, isSupported, transcript, startRecording, stopRecording, clearTranscript } = useSpeech();

  // —— State ——
  const [step, setStep] = useState(1);
  const [scenario, setScenario] = useState('');
  const [advice, setAdvice] = useState(null);
  const [practiceText, setPracticeText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // v2.0 新增
  const [scenarioList, setScenarioList] = useState([]);
  const [scenariosLoading, setScenariosLoading] = useState(true);
  const [scenariosError, setScenariosError] = useState('');
  const [selectedScenarioId, setSelectedScenarioId] = useState(null);
  const [customScenarioText, setCustomScenarioText] = useState('');

  // Refs
  const practiceStartRef = useRef(null);
  const adviceFetchedRef = useRef(false); // 防止 step=2 重复调 API

  // —— 加载场景列表 ——
  useEffect(() => {
    api.training.getScenarios()
      .then(res => {
        setScenarioList(res.scenarios || []);
        setScenariosLoading(false);
      })
      .catch(() => {
        setScenariosError('场景加载失败');
        setScenariosLoading(false);
      });
  }, []);

  // —— 从首页传入场景 → 跳过步骤 1，直接到 AI 参谋 ——
  useEffect(() => {
    if (location.state?.scenario) {
      setScenario(location.state.scenario);
      setStep(2);
      // 清除 location.state 避免返回后重复触发
      window.history.replaceState({}, '');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // —— 步骤 2：进入时自动调用 AI 参谋 API ——
  useEffect(() => {
    if (step === 2 && scenario && !adviceFetchedRef.current) {
      adviceFetchedRef.current = true;
      fetchAdvice();
    }
  }, [step, scenario]);

  const fetchAdvice = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.training.getAdvice(scenario);
      setAdvice(result);
    } catch (err) {
      setError(err.message || 'AI 参谋暂时不可用');
      toast('获取建议失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // —— 步骤 1：选择预设场景 ——
  const handleSelectScenario = (s) => {
    setSelectedScenarioId(s.id);
    setScenario(s.title);
    setStep(2);
    adviceFetchedRef.current = false;
  };

  // —— 步骤 1：自定义场景提交 ——
  const handleCustomSubmit = (text) => {
    setScenario(text);
    setCustomScenarioText('');
    setStep(2);
    adviceFetchedRef.current = false;
  };

  // —— 步骤 2：开始压力训练（v2.0 新流程） ——
  const handleStartPressureTraining = () => {
    if (loading) return; // 防重复点击
    // 确保 advice 包含 interruptions（后端未返回时用默认值兜底）
    const adviceData = {
      ...advice,
      interruptions: advice?.interruptions?.length > 0
        ? advice.interruptions
        : DEFAULT_INTERRUPTIONS,
    };
    navigate('/training', { state: { scenario, adviceData } });
  };

  // —— 步骤 2：文本模式（旧版降级） ——
  const handleLegacyPractice = () => {
    setStep(3);
    setPracticeText('');
    clearTranscript();
    practiceStartRef.current = Date.now();
  };

  // —— 步骤 3（旧版）：提交练习 ——
  const handleSubmitPractice = async () => {
    const text = practiceText.trim() || transcript.trim();
    if (!text) { toast('请输入或说出你的练习内容'); return; }
    if (text.length < 10) { toast('内容太短，至少10个字'); return; }

    setLoading(true);
    setError('');

    try {
      const duration = Math.round((Date.now() - (practiceStartRef.current || Date.now())) / 1000);
      const result = await api.training.submitPractice({
        scenario,
        practice_text: text,
        practice_duration: duration,
      });
      navigate(`/result/${result.session_id}`, { state: { sessionData: result, scenario, practiceText: text } });
    } catch (err) {
      setError(err.message || '分析失败');
      toast('分析失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // —— 麦克风切换（旧版步骤 3 用） ——
  const handleMic = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  // ================================================================
  //  渲染
  // ================================================================
  return (
    <div className="screen">
      {/* ===== Header ===== */}
      <div className="header">
        <button className="back-btn" onClick={() => step === 1 ? navigate('/') : setStep(s => s - 1)}>←</button>
        <div style={{ flex: 1 }}>
          <div className="title">🆘 救急模式</div>
          <div className="subtitle">
            {step === 1 ? '选择场景' : step === 2 ? 'AI 参谋' : '模拟练习'}
          </div>
        </div>
      </div>

      {/* ===== 步骤指示器 ===== */}
      <div className="steps">
        <span className={`step-dot ${step >= 1 ? 'current' : ''} ${step > 1 ? 'done' : ''}`} />
        <span className={`step-line ${step > 1 ? 'done' : ''}`} />
        <span className={`step-dot ${step === 2 ? 'current' : ''} ${step > 2 ? 'done' : ''}`} />
        <span className={`step-line ${step > 2 ? 'done' : ''}`} />
        <span className={`step-dot ${step === 3 ? 'current' : ''}`} />
        <span className="step-label">
          步骤 {step}/3：{step === 1 ? '选择场景' : step === 2 ? 'AI 参谋' : '开始训练'}
        </span>
      </div>

      {/* ===== 错误提示 ===== */}
      {error && (
        <div className="error-banner" style={{ margin: '0 16px' }}>
          {error}
          <button className="btn btn-sm btn-ghost" onClick={() => setError('')}>✕</button>
        </div>
      )}

      {/* ================================================================ */}
      {/*  步骤 1：场景选择器（v2.0 改造）                                   */}
      {/* ================================================================ */}
      {step === 1 && (
        <>
          <div className="scroll-area">
            <div style={{ marginBottom: 4 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: '#1a2744', marginBottom: 4 }}>
                选择训练场景
              </div>
              <div style={{ fontSize: 13, color: '#b2bec3', lineHeight: 1.5 }}>
                选一个你想练习的沟通场景，或自定义输入
              </div>
            </div>

            {/* 加载中 */}
            {scenariosLoading && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: 24,
                color: '#b2bec3',
                fontSize: 14,
              }}>
                <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />
                加载场景中...
              </div>
            )}
            {/* 加载失败 */}
            {scenariosError && !scenariosLoading && (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
                padding: 24,
                color: '#e74c3c',
                fontSize: 13,
              }}>
                <span>⚠️ {scenariosError}</span>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    setScenariosLoading(true);
                    setScenariosError('');
                    api.training.getScenarios()
                      .then(res => {
                        setScenarioList(res.scenarios || []);
                        setScenariosLoading(false);
                      })
                      .catch(() => {
                        setScenariosError('场景加载失败');
                        setScenariosLoading(false);
                      });
                  }}
                >
                  🔄 重试
                </button>
              </div>
            )}

            <ScenarioSelector
              scenarios={scenarioList}
              selectedId={selectedScenarioId}
              onSelect={handleSelectScenario}
              customValue={customScenarioText}
              onCustomChange={setCustomScenarioText}
              onCustomSubmit={handleCustomSubmit}
            />
          </div>
        </>
      )}

      {/* ================================================================ */}
      {/*  步骤 2：AI 参谋结果 + 打断预览（v2.0 改造）                        */}
      {/* ================================================================ */}
      {step === 2 && (
        <div className="scroll-area">
          {/* 加载中 */}
          {loading && (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
              padding: 40,
            }}>
              <div className="spinner" />
              <div className="loading-text">AI 参谋分析中...</div>
              <div style={{ fontSize: 12, color: '#b2bec3' }}>正在为你生成策略建议和打断话术</div>
            </div>
          )}

          {/* 重试按钮（API 失败时） */}
          {error && !loading && (
            <div style={{ textAlign: 'center', padding: 20 }}>
              <button className="btn btn-primary" onClick={fetchAdvice} style={{ width: 'auto', paddingLeft: 32, paddingRight: 32 }}>
                🔄 重新获取建议
              </button>
            </div>
          )}

          {/* AI 参谋结果卡片 */}
          {advice && !loading && (
            <>
              {/* 用户场景 */}
              <div style={{
                background: '#1a2744',
                color: '#fff',
                padding: '12px 16px',
                borderRadius: 12,
                fontSize: 14,
                fontWeight: 500,
                marginBottom: 4,
              }}>
                📋 {scenario}
              </div>

              {/* 核心策略 */}
              <div className="card" style={{ borderLeft: '3px solid #f0a04b' }}>
                <div className="card-title">💡 核心策略</div>
                <div className="card-text">{advice.strategy || advice.raw}</div>
              </div>

              {/* 沟通要点 */}
              {advice.key_points?.length > 0 && (
                <div className="card">
                  <div className="card-title">📌 沟通要点</div>
                  <div style={{ fontSize: 14, lineHeight: 2 }}>
                    {advice.key_points.map((p, i) => <div key={i}>• {p}</div>)}
                  </div>
                </div>
              )}

              {/* 开场范例 */}
              {advice.opening_example && (
                <div className="card">
                  <div className="card-title">🎬 开场范例</div>
                  <div className="card-text" style={{ background: '#f8f9fa', padding: 12, borderRadius: 8, fontStyle: 'italic' }}>
                    {advice.opening_example}
                  </div>
                </div>
              )}

              {/* 避坑提醒 */}
              {advice.pitfalls?.length > 0 && (
                <div className="card" style={{ background: '#fff8f0' }}>
                  <div className="card-title">⚠️ 避坑提醒</div>
                  <div style={{ fontSize: 14, lineHeight: 2, color: '#c0392b' }}>
                    {advice.pitfalls.map((p, i) => <div key={i}>• ✗ {p}</div>)}
                  </div>
                </div>
              )}

              {/* 🆕 打断预览 */}
              {(advice.interruptions?.length > 0 || DEFAULT_INTERRUPTIONS.length > 0) && (
                <div className="card" style={{
                  border: '1.5px dashed #f0a04b',
                  background: '#fef9f3',
                }}>
                  <div className="card-title" style={{ color: '#e67e22' }}>
                    ⚡ 训练中可能出现突发打断
                  </div>
                  <div style={{ fontSize: 12, color: '#b2bec3', marginBottom: 10 }}>
                    当你停顿超过 2 秒时，系统会自动弹出以下打断语（最多 2 次）
                  </div>
                  {(advice.interruptions || DEFAULT_INTERRUPTIONS).slice(0, 3).map((ir, i) => {
                    const meta = INTERRUPTION_TYPE_META[ir.type] || {};
                    return (
                      <div
                        key={i}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10,
                          padding: '10px 12px',
                          marginBottom: 8,
                          background: '#fff',
                          borderRadius: 10,
                          border: '1px solid #f0e6d3',
                          fontSize: 13,
                          lineHeight: 1.5,
                        }}
                      >
                        <span style={{
                          flexShrink: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '2px 10px',
                          borderRadius: 12,
                          fontSize: 11,
                          fontWeight: 600,
                          color: '#fff',
                          background: meta.color || '#e74c3c',
                        }}>
                          {meta.emoji} {meta.label}
                        </span>
                        <span style={{ color: '#2d3436' }}>{ir.text}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 🆕 主按钮：开始压力训练 → 跳转 /training */}
              <button
                className="btn btn-primary"
                onClick={handleStartPressureTraining}
                disabled={loading}
                style={{ fontSize: 16, padding: '14px 0' }}
              >
                {loading ? '准备中...' : '⏱️ 开始压力模拟训练 · 90s'}
              </button>

              {/* 旧版降级入口 */}
              <div style={{ textAlign: 'center' }}>
                <button
                  onClick={handleLegacyPractice}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#b2bec3',
                    fontSize: 12,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    padding: '8px 12px',
                    textDecoration: 'underline',
                    textUnderlineOffset: 2,
                  }}
                >
                  📝 文本模式（不含压力打断）
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/*  步骤 3：旧版模拟练习（仅限"文本模式"降级入口使用）                */}
      {/* ================================================================ */}
      {step === 3 && (
        <>
          <div className="scroll-area" style={{ alignItems: 'center', textAlign: 'center', justifyContent: 'center', flex: 1 }}>
            <div style={{ fontSize: 56, marginBottom: 12 }}>🎙️</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#1a2744', marginBottom: 6 }}>开始你的表达练习</div>
            <div style={{ fontSize: 13, color: '#636e72', marginBottom: 4 }}>对着麦克风说出你的想法，就像真的在那个场合里</div>
            <div style={{ fontSize: 12, color: '#b2bec3' }}>也可以直接打字输入</div>

            {isRecording && (
              <div style={{
                marginTop: 16, padding: 12, background: '#fde8e8', borderRadius: 12,
                fontSize: 14, color: '#c0392b', maxWidth: 280,
              }}>
                🔴 录音中...<br />{transcript || '正在聆听...'}
              </div>
            )}

            {isSupported && (
              <button
                className="icon-btn mic"
                style={{ width: 64, height: 64, fontSize: 28, margin: '16px auto' }}
                onClick={handleMic}
              >
                {isRecording ? '⏹' : '🎤'}
              </button>
            )}
            {!isSupported && (
              <div style={{ margin: 8, fontSize: 12, color: '#b2bec3' }}>
                你的浏览器不支持语音输入，请使用文字
              </div>
            )}
            <div style={{ fontSize: 12, color: '#b2bec3' }}>
              {isRecording ? '点击停止录音' : (isSupported ? '点击开始录音' : '')}
            </div>
          </div>

          <div className="input-area">
            <textarea
              placeholder="或者在这里打字练习..."
              rows={2}
              style={{ fontSize: 13 }}
              value={isRecording ? transcript : practiceText}
              onChange={e => setPracticeText(e.target.value)}
            />
            <button
              className="icon-btn send"
              onClick={handleSubmitPractice}
              disabled={loading || (!practiceText.trim() && !transcript.trim())}
            >➤</button>
          </div>
        </>
      )}

      {/* ===== AI 分析加载层（旧版步骤 3 用） ===== */}
      {loading && step === 3 && (
        <div style={{
          position: 'absolute', inset: 0, background: 'rgba(255,255,255,0.95)',
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', zIndex: 50,
        }}>
          <div className="spinner" />
          <div className="loading-text" style={{ marginTop: 16 }}>AI 教练分析中...</div>
          <div style={{ fontSize: 12, color: '#b2bec3', marginTop: 8 }}>正在分析你的表达，同时生成 5 种人设版本</div>
        </div>
      )}

      {/* 步骤 1、2（非旧版练习）显示底部导航 */}
      {step !== 3 && <NavBar />}
    </div>
  );
}
