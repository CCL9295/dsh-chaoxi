/**
 * dsh-chaoxi · 自研统一记忆 recall（纯函数 + 纯本地、零模型调用为主）
 * 两域：角色记忆（character，每会话，claims/episodes/archive）与工作记忆（work，全局，事实/决定/任务/交付物/项目）。
 * 吸收市面记忆插件（prime-memory / mem0 / MemGPT 思路）后净室自研：
 *   - 分层：L0 原始片段（episodes/captures）→ L1 原子记录（claims/work）→ L2 场景分组（scene）→ L3 画像摘要；
 *   - 写入：规则抽取 + 同键合并升置信 + 同 object 反谓词取代 + 去重 + 每日自动写入上限 + 显式 remember 不占额度；
 *   - 检索：中文二元组/英文词重叠 + IDF 加权（工作域）+ 新鲜度 + 重要度 + 置信度；命中才注入；
 *   - 维护：30 天压缩/降权、90 天归档；重要条目不衰减不归档；
 *   - 导入：一次性解析 prime-memory 的 records/*.jsonl（只读，不改源文件），写入 work 域。
 * 文件：~/.dsh/living/memory/<sessionId>.json（角色）与 work-memory.json（工作），由宿主读写。
 */

export const MEMORY_VERSION = 2
const DAY = 86400000

const STOP = new Set('的了是我你他她它在有和就不人都一也吧呢啊呀嘛哦这那要会能可很还个么什怎样吗'.split(''))
const STOP_WORDS = new Set(['the', 'and', 'for', 'you', 'are', 'was', 'this', 'that', 'with', 'have', 'not', 'but', 'what', 'how', 'can', 'your', 'its', 'it'])

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
function r3(v) { return Math.round(v * 1000) / 1000 }
function clip(s, n) { const a = [...String(s ?? '')]; return a.length <= n ? a.join('') : `${a.slice(0, n).join('')}…` }
function toMs(now) { return typeof now === 'number' ? now : (now instanceof Date ? now.getTime() : Date.parse(now) || Date.now()) }
function iso(now) { return new Date(toMs(now)).toISOString() }
let seq = 0
function newId(prefix, now) { seq = (seq + 1) % 46656; return `${prefix}_${toMs(now).toString(36)}${seq.toString(36).padStart(3, '0')}` }

export function createMemory(now = Date.now()) {
  return { version: MEMORY_VERSION, claims: [], episodes: [], archive: [], stats: { added: 0, hits: 0, injected: 0 }, updatedAt: iso(now) }
}

export function normalizeMemory(raw) {
  const m = raw && typeof raw === 'object' ? raw : {}
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])
  const metaOf = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
  return {
    version: MEMORY_VERSION,
    domain: m.domain === 'work' ? 'work' : 'character',
    claims: arr(m.claims).map((c) => ({
      id: typeof c.id === 'string' ? c.id : newId('c', Date.now()),
      predicate: typeof c.predicate === 'string' ? c.predicate : 'fact',
      category: typeof c.category === 'string' ? c.category : (typeof c.predicate === 'string' ? c.predicate : 'fact'),
      scope: c.scope === 'work' ? 'work' : 'character',
      object: typeof c.object === 'string' ? c.object : '',
      text: String(c.text ?? ''),
      key: typeof c.key === 'string' ? c.key : `${c.predicate || 'fact'}:${c.object || c.text || ''}`,
      confidence: Number.isFinite(Number(c.confidence)) ? clamp(Number(c.confidence), 0, 1) : 0.6,
      importance: Number.isFinite(Number(c.importance)) ? clamp(Number(c.importance), 0, 1) : 0.5,
      important: c.important === true,
      at: c.at || iso(Date.now()),
      lastAt: c.lastAt || c.at || iso(Date.now()),
      hits: Number.isFinite(Number(c.hits)) ? Number(c.hits) : 0,
      decayedAt: c.decayedAt || null,
      source: typeof c.source === 'string' ? c.source : 'user_said',
      validTo: c.validTo || null,
      supersededBy: c.supersededBy || null,
      scene: typeof c.scene === 'string' ? c.scene : '',
      meta: metaOf(c.meta),
    })),
    episodes: arr(m.episodes).map((e) => ({
      id: typeof e.id === 'string' ? e.id : newId('e', Date.now()),
      scope: e.scope === 'work' ? 'work' : 'character',
      text: String(e.text ?? ''),
      at: e.at || iso(Date.now()),
      importance: Number.isFinite(Number(e.importance)) ? clamp(Number(e.importance), 0, 1) : 0.4,
      hits: Number.isFinite(Number(e.hits)) ? Number(e.hits) : 0,
      compressed: e.compressed === true,
      source: typeof e.source === 'string' ? e.source : 'user_said',
      refId: typeof e.refId === 'string' ? e.refId : '',
      scene: typeof e.scene === 'string' ? e.scene : '',
      meta: metaOf(e.meta),
    })),
    archive: arr(m.archive).map((a) => ({ id: String(a.id || newId('a', Date.now())), text: String(a.text || ''), at: a.at || iso(Date.now()), archivedAt: a.archivedAt || iso(Date.now()) })),
    stats: { added: 0, hits: 0, injected: 0, ...(m.stats && typeof m.stats === 'object' ? m.stats : {}) },
    audit: arr(m.audit).slice(-60),
    updatedAt: m.updatedAt || iso(Date.now()),
  }
}

