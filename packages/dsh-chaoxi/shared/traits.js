/**
 * dsh-chaoxi · traits 性格证据（纯函数，零模型）
 * 从用户的话里抓「偏好 / 雷区 / 边界 / 事实」四类证据；按「session × 天 × kind」去重算独立证据：
 *   - 独立证据 ≥3 条 → 候选/稳固（durable）；置信 = hits / (hits + 2)；
 *   - 30 天无新证据权重 −10%；90 天无新证据退 tentative；tentative 14 天无新证据 → retired；
 *   - durable 上限 12 条（超出按 hits×weight 淘汰最弱的为 retired）；
 *   - 人工确认 confirm（重置计时）/ 否决 refute（写 refutedBy，默认不再注入）。
 * 注入默认关（cfg.traits.inject=false），只在面板「记忆 → 性格证据」里展示。
 */

const KINDS = Object.freeze({
  like: { label: '偏好', re: /(?:很|超|最|特别)?(?:喜欢|爱|偏爱)([^\s，。,.!?！？]{1,16})/ },
  dislike: { label: '雷区', re: /(?:不喜欢|讨厌|受不了|最烦|别再|不要提)([^\s，。,.!?！？]{1,16})/ },
  boundary: { label: '边界', re: /(?:别|不要|不许|不准)([^\s，。,.!?！？]{1,14})/ },
  fact: { label: '事实', re: /我(?:是|在|住|养了|有一个)([^\s，。,.!?！？]{1,16})/ },
})

