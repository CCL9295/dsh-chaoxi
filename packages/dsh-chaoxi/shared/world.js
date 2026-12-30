/**
 * dsh-chaoxi · 世界层（纯函数 + 本地确定性，不调用模型）
 * 她有自己的日子：世界观设定（setting/places/people/arcs）+ 确定性独处日程（按当地时段模板生成，事件 id 幂等）。
 * 世界线在女友模式由 world.native 插件推进：新事件写入角色记忆 episodes（importance 0.35），并在注入里输出【她的世界】。
 */

export const WORLD_VERSION = 1
const DAY = 86400000
const SLOTS = [
  { slot: '07:40', kind: 'wake', phase: 'morning', period: '清晨' },
  { slot: '09:00', kind: 'focus', phase: 'am', period: '上午' },
  { slot: '12:10', kind: 'meal', phase: 'noon', period: '午饭' },
  { slot: '15:30', kind: 'outing', phase: 'pm', period: '午后' },
  { slot: '19:00', kind: 'meal', phase: 'evening', period: '傍晚' },
  { slot: '22:30', kind: 'rest', phase: 'night', period: '夜里' },
]

function clip(s, n) { const a = [...String(s ?? '')]; return a.length <= n ? a.join('') : `${a.slice(0, n).join('')}…` }
function pad2(n) { return String(n).padStart(2, '0') }
function dayKeyOf(d) { const x = new Date(d); return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}` }
function parseDayKey(k) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || ''))
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}
function atTime(date, hhmm) {
  const [h, mi] = hhmm.split(':').map(Number)
  const d = new Date(date)
  d.setHours(h, mi, 0, 0)
  return d.getTime()
}
function hashStr(s) {
  let h = 2166136261
  for (let i = 0; i < String(s).length; i++) { h ^= String(s).charCodeAt(i); h = Math.imul(h, 16777619) }
  return Math.abs(h)
}
function pick(arr, seed) { return arr.length ? arr[seed % arr.length] : '' }

function emptyWorld(now = Date.now()) {
  return {
    version: WORLD_VERSION,
    worldview: { setting: '', places: [], people: [], arcs: [] },
    clock: { lastUserAt: 0, lastAdvanceAt: 0 },
    journal: [],
    updatedAt: new Date(now).toISOString(),
  }
}

function normalizePlace(x, i) {
  if (typeof x === 'string') return { id: `place_${i}`, name: clip(x, 24), note: '' }
  if (!x || typeof x !== 'object') return null
  const name = clip(String(x.name || '').trim(), 24)
  if (!name) return null
  return { id: String(x.id || `place_${i}`).slice(0, 40), name, note: String(x.note || '').trim() }
}
function normalizePerson(x, i) {
  if (typeof x === 'string') return { id: `person_${i}`, name: clip(x, 24), role: '', note: '' }
  if (!x || typeof x !== 'object') return null
  const name = clip(String(x.name || '').trim(), 24)
  if (!name) return null
  return { id: String(x.id || `person_${i}`).slice(0, 40), name, role: String(x.role || '').trim(), note: String(x.note || '').trim() }
}
function normalizeArc(x, i) {
  if (typeof x === 'string') return { id: `arc_${i}`, title: clip(x, 40), status: 'open', note: '' }
  if (!x || typeof x !== 'object') return null
  const title = clip(String(x.title || x.name || '').trim(), 40)
  if (!title) return null
  const status = ['open', 'done', 'paused'].includes(x.status) ? x.status : 'open'
  return { id: String(x.id || `arc_${i}`).slice(0, 40), title, status, note: String(x.note || x.detail || '').trim() }
}

export function normalizeWorld(raw, now = Date.now()) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const wv = r.worldview && typeof r.worldview === 'object' ? r.worldview : {}
  const clk = r.clock && typeof r.clock === 'object' ? r.clock : {}
  const journal = (Array.isArray(r.journal) ? r.journal : []).filter((e) => e && typeof e === 'object' && e.text && e.id).map((e) => ({
    id: String(e.id), date: String(e.date || ''), slot: String(e.slot || ''), kind: String(e.kind || 'life'),
    period: String(e.period || ''), place: String(e.place || ''),
    text: clip(String(e.text), 160), at: Number.isFinite(Number(e.at)) ? Number(e.at) : (Date.parse(e.at) || now),
    importance: Number.isFinite(Number(e.importance)) ? Math.max(0, Math.min(1, Number(e.importance))) : 0.35,
  })).slice(-160)
  return {
    version: WORLD_VERSION,
    worldview: {
      setting: String(wv.setting || '').trim(),
      places: (Array.isArray(wv.places) ? wv.places : []).map(normalizePlace).filter(Boolean).slice(0, 16),
      people: (Array.isArray(wv.people) ? wv.people : []).map(normalizePerson).filter(Boolean).slice(0, 16),
      arcs: (Array.isArray(wv.arcs) ? wv.arcs : []).map(normalizeArc).filter(Boolean).slice(0, 12),
    },
    clock: {
      lastUserAt: Number.isFinite(Number(clk.lastUserAt)) ? Number(clk.lastUserAt) : 0,
      lastAdvanceAt: Number.isFinite(Number(clk.lastAdvanceAt)) ? Number(clk.lastAdvanceAt) : 0,
    },
    journal,
    updatedAt: r.updatedAt || new Date(now).toISOString(),
  }
}

/** 只更新世界观（setting/places/people/arcs），其它字段保留。 */
export function setWorldview(world, patch, now = Date.now()) {
  const w = normalizeWorld(world, now)
  const p = patch && typeof patch === 'object' ? patch : {}
  const wv = { ...w.worldview }
  if (typeof p.setting === 'string') wv.setting = p.setting.trim()
  if (Array.isArray(p.places)) wv.places = p.places.map(normalizePlace).filter(Boolean).slice(0, 16)
  if (Array.isArray(p.people)) wv.people = p.people.map(normalizePerson).filter(Boolean).slice(0, 16)
  if (Array.isArray(p.arcs)) wv.arcs = p.arcs.map(normalizeArc).filter(Boolean).slice(0, 12)
  w.worldview = wv
  w.updatedAt = new Date(now).toISOString()
  return w
}

function eventText(slot, world, dateKey, seed) {
  const wv = world.worldview
  const place = pick(wv.places.map((p) => p.name), seed + 1) || '窗边'
  const arc = wv.arcs.find((a) => a.status === 'open')
  const setting = wv.setting ? clip(wv.setting, 26) : ''
  switch (slot.kind) {
    case 'wake': return pick(['闹钟响了两遍才起，拉开窗帘透了会儿气', '起得不算早，洗漱完先给自己倒了杯温水'], seed) + (setting ? `（${setting}）` : '')
    case 'focus': return arc
      ? pick([`在${place}忙「${arc.title}」的事`, `接着弄「${arc.title}」，进度一般但没停`], seed)
      : pick([`在${place}做自己的事，安静忙了一上午`, `在${place}看了会儿书，写了几行笔记`], seed)
    case 'meal': return pick([`午饭随便吃了点，边吃边发了会儿呆`, `${place}附近买了份热乎的，吃得还行`], seed)
    case 'outing': return pick([`去${place}转了转，风挺舒服`, `在${place}待了一阵，顺手拍了两张照片`], seed)
    case 'rest': return pick(['洗完澡窝在床上刷了会儿手机', '把灯调暗，听了会儿歌准备睡'], seed)
    default: return `在${place}待着`
  }
}

/**
 * 推进世界线到 now：按当地时段模板幂等生成新事件（只补 lastAdvanceAt 之后、最多最近 3 天）。
 * @returns {{world:object, created:Array}} created = 本次新生成事件
 */
export function advanceWorld(raw, now = Date.now(), opts = {}) {
  const w = normalizeWorld(raw, now)
  const nowMs = Number.isFinite(Number(now)) ? Number(now) : Date.now()
  const lookbackDays = Math.min(7, Math.max(1, Number(opts.lookbackDays) || 3))
  let start = Number(w.clock.lastAdvanceAt) > 0 ? Number(w.clock.lastAdvanceAt) : Math.max(0, nowMs - lookbackDays * DAY)
  // 首次运行：从今天 00:00 开始，补今天已经过去的时段
  if (!(Number(w.clock.lastAdvanceAt) > 0)) {
    const s = new Date(nowMs); s.setHours(0, 0, 0, 0)
    start = s.getTime()
  }
  const created = []
  const known = new Set(w.journal.map((e) => e.id))
  const startDay = new Date(start); startDay.setHours(0, 0, 0, 0)
  for (let dayMs = startDay.getTime(); dayMs <= nowMs; dayMs += DAY) {
    const d = new Date(dayMs)
    const dateKey = dayKeyOf(d)
    for (const sl of SLOTS) {
      const t = atTime(d, sl.slot)
      if (t <= start && start > 0 && w.clock.lastAdvanceAt > 0) continue
      if (t > nowMs) continue
      const id = `world:${dateKey}:${sl.slot}`
      if (known.has(id)) continue
      const seed = hashStr(id)
      const place = pick(w.worldview.places.map((p) => p.name), seed + 1) || '窗边'
      const ev = { id, date: dateKey, slot: sl.slot, kind: sl.kind, period: sl.period || '日常', place, text: eventText(sl, w, dateKey, seed), at: t, importance: 0.35 }
      w.journal.push(ev)
      known.add(id)
      created.push(ev)
    }
  }
  w.journal = w.journal.slice(-160)
  w.clock.lastAdvanceAt = nowMs
  w.updatedAt = new Date(nowMs).toISOString()
  return { world: w, created }
}

export function eventsOn(world, dateKey) {
  const w = normalizeWorld(world)
  return w.journal.filter((e) => e.date === dateKey).sort((a, b) => a.at - b.at)
}

export function todayEvents(world, now = Date.now()) {
  return eventsOn(world, dayKeyOf(now))
}

export function recentDays(world, now = Date.now(), days = 3) {
  const w = normalizeWorld(world)
  const out = []
  for (let i = 0; i < days; i++) {
    const d = new Date(now - i * DAY)
    const key = dayKeyOf(d)
    const events = w.journal.filter((e) => e.date === key).sort((a, b) => a.at - b.at)
    if (events.length) out.push({ date: key, events })
  }
  return out
}

/** 世界线注入文本：≤240 字。 */
export function formatWorldLine(world, now = Date.now(), cap = 240) {
  const w = normalizeWorld(world, now)
  const lines = []
  const setting = w.worldview.setting.trim()
  if (setting) lines.push(`设定：${clip(setting, 80)}`)
  const today = todayEvents(w, now)
  const shown = (today.length ? today : recentDays(w, now, 2)[0]?.events || []).slice(-5)
  if (shown.length) {
    for (const e of shown) lines.push(`${e.slot} ${clip(e.text, 42)}`)
  } else if (!setting) {
    return ''
  }
  const head = '【她的世界】'
  const body = lines.join('\n')
  const out = body.includes('设定：') && shown.length ? `${head}\n${body}` : `${head}\n${body}`
  const arr = [...out]
  return arr.length <= cap ? out : `${arr.slice(0, Math.max(0, cap - 1)).join('')}…`
}