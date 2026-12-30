/**
 * dsh-chaoxi · 内置生理引擎（纯函数、本地确定性、0 token）
 * 输入：上一轮 state.body + 用户这句话 + 当前时间 → 输出新的 state.body。
 * 数值范围 0~100：energy 精力（越高越好）、hunger 饥饿、sleepiness 困意、thirst 口渴。
 */

export const BODY_NEUTRAL = Object.freeze({ energy: 60, hunger: 20, sleepiness: 30, thirst: 20 })

/** 事件表：words 感知；delta 为 0~100 刻度上的增量（按 intensity=2 标定）。 */
export const BODY_EVENTS = Object.freeze({
  '饿了': { words: ['饿了', '好饿', '有点饿', '没吃饱', '想吃', '宵夜'], delta: { hunger: 16, energy: -2 } },
  '渴了': { words: ['渴了', '好渴', '想喝', '喝水', '奶茶', '咖啡', '喝茶'], delta: { thirst: 16 } },
  '困了': { words: ['困了', '好困', '想睡', '打哈欠', '没睡醒', '熬夜'], delta: { sleepiness: 14, energy: -3 } },
  '休息': { words: ['休息', '歇会', '歇一歇', '睡吧', '晚安', '下班', '放松', '眯一会'], delta: { energy: 10, sleepiness: -12 } },
  '进食': { words: ['吃了', '吃饱', '吃完', '吃好', '干饭', '好吃', '喝汤'], delta: { hunger: -22, energy: 6 } },
})

function toMs(now) {
  if (typeof now === 'number' && Number.isFinite(now)) return now
  if (now instanceof Date) return now.getTime()
  const t = Date.parse(now)
  return Number.isFinite(t) ? t : Date.now()
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }

function countOccurrences(hay, word) {
  if (!word) return 0
  let n = 0
  let from = 0
  for (;;) {
    const i = hay.indexOf(word, from)
    if (i < 0) break
    n += 1
    from = i + word.length
  }
  return n
}

export function perceiveBody(text) {
  const src = String(text ?? '')
  let best = null
  for (const [type, def] of Object.entries(BODY_EVENTS)) {
    let count = 0
    for (const w of def.words) count += countOccurrences(src, w)
    if (count > 0 && (!best || count > best.count)) best = { type, count }
  }
  if (!best) return null
  const intensity = Math.max(1, Math.min(5, 1 + Math.min(2, best.count)))
  return { type: best.type, intensity, count: best.count }
}

/**
 * 时间流逝（按分钟消耗/累积，夜间困意翻倍）+ 事件增量。
 * 第一次（没有 updatedAt）只按事件走，不凭空扣血。
 */
export function updateBody(prev, evt, now = Date.now()) {
  const nowMs = toMs(now)
  const p = prev && typeof prev === 'object' ? prev : {}
  const cur = {}
  for (const k of Object.keys(BODY_NEUTRAL)) cur[k] = Number.isFinite(p[k]) ? p[k] : BODY_NEUTRAL[k]

  const lastMs = p.updatedAt ? Date.parse(p.updatedAt) : NaN
  let minutes = 0
  if (Number.isFinite(lastMs) && nowMs > lastMs) minutes = Math.min(480, (nowMs - lastMs) / 60000)

  const hour = new Date(nowMs).getHours()
  const night = hour >= 23 || hour < 5
  const noon = hour >= 12 && hour < 14
  const sleepRate = night ? 0.10 : noon ? 0.065 : 0.04

  const v = {
    energy: cur.energy - minutes * 0.035,
    hunger: cur.hunger + minutes * 0.05,
    sleepiness: cur.sleepiness + minutes * sleepRate,
    thirst: cur.thirst + minutes * 0.06,
  }
  // 跨过整点进入夜间时给一点点额外困意（仅当确实过了时间）
  if (minutes > 0 && night) v.sleepiness += Math.min(6, minutes * 0.02)

  const def = evt && BODY_EVENTS[evt.type]
  if (def) {
    const scale = Math.max(1, Math.min(5, Number(evt.intensity) || 2)) / 2
    for (const k of Object.keys(def.delta)) v[k] = (v[k] ?? cur[k]) + def.delta[k] * scale
  }

  const out = {}
  for (const k of Object.keys(BODY_NEUTRAL)) out[k] = Math.round(clamp(v[k], 0, 100))
  const iso = new Date(nowMs).toISOString()
  out.updatedAt = iso
  out.lastEvent = evt && evt.type ? { type: evt.type, at: iso } : (p.lastEvent || null)
  return out
}

export function describeBody(body) {
  const s = { ...BODY_NEUTRAL, ...(body && typeof body === 'object' ? body : {}) }
  const tips = []
  if (s.sleepiness >= 70) tips.push('有点犯困')
  if (s.energy <= 30) tips.push('没力气')
  if (s.hunger >= 70) tips.push('肚子饿')
  if (s.thirst >= 70) tips.push('口渴')
  return tips.length ? tips.join('、') : '状态尚可'
}

export function formatBodyLine(body) {
  const s = { ...BODY_NEUTRAL, ...(body && typeof body === 'object' ? body : {}) }
  const n = (x) => Math.round(clamp(Number(x) || 0, 0, 100))
  return `【身体】精力 ${n(s.energy)}/100 · 饥饿 ${n(s.hunger)}/100 · 困意 ${n(s.sleepiness)}/100 · 口渴 ${n(s.thirst)}/100（${describeBody(s)}）`
}
