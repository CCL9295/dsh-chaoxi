/**
 * dsh-chaoxi · 情绪 episode（纯函数）
 * core 三维 + 7 个维度 → 一个复合情绪词 + 强度 + 8 个 blend 判定 + 时间衰减 + 自动调节。
 * 所有数值都留在 0–1（valence −1–1）。
 */

export const DIMS = Object.freeze(['social', 'affection', 'passion', 'playfulness', 'shyness', 'anxiety', 'pride', 'fatigue'])

export const EPISODE_TAU_MIN = Object.freeze({
  valence: 60, arousal: 30, control: 60, anxiety: 90, shyness: 22, pride: 90,
  affection: 240, passion: 120, playfulness: 45, social: 360, fatigue: 240, tender: 180,
})

export const BASELINE_DEFAULT = Object.freeze({
  valence: 0, arousal: 0.15, control: 0.5, fatigue: 0.1, social: 0.4,
  affection: 0.3, passion: 0.05, playfulness: 0.1, shyness: 0.05, anxiety: 0.05, pride: 0.1, tender: 0.05,
})

function n(v, fb = 0) { return Number.isFinite(Number(v)) ? Number(v) : fb }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }

export function episodeIntensity(affect) {
  const v = Math.abs(n(affect?.valence))
  const a = n(affect?.arousal)
  const top = Math.max(n(affect?.anxiety), n(affect?.shyness), n(affect?.pride), n(affect?.passion), n(affect?.playfulness))
  return Math.round(clamp(Math.max(v, a, top) * 100, 0, 100)) / 100
}

/** 8 个复合情绪 blend：按条件打分，≥0.35 的返回，强的在前。 */
export function blendsOf(affect) {
  const v = n(affect?.valence), a = n(affect?.arousal), c = n(affect?.control)
  const aff = n(affect?.affection), s = n(affect?.social), sh = n(affect?.shyness)
  const an = n(affect?.anxiety), pr = n(affect?.pride), pa = n(affect?.passion), fa = n(affect?.fatigue)
  const te = n(affect?.tender)
  const out = []
  const push = (name, cond, score) => { if (cond) { const sc = clamp(score, 0, 1); if (sc >= 0.35) out.push([name, Math.round(sc * 100) / 100]) } }
  push('委屈', v < -0.05 && c < 0.5 && sh > 0.25, (-v) * 0.9 + (0.5 - c) * 0.6 + (sh - 0.25) * 0.8)
  push('吃醋', an > 0.3 && aff > 0.35 && c < 0.6, an * 0.7 + (aff - 0.35) * 0.6 - c * 0.4 + 0.3)
  push('羞恼', sh > 0.3 && v < 0.05 && a > 0.35, sh * 0.8 + (-v) * 0.6 + (a - 0.35) * 0.3 + 0.25)
  push('黏人', aff > 0.45 && s > 0.45 && an < 0.45, (aff - 0.45) * 0.7 + (s - 0.45) * 0.7 - an * 0.4 + 0.45)
  push('得意', pr > 0.35 && v > 0.1, pr * 0.8 + v * 0.5 + (a - 0.3) * 0.2 + 0.1)
  push('动情', pa > 0.3 && aff > 0.35 && a > 0.4 && c < 0.6, pa * 0.8 + (aff - 0.35) * 0.5 + (a - 0.4) * 0.3 - c * 0.3 + 0.3)
  push('心疼', te > 0.4 && aff > 0.4 && v < 0, te * 0.8 + (aff - 0.4) * 0.5 + (-v) * 0.4 + 0.2)
  push('倦怠', fa > 0.55 && v < 0 && a < 0.35, fa * 0.8 + (-v) * 0.4 - a * 0.2 + 0.25)
  return out.sort((x, y) => y[1] - x[1]).map((x) => x[0])
}

/** 主情绪词：先看 blend（最强），再退回单维度标签；平静时返回「平静」。 */
export function labelOf(affect) {
  const b = blendsOf(affect)
  if (b.length) return b[0]
  const v = n(affect?.valence), a = n(affect?.arousal), c = n(affect?.control)
  const an = n(affect?.anxiety), sh = n(affect?.shyness), pr = n(affect?.pride)
  const pa = n(affect?.passion), fa = n(affect?.fatigue), aff = n(affect?.affection)
  if (an >= 0.5) return a > 0.5 ? '紧张' : '焦虑'
  if (sh >= 0.5) return '羞怯'
  if (pr >= 0.5) return '得意'
  if (pa >= 0.5) return '动情'
  if (fa >= 0.6) return '疲惫'
  if (v <= -0.35) return a >= 0.5 ? '烦躁' : '难过'
  if (v <= -0.15) return a >= 0.5 ? '烦躁' : '失落'
  if (v >= 0.45) return a >= 0.5 ? '兴奋' : '开心'
  if (v >= 0.15) return a >= 0.5 ? '期待' : (aff >= 0.5 ? '温柔' : '开心')
  if (aff >= 0.55) return '温柔'
  return '平静'
}

/** 用当前 affect 重算 episode（同词保留 since）。 */
export function deriveEpisode(affect, now = Date.now()) {
  const prev = affect?.episode && typeof affect.episode === 'object' ? affect.episode : null
  const label = labelOf(affect)
  const intensity = episodeIntensity(affect)
  const same = prev && prev.label === label
  return {
    label,
    intensity,
    since: same ? prev.since || now : now,
    blend: blendsOf(affect),
  }
}

