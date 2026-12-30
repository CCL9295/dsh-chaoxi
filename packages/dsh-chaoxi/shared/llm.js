/**
 * dsh-chaoxi · 宿主 LLM 调用薄封装（仅人设精简、AI 补全草稿两类显式调用；每次由调用方记日志）。
 */

export function hostLLM(ctx) {
  const llm = ctx?.reflect?.get?.('llm', false) ?? ctx?.llm ?? null
  return llm && typeof llm.stream === 'function' ? llm : null
}

/** 调第一个可用 provider/model，把文本流拼成完整字符串。 */
export async function callLLM(ctx, { system, userText, maxTokens = 1200, temperature = 0.4 }) {
  const llm = hostLLM(ctx)
  if (!llm) throw new Error('宿主 LLM 服务不可用')
  let providerId = ''
  let modelId = ''
  const provs = typeof llm.listProviders === 'function' ? (llm.listProviders() || []) : []
  for (const p of provs) {
    const pid = typeof p === 'string' ? p : p?.id
    if (!pid) continue
    try {
      const models = typeof llm.listModels === 'function' ? await llm.listModels(pid) : []
      const m = Array.isArray(models) ? models.find((x) => x && x.id) : null
      if (m) { providerId = pid; modelId = m.id; break }
    } catch { /* 试下一个 */ }
  }
  if (!providerId) throw new Error('没有可用的模型')
  let out = ''
  const stream = llm.stream({
    provider: providerId,
    model: modelId,
    system,
    messages: [{ role: 'user', content: [{ type: 'text', text: String(userText || '') }] }],
    maxTokens,
    temperature,
  })
  for await (const chunk of stream) {
    if (chunk && chunk.type === 'text-delta' && typeof chunk.text === 'string') out += chunk.text
  }
  out = out.trim()
  if (!out) throw new Error('模型没有返回内容')
  return out
}

/** 从模型输出里抠出第一个 JSON 对象（容忍 ```json 围栏与前后废话）。 */
export function parseModelJSON(text) {
  const s = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim()
  const i = s.indexOf('{')
  const j = s.lastIndexOf('}')
  if (i < 0 || j <= i) throw new Error('模型没有返回 JSON')
  return JSON.parse(s.slice(i, j + 1))
}