/** 工作记忆根：全局单文件，与角色记忆隔离但共用同一套检索/衰老/取代函数。 */
export function createWorkMemory(now = Date.now()) {
  const m = createMemory(now)
  m.domain = 'work'
  return m
}

/** 文本 → 检索词元（中文二元组去停用字 + 英文/数字词）。 */
export function tokenize(text) {
  const s = String(text ?? '').toLowerCase()
  const out = new Set()
  const runs = s.match(/[\u4e00-\u9fff]+/g) || []
  for (const run of runs) {
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i], b = run[i + 1]
      if (STOP.has(a) && STOP.has(b)) continue
      if (STOP.has(a) || STOP.has(b)) continue
      out.add(a + b)
    }
  }
  for (const w of s.match(/[a-z0-9_]{2,}/g) || []) {
    if (!STOP_WORDS.has(w)) out.add(w)
  }
  return out
}

function freshness(isoTime, now, halfLifeDays) {
  const at = Date.parse(isoTime)
  if (!Number.isFinite(at)) return 0.5
  const days = Math.max(0, (toMs(now) - at) / DAY)
  return r3(Math.exp(-days / halfLifeDays))
}

/**
 * 检索：返回按分数降序的命中 [{ kind, scope, category, id, text, score, importance, important, at }]。
 * opts.scope = 'character' | 'work' 可限定域；opts.enhanced=true 启用 IDF/类别/重要加权（工作域默认开）。
 * @param {object} mem
 * @param {string} query 用户这句话
 * @param {{now?:number, max?:number, threshold?:number, scope?:string, enhanced?:boolean}} opts
 */
