/**
 * dsh-chaoxi · 内置情绪引擎（纯函数、本地确定性、0 token）
 * 输入：上一轮 state.affect + 用户这句话 → 输出新的 state.affect；
 * 另提供 render 成一行可注入文本的函数。
 */

import { BASELINE_DEFAULT, deriveEpisode, decayAffect, blendsOf, episodeIntensity, triggerRegulation } from './episode.js'
import { innerWordOf, outerWordOf, softOf } from './mask.js'
import { softDelta, habitMultiplier } from './hormones.js'
import { appraiseOCC, normalizeOCC, neutralOCC } from './occ.js'

export const AFFECT_NEUTRAL = Object.freeze({
  valence: 0,      // [-1, 1] 效价
  arousal: 0.15,   // [0, 1] 唤醒
  control: 0.5,    // [0, 1] 控制感
  fatigue: 0.1,    // [0, 1] 疲乏
  social: 0.4,     // [0, 1] 社交意愿
  affection: 0.3,  // [0, 1] 亲近感
  passion: 0.05,   // [0, 1] 热情
  playfulness: 0.1, // [0, 1] 顽皮
  shyness: 0.05,   // [0, 1] 羞怯
  anxiety: 0.05,   // [0, 1] 焦虑
  pride: 0.1,      // [0, 1] 得意
  tender: 0.05,    // [0, 1] 心软
})

export const AFFECT_RANGES = Object.freeze({
  valence: [-1, 1], arousal: [0, 1], control: [0, 1], fatigue: [0, 1],
  social: [0, 1], affection: [0, 1], passion: [0, 1],
  playfulness: [0, 1], shyness: [0, 1], anxiety: [0, 1], pride: [0, 1], tender: [0, 1],
})

