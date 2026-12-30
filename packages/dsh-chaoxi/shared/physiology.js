/**
 * dsh-chaoxi · 潮汐生理引擎（纯函数，本地确定性，零 token）
 * 输入：上一份 state.physio + now + 配置（周期/昼夜/基线）+ 可选 affect
 * 输出：下一份 state.physio。所有数值 0–1 或明确 0–100。
 */

import {
  HORMONE_KEYS, DEFAULT_HORMONES, HORMONE_HALF_LIFE_MIN,
  EVENT_HORMONE_DELTA, EVENT_NEED_DELTA, softDelta, habitMultiplier, clamp01,
} from './hormones.js'
import { cycleState, normalizeCycle } from './cycle.js'
import { circadianState, normalizeCircadian } from './circadian.js'
import { influences } from './behavior.js'

export const PHYSIO_DEFAULTS = Object.freeze({
  sleepNeedHours: 8, reactivity: 0.6, recovery: 0.5, libido: 0.5,
})

const NEED_KEYS = ['energy', 'sleepiness', 'sleepDebt', 'hunger', 'thirst', 'fatigue', 'pain', 'libido', 'sensitivity']

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
function r3(v) { return Math.round(v * 1000) / 1000 }

const HORMONE_BIAS_KEYS = ['valence', 'arousal', 'control', 'anxiety', 'affection', 'shame']
const HORMONE_CURVE_PHASES = ['follicular', 'ovulation', 'luteal', 'premenstrual']
const HORMONE_ID_RE = /^[a-z][a-z0-9_]{1,23}$/

function boundedNum(raw, def, min, max, label, errors) {
  if (raw === undefined || raw === null) return def
  if (raw === '') {
    errors.push(`${label} 不能为空`)
    return def
  }
  const n = Number(raw)
  if (!Number.isFinite(n)) {
    errors.push(`${label} 需为数字`)
    return def
  }
  if (n < min || n > max) {
    errors.push(`${label} 需在 ${min}–${max} 之间`)
    return def
  }
  return n
}

/**
 * 自定义激素的唯一清洗/校验口径：validateHormoneDraft 与 normalizeCustomHormones 共用。
 * 返回 { draft, errors }；errors 非空表示该定义不可保存/加载时会被丢弃。
 */
function sanitizeHormoneDraft(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const errors = []
  const id = typeof r.id === 'string' ? r.id.trim().toLowerCase() : ''
  if (!HORMONE_ID_RE.test(id)) errors.push('id 需为 2–24 位小写字母/数字/下划线，且以字母开头')
  else if (HORMONE_KEYS.includes(id)) errors.push(`id 与现有激素重复：${id}`)
  const name = typeof r.name === 'string' && r.name.trim() ? [...r.name.trim()].slice(0, 20).join('') : ''
  if (!name) errors.push('缺少 name')
  const halfLifeMin = Math.round(boundedNum(r.halfLifeMin, 60, 5, 2880, 'halfLifeMin', errors))
  const curveIn = r.curve && typeof r.curve === 'object' && !Array.isArray(r.curve) ? r.curve : {}
  if (r.curve !== undefined && (!r.curve || typeof r.curve !== 'object' || Array.isArray(r.curve))) errors.push('curve 需为对象')
  const curve = {}
  for (const ph of HORMONE_CURVE_PHASES) curve[ph] = r3(clamp(boundedNum(curveIn[ph], 0.4, 0, 1, `curve.${ph}`, errors), 0, 1))
  const biasIn = r.bias && typeof r.bias === 'object' && !Array.isArray(r.bias) ? r.bias : {}
  if (r.bias !== undefined && (!r.bias || typeof r.bias !== 'object' || Array.isArray(r.bias))) errors.push('bias 需为对象')
  const bias = {}
  for (const k of HORMONE_BIAS_KEYS) bias[k] = r3(clamp(boundedNum(biasIn[k], 0, -0.125, 0.125, `bias.${k}`, errors), -0.125, 0.125))
  const events = {}
  if (r.events !== undefined) {
    if (!r.events || typeof r.events !== 'object' || Array.isArray(r.events)) {
      errors.push('events 需为对象')
    } else {
      const entries = Object.entries(r.events)
      if (entries.length > 32) errors.push('events 最多 32 项')
      for (const [rawKey, rawVal] of entries.slice(0, 32)) {
        const key = String(rawKey).trim()
        if (!key) { errors.push('events 事件名不能为空'); continue }
        if ([...key].length > 32) { errors.push(`events 事件名过长：${key.slice(0, 12)}…`); continue }
        if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) { errors.push(`events.${key} 需为有限数字`); continue }
        if (rawVal < -1 || rawVal > 1) { errors.push(`events.${key} 需在 -1–1 之间`); continue }
        const v = r3(rawVal)
        if (v !== 0) events[key] = v
      }
    }
  }
  if (!Object.values(bias).some((v) => v !== 0) && !Object.keys(events).length) errors.push('bias 与 events 不能全为空')
  const note = typeof r.note === 'string' ? [...r.note.trim()].slice(0, 160).join('') : ''
  return { draft: { id, name, halfLifeMin, curve, bias, events, note }, errors }
}

