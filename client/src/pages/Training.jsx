// 压力训练页 — v2.0 核心新页面
// 集成：倒计时环 + 录音 + 音频可视化 + 语音转写 + AI 打断弹窗
import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useCountdown } from '../hooks/useCountdown';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { useSpeech } from '../hooks/useSpeech';
import { api } from '../utils/api';
import { useToast } from '../components/Toast';
import CountdownTimer from '../components/CountdownTimer';
import AudioVisualizer from '../components/AudioVisualizer';
import InterruptionOverlay from '../components/InterruptionOverlay';

// —— 默认打断语（AI 未返回时兜底） ——
const DEFAULT_INTERRUPTIONS = [
  { type: 'question', text: '等一下，你觉得这个方案真的可行吗？' },
  { type: 'question', text: '我有个疑问，你能再详细解释一下吗？' },
  { type: 'shift', text: '这个话题先放一放，我们聊点更紧急的事。' },
  { type: 'shift', text: '换个角度想想，如果预算不够怎么办？' },
  { type: 'challenge', text: '你说的不对，实际情况根本不是这样。' },
  { type: 'challenge', text: '这是你自己的想法，还是团队讨论过的结论？' },
];

const MAX_INTERRUPTIONS = 2;
const TRAIN_DURATION = 90; // 秒

