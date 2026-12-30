/**
 * dsh-chaoxi · 共享：人设分节 + 两种模式的渲染规则（纯函数，host 与 client 都能用）
 */

export const PERSONA_SOURCE_FILE = 'persona-studio/config.json'

/**
 * 原始人设文本 → 分节（保持原顺序）。切不出来就整块降级为单节。
 * 节边界只认「顶格、不带行首空格/制表符」的行；`•  外衣层次：` 这类续行归上一节。
 */
export function splitSections(text) {
  const src = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  if (!src.trim()) return { sections: [], degraded: false }

  const lines = src.split('\n')
  const heading = /^(?:[•·*\-\u2022]\s*)?([^：:\s]{1,24})[：:]/
  const groups = []
  let cur = null
  // 行首是字段：带行首空白或 • 符号的子项（`•  外衣层次：`）一律归上一节；只有顶格字段才开新节。
  // 用 codePointAt(0) 判空白 —— 正则 /^\s/ 不认非断行空格(U+00A0)与全角空格，会漏。
  const isIndent = (ch) => ch === ' ' || ch === '\t' || ch === '\u3000' || ch === '\u00A0'
  const isBullet = (ch) => ch === '•' || ch === '·' || ch === '▸' || ch === '▪' || ch === '-'
  // 现实人设里既有「顶格字段」，也有「一行里用空格塞了多个字段」（`胸部：…  腰臀：…`），
  // 还有「整块只有 1 行」的输入（无换行）。所以除了按行切，还要把同一行里「空白之后的 字段：」拆开。
  const findLabelEnd = (line, from) => {
    // 返回 `字段：` 的冒号位置（官方全角优先，兼容半角），找不到 -1
    const cjk = line.indexOf('：', from)
    const half = line.indexOf(':', from)
    if (cjk < 0) return half
    if (half < 0) return cjk
    return Math.min(cjk, half)
  }
  const inlineCuts = (line) => {
    const cuts = []
    const re = /\s+([^\s：:，。；、（）()]{1,12})[：:]/g
    let mm
    while ((mm = re.exec(line))) {
      const colon = mm.index + mm[0].length - 1
      cuts.push({ at: mm.index, title: mm[1].trim(), bodyStart: colon + 1 })
    }
    return cuts
  }
  for (const line of lines) {
    const m = line.match(heading)
    const ch = line.charAt(0)
    if (!m) { if (cur) cur.lines.push(line); else if (line.trim()) { cur = { title: '引言', lines: [line] }; groups.push(cur) } continue }
    if ((isIndent(ch) || isBullet(ch)) && cur) { cur.lines.push(line); continue }
    // 一行多字段：先按内嵌的 `空白 + 字段：` 切成多节；首节标题取自行首 `m`。
    const cuts = inlineCuts(line)
    if (cuts.length) {
      if (line.slice(0, cuts[0].at).trim()) {
        cur = { title: m[1].trim(), lines: [line.slice(0, cuts[0].at).trim()] }
        groups.push(cur)
      }
      for (let i = 0; i < cuts.length; i++) {
        const bodyEnd = i + 1 < cuts.length ? cuts[i + 1].at : line.length
        const body = line.slice(cuts[i].bodyStart, bodyEnd).trim()
        cur = { title: cuts[i].title, lines: body ? [body] : [] }
        groups.push(cur)
      }
      continue
    }
    cur = { title: m[1].trim(), lines: [line] }
    groups.push(cur)
  }
  if (groups.length <= 1) {
    return { sections: [{ id: 'full', title: '全文', class: 'core', always: true, chars: src.trim().length, body: src.trim() }], degraded: true }
  }
  const sections = groups.map((g, i) => {
    const body = g.lines.join('\n').trim()
    return { id: `s${String(i).padStart(2, '0')}`, title: g.title, class: 'raw', always: true, chars: body.length, body }
  })
  return { sections, degraded: false }
}

/** 分节 → 类别（core / detail / lore / intimacy）。M0 先规则表；M1 再精修。 */
export const SECTION_CLASS = Object.freeze({
  core: ['姓名', '年龄', '种族', '口吻', '说话方式', '自称与称呼', '称呼'],
  detail: ['外貌', '胸部', '身材特征', '腰臀', '大腿内侧', '嘴', '阴部', '肛门', '后背与脊背', '手臂与腋下', '私处气味', '手', '皮肤细节', '体香', '整体印象', '衣着', '外衣层次', '内衣层次', '内裤层次', '袜子层次', '睡衣层次', '情趣层次', '场合穿着'],
  lore: ['背景', '关系', '性格', '喜好', '癖好', '能力'],
  intimacy: ['性方面补充', '日常运行规则'],
})

