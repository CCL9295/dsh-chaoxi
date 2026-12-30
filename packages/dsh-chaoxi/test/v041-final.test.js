/**
 * v0.4.1 终版回归：审计报告 S1/S2/S3 关键修复。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as world from '../shared/world.js'
import { needAxes } from '../shared/desire.js'
import { makeReview } from '../shared/growth.js'
import { normalizeCircadian, circadianState } from '../shared/circadian.js'
import { classifyEvent } from '../shared/classify.js'
import { classifyTurn } from '../shared/workguard.js'
import { readContinuity, writeContinuity, livingPaths } from '../shared/store.js'
import { officialPluginDefs } from '../plugins/official/index.js'

test('world：首次运行回看最近 3 天（凌晨也有事件），后续幂等且不重复', () => {
  const early = new Date(2026, 11, 31, 0, 22, 0).getTime()
  const w0 = world.normalizeWorld(null, early)
  const a = world.advanceWorld(w0, early)
  assert.ok(a.created.length > 0, '凌晨首次运行也应补出最近 3 天已过时段')
  assert.ok(a.created.every((e) => e.at <= early))
  assert.equal(a.world.clock.lastAdvanceAt, early)
  const b = world.advanceWorld(a.world, early)
  assert.equal(b.created.length, 0)
})

test('growth：makeReview 接受独立存储的 memory 传入并统计', () => {
  const state = { turn: 12, affect: { episode: { label: '平静' }, events: [] }, growth: { reviews: [], drifts: [] } }
  const review = makeReview(state, Date.now(), { claims: [{ text: 'a' }, { text: 'b' }], episodes: [{ text: 'e' }] })
  assert.deepEqual(review.memory, { claims: 2, episodes: 1 })
  assert.ok(review.summary.includes('陈述2/经历1'))
})

test('self.autobiography：复盘从 host.readMemory 读取记忆而不是 state.memory', async () => {
  let saved = null
  const host = {
    getState: async () => ({ turn: 12, growth: { reviews: [], drifts: [] }, affect: { episode: { label: '平静' }, events: [] } }),
    saveState: async (_sid, st) => { saved = st },
    readMemory: async () => ({ claims: [{ text: '喜欢靠窗' }, { text: '养了猫' }], episodes: [{ text: '一起看电影' }] }),
  }
  const def = officialPluginDefs(host).find((d) => d.id === 'self.autobiography')
  await def.impl.observe({ sessionId: 's-growth', userText: '你好', now: Date.now(), turn: { mode: 'girlfriend' } })
  assert.equal(saved.growth.reviews.length, 1)
  assert.deepEqual(saved.growth.reviews[0].memory, { claims: 2, episodes: 1 })
})

test('relation.ledger：连续性跨会话共享', async () => {
  const states = new Map()
  let shared = null
  const host = {
    getState: async (sid) => states.get(sid) || {},
    saveState: async (sid, st) => { states.set(sid, st) },
    readContinuity: async () => shared,
    writeContinuity: async (c) => { shared = c; return c },
  }
  const def = officialPluginDefs(host).find((d) => d.id === 'relation.ledger')
  const now = Date.now()
  await def.impl.observe({ sessionId: 's-a', userText: '周末想去看海', now, turn: { mode: 'girlfriend' } })
  assert.ok(shared && shared.lastTopic.includes('周末'))
  const stB = await def.impl.read('s-b')
  assert.equal(stB.continuity.lastTopic, shared.lastTopic, '另一个会话读到同一份连续性')
  const formatted = def.impl.format(stB, { now: now + 40 * 60000, mode: 'girlfriend' })
  assert.ok(formatted.includes('【延续】上次说到'))
})

test('desire：多巴胺缺省不再被 clamp 成 1；安全感读 affect.security', () => {
  const base = { affect: { playfulness: 0.5, anxiety: 0.1, affection: 0.5, security: 50 }, physio: { hormones: {}, vitals: { security: 50 } } }
  const a = needAxes(base, Date.now())
  const b = needAxes({ ...base, physio: { hormones: { dopamine: 0.3 }, vitals: { security: 50 } } }, Date.now())
  assert.ok(Math.abs(a.explore - b.explore) < 0.01, '缺省 0.3 与显示 0.3 结果一致')
  const low = needAxes({ ...base, affect: { ...base.affect, security: 0 }, physio: { hormones: {}, vitals: { security: 100 } } }, Date.now())
  assert.ok(low.needed < a.needed, '以 affect.security 为准，而不是永远 50')
})

test('circadian：chronotype 偏移作用于四条曲线，钟点字符串非法时回退默认', () => {
  const t = new Date(2026, 11, 31, 8, 0, 0).getTime()
  const morning = circadianState({ wakeTime: '07:00', sleepTime: '23:00', chronotype: 'morning' }, t)
  const evening = circadianState({ wakeTime: '07:00', sleepTime: '23:00', chronotype: 'evening' }, t)
  assert.notEqual(morning.cortisol, evening.cortisol)
  assert.notEqual(morning.melatonin, evening.melatonin)
  assert.notEqual(morning.alertness, evening.alertness)
  assert.notEqual(morning.tempOffsetC, evening.tempOffsetC)
  const fixed = normalizeCircadian({ wakeTime: '25:99', sleepTime: 'abc', chronotype: 'x' })
  assert.equal(fixed.wakeTime, '07:00')
  assert.equal(fixed.sleepTime, '23:30')
  assert.equal(fixed.chronotype, 'neutral')
})

test('classify/workguard：泛词被夸不双计；≤6 字短句无代码特征按闲聊', () => {
  const r = classifyEvent('你真厉害')
  assert.equal(r.count, 1)
  assert.equal(classifyTurn('帮我写').kind, 'chat')
  assert.equal(classifyTurn('帮我把这个函数改一下，报错了').kind, 'task')
})

test('store：continuity 全局文件读写', async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-cont-'))
  try {
    const of = { root, continuityFile: path.join(root, 'continuity.json') }
    assert.equal(await readContinuity(of), null)
    await writeContinuity({ lastTopic: '周末看海', lastAt: 123 }, of)
    const got = await readContinuity(of)
    assert.equal(got.lastTopic, '周末看海')
  } finally {
    await fsp.rm(root, { recursive: true, force: true })
  }
})