export function search(mem, query, opts = {}) {
  const m = normalizeMemory(mem || {})
  const now = opts.now ?? Date.now()
  const max = opts.max ?? 6
  const threshold = opts.threshold ?? 0.25
  const scope = opts.scope === 'work' || opts.scope === 'character' ? opts.scope : ''
  const enhanced = opts.enhanced === true || scope === 'work' || m.domain === 'work'
  const q = tokenize(query)
  if (!q.size) return []
  const docs = []
  for (const c of m.claims) { if (c.supersededBy) continue; docs.push({ type: 'claim', rec: c, text: `${c.category || ''} ${c.text} ${c.object} ${c.scene || ''}` }) }
  for (const e of m.episodes) docs.push({ type: 'episode', rec: e, text: e.text })
  const tokenized = docs.map((d) => ({ d, toks: tokenize(d.text) }))
  const df = new Map()
  for (const { toks } of tokenized) for (const tok of toks) if (q.has(tok)) df.set(tok, (df.get(tok) || 0) + 1)
  const N = Math.max(1, tokenized.length)
  let qWeight = 0
  for (const tok of q) qWeight += Math.log(1 + N / (1 + (df.get(tok) || 0)))
  const scoreDoc = (text, importance, at, halfLife, confidence = 0.6, important = false) => {
    const t = tokenize(text)
    if (!t.size) return 0
    let matched = 0
    let idfMatched = 0
    for (const tok of q) {
      if (t.has(tok)) {
        matched += 1
        idfMatched += Math.log(1 + N / (1 + (df.get(tok) || 0)))
      }
    }
    if (!matched) return 0
    const ratio = matched / Math.min(8, q.size)
    const fresh = freshness(at, now, halfLife)
    if (!enhanced) {
      const s = 0.6 * ratio + 0.2 * fresh + 0.2 * importance
      return { score: r3(s), matched }
    }
    const idfRatio = qWeight > 0 ? idfMatched / qWeight : 0
    const qLower = String(query ?? '').toLowerCase()
    const tLower = String(text ?? '').toLowerCase()
    const exact = tLower.includes(qLower.trim()) && qLower.trim().length >= 2 ? 0.06 : 0
    const s = 0.46 * ratio + 0.24 * idfRatio + 0.10 * fresh + 0.10 * importance + 0.05 * confidence + (important ? 0.05 : 0) + exact
    return { score: r3(Math.min(1, s)), matched }
  }
  const hits = []
  for (const { d } of tokenized) {
    if (scope && d.rec.scope !== scope) continue
    const { type, rec } = d
    if (type === 'claim') {
      const c = rec
      const sc = scoreDoc(`${c.category || ''} ${c.text} ${c.object} ${c.scene || ''}`, c.importance, c.lastAt || c.at, 30, c.confidence, c.important)
      if (sc && sc.score >= threshold) hits.push({ kind: 'claim', scope: c.scope || 'character', category: c.category || c.predicate, id: c.id, text: c.text, score: sc.score, importance: c.importance, important: c.important, at: c.lastAt || c.at, scene: c.scene || '' })
    } else {
      const e = rec
      const sc = scoreDoc(e.text, e.importance, e.at, 7, 0.6, e.importance >= 0.75)
      const mult = e.compressed ? 0.8 : 1
      if (sc && sc.score * mult >= threshold) hits.push({ kind: 'episode', scope: e.scope || 'character', category: 'episode', id: e.id, text: e.text, score: r3(sc.score * mult), importance: e.importance, important: false, at: e.at, scene: e.scene || '' })
    }
  }
  hits.sort((a, b) => b.score - a.score)
  return hits.slice(0, max)
}

/** 工作记忆类别中文名。 */
export const WORK_TYPES = Object.freeze({ fact: '事实', decision: '决定', task: '任务', deliverable: '交付物', project: '项目', preference: '偏好', constraint: '约束' })

function formatLine(h) {
  if (h.scope === 'work') {
    const label = WORK_TYPES[h.category] || h.category || '记录'
    return `· [${label}] ${clip(h.text, 70)}${h.scene ? `（${clip(h.scene, 16)}）` : ''}${h.important ? '（重要）' : ''}`
  }
  return `· ${clip(h.text, 60)}${h.important ? '（重要）' : ''}`
}

/** 命中 → 注入文本（默认 ≤800 字，按条裁剪）。单域角色保持【记忆】；工作域【工作记忆】；双域分段并共享预算。 */
export function formatRecall(hits, cap = 800) {
  const list = Array.isArray(hits) ? hits.filter((h) => h && h.text) : []
  if (!list.length) return ''
  const limit = Number.isFinite(Number(cap)) ? Math.max(0, Number(cap)) : 800
  if (limit <= 0) return ''
  const charHits = list.filter((h) => h.scope !== 'work')
  const workHits = list.filter((h) => h.scope === 'work')
  const build = (title, arr, budget) => {
    if (!arr.length || budget <= 2) return ''
    const head = `${title}\n`
    let out = head
    for (const h of arr) {
      const next = `${out}${formatLine(h)}\n`
      if ([...next].length > budget) break
      out = next
    }
    out = out.replace(/\n+$/, '')
    if ([...out].length <= budget) return out
    return `${[...out].slice(0, Math.max(0, budget - 1)).join('')}…`
  }
  if (!workHits.length) return build('【记忆】', charHits, limit)
  if (!charHits.length) return build('【工作记忆】', workHits, limit)
  const charBudget = Math.floor(limit * 0.5)
  const workBudget = limit - charBudget - 1
  const a = build('【记忆】', charHits, charBudget)
  const b = build('【工作记忆】', workHits, workBudget)
  const out = [a, b].filter(Boolean).join('\n')
  if ([...out].length <= limit) return out
  return `${[...out].slice(0, Math.max(0, limit - 1)).join('')}…`
}