export default function Training() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  // —— 页面参数（从 Rescue step=3 的 navigate state 传入） ——
  const scenario = location.state?.scenario;
  const adviceData = location.state?.adviceData;

  // —— State（所有 hooks 必须在条件 return 之前调用） ——
  const [isTraining, setIsTraining] = useState(false);
  const [interruption, setInterruption] = useState(null);       // 当前显示的打断
  const [isAnalyzing, setIsAnalyzing] = useState(false);         // AI 分析中
  const [showExitConfirm, setShowExitConfirm] = useState(false); // 退出确认弹窗
  const [showEndConfirm, setShowEndConfirm] = useState(false);   // 结束确认弹窗
  const [analyzeError, setAnalyzeError] = useState('');          // 分析失败原因
  const [trainingPayload, setTrainingPayload] = useState(null);  // 失败时保留数据以重试
  const [manualText, setManualText] = useState('');              // 文本模式输入

  // —— Refs（避免回调闭包过期 + 避免不必要的重渲染） ——
  const trainStartRef = useRef(null);
  const transcriptRef = useRef('');
  const interruptionsQueueRef = useRef([]);
  const interruptionsTriggeredRef = useRef(0);
  const triggeredListRef = useRef([]);                           // 已触发的打断记录
  const currentInterruptionStartRef = useRef(null);
  const isEndingRef = useRef(false);                             // 防重复结束

  // —— Hooks ——
  const cd = useCountdown(TRAIN_DURATION);

  // 停顿检测回调（用 ref 避免闭包过期 — 回调必须稳定）
  const handlePauseDetected = useCallback(() => {
    if (interruptionsTriggeredRef.current >= MAX_INTERRUPTIONS) return;
    const queue = interruptionsQueueRef.current;
    if (queue.length === 0) return;

    const next = queue.shift();
    interruptionsTriggeredRef.current += 1;
    currentInterruptionStartRef.current = Date.now();

    triggeredListRef.current.push({
      type: next.type,
      text: next.text,
      triggered_at: currentInterruptionStartRef.current,
      responded_at: null,
      user_response: '',
    });

    setInterruption(next);
  }, []);

  const {
    isRecording,
    currentVolume,
    isSupported: micSupported,
    hasAudioAnalysis,
    startRecording,
    stopRecording,
  } = useAudioRecorder({ onPauseDetected: handlePauseDetected });

  const {
    isRecording: isSpeaking,
    transcript,
    isSupported: speechSupported,
    error: speechError,
    startRecording: startSpeech,
    stopRecording: stopSpeech,
    clearError: clearSpeechError,
  } = useSpeech();

  // —— 同步 transcript / manualText → ref（结束训练时读取最新值） ——
  useEffect(() => {
    transcriptRef.current = speechSupported ? transcript : manualText;
  }, [transcript, manualText, speechSupported]);

  // —— 🆕 阻止训练中意外离开页面 ——
  useEffect(() => {
    if (!isTraining) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isTraining]);

  // —— 🆕 倒计时最后 5 秒震动反馈 ——
  useEffect(() => {
    if (isTraining && cd.seconds <= 5 && cd.seconds > 0 && navigator.vibrate) {
      navigator.vibrate(200);
    }
  }, [cd.seconds, isTraining]);

  // —— 初始化打断队列（随机打乱增加不可预测性） ——
  useEffect(() => {
    const src = adviceData?.interruptions?.length > 0
      ? [...adviceData.interruptions]
      : [...DEFAULT_INTERRUPTIONS];
    for (let i = src.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [src[i], src[j]] = [src[j], src[i]];
    }
    interruptionsQueueRef.current = src;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // —— 无场景参数 → 重定向到 Rescue ——
  useEffect(() => {
    if (!scenario) {
      navigate('/rescue', { replace: true });
    }
  }, [scenario, navigate]);

  // —— 自动开始训练 ——
  useEffect(() => {
    if (!scenario) return; // 等重定向跳走

    const init = async () => {
      trainStartRef.current = Date.now();
      setIsTraining(true);
      cd.start();
      if (speechSupported) startSpeech();
      if (micSupported) {
        try {
          await startRecording();
        } catch (e) {
          console.warn('麦克风启动失败，训练继续:', e);
        }
      }
    };
    init();

    return () => {
      stopRecording();
      stopSpeech();
      cd.reset();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // —— 结束训练核心逻辑 ——
  // ⚠️ 必须定义在使用它的 useEffect 之前（const 存在 TDZ）
  const endTraining = useCallback(async () => {
    if (isEndingRef.current) return;
    isEndingRef.current = true;
    setIsTraining(false);
    setIsAnalyzing(true);
    setAnalyzeError('');

    // 结算当前未回应的打断
    if (currentInterruptionStartRef.current) {
      const list = triggeredListRef.current;
      if (list.length > 0) {
        const last = list[list.length - 1];
        if (last.responded_at === null) {
          last.responded_at = Date.now();
        }
      }
      currentInterruptionStartRef.current = null;
      setInterruption(null);
    }

    stopSpeech();

    try {
      const audioResult = await stopRecording();
      const finalTranscript = transcriptRef.current;
      const duration = Math.round((Date.now() - trainStartRef.current) / 1000);

      // 语速 = 字数 ÷ 分钟
      if (audioResult.audioFeatures && finalTranscript) {
        const chars = finalTranscript.replace(/\s/g, '').length;
        const minutes = Math.max(0.1, duration / 60);
        audioResult.audioFeatures.speech_rate = Math.round(chars / minutes);
      }

      // 整理打断记录
      const interruptions = triggeredListRef.current.map(ir => ({
        type: ir.type,
        text: ir.text,
        triggered_at: ir.triggered_at,
        responded_at: ir.responded_at,
        user_response: ir.user_response,
      }));

      const payload = {
        scenario,
        transcript: finalTranscript,
        audio_features: audioResult.audioFeatures,
        practice_duration: duration,
        interruptions,
        advice_json: adviceData ? JSON.stringify(adviceData) : '',
      };

      setTrainingPayload(payload);

      // 🆕 网络检测
      if (!navigator.onLine) {
        throw new Error('网络已断开，请检查网络连接后重试（训练数据已保留）');
      }

      const result = await api.training.analyze(payload);
      navigate(`/result/${result.session_id}`, {
        state: { sessionData: result, scenario },
        replace: true,
      });
    } catch (err) {
      setAnalyzeError(err.message || 'AI 分析请求失败');
      setIsAnalyzing(false);
      isEndingRef.current = false;
    }
  }, [scenario, adviceData, stopRecording, stopSpeech, navigate]);

  // —— 倒计时结束 → 自动结束训练 ——
  useEffect(() => {
    if (cd.isFinished && isTraining && !isAnalyzing && !isEndingRef.current) {
      endTraining();
    }
  }, [cd.isFinished, isTraining, isAnalyzing, endTraining]);

  // —— 手动结束 → 弹出确认 ——
  const handleManualEnd = () => {
    if (!isTraining || isAnalyzing) return;
    setShowEndConfirm(true);
  };

  const confirmEnd = () => {
    setShowEndConfirm(false);
    endTraining();
  };

  // —— 回应打断 ——
  const handleRespond = useCallback(() => {
    const list = triggeredListRef.current;
    if (list.length > 0) {
      const last = list[list.length - 1];
      if (last.responded_at === null) {
        last.responded_at = Date.now();
        last.user_response = transcriptRef.current || '';
      }
    }
    currentInterruptionStartRef.current = null;
    setInterruption(null);
  }, []);

  // —— 退出训练 ——
  const handleExit = () => {
    setShowExitConfirm(true);
  };

  const confirmExit = () => {
    setShowExitConfirm(false);
    stopRecording();
    stopSpeech();
    cd.reset();
    navigate('/rescue', { state: { scenario, adviceData } });
  };

  // —— 重试分析 ——
  const handleRetry = () => {
    if (!trainingPayload) return;
    setIsAnalyzing(true);
    setAnalyzeError('');
    api.training.analyze(trainingPayload)
      .then(result => {
        navigate(`/result/${result.session_id}`, {
          state: { sessionData: result, scenario },
          replace: true,
        });
      })
      .catch(err => {
        setAnalyzeError(err.message || '重试失败');
        setIsAnalyzing(false);
      });
  };

  // —— 无场景 → 渲染空白（等 useEffect 重定向） ——
  if (!scenario) return null;

  // —— 计算派生状态 ——
  const micActive = isRecording || isSpeaking;

  // ================================================================
  //  渲染
  // ================================================================
  return (
    <div className="screen" style={{ position: 'relative' }}>
      {/* ===== Header ===== */}
      <div className="header">
        <button className="back-btn" onClick={handleExit}>✕</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="title" style={{ fontSize: 15 }}>压力训练</div>
          <div
            className="subtitle"
            style={{
              maxWidth: 260,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {scenario}
          </div>
        </div>
      </div>

      {/* ===== 主体区域 ===== */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '18px 16px 14px',
          gap: 12,
          overflow: 'hidden',
          minHeight: 0,
        }}
      >
        {/* 倒计时环 */}
        <CountdownTimer
          seconds={cd.seconds}
          total={TRAIN_DURATION}
          isWarning={cd.hasWarning}
          size={170}
        />

        {/* 音频波形 */}
        <AudioVisualizer
          volume={currentVolume}
          isRecording={micActive}
          width={280}
          height={60}
        />

        {/* 环境状态提示 */}
        {!micSupported && !speechSupported && (
          <div
            style={{
              padding: '6px 14px',
              background: '#fff8f0',
              borderRadius: 8,
              fontSize: 12,
              color: '#f0a04b',
              textAlign: 'center',
              flexShrink: 0,
            }}
          >
            ⚠️ 麦克风不可用，请在下方文本框中输入表达内容
          </div>
        )}
        {!hasAudioAnalysis && isRecording && (
          <div
            style={{
              padding: '4px 12px',
              background: '#f0f2f5',
              borderRadius: 8,
              fontSize: 11,
              color: '#b2bec3',
              flexShrink: 0,
            }}
          >
            音频分析不可用（声音维度将显示 N/A）
          </div>
        )}
        {/* 🆕 语音识别错误提示 */}
        {speechError && !isSpeaking && (
          <div
            style={{
              padding: '8px 14px',
              background: '#fde8e8',
              borderRadius: 8,
              fontSize: 12,
              color: '#e74c3c',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexShrink: 0,
            }}
          >
            <span>⚠️ {speechError}</span>
            <button
              onClick={() => { clearSpeechError(); startSpeech(); }}
              style={{
                marginLeft: 'auto',
                padding: '4px 12px',
                borderRadius: 12,
                border: 'none',
                background: '#e74c3c',
                color: '#fff',
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              重试
            </button>
          </div>
        )}

        {/* 实时转写 / 文本输入 */}
        <div
          style={{
            flex: 1,
            width: '100%',
            background: '#fff',
            borderRadius: 14,
            padding: 14,
            boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            minHeight: 0,
          }}
        >
          <div
            style={{
              fontSize: 11,
              color: '#b2bec3',
              marginBottom: 8,
              fontWeight: 500,
              letterSpacing: 1,
              textTransform: 'uppercase',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>{speechSupported ? '🎙 实时转写' : '✏️ 文本输入'}</span>
            {speechSupported && (
              <span style={{ color: isSpeaking ? '#27ae60' : '#b2bec3', transition: 'color 0.3s' }}>
                {isSpeaking ? '● 识别中' : '○ 待机'}
              </span>
            )}
          </div>

          {speechSupported ? (
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                fontSize: 15,
                lineHeight: 1.8,
                color: transcript ? '#2d3436' : '#b2bec3',
                wordBreak: 'break-word',
              }}
            >
              {transcript || (isTraining ? '正在聆听…请对着麦克风说出你的表达内容' : '')}
            </div>
          ) : (
            <textarea
              placeholder="在这里输入你的表达内容（支持随时修改）…"
              value={manualText}
              onChange={e => setManualText(e.target.value)}
              disabled={!isTraining}
              style={{
                flex: 1,
                border: '1.5px solid #e8ecf1',
                borderRadius: 10,
                padding: 12,
                fontSize: 14,
                fontFamily: 'inherit',
                resize: 'none',
                outline: 'none',
                lineHeight: 1.7,
                background: isTraining ? '#fff' : '#f8f9fa',
              }}
              onFocus={e => { e.target.style.borderColor = '#1a2744'; }}
              onBlur={e => { e.target.style.borderColor = '#e8ecf1'; }}
            />
          )}
        </div>
      </div>

      {/* ===== 底部操作栏 ===== */}
      <div
        style={{
          padding: '12px 16px 16px',
          background: '#fff',
          borderTop: '1px solid #e8ecf1',
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        {/* 麦状态灯 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: micActive ? '#27ae60' : '#b2bec3',
          }}
        >
          <span
            style={{
              display: 'inline-block',
              width: 9,
              height: 9,
              borderRadius: '50%',
              background: micActive ? '#27ae60' : '#dfe6e9',
              boxShadow: micActive ? '0 0 6px rgba(39,174,96,0.45)' : 'none',
              transition: 'all 0.3s ease',
            }}
          />
          {micActive ? '收音中' : '待机'}
        </div>

        <div style={{ flex: 1 }} />

        <button
          onClick={handleManualEnd}
          disabled={!isTraining || isAnalyzing}
          style={{
            padding: '12px 28px',
            borderRadius: 24,
            border: 'none',
            background: isTraining ? '#e74c3c' : '#e8ecf1',
            color: isTraining ? '#fff' : '#b2bec3',
            fontSize: 15,
            fontWeight: 600,
            cursor: isTraining ? 'pointer' : 'default',
            fontFamily: 'inherit',
            transition: 'background 0.2s ease',
          }}
        >
          ⏹ 结束训练
        </button>
      </div>

      {/* ===== 打断弹窗 ===== */}
      <InterruptionOverlay
        visible={!!interruption}
        interruption={interruption}
        onRespond={handleRespond}
      />

      {/* ===== AI 分析加载层 ===== */}
      {isAnalyzing && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(255,255,255,0.96)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
          }}
        >
          <div className="spinner" />
          <div style={{ fontSize: 16, color: '#2d3436', marginTop: 20, fontWeight: 600 }}>
            AI 教练分析中...
          </div>
          <div style={{ fontSize: 13, color: '#b2bec3', marginTop: 8 }}>
            正在评估你的表达，并生成多维分析报告
          </div>
        </div>
      )}

      {/* ===== 分析失败层 ===== */}
      {analyzeError && !isAnalyzing && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(255,255,255,0.96)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            padding: 24,
          }}
        >
          <div style={{ fontSize: 48, marginBottom: 12 }}>😔</div>
          <div style={{ fontSize: 16, fontWeight: 600, color: '#e74c3c', marginBottom: 6 }}>
            分析失败
          </div>
          <div style={{ fontSize: 13, color: '#636e72', marginBottom: 20, textAlign: 'center' }}>
            {analyzeError}
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button
              onClick={() => {
                setAnalyzeError('');
                stopRecording();
                stopSpeech();
                cd.reset();
                navigate('/rescue', { state: { scenario, adviceData } });
              }}
              style={{
                padding: '10px 24px',
                borderRadius: 20,
                border: '1.5px solid #e8ecf1',
                background: '#fff',
                color: '#636e72',
                fontSize: 14,
                fontWeight: 500,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              放弃
            </button>
            <button
              onClick={handleRetry}
              style={{
                padding: '10px 24px',
                borderRadius: 20,
                border: 'none',
                background: '#1a2744',
                color: '#fff',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              🔄 重试
            </button>
          </div>
        </div>
      )}

      {/* ===== 退出确认弹窗 ===== */}
      {showExitConfirm && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 150,
            padding: 24,
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 18,
              padding: 24,
              width: '100%',
              maxWidth: 300,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#2d3436', marginBottom: 6 }}>
              确定退出训练？
            </div>
            <div style={{ fontSize: 13, color: '#b2bec3', marginBottom: 20 }}>
              当前训练进度将丢失，AI 参谋结果会保留供下次使用
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={() => setShowExitConfirm(false)}
                style={{
                  flex: 1,
                  padding: '11px 0',
                  borderRadius: 12,
                  border: '1.5px solid #e8ecf1',
                  background: '#fff',
                  color: '#636e72',
                  fontSize: 14,
                  fontWeight: 500,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                继续训练
              </button>
              <button
                onClick={confirmExit}
                style={{
                  flex: 1,
                  padding: '11px 0',
                  borderRadius: 12,
                  border: 'none',
                  background: '#e74c3c',
                  color: '#fff',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                退出
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== 结束确认弹窗 ===== */}
      {showEndConfirm && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 150,
            padding: 24,
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 18,
              padding: 24,
              width: '100%',
              maxWidth: 300,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 32, marginBottom: 12 }}>⏹</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#2d3436', marginBottom: 6 }}>
              确定结束训练？
            </div>
            <div style={{ fontSize: 13, color: '#b2bec3', marginBottom: 20 }}>
              剩余 {cd.seconds} 秒，你的练习内容将被保存并分析
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={() => setShowEndConfirm(false)}
                style={{
                  flex: 1,
                  padding: '11px 0',
                  borderRadius: 12,
                  border: '1.5px solid #e8ecf1',
                  background: '#fff',
                  color: '#636e72',
                  fontSize: 14,
                  fontWeight: 500,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                继续练习
              </button>
              <button
                onClick={confirmEnd}
                style={{
                  flex: 1,
                  padding: '11px 0',
                  borderRadius: 12,
                  border: 'none',
                  background: '#f0a04b',
                  color: '#fff',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                确认结束
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
