import test from 'node:test'
import assert from 'node:assert/strict'
import { quotaOf, qualifyProactive, recordProactive, recordProactiveMiss, proactiveContent, whyOf } from '../shared/proactive.js'
import { learnThinking } from '../plugins/official/index.js'
import { learnPrinciples, THINKING_LIMITS } from '../shared/thinking.js'
import * as R from '../shared/recall.js'
import { ensureTraits, observeTraits, ageTraits, confirmTrait, refuteTrait, listTraits, traitCandidates } from '../shared/traits.js'
import { needAxes, desireOf, formatDesireLine } from '../shared/desire.js'
import { applyBirth, seedOf, birthPatch } from '../shared/birth.js'
import { createVirtue, VIRTUE_AXES, VIRTUE_LABEL, driftVirtue, ensureVirtue } from '../shared/virtue.js'

const NOW = new Date(2026, 11, 30, 14, 0).getTime()
const DAY = 86400000

test('proactive 额度：按效价 5/3/1，困意>70 再减 1', () => {
  assert.equal(quotaOf({ valence: 0.5 }, { needs: { sleepiness: 20 } }), 5)
  assert.equal(quotaOf({ valence: 0 }, { needs: { sleepiness: 20 } }), 3)
  assert.equal(quotaOf({ valence: -0.5 }, { needs: { sleepiness: 20 } }), 1)
  assert.equal(quotaOf({ valence: 0.5 }, { needs: { sleepiness: 80 } }), 4)
  assert.equal(quotaOf({ valence: -0.5 }, { needs: { sleepiness: 80 } }), 0)
  assert.equal(quotaOf({ baseline: { valence: 0.6 }, valence: -0.9 }, { needs: { sleepiness: 10 } }), 5, '有基线时按基线效价')
})

test('proactive 骰子：连未中 +5%/次上限 +20%；逾期约定必发；内容包 living-proactive', () => {
  const st = {
    affect: { social: 0.7, affection: 0.6, anxiety: 0.05, valence: 0.4, playfulness: 0.4 },
    physio: { needs: { sleepiness: 10, energy: 70 }, hormones: {} },
    proactive: { missStreak: 0 },
    lastUserAt: new Date(NOW - 300 * 60000).toISOString(),
  }
  const cfg = { proactive: { enabled: true, baseProb: 0.2, idleMin: 120, quietStart: 23, quietEnd: 7 } }
  const fail = qualifyProactive(st, cfg, NOW, { rng: () => 0.99 })
  assert.equal(fail.code, 'dice')
  let p = recordProactiveMiss(st.proactive, NOW, fail)
  p = recordProactiveMiss(p, NOW, fail)
  p = recordProactiveMiss(p, NOW, fail)
  assert.equal(p.missStreak, 3)
  const st2 = { ...st, proactive: p }
  const q = qualifyProactive(st2, cfg, NOW, { rng: () => 0.99 })
  assert.ok(q.prob > fail.prob, `连续未中后命中线变高（${q.prob} > ${fail.prob}）`)
  const pCap = { ...p, missStreak: 99 }
  assert.equal(qualifyProactive({ ...st, proactive: pCap }, cfg, NOW, { rng: () => 0.99 }).prob, Math.min(1, Math.round((0.2 * (0.5 + q.urge) + 0.2) * 1000) / 1000), '加成上限 +20%')

  // 逾期约定：必发（豁免骰子，即使 rng=0.999）
  const stDue = { ...st2, proactive: { missStreak: 0 }, promises: [{ id: 'p1', by: 'user', text: '明天把报告发你', dueAt: NOW - 3600000, status: 'open' }] }
  assert.equal(whyOf(stDue, NOW).due, true)
  const forced = qualifyProactive(stDue, cfg, NOW, { rng: () => 0.999 })
  assert.equal(forced.eligible, true)
  assert.equal(forced.forced, true)
  const content = proactiveContent(forced, NOW)
  assert.ok(content.startsWith('<living-proactive>') && content.endsWith('</living-proactive>'))
  assert.ok(content.includes('不是对方的话') && content.includes('14:00') && content.includes(forced.why))
  // 命中后连续未中清零
  const rec = recordProactive(stDue.proactive, NOW, forced, { trial: true })
  assert.equal(rec.missStreak, 0)
})

test('thinking：经验 ≤40、原则 ≤12、每日最多演化 1 次', () => {
  assert.equal(THINKING_LIMITS.experiences, 40)
  let t = { draftFinal: [], principles: [], lastLearnAt: 0 }
  for (let i = 0; i < 50; i++) {
    t = learnThinking(t, '一二三四五六七八九十', '一二三', NOW - 2 * DAY + i * 1000)
  }
  assert.ok(t.draftFinal.length <= 40)
  const pr = learnPrinciples({ draftFinal: Array.from({ length: 60 }, () => ({ delta: 0.5, draftChars: 10, finalChars: 4 })) }, NOW)
  assert.ok(pr.rules.length <= 12)
  const day1 = new Date(2026, 11, 30, 10, 0).getTime()
  const same = learnThinking({ draftFinal: [], principles: [], lastLearnAt: day1 - 2 * DAY }, '一二三四五六七八九十', '一二三', day1)
  assert.equal(same.skipped, false)
  const again = learnThinking(same, '一二三四五六七八九十', '一二三', day1 + 3600000)
  assert.equal(again.skipped, true, '同一自然日不再演化')
  const nextDay = learnThinking(again, '一二三四五六七八九十', '一二三', day1 + DAY)
  assert.notEqual(nextDay.skipped, true, '跨天放行')
})

