// 错误边界 — 捕获渲染异常，避免白屏
import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('应用渲染异常:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100dvh',
            padding: 32,
            textAlign: 'center',
            fontFamily: 'system-ui, sans-serif',
            background: '#f8f9fa',
          }}
        >
          <div style={{ fontSize: 48, marginBottom: 16 }}>😵</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#1a2744', marginBottom: 8 }}>
            页面出了点问题
          </div>
          <div style={{ fontSize: 14, color: '#636e72', marginBottom: 24, maxWidth: 280, lineHeight: 1.6 }}>
            应用遇到了意外错误，请尝试刷新页面或返回首页
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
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
              🔄 刷新页面
            </button>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.href = '/';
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
              🏠 返回首页
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
