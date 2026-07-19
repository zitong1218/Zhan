// 底部导航栏
import { useNavigate, useLocation } from 'react-router-dom';

export default function NavBar() {
  const navigate = useNavigate();
  const location = useLocation();

  const tabs = [
    { path: '/challenge', icon: '🔥', label: '挑战' },
    { path: '/', icon: '💬', label: '训练' },
    { path: '/history', icon: '📋', label: '记录' },
    { path: '/profile', icon: '👤', label: '我的' },
  ];

  // 子路径也高亮父级标签
  const isActive = (path) => {
    if (path === '/') return location.pathname === '/' || location.pathname.startsWith('/rescue') || location.pathname.startsWith('/training') || location.pathname.startsWith('/result');
    if (path === '/challenge') return location.pathname.startsWith('/challenge');
    return location.pathname === path;
  };

  return (
    <nav className="bottom-nav">
      {tabs.map(tab => (
        <button
          key={tab.path}
          className={`nav-item ${isActive(tab.path) ? 'active' : ''}`}
          onClick={() => navigate(tab.path)}
        >
          <span className="icon">{tab.icon}</span>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