test('recall：置信度分源 0.9/0.45/0.4；每日自动写入上限 8 条', () => {
  let mem = R.createMemory(NOW)
  mem = R.addClaim(mem, { text: '亲口说', source: 'user_said', now: NOW }).mem
  mem = R.addClaim(mem, { text: '观察到的', source: 'observed', now: NOW }).mem
  mem = R.addClaim(mem, { text: '推断的', source: 'inferred', now: NOW }).mem
  assert.equal(mem.claims[0].confidence, 0.9)
  assert.equal(mem.claims[1].confidence, 0.45)
  assert.equal(mem.claims[2].confidence, 0.4)
  assert.equal(R.dailyWritesLeft(mem, NOW), 8)
  mem = R.bumpDailyWrites(mem, NOW, 3)
  assert.equal(R.dailyWritesLeft(mem, NOW), 5)
  assert.equal(R.dailyWritesLeft(mem, NOW + DAY), 8, '跨天重置')
})

test('traits：独立证据 session×天×kind 去重；30 天权重衰减/90 天退；确认/否决；上限 12', () => {
  let t = ensureTraits(null)
  for (let i = 0; i < 4; i++) t = observeTraits(t, '我超喜欢吃辣', NOW, { sessionId: 's1' })
  assert.equal(t.evidences[0].hits, 1, '同 session 同天只算 1 条独立证据')
  t = observeTraits(t, '我超喜欢吃辣', NOW + DAY, { sessionId: 's1' })
  t = observeTraits(t, '我超喜欢吃辣', NOW + 2 * DAY, { sessionId: 's2' })
  assert.equal(t.evidences[0].hits, 3)
  assert.equal(t.evidences[0].state, 'durable')
  // 30 天无新证据 → 权重 −10%
  const aged = ageTraits(t, NOW + 3 * DAY + 35 * DAY)
  const ev = aged.evidences[0]
  assert.ok(ev.weight <= 0.9 + 1e-9, `权重衰减到 ${ev.weight}`)
  // 90 天 → durable 退 tentative
  const old = ageTraits(t, NOW + 3 * DAY + 95 * DAY)
  assert.equal(old.evidences[0].state, 'tentative')
  // confirm 重置计时并置 durable
  const cf = confirmTrait(old, old.evidences[0].key, NOW + 96 * DAY)
  assert.equal(cf.ok, true)
  assert.equal(cf.evidence.state, 'durable')
  // refute → retired，不再进候选与注入
  const rf = refuteTrait(cf.traits, cf.evidence.key, '我说错了', NOW + 96 * DAY)
  assert.equal(rf.evidence.state, 'retired')
  assert.equal(rf.evidence.refutedBy, '我说错了')
  assert.equal(traitCandidates(rf.traits).length, 0)
  // durable 上限 12
  let big = ensureTraits(null)
  for (let i = 0; i < 15; i++) {
    const txt = `我很喜欢项目${i}号`
    for (let d = 0; d < 3; d++) big = observeTraits(big, txt, NOW + d * DAY, { sessionId: `s${i}-${d}` })
  }
  const capped = ageTraits(big, NOW + 5 * DAY)
  assert.ok(capped.evidences.filter((e) => e.state === 'durable').length <= 12)
  assert.ok(listTraits(capped).some((e) => e.state === 'retired'))
})

test('desire：需求三轴 0–100 + desire 取最强一轴', () => {
  const s = { affect: { social: 0.8, affection: 0.7, playfulness: 0.6, anxiety: 0.05 }, physio: { vitals: { security: 80 }, hormones: { dopamine: 60 } }, ledger: { threads: [{ status: 'open' }] }, lastUserAt: new Date(NOW - 3600000).toISOString() }
  const ax = needAxes(s, NOW)
  for (const k of ['respond', 'explore', 'needed']) assert.ok(ax[k] >= 0 && ax[k] <= 100)
  const d = desireOf(s, NOW)
  assert.ok(['respond', 'explore', 'needed'].includes(d.axis))
  assert.ok(d.intensity >= 0 && d.intensity <= 1)
  assert.ok([...formatDesireLine(s, NOW)].length <= 20)
  const low = desireOf({ affect: { social: 0, affection: 0, playfulness: 0, anxiety: 1 }, physio: { vitals: { security: 0 }, hormones: {} }, lastUserAt: new Date(NOW).toISOString() }, NOW)
  assert.equal(low.want, false)
  assert.equal(formatDesireLine({ affect: { social: 0, affection: 0, playfulness: 0, anxiety: 1 }, physio: { vitals: { security: 0 }, hormones: {} }, lastUserAt: new Date(NOW).toISOString() }, NOW), '')
})

