/**
 * dsh-chaoxi · 自研 recall 单测（D4）：词元、陈述同键取代、检索阈值、≤800 字、衰老归档、暗涌
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../shared/recall.js'

const NOW = Date.parse('2026-12-30T04:00:00Z')
const DAY = 86400000

test('词元：中文二元组去停用字 + 英文词', () => {
  const t = R.tokenize('我喜欢吃香菜 and Coffee 2026')
  assert.ok(t.has('喜欢') && t.has('香菜') && t.has('coffee') && t.has('2026'))
  assert.ok(!t.has('我喜'), '含停用字的二元组被过滤')
  assert.equal(R.tokenize('的了是我').size, 0)
})

test('陈述：同键合并升置信；相反谓词（like↔dislike）取代旧陈述', () => {
  let mem = R.createMemory(NOW)
  let r = R.addClaim(mem, { text: '对方喜欢香菜', predicate: 'like', object: '香菜', now: NOW })
  mem = r.mem
  assert.equal(mem.claims.length, 1)
  assert.equal(mem.claims[0].confidence, 0.9, '亲口说置信度 0.9')
  r = R.addClaim(mem, { text: '对方喜欢香菜', predicate: 'like', object: '香菜', now: NOW + 1000 })
  mem = r.mem
  assert.equal(mem.claims.length, 1)
  assert.ok(mem.claims[0].confidence > 0.9, '重复陈述升置信')
  const oldId = mem.claims[0].id
  r = R.addClaim(mem, { text: '对方讨厌香菜', predicate: 'dislike', object: '香菜', now: NOW + 2000 })
  mem = r.mem
  assert.deepEqual(r.superseded, [oldId])
  assert.equal(mem.claims.length, 2, '旧陈述保留但不召回（写 validTo + supersededBy）')
  const oldC = mem.claims.find((c) => c.id === oldId)
  const newC = mem.claims.find((c) => !c.supersededBy)
  assert.equal(newC.predicate, 'dislike')
  assert.ok(oldC.validTo && oldC.supersededBy === newC.id)
  assert.ok(!R.search(mem, '对方喜欢香菜吗', { now: NOW + 3000 }).some((h) => h.id === oldId), '被取代的不再召回')
})

test('检索：命中才返回；无关的话 0 命中；按分数排序 & 最多 6 条', () => {
  let mem = R.createMemory(NOW)
  mem = R.addClaim(mem, { text: '对方说：我喜欢吃香菜', predicate: 'like', object: '吃香菜', importance: 0.7, now: NOW }).mem
  mem = R.addClaim(mem, { text: '对方让你记住：对花生过敏', predicate: 'note', importance: 0.85, important: true, now: NOW }).mem
  mem = R.addEpisode(mem, { text: '今天去面试了，有点紧张，面试官问了三个问题', now: NOW }).mem
  const hits = R.search(mem, '我今天要去面试，好紧张', { now: NOW })
  assert.ok(hits.length >= 1)
  assert.equal(hits[0].kind, 'episode')
  assert.ok(hits[0].score >= 0.25)
  assert.deepEqual(R.search(mem, '明天天气如何', { now: NOW }), [])
  const cHits = R.search(mem, '我吃香菜吗，花生呢', { now: NOW })
  assert.ok(cHits.some((h) => h.important === true), '重要标记跟着命中走')
  for (let i = 0; i < 10; i++) mem = R.addEpisode(mem, { text: `关于旅行的第${i}次记录，去了不同的地方`, now: NOW - i }).mem
  assert.ok(R.search(mem, '旅行去了哪里', { now: NOW, max: 6 }).length <= 6)
})

test('注入文本：≤cap 字、空命中给空串、带重要标', () => {
  assert.equal(R.formatRecall([], 800), '')
  const hits = [{ kind: 'claim', id: 'c1', text: '对方让你记住：对花生过敏', important: true }]
  const line = R.formatRecall(hits, 800)
  assert.ok(line.startsWith('【记忆】'))
  assert.ok(line.includes('（重要）'))
  assert.ok([...line].length <= 800)
  const tiny = R.formatRecall(hits, 12)
  assert.ok([...tiny].length <= 12)
})

test('衰老：30 天压缩/降权，90 天进 archive 不再检索', () => {
  let mem = R.createMemory(NOW - 40 * DAY)
  let r = R.addEpisode(mem, { text: '今天去面试了，有点紧张，面试官问了三个问题', now: NOW - 40 * DAY })
  mem = r.mem
  const c = R.addClaim(mem, { text: '对方喜欢香菜', predicate: 'like', object: '香菜', now: NOW - 40 * DAY })
  mem = c.mem
  const aged = R.ageMemory(mem, NOW).mem
  assert.equal(aged.episodes[0].compressed, true)
  assert.ok(aged.episodes[0].text.startsWith('【旧事】'))
  assert.ok(aged.claims[0].confidence < 0.9, '30 天没用 → 降权')
  // 再次衰老不重复降权
  const aged2 = R.ageMemory(aged, NOW + DAY).mem
  assert.equal(aged2.claims[0].confidence, aged.claims[0].confidence)

  let old = R.createMemory(NOW - 100 * DAY)
  old = R.addEpisode(old, { text: '很久以前的一次旅行，去了海边', now: NOW - 100 * DAY }).mem
  old = R.ageMemory(old, NOW).mem
  assert.equal(old.episodes.length, 0, '90 天 → 归档')
  assert.equal(old.archive.length, 1)
  assert.deepEqual(R.search(old, '很久以前的海边旅行', { now: NOW }), [], '归档后不再检索')
})

test('从文本抽陈述：记住 / 我叫 / 我喜欢 / 讨厌 / 生日；经历只记有事的', () => {
  const cs = R.extractClaims('记住，我对花生过敏', NOW)
  assert.equal(cs.length, 1)
  assert.equal(cs[0].important, true)
  assert.match(cs[0].text, /花生/)
  const cs2 = R.extractClaims('我叫小明，我喜欢吃辣，我讨厌香菜', NOW)
  assert.ok(cs2.some((c) => c.predicate === 'name' && c.object === '小明'))
  assert.ok(cs2.some((c) => c.predicate === 'like' && c.object === '吃辣'))
  assert.ok(cs2.some((c) => c.predicate === 'dislike' && c.object === '香菜'))
  assert.equal(R.salientEpisode('嗯'), null)
  assert.equal(R.salientEpisode('今天去面试了，有点紧张，面试官问了三个问题'), '今天去面试了，有点紧张，面试官问了三个问题')
})

test('暗涌：0.2–0.45 有界；重要 +0.1；遗忘可删；统计累加', () => {
  const n1 = R.nudgeOf({ importance: 0.5, important: false })
  const n2 = R.nudgeOf({ importance: 0.85, important: true })
  assert.ok(n1.oxytocin >= 0.2 && n1.oxytocin <= 0.45)
  assert.ok(n2.oxytocin <= 0.45 && n2.oxytocin > n1.oxytocin)
  assert.equal(n1.oxytocin, n1.dopamine)
  let mem = R.createMemory(NOW)
  const r = R.addClaim(mem, { text: '对方喜欢香菜', predicate: 'like', object: '香菜', now: NOW })
  mem = r.mem
  const hits = R.search(mem, '我喜欢香菜', { now: NOW })
  mem = R.markHit(mem, hits, { injected: true })
  assert.equal(mem.stats.hits, 1)
  assert.equal(mem.stats.injected, 1)
  assert.equal(mem.claims[0].hits, 1)
  const f = R.forget(mem, mem.claims[0].id)
  assert.equal(f.removed, true)
  assert.equal(f.mem.claims.length, 0)
  assert.equal(R.forget(f.mem, 'nope').removed, false)
})