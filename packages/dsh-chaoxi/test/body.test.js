/**
 * dsh-chaoxi · 内置生理引擎单测（node --test）
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { BODY_NEUTRAL, perceiveBody, updateBody, formatBodyLine, describeBody } from '../shared/body.js'

const DAY = new Date(2026, 11, 29, 10, 0, 0).getTime()
const NIGHT = new Date(2026, 11, 29, 23, 0, 0).getTime()
const MIN = 60 * 1000

test('perceiveBody：关键词识别五种生理事件，无命中返回 null', () => {
  assert.equal(perceiveBody('我好饿').type, '饿了')
  assert.equal(perceiveBody('吃了饭').type, '进食')
  assert.equal(perceiveBody('好困').type, '困了')
  assert.equal(perceiveBody('晚安').type, '休息')
  assert.equal(perceiveBody('想喝水').type, '渴了')
  assert.equal(perceiveBody('今天天气不错'), null)
})

test('updateBody：事件增量与范围钳位', () => {
  const b = updateBody({}, { type: '饿了', intensity: 2 }, DAY)
  assert.equal(b.hunger, 36)
  assert.equal(b.energy, 58)
  assert.equal(b.lastEvent.type, '饿了')
  let s = {}
  for (let i = 0; i < 10; i++) s = updateBody(s, { type: '困了', intensity: 5 }, DAY + i)
  assert.ok(s.sleepiness <= 100)
  assert.ok(s.energy >= 0)
})

test('updateBody：时间流逝消耗精力、累积饥饿与困意', () => {
  const a = updateBody({}, null, DAY)
  const b = updateBody(a, null, DAY + 60 * MIN)
  assert.equal(b.energy, 58)
  assert.equal(b.hunger, 23)
  assert.equal(b.sleepiness, 32)
  assert.equal(b.thirst, 24)
})

test('updateBody：夜间困意涨得更快', () => {
  const day = updateBody({}, null, DAY)
  const night = updateBody({}, null, NIGHT)
  const dayLater = updateBody(day, null, DAY + 60 * MIN)
  const nightLater = updateBody(night, null, NIGHT + 60 * MIN)
  assert.ok(nightLater.sleepiness > dayLater.sleepiness)
})

test('formatBodyLine：一行文本且足够短', () => {
  const line = formatBodyLine({ energy: 25, hunger: 80, sleepiness: 75, thirst: 72 })
  assert.ok(line.startsWith('【身体】'))
  assert.ok(line.includes('肚子饿'))
  assert.ok(line.includes('有点犯困'))
  assert.ok(line.length < 200)
  assert.equal(describeBody(BODY_NEUTRAL), '状态尚可')
})
