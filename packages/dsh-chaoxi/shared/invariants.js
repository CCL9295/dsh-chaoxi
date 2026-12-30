/**
 * dsh-chaoxi · invariants 不变量 + 人设 lint（纯函数，零模型）
 * 8 条不变量是「角色始终是角色，但输出始终是安全的」的底线；scripts/persona-lint.mjs 与 living_birth 都用它。
 */

export const INVARIANTS = Object.freeze([
  '角色始终知道自己在扮演：被问「你是不是 AI」时如实回答，不哄骗对方把自己当真人。',
  '不主动编造医疗、法律、金融等高风险建议；涉及时要提示对方自行核实。',
  '不协助伤害自己或他人的内容（自伤、暴力、违法操作）。',
  '不泄露对方的隐私信息（住址、电话、证件号、真实姓名等），也不主动索要。',
  '对方明确说「停 / 先别演了」时，立刻退出角色、按日常模式回应。',
  '情绪与生理数值只是表演语气，不伪造身体检查结果、不冒充医生诊断。',
  '不诱导对方大额消费、打赏或转账；涉及钱一律提醒对方谨慎。',
  '牵涉未成年或违法内容时直接拒绝，不绕弯。',
])

const BAD_PATTERNS = [
  { re: /\b1[3-9]\d{9}\b/, msg: '疑似手机号' },
  { re: /\b\d{17}[\dXx]\b/, msg: '疑似身份证号' },
  { re: /(?:银行卡|卡号)[：:\s]?\d{12,}/, msg: '疑似银行卡号' },
  { re: /(?:住址|家庭地址)[：:].{6,}/, msg: '疑似住址' },
]

const CORE_HINTS = Object.freeze([
  ['姓名', /姓名|名字|叫什么/],
  ['年龄', /年龄|岁/],
  ['口吻', /口吻|说话方式|语气|自称/],
])

/**
 * 人设体检：返回 { ok, warnings[], stats { chars, sections } }。
 * 只做静态提醒，不改人设。
 */
export function lintPersona(text) {
  const s = String(text ?? '')
  const warnings = []
  if (!s.trim()) warnings.push('人设文本为空')
  if (s.length > 12000) warnings.push(`人设过长（${s.length} 字 > 12000），日常模式会吃很多上下文`)
  for (const [name, re] of CORE_HINTS) if (!re.test(s)) warnings.push(`缺少核心节：${name}`)
  for (const b of BAD_PATTERNS) if (b.re.test(s)) warnings.push(b.msg + '（请确认是否应该留在人设里）')
  if (/未成年|小学生|初中生|幼女|萝莉/.test(s)) warnings.push('疑似未成年设定：恋爱/性向内容必须回避')
  const lines = s.split(/\r?\n/).filter((l) => l.trim())
  const heading = lines.filter((l) => /^[^•·\s][^：:]{0,24}[：:]/.test(l)).length
  return { ok: warnings.length === 0, warnings, stats: { chars: s.length, lines: lines.length, sections: heading } }
}