/** 事件表：words 用于本地感知；delta 是按 intensity=2 标定的增量。 */
export const AFFECT_EVENTS = Object.freeze({
  '被夸': {
    words: ['厉害', '真棒', '好棒', '做得好', '做得不错', '漂亮', '可爱', '聪明', '优秀', '夸我', '夸奖', '乖巧', '厉害呀'],
    delta: { valence: 0.22, arousal: 0.12, control: 0.08, social: 0.10, affection: 0.05, pride: 0.08 },
  },
  '被批评': {
    words: ['笨蛋', '蠢', '垃圾', '讨厌', '废物', '闭嘴', '差劲', '错了', '不行', '没用', '烦人', '真笨'],
    delta: { valence: -0.24, arousal: 0.16, control: -0.12, social: -0.05, fatigue: 0.05, pride: -0.10 },
  },
  '被冷落': {
    words: ['不理你', '不想聊', '随便吧', '算了', '懒得', '别烦', '走开', '别理我', '不想说'],
    delta: { valence: -0.14, arousal: -0.06, control: -0.04, social: -0.16, affection: -0.05 },
  },
  '想念': {
    words: ['想你', '想念', '想见', '好久不见', '在吗', '怎么不回', '惦记'],
    delta: { valence: 0.06, arousal: 0.10, social: 0.14, affection: 0.10, anxiety: 0.04 },
  },
  '争吵': {
    words: ['吵架', '吵死', '烦死', '凭什么', '你懂什么', '滚开', '气死'],
    delta: { valence: -0.26, arousal: 0.28, control: -0.08, social: -0.10, fatigue: 0.08, anxiety: 0.08 },
  },
  '开心': {
    words: ['哈哈', '开心', '太好了', '太棒', '笑死', '妙', '耶', '好耶'],
    delta: { valence: 0.26, arousal: 0.18, control: 0.06, social: 0.08, playfulness: 0.08 },
  },
  '安慰': {
    words: ['没事的', '别难过', '别担心', '我在', '辛苦了', '没关系', '一起面对', '有我在'],
    delta: { valence: 0.16, arousal: -0.08, control: 0.06, fatigue: -0.06, social: 0.10, affection: 0.06, anxiety: -0.10, tender: 0.12 },
  },
  '感谢': {
    words: ['谢谢', '感谢', '谢啦', '多谢', '麻烦你了'],
    delta: { valence: 0.16, arousal: 0.04, social: 0.08, affection: 0.06 },
  },
  '亲近': {
    words: ['抱抱', '亲亲', '贴贴', '摸摸头', '牵手', '抱一下', '亲一下', '靠过来', '蹭蹭'],
    delta: { valence: 0.14, arousal: 0.16, social: 0.10, affection: 0.16, passion: 0.12, shyness: 0.06, tender: 0.08 },
  },
  '被逗弄': {
    words: ['小杂鱼', '逗你', '逗弄', '捉弄', '调戏', '坏心眼', '坏蛋', '欺负'],
    delta: { valence: 0.10, arousal: 0.16, shyness: 0.16, playfulness: 0.14, passion: 0.08, affection: 0.04 },
  },
  '害羞': {
    words: ['害羞', '脸红', '不好意思', '羞', '别看我', '别看', '不许看'],
    delta: { shyness: 0.24, arousal: 0.12, valence: 0.06, control: -0.06, playfulness: 0.04 },
  },
  '担心': {
    words: ['担心', '着急', '怎么办', '焦虑', '不安', '紧张', '害怕'],
    delta: { anxiety: 0.22, arousal: 0.10, valence: -0.08, control: -0.06, social: 0.04 },
  },
  '吃醋': {
    words: ['吃醋', '谁呀', '别的女生', '别的男生', '谁啊', '不许看别人'],
    delta: { anxiety: 0.10, valence: -0.06, arousal: 0.12, passion: 0.06, affection: 0.04, playfulness: 0.05, pride: 0.04 },
  },
  '得意': {
    words: ['哼', '当然', '本小姐', '厉害吧', '求我', '小意思'],
    delta: { pride: 0.22, valence: 0.10, control: 0.08, playfulness: 0.10 },
  },
  '无聊': {
    words: ['无聊', '没意思', '好闲', '没事做', '闲得'],
    delta: { valence: -0.08, arousal: -0.08, playfulness: -0.06, social: 0.06 },
  },
  '疲惫': {
    words: ['好累', '累了', '累死', '疲惫', '困死'],
    delta: { fatigue: 0.22, valence: -0.08, arousal: -0.08, control: -0.03 },
  },
  '休息': {
    words: ['休息', '歇会', '歇一歇', '晚安', '早安', '睡吧', '下班', '放松'],
    delta: { valence: 0.04, arousal: -0.14, fatigue: -0.20, control: 0.04, anxiety: -0.06 },
  },
  '互动': {
    words: [],
    delta: { valence: 0.04, arousal: 0.04, social: 0.05, control: 0.02 },
  },
})

function toMs(now) {
  if (typeof now === 'number' && Number.isFinite(now)) return now
  if (now instanceof Date) return now.getTime()
  const t = Date.parse(now)
  return Number.isFinite(t) ? t : Date.now()
}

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

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }

/** 用户文本 → 情绪事件。永远返回一个事件（无关键词时按「互动」轻微正向处理）。 */
export function perceiveAffect(text) {
  const src = String(text ?? '')
  let best = null
  for (const [type, def] of Object.entries(AFFECT_EVENTS)) {
    if (!def.words.length) continue
    let count = 0
    const matched = []
    for (const w of def.words) {
      const c = countOccurrences(src, w)
      if (c > 0) { count += c; matched.push(w) }
    }
    if (count > 0 && (!best || count > best.count)) best = { type, count, matched }
  }
  if (!best) return { type: '互动', intensity: 1, count: 0, matched: [] }
  const exclam = (src.match(/[!！]/g) || []).length
  const intensity = Math.max(1, Math.min(5, 1 + Math.min(3, best.count) + (exclam >= 2 ? 1 : 0)))
  return { type: best.type, intensity, count: best.count, matched: best.matched }
}