export const TRAIT_LIMITS = Object.freeze({
  minIndependent: 3,
  maxDurable: 12,
  maxEvidence: 60,
  decayAfterDays: 30,
  decayRate: 0.1,
  durableToTentativeDays: 90,
  tentativeToRetiredDays: 14,
  minWeight: 0.3,
})

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
function r3(v) { return Math.round(v * 1000) / 1000 }
function toMs(now) { return typeof now === 'number' ? now : (now instanceof Date ? now.getTime() : Date.parse(now) || Date.now()) }
function nowIso(now) { return new Date(toMs(now)).toISOString() }
/** 强度 = hits × weight × 时效（30 天半衰，越久没新证据越弱）。 */
function strength(e, nowMs) {
  const idleDays = Math.max(0, (nowMs - Date.parse(e.lastAt)) / 86400000)
  return e.hits * e.weight * Math.pow(0.5, idleDays / 30)
}
function dayKey(now) { const d = new Date(toMs(now)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

function normalizeEvidence(e) {
  const kind = KINDS[e.kind] ? e.kind : 'fact'
  const indepKeys = Array.isArray(e.indepKeys) ? e.indepKeys.filter((x) => typeof x === 'string') : []
  const hits = Math.max(indepKeys.length, Number.isFinite(Number(e.hits)) ? Number(e.hits) : 1)
  return {
    id: typeof e.id === 'string' ? e.id : `${kind}:${String(e.quote ?? '')}`,
    key: typeof e.key === 'string' ? e.key : `${kind}:${String(e.quote ?? '')}`,
    kind,
    label: e.label || KINDS[kind].label,
    quote: String(e.quote ?? ''),
    hits,
    indepKeys,
    weight: clamp(Number.isFinite(Number(e.weight)) ? Number(e.weight) : 1, TRAIT_LIMITS.minWeight, 1),
    state: ['tentative', 'durable', 'retired'].includes(e.state) ? e.state : 'tentative',
    refutedBy: typeof e.refutedBy === 'string' ? e.refutedBy : null,
    conflictWith: typeof e.conflictWith === 'string' ? e.conflictWith : null,
    at: e.at || nowIso(Date.now()),
    lastAt: e.lastAt || e.at || nowIso(Date.now()),
    confirmedAt: e.confirmedAt || null,
  }
}

export function ensureTraits(raw) {
  const t = raw && typeof raw === 'object' ? raw : {}
  const evidences = Array.isArray(t.evidences) ? t.evidences.filter((e) => e && typeof e === 'object').map(normalizeEvidence).slice(-TRAIT_LIMITS.maxEvidence) : []
  return { counts: { ...(t.counts && typeof t.counts === 'object' ? t.counts : {}) }, evidences, updatedAt: t.updatedAt || null }
}

/** 抓这一句里的证据：[{ kind, quote }]。 */
export function extractEvidence(text) {
  const s = String(text ?? '')
  const out = []
  for (const [kind, def] of Object.entries(KINDS)) {
    const m = def.re.exec(s)
    if (!m) continue
    const quote = `${m[0].trim()}`.slice(0, 24)
    if (!quote || quote.length < 3) continue
    out.push({ kind, quote })
  }
  return out.slice(0, 3)
}

/**
 * 观察 + 累加独立证据（同一 session × 同一天 × 同一 kind 只算 1 条独立证据）。
 * @param {object} raw
 * @param {string} userText
 * @param {number|string|Date} now
 * @param {{sessionId?: string}} opts
 */
export function observeTraits(raw, userText, now = Date.now(), opts = {}) {
  const t = ensureTraits(raw)
  const sessionId = String(opts.sessionId || 'default')
  const found = extractEvidence(userText)
  // 复盘来源：记忆命中引用（recall 命中的 claim/episode 文本）也喂成证据，独立键与当日原话区分
  const extra = Array.isArray(opts.extraEvidence) ? opts.extraEvidence.slice(0, 3) : []
  if (extra.length) {
    for (const ev of extractEvidence(extra.map((x) => x.text || '').join(' '))) found.push(ev)
  }
  for (const ex of extra) {
    const kind = KINDS[ex.kind] ? ex.kind : 'fact'
    const quote = [...String(ex.quote || ex.text || '')].slice(0, 24).join('').trim()
    if (quote.length < 3) continue
    found.push({ kind, quote, source: 'recall', recallId: String(ex.id || '') })
  }
  for (const ev of found) {
    const key = `${ev.kind}:${ev.quote}`
    const indep = ev.source === 'recall'
      ? `${sessionId}|${dayKey(now)}|recall:${ev.recallId || ev.quote}`
      : `${sessionId}|${dayKey(now)}|${ev.kind}`
    const exist = t.evidences.find((e) => e.key === key)
    if (exist) {
      if (!exist.indepKeys.includes(indep)) { exist.indepKeys.push(indep); exist.hits = exist.indepKeys.length; exist.lastAt = nowIso(now); exist.weight = 1; if (exist.state === 'tentative') exist.state = 'tentative' }
    } else {
      t.evidences.push({ id: key, key, kind: ev.kind, label: KINDS[ev.kind].label, quote: ev.quote, hits: 1, indepKeys: [indep], weight: 1, state: 'tentative', refutedBy: null, conflictWith: null, at: nowIso(now), lastAt: nowIso(now), confirmedAt: null })
    }
    t.evidences = t.evidences.slice(-TRAIT_LIMITS.maxEvidence)
  }
  for (const e of t.evidences) {
    e.hits = Math.max(e.indepKeys.length, e.hits)
    if (e.state !== 'retired' && e.hits >= TRAIT_LIMITS.minIndependent) e.state = 'durable'
  }
  t.counts = {}
  for (const e of t.evidences) if (e.state !== 'retired') t.counts[e.kind] = (t.counts[e.kind] || 0) + 1
  t.updatedAt = nowIso(now)
  return t
}

/** 衰老与限额：30 天权重 −10%、90 天 durable 退 tentative、tentative 14 天 retired、durable 上限 12 条。 */
export function ageTraits(raw, now = Date.now()) {
  const t = ensureTraits(raw)
  const nowMs = toMs(now)
  let changed = 0
  for (const e of t.evidences) {
    if (e.state === 'retired') continue
    const idle = Math.max(0, (nowMs - Date.parse(e.lastAt)) / 86400000)
    const w = clamp(1 - TRAIT_LIMITS.decayRate * Math.floor(idle / TRAIT_LIMITS.decayAfterDays), TRAIT_LIMITS.minWeight, 1)
    if (r3(w) !== r3(e.weight)) { e.weight = r3(w); changed++ }
    if (e.state === 'durable' && idle > TRAIT_LIMITS.durableToTentativeDays) { e.state = 'tentative'; changed++ }
    else if (e.state === 'tentative' && idle > TRAIT_LIMITS.tentativeToRetiredDays && e.hits < TRAIT_LIMITS.minIndependent) { e.state = 'retired'; changed++ }
  }
  // durable 上限 12：超出按 hits × weight × recency 保留强的，弱的 retired
  const durable = t.evidences.filter((e) => e.state === 'durable').sort((a, b) => strength(b, nowMs) - strength(a, nowMs))
  if (durable.length > TRAIT_LIMITS.maxDurable) {
    for (const e of durable.slice(TRAIT_LIMITS.maxDurable)) { e.state = 'retired'; e.refutedBy = e.refutedBy || 'cap'; changed++ }
  }
  if (changed) t.updatedAt = nowIso(now)
  return t
}

/** 候选性格：独立证据 hits ≥ 3 且未 retired；置信 = hits / (hits + 2)。 */
export function traitCandidates(raw, now = null) {
  const t = now ? ageTraits(raw, now) : ensureTraits(raw)
  return t.evidences
    .filter((e) => e.hits >= TRAIT_LIMITS.minIndependent && e.state !== 'retired')
    .map((e) => ({ id: e.id, kind: e.kind, label: e.label, quote: e.quote, hits: e.hits, confidence: r3(clamp(e.hits / (e.hits + 2), 0, 1)), state: e.state, weight: e.weight, refutedBy: e.refutedBy }))
    .sort((a, b) => b.confidence - a.confidence)
}

/** 列出全部证据（面板/路由用；含 retired）。 */
export function listTraits(raw, now = null) {
  const t = now ? ageTraits(raw, now) : ensureTraits(raw)
  return t.evidences.map((e) => ({ id: e.id, kind: e.kind, label: e.label, quote: e.quote, hits: e.hits, confidence: r3(clamp(e.hits / (e.hits + 2), 0, 1)), state: e.state, weight: e.weight, refutedBy: e.refutedBy, conflictWith: e.conflictWith, confirmedAt: e.confirmedAt, lastAt: e.lastAt }))
    .sort((a, b) => b.hits - a.hits)
}

function findEvidence(t, key) {
  const k = String(key || '')
  return t.evidences.find((e) => e.id === k || e.key === k)
}

/** 人工确认：清 refutedBy、重置计时、置 durable。 */
export function confirmTrait(raw, key, now = Date.now()) {
  const t = ensureTraits(raw)
  const e = findEvidence(t, key)
  if (!e) return { traits: t, ok: false }
  e.state = 'durable'
  e.refutedBy = null
  e.confirmedAt = nowIso(now)
  e.lastAt = nowIso(now)
  e.weight = 1
  t.updatedAt = nowIso(now)
  return { traits: t, ok: true, evidence: e }
}

/** 否决：写 refutedBy 原因 + retired，默认不再注入与候选。 */
export function refuteTrait(raw, key, reason = '用户否决', now = Date.now(), opts = {}) {
  const t = ensureTraits(raw)
  const e = findEvidence(t, key)
  if (!e) return { traits: t, ok: false }
  e.state = 'retired'
  e.refutedBy = String(reason || '用户否决').slice(0, 40)
  // 反向证据不删：写 refutedBy + conflictWith（默认指向自身 key；跨条冲突可传 otherKey）
  e.conflictWith = String(opts.otherKey || e.key).slice(0, 80)
  t.updatedAt = nowIso(now)
  return { traits: t, ok: true, evidence: e }
}

/** 直接记一条人工/工具给的证据（对应可选 living_trait_note，默认不暴露）。 */
export function noteTrait(raw, note, now = Date.now(), opts = {}) {
  const t = ensureTraits(raw)
  const kind = KINDS[note?.kind] ? note.kind : 'fact'
  const quote = [...String(note?.quote ?? '')].slice(0, 24).join('').trim()
  if (!quote) return { traits: t, ok: false }
  const key = `${kind}:${quote}`
  const indep = `${String(opts.sessionId || 'default')}|${dayKey(now)}|${kind}`
  const exist = t.evidences.find((e) => e.key === key)
  if (exist) {
    if (!exist.indepKeys.includes(indep)) { exist.indepKeys.push(indep); exist.hits = exist.indepKeys.length; exist.lastAt = nowIso(now) }
  } else {
    t.evidences.push({ id: key, key, kind, label: KINDS[kind].label, quote, hits: 1, indepKeys: [indep], weight: 1, state: 'tentative', refutedBy: null, conflictWith: null, at: nowIso(now), lastAt: nowIso(now), confirmedAt: null })
  }
  for (const e of t.evidences) { e.hits = Math.max(e.indepKeys.length, e.hits); if (e.state !== 'retired' && e.hits >= TRAIT_LIMITS.minIndependent) e.state = 'durable' }
  t.updatedAt = nowIso(now)
  return { traits: t, ok: true }
}

/** 注入（≤30 字，默认关）：只取 durable 前 3 条拼接裁剪。 */
export function formatTraitsLine(raw, now = null) {
  const t = now ? ageTraits(raw, now) : ensureTraits(raw)
  const nowMs = toMs(now)
  const list = t.evidences.filter((e) => e.hits >= TRAIT_LIMITS.minIndependent && e.state === 'durable').sort((a, b) => strength(b, nowMs) - strength(a, nowMs)).slice(0, 3)
  if (!list.length) return ''
  const say = (c) => (c.kind === 'like' ? `喜欢${c.quote}` : c.kind === 'dislike' ? `反感${c.quote}` : c.kind === 'boundary' ? `别碰${c.quote}` : c.quote)
  const body = list.map(say).join('；')
  return `【了解】${body}`.slice(0, 30)
}

export { KINDS as TRAIT_KINDS }