/** 自定义激素校验（与 hormone-draft 同口径，保存生效用；不进 17 项基础表）。 */
export function normalizeCustomHormones(raw) {
  const list = Array.isArray(raw) ? raw : []
  const out = []
  const seen = new Set()
  for (const r of list) {
    const { draft, errors } = sanitizeHormoneDraft(r)
    if (errors.length || !draft.id || seen.has(draft.id)) continue
    seen.add(draft.id)
    out.push(draft)
    if (out.length >= 12) break
  }
  return out
}

function curveValue(ch, phase) {
  const key = phase === 'menstrual' || !phase || phase === 'none' ? 'follicular' : phase
  const v = Number(ch?.curve?.[key])
  return Number.isFinite(v) ? clamp(v, 0, 1) : 0.4
}

export function normalizePhysioConfig(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const b = r.baseline && typeof r.baseline === 'object' ? r.baseline : {}
  return {
    cycle: normalizeCycle(r.cycle),
    circadian: normalizeCircadian(r.circadian),
    baseline: {
      sleepNeedHours: Number.isFinite(Number(b.sleepNeedHours)) ? clamp(Number(b.sleepNeedHours), 4, 12) : 8,
      reactivity: Number.isFinite(Number(b.reactivity)) ? clamp01(Number(b.reactivity)) : 0.6,
      recovery: Number.isFinite(Number(b.recovery)) ? clamp01(Number(b.recovery)) : 0.5,
      libido: Number.isFinite(Number(b.libido)) ? clamp01(Number(b.libido)) : 0.5,
    },
    customHormones: normalizeCustomHormones(r.customHormones),
  }
}

function defaultNeeds() {
  return { energy: 60, sleepiness: 30, sleepDebt: 0, hunger: 20, thirst: 20, fatigue: 10, pain: 0, libido: 30, sensitivity: 50 }
}

export function createPhysio(now = Date.now(), cfgRaw = {}) {
  const cfg = normalizePhysioConfig(cfgRaw)
  const c = cycleState(cfg.cycle, now)
  const ci = circadianState(cfg.circadian, now)
  const hormones = { ...DEFAULT_HORMONES }
  hormones.estradiol = c.estradiol
  hormones.progesterone = c.progesterone
  hormones.lh = c.lh
  hormones.testosterone = c.testosterone
  hormones.prostaglandin = c.prostaglandin
  hormones.cortisol = ci.cortisol
  hormones.melatonin = ci.melatonin
  for (const ch of cfg.customHormones || []) hormones[ch.id] = r3(curveValue(ch, c.phase))
  const needs = defaultNeeds()
  needs.sleepiness = Math.round((0.5 * hormones.adenosine + 0.3 * ci.melatonin + 0.2 * (1 - ci.alertness)) * 100)
  return {
    at: now,
    cycle: { day: c.day, phase: c.phase, flow: c.flow, pain: c.pain, pms: c.pms, fertile: c.fertile },
    hormones: roundHormones(hormones),
    vitals: { tempC: 36.5 + ci.tempOffsetC, heartRate: 65, breathRate: 14, stressLoad: Math.round(ci.cortisol * 60) },
    needs,
  }
}

