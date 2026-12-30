/**
 * dsh-chaoxi · living_birth 冷启动（纯函数、零模型）
 * 借鉴（净室重写）feiyu-brain 的「出生」概念：角色第一次启用时，从 persona-studio 卡片文本
 * 生成初始德行六轴（0.4–0.6 由文本哈希确定）、空性格证据（traits(0)）、中性情绪基线（baseline 全 0）
 * 与出生记录。已有状态一律不覆盖（turn>0 或已 birth/出生时间）——只做冷启动。
 */

import { createHash } from 'node:crypto'
import { createVirtue, VIRTUE_AXES } from './virtue.js'

function iso(now) { return new Date(typeof now === 'number' ? now : Date.parse(now) || Date.now()).toISOString() }

/** persona 文本 → 确定性种子（sha256 前 8 hex）。 */
export function seedOf(personaText = '') {
  return createHash('sha256').update(String(personaText ?? ''), 'utf8').digest('hex').slice(0, 12)
}

/** 由种子派生六轴初值（每轴 0.4–0.6，确定性）。 */
export function seedVirtueAxes(seedHex) {
  const bytes = Buffer.from(String(seedHex || '0').padEnd(64, '0').slice(0, 64), 'hex')
  const axes = {}
  VIRTUE_AXES.forEach((k, i) => {
    const b = bytes[i % bytes.length] ?? 128
    axes[k] = Math.round((0.4 + (b / 255) * 0.2) * 1000) / 1000
  })
  return axes
}

/** 生成出生补丁（不碰传入对象）。 */
export function birthPatch(personaText = '', now = Date.now()) {
  const seed = seedOf(personaText)
  const at = iso(now)
  return {
    seed,
    birth: { at, seed, source: personaText ? 'persona-card' : 'empty', personaChars: [...String(personaText ?? '')].length },
    virtue: createVirtue(seedVirtueAxes(seed)),
    traits: { counts: {}, evidences: [], updatedAt: at },
    growth: { reviews: [], drifts: [] },
    affectBaseline: { valence: 0, arousal: 0, dominance: 0, affection: 0 },
    bornAt: at,
  }
}

/**
 * 把出生补丁套进 state：只在冷启动（无历史）时生效。
 * @returns {{state:object, applied:boolean, reason:string, birth?:object}}
 */
export function applyBirth(state, { personaText = '', now = Date.now(), force = false } = {}) {
  const s = state && typeof state === 'object' ? state : {}
  const turns = Number(s.turn) || 0
  const hasHistory = turns > 0 || s.birth || s.self?.bornAt || (Array.isArray(s.affect?.events) && s.affect.events.length > 0)
  if (hasHistory && !force) {
    return { state: s, applied: false, reason: '已有状态，不覆盖（living_birth 只做冷启动）' }
  }
  const patch = birthPatch(personaText, now)
  const out = {
    ...s,
    virtue: patch.virtue,
    traits: patch.traits,
    growth: { ...(s.growth && typeof s.growth === 'object' ? s.growth : {}), ...patch.growth },
    birth: patch.birth,
    self: { ...(s.self && typeof s.self === 'object' ? s.self : {}), bornAt: s.self?.bornAt || patch.bornAt },
    affect: { ...(s.affect && typeof s.affect === 'object' ? s.affect : {}), baseline: { ...((s.affect && s.affect.baseline) || {}), ...patch.affectBaseline } },
  }
  return { state: out, applied: true, reason: '已从 persona 卡片生成初始德行/性格证据（空）/情绪基线', birth: patch.birth }
}