export function classifySection(title) {
  const t = String(title || '')
  for (const [cls, titles] of Object.entries(SECTION_CLASS)) {
    if (titles.some((k) => t === k || t === `${k}：` || t.startsWith(k))) return cls
  }
  return 'lore'
}

/** 细节触发词表：按**节标题**挂；用户文本里出现任意一个词，就带上那一节。 */
export const DETAIL_TRIGGERS = Object.freeze({
  '外貌': ['长什么样', '好看吗', '样子', '样子呢', '照片', '脸', '眼睛', '异色瞳', '头发', '发色', '发型', '呆毛'],
  '身材特征': ['身高', '多高', '多矮', '体重', '多重', '多重呀', '多少斤', '腿', '腿长', '丝袜', '过膝袜', '大腿', '小腿', '膝盖', '腰', '臀', '胸', '罩杯', '胳膊', '手臂', '脚'],
  '胸部': ['胸', '罩杯', '乳'],
  '腰臀': ['腰', '臀', '腰窝', '腰臀比'],
  '大腿内侧': ['大腿', '腿根'],
  '手': ['手', '手指', '指甲', '指腹'],
  '后背与脊背': ['背', '后背', '脊'],
  '皮肤细节': ['皮肤', '肤色', '雪白', '痣', '胎记'],
  '体香': ['味道', '气味', '香', '体香'],
  '私处气味': ['气味', '味道'],
  '衣着': ['穿', '衣服', '裙子', '洛丽塔', 'JK', '水手服', '汉服', '丝袜', '袜子', '睡衣', '内衣', '内裤'],
  '背景': ['店', '铺子', '绯月堂', '古董', '家里', '过去', '父母'],
  '关系': ['表姐', '表弟', '我们什么关系'],
  '性方面补充': ['敏感', '身体', '那里', '床上'],
  '日常运行规则': ['称呼', '怎么说话', '语气'],
})

/** 节标题 → 别名归一（标题里带装饰语/斜杠的，归到主名）。 */
export function normalizeTitle(title) {
  const t = String(title || '').trim()
  const cut = t.split(/[（(、/·：:]/)[0].trim()
  return cut || t
}

/** 这一轮用户文本命中了哪些细节节（纯字符串匹配，不调模型）。 */
export function matchDetailHits(userText) {
  const t = String(userText || '')
  const hits = []
  for (const [title, words] of Object.entries(DETAIL_TRIGGERS)) {
    if (words.some((w) => t.includes(w))) hits.push(title)
  }
  return hits
}

/** 某个节是否该进本轮（core 恒进；其余看标题主名是否命中）。 */
export function isSectionHit(section, hits) {
  const cls = section.class || classifySection(section.title)
  if (cls === 'core') return true
  const main = normalizeTitle(section.title)
  if (hits.has(main)) return true
  // 命中词也按别名比对一次（如「整体」「癖好」这种子项）
  for (const h of hits) if (section.title && section.title.startsWith(h)) return true
  return false
}

/** 兼容旧名。 */
export function matchTriggers(userText) {
  return matchDetailHits(userText)
}

/**
 * 模式渲染。
 * @param {{mode: string, sections: Array, userText?: string, between?: string, markers?: boolean}} opts
 * @returns {{text: string, chars: number, included: string[], omitted: string[]}}
 */
export function renderPersona({ mode, sections, userText = '', between = '\n\n', markers = false }) {
  const all = Array.isArray(sections) ? sections : []
  if (!all.length) return { text: '', chars: 0, included: [], omitted: [] }
  const list = all
  const wrap = (text) => (markers ? `<living:persona mode="${mode}">\n${text}\n</living:persona>` : text)

  if (mode !== 'daily') {
    // 角色扮演模式：全量
    const text = list.map((s) => s.body).filter(Boolean).join(between)
    return { text: wrap(text), chars: text.length, included: list.map((s) => s.id), omitted: [] }
  }

  // 日常模式：core 节每轮都进；其余节（detail/lore/intimacy）只有本轮命中触发词才进。
  const hits = new Set(matchDetailHits(userText))
  const included = []
  const omitted = []
  const out = []
  for (const s of list) {
    const wanted = isSectionHit(s, hits)
    if (wanted) { included.push(s.id); out.push(s.body) } else { omitted.push(s.id) }
  }
  const text = out.filter(Boolean).join(between)
  return { text: wrap(text), chars: text.length, included, omitted }
}
