// 倒计时 Hook — 基于绝对时间戳，不受浏览器 tab 失焦影响
import { useState, useRef, useCallback, useEffect } from 'react';

export function useCountdown(duration = 90) {
  const [seconds, setSeconds] = useState(duration);
  const [isRunning, setIsRunning] = useState(false);
  const [isFinished, setIsFinished] = useState(false);

  const startTimeRef = useRef(null);
  const timerRef = useRef(null);
  const durationRef = useRef(duration);

  // 保持 duration 在 ref 中，避免闭包过期
  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    clearTimer();
    startTimeRef.current = Date.now();
    setSeconds(durationRef.current);
    setIsRunning(true);
    setIsFinished(false);

    timerRef.current = setInterval(() => {
      const elapsed = (Date.now() - startTimeRef.current) / 1000;
      const remaining = Math.max(0, durationRef.current - elapsed);

      if (remaining <= 0) {
        clearTimer();
        setIsRunning(false);
        setIsFinished(true);
        setSeconds(0);
      } else {
        setSeconds(Math.ceil(remaining));
      }
    }, 100); // 每秒更新 10 次，保证圆环动画流畅
  }, [clearTimer]);

  const pause = useCallback(() => {
    clearTimer();
    setIsRunning(false);
  }, [clearTimer]);

  const reset = useCallback(() => {
    clearTimer();
    setIsRunning(false);
    setIsFinished(false);
    setSeconds(durationRef.current);
    startTimeRef.current = null;
  }, [clearTimer]);

  // 卸载时清理定时器
  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  const hasWarning = seconds <= 10 && isRunning;
  const elapsed = isRunning && startTimeRef.current
    ? Math.round((Date.now() - startTimeRef.current) / 1000)
    : 0;

  return {
    seconds,
    isRunning,
    isFinished,
    hasWarning,
    elapsed,
    start,
    pause,
    reset,
  };
}
