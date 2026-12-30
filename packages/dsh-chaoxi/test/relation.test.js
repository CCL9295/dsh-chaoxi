/**
 * dsh-chaoxi · 关系与主动单测（D5）：traits / promises / topics / empathy / ledger / proactive
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { observeTraits, traitCandidates, formatTraitsLine, ensureTraits } from '../shared/traits.js'
import { extractPromises, expirePromises, closePromise, formatPromiseLine, dueAtFrom, openPromises } from '../shared/promises.js'
import { observeTopics, openTopics, formatTopicLine } from '../shared/topics.js'
import { observeEmpathy, openEmpathy, formatEmpathyLine, chooseStrategy } from '../shared/empathy.js'
import { observeLedger, ensureLedger, formatLedgerLine, openGrievances } from '../shared/ledger.js'
import { qualifyProactive, recordProactive, urgeOf, quotaOf, whyOf, ensureProactive } from '../shared/proactive.js'

const NOW = new Date(2026, 11, 30, 14, 0).getTime()
const DAY = 86400000
const DAYKEY = '2026-12-30'

test('traits：重复 ≥3 次才成候选；置信 = hits/(hits+2)；注入 ≤30 字', () => {
  let t = ensureTraits(null)
  t = observeTraits(t, '我超喜欢吃辣', NOW, { sessionId: 's1' })
  t = observeTraits(t, '我超喜欢吃辣', NOW + 1000, { sessionId: 's1' })
  assert.equal(traitCandidates(t).length, 0, '同 session 同天重复只算 1 条独立证据')
  t = observeTraits(t, '我超喜欢吃辣', NOW + 2000, { sessionId: 's2' })
  assert.equal(traitCandidates(t).length, 0, '两条独立证据还只是候选前')
  t = observeTraits(t, '我超喜欢吃辣', NOW + 3000, { sessionId: 's3' })
  const c = traitCandidates(t)
  assert.equal(c.length, 1)
  assert.equal(c[0].kind, 'like')
  assert.equal(c[0].confidence, 0.6)
  const line = formatTraitsLine(t)
  assert.ok(line.startsWith('【了解】'))
  assert.ok([...line].length <= 30)
  assert.equal(formatTraitsLine(ensureTraits(null)), '')
  assert.equal(observeTraits(ensureTraits(null), '我讨厌香菜', NOW).evidences[0].kind, 'dislike')
})

test('promises：抽约定、逾期只标 overdue、kept/broken/dropped、by=her、注入 ≤25 字', () => {
  let p = extractPromises([], '我明天会把报告发给你', NOW)
  assert.equal(p.length, 1)
  assert.equal(p[0].status, 'open')
  assert.equal(p[0].by, 'user')
  assert.equal(p[0].dueAt, dueAtFrom('明天', NOW))
  assert.equal(extractPromises(p, '我明天会把报告发给你', NOW + 1000).length, 1, '不重复记')
  assert.ok(formatPromiseLine(p, NOW).startsWith('【约定】'))
  assert.ok([...formatPromiseLine(p, NOW)].length <= 25)
  const kept = closePromise(p, { keyword: '报告', now: NOW + 60000, status: 'kept' })
  assert.equal(kept[0].status, 'kept', '「报告」兑现 → kept')
  const f1 = extractPromises([], '我明天会把报告发给你', NOW)
  const broken = closePromise(f1, { id: f1[0].id, status: 'broken', now: NOW })
  assert.equal(broken[0].status, 'broken')
  const f2 = extractPromises([], '我明天会把报告发给你', NOW)
  const dropped = closePromise(f2, { id: f2[0].id, status: 'dropped', now: NOW })
  assert.equal(dropped[0].status, 'dropped')
  const fresh = extractPromises([], '我明天会把报告发给你', NOW)
  const over = expirePromises(fresh, NOW + 3 * DAY)
  assert.equal(over[0].status, 'open', '逾期不是自动失信，只打提醒信号')
  assert.equal(over[0].overdue, true)
  assert.equal(openPromises(over).length, 1)
  const her = extractPromises([], '我明晚会提醒你吃药', NOW, { by: 'her' })
  assert.equal(her[0].by, 'her')
  assert.ok(formatPromiseLine(her, NOW).startsWith('【约定】她答应过'))
  assert.ok(dueAtFrom('等我一下', NOW) === null)
})

test('topics：带时间的问句记成 open loop；「搞定了」收尾', () => {
  let t = observeTopics([], '明天面试的东西准备好了吗？', NOW)
  assert.equal(openTopics(t).length, 1)
  const line = formatTopicLine(t)
  assert.ok(line.startsWith('【未完】'))
  assert.ok([...line].length <= 20)
  t = observeTopics(t, '面试搞定了', NOW + 60000)
  assert.equal(openTopics(t).length, 0, '完成词收尾')
  assert.equal(observeTopics([], '今天天气不错', NOW).length, 0)
})

test('empathy：倒苦水建事件，按状态选策略；正面反馈回填 hit', () => {
  const st = { affect: { control: 0.5, anxiety: 0.2 }, physio: { needs: { energy: 60 } } }
  assert.equal(chooseStrategy('怎么办呀，帮我', st.affect, st.physio), '帮')
  assert.equal(chooseStrategy('陪陪我', st.affect, st.physio), '陪')
  assert.equal(chooseStrategy('今天好难过', { control: 0.7, anxiety: 0.1 }, { needs: { energy: 60 } }), '帮')
  assert.equal(chooseStrategy('今天好难过', { control: 0.3, anxiety: 0.6 }, { needs: { energy: 60 } }), '听')
  let e = observeEmpathy([], '今天被老板骂了，好难过', st, NOW)
  assert.equal(e.length, 1)
  assert.equal(e[0].status, 'open')
  assert.ok(formatEmpathyLine(e).startsWith('【共情】'))
  assert.ok([...formatEmpathyLine(e)].length <= 20)
  e = observeEmpathy(e, '谢谢你，好多了', st, NOW + 60000)
  assert.equal(e[0].status, 'closed')
  assert.equal(e[0].outcome, 'hit')
  assert.equal(openEmpathy(e).length, 0)
})

test('ledger：争吵记疙瘩、安慰和解；要紧事记惦记；期待记录；注入 ≤25 字', () => {
  let l = observeLedger({}, '气死了，烦死你了', { type: '争吵', intensity: 3 }, NOW)
  assert.equal(openGrievances(l).length, 1)
  assert.equal(formatLedgerLine(l, NOW), '【关系】还有点小疙瘩没消')
  l = observeLedger(l, '抱抱，没事的', { type: '安慰', intensity: 2 }, NOW + 1000)
  assert.equal(openGrievances(l).length, 0, '安慰后和解')
  l = observeLedger(l, '下周三要考试了，好紧张', { type: '互动' }, NOW + 2000)
  assert.equal(l.threads.length, 1)
  const line = formatLedgerLine(l, NOW + 3000)
  assert.ok(line.includes('惦记'))
  assert.ok([...line].length <= 25)
  l = observeLedger(l, '我明天会把报告发给你', { type: '互动' }, NOW + 4000)
  assert.equal(l.expectations.length, 1)
  l = observeLedger(l, '考试考完了', { type: '互动' }, NOW + 5000)
  assert.equal(l.threads.filter((t) => t.status === 'open').length, 0, '完成词关惦记')
  assert.equal(ensureLedger(null).grievances.length, 0)
})

test('proactive：五道闸逐一生效（总开关/任务态/免打扰/额度/最近刚说过话/骰子）', () => {
  const strongState = {
    affect: { social: 0.85, affection: 0.75, anxiety: 0.05, fatigue: 0.1, valence: 0.3, arousal: 0.4, control: 0.5, passion: 0.1, playfulness: 0.2, shyness: 0.1, pride: 0.2, tender: 0.1 },
    physio: { needs: { sleepiness: 20, energy: 70 } },
    lastUserAt: new Date(NOW - 3 * 3600000).toISOString(),
    proactive: ensureProactive(null),
  }
  const cfg = { enabled: true, trial: true, quietStart: 23, quietEnd: 7, idleMin: 120, baseProb: 0.2 }
  const pass = qualifyProactive(strongState, { proactive: cfg }, NOW, { rng: () => 0 })
  assert.equal(pass.eligible, true)
  assert.ok(pass.urge > 0.2 && pass.intervalMin >= 20 && pass.quota >= 1)
  assert.ok(pass.message.length > 0 && pass.why.length > 0)

  assert.equal(qualifyProactive(strongState, { proactive: { ...cfg, enabled: false } }, NOW, { rng: () => 0 }).code, 'off')
  assert.equal(qualifyProactive(strongState, { proactive: cfg }, NOW, { rng: () => 0, task: true }).code, 'task')
  const quietNow = new Date(2026, 11, 30, 23, 30).getTime()
  assert.equal(qualifyProactive(strongState, { proactive: cfg }, quietNow, { rng: () => 0 }).code, 'quiet')
  assert.equal(qualifyProactive({ ...strongState, lastUserAt: new Date(NOW - 5 * 60000).toISOString() }, { proactive: cfg }, NOW, { rng: () => 0 }).code, 'recent')
  assert.equal(qualifyProactive(strongState, { proactive: cfg }, NOW, { rng: () => 0.999 }).code, 'dice')
  const fullToday = { ...strongState, proactive: { ...ensureProactive(null), day: DAYKEY, count: 5 } }
  assert.equal(qualifyProactive(fullToday, { proactive: cfg }, NOW, { rng: () => 0 }).code, 'quota', '高黏度档日额度 5，用完即拦截')
})

test('proactive：冲动/额度分档/why；试运行只记录，不发送进 pending', () => {
  assert.equal(quotaOf(0.7), 5)
  assert.equal(quotaOf(0.5), 3)
  assert.equal(quotaOf(0.2), 1)
  const night = urgeOf({ affect: { social: 0.8, affection: 0.8 }, physio: { needs: { sleepiness: 10 } }, proactive: {} }, new Date(2026, 11, 30, 2, 0).getTime(), { quietStart: 23, quietEnd: 7 })
  assert.equal(night.urge, 0)
  const sleepy = urgeOf({ affect: { social: 0.8, affection: 0.8 }, physio: { needs: { sleepiness: 85 } }, proactive: {} }, NOW, { quietStart: 23, quietEnd: 7 })
  assert.equal(sleepy.urge, 0, '困到 70+ 冲动归零')
  assert.equal(whyOf({ topics: [{ status: 'open', text: '明天面试' }] }).code, 'topic')
  assert.equal(whyOf({ ledger: { threads: [{ status: 'open', word: '考试' }] } }).code, 'thread')
  const verdict = { eligible: true, why: '有点想对方了', code: 'miss', message: '在忙吗？突然有点想你。', intervalMin: 30 }
  const rec1 = recordProactive(ensureProactive(null), NOW, verdict, { trial: true, delivered: false })
  assert.equal(rec1.day, DAYKEY)
  assert.equal(rec1.count, 1)
  assert.equal(rec1.log[0].trial, true)
  assert.equal(rec1.pending.length, 0, '试运行不发送')
  const rec2 = recordProactive(ensureProactive(null), NOW, verdict, { trial: false, delivered: false })
  assert.equal(rec2.pending.length, 1, '正式模式发送失败进 pending')
  assert.equal(rec2.pending[0].message, verdict.message)
  // 过了一天计数清零
  const rec3 = recordProactive(rec1, NOW + DAY, verdict, { trial: true })
  assert.equal(rec3.count, 1)
})