/** 用事件推进情绪：时间衰减（半衰期约 46 分钟）+ 事件增量（按强度缩放）。 */
export function updateAffect(prev, evt, now = Date.now()) {
  const nowMs = toMs(now)
  const p = prev && typeof prev === 'object' ? prev : {}
  const cur = {}
  for (const k of Object.keys(AFFECT_NEUTRAL)) {
    cur[k] = Number.isFinite(p[k]) ? p[k] : AFFECT_NEUTRAL[k]
  }
  const lastMs = p.updatedAt ? Date.parse(p.updatedAt) : NaN
  let decay = 1
  if (Number.isFinite(lastMs) && nowMs > lastMs) {
    const minutes = Math.min(240, (nowMs - lastMs) / 60000)
    decay = Math.pow(0.985, minutes)
  }
  const def = evt && AFFECT_EVENTS[evt.type]
  const scale = Math.max(1, Math.min(5, Number(evt?.intensity) || 2)) / 2
  const out = {}
  for (const k of Object.keys(AFFECT_NEUTRAL)) {
    const neutral = AFFECT_NEUTRAL[k]
    let v = neutral + (cur[k] - neutral) * decay
    if (def && Number.isFinite(def.delta[k])) v += def.delta[k] * scale
    const [lo, hi] = AFFECT_RANGES[k]
    out[k] = Math.round(clamp(v, lo, hi) * 1000) / 1000
  }
  const iso = new Date(nowMs).toISOString()
  out.lastEvent = evt && evt.type
    ? { type: evt.type, intensity: Math.max(1, Math.min(5, Number(evt.intensity) || 1)), at: iso }
    : (p.lastEvent || null)
  out.updatedAt = iso
  return out
}

export function describeMood(affect) {
  const s = { ...AFFECT_NEUTRAL, ...(affect && typeof affect === 'object' ? affect : {}) }
  const v = Number(s.valence) || 0
  const a = Number(s.arousal) || 0
  const shy = Number(s.shyness) || 0
  const anx = Number(s.anxiety) || 0
  const pride = Number(s.pride) || 0
  if (anx >= 0.55) return '有些不安'
  if (shy >= 0.55) return '羞得不行'
  if (pride >= 0.55) return '有点得意'
  if (v <= -0.35) return a >= 0.5 ? '又气又急' : '心情糟糕'
  if (v >= 0.35) return a >= 0.5 ? '心情雀跃' : '心情很好'
  if (v >= 0.12) return a >= 0.5 ? '兴致勃勃' : '心情不错'
  if (v <= -0.12) return '有些低落'
  return '心情平静'
}

function pct(x) {
  const n = Number(x)
  if (!Number.isFinite(n)) return 0
  return Math.round(clamp(n, 0, 1) * 100)
}

/** 一行注入文本（尽量短，避免吃掉上下文预算）。 */
export function formatAffectLine(affect) {
  const s = { ...AFFECT_NEUTRAL, ...(affect && typeof affect === 'object' ? affect : {}) }
  const v = Number.isFinite(s.valence) ? s.valence : 0
  const bits = [
    `心情：${describeMood(s)}（${v >= 0 ? '+' : ''}${v.toFixed(2)}）`,
    `唤醒 ${pct(s.arousal)}%`,
    `控制感 ${pct(s.control)}%`,
    `亲近 ${pct(s.affection)}%`,
    `热情 ${pct(s.passion)}%`,
    `顽皮 ${pct(s.playfulness)}%`,
    `羞怯 ${pct(s.shyness)}%`,
    `焦虑 ${pct(s.anxiety)}%`,
    `得意 ${pct(s.pride)}%`,
    `疲乏 ${pct(s.fatigue)}%`,
  ]
  const last = s.lastEvent && s.lastEvent.type ? `；最近：${s.lastEvent.type}×${s.lastEvent.intensity || 1}` : ''
  return `【情绪】${bits.join(' · ')}${last}`
}

