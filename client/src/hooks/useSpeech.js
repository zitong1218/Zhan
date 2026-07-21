// Web Speech API 语音识别封装 — v2.0：错误状态暴露 + 中断恢复
import { useState, useCallback, useRef } from 'react';

export function useSpeech() {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState(null);              // 🆕 错误状态
  const [isSupported, setIsSupported] = useState(() => {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  });
  const recognitionRef = useRef(null);
  const restartAttemptsRef = useRef(0);                   // 🆕 自动重连计数
  const MAX_RESTART = 3;

  const startRecording = useCallback(() => {
    if (!isSupported) return;

    // 先停止旧实例
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'zh-CN';
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      restartAttemptsRef.current = 0; // 收到结果 = 正常工作，重置计数
      let final = '';
      for (let i = 0; i < event.results.length; i++) {
        final += event.results[i][0].transcript;
      }
      setTranscript(final);
    };

    recognition.onerror = (event) => {
      console.warn('语音识别错误:', event.error);

      // 非致命错误尝试自动重启
      if (event.error === 'network' || event.error === 'aborted') {
        if (restartAttemptsRef.current < MAX_RESTART) {
          restartAttemptsRef.current++;
          setIsRecording(false);
          setTimeout(() => {
            if (recognitionRef.current) {
              try {
                recognitionRef.current.start();
                setIsRecording(true);
              } catch (e) {
                console.warn('重连失败:', e);
                setError('语音识别服务在当前网络环境下不可用，请使用文本输入');
                setIsRecording(false);
              }
            }
          }, 500);
          return;
        }
        // 重试耗尽 → 明确告知用户
        setError('语音识别服务不可用（Google 语音服务在国内受限），请使用文本输入');
        setIsRecording(false);
        return;
      }

      // 致命错误
      if (event.error === 'not-allowed') {
        setError('麦克风权限被拒绝，请在浏览器设置中允许麦克风访问，或使用文本输入');
      } else if (event.error === 'no-speech') {
        setError(''); // no-speech 不算错误，只是静默
      } else if (event.error === 'service-not-allowed') {
        setError('语音识别服务被禁用，请使用文本输入');
      } else {
        setError('语音识别不可用，请使用文本输入');
      }

      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
    setError(null);

    try {
      recognition.start();
      setIsRecording(true);
      setTranscript('');
    } catch (e) {
      console.warn('语音启动失败:', e);
      setError('语音识别启动失败，请使用文本输入');
      setIsRecording(false);
    }
  }, [isSupported]);

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsRecording(false);
    restartAttemptsRef.current = 0;
  }, []);

  const clearTranscript = useCallback(() => {
    setTranscript('');
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    isRecording,
    isSupported,
    transcript,
    error,              // 🆕 'not-allowed' | 'network' | 'aborted' | 'no-speech' | null
    startRecording,
    stopRecording,
    clearTranscript,
    clearError,         // 🆕 手动清除错误
  };
}
