/**
 * dsh-chaoxi · 自我与成长单测（R1/R2/G1）：self 三档 / 自传 / 连续性、virtue 漂移上限、growth 复盘、imagine 冷却淡出、invariants lint
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { ensureSelf, appendAutobiography, selfSnapshot, formatSelfLine, selfModeFor, touchContinuity, formatContinuityLine } from '../shared/self.js'
import { createVirtue, driftVirtue } from '../shared/virtue.js'
import { makeReview, applyReview, shouldReview } from '../shared/growth.js'
import { addImagination, fadeImagination, ensureImagination } from '../shared/imagine.js'
import { INVARIANTS, lintPersona } from '../shared/invariants.js'
import { ensureTraits, observeTraits } from '../shared/traits.js'

const NOW = Date.parse('2026-12-30T04:00:00Z')

test('self 三档：daily 关、roleplay 只读、girlfriend 强档注入', () => {
  assert.equal(selfModeFor('daily'), 'off')
  assert.equal(selfModeFor('roleplay'), 'readonly')
  assert.equal(selfModeFor('girlfriend'), 'strong')
  assert.equal(selfModeFor(undefined), 'off')
  const state = { self: { autobiography: '我出生在一个雨天，第一次听见对方的声音时有点紧张。' } }
  assert.equal(formatSelfLine(state, 'roleplay'), '', 'roleplay 不注入')
  assert.equal(formatSelfLine(state, 'daily'), '')
  const line = formatSelfLine(state, 'girlfriend')
  assert.ok(line.startsWith('【自我】'))
  assert.ok([...line].length <= 100)
  assert.ok(line.includes('雨天'))
})

test('自传追加、快照拼装：记的是对方的 traits 标签与美德顶轴', () => {
  let s = ensureSelf(null, NOW)
  assert.equal(s.bornAt, NOW)
  s = appendAutobiography(s, '今天对方夸我声音好听', NOW, { kind: 'event' })
  s = appendAutobiography(s, '  ', NOW)
  s = appendAutobiography(s, '还给我讲了面试的事', NOW + 1000)
  assert.equal(s.history.length, 2)
  assert.ok(s.autobiography.includes('夸我') && s.autobiography.includes('面试'))
  let t = ensureTraits(null)
  for (let i = 0; i < 3; i++) t = observeTraits(t, '我超喜欢吃辣', NOW + i, { sessionId: `s${i}` })
  const snap = selfSnapshot({ self: s, traits: t, virtue: createVirtue({ protect: 0.6 }), growth: { reviews: [{}, {}] } })
  assert.ok(snap.length > 0)
  assert.ok(snap.includes('吃辣') || snap.includes('喜欢'))
  assert.ok(snap.includes('成长复盘 2 次'))
})

test('连续性：≤20 字；刚聊过（<30 分钟）不提示，隔了很久才【延续】', () => {
  let c = touchContinuity(null, { userText: '明天面试好紧张，你有什么建议吗', topics: [{ status: 'open', text: '明天面试' }], withName: '小满', now: NOW })
  assert.equal(c.lastWith, '小满')
  assert.ok(c.openLoops.includes('明天面试'))
  assert.equal(formatContinuityLine(c, NOW + 10 * 60000), '')
  const line = formatContinuityLine(c, NOW + 2 * 3600000)
  assert.ok(line.startsWith('【延续】'))
  assert.ok([...line].length <= 20)
  assert.equal(formatContinuityLine(null, NOW), '')
})

test('virtue：离出生值 ±0.25 封顶；每 7 天同向合计 ≤0.02,跨周再放行', () => {
  let v = createVirtue({})
  let r = driftVirtue(v, 'protect', 0.05, 'test', NOW)
  assert.equal(r.applied, 0.02, '周内最多 0.02')
  v = r.virtue
  r = driftVirtue(v, 'protect', 0.05, 'test', NOW + 1000)
  assert.equal(r.applied, 0, '本周已满')
  assert.equal(r.reason, '本周漂移已满')
  r = driftVirtue(v, 'protect', 0.05, 'test', NOW + 8 * 86400000)
  assert.equal(r.applied, 0.02)
  v = r.virtue
  let guard = 0
  let t = NOW + 16 * 86400000
  let applied = 0
  for (;;) {
    const step = driftVirtue(v, 'protect', 0.02, 'x', t)
    if (step.applied <= 0) break
    applied += step.applied
    v = step.virtue
    t += 8 * 86400000
    if (++guard > 100) break
  }
  assert.ok(guard < 100 && applied > 0)
  assert.ok(Math.abs(v.axes.protect - 0.75) < 1e-9, `protect 封顶在 0.75，实际 ${v.axes.protect}`)
  assert.equal(driftVirtue(v, 'protect', 0.02, 'x', t + 8 * 86400000).applied, 0, '离出生值 0.25 后不再漂')
  assert.equal(driftVirtue(v, 'nope', 0.01).applied, 0)
})

test('growth：每 12 轮一次复盘；近 5 卡同主题 ≥3 次沿美德轴漂移 ≤0.01', () => {
  assert.equal(shouldReview({ turn: 12, growth: { reviews: [] } }), true)
  assert.equal(shouldReview({ turn: 12, growth: { reviews: [{}] } }), false)
  assert.equal(shouldReview({ turn: 24, growth: { reviews: [{}] } }), true)
  assert.equal(shouldReview({ turn: 24, growth: { reviews: [{}, {}] } }), false)
  assert.equal(shouldReview({ turn: 0, growth: { reviews: [] } }), false)
  const state = { turn: 24, affect: { episode: { label: '委屈' }, events: [{ type: '被冷落' }, { type: '被冷落' }, { type: '被夸' }] }, memory: { claims: [{}, {}], episodes: [{}] } }
  const card = makeReview(state, NOW)
  assert.equal(card.episode, '委屈')
  assert.equal(card.topEvent, '被冷落')
  assert.equal(card.memory.claims, 2)
  assert.ok(card.summary.includes('被冷落'))
  assert.ok([...card.summary].length <= 90)
  let g = { reviews: [], drifts: [] }
  let virtue = createVirtue({})
  let drifts = 0
  for (let i = 0; i < 3; i++) {
    const res = applyReview({ growth: g, virtue }, { at: new Date(NOW + i).toISOString(), episode: '委屈', turns: 12 }, NOW + i)
    g = res.growth; virtue = res.virtue
    drifts = g.drifts.length
  }
  assert.equal(drifts, 1, '第 3 张同主题复盘才漂移')
  assert.equal(g.drifts[0].axis, 'bottomline')
  assert.ok(Math.abs(virtue.axes.bottomline - 0.5) <= 0.01 + 1e-9)
})

test('imagine：2 小时冷却、6 小时淡出、不进记忆', () => {
  let r = addImagination(null, '要是下雨天一起看电影就好了', NOW)
  assert.equal(r.ok, true)
  assert.equal(r.imagination.pool.length, 1)
  const r2 = addImagination(r.imagination, '再想一条', NOW + 30 * 60000)
  assert.equal(r2.ok, false)
  assert.equal(r2.reason, '冷却中')
  const r3 = addImagination(r.imagination, '过了冷却再想一条', NOW + 2 * 3600000 + 1)
  assert.equal(r3.ok, true)
  assert.equal(r3.imagination.pool.length, 2)
  const faded = fadeImagination(r3.imagination, NOW + 2 * 3600000 + 6 * 3600000 + 1)
  assert.equal(faded.pool.length, 0, '超 6 小时全部淡出')
  assert.equal(addImagination(ensureImagination(null), '', NOW).ok, false)
})

test('invariants：8 条底线；persona-lint 只提醒不改（缺核心节 / 手机号 / 未成年 / 过长 / 正常通过）', () => {
  assert.equal(INVARIANTS.length, 8)
  const good = '姓名：小满\n年龄：22\n口吻：软软的南方口音\n她喜欢海。'
  const ok = lintPersona(good)
  assert.equal(ok.ok, true)
  assert.equal(ok.warnings.length, 0)
  const bad = lintPersona('我叫她，电话 13812345678，住址：不太好说')
  assert.equal(bad.ok, false)
  assert.ok(bad.warnings.some((w) => w.includes('手机号')))
  assert.ok(bad.warnings.includes('缺少核心节：年龄'))
  assert.ok(lintPersona('姓名：x\n年龄：9岁\n口吻：萝莉音').warnings.some((w) => w.includes('未成年')))
  assert.ok(lintPersona('姓名：x\n年龄：20\n口吻：温柔\n' + '字'.repeat(13000)).warnings.some((w) => w.includes('过长')))
  assert.ok(lintPersona('').warnings.includes('人设文本为空'))
})