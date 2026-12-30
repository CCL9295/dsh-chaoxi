/**
 * 情绪外显遮罩（自研，思路借 CC-emotion-plugin 的「内层 / 外层」双层词）
 * 内层是真实情绪词，外层是她嘴上说出来的词。安全感越低，嘴越硬。
 * soft = security / 100（0–1，安全感到 100 时完全直说）；soft 高 → 外层贴内层，低 → 用嘴硬映射。
 */

export const INNER_TO_OUTER = Object.freeze({
  委屈: '没什么',
  想黏你: '才没有',
  怕: '才没有怕',
  心软: '嘴硬心软',
  难过: '没事',
  焦虑: '还行',
  想你了: '才没有想',
  吃醋: '随便你',
})

/** 中间档（soft 0.35–0.65）：嘴半软，嘴上会漏一点又收回。 */
export const SEMI_OUTER = Object.freeze({
  委屈: '没事啦',
  想黏你: '才没有呢',
  怕: '才没有怕……',
  心软: '……嗯',
  难过: '没事',
  焦虑: '还好吧',
  想你了: '才没有想',
  吃醋: '随便吧',
  害羞: '哪有',
  生气: '有点生气啦',
})

/** 情绪 label → 内层词（能进的才进）。 */
export const LABEL_TO_INNER = Object.freeze({
  委屈: '委屈', 黏人: '想黏你', 焦虑: '怕', 紧张: '怕', 害怕: '怕', 温柔: '心软',
  难过: '难过', 失落: '难过', 吃醋: '吃醋', 羞怯: '害羞', 生气: '生气',
})

export function softOf(security) {
  const s = Number.isFinite(Number(security)) ? Number(security) : 50
  return Math.round(Math.max(0, Math.min(1, s / 100)) * 1000) / 1000
}

export function innerWordOf(episodeLabel) {
  return LABEL_TO_INNER[episodeLabel] || episodeLabel || ''
}

/**
 * 三档外显词：soft ≥ 0.65 心里话直接说；≤ 0.35 嘴硬（用 INNER_TO_OUTER）；
 * 中间档 0.35–0.65 半嘴软（SEMI_OUTER）。
 */
export function outerWordOf(inner, security = 50) {
  const soft = softOf(security)
  if (soft >= 0.65) return inner
  if (soft <= 0.35) return INNER_TO_OUTER[inner] || inner
  return SEMI_OUTER[inner] || INNER_TO_OUTER[inner] || inner
}

/** 给潮汐行用的遮罩结果：{inner, outer, soft, layered}。 */
export function maskOf(affect) {
  const ep = affect?.episode && typeof affect.episode === 'object' ? affect.episode : {}
  const inner = ep.inner || innerWordOf(ep.label)
  const security = Number.isFinite(Number(affect?.security)) ? Number(affect.security) : 50
  const outer = ep.outer || outerWordOf(inner, security)
  return { inner, outer, soft: softOf(security), layered: !!inner && !!outer && inner !== outer }
}
