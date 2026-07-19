// 登录/注册页
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { api } from '../utils/api';
import { useToast } from '../components/Toast';

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const toast = useToast();
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast('请填写用户名和密码');
      return;
    }
    setLoading(true);
    try {
      const fn = isRegister ? api.auth.register : api.auth.login;
      const data = await fn({ username: username.trim(), password });
      login(data.token, data.user);
      toast(isRegister ? '注册成功！' : '登录成功！');
      navigate('/');
    } catch (err) {
      toast(err.message || '操作失败');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickStart = () => {
    if (loading) return;
    // 快速体验：跳过登录，使用本地模拟
    localStorage.setItem('token', 'demo_token');
    localStorage.setItem('demo_username', '体验用户');  // 🆕 持久化昵称，刷新不丢失
    login('demo_token', { id: 0, username: '体验用户' });
    toast('👋 欢迎体验言值！');
    navigate('/');
  };

  return (
    <div className="screen">
      <div className="scroll-area" style={{ justifyContent: 'center', paddingTop: 40 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 48, marginBottom: 8 }}>🗣️</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--blue)', marginBottom: 4 }}>言值</div>
          <div style={{ fontSize: 13, color: 'var(--text-light)' }}>每一次练习，都是积累</div>
        </div>

        <div className="card" style={{ padding: 24 }}>
          <div style={{ textAlign: 'center', fontSize: 16, fontWeight: 600, marginBottom: 20 }}>
            {isRegister ? '注册' : '登录'}
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>用户名</label>
              <input
                type="text" value={username} placeholder="请输入用户名"
                onChange={e => setUsername(e.target.value)}
                autoComplete="username"
              />
            </div>
            <div className="form-group">
              <label>密码</label>
              <input
                type="password" value={password} placeholder="请输入密码"
                onChange={e => setPassword(e.target.value)}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={loading} style={{ marginTop: 8 }}>
              {loading ? '处理中...' : (isRegister ? '注册' : '登录')}
            </button>
          </form>

          <div className="divider" style={{ margin: '16px 0' }}>或者</div>

          <button className="btn btn-outline btn-block" onClick={handleQuickStart}>
            快速体验（免注册）
          </button>

          <p style={{ textAlign: 'center', marginTop: 14, fontSize: 13, color: 'var(--text-light)' }}>
            {isRegister ? '已有账号？' : '还没有账号？'}
            <span className="toggle-link" onClick={() => setIsRegister(!isRegister)}>
              {isRegister ? '去登录' : '立即注册'}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
