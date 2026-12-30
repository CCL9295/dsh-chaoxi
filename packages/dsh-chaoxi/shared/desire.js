/**
 * dsh-chaoxi · desire 需求三轴（纯函数、零模型）
 * 借鉴（净室重写）feiyu-brain 的「需求三轴」：回应欲 respond / 探索欲 explore / 被需要 needed，各 0–100；
 * desire = 三轴里最强的一轴（≥55 才算「想要」，强度 0–1），只做面板/潮汐行/思维层的软参考，不改人设、不靠它发奖励。
 */

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
function num(v, d) { const n = Number(v); return Number.isFinite(n) ? n : d }
function norm01(v) { return clamp(num(v, 0), 0, 1) }
function r3(v) { return Math.round(v * 1000) / 1000 }

/**
 * 三轴数值（0–100）。
 * - 回应欲：社交渴 + 亲近 + 等对方开口的时长（lastUserAt 越久越高，封顶 3 小时）；
 * - 探索欲：好玩 + 不焦虑 + 多巴胺（激素归一化）+ 未完话题的新鲜感；
 * - 被需要：亲近 + 对方托付的未了之事（ledger threads）+ 安全度。
 */
export function needAxes(state, now = Date.now()) {
  const a = state?.affect || {}
  const ph = state?.physio || {}
  const topics = Array.isArray(state?.topics) ? state.topics.filter((t) => t && t.status === 'open').length : 0
  const threads = Array.isArray(state?.ledger?.threads) ? state.ledger.threads.filter((t) => t && t.status === 'open').length : 0
  const lastUser = Number(state?.lastUserAt ? Date.parse(state.lastUserAt) : NaN)
  const waitH = Number.isFinite(lastUser) ? clamp((now - lastUser) / 3600000, 0, 3) / 3 : 0.4
  const respond = clamp(0.55 * norm01(a.social ?? 0.4) + 0.25 * norm01(a.affection ?? 0.3) + 0.2 * waitH, 0, 1) * 100
  const explore = clamp(0.45 * norm01(a.playfulness ?? 0.3) + 0.25 * (1 - norm01(a.anxiety ?? 0.05)) + 0.15 * norm01(ph?.hormones?.dopamine ?? 0.3) + 0.15 * clamp(topics / 3, 0, 1), 0, 1) * 100
  const needed = clamp(0.4 * norm01(a.affection ?? 0.3) + 0.3 * clamp(threads / 2, 0, 1) + 0.3 * clamp(num(a.security ?? ph?.vitals?.security ?? ph?.security ?? 50, 50) / 100, 0, 1), 0, 1) * 100
  return { respond: r3(respond), explore: r3(explore), needed: r3(needed) }
}

/** 最强一轴 → desire：{ want, axis, intensity(0–1), reason }。 */
export function desireOf(state, now = Date.now()) {
  const axes = needAxes(state, now)
  const list = [
    { axis: 'respond', v: axes.respond, reason: '想听对方说说话' },
    { axis: 'explore', v: axes.explore, reason: '想找点新鲜事聊' },
    { axis: 'needed', v: axes.needed, reason: '想被对方需要' },
  ].sort((a, b) => b.v - a.v)
  const top = list[0]
  const intensity = r3(clamp(top.v / 100, 0, 1))
  return { want: top.v >= 55, axis: top.axis, intensity, reason: top.reason, axes }
}

/** 潮汐行用的一句（≤20 字）；不想时不写。 */
export function formatDesireLine(state, now = Date.now()) {
  const d = desireOf(state, now)
  return d.want ? d.reason.slice(0, 20) : ''
}