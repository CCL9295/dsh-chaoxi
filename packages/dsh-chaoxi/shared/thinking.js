/**
 * dsh-chaoxi · 思考链（弱档，自研纯函数）
 * 只给 1–2 句「心里冒出来的念头」，提示模型「只是念头，不是台词」，不改写推理、不输出思考过程。
 * R2 的草稿/成稿差分学习也在这里（默认关闭，调用记录先落盘）。
 */

import { innerWordOf } from './mask.js'
import { outbound, influences } from './behavior.js'

const THOUGHTS = Object.freeze({
  委屈: '有点委屈，不想先服软',
  想黏你: '想黏过去，又怕太明显',
  怕: '心里发虚，先听对方怎么说',
  心软: '被哄到了，嘴还硬着',
  难过: '有点难过，想安静一会儿',
  害羞: '被看得不好意思，想躲一下',
  吃醋: '有点吃味，先别露出来',
  生气: '在生气，不想先低头',
  平静: '心情还行，顺其自然',
})

function intentOf(affect) {
  const aff = Number(affect?.affection) || 0
  const an = Number(affect?.anxiety) || 0
  const so = Number(affect?.social) || 0
  if (an >= 0.6) return '想确认对方还在不在意'
  if (aff >= 0.55) return '想被多哄一句'
  if (so >= 0.6) return '想把话头递过去'
  if (Number(affect?.valence) <= -0.25) return '想先缓一缓'
  return ''
}

/**
 * @param {object} affect state.affect
 * @param {object} physio state.physio
 * @param {{weak?:boolean, intensity?:number}} opts
 */
function clipCP(s, n) { const a = [...String(s ?? '')]; return a.length <= n ? a.join('') : a.slice(0, n).join('') }

export function buildThinkingLine(affect, physio, opts = {}) {
  const ep = affect?.episode && typeof affect.episode === 'object' ? affect.episode : {}
  const inner = ep.inner || innerWordOf(ep.label || '平静') || '平静'
  let thought = THOUGHTS[inner] || THOUGHTS[ep.label] || THOUGHTS.平静
  // 自动调节中的优先
  if (affect?.regulation?.active) thought = '正在平复，别被情绪带跑'
  const extra = []
  if ((Number(physio?.needs?.sleepiness) || 0) >= 70) extra.push('有点困，想少说两句')
  else if ((Number(affect?.anxiety) || 0) >= 0.6 && !/不安|平复/.test(thought)) extra.push('有点不安，会多试探一句')
  const inf = influences(affect, physio).find((s) => /回话变慢|话少|没耐心|害羞|心情低/.test(s))
  const weak = opts.weak === true || Number(opts.intensity ?? 0.5) < 0.6
  if (weak) {
    const tail = `${extra[0] || inf || ''}`.trim()
    const body = tail ? `${thought}；${tail}` : thought
    return clipCP(`【内心】${body}（只是念头，别照说）`, 60)
  }
  const intent = intentOf(affect)
  const parts = [thought]
  if (extra[0]) parts.push(extra[0])
  else if (inf) parts.push(inf)
  const b = outbound(affect, physio)
  const tail = intent ? `｜${intent}` : `｜回话劲头 ${Math.round(b.verbosity * 100)}%`
  return clipCP(`【内心】${parts.join('；')}${tail}（只是念头，别照说）`, 120)
}

/** R2：草稿 vs 成稿差分 → 一条表达经验（只记录，不自动改人设）。 */
export function diffExperience(draft, final) {
  const d = String(draft ?? '').trim()
  const f = String(final ?? '').trim()
  if (!d || !f || d === f) return null
  const ratio = Math.round((Math.abs(f.length - d.length) / Math.max(1, d.length)) * 100) / 100
  return {
    at: new Date().toISOString(),
    draftChars: d.length,
    finalChars: f.length,
    delta: ratio,
    note: f.length < d.length ? '成稿更短：删了铺垫' : f.length > d.length ? '成稿更长：补了细节' : '长度相近：换了措辞',
  }
}

/** 思维层上限（来自 fl 蓝图 §5 feiyu-brain 借鉴）：经验 ≤40 条、原则 ≤12 条、每日最多演化 1 次。 */
export const THINKING_LIMITS = Object.freeze({ experiences: 40, principles: 12, perDay: 1 })

/** 外部分析器（显式 API 触发；只产一条表达原则，不改人设）。 */
export const THINKING_ANALYZER_SYSTEM = [
  '你是 dsh-chaoxi 思考链的表达复盘助手。只输出一个 JSON 对象，不要代码块、不要解释。',
  '字段：principle（≤40 字，一条可复用的表达原则，例如「先给结论再补细节」）、note（≤80 字，为什么）。',
  '只从对话片段归纳表达方式，不评价用户、不扩展人设。',
].join('')

/** 把外部分析器给出的原则并入 thinking（原则 ≤12 条；调用日志由路由层记录）。 */
export function addAnalyzerPrinciple(thinking, principle, note = '', now = Date.now()) {
  const t = thinking && typeof thinking === 'object' ? { ...thinking } : { draftFinal: [], principles: [], lastLearnAt: 0 }
  const p = [...String(principle || '').trim()].slice(0, 40).join('')
  if (!p) return { thinking: t, added: false }
  const old = Array.isArray(t.principles) ? t.principles.map((x) => (typeof x === 'string' ? x : x?.text || x?.rule || '')).filter(Boolean) : []
  const added = !old.includes(p)
  const merged = [...new Set([...old, p])].slice(-THINKING_LIMITS.principles)
  t.principles = merged
  t.analyzerLastAt = now
  if (note) t.analyzerNote = [...String(note)].slice(0, 80).join('')
  return { thinking: t, added }
}
export function learnPrinciples(thinking, now = Date.now(), maxEntries = THINKING_LIMITS.experiences) {
  const t = thinking && typeof thinking === 'object' ? thinking : {}
  const list = Array.isArray(t.draftFinal) ? t.draftFinal.slice(-Math.min(maxEntries, THINKING_LIMITS.experiences)) : []
  const shorter = list.filter((x) => x && x.delta > 0.15).length
  const longer = list.filter((x) => x && x.delta > 0.15 && x.finalChars > x.draftChars).length
  const rules = []
  if (list.length >= 3 && shorter > list.length / 2) rules.push('成稿普遍更短：少铺垫，先给结论')
  if (list.length >= 3 && longer > list.length / 2) rules.push('成稿普遍更长：补一个具体细节')
  // 保留旧原则（人工/历史），新归纳的规则追加去重，总数 ≤ 12
  const old = Array.isArray(t.principles) ? t.principles.map((p) => (typeof p === 'string' ? p : p?.text || p?.rule || '')).filter(Boolean) : []
  const merged = [...new Set([...old, ...rules])].slice(-THINKING_LIMITS.principles)
  return { at: new Date(now).toISOString(), count: list.length, rules: merged }
}