function roundHormones(h) {
  const out = {}
  for (const k of HORMONE_KEYS) out[k] = r3(clamp01(h[k] ?? DEFAULT_HORMONES[k] ?? 0))
  for (const k of Object.keys(h || {})) if (!(k in out)) out[k] = r3(clamp01(h[k] ?? 0))
  return out
}

export function normalizePhysio(raw, now = Date.now(), cfgRaw = {}) {
  const base = createPhysio(now, cfgRaw)
  const r = raw && typeof raw === 'object' ? raw : {}
  const h = { ...base.hormones, ...(r.hormones && typeof r.hormones === 'object' ? r.hormones : {}) }
  const needs = { ...base.needs, ...(r.needs && typeof r.needs === 'object' ? r.needs : {}) }
  const vitals = { ...base.vitals, ...(r.vitals && typeof r.vitals === 'object' ? r.vitals : {}) }
  const cyc = { ...base.cycle, ...(r.cycle && typeof r.cycle === 'object' ? r.cycle : {}) }
  return { at: Number.isFinite(Number(r.at)) ? Number(r.at) : now, cycle: cyc, hormones: roundHormones(h), vitals, needs }
}

function isLuteal(phase) { return phase === 'luteal' || phase === 'premenstrual' }

function needLibido(h, needs, aff) {
  const affc = Number.isFinite(Number(aff?.affection)) ? Number(aff.affection) : 0.3
  const x = 0.15 + 0.35 * ((h.testosterone ?? 0.2) - 0.2) + 0.30 * Math.max(0, (h.estradiol ?? 0.4) - 0.4)
    - 0.20 * Math.max(0, (h.progesterone ?? 0.1) - 0.35) + 0.20 * ((h.oxytocin ?? 0.2) - 0.2)
    + 0.10 * ((h.dopamine ?? 0.3) - 0.3) - 0.30 * (needs.fatigue / 100) + 0.10 * (affc - 0.3)
  return Math.round(clamp(x, 0, 1) * 100)
}

