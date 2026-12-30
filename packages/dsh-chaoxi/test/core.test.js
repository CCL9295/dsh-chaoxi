/**
 * dsh-chaoxi · 纯函数单测（node --test）
 * 覆盖：状态工厂/归一化、配置归一化、store 原子读写往返、sessionId 校验。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createState, normalizeState, newState, normalizeConfig, isMode, DEFAULT_CONFIG } from '../shared/schema.js'
import { readState, writeState, readStateOrNew, removeState, safeSessionId, livingPaths, atomicWriteJSON } from '../shared/store.js'

test('isMode 只认 daily / roleplay / girlfriend', () => {
  assert.equal(isMode('daily'), true)
  assert.equal(isMode('roleplay'), true)
  assert.equal(isMode('girlfriend'), true)
  assert.equal(isMode('x'), false)
  assert.equal(isMode(null), false)
})

test('normalizeState 补全缺字段并拒绝非法 mode', () => {
  const s = normalizeState({ mode: 'bogus', affect: { valence: 0.5 } })
  assert.equal(s.mode, null)
  assert.equal(s.affect.valence, 0.5)
  assert.equal(typeof s.body.energy, 'number')
  assert.equal(s.version, 4)
})

test('normalizeConfig 丢弃旧供给方字段并钳住默认值', () => {
  const c = normalizeConfig({ affect: { provider: 'bogus' }, body: { provider: 'off' }, recall: { provider: 'custom' }, slots: { affect: 'x' }, defaultMode: 'wat', ui: { composerChip: false } })
  assert.equal(c.affect, undefined, '旧 affect.provider 配置不再保留')
  assert.equal(c.body, undefined)
  assert.equal(c.recall, undefined)
  assert.equal(c.slots, undefined, '槽位绑定覆盖不再是配置项')
  assert.equal(c.defaultMode, 'daily')
  assert.equal(c.ui.composerChip, false)
  assert.equal(c.proactive.enabled, false)
  assert.equal(c.proactive.trial, true)
  assert.equal(c.traits.inject, false)
})

test('normalizeState 补全 v0.3.2 子系统字段', () => {
  const s = normalizeState({ traits: { counts: { like: 2 } } })
  assert.deepEqual(s.promises, [])
  assert.equal(s.traits.counts.like, 2)
  assert.ok(Array.isArray(s.traits.evidences))
  assert.equal(typeof s.proactive.day, 'string')
  assert.equal(typeof s.continuity.lastTopic, 'string')
  assert.equal(s.virtue.axes, null)
})

test('safeSessionId 拒绝路径穿越', () => {
  assert.equal(safeSessionId('abc-123_XYZ'), true)
  assert.equal(safeSessionId('../etc'), false)
  assert.equal(safeSessionId('a/b'), false)
  assert.equal(safeSessionId(''), false)
})

test('状态原子写后原样读回，remove 生效', async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-test-'))
  const of = livingPaths(root)
  const st = normalizeState({ ...newState(), mode: 'daily', turn: 3 })
  await writeState('sess-1', st, of)
  const back = await readState('sess-1', of)
  assert.equal(back.mode, 'daily')
  assert.equal(back.turn, 3)
  assert.equal(await removeState('sess-1', of), true)
  assert.equal(await readState('sess-1', of), null)
  await fsp.rm(root, { recursive: true, force: true })
})

test('读不到状态时返回默认（不落盘）', async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-test-'))
  const of = livingPaths(root)
  const st = await readStateOrNew('missing', of)
  assert.equal(st.mode, null)
  await fsp.rm(root, { recursive: true, force: true })
})
