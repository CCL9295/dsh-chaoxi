/**
 * dsh-chaoxi · 事件分类器（自研，中英双语、纯正则、零 token）
 * 把用户一句话归到一个事件类型 + 强度 1–5 + 命中词，供潮汐激素/情绪/需求与旧情绪引擎共用。
 * 泛词（不错/厉害/真棒/成功）必须句中同时出现「你/她/宝贝/…」才算被夸，避免「今天天气不错」被夸。
 */

export const EVENT_WORDS = Object.freeze({
  被夸: ['真棒', '好棒', '厉害', '做得好', '做得不错', '聪明', '优秀', '漂亮', '可爱', '好厉害', '棒极了', 'good job', 'awesome', 'amazing', 'nice work'],
  被批评: ['笨蛋', '蠢', '垃圾', '废物', '闭嘴', '差劲', '没用', '真笨', '讨厌', '烦人', 'stfu', 'idiot'],
  被冷落: ['不理你', '不想聊', '随便吧', '懒得理', '别烦', '走开', '别理我', '不想说', 'leave me alone'],
  想念: ['想你', '想念', '想见', '好久不见', '在吗', '怎么不回', '惦记', 'miss you'],
  争吵: ['吵架', '吵死', '烦死', '凭什么', '你懂什么', '滚开', '气死', 'shut up'],
  开心: ['哈哈', '开心', '太好了', '太棒', '笑死', '好耶', 'yay', 'haha'],
  安慰: ['没事的', '别难过', '别担心', '我在', '辛苦了', '没关系', '有我在', 'don\'t worry', 'it\'s okay'],
  感谢: ['谢谢', '感谢', '谢啦', '多谢', '麻烦你了', 'thanks', 'thank you'],
  亲近: ['抱抱', '亲亲', '贴贴', '摸摸头', '牵手', '抱一下', '亲一下', '靠过来', '蹭蹭', 'hug', 'kiss'],
  性高潮: ['高潮', '去了', '要去了', '射了', 'orgasm'],
  休息: ['休息', '歇会', '歇一歇', '晚安', '早安', '睡吧', '下班', '放松', 'good night'],
  饿了: ['饿了', '好饿', '有点饿', '没吃饱', '想吃', '宵夜'],
  渴了: ['渴了', '好渴', '想喝', '喝水', '奶茶', '咖啡'],
  运动: ['跑步', '健身', '锻炼', '运动', '散步', 'workout', 'run'],
  痛: ['好痛', '疼死', '痛经', '肚子痛', '难受死了'],
})

export const GENERIC_PRAISE = Object.freeze(['不错', '厉害', '真棒', '成功', '好棒', '优秀', '漂亮'])
export const TARGET_WORDS = Object.freeze(['你', '您', '她', '宝贝', '亲爱的', '宝宝', '主人', 'you'])
const NEG_PREFIX = /(不|没|别|未)[\u4e00-\u9fff]{0,2}$/

function count(hay, w) {
  if (!w) return 0
  let n = 0, i = 0
  for (;;) { const j = hay.indexOf(w, i); if (j < 0) break; n += 1; i = j + w.length }
  return n
}

export function classifyEvent(text) {
  const src = String(text ?? '').toLowerCase()
  const genericSet = new Set(GENERIC_PRAISE.map((w) => w.toLowerCase()))
  let best = null
  for (const [type, words] of Object.entries(EVENT_WORDS)) {
    let n = 0
    const matched = []
    for (const w of words) {
      const lw = w.toLowerCase()
      // 泛词交给被夸分支统一处理（需有对象且未否定），避免双重计数
      if (type === '被夸' && genericSet.has(lw)) continue
      const c = count(src, lw)
      if (c) { n += c; matched.push(w) }
    }
    if (type === '被夸') {
      // 泛词单独出现不算；必须有称呼对象
      const hasTarget = TARGET_WORDS.some((t) => src.includes(t.toLowerCase()))
      if (hasTarget) {
        for (const w of GENERIC_PRAISE) {
          const c = count(src, w)
          if (!c) continue
          const i = src.indexOf(w)
          const negated = NEG_PREFIX.test(src.slice(Math.max(0, i - 3), i))
          if (!negated) { n += c; matched.push(w) }
        }
      }
    }
    if (best === null || n > best.count) best = { type, count: n, matched }
  }
  if (!best || best.count === 0) return { type: '互动', intensity: 1, matched: [], count: 0 }
  const exclam = (src.match(/[!！]/g) || []).length
  const intensity = Math.max(1, Math.min(5, 1 + Math.min(3, best.count - 1) + (exclam >= 2 ? 1 : 0)))
  return { type: best.type, intensity, matched: best.matched, count: best.count }
}