/**
 * 衰减：每个量 x += (target − x)·(1 − e^(−dt/τ))，dt 以分钟计。
 * target = baseline + 激素偏置 bias（0–1 刻度；valence 的 bias 是 0–1 刻度上的偏移，×2 换算到 −1–1）。
 */
export function decayAffect(affect, now = Date.now(), bias = null) {
  const a = affect && typeof affect === 'object' ? { ...affect } : {}
  const base = { ...BASELINE_DEFAULT, ...(a.baseline && typeof a.baseline === 'object' ? a.baseline : {}) }
  const last = a.updatedAt ? Date.parse(a.updatedAt) : NaN
  const dt = Number.isFinite(last) ? Math.max(0, Math.min(240, (now - last) / 60000)) : 0
  const keys = ['valence', 'arousal', 'control', 'tender', ...DIMS]
  const bz = bias && typeof bias === 'object' ? bias : {}
  for (const k of keys) {
    const cur = Number.isFinite(Number(a[k])) ? Number(a[k]) : base[k] ?? 0
    let b = Number.isFinite(Number(base[k])) ? Number(base[k]) : 0
    const off = Number.isFinite(Number(bz[k])) ? Number(bz[k]) : 0
    b += off * (k === 'valence' ? 2 : 1)
    const tau = EPISODE_TAU_MIN[k] || 60
    a[k] = Math.round(clamp(b + (cur - b) * Math.exp(-dt / tau), -1, 1) * 1000) / 1000
  }
  a.baseline = base
  const ep = deriveEpisode(a, now)
  a.episode = ep
  a.updatedAt = new Date(now).toISOString()
  a.regulation = updateRegulation(a, now)
  return a
}

/**
 * 自动调节（同一次调用里挂账；返回 regulation 对象）。
 *  arousal > .85 持续 15m → arousal −.2 + 「正在平复」15 分钟
 *  anxiety > .8 持续 30m → anxiety −.15
 *  valence < −.6 持续 2h → baseline.valence −.05
 */
export function updateRegulation(affect, now = Date.now()) {
  const reg = { active: false, reason: '', until: 0, ...(affect?.regulation && typeof affect.regulation === 'object' ? affect.regulation : {}) }
  const timers = { ar: 0, anx: 0, low: 0, ...(affect?.regTimers && typeof affect.regTimers === 'object' ? affect.regTimers : {}) }
  const val = Number(affect?.valence) || 0
  const ar = Number(affect?.arousal) || 0
  const anx = Number(affect?.anxiety) || 0
  const nowMs = typeof now === 'number' ? now : Date.parse(now)
  const min15 = 15 * 60000, min30 = 30 * 60000, h2 = 120 * 60000

  if (ar > 0.85) { timers.ar ||= nowMs; if (nowMs - timers.ar >= min15) {
    affect.arousal = Math.round(Math.max(0, ar - 0.2) * 1000) / 1000
    reg.active = true; reg.reason = '情绪过载后正在平复'; reg.until = nowMs + 15 * 60000
    timers.ar = 0
  } } else timers.ar = 0

  if (anx > 0.8) { timers.anx ||= nowMs; if (nowMs - timers.anx >= min30) {
    affect.anxiety = Math.round(Math.max(0, anx - 0.15) * 1000) / 1000
    timers.anx = 0
  } } else timers.anx = 0

  if (val < -0.6) { timers.low ||= nowMs; if (nowMs - timers.low >= h2) {
    const b = { ...BASELINE_DEFAULT, ...(affect?.baseline || {}) }
    b.valence = Math.round(Math.max(-0.5, (Number(b.valence) || 0) - 0.05) * 1000) / 1000
    affect.baseline = b
    timers.low = 0
  } } else timers.low = 0

  if (reg.active && nowMs > reg.until) { reg.active = false; reg.reason = '' }
  affect.regTimers = timers
  affect.regulation = reg
  return reg
}

/** 立即触发一次平复（用户安慰/被哄时）：降唤醒、挂 15 分钟「正在平复」。 */
export function triggerRegulation(affect, now = Date.now(), reason = '被安慰后正在平复') {
  const nowMs = typeof now === 'number' ? now : Date.parse(now)
  const ar = Number(affect?.arousal) || 0
  affect.arousal = Math.round(Math.max(0, ar - 0.2) * 1000) / 1000
  const reg = { active: true, reason, until: nowMs + 15 * 60000, ...(affect?.regulation && typeof affect.regulation === 'object' ? affect.regulation : {}) }
  reg.active = true; reg.reason = reason; reg.until = nowMs + 15 * 60000
  affect.regulation = reg
  return reg
}

/** 行为底噪：a little more relaxed / open when in a good mood. */
export function behaviorFactor(affect) {
  const v = n(affect?.valence), aff = n(affect?.affection), fa = n(affect?.fatigue), an = n(affect?.anxiety)
  return Math.round(clamp(0.5 + 0.5 * v + 0.2 * (aff - 0.3) - 0.25 * Math.max(0, fa - 0.5) - 0.2 * Math.max(0, an - 0.5), 0, 1) * 1000) / 1000
}
