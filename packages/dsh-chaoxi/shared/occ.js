/**
 * dsh-chaoxi · OCC 四维评价（纯函数，零 token）
 * 事件 → OCC 四维评价（合意 desirability / 可嘉 praiseworthiness / 吸引 appealingness / 确定 certainty，均 −1–1）
 *     → 已有 PAD 语义即 core 三维（pleasure=valence, arousal, dominance=control）。
 * 由 affect.applyAffectEvent 每次事件写入 affect.occ；面板/注入只读。
 */

const OCC_EVENT = Object.freeze({
  '被夸': { desirability: 0.7, praiseworthiness: 0.6, appealingness: 0.4, certainty: 0.6 },
  '被批评': { desirability: -0.7, praiseworthiness: -0.6, appealingness: -0.3, certainty: 0.6 },
  '被冷落': { desirability: -0.5, praiseworthiness: -0.3, appealingness: -0.4, certainty: 0.3 },
  '想念': { desirability: 0.3, praiseworthiness: 0.2, appealingness: 0.6, certainty: 0.4 },
  '争吵': { desirability: -0.8, praiseworthiness: -0.5, appealingness: -0.5, certainty: 0.4 },
  '开心': { desirability: 0.8, praiseworthiness: 0.3, appealingness: 0.5, certainty: 0.6 },
  '安慰': { desirability: 0.6, praiseworthiness: 0.5, appealingness: 0.5, certainty: 0.7 },
  '感谢': { desirability: 0.5, praiseworthiness: 0.6, appealingness: 0.4, certainty: 0.7 },
  '亲近': { desirability: 0.6, praiseworthiness: 0.4, appealingness: 0.8, certainty: 0.5 },
  '被逗弄': { desirability: 0.3, praiseworthiness: 0.1, appealingness: 0.5, certainty: 0.2 },
  '害羞': { desirability: 0.2, praiseworthiness: 0.1, appealingness: 0.3, certainty: -0.2 },
  '担心': { desirability: -0.4, praiseworthiness: 0.0, appealingness: 0.0, certainty: -0.4 },
  '吃醋': { desirability: -0.3, praiseworthiness: 0.0, appealingness: 0.2, certainty: -0.3 },
  '得意': { desirability: 0.6, praiseworthiness: 0.5, appealingness: 0.3, certainty: 0.7 },
  '无聊': { desirability: -0.3, praiseworthiness: 0.0, appealingness: -0.2, certainty: 0.3 },
  '疲惫': { desirability: -0.4, praiseworthiness: 0.0, appealingness: -0.2, certainty: 0.5 },
  '休息': { desirability: 0.4, praiseworthiness: 0.2, appealingness: 0.1, certainty: 0.5 },
  '性高潮': { desirability: 0.9, praiseworthiness: 0.2, appealingness: 0.8, certainty: 0.6 },
  '运动': { desirability: 0.5, praiseworthiness: 0.4, appealingness: 0.1, certainty: 0.6 },
  '痛': { desirability: -0.7, praiseworthiness: 0.0, appealingness: -0.3, certainty: 0.4 },
  '饿了': { desirability: -0.3, praiseworthiness: 0.0, appealingness: -0.1, certainty: 0.5 },
  '渴了': { desirability: -0.2, praiseworthiness: 0.0, appealingness: -0.1, certainty: 0.5 },
  '互动': { desirability: 0.1, praiseworthiness: 0.05, appealingness: 0.1, certainty: 0.3 },
})

export const OCC_KEYS = Object.freeze(['desirability', 'praiseworthiness', 'appealingness', 'certainty'])

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
function r3(v) { return Math.round(v * 1000) / 1000 }

export function neutralOCC() {
  return { desirability: 0, praiseworthiness: 0, appealingness: 0, certainty: 0 }
}

export function normalizeOCC(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const out = {}
  for (const k of OCC_KEYS) out[k] = r3(clamp(Number(r[k]) || 0, -1, 1))
  return out
}

/** 事件 → 四维评价（强度 1–5 线性放大，单次不超过 ±1；缺省按「互动」）。 */
export function appraiseOCC(evt) {
  const type = evt?.type || '互动'
  const base = OCC_EVENT[type] || OCC_EVENT['互动']
  const k = clamp((Number(evt?.intensity) || 2) / 2, 0.5, 2.5)
  const out = {}
  for (const key of OCC_KEYS) out[key] = r3(clamp(base[key] * k, -1, 1))
  return out
}

/** PAD 语义：把 core 三维翻成 PAD 三词，方便面板/调试。 */
export function padOf(affect) {
  const a = affect && typeof affect === 'object' ? affect : {}
  const pleasure = clamp(Number(a.valence) || 0, -1, 1)
  const arousal = clamp(Number(a.arousal) || 0, 0, 1)
  const dominance = clamp(Number(a.control) || 0, 0, 1)
  const pWord = pleasure >= 0.25 ? '愉悦' : pleasure <= -0.25 ? '不悦' : '平和'
  const aWord = arousal >= 0.6 ? '高唤醒' : arousal <= 0.25 ? '低唤醒' : '中唤醒'
  const dWord = dominance >= 0.6 ? '掌控' : dominance <= 0.35 ? '失控' : '可控'
  return { pleasure, arousal, dominance, label: `${pWord}·${aWord}·${dWord}` }
}