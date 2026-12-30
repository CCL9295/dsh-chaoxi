/**
 * dsh-chaoxi · workGuard 单测（D3）：任务/闲聊判定、任务态降级名单、任务通道文本
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyTurn, ATTITUDE_SLOTS, WEAK_THINKING, workguardTaskText, isTaskTurn } from '../shared/workguard.js'

test('任务是任务：交办、代码、报错、文档、路径', () => {
  assert.equal(classifyTurn('帮我把这个函数改一下，报错了').kind, 'task')
  assert.equal(classifyTurn('看下 src/index.js 里的 parse 函数为什么跑不通').kind, 'task')
  assert.equal(classifyTurn('```js\nconsole.log(1)\n```').kind, 'task')
  assert.equal(classifyTurn('帮我翻译一下这段合同条款').kind, 'task')
  assert.equal(classifyTurn('总结一下这份表格里的数据').kind, 'task')
  assert.equal(classifyTurn('git 提交合并的步骤是什么').kind, 'task')
})

test('闲聊是闲聊：打招呼、撒娇、语气词、晚安', () => {
  assert.equal(classifyTurn('想你，抱抱').kind, 'chat')
  assert.equal(classifyTurn('晚安').kind, 'chat')
  assert.equal(classifyTurn('嗯').kind, 'chat')
  assert.equal(classifyTurn('你好').kind, 'chat')
  assert.equal(classifyTurn('今天天气不错').kind, 'chat')
  assert.equal(classifyTurn('').kind, 'chat')
})

test('任务分能压过闲聊词；判定带原因', () => {
  const r = classifyTurn('帮我把这个报错修一下，爱你')
  assert.equal(r.kind, 'task')
  assert.ok(r.score > r.chatScore)
  assert.ok(r.reason.length > 0 && r.matched.length > 0)
})

test('任务态降级：态度层槽位被暂停，思考链降弱档（0.25 / 40 字）', () => {
  for (const s of ['traits', 'relationship', 'empathy', 'self', 'proactive']) assert.ok(ATTITUDE_SLOTS.includes(s))
  assert.ok(!ATTITUDE_SLOTS.includes('physiology'))
  assert.equal(WEAK_THINKING.intensity, 0.25)
  assert.equal(WEAK_THINKING.injectCap, 40)
  assert.ok(workguardTaskText().startsWith('【任务态】'))
  assert.ok([...workguardTaskText()].length <= 60, '任务通道文本 ≤60 字（injectCap）')
  assert.equal(isTaskTurn({ task: { kind: 'task' } }), true)
  assert.equal(isTaskTurn({ task: { kind: 'chat' } }), false)
})