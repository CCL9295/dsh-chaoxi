/**
 * dsh-chaoxi · empathy 共情（纯函数，零模型）
 * 用户倒苦水/受委屈 → 记一条共情事件，按状态选策略（听/陪/帮）；
 * 下一两轮反馈好（「谢谢/好多了/嗯」）→ 命中，否则记未命中；注入 ≤20 字，默认关。
 */

const CUES = Object.freeze(['被骂', '被批评', '被老板', '挨骂', '加班', '好累', '累死', '崩溃', '难过', '失恋', '吵架', '生病', '发烧', '感冒', '头疼', '头痛', '焦虑', '压力好大', '压力大', '失眠', '被裁', '被甩', '失败了', '挂科', '委屈', '受不了了', '想哭', '哭了', '烦死了', '心烦'])
const WANT_HELP = /帮我|怎么办|该怎么做|给我建议|怎么处理/
const WANT_COMPANY = /陪我|陪我聊聊|陪我说话|别走|别挂/
const POS_FEEDBACK = /谢谢|好多了|舒服多了|嗯嗯|有你在|听你说完|好受多了|没关系了|我好了|谢啦/

function toMs(now) { return typeof now === 'number' ? now : Date.now() }
function iso(now) { return new Date(toMs(now)).toISOString() }
function clip(s, n) { const a = [...String(s)]; return a.length <= n ? a.join('') : a.slice(0, n).join('') }
let seq = 0

export function ensureEmpathy(raw) {
  return Array.isArray(raw) ? raw.filter((e) => e && typeof e === 'object').slice(-20) : []
}

/** 选策略：明确要建议 → 帮；明确要陪 → 陪；否则看她此刻的状态（控制感高且精力够 → 帮；焦虑高 → 听；其余 → 陪）。 */
export function chooseStrategy(userText, affect, physio) {
  const s = String(userText ?? '')
  if (WANT_HELP.test(s)) return '帮'
  if (WANT_COMPANY.test(s)) return '陪'
  const control = Number(affect?.control ?? 0.5)
  const anxiety = Number(affect?.anxiety ?? 0.05)
  const energy = Number(physio?.needs?.energy ?? 60)
  if (control >= 0.55 && energy >= 45) return '帮'
  if (anxiety >= 0.45) return '听'
  return '陪'
}

/**
 * 观察这一句：命中倒苦水词 → 新事件（记下当时 valence 作基线）；
 * 否则回填上一条：明确正面反馈或 valence 明显回升 → hit（helped）；
 * valence 继续下滑 → not_helped；超过 10 分钟仍无好转 → unfilled。
 */
export function observeEmpathy(raw, userText, state, now = Date.now()) {
  const list = ensureEmpathy(raw)
  const s = String(userText ?? '')
  const curValence = Number.isFinite(Number(state?.affect?.valence)) ? Number(state.affect.valence) : null
  const open = list.filter((e) => e.status === 'open')
  if (open.length) {
    const last = open[open.length - 1]
    const v0 = Number.isFinite(Number(last.valence0)) ? Number(last.valence0) : curValence
    const delta = curValence != null && v0 != null ? curValence - v0 : 0
    if (POS_FEEDBACK.test(s) && s.length <= 30) {
      last.outcome = 'hit'; last.valenceDelta = Math.round(delta * 1000) / 1000; last.status = 'closed'; last.closedAt = iso(now)
    } else if (curValence != null && v0 != null && delta >= 0.08 && s.length <= 120) {
      last.outcome = 'hit'; last.valenceDelta = Math.round(delta * 1000) / 1000; last.closedAt = iso(now); last.status = 'closed'
    } else if (curValence != null && v0 != null && delta <= -0.06 && s.length <= 120) {
      last.outcome = 'not_helped'; last.valenceDelta = Math.round(delta * 1000) / 1000; last.status = 'closed'; last.closedAt = iso(now)
    } else if (toMs(now) - Date.parse(last.at) > 10 * 60000) {
      last.outcome = 'unfilled'; last.valenceDelta = Math.round(delta * 1000) / 1000; last.status = 'closed'; last.closedAt = iso(now)
    }
  }
  const cue = CUES.find((c) => s.includes(c))
  if (cue) {
    seq = (seq + 1) % 1296
    const strategy = chooseStrategy(s, state?.affect, state?.physio)
    list.push({ id: `m_${toMs(now).toString(36)}${seq.toString(36)}`, cue, text: clip(s, 40), strategy, outcome: null, status: 'open', at: iso(now), valence0: curValence })
  }
  return list.slice(-20)
}

export function openEmpathy(raw) {
  return ensureEmpathy(raw).filter((e) => e.status === 'open')
}

/** 注入（≤20 字，默认关）。 */
export function formatEmpathyLine(raw) {
  const open = openEmpathy(raw)
  if (!open.length) return ''
  const e = open[open.length - 1]
  const tip = e.strategy === '帮' ? '先接住情绪再给办法' : e.strategy === '陪' ? '别讲道理，陪着就好' : '先听完再说'
  return `【共情】对方难受：${tip}`.slice(0, 20)
}