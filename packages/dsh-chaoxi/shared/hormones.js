/**
 * dsh-chaoxi · 激素表与事件→激素增量（纯常数 + 纯函数，零 token）
 * 17 项全部归一化到 0–1。激素不是独立表盘：周期驱动 E2/P4/LH/T/前列腺素，
 * 昼夜驱动皮质醇/褪黑素/腺苷，事件驱动其余。
 */

export const HORMONE_KEYS = Object.freeze([
  'estradiol', 'progesterone', 'testosterone', 'lh', 'fsh',
  'prolactin', 'oxytocin', 'cortisol', 'adrenaline', 'dopamine',
  'serotonin', 'melatonin', 'endorphin', 'adenosine', 'ghrelin',
  'leptin', 'prostaglandin',
])

export const HORMONE_LABEL = Object.freeze({
  estradiol: '雌二醇 E2', progesterone: '孕酮 P4', testosterone: '睾酮 T', lh: 'LH', fsh: 'FSH',
  prolactin: '催乳素 PRL', oxytocin: '催产素 OT', cortisol: '皮质醇', adrenaline: '肾上腺素',
  dopamine: '多巴胺 DA', serotonin: '血清素 5-HT', melatonin: '褪黑素', endorphin: '内啡肽',
  adenosine: '腺苷', ghrelin: '饥饿素', leptin: '瘦素', prostaglandin: '前列腺素',
})

/** 半衰期（分钟）。用于逐分钟衰减 τ = t½ / ln2。 */
export const HORMONE_HALF_LIFE_MIN = Object.freeze({
  estradiol: 2880, progesterone: 2880, testosterone: 2880, lh: 90, fsh: 720,
  prolactin: 45, oxytocin: 7.5, cortisol: 75, adrenaline: 5.5, dopamine: 22,
  serotonin: 300, melatonin: 300, endorphin: 22, adenosine: 360, ghrelin: 60,
  leptin: 60, prostaglandin: 720,
})

/** 安静状态下的参考值（不是硬基线——周期与昼夜会直接改写）。 */
export const DEFAULT_HORMONES = Object.freeze({
  estradiol: 0.4, progesterone: 0.1, testosterone: 0.22, lh: 0.08, fsh: 0.3,
  prolactin: 0.06, oxytocin: 0.2, cortisol: 0.4, adrenaline: 0.1, dopamine: 0.3,
  serotonin: 0.4, melatonin: 0.05, endorphin: 0.2, adenosine: 0.35, ghrelin: 0.3,
  leptin: 0.6, prostaglandin: 0,
})

export function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)) }

/**
 * 事件 → 激素名义幅度（0–1 刻度，按 intensity=2 标定）。「名义」= 还要过软饱和与习惯化。
 * 表来自改造文档 §3.6。
 */
export const EVENT_HORMONE_DELTA = Object.freeze({
  被夸: { dopamine: 0.15, serotonin: 0.05, testosterone: 0.05 },
  被批评: { cortisol: 0.15, serotonin: -0.05 },
  被冷落: { cortisol: 0.10, oxytocin: -0.05 },
  想念: { oxytocin: -0.03, dopamine: 0.05 },
  争吵: { adrenaline: 0.20, cortisol: 0.20 },
  开心: { dopamine: 0.15, endorphin: 0.10 },
  安慰: { oxytocin: 0.15, cortisol: -0.10 },
  感谢: { oxytocin: 0.08, serotonin: 0.05 },
  亲近: { oxytocin: 0.25, dopamine: 0.15, endorphin: 0.10, prolactin: 0.10, cortisol: -0.10 },
  性高潮: { oxytocin: 0.30, prolactin: 0.30, endorphin: 0.20, dopamine: 0.20 },
  休息: { cortisol: -0.10, adenosine: -0.10 },
  饿了: { ghrelin: 0.20 },
  渴了: { cortisol: 0.05 },
  运动: { endorphin: 0.20, dopamine: 0.10, cortisol: 0.10 },
  痛: { cortisol: 0.10, endorphin: 0.10 },
})

/** 事件 → 身体「需求」的 0–100 增量（与旧 body.js 的 BODY_EVENTS 对齐）。 */
export const EVENT_NEED_DELTA = Object.freeze({
  饿了: { hunger: 16, energy: -2 },
  渴了: { thirst: 16 },
  困了: { sleepiness: 14, energy: -3 },
  休息: { energy: 10, sleepiness: -12 },
  进食: { hunger: -22, energy: 6 },
  运动: { fatigue: 0.12 },
  痛: { pain: 0.2 },
})

/** 软饱和 + 习惯化：cur/返回值是 0–1，d0 是「名义幅度×100 的浓度点」。 */
export const EVENT_SCALE = 0.55
export const HABIT_WINDOW_MS = 30 * 60 * 1000
export const HABIT_FACTOR = 0.78

export function softDelta(cur01, d0points, opts = {}) {
  const scale = opts.scale ?? EVENT_SCALE
  const mult = opts.mult ?? 1
  const cur = clamp01(cur01) * 100
  const d0 = d0points
  if (!Number.isFinite(d0) || d0 === 0) return cur01
  if (d0 > 0) {
    const d1 = d0 * scale * (100 - cur) / (100 - cur + 22) * mult
    return clamp01((cur + d1) / 100)
  }
  // 负向同样收敛：不会低过 0，越接近下限越小
  const d1 = Math.abs(d0) * scale * cur / (cur + 22) * mult
  return clamp01((cur - d1) / 100)
}

/** 同一类事件在 windowMs 内的次数 → 习惯化乘数 0.78^n（n 从 0 计）。 */
export function habitMultiplier(events, type, now, windowMs = HABIT_WINDOW_MS) {
  const t = typeof now === 'number' ? now : Date.parse(now)
  let n = 0
  for (const e of events || []) {
    if (!e || e.type !== type) continue
    const at = typeof e.at === 'number' ? e.at : Date.parse(e.at)
    if (Number.isFinite(at) && Number.isFinite(t) && t - at >= 0 && t - at <= windowMs) n += 1
  }
  return Math.pow(HABIT_FACTOR, n)
}
