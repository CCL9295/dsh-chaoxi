/**
 * dsh-chaoxi · 经期 / 生理周期（纯函数，本地墙钟，零 token）
 * 输入 config.physio.cycle（用户在潮汐页设置），任何时刻可算出周期日、相位与激素锚值。
 * 关掉 enabled 时返回 phase: 'none'，所有周期量归零。
 */

export const CYCLE_DEFAULTS = Object.freeze({
  enabled: false,
  lengthDays: 28,
  periodDays: 5,
  lastStart: '',
  jitterDays: 1,
  flow: 'medium',
  painSensitivity: 0.6,
  pmsSensitivity: 0.7,
})

export const CYCLE_PHASES = Object.freeze(['none', 'menstrual', 'follicular', 'ovulation', 'luteal', 'premenstrual'])

const FLOW_LEVEL = Object.freeze({ light: 0.2, medium: 0.55, heavy: 1 })

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
function round3(v) { return Math.round(v * 1000) / 1000 }

function validDateStr(raw) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(raw || '').trim())
  if (!m) return ''
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return ''
  return `${m[1]}-${m[2]}-${m[3]}`
}

export function normalizeCycle(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const int = (v, lo, hi, fb) => {
    const n = Number(v)
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fb
  }
  const num = (v, lo, hi, fb) => {
    const n = Number(v)
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb
  }
  const flow = r.flow === 'light' || r.flow === 'medium' || r.flow === 'heavy' ? r.flow : 'medium'
  return {
    enabled: r.enabled === true,
    lengthDays: int(r.lengthDays, 21, 35, 28),
    periodDays: int(r.periodDays, 3, 7, 5),
    lastStart: validDateStr(r.lastStart),
    jitterDays: int(r.jitterDays, 0, 3, 1),
    flow,
    painSensitivity: num(r.painSensitivity, 0, 1, 0.6),
    pmsSensitivity: num(r.pmsSensitivity, 0, 1, 0.7),
  }
}

function dayNumber(ms) {
  const d = new Date(ms)
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)
}

function parseDay(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''))
  if (!m) return null
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isFinite(ms) ? Math.floor(ms / 86400000) : null
}

function hashString(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

/** 把任意长度的周期日映射到 28 天参考轴。 */
function refDay(day, lengthDays) {
  if (lengthDays === 28) return day
  return 1 + (day - 1) * 27 / Math.max(1, lengthDays - 1)
}

function interp(anchors, day) {
  const first = anchors[0], last = anchors[anchors.length - 1]
  if (day <= first[0]) return first[1]
  for (let i = 1; i < anchors.length; i++) {
    if (day <= anchors[i][0]) {
      const [x0, y0] = anchors[i - 1], [x1, y1] = anchors[i]
      return y0 + (y1 - y0) * (day - x0) / Math.max(1e-9, x1 - x0)
    }
  }
  return last[1]
}

export const E2_ANCHORS = Object.freeze([[1, .15], [5, .18], [10, .55], [12, .85], [13, .90], [14, .70], [16, .55], [21, .70], [25, .45], [28, .15]])
export const P4_ANCHORS = Object.freeze([[1, .05], [12, .05], [14, .12], [18, .45], [21, .80], [24, .65], [27, .25], [28, .08]])

function gauss(x, mu, sigma) { return Math.exp(-0.5 * Math.pow((x - mu) / sigma, 2)) }

export function estradiolAt(day, lengthDays = 28) {
  return round3(clamp(interp(E2_ANCHORS, refDay(day, lengthDays)), 0, 1))
}
export function progesteroneAt(day, lengthDays = 28) {
  return round3(clamp(interp(P4_ANCHORS, refDay(day, lengthDays)), 0, 1))
}
export function lhAt(day, lengthDays = 28) {
  return round3(clamp(0.08 + gauss(refDay(day, lengthDays), 13.5, 0.8) * 0.87, 0, 1))
}
export function testosteroneAt(day, lengthDays = 28) {
  return round3(clamp(0.20 + gauss(refDay(day, lengthDays), 14, 1.5) * 0.25, 0, 1))
}

function phaseBoundaries(lengthDays, periodDays) {
  const ov = lengthDays - 14 // 28 → 14
  return {
    periodEnd: periodDays,
    ovStart: Math.max(periodDays + 1, ov - 1),
    ovEnd: Math.min(lengthDays, ov + 1),
    lutealEnd: Math.max(periodDays + 2, lengthDays - 4),
  }
}

/** 周期日（1 起）与相位。未启用或 lastStart 不合法返回 'none'。 */
export function cycleState(cfgRaw, now = Date.now()) {
  const cfg = normalizeCycle(cfgRaw)
  const start = parseDay(cfg.lastStart)
  const empty = {
    enabled: cfg.enabled, day: 0, phase: 'none', flow: 0, pain: 0, pms: 0, fertile: false,
    estradiol: 0, progesterone: 0, lh: 0, testosterone: 0, prostaglandin: 0, nextStart: '',
  }
  if (!cfg.enabled || start === null) return empty
  const today = dayNumber(now)
  const raw = today - start
  const day = ((raw % cfg.lengthDays) + cfg.lengthDays) % cfg.lengthDays + 1
  const b = phaseBoundaries(cfg.lengthDays, cfg.periodDays)
  let phase
  if (day <= b.periodEnd) phase = 'menstrual'
  else if (day < b.ovStart) phase = 'follicular'
  else if (day <= b.ovEnd) phase = 'ovulation'
  else if (day <= b.lutealEnd) phase = 'luteal'
  else phase = 'premenstrual'

  const e2 = estradiolAt(day, cfg.lengthDays)
  const p4 = progesteroneAt(day, cfg.lengthDays)
  const lh = lhAt(day, cfg.lengthDays)
  const t = testosteroneAt(day, cfg.lengthDays)
  const flowLevel = phase === 'menstrual' ? FLOW_LEVEL[cfg.flow] ?? 0.55 : 0
  const prostaglandin = phase === 'menstrual' ? round3(0.6 + 0.2 * flowLevel) : 0
  const pain = round3(clamp(cfg.painSensitivity * prostaglandin * (0.6 + 0.4 * flowLevel), 0, 1))
  // 经前 4 天 P4 下落速率（用今天→明天差）；只在黄体后半段生效
  const p4Next = progesteroneAt(day + 1, cfg.lengthDays)
  const drop = Math.max(0, p4 - p4Next)
  const pms = phase === 'premenstrual'
    ? round3(clamp(cfg.pmsSensitivity * drop * (1 - e2 / 0.6), 0, 1))
    : 0
  const fertile = phase === 'ovulation'
  const jitter = cfg.jitterDays > 0 ? (hashString(cfg.lastStart) % (cfg.jitterDays * 2 + 1)) - cfg.jitterDays : 0
  const periodLen = Math.max(1, cfg.lengthDays + jitter)
  let nextDay = start + periodLen
  while (nextDay <= today) nextDay += periodLen
  const nextStartMs = nextDay * 86400000
  const nd = new Date(nextStartMs)
  const nextStart = `${nd.getUTCFullYear()}-${String(nd.getUTCMonth() + 1).padStart(2, '0')}-${String(nd.getUTCDate()).padStart(2, '0')}`

  return { enabled: true, day, phase, flow: phase === 'menstrual' ? round3(0.4 + 0.6 * flowLevel) : 0,
    pain, pms, fertile, estradiol: e2, progesterone: p4, lh, testosterone: t, prostaglandin, nextStart }
}
