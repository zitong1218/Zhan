// 应用根组件 - 路由配置
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ToastProvider } from './components/Toast';
import Login from './pages/Login';
import Home from './pages/Home';
import Rescue from './pages/Rescue';
import Training from './pages/Training';
import Result from './pages/Result';
import History from './pages/History';
import Profile from './pages/Profile';
import PersonaArchive from './pages/PersonaArchive';
import Challenge from './pages/Challenge';
import TopicDetail from './pages/TopicDetail';
import Leaderboard from './pages/Leaderboard';
import ErrorBoundary from './components/ErrorBoundary';

// 路由守卫：未登录跳转到登录页
function ProtectedRoute({ children }) {
  const { isLoggedIn } = useAuth();
  if (!isLoggedIn) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <div className="app-phone">
            <ErrorBoundary>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/" element={<ProtectedRoute><Home /></ProtectedRoute>} />
              <Route path="/rescue" element={<ProtectedRoute><Rescue /></ProtectedRoute>} />
              <Route path="/training" element={<ProtectedRoute><Training /></ProtectedRoute>} />
              <Route path="/result/:id" element={<ProtectedRoute><Result /></ProtectedRoute>} />
              <Route path="/history" element={<ProtectedRoute><History /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path="/personas" element={<ProtectedRoute><PersonaArchive /></ProtectedRoute>} />
              <Route path="/challenge" element={<ProtectedRoute><Challenge /></ProtectedRoute>} />
              <Route path="/challenge/:id" element={<ProtectedRoute><TopicDetail /></ProtectedRoute>} />
              <Route path="/challenge/leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </ErrorBoundary>
          </div>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
