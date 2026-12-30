/**
 * dsh-chaoxi · 内置情绪引擎单测（node --test）
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AFFECT_EVENTS, AFFECT_NEUTRAL, perceiveAffect, updateAffect, formatAffectLine, describeMood,
} from '../shared/affect.js'

test('perceiveAffect：常见关键词命中对应事件', () => {
  assert.equal(perceiveAffect('你好厉害呀').type, '被夸')
  assert.equal(perceiveAffect('谢谢你').type, '感谢')
  assert.equal(perceiveAffect('抱抱').type, '亲近')
  assert.equal(perceiveAffect('你这个笨蛋').type, '被批评')
  assert.equal(perceiveAffect('哈哈哈哈').type, '开心')
  assert.equal(perceiveAffect('晚安').type, '休息')
})

test('perceiveAffect：无关键词按「互动」轻微正向处理，强度封顶 5', () => {
  const e = perceiveAffect('嗯')
  assert.equal(e.type, '互动')
  assert.equal(e.intensity, 1)
  const heavy = perceiveAffect('哈哈哈哈哈哈哈哈！！！')
  assert.equal(heavy.type, '开心')
  assert.equal(heavy.intensity, 5)
})

test('updateAffect：事件推进 + 时间衰减 + 钳位', () => {
  const now = Date.parse('2026-12-29T12:00:00Z')
  const evt = perceiveAffect('你真厉害')
  const a1 = updateAffect({}, evt, now)
  assert.equal(a1.lastEvent.type, '被夸')
  assert.ok(a1.valence > 0.15, '被夸后效价上升')
  assert.ok(a1.arousal > AFFECT_NEUTRAL.arousal)
  // 60 分钟后无新事件：向中性回落
  const a2 = updateAffect(a1, null, now + 60 * 60 * 1000)
  assert.ok(a2.valence < a1.valence)
  assert.ok(a2.valence > 0)
  assert.equal(a2.lastEvent.type, '被夸', '无新事件时保留上次事件')
  // 反复被夸不越界
  let s = {}
  for (let i = 0; i < 20; i++) s = updateAffect(s, { type: '被夸', intensity: 5 }, now + i)
  assert.ok(s.valence <= 1 && s.valence >= -1)
  assert.ok(s.arousal <= 1 && s.arousal >= 0)
})

test('updateAffect：被批评会拉低效价，争吵拉高唤醒', () => {
  const now = Date.parse('2026-12-29T12:00:00Z')
  const a = updateAffect({}, { type: '被批评', intensity: 3 }, now)
  assert.ok(a.valence < 0)
  const b = updateAffect({}, { type: '争吵', intensity: 3 }, now)
  assert.ok(b.arousal > 0.35)
  assert.ok(b.valence < 0)
})

test('formatAffectLine：一行文本且足够短', () => {
  const s = updateAffect({}, { type: '被夸', intensity: 2 }, Date.parse('2026-12-29T12:00:00Z'))
  const line = formatAffectLine(s)
  assert.ok(line.startsWith('【情绪】'))
  assert.ok(line.includes('最近：被夸'))
  assert.ok(line.length < 200)
  assert.equal(describeMood({ valence: 0.5, arousal: 0.2 }), '心情很好')
  assert.equal(describeMood({ valence: -0.5 }), '心情糟糕')
  assert.ok(Object.keys(AFFECT_EVENTS).length >= 8)
})
