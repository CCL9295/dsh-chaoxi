/**
 * dsh-chaoxi · 行为参数（自研，CC-emotion-plugin outbound / influences 的潮汐版）
 * 把情绪与生理数值翻成三四个可量化的表达倾向：回话延迟、话量、想不想主动、黏不黏。
 * 只读、无副作用；要不要真按它执行由宿主/人设层决定。
 */

function num(v, fb = 0) { return Number.isFinite(Number(v)) ? Number(v) : fb }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
const r3 = (v) => Math.round(v * 1000) / 1000

export function outbound(affect, physio = {}) {
  const v = num(affect?.valence), a = num(affect?.arousal, 0.15)
  const fa = num(affect?.fatigue, 0.1), aff = num(affect?.affection, 0.3)
  const an = num(affect?.anxiety, 0.05), so = num(affect?.social, 0.4)
  const sl = num(physio?.needs?.sleepiness, 30) / 100
  const delay = clamp(0.30 + 0.40 * fa + 0.30 * Math.max(0, sl - 0.6) + 0.20 * Math.max(0, -v) - 0.20 * (1 - a), 0, 1)
  const verbosity = clamp(0.50 + 0.30 * v + 0.25 * (1 - fa) - 0.20 * Math.max(0, sl - 0.6), 0, 1)
  const cling = clamp(0.35 + 0.35 * aff + 0.20 * (1 - an) + 0.15 * so, 0, 1)
  const urge = clamp(0.20 + 0.20 * so + 0.15 * a + 0.15 * aff - 0.30 * fa - 0.20 * an, 0, 1)
  return { delay: r3(delay), verbosity: r3(verbosity), urge: r3(urge), cling: r3(cling) }
}

function clip16(s) { return [...String(s)].slice(0, 16).join('') }

/** 数值 → 1–2 条人话短句；调用方只把第 1 条塞进潮汐行（≤16 字）。 */
export function influences(affect, physio = {}) {
  const out = []
  const sl = num(physio?.needs?.sleepiness, 30)
  const fa = num(affect?.fatigue, 0.1) * 100
  const hun = num(physio?.needs?.hunger, 20)
  if (sl >= 70) out.push(clip16(`困到${Math.round(sl)}：回话变慢、字变短`))
  else if (fa >= 70) out.push(clip16(`累到${Math.round(fa)}：话少、别追问`))
  else if (hun >= 70) out.push(clip16(`饿到${Math.round(hun)}：容易没耐心`))
  else if (num(affect?.anxiety) >= 0.6) out.push(clip16('有点不安：会多试探一句'))
  else if (num(affect?.shyness) >= 0.6) out.push(clip16('害羞：句子变短、会结巴'))
  else if (num(affect?.valence) <= -0.4) out.push(clip16('心情低：别找太多话'))
  return out
}

export function behaviorLine(affect, physio) { return influences(affect, physio)[0] || '' }
