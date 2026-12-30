/**
 * dsh-chaoxi · workGuard（工作守卫，自研纯函数、零 token）
 * 判定这一轮是「办正事（task）」还是「闲聊（chat）」：
 *   - 任务态：表达层降为弱档，态度层（性格/关系/承诺/共情/主动）暂停注入；潮汐行与思考链弱档保留；
 *   - 闲聊态：全量。
 * 仅规则、本地确定性；不调用模型。
 */

const TASK_PATTERNS = [
  // 明确的交办/执行
  [/帮我(写|改|修|查|做|整理|翻译|总结|生成|分析|优化|重构|部署|安装|配置|跑|看看|排查)/g, 3],
  [/请?(你)?帮我/g, 1],
  // 代码 / 工程
  [/```/g, 4],
  [/报错|异常堆栈|stack ?trace|traceback|编译失败|跑不通|挂了/g, 3],
  [/函数|接口|脚本|代码|正则|数据库|SQL|依赖|环境变量|命令行|终端|仓库|分支|提交|合并/g, 2],
  [/\b(git|npm|pnpm|yarn|pip|docker|node|python|curl|ssh|bash|powershell)\b/gi, 2],
  [/[A-Za-z0-9_]+\.(js|ts|tsx|jsx|py|json|md|yaml|yml|toml|sh|css|html|sql|go|rs|java|cpp|c|h)\b/gi, 3],
  [/\b[\w./-]+\/[\w./-]+\.\w{1,5}\b/g, 2],
  [/https?:\/\/\S+/gi, 1],
  // 文档 / 表格 / 翻译 / 分析
  [/表格|Excel|PPT|幻灯片|Word|文档|合同|报告|方案|计划书/g, 2],
  [/翻译|润色|改写|排版|校对/g, 3],
  [/对比|分析一下|总结一下|整理一下|列出|清单|大纲|目录/g, 2],
  [/查一下|搜一下|搜索|资料|来源|引用/g, 2],
  [/步骤|流程|怎么实现|如何实现|原理是什么|区别是什么/g, 1.5],
  [/读取|写入|修改文件|删除文件|目录|路径/g, 2],
]

/** 强闲聊信号：命中可以抵消任务分（问感受、撒娇、打招呼）。 */
const CHAT_PATTERNS = [
  [/想你|想我|抱抱|亲亲|贴贴|摸摸|宝贝|亲爱的|宝宝|在干嘛|在吗|晚安|早安|睡了|吃了没/g, 2],
  [/喜欢你|爱我|陪我|爱你|么么|嘻嘻|嘿嘿|哈哈哈/g, 2],
  [/^(你好|嗨|hi|hello|早|早上好|午安|下午好|晚上好)[!！。.~～]*$/i, 3],
  [/^(嗯+|哦+|好+|行|可以|好的|收到|ok|OK)[!！。.~～]*$/, 3],
]

const TASK_THRESHOLD = 2

function scoreOf(list, text) {
  let score = 0
  const reasons = []
  for (const [re, w] of list) {
    re.lastIndex = 0
    const m = text.match(re)
    if (m && m.length) {
      score += w * Math.min(2, m.length)
      for (const x of m.slice(0, 3)) if (!reasons.includes(x)) reasons.push(String(x).slice(0, 24))
    }
  }
  return { score, reasons }
}

/**
 * 分类这一轮：{ kind: 'task' | 'chat', score, chatScore, reason, matched[] }
 * 空文本 / 极短语气词 / 强闲聊 → chat。
 */
export function classifyTurn(userText) {
  const text = String(userText ?? '').trim()
  if (!text) return { kind: 'chat', score: 0, chatScore: 0, reason: 'empty', matched: [] }
  const t = scoreOf(TASK_PATTERNS, text)
  const c = scoreOf(CHAT_PATTERNS, text)
  // 很短的句子（≤6 字）除非带代码/文件特征，否则按闲聊
  const short = [...text].length <= 6
  const hardCode = /```/.test(text) || /[A-Za-z0-9_]+\.(js|ts|py|json|md|sh)\b/.test(text)
  let kind = 'chat'
  if (hardCode) kind = 'task'
  else if (!short && t.score >= TASK_THRESHOLD && t.score > c.score) kind = 'task'
  const dominant = kind === 'task' ? t : c
  return {
    kind,
    score: Math.round(t.score * 100) / 100,
    chatScore: Math.round(c.score * 100) / 100,
    reason: dominant.reasons.slice(0, 4).join('、') || (kind === 'task' ? 'task' : 'chat'),
    matched: dominant.reasons.slice(0, 6),
  }
}

/** 任务态下哪些槽位的注入要暂停（态度层）。 */
export const ATTITUDE_SLOTS = Object.freeze(['traits', 'relationship', 'empathy', 'self', 'proactive', 'channel', 'activity', 'world'])

/** 任务态下思考链的弱档：强度封顶与字数上限。 */
export const WEAK_THINKING = Object.freeze({ intensity: 0.25, injectCap: 40 })

export function isTaskTurn(turn) {
  return Boolean(turn && turn.task && turn.task.kind === 'task')
}

/** 任务态固定提示（进 living:task 通道）。 */
export function workguardTaskText() {
  return '【任务态】对方在交办正事：正事优先、少寒暄，情绪只作语气底色，不撒娇不插话不拒答，先把事办完。'
}