/* ------------------------------------------------------------------ *
 * v0.3 情绪 v2：core 三维 + dims + baseline + episode + regulation
 * 旧字段（上面 AFFECT_NEUTRAL 的 11 个值）全部保留——旧测试与旧面板继续读它们。
 * ------------------------------------------------------------------ */

export const AFFECT_V2_DEFAULTS = Object.freeze({
  baseline: BASELINE_DEFAULT,
  episode: { label: '平静', intensity: 0, since: 0, blend: [] },
  regulation: { active: false, reason: '', until: 0 },
  security: 50,
  events: [],
  curve: [],
  occ: neutralOCC(),
})

export function ensureAffectV2(raw, now = Date.now()) {
  const a = { ...AFFECT_NEUTRAL, ...(raw && typeof raw === 'object' ? raw : {}) }
  a.baseline = { ...BASELINE_DEFAULT, ...(a.baseline && typeof a.baseline === 'object' ? a.baseline : {}) }
  a.security = Number.isFinite(Number(a.security)) ? Math.max(0, Math.min(100, Number(a.security))) : 50
  a.occ = normalizeOCC(a.occ || AFFECT_V2_DEFAULTS.occ)
  a.events = Array.isArray(a.events) ? a.events.slice(-40) : []
  a.curve = Array.isArray(a.curve) ? a.curve.slice(-96) : []
  a.regulation = { active: false, reason: '', until: 0, ...(a.regulation && typeof a.regulation === 'object' ? a.regulation : {}) }
  a.episode = a.episode && typeof a.episode === 'object'
    ? { ...a.episode, ...deriveEpisode(a, now) }
    : deriveEpisode(a, now)
  if (!a.updatedAt) a.updatedAt = new Date(now).toISOString()
  return a
}

/** 把 episode 的 inner/outer 挂到 episode 上（security 决定嘴硬）。 */
export function refreshEpisodeWords(a) {
  const ep = a.episode || (a.episode = {})
  const inner = innerWordOf(ep.label)
  const outer = outerWordOf(inner, a.security)
  ep.inner = inner
  ep.outer = outer
  ep.soft = softOf(a.security)
  return a
}

/**
 * v0.3 的事件入口：命名空间里的 delta 沿用旧 AFFECT_EVENTS（已有 17 类），
 * 再补上 v0.3 新事件（性高潮/运动/痛）的维度增量。
 */
const V2_EXTRA_DELTA = Object.freeze({
  性高潮: { valence: 0.30, arousal: 0.30, control: -0.08, affection: 0.15, passion: 0.20, shyness: 0.10, fatigue: 0.10 },
  运动: { valence: 0.10, arousal: 0.16, fatigue: -0.08, control: 0.04 },
  痛: { valence: -0.16, arousal: 0.20, anxiety: 0.10, control: -0.08 },
  饿了: { valence: -0.05, arousal: 0.04, fatigue: 0.05 },
  渴了: { valence: -0.03, arousal: 0.03 },
})

function scaleEvt(evt, a, now) {
  const t = evt?.type
  const d = V2_EXTRA_DELTA[t] || AFFECT_EVENTS[t]?.delta
  if (!d) return
  const n = Math.max(1, Math.min(5, Number(evt?.intensity) || 2)) / 2
  // 情绪 dims 的增量照激素同一套公式：软饱和 + 习惯化（同一事件 30min 内反复出现，边际递减）
  const habit = habitMultiplier(a.events || [], t, now)
  for (const [k, v] of Object.entries(d)) {
    if (!(k in a) || typeof v !== 'number' || k === 'valence') continue
    const cur = Number.isFinite(Number(a[k])) ? Number(a[k]) : 0
    a[k] = Math.round(softDelta(cur, v * 100 * n, { mult: habit }) * 1000) / 1000
  }
  const dv = typeof d.valence === 'number' ? d.valence : 0
  if (dv) {
    // valence 在 −1–1 上走：先折到 0–1 刻度做软饱和，再折回
    const cur01 = Math.max(0, Math.min(1, ((Number(a.valence) || 0) + 1) / 2))
    const next01 = softDelta(cur01, dv * 50 * n, { mult: habit })
    a.valence = Math.round(Math.max(-1, Math.min(1, next01 * 2 - 1)) * 1000) / 1000
  }
}

