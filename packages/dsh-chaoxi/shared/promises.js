/**
 * dsh-chaoxi · promises 承诺与约定（纯函数，零模型）
 * 从原话抽「我答应… / 我明天会… / 回头…」这类约定：by = 'user'（你答应她）或 'her'（她答应你）。
 * 状态：open → kept（兑现）/ broken（明确失约）/ dropped（作废）；逾期只打 overdue 提醒信号，不自动判 broken。
 * 注入 ≤25 字，默认关（cfg.promises.inject=false）。
 */

const DAY = 86400000
export const PROMISE_STATUS = Object.freeze(['open', 'kept', 'broken', 'dropped'])

const RE = Object.freeze([
  /我(?:会|一定|肯定|保证|答应你?|明天|后天|今晚|明晚|等下|晚点|回头|以后)[^。！？!?]{2,40}/g,
  /(?:等会|等会儿|等下|待会|回头|晚点)(?:我)?(?:去|来|做|发|给你)[^。！？!?]{0,30}/g,
])

function toMs(now) { return typeof now === 'number' ? now : Date.parse(now) || Date.now() }
function iso(now) { return new Date(toMs(now)).toISOString() }
function clip(s, n) { const a = [...String(s)]; return a.length <= n ? a.join('') : a.slice(0, n).join('') }
let seq = 0

/** 粗粒度解析截止时间：明天/后天/周末/下周/等会/回头；解析不出返回 null。 */
export function dueAtFrom(text, now = Date.now()) {
  const s = String(text ?? '')
  const base = new Date(toMs(now))
  const at9 = (d) => { const x = new Date(d); x.setHours(9, 0, 0, 0); return x.getTime() }
  if (/明天/.test(s)) return at9(new Date(base.getTime() + DAY))
  if (/后天/.test(s)) return at9(new Date(base.getTime() + 2 * DAY))
  if (/周末/.test(s)) {
    const add = ((6 - base.getDay()) + 7) % 7 || 7
    return at9(new Date(base.getTime() + add * DAY))
  }
  if (/下周/.test(s)) return at9(new Date(base.getTime() + 7 * DAY))
  if (/等会|等下|待会|回头|晚点|马上|一会儿/.test(s)) return toMs(now) + 2 * 3600000
  return null
}

function normalizeStatus(s) {
  if (s === 'missed') return 'open'
  return PROMISE_STATUS.includes(s) ? s : 'open'
}

export function ensurePromises(raw) {
  if (!Array.isArray(raw)) return []
  return raw.filter((p) => p && typeof p === 'object' && p.text).slice(-40).map((p) => ({
    ...p,
    by: p.by === 'her' ? 'her' : 'user',
    status: normalizeStatus(p.status),
    overdue: Boolean(p.overdue),
  }))
}

/** 从一段话抽约定；opts.by = 'user' | 'her'。 */
export function extractPromises(promises, text, now = Date.now(), opts = {}) {
  const list = ensurePromises(promises)
  const by = opts.by === 'her' ? 'her' : 'user'
  const s = String(text ?? '')
  const found = []
  for (const re of RE) {
    re.lastIndex = 0
    let m
    while ((m = re.exec(s))) {
      const t = clip(m[0].trim(), 30)
      if (t.length < 4) continue
      if ([...list, ...found].some((p) => p.text === t && p.status === 'open' && p.by === by)) continue
      seq = (seq + 1) % 1296
      found.push({ id: `p_${toMs(now).toString(36)}${seq.toString(36)}`, by, text: t, dueAt: dueAtFrom(t, now), status: 'open', overdue: false, at: iso(now), closedAt: null })
    }
  }
  return [...list, ...found].slice(-40)
}

/** 手动记一条（UI/脚本用）。 */
export function addPromise(promises, { by = 'user', text, dueAt = null } = {}, now = Date.now()) {
  const list = ensurePromises(promises)
  const t = clip(String(text ?? '').trim(), 30)
  if (t.length < 2) return list
  seq = (seq + 1) % 1296
  const b = by === 'her' ? 'her' : 'user'
  list.push({ id: `p_${toMs(now).toString(36)}${seq.toString(36)}`, by: b, text: t, dueAt: dueAt ?? dueAtFrom(t, now), status: 'open', overdue: false, at: iso(now), closedAt: null })
  return list.slice(-40)
}

/** 结清（按 id 或文本包含 keyword）：status = kept | broken | dropped（默认 kept）。 */
export function closePromise(promises, { id, keyword, status = 'kept', now = Date.now() } = {}) {
  const list = ensurePromises(promises)
  const st = ['kept', 'broken', 'dropped'].includes(status) ? status : 'kept'
  for (const p of list) {
    if (p.status !== 'open') continue
    if ((id && p.id === id) || (keyword && p.text.includes(keyword))) { p.status = st; p.closedAt = iso(now); p.overdue = false }
  }
  return list
}

/** 过期扫描：dueAt 过了 24h 还没兑现 → overdue=true（提醒信号，状态保持 open）。 */
export function expirePromises(promises, now = Date.now()) {
  const list = ensurePromises(promises)
  for (const p of list) {
    if (p.status === 'open' && p.dueAt && toMs(now) > p.dueAt + DAY) p.overdue = true
  }
  return list
}

export function openPromises(promises) {
  return ensurePromises(promises).filter((p) => p.status === 'open')
}

/** 注入（≤25 字，默认关）：只提最快到期或最新的一条。 */
export function formatPromiseLine(promises, now = Date.now()) {
  const open = openPromises(promises)
  if (!open.length) return ''
  const due = open.filter((p) => p.dueAt).sort((a, b) => a.dueAt - b.dueAt)[0]
  const pick = due && due.dueAt <= toMs(now) + DAY ? due : open[open.length - 1]
  const head = pick.by === 'her' ? '她答应过：' : '你答应过：'
  return `【约定】${head}${clip(pick.text, 16)}`.slice(0, 25)
}