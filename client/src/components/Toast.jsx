// Toast通知组件
import { createContext, useContext, useState, useCallback } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [msg, setMsg] = useState('');
  const [show, setShow] = useState(false);
  const [timer, setTimer] = useState(null);

  const toast = useCallback((message) => {
    if (timer) clearTimeout(timer);
    setMsg(message);
    setShow(true);
    const t = setTimeout(() => setShow(false), 2000);
    setTimer(t);
  }, [timer]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className={`toast ${show ? 'show' : ''}`}>{msg}</div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
