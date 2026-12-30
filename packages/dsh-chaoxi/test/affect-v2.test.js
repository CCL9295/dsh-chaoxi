/**
 * dsh-chaoxi · 情绪 v2 单测（D2）：软饱和 + 习惯化、episode/blends、自动调节、激素偏置、曲线
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { ensureAffectV2, applyAffectEvent, advanceAffect, refreshEpisodeWords, AFFECT_NEUTRAL, affectSummary } from '../shared/affect.js'
import { updateRegulation, triggerRegulation, blendsOf, decayAffect, labelOf, deriveEpisode, episodeIntensity, BASELINE_DEFAULT } from '../shared/episode.js'

const T0 = Date.parse('2026-12-30T04:00:00Z')

test('事件推进：软饱和 + 习惯化（连发同一事件边际递减）', () => {
  let a = ensureAffectV2({}, T0)
  const before = a.valence
  a = applyAffectEvent(a, { type: '被夸', intensity: 5 }, T0)
  const d1 = a.valence - before
  const d0 = a.valence
  a = applyAffectEvent(a, { type: '被夸', intensity: 5 }, T0)
  const d2 = a.valence - d0
  assert.ok(d1 > 0)
  assert.ok(d2 > 0 && d2 < d1, `第二次被夸增益更小（${d2} < ${d1}）`)
  assert.ok(a.valence <= 1)
  assert.ok(a.events.length === 2)
  assert.equal(a.lastEvent.type, '被夸')
})

test('事件推进：被批评拉低效价、争吵拉高唤醒；性高潮进事件日志', () => {
  let a = ensureAffectV2({}, T0)
  a = applyAffectEvent(a, { type: '被批评', intensity: 3 }, T0)
  assert.ok(a.valence < 0)
  let b = ensureAffectV2({}, T0)
  b = applyAffectEvent(b, { type: '争吵', intensity: 3 }, T0)
  assert.ok(b.arousal > AFFECT_NEUTRAL.arousal && b.valence < 0)
  const c = applyAffectEvent(ensureAffectV2({}, T0), { type: '性高潮', intensity: 4 }, T0)
  assert.ok(c.passion > 0.05 && c.valence > 0)
})

test('安慰：立即触发一次自动调节（正在平复 15 分钟 + 唤醒下降）', () => {
  let a = ensureAffectV2({}, T0)
  a = applyAffectEvent(a, { type: '争吵', intensity: 4 }, T0)
  const ar = a.arousal
  a = applyAffectEvent(a, { type: '安慰', intensity: 3 }, T0)
  assert.equal(a.regulation.active, true)
  assert.match(a.regulation.reason, /平复/)
  assert.equal(a.regulation.until, T0 + 15 * 60000)
  assert.ok(a.arousal < ar)
})

test('自动调节：高唤醒持续 15 分钟 → 唤醒 −0.2；持续低落 2 小时 → baseline.valence −0.05', () => {
  const a = { ...ensureAffectV2({}, T0), arousal: 0.9, anxiety: 0.1, valence: 0 }
  updateRegulation(a, T0)
  assert.equal(a.regulation.active, false, '刚过线还没到 15 分钟')
  updateRegulation(a, T0 + 16 * 60000)
  assert.ok(a.arousal < 0.9 - 0.15)
  assert.equal(a.regulation.active, true)

  const b = { ...ensureAffectV2({}, T0), valence: -0.7, arousal: 0.2 }
  updateRegulation(b, T0)
  assert.equal((b.baseline || {}).valence || 0, 0)
  updateRegulation(b, T0 + 121 * 60000)
  assert.ok(b.baseline.valence <= -0.05, '低落持续 2 小时 → 底色下调')
  const c = { ...ensureAffectV2({}, T0), anxiety: 0.88, arousal: 0.3, valence: 0 }
  updateRegulation(c, T0)
  updateRegulation(c, T0 + 31 * 60000)
  assert.ok(c.anxiety < 0.88 - 0.1)
  // 立即触发：给的是 15 分钟挂账，过期自动清掉
  const d = ensureAffectV2({}, T0)
  triggerRegulation(d, T0, '被安慰后正在平复')
  assert.equal(d.regulation.active, true)
  updateRegulation(d, T0 + 16 * 60000)
  assert.equal(d.regulation.active, false)
})

test('blends：8 个复合情绪按条件触发、强分在前', () => {
  const base = { ...AFFECT_NEUTRAL }
  assert.ok(blendsOf({ ...base, valence: -0.2, control: 0.4, shyness: 0.4 }).includes('委屈'))
  assert.ok(blendsOf({ ...base, affection: 0.7, social: 0.7, anxiety: 0.1 }).includes('黏人'))
  assert.ok(blendsOf({ ...base, affection: 0.7, anxiety: 0.6, control: 0.4 }).includes('吃醋'))
  assert.ok(blendsOf({ ...base, pride: 0.7, valence: 0.3, arousal: 0.4 }).includes('得意'))
  assert.ok(blendsOf({ ...base, passion: 0.6, affection: 0.6, arousal: 0.6, control: 0.4, valence: 0.1 }).includes('动情'))
  assert.ok(blendsOf({ ...base, tender: 0.7, affection: 0.6, valence: -0.2 }).includes('心疼'))
  assert.ok(blendsOf({ ...base, fatigue: 0.8, valence: -0.2, arousal: 0.1 }).includes('倦怠'))
  assert.ok(blendsOf({ ...base, shyness: 0.6, valence: -0.1, arousal: 0.6 }).includes('羞恼'))
})

test('episode：label / intensity / since 稳定，词变了 since 重置', () => {
  const a = { ...AFFECT_NEUTRAL, valence: 0.4, arousal: 0.6, affection: 0.6 }
  const ep1 = deriveEpisode({ ...a, episode: null }, T0)
  assert.ok(ep1.label && ep1.intensity > 0)
  const ep2 = deriveEpisode({ ...a, episode: ep1 }, T0 + 60000)
  assert.equal(ep2.since, ep1.since, '同词保留 since')
  const ep3 = deriveEpisode({ ...a, valence: -0.5, episode: ep1 }, T0 + 120000)
  assert.notEqual(ep3.label, ep1.label)
  assert.equal(ep3.since, T0 + 120000)
  assert.ok(episodeIntensity(a) > 0)
})

test('激素偏置：advanceAffect 把底色拉向 baseline+bias', () => {
  let a = ensureAffectV2({}, T0)
  a.updatedAt = new Date(T0).toISOString()
  const biased = advanceAffect(a, T0 + 240 * 60000, { bias: { valence: 0.125, control: -0.05 } })
  assert.ok(biased.valence > 0.1, '正偏置 → 效价抬升')
  assert.ok(biased.control < 0.5, '负偏置 → 控制感下降')
  const plain = decayAffect({ ...a }, T0 + 240 * 60000, null)
  assert.ok(Math.abs(plain.valence) < 0.05)
})

test('曲线：15 分钟内只更新最新点，超过才新增；上限 96 点', () => {
  let a = ensureAffectV2({}, T0)
  a = applyAffectEvent(a, { type: '被夸', intensity: 2 }, T0)
  assert.equal(a.curve.length, 1)
  a = applyAffectEvent(a, { type: '被夸', intensity: 2 }, T0 + 5 * 60000)
  assert.equal(a.curve.length, 1, '15 分钟内不新增')
  a = applyAffectEvent(a, { type: '被夸', intensity: 2 }, T0 + 20 * 60000)
  assert.equal(a.curve.length, 2)
  let b = ensureAffectV2({}, T0)
  for (let i = 0; i < 120; i++) b = applyAffectEvent(b, { type: '互动', intensity: 1 }, T0 + i * 16 * 60000)
  assert.ok(b.curve.length <= 96)
})

test('refreshEpisodeWords / affectSummary：双层词与摘要字段', () => {
  const a = ensureAffectV2({ ...AFFECT_NEUTRAL, valence: -0.3, control: 0.4, shyness: 0.5, security: 20 }, T0)
  a.episode = deriveEpisode(a, T0)
  refreshEpisodeWords(a)
  assert.equal(a.episode.inner, '委屈')
  assert.equal(a.episode.outer, '没什么')
  assert.equal(a.episode.soft, 0.2)
  const s = affectSummary(a)
  assert.equal(s.label, '委屈')
  assert.equal(s.outer, '没什么')
  assert.equal(s.security, 20)
})