function stepPhysio(p, tEnd, minutes, cfg, aff) {
  const h = minutes / 60
  const c = cycleState(cfg.cycle, tEnd)
  const ci = circadianState(cfg.circadian, tEnd)
  const asleep = ci.asleep
  const prevNeeds = p.needs
  const hh = { ...p.hormones }

  // 周期 / 昼夜 直接改写的激素
  hh.estradiol = c.estradiol; hh.progesterone = c.progesterone; hh.lh = c.lh
  hh.testosterone = c.testosterone; hh.prostaglandin = c.prostaglandin
  hh.melatonin = ci.melatonin

  // 其余事件驱动量向基线/昼夜锚回归（指数衰减，半衰期来自表）
  for (const k of HORMONE_KEYS) {
    if (['estradiol', 'progesterone', 'lh', 'testosterone', 'prostaglandin', 'melatonin'].includes(k)) continue
    const tau = (HORMONE_HALF_LIFE_MIN[k] || 60) / Math.LN2
    const target = k === 'cortisol' ? ci.cortisol : (DEFAULT_HORMONES[k] ?? 0)
    hh[k] = clamp01(target + (hh[k] - target) * Math.exp(-minutes / tau))
  }
  // 自定义激素：向当前周期相位曲线锚回归（半衰期来自草稿）
  for (const ch of cfg.customHormones || []) {
    const target = curveValue(ch, c.phase)
    const tau = (Number(ch.halfLifeMin) || 60) / Math.LN2
    const cur = Number.isFinite(Number(hh[ch.id])) ? Number(hh[ch.id]) : target
    hh[ch.id] = clamp01(target + (cur - target) * Math.exp(-minutes / tau))
  }

  // 腺苷：醒着累积、睡着回落
  const ad = clamp01((hh.adenosine ?? 0.35) + (asleep ? -0.08 : 0.035) * h)
  hh.adenosine = ad
  hh.ghrelin = clamp01(prevNeeds.hunger / 100)
  hh.leptin = clamp01(1 - prevNeeds.hunger / 100)

  // 需求
  const needs = { ...prevNeeds }
  needs.energy = clamp(prevNeeds.energy + (asleep ? 12 : -4) * h, 0, 100)
  needs.hunger = clamp(prevNeeds.hunger + 6 * h, 0, 100)
  needs.thirst = clamp(prevNeeds.thirst + 7 * h, 0, 100)
  needs.fatigue = clamp(prevNeeds.fatigue + (asleep ? -6 : 1.5) * h, 0, 100)
  needs.sleepDebt = clamp(prevNeeds.sleepDebt + (asleep ? -0.8 : 0.15) * h, 0, 24)
  needs.sleepiness = Math.round(clamp((0.5 * ad + 0.3 * ci.melatonin + 0.2 * (1 - ci.alertness)), 0, 1) * 100)
  needs.pain = Math.round(clamp(c.pain * 100, 0, 100))
  needs.sensitivity = Math.round(clamp(50 + c.pms * 25 - 0.05 * needs.fatigue, 0, 100))
  needs.libido = needLibido(hh, needs, aff)
  if (needs.sleepDebt > 2) needs.energy = clamp(needs.energy - 1, 0, 100)

  const vitals = {
    tempC: Math.round((36.5 + ci.tempOffsetC + (isLuteal(c.phase) ? 0.35 : 0)) * 100) / 100,
    heartRate: Math.round(65 + 12 * (hh.adrenaline ?? 0.1) + 6 * ((aff?.arousal ?? 0.15) - 0.3) + (isLuteal(c.phase) ? 3 : 0)),
    breathRate: Math.round(14 + 6 * (hh.adrenaline ?? 0.1) + 3 * (aff?.arousal ?? 0.15)),
    stressLoad: Math.round(clamp01((hh.cortisol ?? 0.4) * 0.6 + (hh.adrenaline ?? 0.1) * 0.4) * 100),
  }

  return {
    at: tEnd,
    cycle: { day: c.day, phase: c.phase, flow: c.flow, pain: c.pain, pms: c.pms, fertile: c.fertile },
    hormones: roundHormones(hh),
    vitals,
    needs: {
      energy: Math.round(needs.energy), sleepiness: needs.sleepiness, sleepDebt: Math.round(needs.sleepDebt * 10) / 10,
      hunger: Math.round(needs.hunger), thirst: Math.round(needs.thirst), fatigue: Math.round(needs.fatigue),
      pain: needs.pain, libido: needs.libido, sensitivity: needs.sensitivity,
    },
  }
}

/**
 * 时间推进：dt = clamp(now − at, 0, 24h)；>1h 按等分片（每次最多 1h）推进，保证逐小时调用 == 一次调用。
 */
export function advancePhysio(prev, now = Date.now(), cfgRaw = {}, aff = null) {
  const cfg = normalizePhysioConfig(cfgRaw)
  let p = prev && typeof prev === 'object' && prev.hormones ? prev : createPhysio(now, cfg)
  p = normalizePhysio(p, p.at || now, cfg)
  const from = Number(p.at) || now
  const dt = Math.max(0, Math.min(24 * 3600000, now - from))
  if (dt === 0) return p
  const steps = Math.max(1, Math.ceil(dt / 3600000))
  const stepMs = dt / steps
  let cur = p
  let t = from
  for (let i = 0; i < steps; i++) {
    t += stepMs
    cur = stepPhysio(cur, t, stepMs / 60000, cfg, aff)
  }
  cur.at = now
  return cur
}

