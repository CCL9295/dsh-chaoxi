/**
 * dsh-chaoxi · self 自我 / 自传 / 连续性（纯函数，零模型）
 * 三档：
 *   daily      关闭（不读不写）
 *   roleplay   「没有自己的世界（只读自我）」：读快照给面板看，不注入、不回写
 *   girlfriend 强档：读写自传、回写成长（traits / virtue / review），注入自我快照
 * 连续性：state.continuity { lastTopic, lastWith, lastAt, openLoops[] }，跨轮/跨会话【延续】≤20 字。
 */

import { traitCandidates } from './traits.js'

export const SELF_MODE = Object.freeze({ off: 'off', readonly: 'readonly', strong: 'strong' })

export function selfModeFor(mode) {
  if (mode === 'girlfriend') return SELF_MODE.strong
  if (mode === 'roleplay') return SELF_MODE.readonly
  return SELF_MODE.off
}

function clip(s, n) { const a = [...String(s ?? '')]; return a.length <= n ? a.join('') : a.slice(0, Math.max(0, n - 1)).join('') + '…' }
function iso(now) { return new Date(typeof now === 'number' ? now : Date.now()).toISOString() }
function toMs(now) { return typeof now === 'number' ? now : Date.now() }

export function ensureSelf(raw, now = Date.now()) {
  const s = raw && typeof raw === 'object' ? raw : {}
  return {
    autobiography: typeof s.autobiography === 'string' ? s.autobiography : '',
    history: Array.isArray(s.history) ? s.history.filter((x) => x && typeof x === 'object').slice(-50) : [],
    bornAt: Number.isFinite(Number(s.bornAt)) ? Number(s.bornAt) : toMs(now),
    lessons: Array.isArray(s.lessons) ? s.lessons.slice(-50) : [],
  }
}

/** 追加一条自传（只进 history 摘录；拼成 autobiography 文本）。 */
export function appendAutobiography(self, text, now = Date.now(), opts = {}) {
  const s = ensureSelf(self, now)
  const body = String(text || '').trim()
  if (!body) return s
  s.history = [...s.history, { at: iso(now), text: clip(body, 120), kind: opts.kind || 'event' }].slice(-50)
  s.autobiography = clip(s.history.map((h) => h.text).slice(-20).join(' '), 1200)
  return s
}

/** 自我快照（面板可读；女友模式才注入）。≤120 字。 */
export function selfSnapshot(state) {
  const s = ensureSelf(state?.self)
  const bits = []
  if (s.autobiography) bits.push(clip(s.autobiography, 40))
  const traits = traitCandidates(state?.traits).slice(0, 2).map((t) => `${t.label}:${clip(t.quote, 10)}`)
  if (traits.length) bits.push(`她记得对方的${traits.join('、')}`)
  const axes = state?.virtue?.axes
  if (axes) {
    const top = Object.entries(axes).sort((a, b) => b[1] - a[1])[0]
    if (top) bits.push(`最看重${VIRTUE_ZH[top[0]] || top[0]}`)
  }
  const g = state?.growth?.reviews
  if (Array.isArray(g) && g.length) bits.push(`成长复盘 ${g.length} 次`)
  return clip(bits.join('；'), 120)
}

const VIRTUE_ZH = Object.freeze({ honesty: '诚实', care: '体贴', boundary: '分寸', restraint: '克制', curiosity: '好奇', loyalty: '忠诚' })

/**
 * 自我注入行：女友模式返回【自我】…（≤100 字），其余模式返回 ''（roleplay 只读不注入）。
 */
export function formatSelfLine(state, mode) {
  if (selfModeFor(mode) !== SELF_MODE.strong) return ''
  const snap = selfSnapshot(state)
  return snap ? `【自我】${snap}`.slice(0, 100) : ''
}

/* ── continuity ──────────────────────────────────────────────────────────── */

export function ensureContinuity(raw) {
  const c = raw && typeof raw === 'object' ? raw : {}
  return {
    lastTopic: typeof c.lastTopic === 'string' ? c.lastTopic : '',
    lastWith: typeof c.lastWith === 'string' ? c.lastWith : '',
    lastAt: Number.isFinite(Number(c.lastAt)) ? Number(c.lastAt) : 0,
    openLoops: Array.isArray(c.openLoops) ? c.openLoops.slice(-10) : [],
  }
}

/** 记下这一轮的话题（前 12 字）；有未完成的话题时顺带记 openLoops。 */
export function touchContinuity(raw, { userText, topics, withName = '', now = Date.now() }) {
  const c = ensureContinuity(raw)
  const text = String(userText || '').replace(/\s+/g, ' ').trim()
  if (text) { c.lastTopic = clip(text, 12); c.lastAt = toMs(now) }
  if (withName) c.lastWith = String(withName).slice(0, 16)
  if (Array.isArray(topics)) {
    const open = topics.filter((t) => t && t.status === 'open').map((t) => clip(t.text, 20))
    if (open.length) c.openLoops = open.slice(-5)
  }
  return c
}

/** 跨会话/隔了一段时间的【延续】：≤20 字。 */
export function formatContinuityLine(raw, now = Date.now(), cap = 20) {
  const c = ensureContinuity(raw)
  if (!c.lastTopic) return ''
  const gap = toMs(now) - c.lastAt
  if (c.lastAt && gap < 30 * 60000) return ''
  const line = `【延续】上次说到：${c.lastTopic}`
  return [...line].slice(0, cap).join('')
}