/** 命中 → 记忆暗涌（微奖励，0.2–0.45，重要 +0.1）。 */
export function nudgeOf(hit) {
  const imp = Number(hit?.importance)
  const base = clamp(0.2 + 0.15 * (Number.isFinite(imp) ? imp : 0.4) + (hit?.important ? 0.1 : 0), 0, 0.45)
  return { oxytocin: r3(base), dopamine: r3(base) }
}

/** 置信度基线：亲口说 0.9 / 观察 0.45 / 推断 0.4 / 导入 0.7 / 她的回复 0.55。 */
export const SOURCE_CONFIDENCE = Object.freeze({ user_said: 0.9, observed: 0.45, inferred: 0.4, imported: 0.7, assistant_said: 0.55 })
export const DAILY_WRITES = 8

function auditOf(m, action, rec, now) {
  m.audit = [...(Array.isArray(m.audit) ? m.audit : []), { at: iso(now), action, id: rec?.id || '', scope: rec?.scope || m.domain || 'character', type: rec?.category || rec?.predicate || '' }].slice(-60)
  return m
}

/**
 * 加入一条陈述。
 * - 同一 object 的相反 predicate（like ↔ dislike）：旧陈述写 validTo + supersededBy 退场（不删、默认不召回、可纠正）；
 * - 同 key 的旧陈述：合并并升置信（+0.05，封顶 1）；传 forceNew 时跳过合并，用于纠正并让旧条退场；
 * - 新陈述的置信度按 source：user_said 0.9 / observed 0.45 / inferred 0.4；
 * - 扩展：category/scope/scene/meta/source/extraConfidence，用于统一记忆的工作域记录。
 */
export function addClaim(mem, { text, predicate = 'fact', object = '', importance = 0.5, important = false, source = 'user_said', now = Date.now(), category = '', scope = '', scene = '', meta = {}, confidence = null, forceNew = false }) {
  const m = normalizeMemory(mem || {})
  const body = [...String(text || '').trim()].slice(0, 240).join('')
  if (!body) return { mem: m, claim: null, superseded: [] }
  const obj = String(object || '').trim()
  const key = `${predicate}:${obj || body}`
  const newIdVal = newId('c', now)
  const sc = scope === 'work' ? 'work' : (m.domain === 'work' ? 'work' : 'character')
  const cat = category || predicate || 'fact'
  const superseded = []
  // 同一 object 的相反 predicate（like ↔ dislike）→ 旧的写 validTo / supersededBy 退场（保留可纠正）
  if (obj) {
    for (const c of m.claims) {
      if (c.supersededBy) continue
      if (c.object === obj && c.predicate !== predicate && ((c.predicate === 'like' && predicate === 'dislike') || (c.predicate === 'dislike' && predicate === 'like'))) {
        c.validTo = iso(now)
        c.supersededBy = newIdVal
        superseded.push(c.id)
      }
    }
  }
  const exist = forceNew ? null : m.claims.find((c) => c.key === key && !c.supersededBy)
  if (exist) {
    exist.confidence = r3(Math.min(1, exist.confidence + 0.05))
    exist.importance = r3(Math.max(exist.importance, importance))
    exist.important = exist.important || important
    exist.text = body
    exist.lastAt = iso(now)
    if (scene) exist.scene = scene
    if (meta && Object.keys(meta).length) exist.meta = { ...exist.meta, ...meta }
    m.updatedAt = iso(now)
    auditOf(m, 'merge', exist, now)
    return { mem: m, claim: exist, superseded }
  }
  const conf = confidence != null && Number.isFinite(Number(confidence)) ? clamp(Number(confidence), 0, 1) : (SOURCE_CONFIDENCE[source] ?? SOURCE_CONFIDENCE.user_said)
  const claim = { id: newIdVal, predicate, category: cat, scope: sc, object: obj, text: body, key, confidence: conf, importance: clamp(Number(importance) || 0.5, 0, 1), important: important === true, at: iso(now), lastAt: iso(now), hits: 0, decayedAt: null, source, validTo: null, supersededBy: null, scene: String(scene || ''), meta: meta && typeof meta === 'object' ? meta : {} }
  m.claims.push(claim)
  m.stats.added += 1
  m.updatedAt = iso(now)
  auditOf(m, 'add', claim, now)
  return { mem: m, claim, superseded }
}