/** 事件 → 激素（软饱和 + 习惯化）与需求。events 传 state.affect.events 用于数 30min 内的同类次数。 */
export function applyEventToPhysio(physio, type, intensity = 2, now = Date.now(), opts = {}) {
  const p = physio && typeof physio === 'object' ? { ...physio, hormones: { ...physio.hormones }, needs: { ...physio.needs } } : createPhysio(now)
  const d = EVENT_HORMONE_DELTA[type]
  const mult = (Math.max(1, Math.min(5, Number(intensity) || 2)) / 2) * habitMultiplier(opts.events || [], type, now)
  if (d) {
    for (const [k, v] of Object.entries(d)) {
      const cur = p.hormones[k] ?? DEFAULT_HORMONES[k] ?? 0
      p.hormones[k] = r3(softDelta(cur, v * 100, { mult }))
    }
  }
  const nd = EVENT_NEED_DELTA[type]
  if (nd) {
    const scale = Math.max(1, Math.min(5, Number(intensity) || 2)) / 2
    for (const [k, v] of Object.entries(nd)) {
      if (k === 'pain' || k === 'fatigue') p.needs[k] = Math.round(clamp((p.needs[k] || 0) + v * 100 * scale, 0, 100))
      else p.needs[k] = Math.round(clamp((p.needs[k] || 0) + v * scale, 0, 100))
    }
  }
  // 自定义激素事件权重（草稿里的 events：事件名 → −1..1）
  for (const ch of opts.customHormones || []) {
    const w = Number(ch?.events?.[type])
    if (!Number.isFinite(w) || w === 0) continue
    const cur = p.hormones[ch.id] ?? curveValue(ch, p.cycle?.phase)
    p.hormones[ch.id] = r3(softDelta(cur, w * 100, { mult }))
  }
  return p
}

export { NEED_KEYS }

// ── 自定义激素定义校验（原 shared/hormone-draft.js）──
export const DRAFT_LIMITS = Object.freeze({
  halfLifeMin: [5, 2880], curve: [0, 1], bias: [-0.125, 0.125], weight: [-1, 1], note: 160,
})

/** 校验并裁剪一份自定义激素定义；返回 { draft, errors }（errors 非空表示不可用）。 */
export function validateHormoneDraft(raw) {
  return sanitizeHormoneDraft(raw)
}

/**
 * 激素 → 情绪底色偏置（软偏置）。
 * 30 全开时总偏置仍 ≤ 各维范围的 25%，防止「被激素牵着走」。
 * 返回的是 0–1 刻度上的偏置量（valence/anxiety 等再 ×2 换算到 -1~1 的 valence、0~1 的其余维）。
 */
