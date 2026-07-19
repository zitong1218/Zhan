// DeepSeek API 调用封装 (兼容 OpenAI SDK)
const OpenAI = require('openai');

// DeepSeek API Key - 用户需要设置自己的Key
// 获取地址: https://platform.deepseek.com/api_keys
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || '';

const client = new OpenAI({
  apiKey: DEEPSEEK_API_KEY,
  baseURL: 'https://api.deepseek.com',
});

/**
 * 调用 DeepSeek 聊天接口
 * @param {Array} messages - 消息列表 [{role: 'system'|'user', content: '...'}]
 * @param {Object} options - 可选参数
 * @returns {string} AI返回的文本内容
 */
async function chat(messages, options = {}) {
  const completion = await client.chat.completions.create({
    model: options.model || 'deepseek-chat',
    messages: messages,
    temperature: options.temperature ?? 0.7,
    max_tokens: options.max_tokens || 2000,
    timeout: options.timeout || 20000,
  });

  return completion.choices[0].message.content;
}

module.exports = { chat };
