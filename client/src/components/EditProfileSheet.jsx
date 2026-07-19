// 编辑资料底部 Sheet：头像上传 + 昵称 + 简介
import { useState, useRef } from 'react';
import { api } from '../utils/api';

export default function EditProfileSheet({ profile, onClose, onUpdated, toast }) {
  const [nickname, setNickname] = useState(profile?.nickname || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 客户端校验
    if (file.size > 2 * 1024 * 1024) {
      toast('头像不能超过 2MB');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast('仅支持 jpg/png/gif/webp 格式');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const result = await api.user.uploadAvatar(formData);
      setAvatarUrl(result.avatar_url);
      onUpdated({ avatar_url: result.avatar_url });
      toast('头像已上传 ✨');
    } catch (err) {
      toast(err.message || '上传失败');
    }
    setUploading(false);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const result = await api.user.updateProfile({
        nickname: nickname.trim(),
        bio: bio.trim(),
      });
      if (result.user) {
        onUpdated({
          nickname: result.user.nickname,
          bio: result.user.bio,
        });
      }
      toast('资料已保存 ✨');
      onClose();
    } catch (err) {
      toast(err.message || '保存失败');
    }
    setSaving(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-sheet" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <div className="modal-handle" />
        <div className="modal-header" style={{ fontSize: 16, fontWeight: 600 }}>
          编辑资料
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* 头像 */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div
              onClick={handleAvatarClick}
              style={{
                width: 72, height: 72, borderRadius: '50%',
                background: avatarUrl ? 'transparent' : '#1a2744',
                overflow: 'hidden', cursor: 'pointer',
                position: 'relative', border: '3px solid #e8ecf1',
              }}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="头像"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <div style={{
                  width: '100%', height: '100%', display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                  color: '#fff', fontSize: 34,
                }}>👤</div>
              )}
              {uploading && (
                <div style={{
                  position: 'absolute', inset: 0,
                  background: 'rgba(0,0,0,0.5)', display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                  color: '#fff', fontSize: 12,
                }}>上传中...</div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            <span style={{ fontSize: 12, color: '#b2bec3', cursor: 'pointer' }} onClick={handleAvatarClick}>
              点击更换头像
            </span>
          </div>

          {/* 昵称 */}
          <div className="form-group">
            <label>昵称</label>
            <input
              type="text"
              placeholder="给自己起个昵称（最多30字）"
              value={nickname}
              onChange={e => setNickname(e.target.value)}
              maxLength={30}
            />
          </div>

          {/* 简介 */}
          <div className="form-group">
            <label>个人简介</label>
            <textarea
              placeholder="写一句话介绍自己...（最多200字）"
              value={bio}
              onChange={e => setBio(e.target.value)}
              rows={3}
              maxLength={200}
              style={{
                width: '100%', padding: '12px 16px',
                border: '1.5px solid #e8ecf1',
                borderRadius: 12, fontSize: 14,
                fontFamily: 'inherit', resize: 'none',
                outline: 'none', lineHeight: 1.5,
                boxSizing: 'border-box',
              }}
            />
            <div style={{ textAlign: 'right', fontSize: 11, color: '#b2bec3', marginTop: 4 }}>
              {bio.length}/200
            </div>
          </div>

          {/* 按钮 */}
          <div className="btn-row">
            <button className="btn btn-outline" onClick={onClose} style={{ flex: 1 }}>
              取消
            </button>
            <button
              className="btn btn-primary"
              onClick={handleSave}
              disabled={saving}
              style={{ flex: 1 }}
            >
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