export function hormoneBias(hormones, cycle, needs, customHormones = []) {
  const h = hormones && typeof hormones === 'object' ? hormones : {}
  const n = (k, d) => (Number.isFinite(Number(h[k])) ? Number(h[k]) : d)
  const e2 = n('estradiol', 0.4), p4 = n('progesterone', 0.1), cort = n('cortisol', 0.4), adr = n('adrenaline', 0.1)
  const da = n('dopamine', 0.3), ser = n('serotonin', 0.4), endo = n('endorphin', 0.2), oxy = n('oxytocin', 0.2)
  const t = n('testosterone', 0.2), mel = n('melatonin', 0.05)
  const pms = Number(cycle?.pms) || 0
  const fatigue = clamp01((Number(needs?.fatigue) || 0) / 100)
  const raw = {
    valence: 0.40 * (e2 - 0.4) + 0.24 * (ser - 0.4) - 0.50 * Math.max(0, cort - 0.5) + 0.16 * (endo - 0.2),
    arousal: 0.35 * adr + 0.25 * Math.max(0, cort - 0.4) + 0.15 * (da - 0.3) - 0.30 * mel,
    control: 0.20 * (t - 0.2) + 0.16 * (e2 - 0.4) - 0.50 * Math.max(0, cort - 0.5) - 0.40 * (fatigue - 0.1),
    anxiety: 0.30 * Math.max(0, cort - 0.4) + 0.20 * adr + 0.15 * pms - 0.15 * (e2 - 0.4) - 0.10 * (oxy - 0.2),
    affection: 0.30 * (oxy - 0.2) + 0.15 * (endo - 0.2) + 0.10 * (da - 0.3),
    shame: 0.20 * pms + 0.15 * Math.max(0, cort - 0.5) - 0.10 * (t - 0.2),
  }
  for (const ch of customHormones || []) {
    const v = Number(h[ch.id])
    if (!Number.isFinite(v) || !ch?.bias) continue
    const centered = (v - 0.5) * 2
    for (const k of ['valence', 'arousal', 'control', 'anxiety', 'affection', 'shame']) {
      const w = Number(ch.bias[k])
      if (Number.isFinite(w) && w !== 0) raw[k] += centered * w
    }
  }
  const maxBias = 0.125 // ±0.25 范围 × 25% = 0.125（0–1 刻度）
  const out = {}
  for (const [k, v] of Object.entries(raw)) {
    out[k] = Math.round(clamp(v, -maxBias, maxBias) * 1000) / 1000
  }
  return out
}

function codepointClip(s, cap) {
  const arr = [...String(s)]
  return arr.length <= cap ? String(s) : arr.slice(0, cap).join('')
}

/**
 * 潮汐单行注入：≤80 字（可被 injectCap 再压）。
 * 优先级：① 强状态（痛经/疼痛）→ ② 情绪（mask 双层词或单 label）→ ③ 行为注解（≤16 字）
 *        → ④ 超阈值数值（最多两个）→ ⑤ 省略。
 */
export function formatTideLine(physio, affect, cap = 80) {
  const p = physio || {}
  const a = affect || {}
  const parts = []
  const cyc = p.cycle || {}
  if (cyc.phase && cyc.phase !== 'none') {
    if ((cyc.pain ?? 0) >= 0.7) parts.push('痛得不想动')
    else if ((cyc.pain ?? 0) >= 0.35) parts.push(`经期第 ${cyc.day} 天·小腹坠痛`)
  }
  const ep = a.episode && typeof a.episode === 'object' ? a.episode : {}
  if (ep.label && ep.label !== '平静') {
    if (ep.inner && ep.outer && ep.inner !== ep.outer) {
      const inner = Array.isArray(ep.blend) && ep.blend.length ? ep.blend.slice(0, 2).join('·') : ep.inner
      parts.push(`嘴上：${ep.outer} ｜ 心里：${inner}`)
    } else {
      parts.push(`心情：${ep.label}`)
    }
  }
  const inf = influences(a, p)[0]
  if (inf) parts.push(inf)
  const nums = []
  const needs = p.needs || {}
  if (Number(needs.energy) <= 40) nums.push(`精力 ${Math.round(needs.energy)}`)
  if (Number(needs.sleepiness) >= 60) nums.push(`困 ${Math.round(needs.sleepiness)}`)
  if (Number(needs.hunger) >= 60) nums.push(`饿 ${Math.round(needs.hunger)}`)
  if (Number(needs.thirst) >= 60) nums.push(`渴 ${Math.round(needs.thirst)}`)
  if (nums.length) parts.push(nums.slice(0, 2).join(' · '))
  if (!parts.length) return ''
  const line = `【潮汐】${parts.join(' ｜ ')}`
  return codepointClip(line, Math.max(0, Number.isFinite(Number(cap)) ? Number(cap) : 80))
}