test('birth：冷启动生成初始德行/空 traits/中性基线；已有状态不覆盖', () => {
  const p = birthPatch('小满，温柔怕生，慢热', NOW)
  assert.equal(p.seed, seedOf('小满，温柔怕生，慢热'))
  for (const k of VIRTUE_AXES) assert.ok(p.virtue.axes[k] >= 0.4 && p.virtue.axes[k] <= 0.6)
  assert.equal(p.traits.evidences.length, 0)
  const r = applyBirth({}, { personaText: '小满，温柔怕生，慢热', now: NOW })
  assert.equal(r.applied, true)
  assert.equal(r.state.birth.source, 'persona-card')
  assert.deepEqual(r.state.affect.baseline, { valence: 0, arousal: 0, dominance: 0, affection: 0 })
  assert.equal(r.state.self.bornAt, new Date(NOW).toISOString())
  const again = applyBirth({ ...r.state, turn: 3 }, { personaText: '别人', now: NOW + 1000 })
  assert.equal(again.applied, false, '已有状态不覆盖')
  const fake = seedOf('a'); assert.equal(seedOf('a'), fake, '确定性')
})

test('virtue 六轴对齐文档命名：诚信/护短/体面/记恩/克制/底线；旧键可迁移', () => {
  assert.deepEqual([...VIRTUE_AXES], ['honesty', 'protect', 'dignity', 'gratitude', 'restraint', 'bottomline'])
  assert.equal(VIRTUE_LABEL.honesty, '诚信')
  assert.equal(VIRTUE_LABEL.protect, '护短')
  assert.equal(VIRTUE_LABEL.dignity, '体面')
  assert.equal(VIRTUE_LABEL.gratitude, '记恩')
  assert.equal(VIRTUE_LABEL.restraint, '克制')
  assert.equal(VIRTUE_LABEL.bottomline, '底线')
  const legacy = ensureVirtue({ axes: { care: 0.56, loyalty: 0.52 } })
  assert.equal(legacy.axes.protect, 0.56)
  assert.equal(legacy.axes.gratitude, 0.52)
  const v = createVirtue({})
  const r = driftVirtue(v, 'care', 0.05, 'legacy', NOW)
  assert.equal(r.applied, 0.02, '旧键 care 仍可驱动 protect')
  assert.ok(r.virtue.axes.protect > 0.5)
})

test('OCC 四维 + PAD 语义：事件写进 affect.occ；自定义激素校验裁剪', async () => {
  const { appraiseOCC, padOf, OCC_KEYS } = await import('../shared/occ.js')
  const { validateHormoneDraft } = await import('../shared/physiology.js')
  const { parseModelJSON } = await import('../shared/llm.js')
  const { ensureAffectV2, applyAffectEvent } = await import('../shared/affect.js')
  let a = ensureAffectV2(null, NOW)
  a = applyAffectEvent(a, { type: '被夸', intensity: 4 }, NOW)
  for (const k of OCC_KEYS) assert.ok(typeof a.occ[k] === 'number' && a.occ[k] >= -1 && a.occ[k] <= 1)
  assert.ok(a.occ.desirability > 0.5, '被夸 → 合意度为正')
  const bad = appraiseOCC({ type: '被批评', intensity: 5 })
  assert.ok(bad.desirability < -0.5)
  assert.ok(typeof padOf(a).label === 'string' && padOf(a).dominance >= 0 && padOf(a).dominance <= 1)
  const j = parseModelJSON('```json\n{"id":"my_h","name":"测试素","halfLifeMin":99999,"bias":{"affection":9},"events":{"亲近":2,"不存在":1}}\n```')
  const { draft, errors } = validateHormoneDraft(j)
  assert.equal(errors.length, 3, '超界字段逐项报错，不再静默钳住')
  assert.ok(errors.some((e) => e.includes('halfLifeMin')))
  assert.ok(errors.some((e) => e.includes('bias.affection')))
  assert.ok(errors.some((e) => e.includes('events.亲近')))
  assert.equal(draft.halfLifeMin, 60, '超界字段回退默认值')
  assert.equal(draft.bias.affection, 0)
  assert.equal(draft.events.不存在, 1, '合法事件保留')
  const okDraft = validateHormoneDraft({ id: 'my_h', name: '测试素', halfLifeMin: 60, bias: { affection: 0.1 }, events: { '亲近': 0.5 } })
  assert.deepEqual(okDraft.errors, [])
  assert.equal(okDraft.draft.halfLifeMin, 60)
  assert.ok(validateHormoneDraft({ id: 'cortisol', name: 'x', bias: {} }).errors.length >= 2, '与现有激素重名 / 空 bias 被拒')
})