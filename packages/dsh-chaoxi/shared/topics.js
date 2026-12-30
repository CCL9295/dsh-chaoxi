/**
 * dsh-chaoxi · topics 没说完的话题（纯函数，零模型）
 * 用户话里带「明天/晚点/回头/待会/之后/等…」且是问句或约定 → 记成 open loop；
 * 之后提到「搞定了/好了/解决了/完成了」→ 划掉最相近的一条。
 */

function toMs(now) { return typeof now === 'number' ? now : Date.now() }
function iso(now) { return new Date(toMs(now)).toISOString() }
function clip(s, n) { const a = [...String(s)]; return a.length <= n ? a.join('') : a.slice(0, n).join('') }
const OPEN_RE = /(明天|后天|今晚|晚点|待会|回头|等下|之后|以后|周末|下周)[^。！？!?]{0,24}[?？]|(明天|后天|今晚|晚点|待会|回头|等下|之后|以后|周末|下周)[^。！？!?]{2,24}/
const DONE_RE = /搞定了|解决了|好了|完成了|弄完了|结束了|定下来了|改好了|写完了/

export function ensureTopics(raw) {
  return Array.isArray(raw) ? raw.filter((t) => t && typeof t === 'object' && t.text).slice(-30) : []
}

/** 观察这一句：返回新的 topics（先收尾再登记）。 */
export function observeTopics(raw, userText, now = Date.now()) {
  let list = ensureTopics(raw)
  const s = String(userText ?? '').trim()
  if (!s) return list
  if (DONE_RE.test(s) && !/[?？]\s*$/.test(s)) {
    const open = list.filter((t) => t.status === 'open')
    const hit = open.find((t) => {
      const words = (s.match(/[\u4e00-\u9fff]{2,}/g) || [])
      return words.some((w) => t.text.includes(w.slice(0, 2)))
    }) || open[open.length - 1]
    if (hit) hit.status = 'done'
    return list
  }
  const m = OPEN_RE.exec(s)
  if (m && s.length >= 6 && list.filter((t) => t.status === 'open').every((t) => t.text !== clip(m[0], 30))) {
    list.push({ id: `t_${toMs(now).toString(36)}${(list.length % 1296).toString(36)}`, text: clip(m[0], 30), status: 'open', at: iso(now) })
    list = list.slice(-30)
  }
  return list
}

export function openTopics(raw) {
  return ensureTopics(raw).filter((t) => t.status === 'open')
}

/** 注入（≤20 字，默认关）。 */
export function formatTopicLine(raw) {
  const open = openTopics(raw)
  if (!open.length) return ''
  return `【未完】上次说到：${clip(open[open.length - 1].text, 12)}`.slice(0, 20)
}