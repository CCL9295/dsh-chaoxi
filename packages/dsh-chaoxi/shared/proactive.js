/**
 * dsh-chaoxi · proactive 主动（纯函数，零模型）
 * 借鉴（净室重写）CC-emotion-plugin 的「主动额度由心情决定」：
 *   - 当日额度由效价决定：valence 换回 0–100 ≥65 → 5 条；35–65 → 3 条；<35 → 1 条；
 *   - 23:00–07:00 免打扰（封顶 0）；困意 >70 再减 1 条（不低于 0）；
 *   - 两次间隔 = 150 / (urge × cling) 分钟，最低 20 分钟；额度按自然日重置。
 * 三闸：资格（总开关默认关 / 免打扰 / 额度 / 间隔 / 精力）/ 必须说出 why / 加权骰子
 *   （命中线 = baseProb × (0.5 + urge) + 连续未中加成 每次 +5%、上限 +20%；逾期约定「必发」豁免骰子）。
 * 试运行默认开（只记录不发送）；真发送只走宿主 deliverProactive 钩子；每个 why 落日志。
 */

import { outbound } from './behavior.js'

const DAY = 86400000
const STREAK_BONUS = 0.05
const STREAK_CAP = 0.2
const MAX_STREAK = 4
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
function r3(v) { return Math.round(v * 1000) / 1000 }

export function ensureProactive(raw) {
  const p = raw && typeof raw === 'object' ? raw : {}
  const arr = (v, n) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(-n) : [])
  return {
    day: typeof p.day === 'string' ? p.day : '',
    count: Number.isFinite(Number(p.count)) ? Number(p.count) : 0,
    lastAt: Number.isFinite(Number(p.lastAt)) ? Number(p.lastAt) : 0,
    lastWhy: typeof p.lastWhy === 'string' ? p.lastWhy : '',
    missStreak: clamp(Number(p.missStreak) || 0, 0, MAX_STREAK),
    log: arr(p.log, 30),
    pending: arr(p.pending, 10),
    nextAllowedAt: Number.isFinite(Number(p.nextAllowedAt)) ? Number(p.nextAllowedAt) : 0,
  }
}