function localDay(now) {
  const d = new Date(toMs(now))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 今日自动写入还剩几条（默认每日上限 8 条，可调；显式「记住」/ 面板添加不占额度）。 */
export function dailyWritesLeft(mem, now = Date.now(), limit = DAILY_WRITES) {
  const m = normalizeMemory(mem || {})
  if (m.stats.writeDay !== localDay(now)) return limit
  return Math.max(0, limit - (Number(m.stats.writes) || 0))
}

/** 记一次自动写入（用于每日上限统计）。 */
export function bumpDailyWrites(mem, now = Date.now(), n = 1) {
  const m = normalizeMemory(mem || {})
  const day = localDay(now)
  if (m.stats.writeDay !== day) { m.stats.writeDay = day; m.stats.writes = 0 }
  m.stats.writes = (Number(m.stats.writes) || 0) + Math.max(0, n)
  return m
}

export function addEpisode(mem, { text, importance = 0.4, now = Date.now(), scope = '', source = 'user_said', refId = '', scene = '', meta = {} }) {
  const m = normalizeMemory(mem || {})
  const body = clip(String(text || '').trim(), 140)
  if (!body) return { mem: m, episode: null }
  if (refId && m.episodes.some((e) => e.refId === refId)) return { mem: m, episode: m.episodes.find((e) => e.refId === refId) }
  // 24h 内相同文本不重复记
  const dup = m.episodes.find((e) => e.text === body && toMs(now) - Date.parse(e.at) < DAY)
  if (dup) return { mem: m, episode: dup }
  const sc = scope === 'work' ? 'work' : (m.domain === 'work' ? 'work' : 'character')
  const episode = { id: newId('e', now), scope: sc, text: body, at: iso(now), importance: clamp(Number(importance) || 0.4, 0, 1), hits: 0, compressed: false, source, refId: String(refId || ''), scene: String(scene || ''), meta: meta && typeof meta === 'object' ? meta : {} }
  m.episodes = [...m.episodes, episode].slice(-120)
  m.stats.added += 1
  m.updatedAt = iso(now)
  auditOf(m, 'episode', episode, now)
  return { mem: m, episode }
}

export function markHit(mem, hits, { injected = false } = {}) {
  const m = normalizeMemory(mem || {})
  m.stats.hits += 1
  if (injected) m.stats.injected += 1
  for (const h of hits || []) {
    if (h.kind === 'claim') { const c = m.claims.find((x) => x.id === h.id); if (c) { c.hits += 1; c.lastAt = h.at || c.lastAt } }
    else { const e = m.episodes.find((x) => x.id === h.id); if (e) e.hits += 1 }
  }
  return m
}

export function forget(mem, id) {
  const m = normalizeMemory(mem || {})
  const had = m.claims.some((c) => c.id === id) || m.episodes.some((e) => e.id === id) || m.archive.some((a) => a.id === id)
  m.claims = m.claims.filter((c) => c.id !== id)
  m.episodes = m.episodes.filter((e) => e.id !== id)
  m.archive = m.archive.filter((a) => a.id !== id)
  return { mem: m, removed: had }
}

/** 衰老：30 天没用 → episodes 压成卡片 / claims 降权；90 天 → 进 archive 不再检索。 */
export function ageMemory(mem, now = Date.now()) {
  const m = normalizeMemory(mem || {})
  const nowMs = toMs(now)
  let compressed = 0, archived = 0
  const keepEps = []
  for (const e of m.episodes) {
    const age = (nowMs - Date.parse(e.at)) / DAY
    if (age > 90) { m.archive.push({ id: e.id, text: clip(e.text, 40), at: e.at, archivedAt: iso(now) }); archived++; continue }
    if (age > 30 && !e.compressed) { e.text = `【旧事】${clip(e.text, 16)}`; e.compressed = true; e.importance = r3(e.importance * 0.6); compressed++ }
    keepEps.push(e)
  }
  m.episodes = keepEps
  const keepClaims = []
  for (const c of m.claims) {
    const age = (nowMs - Date.parse(c.lastAt || c.at)) / DAY
    if (age > 30 && !c.decayedAt && !c.important) { c.confidence = r3(Math.max(0.2, c.confidence - 0.1)); c.decayedAt = iso(now) }
    if (age > 90 && c.confidence <= 0.2 && !c.important) { m.archive.push({ id: c.id, text: clip(c.text, 40), at: c.at, archivedAt: iso(now) }); archived++; continue }
    keepClaims.push(c)
  }
  m.claims = keepClaims
  m.archive = m.archive.slice(-200)
  if (compressed || archived) m.updatedAt = iso(now)
  return { mem: m, compressed, archived }
}

const CLAIM_PATTERNS = [
  { re: /(?:记住|记一下|别忘了|你要记得|帮我记住)[：:，,\s]*(.{2,60})/, predicate: 'note', important: true, importance: 0.85, explicit: true },
  { re: /我(?:叫|的名字叫|名字是)([^\s，。,.!?！？]{1,12})/, predicate: 'name', importance: 0.9, important: true },
  { re: /我(?:今年)?(\d{1,2})岁/, predicate: 'age', importance: 0.7 },
  { re: /我(?:的)?生日(?:是|在)?([^\s，。,.!?！？]{2,10})/, predicate: 'birthday', importance: 0.8 },
  { re: /我(?:现在)?(?:住|住在|家在)([^\s，。,.!?！？]{2,12})/, predicate: 'live', importance: 0.6 },
  { re: /我(?:在)([^\s，。,.!?！？]{2,16})(?:工作|上班|上学|读书)/, predicate: 'work', importance: 0.6 },
  { re: /我(?:很|超|最|特别)?(?:喜欢|爱|偏爱)([^\s，。,.!?！？]{1,16})/, predicate: 'like', importance: 0.55 },
  { re: /我(?:不喜欢|讨厌|受不了|最烦)([^\s，。,.!?！？]{1,16})/, predicate: 'dislike', importance: 0.55 },
  { re: /我(?:养了|有一只|有只)([^\s，。,.!?！？]{1,10})/, predicate: 'pet', importance: 0.5 },
]

/** 从用户文本里抽显式陈述（规则，零模型）。 */
export function extractClaims(text, now = Date.now()) {
  const s = String(text ?? '')
  const out = []
  for (const p of CLAIM_PATTERNS) {
    const m = p.re.exec(s)
    if (!m) continue
    const val = String(m[1] || '').trim()
    if (!val) continue
    const obj = p.predicate === 'note' ? '' : val
    const stmt = p.explicit ? `对方让你记住：${val}` : `对方说：${m[0].trim()}`
    out.push({ text: clip(stmt, 60), predicate: p.predicate, object: obj, importance: p.importance ?? 0.5, important: p.important === true })
  }
  return out.slice(0, 4)
}

/** 值得记为「经历」的一轮：够长或有情绪/事件词。 */
export function salientEpisode(text) {
  const s = String(text ?? '').trim()
  if (s.length < 12) return null
  const snap = /今天|昨天|刚才|刚刚|刚才|发生|然后|后来|去了|吃了|看了|见了|买了|决定了|搬|换了|考试|面试|出差|旅行|旅游|生日|纪念日|吵架|和好|表白|分手|生病|医院|加班|开工|毕业|入职|离职|结婚|约会|一起/.test(s)
  return snap ? s : null
}

export function memorySummary(mem) {
  const m = normalizeMemory(mem || {})
  return { claims: m.claims.length, episodes: m.episodes.length, archive: m.archive.length, stats: m.stats, updatedAt: m.updatedAt, domain: m.domain }
}

// ── 工作记忆（自研吸收 prime-memory 的精华，不桥接）──────────────────────────

const WORK_PATTERNS = [
  { type: 'decision', re: /(?:决定了?|统一(?:用|成|改|为)|改用|改成|以后(?:都)?(?:用|走|改)|后面(?:都)?用|约定|规范是|必须用|不要用|禁用|改用)[^。！？!?\n]{2,60}/g, importance: 0.72, important: true },
  { type: 'task', re: /(?:待办|TODO|todo|下一步|还需要?|要改|得改|需要(?:改|修|补|做|加|接)|记得(?:改|修|补|做|处理)|还没(?:做|改|修|完))[^。！？!?\n]{1,60}/g, importance: 0.62 },
  { type: 'deliverable', re: /(?:已完成|完成了|已修复|修好了|已加上|已实现|实现了|新增了|提交了|做好了|搞定了|已生成|通过了)[^。！？!?\n]{2,60}/g, importance: 0.62 },
  { type: 'project', re: /(?:项目|仓库|插件|包|模块)[^。！？!?\n]{0,18}(?:在|叫|是|位于|路径)[^。！？!?\n]{1,50}/g, importance: 0.6 },
  { type: 'fact', re: /(?:配置|依赖|路由|接口|文件|路径|命令|端口|版本)[^。！？!?\n]{2,60}/g, importance: 0.52 },
  { type: 'preference', re: /(?:记住|以后不要|别再|我喜欢|我习惯|我偏好|我不喜欢)[^。！？!?\n]{1,50}/g, importance: 0.66, important: false },
]

/** 从一段文字抽工作记忆候选（规则，零模型）：决定/任务/交付物/项目/事实/偏好，最多 3 条。 */
export function extractWorkMemory(text, opts = {}) {
  const s = String(text ?? '').trim()
  if (!s || s.length < 6) return []
  const scene = String(opts.scene || '').trim()
  const out = []
  const seen = new Set()
  const pushRec = (type, raw, importance, important) => {
    let body = String(raw || '').replace(/\s+/g, ' ').trim().replace(/[，,。.;；:：]+$/g, '')
    if (body.length < 4) return
    body = clip(body, 120)
    const key = `${type}:${body}`
    if (seen.has(key)) return
    seen.add(key)
    out.push({ type, category: type, predicate: `work_${type}`, text: body, importance: importance ?? 0.55, important: important === true, scene })
  }
  const explicit = /(?:记住|记一下|别忘了)[：:，,\s]*(.{2,80})/.exec(s)
  if (explicit) pushRec('preference', `对方要求记住：${explicit[1].trim()}`, 0.85, true)
  for (const p of WORK_PATTERNS) {
    p.re.lastIndex = 0
    let m
    while ((m = p.re.exec(s))) {
      pushRec(p.type, m[0], p.importance, p.important || p.type === 'decision')
      if (out.length >= 3) break
    }
    if (out.length >= 3) break
  }
  return out.slice(0, 3)
}

/** 写入一条工作记录（按类型+文本同键合并；同文本不同类型可并存）。 */
export function addWorkRecord(mem, { type = 'fact', text, important = false, importance = 0.55, source = 'user_said', now = Date.now(), scene = '', meta = {}, confidence = null, name = '' }) {
  const cat = WORK_TYPES[type] ? type : 'fact'
  const body = clip(String(text || '').trim(), 240)
  if (!body) return { mem: normalizeMemory(mem || {}), claim: null }
  const obj = String(name || '').trim()
  return addClaim(mem, {
    text: body, predicate: `work_${cat}`, object: obj, category: cat, scope: 'work',
    importance: cat === 'decision' || important ? Math.max(0.7, Number(importance) || 0.55) : importance,
    important: important === true || cat === 'decision', source, now, scene, meta, confidence,
  })
}

/** 工作记忆摘要：按类别/场景分组 + 最近更新，用于面板与注入前画像。 */
export function workSummary(mem) {
  const m = normalizeMemory(mem || {})
  const active = m.claims.filter((c) => !c.supersededBy)
  const byType = {}
  const scenes = {}
  for (const c of active) {
    const cat = c.category || 'fact'
    byType[cat] = (byType[cat] || 0) + 1
    if (c.scene) scenes[c.scene] = (scenes[c.scene] || 0) + 1
  }
  const recent = active.slice().sort((a, b) => Date.parse(b.lastAt || b.at) - Date.parse(a.lastAt || a.at)).slice(0, 5).map((c) => ({ id: c.id, type: c.category || 'fact', text: c.text, scene: c.scene || '', at: c.lastAt || c.at }))
  return { total: active.length, superseded: m.claims.length - active.length, episodes: m.episodes.length, archive: m.archive.length, byType, scenes, recent, stats: m.stats, updatedAt: m.updatedAt }
}

/** 一次性导入解析：prime-memory 的 records/*.jsonl 文本 → 工作记录数组（纯函数，不改源数据）。 */
export function parsePrimeRecords(jsonlText, { sourcePath = '' } = {}) {
  const out = []
  const map = {
    decision: 'decision', decisions: 'decision', architecture: 'decision', rule: 'constraint', constraint: 'constraint', convention: 'decision',
    task: 'task', todo: 'task', plan: 'task', next: 'task', deliverable: 'deliverable', artifact: 'deliverable', output: 'deliverable',
    project: 'project', repo: 'project', preference: 'preference', preference_note: 'preference', fact: 'fact', knowledge: 'fact', note: 'fact', work_object: 'fact',
  }
  const lines = String(jsonlText ?? '').split(/\r?\n/)
  for (const line of lines) {
    const s = line.trim()
    if (!s) continue
    let rec
    try { rec = JSON.parse(s) } catch { continue }
    if (!rec || typeof rec !== 'object') continue
    const rawType = String(rec.type || rec.category || rec.family || rec.metadata?.type || 'fact').toLowerCase()
    const type = map[rawType] || 'fact'
    const name = typeof rec.name === 'string' ? rec.name.trim() : ''
    const content = String(rec.content ?? rec.text ?? rec.value ?? '').trim()
    if (!name && !content) continue
    const text = name && content && !content.startsWith(name) ? `${name}：${content}` : (content || name)
    const pri = String(rec.priority || rec.metadata?.priority || '').toLowerCase()
    const important = pri === 'high' || pri === 'critical' || pri === 'p0' || rec.important === true || type === 'decision'
    const meta = { ...(rec.metadata && typeof rec.metadata === 'object' ? rec.metadata : {}), primeId: rec.id || '', family: rec.family || '', primeType: rec.type || '', tags: Array.isArray(rec.tags) ? rec.tags : [], useMode: rec.useMode || '', useWhen: rec.useWhen || '', sourcePath }
    out.push({
      type, text, name, important,
      importance: important ? 0.78 : (Number(rec.priority) || pri === 'medium' ? 0.55 : 0.5),
      at: rec.createdAt || rec.at || null, updatedAt: rec.updatedAt || null,
      scene: typeof rec.scope === 'string' ? rec.scope : '',
      meta, source: 'imported', confidence: 0.75,
    })
  }
  return out
}

/** 把解析出的 prime 记录合并进工作记忆（按 primeId 或类型+文本去重）。 */
export function importPrimeIntoMemory(mem, records, now = Date.now()) {
  let m = normalizeMemory(mem || createWorkMemory(now))
  if (m.domain !== 'work') m.domain = 'work'
  let added = 0, merged = 0, skipped = 0
  for (const r of records || []) {
    const pid = r.meta?.primeId ? String(r.meta.primeId) : ''
    const exists = m.claims.find((c) => !c.supersededBy && ((pid && c.meta?.primeId === pid) || (c.category === r.type && c.text === clip(r.text, 240))))
    if (exists) {
      exists.importance = Math.max(exists.importance, r.importance || 0.5)
      exists.important = exists.important || r.important === true
      exists.meta = { ...exists.meta, ...(r.meta || {}) }
      exists.lastAt = iso(now)
      merged += 1
      continue
    }
    const at = r.at && Number.isFinite(Date.parse(r.at)) ? Date.parse(r.at) : now
    const res = addWorkRecord(m, { type: r.type, text: r.text, name: r.name || '', important: r.important, importance: r.importance, source: 'imported', now: at, scene: r.scene || '', meta: r.meta || {}, confidence: r.confidence ?? 0.75 })
    if (res.claim) {
      if (r.updatedAt && Number.isFinite(Date.parse(r.updatedAt))) res.claim.lastAt = iso(Date.parse(r.updatedAt))
      m = res.mem
      added += 1
    } else skipped += 1
  }
  m.updatedAt = iso(now)
  auditOf(m, 'import-prime', { id: '', scope: 'work', category: 'import' }, now)
  return { mem: m, added, merged, skipped }
}

/** 公开记忆画像（L3）：工作域按类别计数 + 最近主题；角色域统计。 */
export function memoryProfile(charMem, workMem) {
  return { character: memorySummary(charMem), work: workSummary(workMem) }
}