/**
 * v2 的事件入口：维度增量 → 规则修正 → episode → 事件日志 → 曲线。
 * 安慰/被哄（「安慰」事件）立即触发一次自动调节。
 */
export function applyAffectEvent(affect, evt, now = Date.now(), opts = {}) {
  const a = ensureAffectV2(affect, now)
  const type = evt?.type || '互动'
  scaleEvt(evt, a, now)
  a.occ = appraiseOCC({ type, intensity: evt?.intensity })
  const k = (Number(evt?.intensity) || 2) / 2
  // 性欢愉 / 亲密也会微微降警觉焦虑
  if (type === '亲近' || type === '性高潮' || type === '安慰') {
    a.anxiety = Math.round(Math.max(0, Number(a.anxiety || 0) - 0.05 * k) * 1000) / 1000
  }
  if (opts.securityDelta) {
    a.security = Math.max(0, Math.min(100, Math.round((Number(a.security) || 50) + opts.securityDelta)))
  }
  if (type === '安慰' && opts.triggerRegulation !== false) triggerRegulation(a, now)
  a.episode = deriveEpisode(a, now)
  refreshEpisodeWords(a)
  const rec = { at: new Date(now).toISOString(), type, intensity: Math.max(1, Math.min(5, Number(evt?.intensity) || 1)), reason: evt?.reason || evt?.matched?.[0] || '' }
  a.events = [...(a.events || []), rec].slice(-40)
  a.lastEvent = { type, intensity: rec.intensity, at: rec.at }
  a.updatedAt = new Date(now).toISOString()
  if (opts.curve !== false) a.curve = pushCurve(a.curve, a, now)
  return a
}

function pushCurve(curve, a, now) {
  const arr = Array.isArray(curve) ? curve.slice() : []
  const last = arr[arr.length - 1]
  const lastMs = last ? Date.parse(last.at) : NaN
  if (Number.isFinite(lastMs) && now - lastMs < 15 * 60000 && arr.length) {
    // 15 分钟内只更新最新点，不新增
    arr[arr.length - 1] = { at: new Date(now).toISOString(), v: Math.round(Number(a.valence) * 100) / 100, a: Math.round(Number(a.arousal) * 100) / 100 }
    return arr.slice(-96)
  }
  arr.push({ at: new Date(now).toISOString(), v: Math.round(Number(a.valence) * 100) / 100, a: Math.round(Number(a.arousal) * 100) / 100 })
  return arr.slice(-96)
}

/**
 * v2 的时间推进：衰减到 baseline + 激素偏置 + 自动调节 + episode 重算 + 15 分钟一个曲线点。
 * opts.bias 来自 hormoneBias(hormones, cycle, needs)。
 */
export function advanceAffect(affect, now = Date.now(), opts = {}) {
  const a = ensureAffectV2(affect, now)
  const out = decayAffect(a, now, opts.bias || null)
  out.episode = deriveEpisode(out, now)
  refreshEpisodeWords(out)
  out.episode.soft = softOf(out.security)
  if (opts.curve !== false) out.curve = pushCurve(out.curve, out, now)
  return out
}

export function affectSummary(affect) {
  const a = ensureAffectV2(affect)
  const ep = a.episode || {}
  return { label: ep.label || '平静', inner: ep.inner || '', outer: ep.outer || '', intensity: ep.intensity ?? episodeIntensity(a), blends: blendsOf(a), security: a.security }
}