function dayKey(now) {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function inQuiet(hour, cfg) {
  const s = Number(cfg?.quietStart ?? 23), e = Number(cfg?.quietEnd ?? 7)
  if (s === e) return false
  return s > e ? (hour >= s || hour < e) : (hour >= s && hour < e)
}

/** 主动冲动 0–1：0.5×社交渴 + 0.3×亲近 + 0.2×黏度 − 中断代价（深夜直接压到 0，犯困 >70 压到 0）。 */
export function urgeOf(state, now = Date.now(), cfg = {}) {
  const affect = state?.affect || {}
  const physio = state?.physio || {}
  const b = outbound(affect, physio)
  const social = Number(affect.social ?? 0.4)
  const affection = Number(affect.affection ?? 0.3)
  const need = clamp(0.6 * (social - 0.2) + 0.4 * (1 - Number(affect.anxiety ?? 0.05)), 0, 1)
  let urge = clamp(0.5 * need + 0.3 * affection + 0.2 * b.cling - 0.15, 0, 1)
  const hour = new Date(now).getHours()
  if (inQuiet(hour, cfg)) return { urge: 0, cling: b.cling, verbosity: b.verbosity, quiet: true }
  const sleep = Number(physio?.needs?.sleepiness ?? 30)
  if (sleep > 70) urge = 0
  return { urge: r3(urge), cling: b.cling, verbosity: b.verbosity, quiet: false }
}

/**
 * 当日额度（借 CC-emotion-plugin 的「额度由心情决定」，净室重写）。
 * 效价换回 0–100：≥65 → 5；35–65 → 3；<35 → 1；困意 >70 再 −1（不低于 0）。
 * 兼容旧签名 quotaOf(number)：数值按黏度档 0.65/0.45 分档（仅供旧调用/测试）。
 */
export function quotaOf(affectOrCling, physio) {
  if (typeof affectOrCling === 'number') {
    if (affectOrCling >= 0.65) return 5
    if (affectOrCling >= 0.45) return 3
    return 1
  }
  const a = affectOrCling && typeof affectOrCling === 'object' ? affectOrCling : {}
  const base = (() => {
    if (a.baseline && Number.isFinite(Number(a.baseline.valence))) return Number(a.baseline.valence)
    return Number.isFinite(Number(a.valence)) ? Number(a.valence) : 0
  })()
  const v100 = clamp((base + 1) * 50, 0, 100)
  let q = v100 >= 65 ? 5 : v100 >= 35 ? 3 : 1
  if (Number(physio?.needs?.sleepiness ?? 30) > 70) q = Math.max(0, q - 1)
  return q
}

/** 时段因子（安静时段已在 urge 里归零）：清晨 0.85 / 白天 1.0 / 傍晚到夜里 1.15。 */
export function timeFactorOf(now = Date.now()) {
  const h = new Date(now).getHours()
  if (h >= 7 && h < 9) return 0.85
  if (h >= 9 && h < 18) return 1
  if (h >= 18 && h < 23) return 1.15
  return 1
}

/** 为什么想说：逾期约定（必发）优先 → 快到期的约定 → 没说完的话题 → 惦记的事 → 单纯想。 */
export function whyOf(state, now = Date.now()) {
  const promises = Array.isArray(state?.promises) ? state.promises : []
  const openP = promises.filter((p) => p && p.status === 'open' && p.dueAt)
  const overdue = openP.find((p) => Number(p.dueAt) <= now)
  if (overdue) return { code: 'due', due: true, why: '约好的时间到了，还没兑现' }
  if (openP.length) return { code: 'due', due: false, why: '快到约定的时间了' }
  const topics = Array.isArray(state?.topics) ? state.topics : []
  const openT = topics.filter((t) => t && t.status === 'open')
  if (openT.length) return { code: 'topic', why: `惦记未完的话题：${String(openT[openT.length - 1].text || '').slice(0, 20)}` }
  const threads = Array.isArray(state?.ledger?.threads) ? state.ledger.threads : []
  const openTh = threads.filter((t) => t && t.status === 'open')
  if (openTh.length) return { code: 'thread', why: `惦记对方${openTh[openTh.length - 1].word}的事` }
  if (Number(state?.affect?.affection ?? 0) >= 0.5) return { code: 'miss', why: '有点想对方了' }
  return { code: 'idle', why: '闲着，想搭句话' }
}

/**
 * 五道闸判定（不产生副作用；骰子在 opts.rng 里，可注入做测试）。
 * @returns {{eligible:boolean, why:string, code:string, urge:number, intervalMin:number, quota:number, usedToday:number, message:string, prob:number, dice:number|null, forced:boolean}}
 */
export function qualifyProactive(state, cfg = {}, now = Date.now(), opts = {}) {
  const p = ensureProactive(state?.proactive)
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random
  const q = { eligible: false, why: '', code: '', urge: 0, intervalMin: 20, quota: 1, usedToday: 0, message: '', prob: 0, dice: null, forced: false }
  if (!cfg?.proactive?.enabled) return { ...q, why: '总开关关（默认）', code: 'off' }
  if (opts.task) return { ...q, why: '任务态屏蔽', code: 'task' }
  const u = urgeOf(state, now, cfg.proactive)
  q.urge = u.urge
  if (u.quiet) return { ...q, why: '免打扰时段', code: 'quiet' }
  if (u.urge <= 0) return { ...q, why: '没劲（困/累）', code: 'tired' }
  q.intervalMin = Math.max(20, Math.round(150 / Math.max(0.05, u.urge * u.cling)))
  q.quota = quotaOf(state?.affect || {}, state?.physio || {})
  if (q.quota <= 0) return { ...q, why: '困到不想开口（额度 0）', code: 'tired' }
  const today = dayKey(now)
  q.usedToday = p.day === today ? p.count : 0
  if (q.usedToday >= q.quota) return { ...q, why: '今日额度用完', code: 'quota' }
  const lastUser = Number(state?.lastUserAt ? Date.parse(state.lastUserAt) : NaN)
  const idleMin = Number.isFinite(lastUser) ? (now - lastUser) / 60000 : Infinity
  if (idleMin < Number(cfg.proactive.idleMin ?? 120)) return { ...q, why: '对方刚说过话', code: 'recent' }
  const sinceLast = p.lastAt ? (now - p.lastAt) / 60000 : Infinity
  if (p.nextAllowedAt && now < p.nextAllowedAt) {
    const mins = Math.ceil((p.nextAllowedAt - now) / 60000)
    return { ...q, why: `间隔没到（还需 ${mins} 分钟）`, code: 'interval' }
  }
  if (sinceLast < q.intervalMin) return { ...q, why: `间隔没到（要 ${q.intervalMin} 分钟）`, code: 'interval' }
  const w = whyOf(state, now)
  // 加权骰子：基础线 × (0.5 + urge) × 时段因子 + 连续未中加成（+5%/次，上限 +20%）
  q.timeFactor = timeFactorOf(now)
  q.prob = r3(clamp(Number(cfg.proactive.baseProb ?? 0.2) * (0.5 + u.urge) * q.timeFactor + Math.min(STREAK_CAP, STREAK_BONUS * p.missStreak), 0, 1))
  q.forced = w.code === 'due' && w.due === true
  if (!q.forced) {
    const roll = rng()
    q.dice = r3(roll)
    if (roll > q.prob) return { ...q, why: '骰子没过', code: 'dice' }
  }
  const message = w.code === 'topic' ? '上次说的事，后来怎么样了？' : w.code === 'due' ? '到点啦，别忘了我们约好的事。' : w.code === 'miss' ? '在忙吗？突然有点想你。' : '在干嘛呀？'
  return { ...q, eligible: true, why: w.why, code: w.code, message }
}

/** 写进会话时包的正文：说清「这是你自己冒出来的念头，不是对方的话」+ 当前时间 + why + 一句正文。 */
export function proactiveContent(verdict, now = Date.now()) {
  const t = new Date(now)
  const hh = String(t.getHours()).padStart(2, '0'), mm = String(t.getMinutes()).padStart(2, '0')
  const lines = [
    '<living-proactive>',
    '这是你自己心里冒出来的念头，不是对方的话。',
    `现在 ${hh}:${mm}`,
    `想开口的理由：${verdict?.why || '想搭句话'}`,
    verdict?.message || '在干嘛呀？',
    '</living-proactive>',
  ]
  return lines.join('\n')
}

/** 记一笔（试运行只落日志不发送；真发送由宿主的 deliver 钩子做）。命中→连续未中清零。 */
export function recordProactive(raw, now, verdict, opts = {}) {
  const p = ensureProactive(raw)
  const today = dayKey(now)
  if (p.day !== today) { p.day = today; p.count = 0 }
  p.count += 1
  p.lastAt = now
  p.lastWhy = verdict.why || ''
  p.missStreak = 0
  p.nextAllowedAt = now + (verdict.intervalMin || 20) * 60000
  const entry = { at: new Date(now).toISOString(), why: verdict.why || '', code: verdict.code || '', message: verdict.message || '', trial: opts.trial !== false, delivered: opts.delivered === true, forced: verdict.forced === true, prob: verdict.prob ?? null }
  p.log = [...p.log, entry].slice(-30)
  if (!entry.trial && !entry.delivered) p.pending = [...p.pending, { at: entry.at, why: entry.why, message: entry.message, content: verdict.content || proactiveContent(verdict, now) }].slice(-10)
  return p
}

/** 骰子没过：连续未中 +1（上限 4 → 最多 +20%）。 */
export function recordProactiveMiss(raw, now = Date.now(), verdict = {}) {
  const p = ensureProactive(raw)
  p.missStreak = clamp(p.missStreak + 1, 0, MAX_STREAK)
  p.log = [...p.log, { at: new Date(now).toISOString(), why: verdict.why || '骰子没过', code: 'dice', message: '', trial: true, delivered: false, prob: verdict.prob ?? null }].slice(-30)
  return p
}