/**
 * dsh-chaoxi 用户插件示例：activity 槽（刷 B 站）
 * 骨架：只演示接口形状，不访问网络、不写平台协议、不落盘（状态在模块内存里，重启即清）。
 * 真实实现时把「读 feed / 发请求」替换进来，并保持：抛错不拖垮主流程（宿主已包 try/catch）、不擅自发消息。
 *
 * 槽接口（宿主会在每轮按需调用）：
 *   read(sessionId)                 → 快照（给 format / 页面用）
 *   format(snapshot, turn)          → 本轮要注入的一段文本（≤ injectCap 字；空串 = 不注入）
 *   observe({sessionId,userText,now,turn}) → 状态推进（用户提到「刷视频/看 B 站」时记一笔）
 *   page({pageId,panelId,sessionId})→ 自带页面（返回 { text } 或纯文本，面板原样渲染）
 */
const WATCH_RE = /(?:刷|看)(?:了|会儿|一会|一下)?(?:B站|b站|bilibili|视频|短视频|番剧|直播)/

/** @type {Map<string, {lastWatchAt:number, count:number, lastTitle:string}>} */
const state = new Map()

function get(sessionId) {
  return state.get(sessionId) || { lastWatchAt: 0, count: 0, lastTitle: '' }
}

function titleFrom(text) {
  const m = /(?:看|刷)了?(?:一会儿|一会|一下|会儿)?(.{0,16})/.exec(String(text || ''))
  return m && m[1] ? m[1].replace(/[。！？!?，,]/g, '').slice(0, 16) : 'B站'
}

export default {
  id: 'example.bilibili',
  provides: ['activity'],

  async read(sessionId) {
    return get(sessionId)
  },

  format(snap, turn) {
    const now = turn?.now ?? Date.now()
    if (!snap || !snap.lastWatchAt) return ''
    const min = Math.round((now - snap.lastWatchAt) / 60000)
    if (min > 90) return '' // 超过 90 分钟就不再提
    return `【活动】${min < 1 ? '刚刚' : min + ' 分钟前'}刷了会儿${snap.lastTitle || 'B站'}（近期 ${snap.count} 次）`.slice(0, 40)
  },

  async observe({ sessionId, userText, now }) {
    const text = String(userText || '')
    if (!WATCH_RE.test(text)) return
    const cur = get(sessionId)
    state.set(sessionId, { lastWatchAt: now ?? Date.now(), count: cur.count + 1, lastTitle: titleFrom(text) })
  },

  async page({ sessionId }) {
    const s = get(sessionId || '')
    if (!s.lastWatchAt) {
      return { text: '这个会话还没有「刷 B 站」的活动记录。\n这是示例骨架：对角色说一句「我刷了会儿 B 站，看了个视频」就会记一笔，并在 90 分钟内以【活动】一行注入（最长 40 字）。\n真实插件把活动来源换成你自己的接口即可，本示例不访问网络。' }
    }
    const at = new Date(s.lastWatchAt).toLocaleString()
    return {
      text: `最近一次刷 B 站：${at}\n看的内容：${s.lastTitle || 'B站'}\n近期次数：${s.count} 次\n最近活动行：${this.format(s, { now: s.lastWatchAt + 5 * 60000 })}`,
    }
  },
}