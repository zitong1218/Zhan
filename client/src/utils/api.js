// API请求封装
const BASE = import.meta.env.VITE_API_URL || '/api';

/**
 * @param {string} method - HTTP method
 * @param {string} path - API path
 * @param {object} [body] - Request body
 * @param {boolean} [needAuth=true] - Whether to include auth token
 * @param {number} [timeoutMs=0] - Timeout in ms (0 = no timeout)
 */
async function request(method, path, body, needAuth = true, timeoutMs = 0) {
  const headers = { 'Content-Type': 'application/json' };
  if (needAuth) {
    const token = localStorage.getItem('token');
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  // AbortController 超时
  const controller = timeoutMs > 0 ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  try {
    const res = await fetch(BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller?.signal,
    });

    // 清除超时定时器
    if (timer) clearTimeout(timer);

    if (res.status === 401) {
      localStorage.removeItem('token');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
      throw new Error('登录已过期');
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: '请求失败' }));
      throw new Error(err.error || '请求失败');
    }

    return res.json();
  } catch (err) {
    if (timer) clearTimeout(timer);
    if (err.name === 'AbortError') {
      throw new Error('请求超时，请检查网络后重试');
    }
    throw err;
  }
}

export const api = {
  auth: {
    register: (data) => request('POST', '/auth/register', data, false),
    login: (data) => request('POST', '/auth/login', data, false),
  },
  training: {
    getAdvice: (scenario) => request('POST', '/training/advice', { scenario }),
    submitPractice: (data) => request('POST', '/training/practice', data),
    getHistory: (limit = 20, offset = 0) => request('GET', `/training/history?limit=${limit}&offset=${offset}`),
    getDetail: (id) => request('GET', `/training/${id}`),
    deleteSession: (id) => request('DELETE', `/training/${id}`),
    // v2.0 新增
    analyze: (data) => request('POST', '/training/analyze', data, true, 20000), // 20s 超时
    getScenarios: () => request('GET', '/training/scenarios'),
  },
  favorites: {
    add: (data) => request('POST', '/favorites', data),
    list: () => request('GET', '/favorites'),
    remove: (id) => request('DELETE', `/favorites/${id}`),
  },
  user: {
    getStats: () => request('GET', '/user/stats'),
    getProfile: () => request('GET', '/user/profile'),
    updateProfile: (data) => request('PUT', '/user/profile', data),
    uploadAvatar: async (formData) => {
      const token = localStorage.getItem('token');
      const headers = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      // 不设 Content-Type，让浏览器自动设置 multipart boundary
      const res = await fetch(BASE + '/user/avatar', {
        method: 'POST',
        headers,
        body: formData,
      });
      if (res.status === 401) {
        localStorage.removeItem('token');
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        throw new Error('登录已过期');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: '上传失败' }));
        throw new Error(err.error || '上传失败');
      }
      return res.json();
    },
  },
  // v3.0 热点挑战
  challenge: {
    getTopics: (date) => request('GET', `/challenge/topics${date ? `?date=${date}` : ''}`),
    getTopicDetail: (id) => request('GET', `/challenge/topics/${id}`),
    getResponses: (topicId, sort = 'hot', page = 1) => request('GET', `/challenge/topics/${topicId}/responses?sort=${sort}&page=${page}`),
    respond: (topicId, content) => request('POST', `/challenge/topics/${topicId}/respond`, { content }),
    deleteResponse: (id) => request('DELETE', `/challenge/responses/${id}`),
    vote: (responseId, vote_type) => request('POST', `/challenge/responses/${responseId}/vote`, { vote_type }),
    getMyVote: (responseId) => request('GET', `/challenge/responses/${responseId}/vote`),
    getComments: (responseId, page = 1) => request('GET', `/challenge/responses/${responseId}/comments?page=${page}&limit=20`),
    addComment: (responseId, content) => request('POST', `/challenge/responses/${responseId}/comments`, { content }),
    getLeaderboard: (date) => request('GET', `/challenge/leaderboard${date ? `?date=${date}` : ''}`),
    generateTopics: () => request('POST', '/challenge/generate-topics'),
  },
};
