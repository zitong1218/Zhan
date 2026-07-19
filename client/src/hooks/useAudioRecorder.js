// 录音 + 音频分析 Hook
// 功能：MediaRecorder 录音、AudioContext 实时音量/音高分析、停顿检测
import { useState, useRef, useCallback, useEffect } from 'react';
import { YIN } from 'pitchfinder';

// —— 可调参数 ——
const SILENCE_THRESHOLD = 0.02;     // RMS 低于此值视为静音
const PAUSE_DURATION_MS = 2000;     // 持续静音 ≥ 2s 触发停顿
const TRIGGER_COOLDOWN_MS = 20000;  // 两次打断冷却 20s

export function useAudioRecorder({ onPauseDetected } = {}) {
  const [isRecording, setIsRecording] = useState(false);
  const [currentVolume, setCurrentVolume] = useState(0);
  const [isSupported, setIsSupported] = useState(() => {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  });
  const [hasAudioAnalysis, setHasAudioAnalysis] = useState(() => {
    return !!(window.AudioContext || window.webkitAudioContext);
  });

  // —— 音频管线 refs ——
  const streamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(null);

  // —— 特征追踪 refs ——
  const volumesRef = useRef([]);
  const pitchesRef = useRef([]);
  const pauseCountRef = useRef(0);
  const silenceStartRef = useRef(null);
  const totalSilenceRef = useRef(0);
  const lastTriggerRef = useRef(0);
  const inPauseRef = useRef(false);
  const startTimeRef = useRef(null);
  const chunksRef = useRef([]);

  // —— 资源清理 ——
  const cleanup = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    // 只在录音机仍在录音时停止（避免在 onstop 回调中重复调用）
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    } catch (e) {
      // StrictMode 双挂载可能导致 InvalidStateError，忽略
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  // 卸载时清理
  useEffect(() => () => cleanup(), [cleanup]);

  // —— 开始录音 ——
  const startRecording = useCallback(async () => {
    if (!isSupported || isRecording) return;

    try {
      // 重置追踪变量
      volumesRef.current = [];
      pitchesRef.current = [];
      pauseCountRef.current = 0;
      silenceStartRef.current = null;
      totalSilenceRef.current = 0;
      lastTriggerRef.current = 0;
      inPauseRef.current = false;
      startTimeRef.current = Date.now();
      chunksRef.current = [];

      // ① 获取麦克风
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // ② MediaRecorder
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.start(100); // 每 100ms 收集一个数据切片

      // ③ AudioContext 分析链路（如果可用）
      if (hasAudioAnalysis) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioCtx();
        audioContextRef.current = audioCtx;

        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.8;
        source.connect(analyser);
        analyserRef.current = analyser;

        // ④ YIN 音高检测器
        const detectPitch = YIN({ sampleRate: audioCtx.sampleRate });
        const timeData = new Float32Array(analyser.fftSize);

        // ⑤ requestAnimationFrame 分析循环
        const analyze = () => {
          if (!analyserRef.current) return;

          analyserRef.current.getFloatTimeDomainData(timeData);

          // RMS 音量
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            sumSq += timeData[i] * timeData[i];
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          volumesRef.current.push(rms);
          setCurrentVolume(rms);

          // 音高检测（滤除 < 50Hz 的低频噪声）
          try {
            const p = detectPitch(timeData);
            if (p && p > 50) pitchesRef.current.push(p);
          } catch (e) { /* 静音帧可能抛异常 */ }

          // 停顿检测
          const now = Date.now();
          if (rms < SILENCE_THRESHOLD) {
            if (silenceStartRef.current === null) {
              silenceStartRef.current = now;
            }
            if (now - silenceStartRef.current >= PAUSE_DURATION_MS && !inPauseRef.current) {
              inPauseRef.current = true;
              pauseCountRef.current++;
              if (onPauseDetected && (now - lastTriggerRef.current > TRIGGER_COOLDOWN_MS)) {
                lastTriggerRef.current = now;
                onPauseDetected();
              }
            }
          } else {
            if (inPauseRef.current && silenceStartRef.current !== null) {
              totalSilenceRef.current += now - silenceStartRef.current;
            }
            silenceStartRef.current = null;
            inPauseRef.current = false;
          }

          rafRef.current = requestAnimationFrame(analyze);
        };

        analyze();
      }

      setIsRecording(true);
    } catch (err) {
      console.error('麦克风启动失败:', err);
      setIsSupported(false);
    }
  }, [isSupported, isRecording, hasAudioAnalysis, onPauseDetected, cleanup]);

  // —— 停止录音 ——
  const stopRecording = useCallback(() => {
    return new Promise((resolve) => {
      // 结算最后一段静音
      if (inPauseRef.current && silenceStartRef.current !== null) {
        totalSilenceRef.current += Date.now() - silenceStartRef.current;
      }

      const buildFeatures = () => {
        const durationSec = startTimeRef.current
          ? (Date.now() - startTimeRef.current) / 1000
          : 0;

        // 无音频分析能力 → 返回全零
        if (!hasAudioAnalysis || volumesRef.current.length === 0) {
          return {
            pitch_variance: 0,
            speech_rate: 0,
            pause_count: 0,
            total_silence_ms: 0,
            volume_variance: 0,
            duration_seconds: Math.round(durationSec * 10) / 10,
          };
        }

        const vols = volumesRef.current;
        const pts = pitchesRef.current;

        // 音量方差
        const volMean = vols.reduce((a, b) => a + b, 0) / vols.length;
        const volVar = vols.reduce((s, v) => s + (v - volMean) ** 2, 0) / vols.length;

        // 音高方差
        const pitchMean = pts.length > 0
          ? pts.reduce((a, b) => a + b, 0) / pts.length
          : 0;
        const pitchVar = pts.length > 0
          ? pts.reduce((s, p) => s + (p - pitchMean) ** 2, 0) / pts.length
          : 0;

        return {
          pitch_variance: Math.round(pitchVar * 100) / 100,
          speech_rate: 0,  // 由调用方根据转写字数 ÷ 时长计算（字/分钟）
          pause_count: pauseCountRef.current,
          total_silence_ms: Math.round(totalSilenceRef.current),
          volume_variance: Math.round(volVar * 1e6) / 1e6,
          duration_seconds: Math.round(durationSec * 10) / 10,
        };
      };

      // 录音机已停止（或从未启动）
      if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
        const features = buildFeatures();
        cleanup();
        setIsRecording(false);
        resolve({ audioFeatures: features, audioBlob: null });
        return;
      }

      mediaRecorderRef.current.onstop = () => {
        const features = buildFeatures();
        const blob = chunksRef.current.length > 0
          ? new Blob(chunksRef.current, { type: mediaRecorderRef.current?.mimeType || 'audio/webm' })
          : null;
        cleanup();
        setIsRecording(false);
        resolve({ audioFeatures: features, audioBlob: blob });
      };

      mediaRecorderRef.current.stop();
    });
  }, [hasAudioAnalysis, cleanup]);

  return {
    isRecording,
    isSupported,
    hasAudioAnalysis,
    currentVolume,
    startRecording,
    stopRecording,
  };
}
