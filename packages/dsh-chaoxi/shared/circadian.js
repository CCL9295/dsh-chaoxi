/**
 * dsh-chaoxi · 昼夜节律（纯函数，本地墙钟，零 token）
 * 三个锚量随钟点插值：皮质醇 cortisol、褪黑素 melatonin、警觉 alertness；外带体温偏移。
 * 所有时间以本地时区解释（操作者的作息是本地作息）。
 */

export const CIRCADIAN_DEFAULTS = Object.freeze({ wakeTime: '07:00', sleepTime: '23:30', chronotype: 'neutral' })

function pad2(n) { return String(n).padStart(2, '0') }

export function parseClock(s, fallbackMin) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''))
  if (!m) return fallbackMin
  const v = Number(m[1]) * 60 + Number(m[2])
  return Number.isFinite(v) && v >= 0 && v <= 24 * 60 ? Math.min(1440, v) : fallbackMin
}

export function normalizeCircadian(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const c = r.chronotype
  const validClock = (v) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? '').trim())
    if (!m) return false
    const h = Number(m[1]), mi = Number(m[2])
    return h >= 0 && h <= 23 && mi >= 0 && mi < 60
  }
  const norm = (v, fb) => (validClock(v) ? clockLabel(parseClock(String(v).trim(), parseClock(fb, 0))) : fb)
  return {
    wakeTime: norm(r.wakeTime, CIRCADIAN_DEFAULTS.wakeTime),
    sleepTime: norm(r.sleepTime, CIRCADIAN_DEFAULTS.sleepTime),
    chronotype: c === 'morning' || c === 'evening' || c === 'neutral' ? c : 'neutral',
  }
}

export function minutesOfDay(now) {
  const d = now instanceof Date ? now : new Date(now)
  return d.getHours() * 60 + d.getMinutes()
}

export function clockLabel(min) {
  return `${pad2(Math.floor(min / 60) % 24)}:${pad2(Math.floor(min % 60))}`
}

export function isAsleep(now, cfgRaw) {
  const c = normalizeCircadian(cfgRaw)
  const m = minutesOfDay(now)
  const w = parseClock(c.wakeTime, 420)
  const s = parseClock(c.sleepTime, 1410)
  if (s === w) return false
  if (s > w) return m >= s || m < w
  return m >= s && m < w
}

function interpTime(points, m) {
  // points 已按 minute 升序，首尾闭合
  if (m <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    if (m <= points[i][0]) {
      const [x0, y0] = points[i - 1], [x1, y1] = points[i]
      return y0 + (y1 - y0) * (m - x0) / Math.max(1e-9, x1 - x0)
    }
  }
  return points[points.length - 1][1]
}

function wakeMinutes(cfg) { return parseClock(normalizeCircadian(cfg).wakeTime, 420) }

export function circadianState(cfgRaw, now = Date.now()) {
  const cfg = normalizeCircadian(cfgRaw)
  const m = minutesOfDay(now)
  const w = wakeMinutes(cfg)
  const wakePeak = (w + 35) % 1440

  // 皮质醇：00–03 谷 0.15，醒后 30–45min 峰 0.7（wake=07:00 → 07:35），12 点 .45，18 点 .35，22 点 .2
  const cortisolPts = [[0, 0.15], [180, 0.15], [w >= 180 ? w : Math.max(0, w - 30), 0.25], [wakePeak, 0.7],
    [720, 0.45], [1080, 0.35], [1320, 0.2], [1440, 0.15]].sort((a, b) => a[0] - b[0])
  // 褪黑素：白天 0，21 点 .2，00 点 .7，02–04 .8，06 .3，08 0
  const melPts = [[0, .7], [240, .8], [360, .3], [480, 0], [1200, 0], [1260, .2], [1440, .7]]
  // 警觉：03–05 谷 .35，10 .75，14 .55，17 .8，22 .45
  const alertPts = [[0, .45], [180, .35], [300, .35], [600, .75], [840, .55], [1020, .8], [1320, .45], [1440, .45]]
  const tempPts = [[0, -0.1], [240, -0.25], [1020, 0.25], [1440, -0.1]]
  // 早型整体提前 30 分钟、晚型整体推后 30 分钟：用偏移后的钟点查同一条基准曲线
  let shift = 0
  if (cfg.chronotype === 'morning') shift = 30
  if (cfg.chronotype === 'evening') shift = -30
  const sm = (m + shift + 1440) % 1440

  return {
    cortisol: Math.round(clamp01(interpTime(cortisolPts, sm)) * 1000) / 1000,
    melatonin: Math.round(clamp01(interpTime(melPts, sm)) * 1000) / 1000,
    alertness: Math.round(clamp01(interpTime(alertPts, sm)) * 1000) / 1000,
    tempOffsetC: Math.round(interpTime(tempPts, sm) * 100) / 100,
    asleep: isAsleep(now, cfg),
    minute: m,
  }
}

function clamp01(v) { return Math.max(0, Math.min(1, v)) }
