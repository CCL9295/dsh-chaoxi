/**
 * dsh-chaoxi · relationship ledger 关系账本（纯函数，零模型）
 *  Expectations 期待（对方答应的事）、threads 惦记（对方提过的要紧事）、grievances 记仇（争吵/冷落后的疙瘩）。
 * 安慰/亲近 → 和解（grievances 清零）；注入 ≤25 字，默认关。
 */

function toMs(now) { return typeof now === 'number' ? now : Date.now() }
function iso(now) { return new Date(toMs(now)).toISOString() }
function clip(s, n) { const a = [...String(s)]; return a.length <= n ? a.join('') : a.slice(0, n).join('') }
let seq = 0
const id = (p, now) => { seq = (seq + 1) % 1296; return `${p}_${toMs(now).toString(36)}${seq.toString(36)}` }

const THREAD_WORDS = Object.freeze(['生日', '纪念日', '考试', '面试', '出差', '旅行', '旅游', '约会', '手术', '体检', '搬家', '答辩', '年终', '述职', '发布', '上线', '复查', '见家长', '订婚', '求婚', '结婚'])
const CLOSE_RE = /搞定了|解决了|好了|完成了|结束了|过了|考完了|面完了|回来了|出院了/
const EVENT_HURT = new Set(['争吵', '被冷落', '被批评'])
const EVENT_RECONCILE = new Set(['安慰', '亲近'])

export function ensureLedger(raw) {
  const l = raw && typeof raw === 'object' ? raw : {}
  const arr = (v, n) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(-n) : [])
  return { expectations: arr(l.expectations, 20), threads: arr(l.threads, 20), grievances: arr(l.grievances, 20) }
}

/**
 * 观察一句：事件 + 文本 → 更新账本。
 * @param {object} raw state.ledger
 * @param {string} userText
 * @param {{type?:string, intensity?:number}|null} evt
 */
export function observeLedger(raw, userText, evt, now = Date.now()) {
  const l = ensureLedger(raw)
  const s = String(userText ?? '')
  const t = typeof evt?.type === 'string' ? evt.type : ''

  // 记仇 / 和解
  if (EVENT_HURT.has(t)) {
    const last = l.grievances[l.grievances.length - 1]
    if (!last || last.status !== 'open' || toMs(now) - Date.parse(last.at) > 3600000) {
      l.grievances.push({ id: id('g', now), reason: t, text: clip(s, 30), status: 'open', at: iso(now), closedAt: null })
    }
  }
  if (EVENT_RECONCILE.has(t)) {
    for (const g of l.grievances) if (g.status === 'open') { g.status = 'closed'; g.closedAt = iso(now) }
  }

  // 惦记（要紧事）
  const done = CLOSE_RE.test(s) && !/[?？]\s*$/.test(s)
  for (const w of THREAD_WORDS) {
    if (!s.includes(w)) continue
    const open = l.threads.find((x) => x.status === 'open' && x.word === w)
    if (open) { open.mentions += 1; open.at = iso(now); if (done) { open.status = 'closed'; open.closedAt = iso(now) } } else if (!done) {
      l.threads.push({ id: id('th', now), word: w, text: clip(s, 30), mentions: 1, status: 'open', at: iso(now), closedAt: null })
    }
  }

  // 期待（用户自己许下的、带时间的约定）
  const exp = /我(?:明天|后天|周末|下周|今晚|等会|回头|晚点)(?:会|一定|肯定)?[^。！？!?]{2,30}/.exec(s)
  if (exp && !l.expectations.some((e) => e.status === 'open' && e.text === clip(exp[0], 30))) {
    l.expectations.push({ id: id('ex', now), text: clip(exp[0], 30), status: 'open', at: iso(now), closedAt: null })
  }
  if (done) {
    for (const e of l.expectations) if (e.status === 'open' && toMs(now) - Date.parse(e.at) < 3 * 86400000) { e.status = 'kept'; e.closedAt = iso(now) }
  }
  l.expectations = l.expectations.slice(-20); l.threads = l.threads.slice(-20); l.grievances = l.grievances.slice(-20)
  return l
}

export function openGrievances(raw) { return ensureLedger(raw).grievances.filter((g) => g.status === 'open') }
export function openThreads(raw) { return ensureLedger(raw).threads.filter((t) => t.status === 'open') }

/** 注入（≤25 字，默认关）：疙瘩 > 惦记 > 未兑现。 */
export function formatLedgerLine(raw, now = Date.now()) {
  const l = ensureLedger(raw)
  if (l.grievances.some((g) => g.status === 'open')) return '【关系】还有点小疙瘩没消'
  const th = l.threads.filter((x) => x.status === 'open').sort((a, b) => b.mentions - a.mentions)[0]
  if (th) return `【关系】惦记着对方${th.word}的事`.slice(0, 25)
  const due = l.expectations.find((e) => e.status === 'open' && toMs(now) - Date.parse(e.at) > 2 * 86400000)
  if (due) return '【关系】对方答应的事还没兑现'
  return ''
}