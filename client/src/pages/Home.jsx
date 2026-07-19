// 首页 - 对话式入口
import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useSpeech } from '../hooks/useSpeech';
import NavBar from '../components/NavBar';
import { useToast } from '../components/Toast';

export default function Home() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const { isRecording, isSupported, transcript, startRecording, stopRecording, clearTranscript } = useSpeech();
  const [input, setInput] = useState('');
  const navigatingRef = useRef(false);

  const handleSend = () => {
    if (navigatingRef.current) return;
    const text = input.trim() || transcript.trim();
    if (!text) {
      toast('请输入场景描述');
      return;
    }
    navigatingRef.current = true;
    navigate('/rescue', { state: { scenario: text } });
  };

  const handleQuickTag = (scenario) => {
    if (navigatingRef.current) return;
    navigatingRef.current = true;
    navigate('/rescue', { state: { scenario } });
  };

  const handleMic = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  return (
    <div className="screen">
      <div className="header">
        <div style={{ flex: 1 }}>
          <div className="title">言值</div>
          <div className="subtitle">Hi, {user?.username || '朋友'}</div>
        </div>
        <span style={{ fontSize: 28, cursor: 'pointer' }} onClick={() => navigate('/profile')}>👤</span>
      </div>

      <div className="scroll-area">
        {/* AI欢迎消息 */}
        <div className="msg ai">
          <div className="msg-avatar">🤖</div>
          <div className="msg-bubble">
            你好！我是你的表达训练助手。<br />
            今天想练点什么？<br /><br />
            🔥 <b>救急</b>：明天有面试/汇报/谈判？我帮你参谋。<br />
            📰 <b>热点</b>：就今日话题练一段即兴发言。
          </div>
        </div>

        {/* 快捷标签 */}
        <div className="quick-tags">
          <span className="quick-tag rescue" onClick={() => navigate('/rescue')}>🆘 救急模式</span>
          <span className="quick-tag hot" onClick={() => navigate('/challenge')}>🔥 热点挑战</span>
          <span className="quick-tag" onClick={() => handleQuickTag('明天有一个重要的项目汇报，我有点紧张')}>💼 项目汇报</span>
          <span className="quick-tag" onClick={() => handleQuickTag('想跟老板提加薪，不知道怎么开口')}>💰 提加薪</span>
          <span className="quick-tag" onClick={() => handleQuickTag('下周要主持部门团建，不知道说什么')}>🎤 活动主持</span>
        </div>
      </div>

      {/* 输入区 */}
      <div className="input-area">
        <textarea
          placeholder="描述你的场景，比如：明天要面试..."
          rows={1}
          value={isRecording ? transcript : input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        {isSupported && (
          <button className={`icon-btn mic ${isRecording ? 'recording' : ''}`} onClick={handleMic}>
            {isRecording ? '⏹' : '🎤'}
          </button>
        )}
        <button className="icon-btn send" onClick={handleSend} disabled={!input.trim() && !transcript.trim()}>➤</button>
      </div>

      <NavBar />
    </div>
  );
}
