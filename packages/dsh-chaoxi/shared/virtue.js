/**
 * dsh-chaoxi · virtue 德行六轴（纯函数，零模型）
 * 按蓝图 §5 / dsh-identity 对齐命名：诚信 honesty / 护短 protect / 体面 dignity / 记恩 gratitude / 克制 restraint / 底线 bottomline
 * 漂移上限：离出生值 ±0.25；每 7 天 ≤0.02。
 * 兼容旧键迁移：care→protect、loyalty→gratitude、boundary→bottomline、curiosity→dignity。
 */

export const VIRTUE_AXES = Object.freeze(['honesty', 'protect', 'dignity', 'gratitude', 'restraint', 'bottomline'])
export const VIRTUE_LABEL = Object.freeze({ honesty: '诚信', protect: '护短', dignity: '体面', gratitude: '记恩', restraint: '克制', bottomline: '底线' })
const LEGACY_KEYS = Object.freeze({ care: 'protect', loyalty: 'gratitude', boundary: 'bottomline', curiosity: 'dignity' })
const WEEK = 7 * 86400000
const MAX_DRIFT = 0.25
const MAX_PER_WEEK = 0.02

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
function r3(v) { return Math.round(v * 1000) / 1000 }
function iso(now) { return new Date(typeof now === 'number' ? now : Date.now()).toISOString() }

function migrateAxes(src) {
  const out = {}
  if (!src || typeof src !== 'object') return out
  for (const [k, val] of Object.entries(src)) {
    if (VIRTUE_AXES.includes(k)) { out[k] = val; continue }
    if (LEGACY_KEYS[k] && !(LEGACY_KEYS[k] in out)) out[LEGACY_KEYS[k]] = val
  }
  return out
}

export function createVirtue(seed = {}) {
  const src = migrateAxes(seed)
  const axes = {}
  for (const k of VIRTUE_AXES) axes[k] = Number.isFinite(Number(src[k])) ? clamp(Number(src[k]), 0.3, 0.7) : 0.5
  return { axes, born: { ...axes }, history: [], lastDriftAt: 0 }
}

export function ensureVirtue(raw) {
  const v = raw && typeof raw === 'object' ? raw : {}
  const srcAxes = migrateAxes(v.axes && typeof v.axes === 'object' ? v.axes : {})
  const srcBorn = migrateAxes(v.born && typeof v.born === 'object' ? v.born : {})
  const born = {}
  for (const k of VIRTUE_AXES) {
    const b = Number.isFinite(Number(srcBorn[k])) ? Number(srcBorn[k]) : Number.isFinite(Number(srcAxes[k])) ? Number(srcAxes[k]) : 0.5
    born[k] = clamp(Number(b.toFixed(3)), 0.1, 0.9)
  }
  const axes = {}
  for (const k of VIRTUE_AXES) {
    const val = Number.isFinite(Number(srcAxes[k])) ? Number(srcAxes[k]) : born[k]
    // 允许漂移到离出生值 ±0.25（不因 ensure 被重新压回 0.3–0.7）
    axes[k] = r3(clamp(val, Math.max(0.05, born[k] - MAX_DRIFT), Math.min(0.95, born[k] + MAX_DRIFT)))
  }
  return {
    axes,
    born,
    history: Array.isArray(v.history) ? v.history.slice(-60) : [],
    lastDriftAt: Number.isFinite(Number(v.lastDriftAt)) ? Number(v.lastDriftAt) : 0,
  }
}

/**
 * 尝试沿某轴漂移 delta：受「离出生值 ±0.25」「每 7 天合计 ≤0.02」双重约束。
 * @returns {{virtue:object, applied:number, reason:string}}
 */
export function driftVirtue(raw, axis, delta, why = '', now = Date.now()) {
  const v = ensureVirtue(raw)
  const ax = VIRTUE_AXES.includes(axis) ? axis : LEGACY_KEYS[axis]
  if (!ax) return { virtue: v, applied: 0, reason: 'unknown axis' }
  const nowMs = typeof now === 'number' ? now : Date.parse(now)
  const born = Number(v.born[ax] ?? 0.5)
  const cur = Number(v.axes[ax] ?? 0.5)
  const dir = Math.sign(delta)
  if (!dir) return { virtue: v, applied: 0, reason: 'no delta' }
  // 距出生值的上限
  let room = MAX_DRIFT - Math.abs(cur - born)
  if (room <= 0 && Math.sign(cur - born) === dir) return { virtue: v, applied: 0, reason: '已到离出生值上限' }
  // 近 7 天同向漂移合计
  const recent = v.history.filter((h) => h.axis === ax && Math.sign(h.delta) === dir && nowMs - Date.parse(h.at) < WEEK).reduce((s, h) => s + Math.abs(h.delta), 0)
  let roomWeek = MAX_PER_WEEK - recent
  if (roomWeek <= 0) return { virtue: v, applied: 0, reason: '本周漂移已满' }
  const applied = Math.min(Math.abs(delta), Math.max(0, room), roomWeek) * dir
  if (Math.abs(applied) < 1e-6) return { virtue: v, applied: 0, reason: 'no room' }
  v.axes[ax] = r3(clamp(cur + applied, born - MAX_DRIFT, born + MAX_DRIFT))
  v.history = [...v.history, { at: iso(now), axis: ax, delta: r3(applied), why: String(why || '').slice(0, 40) }].slice(-60)
  v.lastDriftAt = nowMs
  return { virtue: v, applied: r3(applied), reason: 'ok' }
}