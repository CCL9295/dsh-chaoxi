/**
 * dsh-chaoxi · growth 成长 / 复盘（纯函数，零模型）
 * 女友模式：每 N 轮（默认 12）写一张复盘卡（最近情绪、事件、记忆增减、高频话题）；
 * 同一主题在近 5 张卡里出现 ≥3 次 → 沿对应美德轴漂移 ≤0.01。
 */

import { ensureVirtue, driftVirtue, VIRTUE_LABEL } from './virtue.js'

function iso(now) { return new Date(typeof now === 'number' ? now : Date.now()).toISOString() }
function clip(s, n) { const a = [...String(s ?? '')]; return a.length <= n ? a.join('') : a.slice(0, n).join('') }

export function ensureGrowth(raw) {
  const g = raw && typeof raw === 'object' ? raw : {}
  return {
    reviews: Array.isArray(g.reviews) ? g.reviews.slice(-30) : [],
    drifts: Array.isArray(g.drifts) ? g.drifts.slice(-30) : [],
  }
}

const AXIS_BY_THEME = Object.freeze({
  委屈: ['bottomline', -0.01], 黏人: ['gratitude', 0.01], 动情: ['protect', 0.01], 心疼: ['protect', 0.01],
  倦怠: ['restraint', 0.01], 吃醋: ['restraint', 0.01], 害羞: ['dignity', 0.01], 得意: ['dignity', -0.01],
})
export { AXIS_BY_THEME }

/** 是否到了该复盘的时候：每 interval 轮一次。 */
export function shouldReview(state, interval = 12) {
  const turns = Number(state?.turn) || 0
  const done = Number(state?.growth?.reviews?.length) || 0
  return turns > 0 && turns >= (done + 1) * interval
}

/** 生成一张复盘卡（不含模型调用）。memory 可显式传入（记忆已独立存 memory/<sessionId>.json）。 */
export function makeReview(state, now = Date.now(), memory = null) {
  const events = Array.isArray(state?.affect?.events) ? state.affect.events : []
  const counts = {}
  for (const e of events) if (e && e.type) counts[e.type] = (counts[e.type] || 0) + 1
  const topEvent = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || ''
  const ep = state?.affect?.episode?.label || '平静'
  const memObj = memory && typeof memory === 'object' ? memory : state?.memory
  const mem = Array.isArray(memObj?.claims) ? memObj.claims.length : 0
  const eps = Array.isArray(memObj?.episodes) ? memObj.episodes.length : 0
  return {
    at: iso(now), turns: Number(state?.turn) || 0, episode: ep, topEvent, eventCount: events.length,
    memory: { claims: mem, episodes: eps },
    summary: clip(`最近 ${ep}；最常见的事：${topEvent || '没什么特别'}；记忆 陈述${mem}/经历${eps}`, 90),
  }
}

/** 写入复盘卡；若同一主题在近 5 张卡里出现 ≥3 次 → 美德轴漂移。 */
export function applyReview(state, review, now = Date.now()) {
  const growth = ensureGrowth(state?.growth)
  growth.reviews = [...growth.reviews, review].slice(-30)
  let virtue = state?.virtue
  const recent = growth.reviews.slice(-5)
  const theme = review.episode
  const hits = recent.filter((r) => r && r.episode === theme).length
  if (hits >= 3 && AXIS_BY_THEME[theme]) {
    const [axis, delta] = AXIS_BY_THEME[theme]
    const res = driftVirtue(ensureVirtue(virtue), axis, delta, `复盘主题：${theme}`, now)
    virtue = res.virtue
    if (res.applied) growth.drifts = [...growth.drifts, { at: iso(now), axis, label: VIRTUE_LABEL[axis], delta: res.applied, why: `复盘主题：${theme}` }].slice(-30)
  }
  return { growth, virtue }
}